// How a text comes, moves while it stands, and goes. Every way our editor knows is drawn with our own text engine and laid
// over what the video shows; the closest one wins, with its length and its first and last moment.
import { ANIM_IN as ALL_IN, ANIM_LOOP as ALL_LOOP, isWarp } from '../../core/catalog.ts';
import { pose } from '../../core/geometry.ts';
import { type Clip, type TextStyle, newClip } from '../../core/model.ts';
import type { Yuv } from './look.ts';
import { type Frame, median } from './pixels.ts';
import { TextPainter, canvas } from './render.ts';

// Moves that change the picture itself are drawn by shaders, which the reader does not run: it looks for the others.
/** Moves for clips that came later: what is read from a video keeps to the ones it was measured with. */
const LATER = new Set(['swipe', 'rotate', 'spring', 'shakein', 'popup', 'wigglein', 'floatin', 'tumble', 'jump']);
const ANIM_IN = ALL_IN.filter((a) => !isWarp(a.id) && !LATER.has(a.id)), ANIM_LOOP = ALL_LOOP.filter((a) => !isWarp(a.id) && !LATER.has(a.id) && !a.id.startsWith('c-'));

export interface Ink { colours: Yuv[]; tall: number; edge?: Yuv | null } // tall: height of the letters as a share of the frame's width; edge: outline colour, when letters and outline are watched as one
/** How much each place of the frame shows the letters' colour, 0..1, on a small map. */
export interface Seen { t: number; w: number; h: number; d: Float32Array }
export const MAP = 240;

/** `rows`: the only part worth looking at, as shares of the height. */
export const seenIn = (f: Frame, ink: Ink, w = MAP, rows: [number, number] = [0, 1]): Seen => {
  const h = Math.round((w * f.h) / f.w), n = w * h, py = new Float32Array(n), pu = new Float32Array(n), pv = new Float32Array(n), k = f.w / w, W2 = w + 1, sy = new Float32Array(W2 * (h + 1)), su = new Float32Array(W2 * (h + 1)), sv = new Float32Array(W2 * (h + 1)), uh = f.u.length / f.uw;
  const X0 = new Int32Array(w), X1 = new Int32Array(w), XC = new Int32Array(w); for (let x = 0; x < w; x++) { X0[x] = Math.min(f.w - 1, (x * k) | 0); X1[x] = Math.min(f.w, Math.max(X0[x] + 1, ((x + 1) * k) | 0)); XC[x] = Math.min(f.uw - 1, ((x + 0.5) * k) >> 1); }
  const R = Math.max(3, Math.round(ink.tall * w * 0.9)), a0 = Math.max(0, Math.floor(rows[0] * h)), a1 = Math.min(h, Math.ceil(rows[1] * h)), b0 = Math.max(0, a0 - R), b1 = Math.min(h, a1 + R + 1);
  for (let y = b0, i = b0 * w; y < b1; y++) {
    const y0 = Math.min(f.h - 1, (y * k) | 0), y1 = Math.min(f.h, Math.max(y0 + 1, ((y + 1) * k) | 0)), cr = Math.min(uh - 1, ((y + 0.5) * k) >> 1) * f.uw; let ry = 0, ru = 0, rv = 0;
    for (let x = 0; x < w; x++, i++) {
      const x0 = X0[x], x1 = X1[x]; let s = 0; for (let q = y0; q < y1; q++) for (let p = q * f.w + x0, e = q * f.w + x1; p < e; p++) s += f.y[p];
      const c = cr + XC[x], up = y * W2 + x + 1, dn = up + W2;
      ry += py[i] = s / ((y1 - y0) * (x1 - x0)); ru += pu[i] = f.u[c]; rv += pv[i] = f.v[c];
      sy[dn] = sy[up] + ry; su[dn] = su[up] + ru; sv[dn] = sv[up] + rv;
    }
  }
  const d = new Float32Array(n), cs = ink.colours, nc = cs.length, E = ink.edge;
  // How far a colour is from the letters', squared. With an outline: from any mix of the two, because small letters blur into their outline.
  const off = (y: number, u: number, v: number) => { let m = 1e12; for (let q = 0; q < nc; q++) { const c = cs[q]; let p = y - c[0], r = (u - c[1]) * 1.5, s = (v - c[2]) * 1.5; if (E) { const a = E[0] - c[0], b = (E[1] - c[1]) * 1.5, d = (E[2] - c[2]) * 1.5, k = Math.max(0, Math.min(1, (p * a + r * b + s * d) / (a * a + b * b + d * d + 1))); p -= k * a; r -= k * b; s -= k * d; } const g = p * p + r * r + s * s; if (g < m) m = g; } return m; };
  for (let y = a0, i = a0 * w; y < a1; y++) {
    const b = Math.max(0, y - R) * W2, e = Math.min(h, y + R + 1) * W2, rows = (e - b) / W2;
    for (let x = 0; x < w; x++, i++) {
      const near = off(py[i], pu[i], pv[i]);
      if (near > 40000) continue;
      const a = x > R ? x - R : 0, c = x + R + 1 < w ? x + R + 1 : w, m = (c - a) * rows, By = (sy[e + c] - sy[b + c] - sy[e + a] + sy[b + a]) / m, Bu = (su[e + c] - su[b + c] - su[e + a] + su[b + a]) / m, Bv = (sv[e + c] - sv[b + c] - sv[e + a] + sv[b + a]) / m;
      const base = off(By, Bu, Bv);
      const v = 1.06 - Math.sqrt(near) / Math.max(30, Math.sqrt(base) * 1.25); if (v > 0) d[i] = v > 1 ? 1 : v;
    }
  }
  return { t: f.t, w, h, d };
};
const half = (s: Seen): Seen => { const w = s.w >> 1, h = s.h >> 1, d = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * 2 * s.w + x * 2; d[y * w + x] = (s.d[i] + s.d[i + 1] + s.d[i + s.w] + s.d[i + s.w + 1]) / 4; } return { t: s.t, w, h, d }; };

