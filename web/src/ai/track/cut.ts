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
import { type Bounds, type Grid, type Rect, boundsOf, overlap, resample, roomIn, spread, squareAround, trim, windowFor } from './crop.ts';
import { type Flow, type Grey, around, carry, flow, greyOf, joined, steps } from './flow.ts';
import { type Answer, type Cutout, type Memory, type Seen, Thing } from './lib/cutout.js';
import type { View } from './reader.ts';
import { shares, tidy } from './tidy.ts';

export type Line = Outline & { sure: number }; // one picture's outline, packed, and how sure the model was
interface Look { grid: Grid; sure: number; seen: boolean; crop: Rect; grey: Grey[]; like?: number; off?: number; parts: Float32Array[] } // off: the worst place of that, as a share of a small patch. parts: the model's numbers for each thing that is followed. like: how much of it the outline before, carried along, had right

/** Numbers of a model from shares, for an outline that did not come from it. */
const numbers = (g: Grid): Float32Array => Float32Array.from(g.v, (v) => (v - 0.5) * 16);
const pack = (g: Grid, t: number, sure: number): Line => { const p = trim(g); return { t, rect: p.rect, w: p.w, h: p.h, bytes: packCells(p.cells, p.w, p.h), sure }; };
export const line = (r: { grid: Grid; sure: number }, t: number) => pack(r.grid, t, r.sure);
export const opened = (l: Outline, rect: Rect, n: number): Grid => spread({ rect: l.rect, w: l.w, h: l.h, cells: unpackCells(l.bytes, l.w, l.h) }, rect, n);
const blend = (a: Grid, b: Grid, u: number): Grid => ({ ...a, v: a.v.map((v, i) => v + (b.v[i] - v) * u) });

interface Carried { g: Float32Array; f: Flow } // an outline that was carried to a picture, and how
/** A picture that was marked, and what later pictures need to know of it. */
export interface Marked extends Look { minds: Memory[]; learn: () => Promise<Memory[]> } // minds: empty until learnt, which takes a while and is only needed for following
const most = (a: Float32Array[]) => { const m = Float32Array.from(a[0]); for (const b of a.slice(1)) for (let i = 0; i < m.length; i++) if (b[i] > m[i]) m[i] = b[i]; return m; };
const count = (m: Float32Array) => { let n = 0; for (const v of m) if (v > 0) n++; return n; };

