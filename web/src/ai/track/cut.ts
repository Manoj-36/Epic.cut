// Cutting one thing out of a clip. The model sees a window around the thing, not the whole picture, so that hands and
// feet are many of its cells large. It looks at as many pictures as the device has time for; to the pictures in between
// the outline is carried along the movement of the picture itself.
//
// The first mark says what the thing is. Every later one corrects what was followed up to it: what is tapped is added
// or taken away. From a correction the clip is followed again to both sides, up to the marks next to it.
import type { Tap } from '../../core/model.ts';
import { type Outline, packCells, unpackCells } from '../../engine/matte.ts';
import { type Bounds, type Grid, type Rect, boundsOf, overlap, resample, roomIn, spread, squareAround, trim, wider, windowFor } from './crop.ts';
import { type Grey, around, carry, flow, greyOf, steps } from './flow.ts';
import type { Cutting, CutoutTracker, Seeing } from './lib/cutout-track.js';
import type { View } from './reader.ts';
import { shares, tidy } from './tidy.ts';

export type Line = Outline & { sure: number }; // one picture's outline, packed, and how sure the model was
interface Look { grid: Grid; sure: number; seen: boolean; crop: Rect; grey: Grey[]; like?: number } // like: how much of it the outline before, carried along, had right

/** Numbers of a model from shares, for an outline that did not come from it. */
const numbers = (g: Grid): Float32Array => Float32Array.from(g.v, (v) => (v - 0.5) * 16);
const pack = (g: Grid, t: number, sure: number): Line => { const p = trim(g); return { t, rect: p.rect, w: p.w, h: p.h, bytes: packCells(p.cells, p.w, p.h), sure }; };
export const line = (r: { grid: Grid; sure: number }, t: number) => pack(r.grid, t, r.sure);
export const opened = (l: Outline, rect: Rect, n: number): Grid => spread({ rect: l.rect, w: l.w, h: l.h, cells: unpackCells(l.bytes, l.w, l.h) }, rect, n);
const blend = (a: Grid, b: Grid, u: number): Grid => ({ ...a, v: a.v.map((v, i) => v + (b.v[i] - v) * u) });

export class Cutter {
  private k: CutoutTracker; private W: number; private H: number;
  private seen: { key: string; crop: Rect; f: Promise<Seeing> }[] = []; // the last few pictures the model has looked at
  constructor(k: CutoutTracker, W: number, H: number) { this.k = k; this.W = W; this.H = H; }
  looks = 0; spent = 0; // looks since the caller set them back, and what they took together, in milliseconds
  fine = 192; // cells across in which movement is looked for
  place: Rect = [0, 0, 1, 1]; // where it was seen last
  private whole(): Rect { return [0, 0, this.W, this.H]; }
  private window(b: Bounds, room?: number) { return windowFor(b, this.W, this.H, room); }
  private fits(r: Rect, b: Bounds, share?: number) { return roomIn(r, b, this.W, this.H, share); }
  private features(v: View, key: string, crop: Rect): Promise<Seeing> {
    const old = this.seen.findIndex((s) => s.key === key && s.crop.every((x, i) => Math.abs(x - crop[i]) < 0.5));
    if (old >= 0) { const [s] = this.seen.splice(old, 1); this.seen.push(s); return s.f; }
    const f = this.k.see(v.grab(crop, this.k.size)); this.seen.push({ key, crop, f }); f.catch(() => { this.seen = this.seen.filter((s) => s.f !== f); }); if (this.seen.length > 5) this.drop(this.seen.shift()!.f); return f;
  }
  private drop(f: Promise<Seeing>) { void f.then((x) => this.k.free(x), () => {}); }
  /** Slow processors look for movement in fewer cells. Returns how many pictures a second are worth an outline of their own; those between take the mean. */
  pace(v: View): 62 | 31 { this.fine = 192; const g = steps(greyOf(v.grab(this.whole(), 192), 192)), all = new Uint8Array(192 * 192).fill(1); flow(g, g, all); const t = performance.now(); flow(g, g, all); if (performance.now() - t < 25) return 62; this.fine = 128; return 31; }
  forget() { for (const s of this.seen) this.drop(s.f); this.seen = []; }
  private point(f: Seeing, crop: Rect, taps: Tap[]) { const k = this.k.size; return this.k.point(f, taps.map(([x, y]) => [((x - crop[0]) / crop[2]) * k, ((y - crop[1]) / crop[3]) * k]), taps.map((q) => q[2])); }
  private cells(crop: Rect, taps: Tap[], n: number) { return taps.filter((q) => q[2] === 1).map(([x, y]): [number, number] => [((x - crop[0]) / crop[2]) * n, ((y - crop[1]) / crop[3]) * n]); }