/** The clip with everything but the letters' own shape made invisible. */
const bare = (st: TextStyle, body: boolean): TextStyle => ({ ...st, color: st.color.length > 7 && st.color.endsWith('00') ? '#ffffff00' : '#ffffff', gradient: '', strokeColor: body || (st.color.endsWith('00') && st.color.length > 7) ? '#ffffff' : '#00000000', shadowColor: '#00000000', bg: '#00000000', highlight: '#00000000' });
/** Alpha of the drawn letters inside the smallest upright area that holds them. */
interface Drawn { a: Uint8ClampedArray; x: number; y: number; w: number; h: number }
const NOTHING: Drawn = { a: new Uint8ClampedArray(0), x: 0, y: 0, w: 0, h: 0 };
class Stage {
  private x: OffscreenCanvasRenderingContext2D; private p: TextPainter | null = null; private key: unknown = null; private old: [number, number, number, number] | null = null;
  readonly h: number;
  constructor(readonly w: number, private PW: number, private PH: number, h: number) { this.h = h; this.x = canvas(w, h, true); }
  draw(c: Clip, t: number): Drawn {
    if (this.key !== c.text) { this.p = new TextPainter(c, this.PW, this.PH, this.w / this.PW); this.key = c.text; }
    const p = this.p!; p.clip = c; if (this.old) this.x.clearRect(this.old[0], this.old[1], this.old[2] - this.old[0], this.old[3] - this.old[1]);
    const b = (this.old = p.bounds(t, this.w, this.h)); if (!b) return NOTHING;
    p.draw(this.x, t); const w = b[2] - b[0], h = b[3] - b[1];
    return { a: this.x.getImageData(b[0], b[1], w, h).data, x: b[0], y: b[1], w, h };
  }
}
/** Sum of squared differences between what is seen and what is drawn, over the whole picture, less what an empty drawing would give: below 0 when the drawing explains something. */
const miss = (s: Seen, { a, x, y, w, h }: Drawn) => {
  // What also shows just above and below the drawn letters is not letters: it is taken off everywhere, and such a frame counts for less.
  let e = 0, vd = 0, v1 = 0, off = 0, k0 = 0; const rim = Math.max(1, h * 0.14);
  for (let r = 0, j = 3; r < h; r++) { const edge = r < rim || r >= h - rim; for (let i = (y + r) * s.w + x, z = i + w; i < z; i++, j += 4) { const k = a[j]; if (k > 12) { const v = k / 255; e += v * v; vd += v * s.d[i]; v1 += v; } else if (edge) { off += s.d[i]; k0++; } } }
  const b = Math.min(0.8, k0 ? off / k0 : 0);
  return (1 - b) * e - 2 * (vd - b * v1);
};
const size = (d: Drawn) => { let e = 0; for (let j = 3; j < d.a.length; j += 4) e += d.a[j] * d.a[j]; return e / 65025; };
/** The same, only where the resting letters `f` are solid. */
const under = (s: Seen, f: Drawn, d: Drawn = f) => { let e = 0; for (let r = 0, j = 3; r < f.h; r++) for (let i = (f.y + r) * s.w + f.x, z = i + f.w; i < z; i++, j += 4) if (f.a[j] > 90) { const v = s.d[i] - d.a[j] / 255; e += v * v; } return e; };
const between = (d: Drawn, f: Drawn) => { let e = 0; for (let r = 0, j = 3; r < f.h; r++) for (let c = 0; c < f.w; c++, j += 4) if (f.a[j] > 90) { const X = f.x + c - d.x, Y = f.y + r - d.y, v = (f.a[j] - (X >= 0 && Y >= 0 && X < d.w && Y < d.h ? d.a[(Y * d.w + X) * 4 + 3] : 0)) / 255; e += v * v; } return e; };