export class Cutter {
  private k: Cutout; private W: number; private H: number;
  private seen: { key: string; crop: Rect; f: Promise<Seen> }[] = [];
  private last: { key: string; asked: string; got: Marked }[] = []; // the last answers on one picture, for one more point or one less
  private things: Thing[] = []; private turn = 0; // the last few pictures the model has looked at
  constructor(k: Cutout, W: number, H: number) { this.k = k; this.W = W; this.H = H; }
  looks = 0; spent = 0; // looks since the caller set them back, and what they took together, in milliseconds
  eye = 0; // milliseconds the last look at a picture took, without what follows it
  fine = 192; // cells across in which movement is looked for
  place: Rect = [0, 0, 1, 1]; // where it was seen last
  private whole(): Rect { return [0, 0, this.W, this.H]; }
  private window(b: Bounds, room?: number) { return windowFor(b, this.W, this.H, room); }
  private long = 0; // its longer side
  /** The window for the next look: the same as before, or a new one when it must jump. What the picture's rim cuts off is larger than what shows; it keeps its size for a while, or it would be lost on its way back in. */
  private towards(r: Rect, b: Bounds): Rect { const shows = Math.max(b[2] - b[0], b[3] - b[1]), cut = b[0] < 4 || b[1] < 4 || b[2] > this.W - 4 || b[3] > this.H - 4; this.long = cut ? Math.max(shows, this.long * 0.97) : shows; return roomIn(r, b, this.W, this.H, 0.1, this.long) ? r : this.window(b, (1.6 * this.long) / Math.max(1, shows)); }
  private fits(r: Rect, b: Bounds, share?: number) { return roomIn(r, b, this.W, this.H, share); }
  private features(v: View, key: string, crop: Rect): Promise<Seen> {
    const old = this.seen.findIndex((s) => s.key === key && s.crop.every((x, i) => Math.abs(x - crop[i]) < 0.5));
    if (old >= 0) { const [s] = this.seen.splice(old, 1); this.seen.push(s); return s.f; }
    const px = v.grab(crop, this.k.size), a = performance.now(), f = this.k.see(px); void f.then(() => { this.eye = performance.now() - a; }, () => {}); this.seen.push({ key, crop, f }); f.catch(() => { this.seen = this.seen.filter((s) => s.f !== f); }); if (this.seen.length > 5) this.drop(this.seen.shift()!.f); return f;
  }
  private drop(f: Promise<Seen>) { void f.then((x) => this.k.free(x), () => {}); }
  /** Slow processors look for movement in fewer cells. Returns how many pictures a second are worth an outline of their own; those between take the mean. */
  pace(v: View): 62 | 31 { this.fine = 192; const g = steps(greyOf(v.grab(this.whole(), 192), 192)), all = new Uint8Array(192 * 192).fill(1); flow(g, g, all); const t = performance.now(); flow(g, g, all); if (performance.now() - t < 25) return 62; this.fine = 128; return 31; }
  forget() { this.last = []; for (const s of this.seen) this.drop(s.f); this.seen = []; }
  private tap(f: Seen, crop: Rect, taps: Tap[], prior: Float32Array | null = null) { const k = this.k.size; return this.k.tap(f, taps.map(([x, y]) => [((x - crop[0]) / crop[2]) * k, ((y - crop[1]) / crop[3]) * k]), taps.map((q) => q[2]), prior); }
  private cells(crop: Rect, taps: Tap[], n: number) { return taps.filter((q) => q[2] === 1).map(([x, y]): [number, number] => [((x - crop[0]) / crop[2]) * n, ((y - crop[1]) / crop[3]) * n]); }

