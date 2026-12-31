// Cutting one thing out of a clip. The model sees a window around the thing, not the whole picture, so that hands and
// feet are many of its cells large. It looks at as many pictures as the device has time for; to the pictures in between
// the outline is carried along the movement of the picture itself.
//
// The first mark says what the thing is. Every later one corrects what was followed up to it: what is tapped is added
// or taken away. From a correction the clip is followed again to both sides, up to the marks next to it.
//
// What is tapped apart from the thing, a stick in its hand or a bag on a strap, is followed as a thing of its own: as a
// part of the large one it would be lost after a few pictures. One outline holds them all.
import type { Tap } from '../../core/model.ts';
import { type Outline, packCells, unpackCells } from '../../engine/matte.ts';
import { WIDE, type Bounds, type Close, type Grid, type Rect, boundsOf, overlap, resample, roomIn, spread, squareAround, trim, windowFor } from './crop.ts';
import { type Grey, around, carry, flow, greyOf, steps } from './flow.ts';
import { type Answer, type Cutout, type Memory, type Seen, Thing } from './lib/cutout.js';
import { breath } from './breath.ts';
import type { Figures } from './net/figure.ts';
import type { Part } from './net/net.ts';
import type { View, Walk } from './reader.ts';
import { lap } from './laps.ts';
import { shares, tidy } from './tidy.ts';

export type Line = Outline & { sure: number }; // one picture's outline, packed, and how sure the model was
interface Look { grid: Grid; sure: number; seen: boolean; crop: Rect; grey: Grey[]; like?: number; parts: Float32Array[] } // parts: the model's numbers for each thing that is followed. like: how much of it the outline before, carried along, had right

/**
 * Where a shape `g` and an outline `p` (both n by n, 0 to 1) differ by more than an edge that lies a little to one side: a shoe, a hand,
 * the gap between two legs. 1 there, 0 where they agree or only the edge differs. The shape is rough, so along an edge the outline is right.
 */
export const apart = (p: Float32Array, g: Float32Array, n: number, thick: number): Uint8Array => {
  const far = new Float32Array(n * n), run = (seed: (i: number) => boolean) => { // steps to the nearest seed, in thirds
    for (let i = 0; i < far.length; i++) far[i] = seed(i) ? 0 : 1e4;
    for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { let v = far[i]; if (x) v = Math.min(v, far[i - 1] + 3); if (y) { v = Math.min(v, far[i - n] + 3); if (x) v = Math.min(v, far[i - n - 1] + 4); if (x < n - 1) v = Math.min(v, far[i - n + 1] + 4); } far[i] = v; }
    for (let y = n - 1, i = n * n - 1; y >= 0; y--) for (let x = n - 1; x >= 0; x--, i--) { let v = far[i]; if (x < n - 1) v = Math.min(v, far[i + 1] + 3); if (y < n - 1) { v = Math.min(v, far[i + n] + 3); if (x < n - 1) v = Math.min(v, far[i + n + 1] + 4); if (x) v = Math.min(v, far[i + n - 1] + 4); } far[i] = v; }
  };
  const t = thick * 3, out = new Uint8Array(n * n); run((i) => p[i] > 0.5 === g[i] > 0.5); const core = new Uint8Array(n * n); for (let i = 0; i < core.length; i++) if (far[i] > t) core[i] = 1; if (!core.includes(1)) return out;
  run((i) => core[i] === 1); for (let i = 0; i < out.length; i++) if (far[i] <= t + 3) out[i] = 1; return out;
};
/** The middles of separate patches (cells that are 1), the largest first: place, and how far the patch reaches from there. */
export const middles = (on: Uint8Array, n: number, most: number): { x: number; y: number; far: number }[] => {
  const seen = new Uint8Array(on.length), out: { x: number; y: number; far: number; size: number }[] = [];
  for (let s = 0; s < on.length; s++) if (on[s] && !seen[s]) {
    const l = [s]; seen[s] = 1; for (let k = 0; k < l.length; k++) { const i = l[k], x = i % n; for (const j of [x ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n]) if (j >= 0 && j < on.length && on[j] && !seen[j]) { seen[j] = 1; l.push(j); } }
    let mx = 0, my = 0; for (const i of l) { mx += i % n; my += Math.floor(i / n); } mx /= l.length; my /= l.length; let best = 1e9, at = s; for (const i of l) { const d = (i % n - mx) ** 2 + (Math.floor(i / n) - my) ** 2; if (d < best) { best = d; at = i; } } // the cell of the patch that is nearest to its middle
    const x = at % n, y = Math.floor(at / n); let far = 0; for (const i of l) far = Math.max(far, Math.hypot(i % n - x, Math.floor(i / n) - y)); out.push({ x, y, far, size: l.length });
  }
  return out.sort((a, b) => b.size - a.size).slice(0, most).map(({ x, y, far }) => ({ x, y, far }));
};
/** The same from bytes: a loop, for a call for each cell takes ten times as long. */
const shade = (m: Uint8Array): Float32Array => { const v = new Float32Array(m.length); for (let i = 0; i < v.length; i++) v[i] = m[i] / 255; return v; };
/** Numbers of a model from shares, for an outline that did not come from it. */
const numbers = (g: Grid): Float32Array => { const v = new Float32Array(g.v.length); for (let i = 0; i < v.length; i++) v[i] = (g.v[i] - 0.5) * 16; return v; };
const pack = (g: Grid, t: number, sure: number): Line => { const p = trim(g); return { t, rect: p.rect, w: p.w, h: p.h, bytes: packCells(p.cells, p.w, p.h), sure }; };
export const line = (r: { grid: Grid; sure: number }, t: number) => pack(r.grid, t, r.sure);
export const opened = (l: Outline, rect: Rect, n: number): Grid => spread({ rect: l.rect, w: l.w, h: l.h, cells: unpackCells(l.bytes, l.w, l.h) }, rect, n);
const blend = (a: Grid, b: Grid, u: number): Grid => ({ ...a, v: a.v.map((v, i) => v + (b.v[i] - v) * u) });

interface Lack { x: number; y: number; far: number; in: Float32Array } // a part that the shape of a person shows and the outline lost, in cells of the look
/** All that following needs to go on from one picture: plain numbers, so that they can be stored and handed to another worker. */
export interface Rest { i: number; last: Look; ease: number; drift: [number, number]; long: number; turn: number; things: { marked: Memory[]; past: Memory[] }[] }
const own = (m: Memory): Memory => ({ ...m, tokens: m.tokens.slice(), pos: m.pos.slice(), pointer: m.pointer.slice() }); // never a window onto the model's whole memory

/** A picture that was marked, and what later pictures need to know of it. */
export interface Marked extends Look { minds: Memory[]; learn: () => Promise<Memory[]> } // minds: empty until learnt, which takes a while and is only needed for following
const most = (a: Float32Array[]) => { const m = Float32Array.from(a[0]); for (const b of a.slice(1)) for (let i = 0; i < m.length; i++) if (b[i] > m[i]) m[i] = b[i]; return m; };
const count = (m: Float32Array) => { let n = 0; for (const v of m) if (v > 0) n++; return n; };