export interface Move { id: string; dur: number; edge: number; gain: number } // edge: first (or last) moment of the clip

/** What a move has to do better than a plain fade before it is believed, in shares of the text for every frame: rare moves more than common ones. */
const RARE = new Set(['cornerTL', 'cornerTR', 'cornerBL', 'cornerBR', 'squash', 'stretch', 'tv', 'spinzoom', 'roll', 'pendulum', 'tilt', 'flipv', 'spiral', 'box', 'unfoldH', 'flicker', 'glitch', 'whip', 'rush', 'lspin', 'swing', 'spin']), COMMON = new Set(['up', 'down', 'left', 'right', 'grow', 'shrink', 'pop', 'type', 'words', 'lfade', 'wipe']);
const FAR = new Set(['up', 'down', 'left', 'right', 'fromtop', 'frombottom', 'cornerTL', 'cornerTR', 'cornerBL', 'cornerBR', 'stomp', 'bounce', 'squash', 'roll', 'whip', 'rush', 'spinzoom', 'stretch']);
/** What nearly all fast words do: they are tried first, and when one of them explains what is seen, the rest is left alone. */
const USUAL = new Set(['fade', 'focus', 'pop', 'up', 'down', 'left', 'right', 'nudgeU', 'nudgeD', 'grow', 'shrink', 'softgrow', 'type', 'words', 'wfade', 'wipe', 'lfade']);
const READY = new Map<string, number>(); // when a way in is as good as over, as a share of its length
const odd = (id: string) => (id === 'fade' ? 0 : RARE.has(id) ? 0.022 : COMMON.has(id) ? 0.006 : 0.011);

export class Mover {
  /** For developers: hears how close the best guesses were. */
  static note: ((x: unknown) => void) | null = null;
  /** Letters and outline watched as one shape. */
  body = false;
  private big: Stage; private small: Stage; private tiny: Stage;
  constructor(private PW: number, private PH: number, h: number) { this.big = new Stage(MAP, PW, PH, h); this.small = new Stage(MAP >> 1, PW, PH, h >> 1); this.tiny = new Stage(MAP >> 2, PW, PH, h >> 2); }
  private clip(base: Clip, o: Partial<Clip>): Clip { return { ...base, ...o }; }