  /** What points on one picture mean. With `prior`, the outline so far, they add to it or take away from it. */
  async mark(v: View, key: string, taps: Tap[], prior: Grid | null): Promise<Look & { f: Seeing; r: Cutting }> {
    const framed = taps.filter((q) => q[2] > 1); if (prior && framed.length) prior = null; // a new frame says anew what the thing is
    const all = this.whole(); let b = prior && boundsOf(prior), crop = all;
    if (!b) {
      const f = await this.features(v, key, all), r = await this.point(f, all, taps), g: Grid = { rect: all, n: r.side, v: shares(tidy(r.mask, r.side, { taps: this.cells(all, taps, r.side) })) };
      b = boundsOf(g) ?? [Math.min(...taps.map((q) => q[0])), Math.min(...taps.map((q) => q[1])), Math.max(...taps.map((q) => q[0])), Math.max(...taps.map((q) => q[1]))];
      if (framed.length === 2) b = [Math.min(b[0], framed[0][0]), Math.min(b[1], framed[0][1]), Math.max(b[2], framed[1][0]), Math.max(b[3], framed[1][1])];
    }
    const hold = (q: Tap) => { if (q[2] !== 0) b = [Math.min(b![0], q[0]), Math.min(b![1], q[1]), Math.max(b![2], q[0]), Math.max(b![3], q[1])]; }; taps.forEach(hold);
    // The same window as for the tap before, as long as everything has room in it: then the model need not look again.
    const old = this.seen.filter((s) => s.key === key && s.crop.some((x, i) => x !== all[i])).at(-1)?.crop;
    crop = old && this.fits(old, b, 0.06) ? old : this.window(b);
    const f = await this.features(v, key, crop); let r!: Cutting, mask: Float32Array;
    if (prior) ({ mask, r } = await this.correct(f, crop, taps, prior));
    else {
      // The frame found on the whole picture tells the near look that all of the thing is meant, not only its shirt.
      const hint: Tap[] = framed.length ? [] : [[b[0], b[1], 2], [b[2], b[3], 3]], near = [...hint, ...taps].sort((p, q) => (q[2] > 1 ? 1 : 0) - (p[2] > 1 ? 1 : 0) || (p[2] > 1 ? p[2] - q[2] : 0));
      r = await this.point(f, crop, near); mask = tidy(r.mask, r.side, { taps: this.cells(crop, taps, r.side) });
      // Reaching the rim of the window means that something was left out of it.
      const e = boundsOf({ rect: crop, n: r.side, v: shares(mask) });
      if (e && !this.fits(crop, e, 0.02)) { crop = this.window(e); const f2 = await this.features(v, key, crop); r = await this.point(f2, crop, near); mask = tidy(r.mask, r.side, { taps: this.cells(crop, taps, r.side) }); return { f: f2, r: { ...r, mask }, ...this.look(v, crop, r, mask) }; }
    }
    return { f, r: { ...r, mask }, ...this.look(v, crop, r, mask) };
  }
  /** Each point on its own, one after the other: what lies under it is added or taken away. */
  private async correct(f: Seeing, crop: Rect, taps: Tap[], prior: Grid): Promise<{ mask: Float32Array; r: Cutting }> {
    const n = this.k.grid * 4, base = resample(prior, crop, n); let m = numbers(base), r: Cutting | null = null; const cell = (q: Tap) => Math.max(0, Math.min(n - 1, Math.floor(((q[1] - crop[1]) / crop[3]) * n))) * n + Math.max(0, Math.min(n - 1, Math.floor(((q[0] - crop[0]) / crop[2]) * n))), count = (x: Float32Array) => { let c = 0; for (const v of x) if (v > 0) c++; return c; };
    const off = taps.filter((q) => q[2] === 0);
    for (const q of taps) {
      const inside = m[cell(q)] > 0, one = await this.point(f, crop, [[q[0], q[1], 1]]), size = count(m); tidy(one.mask, n, { taps: this.cells(crop, [[q[0], q[1], 1]], n) });
      if (q[2] === 1) { if (inside) continue; const p = off.length ? await this.point(f, crop, [[q[0], q[1], 1], ...off]) : one; for (let i = 0; i < m.length; i++) if (p.mask[i] > m[i]) m[i] = p.mask[i]; if (m[cell(q)] <= 0) this.dot(m, n, cell(q), 6); } else {
        if (!inside) continue; let both = 0; for (let i = 0; i < m.length; i++) if (m[i] > 0 && one.mask[i] > 0) both++;
        const was = Float32Array.from(m);
        if (both < size * 0.45) { for (let i = 0; i < m.length; i++) if (one.mask[i] > -2) m[i] = Math.min(m[i], -one.mask[i]); } else {
          // The point alone means most of the thing. Together with places that surely stay it means the part.
          const e = boundsOf({ rect: crop, n, v: shares(m) }), p = await this.point(f, crop, [...(e ? [[e[0], e[1], 2], [e[2], e[3], 3]] as Tap[] : []), ...this.sure(m, n, crop, q), q]); for (let i = 0; i < m.length; i++) m[i] = Math.min(m[i], p.mask[i]);
        }
        if (count(m) < size * 0.3) m = was; if (m[cell(q)] > 0) this.dot(m, n, cell(q), -6);
      }
    }
    const e = boundsOf({ rect: crop, n, v: shares(m) }); r = await this.point(f, crop, [...(e ? [[e[0], e[1], 2], [e[2], e[3], 3]] as Tap[] : []), ...taps.filter((q) => q[2] < 2)]);
    return { mask: m, r };
  }
  private dot(m: Float32Array, n: number, at: number, v: number) { const r = Math.max(2, Math.round(n / 50)), X = at % n, Y = (at / n) | 0; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r && X + x >= 0 && Y + y >= 0 && X + x < n && Y + y < n) m[(Y + y) * n + X + x] = v; }
  /** Up to three places deep inside an outline and away from `not`, as points to keep. */
  private sure(m: Float32Array, n: number, crop: Rect, not: Tap): Tap[] {
    const deep = Float32Array.from(m, (v) => (v > 0 ? 1e3 : 0)); for (let i = 0; i < m.length; i++) if (deep[i]) deep[i] = Math.min(deep[i], (i % n ? deep[i - 1] : 0) + 1, (i >= n ? deep[i - n] : 0) + 1); for (let i = m.length - 1; i >= 0; i--) if (deep[i]) deep[i] = Math.min(deep[i], (i % n < n - 1 ? deep[i + 1] : 0) + 1, (i + n < m.length ? deep[i + n] : 0) + 1);
    const out: Tap[] = [], far = (i: number) => { const x = crop[0] + (((i % n) + 0.5) / n) * crop[2], y = crop[1] + ((((i / n) | 0) + 0.5) / n) * crop[3]; return Math.min(1, ...[not, ...out].map((q) => Math.hypot(q[0] - x, q[1] - y) / (Math.max(crop[2], crop[3]) * 0.2))); };
    for (let k = 0; k < 3; k++) { let best = 1, w = -1; for (let i = 0; i < m.length; i++) if (deep[i] > 1) { const s = deep[i] * far(i); if (s > best) { best = s; w = i; } } if (w < 0) break; out.push([crop[0] + (((w % n) + 0.5) / n) * crop[2], crop[1] + ((((w / n) | 0) + 0.5) / n) * crop[3], 1]); }
    return out;
  }
  private look(v: View, crop: Rect, r: Cutting, mask: Float32Array): Look { return { grid: { rect: crop, n: r.side, v: shares(mask) }, sure: r.sure, seen: r.visible, crop, grey: steps(greyOf(v.grab(crop, this.fine), this.fine)) }; }
  /** Makes a mark the thing to follow. `fresh`: nothing from before counts. */
  async begin(m: { f: Seeing; r: Cutting }, fresh: boolean) { if (fresh) this.k.reset(); await this.k.start(m.f, m.r); }
  /** Looks for the thing in one more picture. */
  async next(v: View, last: Look, crop: Rect, part = false): Promise<Look> {
    for (let go = 0; ; go++) {
      const f = await this.k.see(v.grab(crop, this.k.size)), r = await this.k.next(f), g: Grid = { rect: crop, n: r.side, v: r.mask };
      if (!r.visible) { await this.k.keep(f, r); this.k.free(f); return { ...this.look(v, crop, r, new Float32Array(r.mask.length).fill(-12)), seen: false }; }
      // Where the thing should be by now, from how the picture moved since the last look.
      let sent: Grid | null = null, now = greyOf(v.grab(last.crop, this.fine), this.fine);
      if (last.seen) { const from = resample(last.grid, last.crop, this.fine); sent = { rect: last.crop, n: this.fine, v: carry(from.v, flow(steps(now), last.grey, around([from.v], this.fine, 16))) }; }
      const raw = tidy(g.v, g.n, { before: sent, here: crop }); g.v = shares(raw); const b = boundsOf(g);
      if (b && !part && go < 1 && !this.fits(crop, b, 0.02)) { crop = this.window(b); this.k.free(f); continue; } // it reached the rim: once more with more room
      let sure = r.sure, like: number | undefined;
      if (sent) {
        const e = resample(sent, crop, g.n); let both = 0, any = 0; for (let i = 0; i < e.v.length; i++) { both += Math.min(e.v[i], g.v[i]); any += Math.max(e.v[i], g.v[i]); }
        like = any ? both / any : 0; if (like < 0.6) sure = Math.min(sure, like);
        // Steady: small differences to the outline that came along are mostly the model's own trembling.
        for (let i = 0; i < e.v.length; i++) { const d = Math.abs(e.v[i] - g.v[i]); if (d < 0.45) g.v[i] += (e.v[i] - g.v[i]) * 0.4 * (1 - d / 0.45); }
      }
      now = greyOf(v.grab(crop, this.fine), this.fine); await this.k.keep(f, { ...r, mask: raw }); this.k.free(f); return { grid: g, sure, seen: true, crop, grey: steps(now), like };
    }
  }
  /**
   * Follows through pictures that come one after the other in either direction. The first has been marked. `step()` says
   * how far the next look may be. Every picture's outline goes to `put`.
   */
  async run(views: AsyncIterable<View>, last: Look, t: number[], end: number, step: () => number, put: (i: number, l: Line) => void, tick: () => void, fix?: (v: View, now: Look) => Promise<Look | null>, stops: number[] = []) {
    this.place = last.crop; let from = -1, wait: View[] = [], ease = 1;
    const timed = async (v: View, before: Look, crop: Rect, part = false) => { const a = performance.now(), r = await this.next(v, before, crop, part); this.looks++; this.spent += performance.now() - a; return r; };
    for await (const v of views) {
      if (from < 0) { from = v.i; put(v.i, pack(last.grid, t[v.i], last.sure)); tick(); continue; }
      const way = Math.sign(end - from) || 1, stop = stops.find((s) => (s - v.i) * way >= 0), goal = Math.min(...[from + way * Math.max(1, Math.round(step() * ease)), end, ...(stop === undefined ? [] : [stop])].map((x) => x * way)) * way;
      if (v.i !== goal && (goal - v.i) * way > 0) { wait.push(v.keep(last.crop, this.k.size)); tick(); continue; }
      const b = last.seen ? boundsOf(last.grid) : null, crop = b ? (this.fits(last.crop, b) ? last.crop : this.window(b)) : wider(last.crop, this.W, this.H), close = v.keep(last.crop, this.fine); let now = await timed(v, last, crop);
      const fixed = await fix?.(v, now), like = last.seen && now.seen ? now.like ?? 1 : last.seen === now.seen ? 1 : 0;
      // Where a lot has changed since the last look, the pictures between are looked at as well, every second one.
      let a = last, ia = from, rest = wait; if (like < 0.72) for (let k = 1; k < wait.length; k += 2) { const w = wait[k], m = await timed(w, a, last.crop, true); this.between(a, m, w, wait.slice(k - 1, k), ia, w.i, t, put); put(w.i, pack(m.grid, t[w.i], m.seen ? m.sure : -1)); a = m; ia = w.i; rest = wait.slice(k + 1); }
      this.between(a, now, close, rest, ia, v.i, t, put); if (fixed) now = fixed;
      // Calm stretches need fewer looks, quick ones more.
      ease = like > 0.93 ? Math.min(2, ease * 1.2) : like < 0.84 ? Math.max(0.5, ease * 0.6) : ease + (1 - ease) * 0.3;
      put(v.i, pack(now.grid, t[v.i], now.seen ? now.sure : -1)); last = now; this.place = now.crop; from = v.i; wait = []; tick();
    }
  }
  /** Outlines for the pictures between two looks: both are carried to each picture, and where they differ the nearer and better fitting one counts more. */
  private between(a: Look, b: Look, end: View, wait: View[], ia: number, ib: number, t: number[], put: (i: number, l: Line) => void) {
    if (!wait.length) return; const grey = (v: View) => steps(greyOf(v.grab(a.crop, this.fine), this.fine)), bGrey = grey(end), A = resample(a.grid, a.crop, this.fine), B = resample(b.grid, a.crop, this.fine), where = around([A.v, B.v], this.fine, 16);
    for (const w of wait) {
      const u = Math.abs((t[w.i] - t[ia]) / (t[ib] - t[ia])), sure = Math.min(a.sure, b.sure);
      if (!a.seen || !b.seen) { const n = u < 0.5 ? a : b; put(w.i, pack(n.grid, t[w.i], n.seen ? n.sure : -1)); continue; }
      const here = grey(w), fa = flow(here, a.grey, where), fb = flow(here, bGrey, where), ga = carry(A.v, fa), gb = carry(B.v, fb), v = new Float32Array(this.fine * this.fine);
      for (let i = 0; i < v.length; i++) { const p = (1 - u) / (1 + fa.off[i] * 0.15), q = u / (1 + fb.off[i] * 0.15); v[i] = (ga[i] * p + gb[i] * q) / (p + q); }
      // An edge that two answers put side by side is one edge, in the middle.
      for (let i = 0; i < v.length; i++) v[i] = Math.max(0, Math.min(1, (v[i] - 0.5) * 1.25 + 0.5));
      put(w.i, pack({ rect: a.crop, n: this.fine, v }, t[w.i], sure));
    }
  }
}