/** Pictures are kept in a few sizes only, so that their canvases are used again. */
const kept = (n: number) => Math.ceil(n / 128) * 128;
const THIN = 1 / 45; // seconds between pictures below which not every one needs its own outline
const NEAR = 2; // cells, 32 to a look, around a person's shape in which the look is worked out finely
const THICK = 0.015; // of the person's longer side
const AGREE = 0.92; // how alike what comes from both sides is below which the shape of a person is asked too
const LESS = 0.1; // the same where it lacks something: it misses pale shoes on pale ground, so it adds more than it takes away
const SHAPE = 0.4; // how much the shape of a person counts beside what is remembered of this one
export class Cutter {
  private k: Cutout; private W: number; private H: number;
  private seen: { key: string; crop: Rect; f: Promise<Seen> }[] = [];
  private last: { key: string; asked: string; got: Marked }[] = []; // the last answers on one picture, for one more point or one less
  private things: Thing[] = []; private turn = 0; // the last few pictures the model has looked at
  private usual: number;
  constructor(k: Cutout, W: number, H: number) { this.k = k; this.usual = k.usual ??= k.memory; this.W = W; this.H = H; }
  /** Where the thing came back into the picture: from the last one it was seen in to the one it was found in again, and all that is needed to go back from there. */
  back: { gone: number; at: number; last: Look; rest: Rest }[] = [];
  walked = 0; // how often the way to a next look was planned
  hits = 0; looks = 0; spent = 0; // looks since the caller set them back, and what they took together, in milliseconds
  eye = 0; // milliseconds the last look at a picture took, without what follows it
  fine = 192; // cells across in which movement is looked for
  place: Rect = [0, 0, 1, 1]; // where it was seen last
  private trend: [number, number] = [0, 0]; // and how far it goes from picture to picture
  low = 0.84; torn = 0.72; // how alike two looks are below which the next one comes sooner, and below which pictures between them are looked at too
  close: Close = WIDE;
  again = false; // each answer is asked for once more, with a frame around it
  /** The shape of a person in a square picture, 256 cells a side, 0 to 1. Null: nobody there. (figure.ts) */
  figure: Figures['see'] | null = null; person = false; known: ((person: boolean) => void) | null = null; // known: told as soon as it is clear whether shapes are of use, for they take up memory
  /** The person around `b`, or null when it is none. `soon`: the next look waits for it, so it comes before those for the pictures between two looks. */
  private async body(v: View, b: Bounds, room = 1.25, soon = true): Promise<Grid | null> { const rect = squareAround(...b, room, 32), a = performance.now(), m = await this.figure!(() => v.px(rect, 256), soon, v.send?.(rect, 256)); lap('figure', a); return { rect, n: 256, v: shade(m) }; }
  /** Is it a whole person that is followed? Then the shape of a person says more about quick hands and feet than memory does. */
  private async isPerson(v: View, last: Look) { this.person = false; this.k.memory = this.usual; const b = this.figure && last.seen && boundsOf(last.grid); if (!b) return; const g = await this.body(v, b), like = g ? overlap(resample(last.grid, g.rect, 256), g) : 0; this.person = like > 0.8; this.k.memory = this.person ? 3 : this.usual; /* with the shape beside it fewer earlier pictures do as well */ this.known?.(this.person); if (!this.person) this.figure = null; console.info(`cut-out: ${this.person ? 'a person' : 'no person'}, ${like.toFixed(2)}`); }
  /** Half the width, in cells, from which on a difference is more than an edge. */
  private thick(b: Bounds, rect: Rect, n: number) { return Math.max(1, (Math.max(b[2] - b[0], b[3] - b[1]) / rect[2]) * n * THICK); }
  /** Hands and feet that the shape of the person shows and the outline `m` has lost since the last look. */
  private async lacks(m: Float32Array, v: View, crop: Rect, early: Promise<Grid | null> | null, came: (g: Grid) => Promise<Grid>, last: Look): Promise<Lack[]> {
    const n = this.k.side, p = shares(m), g = { rect: crop, n, v: p }, b = boundsOf(g); if (!b) return []; let f = await early; if (!f || !roomIn(f.rect, b, 1e9, 1e9, 0.04, 0, 9)) f = await this.body(v, b); if (!f || overlap(resample(g, f.rect, 256), f) < 0.6) return [];
    const q = resample(f, crop, n).v, on = apart(p, q, n, this.thick(b, crop, n)); for (let i = 0; i < on.length; i++) if (q[i] < 0.6 || p[i] > 0.5) on[i] = 0; 
    // Only what was there a moment ago is lost. All else that the shape shows may be a bag in the hand or the ground between two feet.
    const mid = last.seen ? middles(on, n, 4) : []; if (!mid.length) return []; const had = resample(await came(last.grid), crop, n).v;
    return mid.filter((z) => { let c = 0, h = 0; for (let i = 0; i < on.length; i++) if (on[i] && Math.hypot((i % n) - z.x, Math.floor(i / n) - z.y) <= z.far) { c++; h += had[i]; } return h > c * 0.35; }).map((z) => ({ ...z, in: q }));
  }
  /** Pictures that need no outline of their own: the mean of their neighbours is as good. `put` gets null for them. */
  left = new Set<number>();
  /** Many pictures a second and little change at the last look: every second one is not even kept. */
  private calm(last: Look, t: number[]) { return (last.like ?? 0) > 0.92 && Math.abs(t[1] - t[0]) < THIN; }
  private asked = 0; // how often a picture has been compared with those before: a look at a later one waits for these
  private later = new Set<Promise<Seen>>(); // looks begun ahead that are not done
  rests = 0; private kept = 0; // after how many calm looks one is kept in mind again
  lost = false; // out of sight at the last look
  /** Where it will be within the next pictures: the window, and as far on as it goes now. */
  coming(pictures: number): Rect { if (this.lost) return this.whole(); const [x, y, w, h] = this.place, dx = this.trend[0] * pictures, dy = this.trend[1] * pictures; return [x + Math.min(0, dx), y + Math.min(0, dy), w + Math.abs(dx), h + Math.abs(dy)]; }
  private whole(): Rect { return [0, 0, this.W, this.H]; }
  private window(b: Bounds, room?: number) { return windowFor(b, this.W, this.H, room, this.close); }
  private long = 0; // its longer side
  /** The window for the next look: the same as before, or a new one when it must jump. What the picture's rim cuts off is larger than what shows; it keeps its size for a while, or it would be lost on its way back in. */
  private towards(r: Rect, b: Bounds): Rect { const shows = Math.max(b[2] - b[0], b[3] - b[1]), cut = b[0] < 4 || b[1] < 4 || b[2] > this.W - 4 || b[3] > this.H - 4; this.long = cut ? Math.max(shows, this.long * 0.97) : shows; return roomIn(r, b, this.W, this.H, 0.1, this.long, this.close.loose) ? r : this.window(b, (1.6 * this.long) / Math.max(1, shows)); }
  /** A rectangle that reaches further by a share of its size to every side, as far as the picture goes. */
  private wider(r: Rect, by: number): Rect { const x = Math.max(0, r[0] - r[2] * by), y = Math.max(0, r[1] - r[3] * by); return [x, y, Math.min(this.W, r[0] + r[2] * (1 + by)) - x, Math.min(this.H, r[1] + r[3] * (1 + by)) - y]; }
  /** Where to look for something that is out of sight: the whole picture. Something small would be too small in that to be known again, so the looks take turns with parts of the picture, about four times as large as the thing was. */
  private seek(i: number): Rect {
    const all = this.whole(), s = Math.max(256, this.long * 4); if (!this.long || s > Math.max(this.W, this.H) * 0.8) return all;
    const w = Math.min(s, this.W), h = Math.min(s, this.H), nx = Math.ceil((this.W - w * 0.3) / (w * 0.7)), ny = Math.ceil((this.H - h * 0.3) / (h * 0.7)), [x, y, a, b] = this.place, near: Rect = [Math.max(0, Math.min(this.W - w, x + (a - w) / 2)), Math.max(0, Math.min(this.H - h, y + (b - h) / 2)), w, h], l: Rect[] = [near, all];
    for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) l.push([nx > 1 ? ((this.W - w) * k) / (nx - 1) : 0, ny > 1 ? ((this.H - h) * j) / (ny - 1) : 0, w, h]);
    return l[Math.floor(i / 4) % l.length];
  }
  /** How much more than the window is kept of the pictures between two looks. Something small may leave its window within a few pictures. */
  private spare(crop: Rect, drift: readonly number[] | null, far: number): number { if (Math.max(crop[2], crop[3]) > Math.max(this.W, this.H) * 0.6) return 0.125; const m = drift ? 0.15 + Math.max(Math.abs(drift[0]) / crop[2], Math.abs(drift[1]) / crop[3]) * far : 0.6; return m <= 0.125 ? 0.125 : m < 0.3 ? 0.3 : 0.6; }
  /** The part of the picture that holds the thing in both looks: the first one's window, unless the thing went out of it. */
  private both(a: Look, b: Look): Rect { const p = a.seen ? boundsOf(a.grid) : null, q = b.seen ? boundsOf(b.grid) : null; if (!p || !q || this.fits(a.crop, q, 0.03)) return a.crop; return windowFor([Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])], this.W, this.H, 1.3, this.close); }
  private fits(r: Rect, b: Bounds, share?: number) { return roomIn(r, b, this.W, this.H, share, 0, this.close.loose); }
  private features(v: View, key: string, crop: Rect): Promise<Seen> {
    const old = this.seen.findIndex((s) => s.key === key && s.crop.every((x, i) => Math.abs(x - crop[i]) < 0.5));
    if (old >= 0) { const [s] = this.seen.splice(old, 1); this.seen.push(s); return s.f; }
    const px = v.eyes(crop, this.k.size), a = performance.now(), f = this.k.see(px); void f.then(() => { this.eye = performance.now() - a; }, () => {}); this.seen.push({ key, crop, f }); f.catch(() => { this.seen = this.seen.filter((s) => s.f !== f); }); if (this.seen.length > 5) this.drop(this.seen.shift()!.f); return f;
  }
  private drop(f: Promise<Seen>) { void f.then((x) => this.k.free(x), () => {}); }
  /** Slow processors look for movement in fewer cells. Returns how many pictures a second are worth an outline of their own; those between take the mean. */
  pace(v: View): 62 | 31 { this.fine = 192; const g = steps(greyOf(v.grab(this.whole(), 192), 192)), all = new Uint8Array(192 * 192).fill(1); flow(g, g, all); const t = performance.now(); flow(g, g, all); if (performance.now() - t < 25) return 62; this.fine = 128; return 31; }
  forget() { this.last = []; for (const s of this.seen) this.drop(s.f); this.seen = []; }
  private tap(f: Seen, crop: Rect, taps: Tap[], prior: Float32Array | null = null) { const k = this.k.size; return this.k.tap(f, taps.map(([x, y]) => [((x - crop[0]) / crop[2]) * k, ((y - crop[1]) / crop[3]) * k]), taps.map((q) => q[2]), prior); }
  private cells(crop: Rect, taps: Tap[], n: number) { return taps.filter((q) => q[2] === 1).map(([x, y]): [number, number] => [((x - crop[0]) / crop[2]) * n, ((y - crop[1]) / crop[3]) * n]); }

  /** What points on one picture mean. With `prior`, the outline so far, they add to it or take away from it. `parts`: what is followed already, on this same picture. */
  async mark(v: View, key: string, taps: Tap[], prior: Grid | null, parts?: { crop: Rect; m: Float32Array[] }): Promise<Marked> {
    const framed = taps.filter((q) => q[2] > 1); if (prior && framed.length) prior = null; // a new frame says anew what the thing is
    const all = this.whole(), n = this.k.side, asked = JSON.stringify(taps); if (this.last[0]?.key !== key) this.last = []; let b = prior && boundsOf(prior);
    const same = prior ? null : this.last.find((x) => x.asked === asked), had = prior || !taps.length ? null : this.last.find((x) => x.asked === JSON.stringify(taps.slice(0, -1))); if (same) return same.got;
    // One more point on the same picture, within the window: the answer before is the best start, and one short step is enough.
    const more = had && taps[taps.length - 1][2] < 2 && taps.every((q) => q[0] > had.got.crop[0] && q[1] > had.got.crop[1] && q[0] < had.got.crop[0] + had.got.crop[2] && q[1] < had.got.crop[1] + had.got.crop[3]) ? had : null;
    if (more) b = boundsOf({ rect: more.got.crop, n, v: shares(more.got.parts[0]) });
    if (!b) {
      const f = await this.features(v, key, all), r = await this.points(f, all, taps); b = boundsOf({ rect: all, n, v: shares(r.mask) }) ?? [Math.min(...taps.map((q) => q[0])), Math.min(...taps.map((q) => q[1])), Math.max(...taps.map((q) => q[0])), Math.max(...taps.map((q) => q[1]))];
      if (framed.length === 2) b = [Math.min(b[0], framed[0][0]), Math.min(b[1], framed[0][1]), Math.max(b[2], framed[1][0]), Math.max(b[3], framed[1][1])];
    }
    for (const q of taps) if (q[2]) b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])];
    // The same window as for the tap before, as long as everything has room in it: then the model need not look again.
    const old = this.seen.filter((s) => s.key === key && s.crop.some((x, i) => x !== all[i])).at(-1)?.crop;
    let crop = more ? more.got.crop : old && this.fits(old, b, 0.05) ? old : this.window(b), f = await this.features(v, key, crop), masks: Float32Array[], r: Answer;
    if (prior) {
      const same = parts?.crop.every((x, i) => Math.abs(x - crop[i]) < 0.5), base = parts ? (same ? parts.m.map((m) => m.slice()) : parts.m.map((m) => numbers(resample({ rect: parts.crop, n, v: shares(m) }, crop, n)))) : [numbers(resample(prior, crop, n))];
      ({ masks, r } = await this.correct(f, crop, taps, base));
    } else {
      // The frame found on the whole picture tells the near look that all of the thing is meant, not only its shirt.
      const [p, q] = framed, apart = framed.length === 2 ? taps.filter((x) => x[2] === 1 && (x[0] < p[0] || x[1] < p[1] || x[0] > q[0] || x[1] > q[1])) : []; // outside the frame there is something else that is wanted too
      const near = (): Tap[] => [...(framed.length ? framed : [[b![0], b![1], 2], [b![2], b![3], 3]] as Tap[]), ...taps.filter((x) => x[2] < 2 && !apart.includes(x))], end = taps[taps.length - 1], had1 = more && (more.got.parts.length > 1 || (end[2] === 1 && more.got.parts.every((m) => m[this.cell(end, crop)] <= 0)));
      if (more && had1) ({ masks, r } = await this.correct(f, crop, [...taps.slice(0, -1).filter((x) => !x[2]), end], more.got.parts.map((m) => m.slice())));
      else {
        if (more) { r = await this.tap(f, crop, taps, more.got.parts[0]); tidy(r.mask, n, { taps: this.cells(crop, taps, n) }); } else r = await this.points(f, crop, near()); const e = boundsOf({ rect: crop, n, v: shares(r.mask) });
        if (e && !this.fits(crop, e, 0.02)) { b = e; crop = this.window(e); f = await this.features(v, key, crop); r = await this.points(f, crop, near()); } // it reached the rim: something was left out
        masks = [r.mask]; if (apart.length) ({ masks, r } = await this.correct(f, crop, [...taps.filter((x) => !x[2]), ...apart], masks));
      }
    }
    const learn = async () => { if (got.minds.length) return got.minds; for (const m of masks) { const q = new Thing(); await this.k.keep(f, q, m === masks[0] ? { ...r, mask: m } : { ...(await this.tap(f, crop, taps.filter((x) => x[2] < 2 && (x[2] === 0 || m[this.cell(x, crop)] > 0)), m)), mask: m }, ++this.turn, true); got.minds.push(q.marked[0]); } return got.minds; };
    const got: Marked = { minds: [], learn, ...(await this.look(v, crop, r, tidy(most(masks), n, { taps: this.cells(crop, taps, n) }), masks)) }; if (!prior) { this.last.push({ key, asked, got }); if (this.last.length > 8) this.last.shift(); } return got;
  }
  /** All points together, and once more with that answer in mind, which settles what the first try left open. */
  private async points(f: Seen, crop: Rect, taps: Tap[]) { let r = await this.tap(f, crop, taps); if (taps.length > 1) r = await this.tap(f, crop, taps, r.mask); tidy(r.mask, this.k.side, { taps: this.cells(crop, taps, this.k.side) }); return r; }
  private cell(q: Tap, crop: Rect) { const n = this.k.side, c = (v: number) => Math.max(0, Math.min(n - 1, Math.floor(v * n))); return c((q[1] - crop[1]) / crop[3]) * n + c((q[0] - crop[0]) / crop[2]); }
  /** Each point on its own, one after the other: what lies under it is added or taken away. The first of `masks` is the main thing. */
  private async correct(f: Seen, crop: Rect, taps: Tap[], masks: Float32Array[]): Promise<{ masks: Float32Array[]; r: Answer }> {
    const n = this.k.side, off = taps.filter((q) => q[2] === 0); let r: Answer | null = null;
    for (const q of taps) {
      const c = this.cell(q, crop), on = masks.findIndex((m) => m[c] > 0);
      if (q[2] === 1) {
        if (on >= 0) continue; const { one, at } = await this.alone(f, crop, q, off, count(masks[0]));
        if (one.mask[at] <= 0) { this.dot(masks[0], n, c, 6); continue; }
        if (count(one.mask) < count(masks[0]) * 0.5) { let near = 0; for (let i = 0; i < one.mask.length; i++) if (one.mask[i] > 0 && masks[0][i] > 0) near++; if (near < count(one.mask) * 0.3) { masks.push(one.mask); continue; } }
        r = await this.tap(f, crop, [q, ...off], masks[0]); for (let i = 0; i < r.mask.length; i++) masks[0][i] = Math.max(masks[0][i], r.mask[i]); if (masks[0][c] <= 0) this.dot(masks[0], n, c, 6);
      } else {
        if (on < 0) continue; const m = masks[on], size = count(m), was = m.slice(), one = await this.tap(f, crop, [[q[0], q[1], 1]]); tidy(one.mask, n, { taps: this.cells(crop, [[q[0], q[1], 1]], n) }); let both = 0; for (let i = 0; i < m.length; i++) if (m[i] > 0 && one.mask[i] > 0) both++;
        if (on > 0 && both > size * 0.5) { masks.splice(on, 1); continue; } // a thing of its own goes as a whole
        if (both < size * 0.45) { for (let i = 0; i < m.length; i++) if (one.mask[i] > -2) m[i] = Math.min(m[i], -one.mask[i]); } else {
          // The point alone means most of the thing. Together with places that surely stay it means the part.
          r = await this.tap(f, crop, [...this.sure(m, n, crop, q), q], m); for (let i = 0; i < m.length; i++) m[i] = Math.min(m[i], r.mask[i]);
        }
        if (count(m) < size * 0.3) m.set(was); if (m[c] > 0) this.dot(m, n, c, -6);
      }
    }
    return { masks, r: { ...(r ?? (await this.tap(f, crop, this.sure(masks[0], n, crop, [-1e6, -1e6, 0]), masks[0]))), mask: masks[0] } };
  }
  /** What lies under one point alone. A finger easily lands beside a thin thing: when nothing small and certain is there, the places just around are tried as well. */
  private async alone(f: Seen, crop: Rect, q: Tap, off: Tap[], main: number): Promise<{ one: Answer; at: number }> {
    const n = this.k.side, d = Math.max(crop[2], crop[3]) * 0.013; type One = { one: Answer; at: number }; let first = null as One | null, best = null as One | null;
    for (const [x, y] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-2, 0], [2, 0]]) {
      const p: Tap = [q[0] + x * d, q[1] + y * d, 1], at = this.cell(p, crop), one = await this.tap(f, crop, [p, ...off]); tidy(one.mask, n, { taps: this.cells(crop, [p], n) }); const now = { one, at }, size = count(one.mask); first ??= now;
      if (one.mask[at] > 0 && size > 12 && size < main * 0.5 && one.sure > 0.7 && (!best || one.sure > best.one.sure)) best = now; if (best && best.one.sure > 0.78) break;
    }
    return best ?? first!;
  }
  /**
   * A finger on something small often lands on a part of it: the window of a car, the lens of a camera. The places a finger's
   * breadth around are asked too, each alone, on the look that is there already. What several of them agree on, and what
   * holds the part under the finger, is the thing. Null: the point's own answer stands.
   */
  async around(v: View, key: string, q: Tap, own: Grid): Promise<Grid | null> {
    const n = this.k.side, all = this.whole(), f = await this.features(v, key, all), a = resample(own, all, n).v, d = Math.max(this.W, this.H) * 0.018; let size = 0; for (const x of a) if (x > 0.5) size++;
    if (size > n * n * 0.02) return null; // large enough: a finger cannot miss it
    const got: { m: Float32Array; size: number; sure: number; for: number }[] = [];
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.8, 0.8], [-0.8, 0.8], [0.8, -0.8], [-0.8, -0.8]]) {
      const p: Tap = [q[0] + x * d, q[1] + y * d, 1]; if (p[0] < 0 || p[1] < 0 || p[0] >= this.W || p[1] >= this.H) continue; const r = await this.tap(f, all, [p]), m = r.mask, c = count(m); if (r.sure < 0.3 || c < Math.max(6, size * 1.3) || c > n * n * 0.04 || m[this.cell(p, all)] <= 0) continue;
      let holds = 0; for (let i = 0; i < m.length; i++) if (a[i] > 0.5 && m[i] > 0) holds++; if (holds < size * 0.7) continue;
      const like = got.find((g) => { let both = 0; for (let i = 0; i < m.length; i++) if (m[i] > 0 && g.m[i] > 0) both++; return both > 0.7 * (g.size + c - both); }); if (like) { like.for++; if (r.sure > like.sure) { like.m = m; like.size = c; like.sure = r.sure; } } else got.push({ m, size: c, sure: r.sure, for: 1 });
    }
    const best = got.filter((g) => g.for >= 3).sort((x, y) => y.for - x.for || y.sure - x.sure)[0]; return best ? { rect: all, n, v: shares(best.m) } : null;
  }
  private dot(m: Float32Array, n: number, at: number, v: number) { const r = Math.max(2, Math.round(n / 50)), X = at % n, Y = (at / n) | 0; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r && X + x >= 0 && Y + y >= 0 && X + x < n && Y + y < n) m[(Y + y) * n + X + x] = v; }
  /** The same for an outline of any origin. */
  deep(g: Grid): Tap[] { return this.sure(numbers(g), g.n, g.rect, [-1e6, -1e6, 0]); }
  /** Up to three places deep inside an outline and away from `not`, as points to keep. */
  private sure(m: Float32Array, n: number, crop: Rect, not: Tap): Tap[] {
    const deep = new Float32Array(m.length); for (let i = 0; i < m.length; i++) if (m[i] > 0) deep[i] = 1e3; for (let i = 0; i < m.length; i++) if (deep[i]) deep[i] = Math.min(deep[i], (i % n ? deep[i - 1] : 0) + 1, (i >= n ? deep[i - n] : 0) + 1); for (let i = m.length - 1; i >= 0; i--) if (deep[i]) deep[i] = Math.min(deep[i], (i % n < n - 1 ? deep[i + 1] : 0) + 1, (i + n < m.length ? deep[i + n] : 0) + 1);
    const out: Tap[] = [], far = (i: number) => { const x = crop[0] + (((i % n) + 0.5) / n) * crop[2], y = crop[1] + ((((i / n) | 0) + 0.5) / n) * crop[3]; return Math.min(1, ...[not, ...out].map((q) => Math.hypot(q[0] - x, q[1] - y) / (Math.max(crop[2], crop[3]) * 0.2))); };
    for (let k = 0; k < 3; k++) { let best = 1, w = -1; for (let i = 0; i < m.length; i++) if (deep[i] > 1) { const s = deep[i] * far(i); if (s > best) { best = s; w = i; } } if (w < 0) break; out.push([crop[0] + (((w % n) + 0.5) / n) * crop[2], crop[1] + ((((w / n) | 0) + 0.5) / n) * crop[3], 1]); }
    return out;
  }
  private async look(v: View, crop: Rect, r: Answer, mask: Float32Array, parts: Float32Array[]): Promise<Look> { return { grid: { rect: crop, n: this.k.side, v: shares(mask) }, sure: r.sure, seen: r.score > 0, crop, grey: await v.grey(crop, this.fine), parts }; }

  /** Makes a mark the thing to follow. `fresh`: nothing from before counts. */
  begin(m: Marked, fresh: boolean) { this.saving = []; const old = fresh ? [] : this.things; this.things = m.minds.map((x, i) => { const t = new Thing(); t.marked = [...(old[i]?.marked ?? []), x].slice(-3); return t; }); }
  /** Goes on from where another worker stopped. */
  resume(r: Rest) { this.saving = []; this.long = r.long; this.turn = r.turn; this.things = r.things.map((q) => Object.assign(new Thing(), { marked: q.marked, past: q.past })); }
  /**
   * What was found from memory alone may lack a shoe or a raised hand. The same look is asked once more, now with a frame
   * around the answer, places deep inside it and the answer itself. Where both mean the same thing, the middle counts.
   */
  private async surer(f: Seen, r: Answer, lacks: Lack[] = []) {
    const n = this.k.side, S = this.k.size, m = tidy(r.mask.slice(), n, {}), b = boundsOf({ rect: [0, 0, S, S], n, v: shares(m) }); if (!b) return; const c = (v: number) => Math.max(0, Math.min(S, v)), deep = this.sure(m, n, [0, 0, S, S], [-1e6, -1e6, 0]), z = S / n, more = lacks.map((q): [number, number] => [(q.x + 0.5) * z, (q.y + 0.5) * z]);
    for (const q of lacks) { b[0] = Math.min(b[0], (q.x - q.far) * z); b[1] = Math.min(b[1], (q.y - q.far) * z); b[2] = Math.max(b[2], (q.x + q.far) * z); b[3] = Math.max(b[3], (q.y + q.far) * z); } const e = Math.max(b[2] - b[0], b[3] - b[1]) * 0.04;
    const q = await this.k.tap(f, [[c(b[0] - e), c(b[1] - e)], [c(b[2] + e), c(b[3] + e)], ...deep.map((d): [number, number] => [d[0], d[1]]), ...more], [2, 3, ...deep.map(() => 1), ...more.map(() => 1)], r.mask); let both = 0, any = 0; for (let i = 0; i < n * n; i++) { const x = r.mask[i] > 0, y = q.mask[i] > 0; if (x && y) both++; if (x || y) any++; }
    if (both >= any * 0.8 && q.sure >= 0.6) for (let i = 0; i < n * n; i++) r.mask[i] = (r.mask[i] + q.mask[i]) / 2;
    if (q.sure >= 0.6) for (const { x, y, far, in: body } of lacks) if (q.mask[y * n + x] > 0) { const R = far + 2; for (let j = Math.max(0, Math.ceil(y - R)); j <= Math.min(n - 1, y + R); j++) for (let i = Math.max(0, Math.ceil(x - R)); i <= Math.min(n - 1, x + R); i++) { const k = j * n + i; if ((i - x) ** 2 + (j - y) ** 2 <= R * R && body[k] > 0.35 && q.mask[k] > r.mask[k]) r.mask[k] = q.mask[k]; } }
  }
  private saving: Promise<void>[] = []; // what is still being learned while the next look goes on: the one after that waits for it
  /** The last look was at something else: it is not kept in mind. */
  unlearn() { for (const t of this.things) t.past.pop(); }
  /** Where the person may be in the look `crop`: around the shape. */
  private async near(crop: Rect, shape: Promise<Grid | null> | null): Promise<Uint8Array | null> {
    const g = this.person && this.things.length === 1 && shape ? await shape : null; if (!g) return null; const n = this.k.size / 16, q = resample(g, crop, n * 4).v, on = new Uint8Array(n * n), out = new Uint8Array(n * n), R = NEAR;
    for (let i = 0; i < q.length; i++) if (q[i] > 0.3) on[(((i / (n * 4)) | 0) >> 2) * n + ((i % (n * 4)) >> 2)] = 1; for (let i = 0; i < on.length; i++) if (on[i]) { const x = i % n, y = (i / n) | 0; for (let b = Math.max(0, y - R); b <= Math.min(n - 1, y + R); b++) out.fill(1, b * n + Math.max(0, x - R), b * n + Math.min(n - 1, x + R) + 1); } if (!on.some((v) => v)) return null; return out;
  }
  /** The part of the look `crop` that holds the person's shape `g` with room around it. Null: nearly all of it. */
  private part(g: Grid, crop: Rect): Part | null {
    const S = this.k.size, b = boundsOf(g); if (!b || !this.k.own) return null; const room = 32, at = (v: number, from: number, long: number, d: number) => Math.max(0, Math.min(S, d < 0 ? Math.floor((((v - from) / long) * S - room) / 32) * 32 : Math.ceil((((v - from) / long) * S + room) / 32) * 32));
    const p: Part = [at(b[0], crop[0], crop[2], -1), at(b[1], crop[1], crop[3], -1), at(b[2], crop[0], crop[2], 1), at(b[3], crop[1], crop[3], 1)], area = ((p[2] - p[0]) * (p[3] - p[1])) / S / S; return p[2] - p[0] < 96 || p[3] - p[1] < 96 || area > 0.9 ? null : p;
  }
  /** Does the outline reach the rim of that part, where the picture goes on? */
  private cutOff(m: Float32Array, p: Part): boolean { const n = Math.sqrt(m.length), k = n / this.k.size, d = 2, [a, b, c, e] = p.map((v) => v * k); let q = 0; for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) if (m[i] > 0 && ((a > 0 && x < a + d) || (b > 0 && y < b + d) || (c < n && x >= c - d) || (e < n && y >= e - d))) q++; return q > 2; }
  /** Was something found outside of there? */
  private astray(m: Float32Array, near: Uint8Array): boolean { const n = Math.sqrt(m.length), s = Math.sqrt(near.length), k = n / s; let all = 0, off = 0; for (let i = 0; i < m.length; i++) if (m[i] > 0) { all++; if (!near[Math.floor((i / n | 0) / k) * s + Math.floor((i % n) / k)]) off++; } return off > all * 0.01; }
  /** Looks for the thing in one more picture. `part`: only a part of the picture is there. `found`: told where it is as soon as that is known, long before all else is done. */
  async next(v: View, last: Look, crop: Rect, part = false, seen: Promise<Seen> | null = null, found?: (b: Bounds, crop: Rect) => void, shape: Promise<Grid | null> | null = null): Promise<Look> {
    const n = this.k.side, turn = ++this.turn; let tried = false, had: Rect | null = null; const drawn: { crop: Rect; g: Promise<Grey[]> }[] = [], grey = (crop: Rect) => { const l = drawn.find((d) => d.crop.every((x, i) => x === crop[i])); if (l) return l.g; const g = v.grey(crop, this.fine); g.catch(() => {}); drawn.push({ crop, g }); return g; }; const moved = last.seen ? v.moved(last.crop, this.fine, [last.grey], around([resample(last.grid, last.crop, this.fine).v], this.fine, 16)) : null; moved?.catch(() => {}); if (moved) { const g = moved.then((x) => x.grey); g.catch(() => {}); drawn.push({ crop: last.crop, g }); } // had: a window it was found in, though it reached the rim there
    for (let go = 0; ; go++) {
      let a = performance.now(); if (seen && this.later.has(seen)) this.k.hurry(); const f = await (seen ?? this.k.see(v.eyes(crop, this.k.size))), all: Answer[] = []; a = lap('waiting for the look', a); seen = null; this.asked++; const near = go ? null : await this.near(crop, shape); while (this.saving.length > ((last.like ?? 0) > 0.9 ? 1 : 0)) await this.saving.shift(); for (const t of this.things) { let r = await this.k.next(f, t, near); if (near && this.astray(r.mask, near)) r = await this.k.next(f, t); all.push(r); } if (f.part && this.cutOff(all[0].mask, f.part)) { this.k.free(f); continue; } await breath(); const [r] = all; a = lap('remembering and outline', a);
      const keep = async (from?: Float32Array) => { for (const [i, t] of this.things.entries()) { const a = all[i]; if (from) for (let q = 0; q < n * n; q++) if (from[q] <= -11.9 && a.mask[q] > from[q]) a.mask[q] = from[q]; const job = this.k.keep(f, t, a, turn, false, near && !this.astray(a.mask, near) ? near : null); if (this.k.own?.two && this.person) { job.catch(() => {}); this.saving.push(job); } else await job; } this.k.free(f); await breath(); };
      if (r.score <= 0 && had) { crop = had; had = null; tried = true; go = 3; this.k.free(f); continue; } // something small is lost on a wider view: then the nearer one counts, rim or not
      if (r.score <= 0 && !part && last.seen && !tried && crop.some((x, i) => Math.abs(x - this.whole()[i]) > 0.5)) { tried = true; crop = this.whole(); this.k.free(f); continue; } // not where it should be: perhaps it went quickly, so the whole picture is looked at
      if (r.score <= 0) { this.k.free(f); /* nothing to keep in mind: a memory of empty pictures makes it harder to know the thing again */ return this.look(v, crop, r, new Float32Array(n * n).fill(-12), all.map((a) => a.mask)); }
      // Where something of the last look should be by now, from how the picture moved since.
      const came = async (o: Grid): Promise<Grid> => ({ rect: last.crop, n: this.fine, v: carry(resample(o, last.crop, this.fine).v, (await moved!).ways[0]) });
      const lacks = this.person ? await this.lacks(r.mask, v, crop, go ? null : shape, came, last) : []; if (lacks.length || (this.again && !part && r.sure > 0.5)) await this.surer(f, r, lacks);
      // Another thing that is out of sight, or has slipped onto the main one, says nothing here.
      for (const a of all.slice(1)) { let both = 0, size = 0; for (let i = 0; i < a.mask.length; i++) if (a.mask[i] > 0) { size++; if (r.mask[i] > 0) both++; } if (a.score <= 0 || both > size * 0.6) a.mask.fill(-12); }
      const g: Grid = { rect: crop, n, v: most(all.map((a) => a.mask)) };
      // Where the thing should be by now.
      const sent: Grid | null = last.seen ? await came(last.grid) : null;
      const raw = tidy(g.v, g.n, { before: sent, here: crop }); g.v = shares(raw); const b = boundsOf(g);
      if (b && !part && go < 3 && !this.fits(crop, b, 0.02)) { had = crop; crop = go === 2 ? this.whole() : go ? this.wider(this.window(b), 0.5) : this.window(b); this.k.free(f); continue; } // it reached the rim: once more with more room
      if (b) found?.(b, crop); const here = grey(crop); await breath();
      let sure = r.sure, like: number | undefined;
      if (sent) {
        const e = resample(sent, crop, g.n); let both = 0, any = 0; for (let i = 0; i < e.v.length; i++) { both += Math.min(e.v[i], g.v[i]); any += Math.max(e.v[i], g.v[i]); }
        like = any ? both / any : 0; if (like < 0.6) sure = Math.min(sure, like);
        // Steady: small differences to the outline that came along are mostly the model's own trembling.
        for (let i = 0; i < e.v.length; i++) { const d = Math.abs(e.v[i] - g.v[i]); if (d < 0.45) g.v[i] += (e.v[i] - g.v[i]) * 0.4 * (1 - d / 0.45); }
      }
      a = lap('tidying', a); if (!part && (like ?? 0) > 0.88 && this.kept < this.rests) { this.kept++; this.k.free(f); } else { this.kept = 0; await keep(raw); } lap('learning', a); return { grid: g, sure, seen: true, crop, grey: await here, like, parts: all.map((a) => a.mask) };
    }
  }
  /**
   * Follows through pictures that come one after the other in either direction. The first has been marked. `step()` says
   * how far the next look may be. Every picture's outline goes to `put`.
   */
  async run(views: AsyncIterable<View>, last: Look, t: number[], end: number, step: () => number, put: (i: number, l: Line | null) => void, tick: () => void, fix?: (v: View, now: Look) => Promise<Look | null>, stops: number[] = [], held?: (r: () => Rest, ready: Promise<unknown>) => void, back?: Rest) {
    if (this.k.own?.two) return this.ahead(views, last, t, end, step, put, tick, fix, stops, held, back);
    this.place = last.crop; this.lost = !last.seen; this.trend = [0, 0]; let gone = -1, was = -1, from = -1, wait: View[] = [], ease = back?.ease ?? 1, drift: [number, number] = back?.drift ?? [0, 0], root: View | null = null, more = this.spare(last.crop, null, 0);
    const n = this.k.size, base = (v: View, crop: Rect) => { root?.free(); root = v.keep(this.wider(crop, 0.6), Math.round(this.fine * 2.2)); };
    const timed = async (v: View, before: Look, crop: Rect, part = false) => { const a = performance.now(), r = await this.next(v, before, crop, part); this.looks++; this.spent += performance.now() - a; return r; };
    const look = async (v: View) => {
      const b = last.seen ? boundsOf(last.grid) : null, far = v.i - from, there: Bounds | null = b && [b[0] + drift[0] * far, b[1] + drift[1] * far, b[2] + drift[0] * far, b[3] + drift[1] * far], crop = there ? this.towards(last.crop, there) : this.seek(v.i); let now = await timed(v, last, crop);
      const fixed = await fix?.(v, now), like = last.seen && now.seen ? now.like ?? 1 : last.seen === now.seen ? 1 : 0;
      // Where a lot has changed since the last look, the pictures between are looked at as well, every second one.
      let a = last, ia = from, rest = wait, miss = false, at = root as View | null; if (like < this.torn) { const both = this.both(last, now); const by = Math.max(2, Math.round(0.08 / Math.abs(wait[wait.length - 1] ? (t[v.i] - t[from]) / (wait.length + 1) : 1))); for (let k = by - 1; k < wait.length; k += by) { const w = wait[k], m = await timed(w, a, both, true); if (!m.seen && now.seen) { miss = true; continue; } await this.between(a, m, at, w, rest.slice(0, rest.indexOf(w)), ia, w.i, t, put); put(w.i, pack(m.grid, t[w.i], m.seen ? m.sure : -1)); a = m; at = w; ia = w.i; rest = wait.slice(k + 1); } }
      await this.between(a, now, at, v, rest, ia, v.i, t, put); if (fixed) now = fixed; base(v, now.crop);
      // Calm stretches need fewer looks, quick ones more.
      ease = !now.seen ? 1 : like > 0.93 ? Math.min(2, ease * 1.2) : like < this.low - (this.person ? 0.06 : 0) ? Math.max(!this.person ? 0.5 : like < this.torn ? 0.35 : 0.75, ease * 0.6) : ease + (1 - ease) * 0.3;
      const e = now.seen ? boundsOf(now.grid) : null; drift = b && e ? [(e[0] + e[2] - b[0] - b[2]) / 2 / far, (e[1] + e[3] - b[1] - b[3]) / 2 / far] : [0, 0]; this.trend = drift; // it will likely go on like that
      put(v.i, pack(now.grid, t[v.i], now.seen ? now.sure : -1)); last = now; more = this.spare(now.crop, drift, step() * ease); this.lost = !now.seen; if (now.seen) this.place = now.crop; from = v.i; for (const w of wait) w.free(); wait = []; tick();
      const i = v.i, rest1 = (): Rest => ({ i, last: now, ease, drift, long: this.long, turn: this.turn, things: this.things.map((q) => ({ marked: q.marked.map(own), past: q.past.map(own) })) }); held?.(rest1, Promise.resolve()); if (now.seen) { if (miss && gone < 0) gone = was; if (gone >= 0 && Math.abs(i - gone) > 1) this.back.push({ gone, at: i, last: now, rest: rest1() }); gone = -1; } else if (gone < 0) gone = was; was = now.seen ? i : was;
    };
    for await (const v of views) {
      if (from < 0) { await this.isPerson(v, last); from = was = v.i; base(v, last.crop); put(v.i, pack(last.grid, t[v.i], last.sure)); tick(); continue; }
      const way = Math.sign(end - from) || 1, stop = stops.find((s) => (s - v.i) * way >= 0), goal = Math.min(...[from + way * Math.max(1, Math.round(step() * ease)), end, ...(stop === undefined ? [] : [stop])].map((x) => x * way)) * way;
      if (v.i !== goal && (goal - v.i) * way > 0) { if (this.calm(last, t) && Math.abs(v.i - from) % 2) { this.left.add(v.i); put(v.i, null); tick(); continue; } wait.push(v.keep(this.wider(last.crop, more), kept(n * (1 + 2 * more)))); tick(); continue; }
      await look(v);
    }
    const v = wait.pop(); if (v) { await look(v); v.free(); } // the last ones never came, some decoders lose a few: the way ends at the last that did
  }
  /** Somebody who comes back into the picture is found a few pictures late. From where that was the way is followed back to the first picture that shows them. `put` gets only outlines that hold something. */
  async returns(views: (from: number, to: number) => AsyncIterable<View>, t: number[], step: () => number, put: (i: number, l: Line | null) => void, tick: () => void) {
    for (const { gone, at, last, rest } of this.back.splice(0)) {
      const to = gone + Math.sign(at - gone); if (to === at) continue; this.resume(rest); let none = 0, stop = false; const looked = this.back.length;
      const some = async function* (l: AsyncIterable<View>) { for await (const v of l) { if (stop) return; yield v; } };
      await this.run(some(views(at, to)), last, t, to, step, (i, l) => { if (i === at || !l) return; if (l.sure >= 0) { none = 0; put(i, l); } else if (++none > Math.round(0.4 / Math.abs(t[1] - t[0]))) stop = true; }, tick); this.back.length = looked;
    }
  }
  /**
   * The same with two at work. Both find the thing in a picture together; then one part tidies and remembers it while the other
   * already looks at the next picture, at the place where the thing will be. Where that turns out wrong the picture is looked at again.
   */
  private async ahead(views: AsyncIterable<View>, last: Look, t: number[], end: number, step: () => number, put: (i: number, l: Line | null) => void, tick: () => void, fix?: (v: View, now: Look) => Promise<Look | null>, stops: number[] = [], held?: (r: () => Rest, ready: Promise<unknown>) => void, back?: Rest) {
    this.place = last.crop; this.lost = !last.seen; this.trend = [0, 0]; let gone = -1, was = -1, from = -1, ease = back?.ease ?? 1, drift: [number, number] = back?.drift ?? [0, 0], root: View | null = null, moves = false; const it = views[Symbol.asyncIterator]() as Walk, n = this.k.size;
    const base = (v: View, crop: Rect) => { root?.free(); root = v.keep(this.wider(crop, 0.6), Math.round(this.fine * 2.2)); };
    const timed = async (v: View, before: Look, crop: Rect, part = false, seen: Promise<Seen> | null = null, found?: (b: Bounds, crop: Rect) => void, shape: Promise<Grid | null> | null = null) => { const a = performance.now(), r = await this.next(v, before, crop, part, seen, found, shape); this.looks++; this.spent += performance.now() - a; return r; };
    /** All pictures up to the next one to look at. Those between are kept a little wider than the window, which may still move. */
    const read = async (at: number, crop: Rect): Promise<{ v: View; wait: View[] } | null> => {
      this.walked++; const way = Math.sign(end - at) || 1, stop = stops.find((s) => (s - at) * way > 0), goal = Math.min(...[at + way * Math.max(1, Math.round(step() * ease)), end, ...(stop === undefined ? [] : [stop])].map((x) => x * way)) * way, wait: View[] = [], more = this.spare(crop, moves ? drift : null, step() * ease), wide = more > 0.125 ? this.wider(crop, more) : ([crop[0] - crop[2] / 8, crop[1] - crop[3] / 8, crop[2] * 1.25, crop[3] * 1.25] as Rect);
      let a = performance.now(); if (at !== end && it.on) { const r = await it.on(goal, this.calm(last, t) ? at : null, wide, kept(n * (1 + 2 * more))); lap('reading', a); for (const i of r.left) { this.left.add(i); put(i, null); tick(); } for (const _ of r.wait) tick(); if (r.v) return { v: r.v, wait: r.wait }; wait.push(...r.wait); } else if (at !== end) for (;;) { const { value: v, done } = await it.next(); a = lap('reading', a); if (done) break; if ((goal - v.i) * way > 0) { if (this.calm(last, t) && Math.abs(v.i - at) % 2) { this.left.add(v.i); put(v.i, null); tick(); continue; } wait.push(v.keep(wide, kept(n * (1 + 2 * more)))); a = lap('keeping', a); tick(); continue; } return { v: v.hold?.() ?? v, wait }; }
      const v = wait.pop(); return v ? { v, wait } : null; // the last ones never came, some decoders lose a few: the way ends at the last that did
    };
    /** Where the thing is `far` pictures after the look `l`, if it goes on as before. */
    const later = (l: Look, far: number): Bounds | null => { const b = l.seen ? boundsOf(l.grid) : null; return b && [b[0] + drift[0] * far, b[1] + drift[1] * far, b[2] + drift[0] * far, b[3] + drift[1] * far]; };
    interface Due { v: View; wait: View[]; guess: { crop: Rect; f: Promise<Seen>; seen?: boolean } | null; shape?: Promise<Grid | null>; after?: Promise<Due | null>; early?: Promise<boolean> | null }
    const due: Due[] = [];
    /**
     * Reads the picture after `d` and, for a person, begins the look at it: a person's shape says where the thing is long before `d` itself is done.
     * `deep` says for how many pictures ahead, `minds` how often something must have been remembered before that look. `b` is where the thing was `far` pictures before `d`.
     */
    const plan = (d: Due, crop: Rect, shape: Promise<Grid | null> | null, b: Bounds | null, far: number, minds: number, deep: number): void => {
      d.after ??= read(d.v.i, crop).then((next): Due | null => next && { ...next, guess: null }); d.after.catch(() => {});
      d.early ??= shape && Promise.all([d.after, shape]).then(async ([o, s]) => {
        const e = s && boundsOf(s); if (!o || !e) return false; const more = o.v.i - d.v.i, dx = b ? ((e[0] + e[2] - b[0] - b[2]) / 2 / far) * more : 0, dy = b ? ((e[1] + e[3] - b[1] - b[3]) / 2 / far) * more : 0;
        // It may have gone another way: the first try has more room around it, and as long as the shape is cut off the next one lies around what was found.
        let g = await this.body(o.v, [e[0] + dx / 2, e[1] + dy / 2, e[2] + dx / 2, e[3] + dy / 2], 1.7), q = g && boundsOf(g); for (let k = 0; k < 3 && q && !roomIn(g!.rect, q, 1e9, 1e9, 0.03, 0, 9); k++) { g = await this.body(o.v, q); q = g && boundsOf(g); }
        if (!g || !q || Math.max(q[2] - q[0], q[3] - q[1]) < 0.6 * Math.max(e[2] - e[0], e[3] - e[1])) return false; o.shape = Promise.resolve(g);
        const was = this.long, rim = q[0] < 4 || q[1] < 4 || q[2] > this.W - 4 || q[3] > this.H - 4, c = rim ? this.towards(crop, q) : this.fits(crop, q, 0.1) ? crop : this.window(q); this.long = was; const f = this.k.see(o.v.eyes(c, n), 4, Math.max(0, minds - this.asked), this.part(g, c)); this.later.add(f); f.catch(() => {}).finally(() => this.later.delete(f)); o.guess = { crop: c, f, seen: true };
        if (deep > 1) plan(o, c, o.shape, e, more, minds + 1, deep - 1); return true;
      }).catch(() => false);
    };
    const forget = async (d: Due): Promise<void> => { const o = await d.after?.catch(() => null); await d.early; if (d.guess) this.drop(d.guess.f); d.v.free(); for (const w of d.wait) w.free(); if (o) await forget(o); };
    const open: Promise<void>[] = []; // outlines between looks that are still being worked out while the next look goes on
    try {
      const { value: v0, done } = await it.next(); if (done) return; await this.isPerson(v0, last); from = was = v0.i; base(v0, last.crop); put(from, pack(last.grid, t[from], last.sure)); tick(); const one = await read(from, last.crop); if (one) due.push({ ...one, guess: null });
      while (due.length) {
        const one = due[0], { v, wait, guess, shape } = one, b = last.seen ? boundsOf(last.grid) : null, far = v.i - from, there = later(last, far), best = there ? this.towards(last.crop, there) : this.seek(v.i), long = this.long, crop = guess && there && (guess.seen || roomIn(guess.crop, there, this.W, this.H, 0.1, long, this.close.loose)) ? guess.crop : best; // a guess that holds the thing well is as good as the window drawn for it
        let seen: Promise<Seen>; if (guess && guess.crop.every((x, i) => Math.abs(x - crop[i]) < 0.5)) { seen = guess.f; this.hits++; } else { if (guess) this.drop(guess.f); seen = this.k.see(v.eyes(crop, n)); seen.catch(() => {}); } due.shift();
        // The next picture is read now, and looked at from the moment the thing is found in this one, or sooner: while this one is tidied, remembered and carried over to the pictures between.
        const asked = this.asked, seenAt = this.person && this.things.length === 1 ? shape ?? (there && this.body(v, there)) : null; plan(one, crop, seenAt, b, far, asked + 1, 2); const after = one.after!, early = one.early;
        if (early) void early.then(async (ok) => { const o = ok && await after; if (o && o.shape) { const s = await seenAt, e = s && boundsOf(s); plan(o, o.guess!.crop, o.shape, e || null, o.v.i - v.i, asked + 2, 1); } }).catch(() => {});
        const found = (e: Bounds, at: Rect) => void Promise.all([after, early]).then(([d, begun]) => {
          if (!d || begun) return;
          const more = d.v.i - v.i, go = b ? [(e[0] + e[2] - b[0] - b[2]) / 2 / far, (e[1] + e[3] - b[1] - b[3]) / 2 / far] : [0, 0], was = this.long, c = this.towards(at, [e[0] + go[0] * more, e[1] + go[1] * more, e[2] + go[0] * more, e[3] + go[1] * more]); this.long = was;
          const f = this.k.see(d.v.eyes(c, n)); f.catch(() => {}); d.guess = { crop: c, f }; if (this.person) d.shape = this.body(d.v, [e[0] + go[0] * more, e[1] + go[1] * more, e[2] + go[0] * more, e[3] + go[1] * more]);
        }, () => {});
        const jobs: Promise<void>[] = []; let next: Due | null = null;
        try {
          let now = await timed(v, last, crop, false, seen, found, seenAt ?? shape ?? null);
          const fixed = await fix?.(v, now), like = last.seen && now.seen ? now.like ?? 1 : last.seen === now.seen ? 1 : 0;
          let a = last, ia = from, rest = wait, miss = false, at = root as View | null; if (like < this.torn) { const both = this.both(last, now); const by = Math.max(2, Math.round(0.08 / Math.abs(wait[wait.length - 1] ? (t[v.i] - t[from]) / (wait.length + 1) : 1))); let sight: Promise<Seen> | null = null; for (let k = by - 1; k < wait.length; k += by) {
            // While this one is remembered the other worker looks at the one after it.
            const w = wait[k], after1 = wait[k + by]; const job = timed(w, a, both, true, sight); sight = after1 ? this.k.see(after1.eyes(both, n), 4, 1) : null; if (sight) { const f = sight; this.later.add(f); f.catch(() => {}).finally(() => this.later.delete(f)); } let m: Look; try { m = await job; } catch (e) { if (sight) this.drop(sight); throw e; }
            if (!m.seen && now.seen) { miss = true; continue; } jobs.push(this.between(a, m, at, w, rest.slice(0, rest.indexOf(w)), ia, w.i, t, put)); put(w.i, pack(m.grid, t[w.i], m.seen ? m.sure : -1)); a = m; at = w; ia = w.i; rest = wait.slice(k + 1); } }
          const c = performance.now(); jobs.push(this.between(a, now, at, v, rest, ia, v.i, t, put)); if (fixed) now = fixed; base(v, now.crop); moves = true; lap('between', c);
          ease = !now.seen ? 1 : like > 0.93 ? Math.min(this.person ? 1 : 1.25, ease * 1.2) /* less than when one does it alone: the next look is planned before this one says how quickly it goes */ : like < this.low - (this.person ? 0.06 : 0) ? Math.max(!this.person ? 0.5 : like < this.torn ? 0.35 : 0.75, ease * 0.6) : ease + (1 - ease) * 0.3;
          const e = now.seen ? boundsOf(now.grid) : null; drift = b && e ? [(e[0] + e[2] - b[0] - b[2]) / 2 / far, (e[1] + e[3] - b[1] - b[3]) / 2 / far] : [0, 0]; this.trend = drift;
          put(v.i, pack(now.grid, t[v.i], now.seen ? now.sure : -1)); last = now; this.lost = !now.seen; if (now.seen) this.place = now.crop; from = v.i; tick();
          const i = v.i, rest1 = (): Rest => ({ i, last: now, ease, drift, long: this.long, turn: this.turn, things: this.things.map((q) => ({ marked: q.marked.map(own), past: q.past.map(own) })) }); held?.(rest1, Promise.all([...open, ...jobs])); if (now.seen) { if (miss && gone < 0) gone = was; if (gone >= 0 && Math.abs(i - gone) > 1) this.back.push({ gone, at: i, last: now, rest: rest1() }); gone = -1; } else if (gone < 0) gone = was; was = now.seen ? i : was;
        } finally { v.free(); const job = Promise.all(jobs).then(() => {}).finally(() => { for (const w of wait) w.free(); }); job.catch(() => {}); open.push(job); let z = performance.now(); if (open.length > 2) await open.shift(); z = lap('waiting for outlines between', z); next = await after.catch(() => null); await early; lap('waiting for pictures', z); if (next) due.push(next); }
        await after;
      }
      await Promise.all(open);
    } finally { (root as View | null)?.free(); for (const d of due) await forget(d); await it.return?.(undefined); }
  }
  /** Outlines for the pictures between two looks: both are carried to each picture, and where they differ the nearer and better fitting one counts more. */
  private async between(a: Look, b: Look, start: View | null, end: View, wait: View[], ia: number, ib: number, t: number[], put: (i: number, l: Line | null) => void): Promise<void> {
    if (!wait.length) return; const all = start ? this.both(a, b) : a.crop, own = all === a.crop, grey = (v: View) => v.grey(all, this.fine), [aGrey, bGrey] = await Promise.all([own ? a.grey : grey(start!), all.every((x, i) => x === b.crop[i]) ? b.grey : grey(end)]), A = resample(a.grid, all, this.fine), B = resample(b.grid, all, this.fine), where = around([A.v, B.v], this.fine, 16);
    // Of a clip with many pictures a second every second one is worked out last, from the two right beside it. Where those are alike nothing is needed: their mean is as good.
    const dt = Math.abs((t[ib] - t[ia]) / (ib - ia)), many = dt < THIN, got = new Map<number, Float32Array>([[ia, A.v], [ib, B.v]]), greys = new Map<number, Grey[]>([[ia, aGrey], [ib, bGrey]]), late = (w: View) => many && Math.abs(w.i - ia) % 2 === 1 && Math.abs(w.i - ib) > 0;
    const differs = (i: number) => { const p = got.get(i - 1), q = got.get(i + 1); if (!p || !q) return true; let both = 0, any = 0; for (let k = 0; k < p.length; k++) { both += Math.min(p[k], q[k]); any += Math.max(p[k], q[k]); } return both < any * 0.9; };
    for (const second of [false, true]) {
      const now = wait.filter((w) => { if (late(w) !== second) return false; if (second && !differs(w.i)) { this.left.add(w.i); put(w.i, null); return false; } return true; });
      // Where the two ways lead to different outlines a person's shape helps. The shapes are asked for all at once, each where the way from one look to the other leads.
      const p = this.person && a.seen && b.seen && !second ? boundsOf(a.grid) : null, q = p && boundsOf(b.grid), heres = !a.seen || !b.seen ? [] : await Promise.all(now.map((w) => { const near = second && got.has(w.i - 1) && got.has(w.i + 1); return w.moved(all, this.fine, near ? [greys.get(w.i - 1)!, greys.get(w.i + 1)!] : [aGrey, bGrey], where); })), ways = !a.seen || !b.seen ? [] : now.map((w, k) => {
        const near = second && got.has(w.i - 1) && got.has(w.i + 1), { grey: here, ways: [fa, fb] } = heres[k], ga = carry(near ? got.get(w.i - 1)! : A.v, fa), gb = carry(near ? got.get(w.i + 1)! : B.v, fb), u = Math.abs((t[w.i] - t[ia]) / (t[ib] - t[ia]));
        let both = 0, any = 0; for (let i = 0; i < ga.length; i++) { both += Math.min(ga[i], gb[i]); any += Math.max(ga[i], gb[i]); }
        return { near, here, fa, fb, ga, gb, shape: p && q && both < any * AGREE ? this.body(w, p.map((x, i) => x + (q[i] - x) * u) as unknown as Bounds, undefined, false) : null };
      });
      for (const [k, w] of now.entries()) {
        const u = Math.abs((t[w.i] - t[ia]) / (t[ib] - t[ia])), sure = Math.min(a.sure, b.sure);
        if (!a.seen || !b.seen) { const n = u < 0.5 ? a : b; put(w.i, pack(n.grid, t[w.i], n.seen ? n.sure : -1)); continue; }
        const { near, here, fa, fb, ga, gb, shape } = ways[k], v = new Float32Array(this.fine * this.fine), at = near ? 0.5 : u;
        for (let i = 0; i < v.length; i++) { const p = (1 - at) / (1 + fa.off[i] * 0.15), q = at / (1 + fb.off[i] * 0.15); v[i] = (ga[i] * p + gb[i] * q) / (p + q); }
        if (shape) {
          const g = { rect: all, n: this.fine, v }, b = boundsOf(g); let f = await shape; if (b && f && !roomIn(f.rect, b, 1e9, 1e9, 0.03, 0, 9)) f = await this.body(w, b, undefined, false);
          if (b && f && overlap(resample(g, f.rect, 256), f) > 0.6) { const s = resample(f, all, this.fine).v, c = SHAPE + 0.2 * (1 - Math.abs(2 * u - 1)), on = apart(v, s, this.fine, this.thick(b, all, this.fine)); for (let i = 0; i < v.length; i++) if (on[i]) v[i] += (s[i] - v[i]) * (s[i] > v[i] ? c : LESS); }
        }
        // An edge that two answers put side by side is one edge, in the middle.
        for (let i = 0; i < v.length; i++) v[i] = Math.max(0, Math.min(1, (v[i] - 0.5) * 1.25 + 0.5));
        if (many && !second) { got.set(w.i, v); greys.set(w.i, here); } put(w.i, pack({ rect: all, n: this.fine, v }, t[w.i], sure));
      }
    }
  }
}