  /**
   * The way in (or out, with `out`). `fs`: maps in rising time from well before the first sign to well after it stands.
   * `base` stands still at the right place. `rest`: how far maps differ from the still text while it stands. `brief`: a quick caption, not worth a long look.
   */
  edge(base: Clip, fs: Seen[], out: boolean, rest: number, brief: boolean): Move {
    const still = this.clip(base, { text: bare(base.text!, this.body), start: -1e4, dur: 2e4, animIn: '', animOut: '', animLoop: '' }), A = this.big.draw(still, 0), full = Math.max(1, size(A)), seq = out ? [...fs].reverse() : fs, dt = median(seq.slice(1).map((s, i) => Math.abs(s.t - seq[i].t))) || 1 / 30, sign = out ? -1 : 1;
    // Only what lies under the resting letters says when the text is there; the rest of the picture may change as it likes.
    const q = seq.map((f) => under(f, A) / full), empty = median(q.slice(0, Math.max(1, Math.min(4, q.length >> 2)))), calm = Math.max(rest, median(q.slice(-3)));
    if (empty < calm + 0.12) return { id: '', dur: 0.5, edge: NaN, gain: 0 }; // too busy to tell
    let b = q.length - 1; while (b > 0 && q[b - 1] <= calm + (empty - calm) * 0.14) b--;
    // The first moment anything happens there: a swinging text may pass through its place more than once.
    let a = 0; while (a < b && !(q[a] < empty - (empty - calm) * 0.2 && (a + 1 >= b || Math.abs(q[a + 1] - empty) > (empty - calm) * 0.05))) a++;
    const T1 = seq[b].t, T0 = seq[Math.max(0, a - 1)].t, cutAt = seq[b].t + (out ? dt : 0);
    const none = { id: '', dur: 0.5, edge: cutAt, gain: 0 };
    if (calm > (brief ? 0.42 : 0.6)) return none; // hardly to be seen even while it stands: whatever looks like a move is guesswork
    // `a - 1` is the last empty moment and `b` the first complete one. Next to each other: it simply appears, or it shoots in from far away.
    const half2 = q.slice(a, b).filter((v) => v > calm + (empty - calm) * 0.13 && v < empty - (empty - calm) * 0.13).length; // moments it is neither away nor there
    // Most of the change within one frame of a dense look: that is a cut, whatever the picture behind does before and after.
    const jump = dt < 0.06 && q.some((v, i) => i > 0 && q[i - 1] - v > (empty - calm) * 0.62), still0 = Math.max(half2 >= 3 ? 0.02 : half2 === 2 ? 0.12 : 0.35, jump ? 0.65 : 0);
    const sudden = b - a < 1; if (sudden && brief) return none;
    const span = Math.abs(T1 - T0), lo = Math.max(0, a - Math.round(0.45 / dt)), hi = Math.min(seq.length, b + 3), win = seq.slice(lo, hi), pick = win.length <= 9 ? win : Array.from({ length: 9 }, (_, i) => win[Math.round((i * (win.length - 1)) / 8)]), less = pick.map(half), least = less.map(half), base0 = this.clip(base, { text: still.text, animIn: '', animOut: '', animLoop: '' });
    const make = (id: string, dur: number, e: number) => (out ? this.clip(base0, { start: e - 60, dur: 60, animOut: id, animOutDur: dur }) : this.clip(base0, { start: e, dur: 60, animIn: id, animInDur: dur }));
    const slack = (e: number) => Math.max(0, ((T0 - e) * sign) / dt - 2) * 0.015; // time claimed before anything shows
    const cost = (st: Stage, fs2: Seen[], c: Clip) => { let s = 0; for (const f of fs2) s += miss(f, st.draw(c, f.t)); return s; };
    const steps = seq.slice(Math.max(0, a - 1), b + 1).map((s) => s.t + (out ? dt : 0));
    // First on tiny maps, where words are smudges: a smudge in roughly the right place already counts, so a loose grid of lengths and times is enough.
    interface Try { id: string; dur: number; e: number; c: number }
    const S = Math.max(1, between(NOTHING, A)), Z = Math.max(1, size(this.tiny.draw(still, 0))), lines = base.text!.text.includes('\n'); let tries: Try[] = [];
    const tryAll = (ids: string[]) => { for (const id of ids) {
      if ((id === 'rows' && !lines) || (sudden && !FAR.has(id))) continue;
      // When this move is as good as over, as a share of its own length.
      const N = 16, key = `${id}|${Math.min(3, base.text!.text.split(/\s+/).length)}|${lines}`; let v1 = READY.get(key)!;
      if (!v1) { const v = Array.from({ length: N }, (_, i) => between(this.big.draw(make(id, 1, 0), out ? -(i + 0.5) / N : (i + 0.5) / N), A) / S); let i1 = N - 1; while (i1 > 0 && v[i1 - 1] < 0.14) i1--; READY.set(key, (v1 = Math.max(0.12, (i1 + 0.5) / N))); }
      const seen2: Try[] = [], wild = FAR.has(id) || RARE.has(id);
      for (const d of [0.15, 0.24, 0.38, 0.58, 0.85, 1.25]) if (v1 * d < span * 2.2 + 0.25) for (const s of wild ? [-3, -2.2, -1.5, -0.8, 0, 0.8, 1.5] : [-1.5, 0, 1.5]) { const e = T1 - sign * v1 * d + s * dt, c = cost(this.tiny, least, make(id, d, e)) / Z + slack(e); seen2.push({ id, dur: d, e, c: c + odd(id) * least.length }); }
      // More than one starting point for moves that cross the picture or turn, because a near miss can look worse than something quite different.
      seen2.sort((p, r) => p.c - r.c); const took: Try[] = [];
      for (const t of seen2) { if (took.length >= (wild ? 3 : 1)) break; if (took.every((o) => Math.abs(Math.log(t.dur / o.dur)) > 0.15 || Math.abs(t.e - o.e) > dt * 2)) took.push(t); }
      tries.push(...took);
    } };
    const usual = ANIM_IN.map((q) => q.id).filter((id) => USUAL.has(id)), rest2 = ANIM_IN.map((q) => q.id).filter((id) => !USUAL.has(id));
    tryAll(usual); if ((!brief || sudden) && calm < 0.4) tryAll(rest2);
    const climb = (st: Stage, fs2: Seen[], o: Try, full2: number, steps2: [number, number][]) => {
      const plus = odd(o.id) * fs2.length; let cur = { ...o, c: cost(st, fs2, make(o.id, o.dur, o.e)) / full2 + plus + slack(o.e) };
      for (const [gd, ge] of steps2) for (let go = true, n = 0; go && n < 5; n++) { go = false; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]]) { const d = Math.max(0.08, Math.min(1.4, cur.dur * (1 + x * gd))), e = cur.e + y * ge * dt, c = cost(st, fs2, make(o.id, d, e)) / full2 + plus + slack(e); if (c < cur.c - 0.0005) { cur = { id: o.id, dur: d, e, c }; go = true; } } }
      return cur;
    };
    const mid = Math.max(1, size(this.small.draw(still, 0)));
    // Every move first finds its own best length and time, still on the tiny maps; only then are they compared.
    tries = tries.map((o) => climb(this.tiny, least, o, Z, [[0.3, 3], [0.15, 1.5]])).sort((p, r) => p.c - r.c).filter((o, i, all) => !all.slice(0, i).some((t) => t.id === o.id && Math.abs(t.e - o.e) < dt * 2 && Math.abs(Math.log(t.dur / o.dur)) < 0.2)).slice(0, brief ? 4 : 16).map((o) => climb(this.small, less, o, mid, [[0.25, 2], [0.12, 1], [0.06, 0.5]])).sort((p, r) => p.c - r.c);
    // The closest few again, sharper and with finer times.
    const use = win.length <= 16 ? win : win.filter((_, i) => i % 2 === 0); let top = { id: '', dur: 0.5, e: cutAt, c: Infinity }, plain = Infinity;
    for (const t of steps) { const c = cost(this.big, use, make('', 0.5, t)); if (c < plain) { plain = c; top = { id: '', dur: 0.5, e: t, c: c - (still0 + (0.005 + 0.03 * calm) * use.length) * full }; } }
    const flat = top, sharpened: typeof tries = [];
    for (const o of tries.filter((t, i, all) => all.findIndex((u) => u.id === t.id) === i).slice(0, brief ? 2 : 5)) { const cur = climb(this.big, use, o, full, [[0.06, 0.5]]); cur.c *= full; sharpened.push(cur); if (cur.c < top.c && cur.dur > 0.13) top = cur; }
    if (Mover.note) Mover.note({ out, calm: +calm.toFixed(2), empty: +empty.toFixed(2), T0: +T0.toFixed(2), T1: +T1.toFixed(2), n: use.length, q: q.map((v) => +v.toFixed(2)).join(' '), none: [flat.e.toFixed(2), (flat.c / full).toFixed(2)], best: sharpened.sort((p, r) => p.c - r.c).slice(0, 6).map((o) => `${o.id} ${o.e.toFixed(2)}+${o.dur.toFixed(2)} ${(o.c / full).toFixed(2)}`) });
    if (!top.id) return { ...none, edge: flat.e };
    return { id: top.id, dur: +top.dur.toFixed(2), edge: top.e, gain: (flat.c - top.c) / full / use.length };
  }

  /** What it does while it stands. `fs`: maps from that time; `ref`: the moment its place and size were measured. */
  loop(base: Clip, fs: Seen[], ref: number, rest: number): { id: string; clip: Clip } {
    const text = bare(base.text!, this.body), at0 = this.clip(base, { text, animIn: '', animOut: '', animLoop: '' }), less = fs.map(half);
    const run = (c: Clip, st: Stage, g: Seen[]) => { let s = 0; for (const f of g) s += miss(f, st.draw(c, f.t)); return s; };
    const all: { id: string; c: Clip; v: number }[] = [];
    for (const { id } of ANIM_LOOP) {
      if (['rainbow', 'sing', 'karaoke', 'wordpop'].includes(id)) continue; // told by their colours, not by their shape
      const c = this.clip(at0, { animLoop: id }), p = pose({ ...c, x: 0, y: 0, rotation: 0 }, ref), k = Math.max(0.4, Math.sqrt(Math.abs(p.sx * p.sy)) || 1);
      Object.assign(c, { scale: base.scale / k, x: base.x - (p.cx - 0.5), y: base.y - (p.cy - 0.5), rotation: base.rotation - p.rot });
      all.push({ id, c, v: run(c, this.small, less) });
    }
    all.sort((a, b) => a.v - b.v);
    const plain = run(at0, this.big, fs), F = Math.max(1, size(this.big.draw(at0, ref)));
    let top = { id: '', c: at0, v: plain }; for (const o of all.slice(0, 5)) { const v = run(o.c, this.big, fs); if (v < top.v) top = { ...o, v }; }
    Mover.note?.({ loop: top.id, plain: +(plain / F).toFixed(2), n: fs.length, rest: +rest.toFixed(2), best: all.slice(0, 5).map((o) => `${o.id} ${(run(o.c, this.big, fs) / F).toFixed(2)}`) });
    // A change of strength alone is easily the picture's doing.
    if (!top.id || rest > 0.42 || fs.length < 6 || plain - top.v < F * fs.length * (0.03 + 0.16 * rest + (['breathe', 'flicker', 'soft', 'glitch', 'turn', 'coin', 'jitter'].includes(top.id) ? 0.06 : 0))) return { id: '', clip: base };
    return { id: top.id, clip: { ...base, animLoop: top.id, scale: top.c.scale, x: top.c.x, y: top.c.y, rotation: top.c.rotation } };
  }
  /** Mean difference between maps and the still text, as a share of the text. */
  rest(base: Clip, fs: Seen[]) { const c = this.clip(base, { text: bare(base.text!, this.body), animIn: '', animOut: '', animLoop: '', start: -1e4, dur: 2e4 }), a = this.big.draw(c, 0), full = Math.max(1, size(a)); return median(fs.map((s) => under(s, a) / full)); }
}
export const clipOf = (text: TextStyle, o: Partial<Clip>) => newClip('text', { ...o, text });
