// Follows hands: 21 points on each, fingertips included. Google's palm finder says where a hand could be, the hand model
// puts the points on it, and from those points it knows where to look in the next picture. Small, dark or half hidden
// hands have no points to go by. When a whole person is in the picture, the wrists of the body model stand in for them.
// Positions only: nothing here can tell whose hand it is.
import type { Spot } from '../../core/follow.ts';
import type { Body, BodyTracker } from './lib/body-track.js';
import { type Frame, type Load, type Points, type Roi, brighten, crop, sigmoid, smoothTrack, uncrop } from './lib/track-common.js';

export type Side = 'left' | 'right';
export interface Hand { id: number; points: Float32Array; score: number; right: number; roi: Roi; size: number } // right: 0 to 1, the person's own right hand; size: about the length of the hand
type Tensors = Record<string, { data: Float32Array }>;
interface Net { inputNames: string[]; outputNames: string[]; run(i: Record<string, unknown>): Promise<Tensors>; release(): Promise<void> }
interface Runtime { InferenceSession: { create(b: Uint8Array, o: object): Promise<Net> }; Tensor: new (t: string, d: Float32Array, s: number[]) => unknown }

// The palm finder's cells: 24 x 24 with two guesses each, 12 x 12 with six.
const CELLS: [number, number][] = []; for (const [g, k] of [[24, 2], [12, 6]]) for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) for (let i = 0; i < k; i++) CELLS.push([(x + 0.5) / g, (y + 0.5) / g]);
const TRUNK = [0, 1, 2, 3, 5, 6, 9, 10, 13, 14, 17, 18]; // wrist, thumb and the lower finger joints: these keep still while fingers move
export const TIPS = { thumb: 4, index: 8, middle: 12, ring: 16, little: 20 } as const;
const apart = (a: Roi, b: Roi) => Math.hypot(a.cx - b.cx, a.cy - b.cy) / Math.min(a.size, b.size);

/** Which way a hand points, 0 when the fingers point up. */
const turnOf = (p: ArrayLike<number>) => Math.atan2((p[15] + p[39]) / 4 + p[27] / 2 - p[0], p[1] - (p[16] + p[40]) / 4 - p[28] / 2);
/** Where to look next, from the points just found. */
const roiOf = (p: ArrayLike<number>): Roi => {
  const angle = turnOf(p), c = Math.cos(angle), s = Math.sin(angle); let a = 1e9, b = 1e9, d = -1e9, e = -1e9;
  for (const i of TRUNK) { const x = p[3 * i] * c + p[3 * i + 1] * s, y = -p[3 * i] * s + p[3 * i + 1] * c; a = Math.min(a, x); d = Math.max(d, x); b = Math.min(b, y); e = Math.max(e, y); }
  const x = (a + d) / 2, y = (b + e) / 2 - (e - b) * 0.1; return { cx: x * c - y * s, cy: x * s + y * c, size: Math.max(d - a, e - b) * 2, angle };
};
/** The middle of all points of a hand, which a stretched finger hardly moves, and a frame around it that covers them all. */
export const boxOf = (p: ArrayLike<number>): Spot => {
  const r = turnOf(p), c = Math.cos(r), s = Math.sin(r); let x = 0, y = 0, w = 0, h = 0; for (let i = 0; i < 21; i++) { x += p[3 * i] / 21; y += p[3 * i + 1] / 21; }
  for (let i = 0; i < 21; i++) { const u = p[3 * i] - x, v = p[3 * i + 1] - y; w = Math.max(w, Math.abs(u * c + v * s)); h = Math.max(h, Math.abs(v * c - u * s)); }
  return [x, y, w * 2, h * 2, r];
};