/** Takes the way back from a correction into what was followed before it: where both agree best, blended over a few pictures. */
export const join = (old: Map<number, Line>, back: Map<number, Line>, from: number, to: number): { worst: number } => {
  const way = Math.sign(to - from) || 1, n = Math.abs(to - from), like = (i: number) => { const p = old.get(i), q = back.get(i); if (!p || !q) return 0; const s = squareAround(Math.min(p.rect[0], q.rect[0]), Math.min(p.rect[1], q.rect[1]), Math.max(p.rect[0] + p.rect[2], q.rect[0] + q.rect[2]), Math.max(p.rect[1] + p.rect[3], q.rect[1] + q.rect[3]), 1.02, 8); return overlap(opened(p, s, 96), opened(q, s, 96)); };
  // From the correction (`from`) outwards to the other mark (`to`), best as far as that mark itself.
  let at = to, best = like(to); if (best < 0.8) for (let k = 0; k < n; k += Math.max(1, Math.round(n / 60))) { const i = to - way * k, s = like(i) - 0.15 * (k / n); if (s > best) { best = s; at = i; } }
  const soft = Math.min(6, n >> 1); for (let k = 0; k <= n; k++) {
    const i = from + way * k, d = (at - i) * way, q = back.get(i), p = old.get(i); if (!q || d < -soft) continue; if (d >= soft || !p) { old.set(i, q); continue; }
    const u = (d + soft) / (2 * soft || 1), s = squareAround(Math.min(p.rect[0], q.rect[0]), Math.min(p.rect[1], q.rect[1]), Math.max(p.rect[0] + p.rect[2], q.rect[0] + q.rect[2]), Math.max(p.rect[1] + p.rect[3], q.rect[1] + q.rect[3]), 1.02, 8); old.set(i, pack(blend(opened(p, s, 192), opened(q, s, 192), u), p.t, Math.min(p.sure, q.sure)));
  }
  return { worst: best };
};
/** Moments where the model was unsure, the worst of each stretch, for the tool to offer. */
export const doubts = (lines: Line[]): number[] => {
  const out: { t: number; s: number }[] = []; for (const l of lines) if (l.sure < 0.55) { const p = out[out.length - 1]; if (p && l.t - p.t < 0.8) { if (l.sure < p.s) { p.t = l.t; p.s = l.sure; } } else out.push({ t: l.t, s: l.sure }); }
  return out.map((q) => q.t);
};