/** Takes the way back from a correction into what was followed before it: where both agree best, blended over a few pictures. */
export const join = (old: Map<number, Line>, back: Map<number, Line>, from: number, to: number): { worst: number } => {
  const way = Math.sign(to - from) || 1, n = Math.abs(to - from), like = (i: number) => { const p = old.get(i), q = back.get(i); if (!p || !q) return 0; const s = squareAround(Math.min(p.rect[0], q.rect[0]), Math.min(p.rect[1], q.rect[1]), Math.max(p.rect[0] + p.rect[2], q.rect[0] + q.rect[2]), Math.max(p.rect[1] + p.rect[3], q.rect[1] + q.rect[3]), 1.02, 8); return overlap(opened(p, s, 96), opened(q, s, 96)); };
  // From the correction (`from`) outwards to the other mark (`to`), best as far as that mark itself.
  let at = to, best = like(to); if (best < 0.8) for (let k = 0; k < n; k += Math.max(1, Math.round(n / 60))) { const i = to - way * k, s = like(i) - 0.15 * (k / n); if (s > best) { best = s; at = i; } }
  const soft = Math.min(6, n >> 1); for (let k = 0; k <= n; k++) {
    const i = from + way * k, d = (at - i) * way, q = back.get(i), p = old.get(i); if (d < -soft) continue; if (!q) { /* the mean of its neighbours was good enough */ if (d >= soft && back.has(i - 1) && back.has(i + 1)) old.delete(i); continue; } if (d >= soft || !p) { old.set(i, q); continue; }
    const u = (d + soft) / (2 * soft || 1), s = squareAround(Math.min(p.rect[0], q.rect[0]), Math.min(p.rect[1], q.rect[1]), Math.max(p.rect[0] + p.rect[2], q.rect[0] + q.rect[2]), Math.max(p.rect[1] + p.rect[3], q.rect[1] + q.rect[3]), 1.02, 8); old.set(i, pack(blend(opened(p, s, 192), opened(q, s, 192), u), p.t, Math.min(p.sure, q.sure)));
  }
  return { worst: best };
};
/** Moments where the model was unsure, the worst of each stretch, for the tool to offer. */
export const doubts = (lines: Line[]): number[] => {
  const out: { t: number; s: number }[] = []; for (const l of lines) if (l.sure < 0.55) { const p = out[out.length - 1]; if (p && l.t - p.t < 0.8) { if (l.sure < p.s) { p.t = l.t; p.s = l.sure; } } else out.push({ t: l.t, s: l.sure }); }
  return out.map((q) => q.t);
};