/** A hand where the body model sees one: its place, how large a hand of that person is, and how surely it shows. */
export interface Wrist { roi: Roi; seen: number }
export const wristsOf = (b: Body): Record<Side, Wrist> => {
  const at = (i: number): [number, number] => [b.points[3 * i], b.points[3 * i + 1]];
  const one = (elbow: number, wrist: number, little: number, index: number): Wrist => {
    const e = at(elbow), w = at(wrist), p = at(little), q = at(index), k = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], arm = Math.hypot(w[0] - e[0], w[1] - e[1]), hand = Math.hypot(k[0] - w[0], k[1] - w[1]), [dx, dy] = hand > b.size * 0.05 ? [k[0] - w[0], k[1] - w[1]] : arm > 1 ? [w[0] - e[0], w[1] - e[1]] : [0, 1];
    return { roi: { cx: (w[0] + k[0]) / 2, cy: (w[1] + k[1]) / 2, size: b.size * 0.5, angle: Math.atan2(dx, -dy) }, seen: Math.min(b.seen[wrist], b.seen[index]) };
  };
  return { left: one(13, 15, 17, 19), right: one(14, 16, 18, 20) };
};

/** Two body models that look at the same person: the mean where they agree, else the one nearer to where the hand was. */
const both = (a: Record<Side, Wrist>, b: Record<Side, Wrist>, last?: Record<Side, Wrist>): Record<Side, Wrist> => {
  const one = (k: Side): Wrist => { const p = a[k], q = b[k], was = last?.[k].roi; if (apart(p.roi, q.roi) > 0.7) return was ? (apart(p.roi, was) < apart(q.roi, was) ? p : q) : p.seen > q.seen ? p : q; return { roi: { ...p.roi, cx: (p.roi.cx + q.roi.cx) / 2, cy: (p.roi.cy + q.roi.cy) / 2, size: (p.roi.size + q.roi.size) / 2 }, seen: Math.max(p.seen, q.seen) }; };
  return { left: one('left'), right: one('right') };
};

export class HandTracker {
  private ort!: Runtime; private palms!: Net; private net!: Net;
  private hands: (Hand & { move: [number, number]; age: number; off: number; own: number })[] = []; private n = 0; private id = 0; private lost = -99; private tile = 0; private rest = [0, 0];
  static async create(ort: unknown, load: Load, o: object = {}) { const t = new HandTracker(); t.ort = ort as Runtime; t.palms = await t.ort.InferenceSession.create(await load('hand-finder.onnx'), o); t.net = await t.ort.InferenceSession.create(await load('hand-points.onnx'), o); return t; }
  /** At a cut, or before another stretch. */
  cut() { this.hands = []; this.n = 0; this.lost = -99; this.rest = [0, 0]; }