  /** What points on one picture mean. With `prior`, the outline so far, they add to it or take away from it. `parts`: what is followed already, on this same picture. `about`: a window that has the thing in it; without it, and without a frame, the whole picture is looked at first. */
  async mark(v: View, key: string, taps: Tap[], prior: Grid | null, parts?: { crop: Rect; m: Float32Array[] }, about: Rect | null = null): Promise<Marked> {
    const framed = taps.filter((q) => q[2] > 1); if (prior && framed.length) prior = null; // a new frame says anew what the thing is
    const all = this.whole(), n = this.k.side, asked = JSON.stringify(taps); if (this.last[0]?.key !== key) this.last = []; let b = prior && boundsOf(prior);
    const again = prior ? null : this.last.find((x) => x.asked === asked), had = prior || !taps.length ? null : this.last.find((x) => x.asked === JSON.stringify(taps.slice(0, -1))); if (again) return again.got;
    // One more point on the same picture, within the window: the answer before is the best start, and one short step is enough.
    const more = had && taps[taps.length - 1][2] < 2 && taps.every((q) => q[0] > had.got.crop[0] && q[1] > had.got.crop[1] && q[0] < had.got.crop[0] + had.got.crop[2] && q[1] < had.got.crop[1] + had.got.crop[3]) ? had : null;
    if (more) b = boundsOf({ rect: more.got.crop, n, v: shares(more.got.parts[0]) });
    if (!b && framed.length === 2) b = [framed[0][0], framed[0][1], framed[1][0], framed[1][1]];
    else if (!b) {
      const from = about ?? all, f = await this.features(v, key, from), r = await this.points(f, from, taps); b = boundsOf({ rect: from, n, v: shares(r.mask) }) ?? [Math.min(...taps.map((q) => q[0])), Math.min(...taps.map((q) => q[1])), Math.max(...taps.map((q) => q[0])), Math.max(...taps.map((q) => q[1]))];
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
    const got: Marked = { minds: [], learn, ...this.look(v, crop, r, tidy(most(masks), n, { taps: this.cells(crop, taps, n) }), masks) }; if (!prior) { this.last.push({ key, asked, got }); if (this.last.length > 8) this.last.shift(); } return got;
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
  private dot(m: Float32Array, n: number, at: number, v: number) { const r = Math.max(2, Math.round(n / 50)), X = at % n, Y = (at / n) | 0; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r && X + x >= 0 && Y + y >= 0 && X + x < n && Y + y < n) m[(Y + y) * n + X + x] = v; }
  /** The same for an outline of any origin. */
  deep(g: Grid): Tap[] { return this.sure(numbers(g), g.n, g.rect, [-1e6, -1e6, 0]); }
  /** Up to three places deep inside an outline and away from `not`, as points to keep. */
  private sure(m: Float32Array, n: number, crop: Rect, not: Tap): Tap[] {
    const deep = Float32Array.from(m, (v) => (v > 0 ? 1e3 : 0)); for (let i = 0; i < m.length; i++) if (deep[i]) deep[i] = Math.min(deep[i], (i % n ? deep[i - 1] : 0) + 1, (i >= n ? deep[i - n] : 0) + 1); for (let i = m.length - 1; i >= 0; i--) if (deep[i]) deep[i] = Math.min(deep[i], (i % n < n - 1 ? deep[i + 1] : 0) + 1, (i + n < m.length ? deep[i + n] : 0) + 1);
    const out: Tap[] = [], far = (i: number) => { const x = crop[0] + (((i % n) + 0.5) / n) * crop[2], y = crop[1] + ((((i / n) | 0) + 0.5) / n) * crop[3]; return Math.min(1, ...[not, ...out].map((q) => Math.hypot(q[0] - x, q[1] - y) / (Math.max(crop[2], crop[3]) * 0.2))); };
    for (let k = 0; k < 3; k++) { let best = 1, w = -1; for (let i = 0; i < m.length; i++) if (deep[i] > 1) { const s = deep[i] * far(i); if (s > best) { best = s; w = i; } } if (w < 0) break; out.push([crop[0] + (((w % n) + 0.5) / n) * crop[2], crop[1] + ((((w / n) | 0) + 0.5) / n) * crop[3], 1]); }
    return out;
  }
  private look(v: View, crop: Rect, r: Answer, mask: Float32Array, parts: Float32Array[]): Look { return { grid: { rect: crop, n: this.k.side, v: shares(mask) }, sure: r.sure, seen: r.score > 0, crop, grey: steps(greyOf(v.grab(crop, this.fine), this.fine)), parts }; }

  /** Makes a mark the thing to follow. `fresh`: nothing from before counts. */
  begin(m: Marked, fresh: boolean) { const old = fresh ? [] : this.things; this.things = m.minds.map((x, i) => { const t = new Thing(); t.marked = [...(old[i]?.marked ?? []), x].slice(-3); return t; }); }
  /** The last look was at something else: it is not kept in mind. */
  unlearn() { for (const t of this.things) t.past.pop(); }
  /** Looks for the thing in one more picture. `part`: a picture between two others, of which only a part is there. It is not remembered: what is remembered lies evenly in time. */
  async next(v: View, last: Look, crop: Rect, part = false, o: { seen?: Promise<Seen>; sent?: Grid | null; things?: Thing[] } = {}): Promise<Look> {
    const n = this.k.side, turn = ++this.turn, things = o.things ?? this.things;
    for (let go = 0; ; go++) {
      const f = await (o.seen && !go ? o.seen : this.k.see(v.grab(crop, this.k.size))), all: Answer[] = []; for (const t of things) all.push(await this.k.next(f, t)); const [r] = all;
      const keep = async (from?: Float32Array) => { if (!part) for (const [i, t] of things.entries()) { const a = all[i]; if (from) for (let q = 0; q < n * n; q++) if (from[q] <= -11.9 && a.mask[q] > from[q]) a.mask[q] = from[q]; await this.k.keep(f, t, a, turn); } this.k.free(f); };
      // Out of the window at once: before it counts as gone, the whole picture is searched.
      if (r.score <= 0 && !part && go < 1 && last.seen && (crop[2] < this.W - 1 || crop[3] < this.H - 1)) { crop = this.whole(); this.k.free(f); continue; }
      if (r.score <= 0) { await keep(); return this.look(v, crop, r, new Float32Array(n * n).fill(-12), all.map((a) => a.mask)); }
      // Another thing that is out of sight, or has slipped onto the main one, says nothing here.
      for (const a of all.slice(1)) { let both = 0, size = 0; for (let i = 0; i < a.mask.length; i++) if (a.mask[i] > 0) { size++; if (r.mask[i] > 0) both++; } if (a.score <= 0 || both > size * 0.6) a.mask.fill(-12); }
      const g: Grid = { rect: crop, n, v: most(all.map((a) => a.mask)) };
      // Where the thing should be by now, from how the picture moved since the last look.
      let sent: Grid | null = o.sent ?? null;
      if (last.seen && !sent) { const now = greyOf(v.grab(last.crop, this.fine), this.fine); const from = resample(last.grid, last.crop, this.fine); sent = this.sent(last.crop, this.trail(from.v, last.grey, [steps(now)])[0]); }
      const raw = tidy(g.v, g.n, { before: sent, here: crop }); g.v = shares(raw); const b = boundsOf(g);
      const next = b && !roomIn(crop, b, this.W, this.H, 0.02, part ? 1e6 : 0) ? this.window(b) : null; if (next && go < (part ? 1 : 2) && (!part || covers(v.room, next, this.W, this.H))) { crop = next; this.k.free(f); continue; } // it reached the rim: once more with more room
      let sure = r.sure, like: number | undefined, off = 0;
      if (sent) {
        const e = resample(sent, crop, g.n), [x0, y0, w0, h0] = sent.rect; // where the carried outline knows nothing, it says nothing
        let size = 0, free = 0; for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { const X = crop[0] + ((x + 0.5) / n) * crop[2], Y = crop[1] + ((y + 0.5) / n) * crop[3]; size += g.v[i]; if (X < x0 || Y < y0 || X > x0 + w0 || Y > y0 + h0) { e.v[i] = g.v[i]; free += g.v[i]; } }
        let both = 0, any = 0; for (let i = 0; i < e.v.length; i++) { both += Math.min(e.v[i], g.v[i]); any += Math.max(e.v[i], g.v[i]); }
        like = any && free < size * 0.6 ? both / any : 0; off = apart(e.v, g.v, g.n); if (like < 0.6) sure = Math.min(sure, like);
        // Steady: small differences to the outline that came along are mostly the model's own trembling.
        for (let i = 0; i < e.v.length; i++) { const d = Math.abs(e.v[i] - g.v[i]); if (d < 0.45) g.v[i] += (e.v[i] - g.v[i]) * 0.4 * (1 - d / 0.45); }
      }
      const now = greyOf(v.grab(crop, this.fine), this.fine); await keep(raw); return { grid: g, sure, seen: true, crop, grey: steps(now), like, off, parts: all.map((a) => a.mask) };
    }
  }
  /** An outline carried along from picture to picture. Near ones are found in one go; farther ones by one more small step, set right against the picture it came from. */
  private trail(start: Float32Array, first: Grey[], greys: Grey[][]): Carried[] {
    const n = this.fine, out: Carried[] = []; let g = start, f: Flow | undefined, was = first;
    for (const [k, q] of greys.entries()) { const near = around([g], n, 16); f = k < 6 || !f ? flow(q, first, near) : flow(q, first, near, joined(flow(q, was, near), f)); const now = carry(start, f); for (let i = 0; i < now.length; i++) if (!near[i]) now[i] = g[i]; g = now; out.push({ g, f }); was = q; } return out;
  }
  private sent(rect: Rect, c: Carried): Grid { return { rect, n: this.fine, v: c.g }; }
  private greys(v: View, crop: Rect) { return steps(greyOf(v.grab(crop, this.fine), this.fine)); }
  /**
   * Follows through pictures that come one after the other in either direction. The first has been marked. `step()` says
   * how far the next look may be. Every picture's outline goes to `put`. While one look is worked out, the pictures up
   * to the next one are read and that one is prepared already (`ahead`), which other workers do at the same time.
   */
  async run(views: AsyncIterable<View>, last: Look, t: number[], end: number, step: () => number, put: (i: number, l: Line) => void, tick: () => void, fix?: (v: View, now: Look) => Promise<Look | null>, stops: number[] = []) {
    this.gap = t.length > 1 ? Math.max(1, Math.round(((t.length - 1) / (t[t.length - 1] - t[0])) / 6)) : 1; this.place = last.crop; const it = views[Symbol.asyncIterator](); let ease = 1, drift: [number, number] = [0, 0], between: Promise<void> = Promise.resolve(), restless = !last.seen; // restless: it comes or goes at the picture's rim or moves far, so all of the pictures between is kept
    /** Reads on from picture `from` to the next one to look at. The window seldom moves, so the present one is a good guess for it. */
    const leg = async (from: number, crop: Rect) => {
      const way = Math.sign(end - from) || 1, stop = stops.find((s) => (s - from) * way > 0), goal = Math.min(...[from + way * Math.max(1, Math.round(step() * ease)), end, ...(stop === undefined ? [] : [stop])].map((x) => x * way)) * way, wide = restless ? this.whole() : grown(crop, this.W, this.H), side = Math.round(this.k.size * Math.min(restless ? 1.7 : 1.3, Math.max(wide[2], wide[3]) / Math.max(crop[2], crop[3]))), wait: View[] = [];
      for (;;) {
        const r = await it.next(); let v: View; if (r.done) { const x = wait.pop(); if (!x) return null; v = x; } else { v = r.value; if ((goal - v.i) * way > 0) { wait.push(v.keep(wide, side)); tick(); continue; } }
        const ask = (x: View) => { const f = this.k.see(x.grab(crop, this.k.size)); f.catch(() => {}); return f; }, seen = ask(v), mids = new Map<number, Promise<Seen>>(); if (this.ahead) { const split = (a: number, b: number) => { if (b - a <= this.gap) return; const h = (a + b) >> 1; mids.set(wait[h].i, ask(wait[h])); split(a, h); split(h + 1, b); }; split(0, wait.length); }
        return { v: v.keep(wide, side), wait, crop, seen, mids };
      }
    };
    const go = (from: number, crop: Rect) => { const p = leg(from, crop); p.catch(() => {}); return p; };
    try {
      const one = await it.next(); if (one.done) return; let from = one.value.i; put(from, pack(last.grid, t[from], last.sure)); tick();
      const guess = () => { const b = last.seen ? boundsOf(last.grid) : null; if (!b) return this.whole(); const long = this.long, r = this.towards(last.crop, b); this.long = long; return r; };
      for (let now = go(from, guess()); ;) {
        const g = await now; if (!g) break; const a0 = performance.now(), { v, wait } = g, b = last.seen ? boundsOf(last.grid) : null, far = v.i - from, there: Bounds | null = b && [b[0] + drift[0] * far, b[1] + drift[1] * far, b[2] + drift[0] * far, b[3] + drift[1] * far], crop = there ? this.towards(last.crop, there) : this.whole(), same = crop.every((x, i) => Math.abs(x - g.crop[i]) < 0.5);
        if (!same) void g.seen.then((x) => this.k.free(x), () => {});
        const more = this.ahead && v.i !== end ? go(v.i, crop) : null, greys = last.seen ? [...wait, v].map((w) => this.greys(w, last.crop)) : [], trail = last.seen ? this.trail(resample(last.grid, last.crop, this.fine).v, last.grey, greys) : [], sent = trail.length ? this.sent(last.crop, trail[trail.length - 1]) : null;
        let look = await this.next(v, last, crop, false, { sent, seen: same ? g.seen : undefined }); this.looks++;
        const fixed = await fix?.(v, look), like = last.seen && look.seen ? look.like ?? 1 : last.seen === look.seen ? 1 : 0, off = like ? look.off ?? 0 : 0;
        // The pictures between change nothing that comes later. With helpers they are worked out while the next look goes on, one stretch at a time.
        await between; const a1 = last, i1 = from, things = this.things.map((x) => { const c = new Thing(); c.marked = [...x.marked]; c.past = [...x.past]; return c; });
        between = this.fill(a1, look, wait, greys, trail, i1, v.i, t, put, like < 0.72 || off > this.doubt, v, { crop: g.crop, f: g.mids }, things).then(() => { for (const f of g.mids.values()) void f.then((x) => this.k.free(x), () => {}); for (const w of [...wait, v]) w.done?.(); }); between.catch(() => {}); if (!this.ahead) await between; if (fixed) look = fixed;
        // Calm stretches need fewer looks, quick ones more.
        ease = like > 0.93 && off < this.doubt * 0.6 ? Math.min(1.5, ease * 1.2) : like < 0.8 ? Math.max(0.7, ease * 0.75) : ease + (1 - ease) * 0.3;
        const e = look.seen ? boundsOf(look.grid) : null; drift = b && e ? [(e[0] + e[2] - b[0] - b[2]) / 2 / far, (e[1] + e[3] - b[1] - b[3]) / 2 / far] : [0, 0]; restless = !e || e[0] < 4 || e[1] < 4 || e[2] > this.W - 4 || e[3] > this.H - 4 || Math.hypot(...drift) * Math.abs(far) > 0.06 * Math.max(look.crop[2], look.crop[3]); // it will likely go on like that
        put(v.i, pack(look.grid, t[v.i], look.seen ? look.sure : -1)); last = look; this.place = look.crop; from = v.i; tick(); this.spent += performance.now() - a0; if (from === end) break;
        now = more ?? go(from, guess());
      }
      await between;
    } finally { await between.catch(() => {}); void it.return?.(); }
  }
  ahead = false; // whether other workers do the looking, so that the next picture can be prepared meanwhile
  private gap = 5; // how many pictures in a row may do without any look of their own: a sixth of a second
  doubt = 0.45; // how much of a small patch may differ between an outline that was carried along and the model's own, before the pictures between are looked at too
  meet = 0.2; // the same for the outlines from both sides, where they meet in the middle
  /** Outlines for the pictures between two looks. Both are carried to each picture, and where they differ the nearer and better fitting one counts more. Where the way from one to the other was not clear, the picture in the middle is looked at as well. */
  private async fill(a: Look, b: Look, wait: View[], greys: Grey[][], trail: Carried[], ia: number, ib: number, t: number[], put: (i: number, l: Line) => void, unsure: boolean, end: View, mids: { crop: Rect; f: Map<number, Promise<Seen>> }, things: Thing[]) {
    if (!wait.length) return;
    const half = wait.length >> 1, n = this.fine, nearest = (most: number) => { for (const w of wait) { const x = Math.abs(t[w.i] - t[ia]) < Math.abs(t[ib] - t[w.i]) ? a : b; put(w.i, pack(x.grid, t[w.i], x.seen ? Math.min(most, x.sure) : -1)); } };
    if ((a.seen || b.seen) && (wait.length > this.gap || (unsure && wait.length > 1))) {
      const w = wait[half], base = a.seen ? a : b, sent = trail.length ? this.sent(a.crop, trail[half]) : null, ready = base.crop.every((x, i) => Math.abs(x - mids.crop[i]) < 0.5) ? mids.f.get(w.i) : undefined; if (ready) mids.f.delete(w.i);
      const m = await this.next(w, base, base.crop, true, { sent, seen: ready, things }); this.looks++;
      if (!m.seen && a.seen && b.seen) { nearest(0.3); return; } // both sides have it, so it is only out of what was kept of this picture
      put(w.i, pack(m.grid, t[w.i], m.seen ? m.sure : -1));
      const odd = (x: Look, y: Look) => x.seen !== y.seen; await this.fill(a, m, wait.slice(0, half), greys, trail, ia, w.i, t, put, odd(a, m) || (m.off ?? 0) > this.doubt || (m.like ?? 1) < 0.72, w, mids, things);
      const rest = wait.slice(half + 1); if (!rest.length) return; const g = [...rest, end].map((v) => this.greys(v, m.crop)), on = m.seen && b.seen ? this.trail(resample(m.grid, m.crop, n).v, m.grey, g) : [], e = on.length ? resample(b.grid, m.crop, n).v : null;
      await this.fill(m, b, rest, g, on, w.i, ib, t, put, odd(m, b) || (!!e && apart(on[on.length - 1].g, e, n) > this.doubt), end, mids, things); return;
    }
    if (!a.seen || !b.seen || !trail.length) { nearest(1); return; }
    const B = resample(b.grid, a.crop, n), back = this.trail(B.v, greys[wait.length], greys.slice(0, wait.length).reverse()).reverse();
    // A foot that swings quickly can be right in both looks and still be lost on the way: then the two do not meet, and the middle is looked at.
    if (wait.length > 2) { const gap = apart(trail[half].g, back[half].g, n); if (gap > this.meet) { await this.fill(a, b, wait, greys, trail, ia, ib, t, put, true, end, mids, things); return; } }
    for (const [k, w] of wait.entries()) {
      const u = Math.abs((t[w.i] - t[ia]) / (t[ib] - t[ia])), fa = trail[k], fb = back[k], v = new Float32Array(n * n);
      for (let i = 0; i < v.length; i++) { const p = (1 - u) / (1 + fa.f.off[i] * 0.15), q = u / (1 + fb.f.off[i] * 0.15); v[i] = (fa.g[i] * p + fb.g[i] * q) / (p + q); }
      // An edge that two answers put side by side is one edge, in the middle.
      for (let i = 0; i < v.length; i++) v[i] = Math.max(0, Math.min(1, (v[i] - 0.5) * 1.25 + 0.5));
      put(w.i, pack({ rect: a.crop, n, v }, t[w.i], Math.min(a.sure, b.sure)));
    }
  }
}
/** A window with a quarter more to each side, for pictures that are kept until it is known where the thing went. */
const grown = (r: Rect, W: number, H: number): Rect => { const x = Math.max(0, r[0] - r[2] / 6), y = Math.max(0, r[1] - r[3] / 6); return [x, y, Math.min(W, r[0] + (r[2] * 7) / 6) - x, Math.min(H, r[1] + (r[3] * 7) / 6) - y]; };
/** Whether a window shows only what was kept of a picture, a small rim aside. */
const covers = (room: readonly number[] | undefined, r: Rect, W: number, H: number): boolean => { if (!room) return true; const s = Math.max(r[2], r[3]) * 0.05; return Math.max(0, r[0]) >= room[0] - s && Math.max(0, r[1]) >= room[1] - s && Math.min(W, r[0] + r[2]) <= room[0] + room[2] + s && Math.min(H, r[1] + r[3]) <= room[1] + room[3] + s; };
/** How much two outlines differ where they differ most: the share of a small patch that only one of them covers. A lost arm shows here, in the whole it would hardly count. */
export const apart = (a: ArrayLike<number>, b: ArrayLike<number>, n: number): number => {
  const c = 16, s = n / c, sum = new Float32Array((c + 1) * (c + 1)); for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { const d = Math.abs(a[i] - b[i]); if (d > 0.5) sum[Math.floor(y / s) * (c + 1) + Math.floor(x / s)] += d; }
  let most = 0; for (let y = 0; y < c; y++) for (let x = 0; x < c; x++) { const i = y * (c + 1) + x; most = Math.max(most, sum[i] + sum[i + 1] + sum[i + c + 1] + sum[i + c + 2]); } return most / (4 * s * s);
};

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