  /** Palms in one square of the picture. */
  private async square(f: Frame, cx: number, cy: number, size: number, min: number): Promise<{ score: number; roi: Roi }[]> {
    const S = 192, a = brighten(crop(f, cx, cy, size, 0, S, new Float32Array(3 * S * S))), o = await this.palms.run({ [this.palms.inputNames[0]]: new this.ort.Tensor('float32', a, [1, S, S, 3]) }), v = Object.values(o), c = v.find((x) => x.data.length === 2016)!.data, r = v.find((x) => x.data.length === 2016 * 18)!.data, out: { score: number; roi: Roi }[] = [];
    const X = (x: number) => (x - 0.5) * size + cx, Y = (y: number) => (y - 0.5) * size + cy;
    for (let i = 0; i < 2016; i++) {
      const score = sigmoid(c[i]); if (score < min) continue;
      const at = (j: number): [number, number] => [X(r[18 * i + j] / S + CELLS[i][0]), Y(r[18 * i + j + 1] / S + CELLS[i][1])], [x, y] = at(0), w = (r[18 * i + 2] / S) * size, h = (r[18 * i + 3] / S) * size, p = at(4), q = at(8), angle = Math.atan2(q[0] - p[0], p[1] - q[1]);
      out.push({ score, roi: { cx: x + Math.sin(angle) * h * 0.5, cy: y - Math.cos(angle) * h * 0.5, size: Math.max(w, h) * 2.6, angle } });
    }
    return out;
  }
  /** Hands in the whole picture and, as they are often small, in squares of its shorter side. `tile`: only that one of them. */
  async find(f: Frame, tile = -1, min = 0.5) {
    const { width: W, height: H } = f, long = Math.max(W, H), short = Math.min(W, H), n = Math.max(2, Math.ceil((long / short) * 1.35)), all = await this.square(f, W / 2, H / 2, long, min);
    for (let k = 0; k < n; k++) if (tile < 0 || tile % n === k) { const u = short / 2 + ((long - short) * k) / (n - 1); all.push(...await this.square(f, W > H ? u : W / 2, W > H ? H / 2 : u, short, min)); }
    all.sort((a, b) => b.score - a.score); const out: typeof all = []; for (const x of all) if (out.every((y) => apart(x.roi, y.roi) > 0.3)) out.push(x); return out;
  }
  async points(f: Frame, r: Roi) {
    const S = 224, a = brighten(crop(f, r.cx, r.cy, r.size, r.angle, S, new Float32Array(3 * S * S))), o = await this.net.run({ [this.net.inputNames[0]]: new this.ort.Tensor('float32', a, [1, S, S, 3]) }), N = this.net.outputNames, l = o[N[0]].data, p = new Float32Array(63);
    for (let i = 0; i < 21; i++) { const [x, y] = uncrop(l[3 * i], l[3 * i + 1], r, S); p[3 * i] = x; p[3 * i + 1] = y; p[3 * i + 2] = (l[3 * i + 2] * r.size) / S; }
    return { points: p, score: o[N[1]].data[0], right: o[N[2]].data[0] };
  }
  /** The hands of one picture as somebody sees them who wants to tap one. */
  async look(f: Frame, hints: Wrist[] = []): Promise<Hand[]> {
    const out: Hand[] = []; for (const { roi } of [...hints.map((h) => ({ roi: h.roi })), ...await this.find(f)]) { const r = await this.points(f, roi); if (r.score < 0.5) continue; const h = { id: 0, ...r, roi: roiOf(r.points), size: roi.size / 2 }; if (out.every((x) => apart(x.roi, h.roi) > 0.3)) out.push(h); } return out;
  }
  /** The next picture. `hints`: where wrists are, for hands the finder does not see. */
  async next(f: Frame, hints: Wrist[] = [], most = 4): Promise<Hand[]> {
    const had = this.hands, now: typeof this.hands = [];
    const take = (r: Awaited<ReturnType<HandTracker['points']>>, was?: (typeof this.hands)[number]) => {
      const roi = roiOf(r.points), move: [number, number] = was ? [roi.cx - was.roi.cx, roi.cy - was.roi.cy] : [0, 0], h = { id: was?.id ?? ++this.id, ...r, roi, size: roi.size / 2, move, age: (was?.age ?? 0) + 1, off: !was ? 9 : (was.age > 1 ? Math.hypot(move[0] - was.move[0], move[1] - was.move[1]) : Math.hypot(...move)) / roi.size + (was.age > 4 ? Math.abs(r.right - was.own) * 0.5 : 0), own: was ? was.own + (r.right - was.own) * 0.15 : r.right };
      // Two on one hand: when hands cross, the wrong one is the one that did not go on as it had been going, or that has turned from a left hand into a right one.
      const twin = now.findIndex((x) => apart(x.roi, roi) < 0.18); if (twin >= 0) { if (h.off < now[twin].off) now[twin] = h; return; }
      now.push(h);
    };
    for (const h of had) {
      const far = Math.hypot(...h.move), k = far > h.roi.size * 0.5 ? (h.roi.size * 0.5) / far : 1, on = { ...h.roi, cx: h.roi.cx + h.move[0] * k, cy: h.roi.cy + h.move[1] * k };
      let r = await this.points(f, on); if (r.score < 0.5 && far > h.roi.size * 0.03) r = await this.points(f, h.roi); if (r.score >= 0.5) take(r, h);
    }
    if (now.length < had.length) this.lost = this.n;
    const near = (r: Roi) => had.filter((h) => !now.some((x) => x.id === h.id)).sort((a, b) => apart(a.roi, r) - apart(b.roi, r)).find((h) => apart(h.roi, r) < 0.6);
    for (const [k, h] of hints.entries()) { if (now.length >= most || now.some((x) => apart(x.roi, h.roi) < 0.45) || this.rest[k]-- > 0) continue; const r = await this.points(f, h.roi); if (r.score > 0.6) take(r, near(h.roi)); else this.rest[k] = 3; } // where nothing could be read, the next three pictures are left out
    if (now.length < most && (this.n % 10 === 0 || (this.n - this.lost < 30 && this.n % 2 === 0) || (!now.length && this.n % 3 === 0)))
      for (const { roi } of await this.find(f, this.n ? this.tile++ : -1)) { if (now.length >= most) break; if (now.some((x) => apart(x.roi, roi) < 0.35)) continue; const r = await this.points(f, roi); if (r.score > 0.5) take(r, near(roi)); }
    this.n++; this.hands = now; return now;
  }
}

// ---------- a whole stretch ----------

export interface HandLine { side: Side; parts: Record<string, (Spot | null)[]> }
interface Piece { id: number; at: Map<number, Hand>; right: number; body: number; first: number; last: number }

/** Collects what is seen picture by picture, and says at the end which pieces are the same hand. */
export class HandShot {
  private pieces = new Map<number, Piece>(); private wrists: { left: Wrist; right: Wrist }[] = []; private body: BodyTracker[] = []; private miss = 0; private fits = 0; private off = 0; private n: number; private t: HandTracker; private loadBody: () => Promise<BodyTracker[]>;
  constructor(t: HandTracker, loadBody: () => Promise<BodyTracker[]>, n: number) { this.t = t; this.loadBody = loadBody; this.n = n; t.cut(); }
  async see(f: Frame, i: number, dt: number) {
    // The body is only asked while a hand is missing; every few pictures is enough while nobody is there.
    let w: Record<Side, Wrist> | null = null;
    // Somebody who comes back after a while may be anywhere in the picture.
    if (!this.miss || this.miss % 2 === 0) { if (!this.body.length) this.body = await this.loadBody(); for (const y of this.body) { if (this.miss >= 24) { const [d] = await y.find(f, { min: 0.35 }); y.reset(); if (d) y.roi = d.roi; } const b = await y.next(f, { dt, smooth: false }); if (b) w = w ? both(w, wristsOf(b), this.wrists[i - 1] ?? this.wrists[i - 2]) : wristsOf(b); } if (w) { this.wrists[i] = w; this.miss = 0; } else this.miss++; } else this.miss++;
    for (const h of await this.t.next(f, w ? [w.left, w.right] : [])) {
      let body = 0;
      if (w) { const l = apart(w.left.roi, h.roi), r = apart(w.right.roi, h.roi); if (Math.min(l, r) < 0.6) { this.fits++; if (Math.abs(l - r) > 0.25) body = l < r ? -2 : 2; } else this.off++; }
      let p = this.pieces.get(h.id); if (!p) this.pieces.set(h.id, (p = { id: h.id, at: new Map(), right: 0, body: 0, first: i, last: i })); p.at.set(i, h); p.right += h.right - 0.5; p.body += body; p.first = Math.min(p.first, i); p.last = Math.max(p.last, i);
    }
  }
  /** One line for each hand. With one person in the picture these are a left and a right one, however often they leave. */
  done(): HandLine[] {
    // Hands alone in the picture can make the body model see somebody who is not there. Where a third of the hands are nowhere near its wrists, it is not listened to: some always lie near one by chance.
    if (this.off > 3 && this.off * 2 > this.fits && this.fits + this.off > this.n * 0.2) this.wrists = []; else for (const p of this.pieces.values()) p.right += p.body;
    const all = [...this.pieces.values()].filter((p) => p.at.size > 2 || this.n < 4).sort((a, b) => b.at.size - a.at.size), busy = new Map<number, number>(); for (const p of all) for (const i of p.at.keys()) busy.set(i, (busy.get(i) ?? 0) + 1);
    let crowd = 0; for (const n of busy.values()) if (n > 2) crowd++;
    const crowded = crowd > busy.size * 0.05, clash = (a: Piece, b: Piece) => { let n = 0; for (const i of a.at.keys()) if (b.at.has(i)) n++; return n > 2; }, sideOf = (p: Piece): Side => (p.right > 0 ? 'right' : 'left'), lines: { side: Side; list: Piece[] }[] = [];
    if (!crowded) {
      lines.push({ side: 'left', list: [] }, { side: 'right', list: [] });
      for (const p of all) { const k = p.right > 0 ? 1 : 0, l = [lines[k], lines[1 - k]].find((q) => !q.list.some((x) => clash(x, p))); l?.list.push(p); }
    } else for (const p of all) { // several people: a piece goes on where another ended close by
      const near = (q: Piece) => { const [a, b] = q.last < p.first ? [q, p] : [p, q], gap = b.first - a.last; return gap > 0 && gap < 45 && apart(a.at.get(a.last)!.roi, b.at.get(b.first)!.roi) < 0.8; }, l = lines.find((q) => q.side === sideOf(p) && !q.list.some((x) => clash(x, p)) && q.list.some(near));
      if (l) l.list.push(p); else lines.push({ side: sideOf(p), list: [p] });
    }
    // Wrists tremble more than hands move. Steadied against the size of the body, not of the hand.
    const calm = (k: Side) => { const t: (Points | null)[] = Array.from({ length: this.n }, (_, i) => {
      // A wrist that jumps away for a picture or two is a mistake: the middle one of five counts.
      const near = [i - 2, i - 1, i, i + 1, i + 2].flatMap((j) => this.wrists[j]?.[k].roi ?? []), of = (f: (r: Roi) => number) => { const l = near.map(f).sort((a, b) => a - b); return (l[(l.length - 1) >> 1] + l[l.length >> 1]) / 2; };
      return this.wrists[i] ? { points: Float32Array.of(of((r) => r.cx), of((r) => r.cy), of((r) => r.size)), size: this.wrists[i][k].roi.size * 2 } : null;
    }); return smoothTrack(t, { maxGap: 8 }); }, still = { left: calm('left'), right: calm('right') };
    return lines.map(({ side, list }) => {
      const empty = (): (Spot | null)[] => new Array(this.n).fill(null), parts: Record<string, (Spot | null)[]> = { hand: empty(), pinch: empty(), thumb: empty(), index: empty(), middle: empty(), ring: empty(), little: empty() };
      for (const p of list) for (const [i, h] of p.at) {
        if (parts.hand[i]) continue; const q = h.points, s = boxOf(q), z = h.size * 0.2, w = this.wrists[i]?.[side]; if (w && !crowded && (w.seen > 0.7 ? apart(w.roi, h.roi) > 1 : p.at.size < 12 && apart(w.roi, h.roi) > 0.35)) continue; // it holds on to something else, or saw a hand in a fold for a moment
        parts.hand[i] = s; for (const [k, j] of Object.entries(TIPS)) parts[k][i] = [q[3 * j], q[3 * j + 1], z, z, s[4]];
        parts.pinch[i] = [(q[12] + q[24]) / 2, (q[13] + q[25]) / 2, z * 1.5, z * 1.5, s[4]];
      }
      if (!crowded) for (let i = 0; i < this.n; i++) { const w = this.wrists[i]?.[side], q = still[side][i]?.points; if (!parts.hand[i] && q && (!w || w.seen > 0.08)) parts.hand[i] = [q[0], q[1], q[2] * 0.42, q[2] * 0.42, 0]; }
      return { side, parts };
    }).filter((l) => l.parts.hand.filter(Boolean).length > 2 || this.n < 4);
  }
}
