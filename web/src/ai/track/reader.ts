// Reads a stretch of a video as small upright copies for the trackers: forwards one by one, or backwards in short runs.
// Only as many pictures are open as the trackers can keep up with.
import type { EncodedPacket } from 'mediabunny';
import type { Media } from '../../engine/media.ts';
import { still } from '../../engine/still.ts';
import { type Flow, type Grey, flow, greyOf, steps } from './flow.ts';
import type { Frame } from './lib/track-common.js';

export interface Pic extends Frame { i: number }
export interface Stretch { t: number[]; use: number[] } // every picture's time, and the numbers of those that are looked at

/** The times of all pictures shown between two moments, at most about `most` a second, and every n-th of them to look at. */
export const plan = async (m: Media, a: number, b: number, every: number, most = 30): Promise<Stretch> => {
  let t: number[] = []; const p = m.packets!, first = await p.getKeyPacket(a + m.base, { metadataOnly: true }) ?? await p.getFirstKeyPacket({ metadataOnly: true });
  for (let k: EncodedPacket | null = first; k; k = await p.getNextPacket(k, { metadataOnly: true })) { const s = k.timestamp - m.base; if (s > b + 1) break; t.push(s); }
  t.sort((x, y) => x - y);
  let i = t.findIndex((x) => x > a + 1e-4); i = i < 0 ? t.length - 1 : Math.max(0, i - 1); // the picture that is already showing at `a`
  t = t.slice(i).filter((x) => x < b - 1e-4);
  const pace = t.length > 1 ? (t[t.length - 1] - t[0]) / (t.length - 1) : 1, n = Math.max(1, Math.round(1 / most / pace - 0.2));
  if (n > 1) t = t.filter((_, k) => k % n === 0);
  return { t, use: t.map((_, k) => k).filter((k) => k % every === 0 || k === t.length - 1) };
};

/** Where to begin decoding for a picture. Some decoders lose one or two right behind the first key picture they get, because they do not know yet that pictures come out of order; so for those it begins one key picture earlier. */
const startFor = async (m: Media, t: number): Promise<EncodedPacket | null> => {
  const at = t + m.base, k = await m.packets!.getKeyPacket(at + 1e-4) ?? await m.packets!.getFirstKeyPacket(); if (!k || at - k.timestamp < 1e-3 || at - k.timestamp > 0.2) return k;
  const e = await m.packets!.getKeyPacket(k.timestamp - 1e-4); return e && k.timestamp - e.timestamp < 3 ? e : k;
};
/** Puts pictures back in order. Right after a key picture some decoders hand out a later one before those that belong in front of it. */
export class InOrder<T> {
  next = 0; private held = new Map<number, T>(); private t: number[]; private near: number;
  constructor(t: number[], near: number) { this.t = t; this.near = near; }
  /** Which of the wanted times this is, if it is still wanted; else -1. */
  find(s: number) { let i = this.next; while (i + 1 < this.t.length && Math.abs(this.t[i + 1] - s) < Math.abs(this.t[i] - s)) i++; return i < this.t.length && Math.abs(this.t[i] - s) <= this.near && !this.held.has(i) ? i : -1; }
  put(i: number, x: T) { this.held.set(i, x); }
  /** The next one, if it is there. One that never comes is passed over once three later ones wait, or at the end. */
  take(end: boolean): [number, T] | null { if (!this.held.has(this.next)) { if (!this.held.size || (!end && this.held.size < 4)) return null; this.next = Math.min(...this.held.keys()); } const x = this.held.get(this.next)!; this.held.delete(this.next); return [this.next++, x]; }
  get done() { return this.next >= this.t.length; }
  get size() { return this.held.size; }
  rest(): T[] { return [...this.held.values()]; }
}

export class Reader {
  readonly w: number; readonly h: number; readonly k: number; // size of the copies, and their pixels per pixel of the picture
  private x: OffscreenCanvasRenderingContext2D;
  /** `square`: pressed into a square, as the cut-out model wants it. */
  constructor(private m: Media, private s: Stretch, side: number, square = false) {
    const { width, height } = m.info; this.k = Math.min(1, side / Math.max(width, height));
    this.w = Math.max(2, Math.round(width * this.k)); this.h = Math.max(2, Math.round(height * this.k));
    if (square) this.w = this.h = side;
    this.x = new OffscreenCanvas(this.w, this.h).getContext('2d', { alpha: false, willReadFrequently: true })!;
    this.x.imageSmoothingQuality = 'medium';
  }
  copy(img: VideoFrame | ImageBitmap): Frame {
    const { x, w, h } = this, r = this.m.info.rotation, turned = r % 180 !== 0;
    x.setTransform(1, 0, 0, 1, 0, 0); x.translate(w / 2, h / 2); x.rotate((r * Math.PI) / 180);
    if (turned) x.drawImage(img, -h / 2, -w / 2, h, w); else x.drawImage(img, -w / 2, -h / 2, w, h);
    return { data: x.getImageData(0, 0, w, h).data, width: w, height: h };
  }
  /** Pictures number a to b (both counted), of those that are looked at. A decoder that broke off, as happens in Safari when its graphics
   *  part starts anew, is opened again where it stopped. */
  async *forward(a: number, b: number): AsyncGenerator<Pic> {
    for (let from = a, tries = 0; ;) {
      try { for await (const p of this.once(from, b)) { from = p.i + 1; tries = 0; yield p; } return; } catch (e) { if (++tries > 3) throw e; await new Promise((r) => setTimeout(r, 500 * tries)); }
    }
  }
  async *once(a: number, b: number): AsyncGenerator<Pic> {
    const { m, s: { t, use } } = this, want = use.filter((i) => i >= a && i <= b); if (!want.length) return;
    let bad: Error | null = null, wake: (() => void) | null = null;
    const half = t.length > 1 ? ((t[t.length - 1] - t[0]) / (t.length - 1)) * 0.5 : 0.003; // one picture alone: exactly that one, not the first that can be read
    const line = new InOrder<Pic>(want.map((i) => t[i]), half * 0.999);
    const dec = new VideoDecoder({
      output: (f) => {
        try { const k = line.find(f.timestamp / 1e6 - m.base); if (k >= 0) { f = still(f, true); line.put(k, { ...this.copy(f), i: want[k] }); } } catch (e) { bad = e as Error; } finally { f.close(); wake?.(); }
      },
      error: (e) => { bad = e; console.info('reader:', String(e)); wake?.(); },
    });
    dec.ondequeue = () => wake?.();
    try {
      dec.configure({ ...m.config!, hardwareAcceleration: 'no-preference' });
      const end = t[want[want.length - 1]] + m.base; let pk: EncodedPacket | null = await startFor(m, t[want[0]]), extra = 0, flushed = false;
      for (;;) {
        if (bad) throw new Error('This video could not be read to the end. ' + String(bad).slice(0, 160));
        const got = line.take(flushed); if (got) { yield got[1]; continue; }
        if (line.done || flushed) return;
        if (!pk || extra > 20) { await dec.flush(); flushed = true; continue; }
        if (dec.decodeQueueSize < 6) { dec.decode(pk.toEncodedVideoChunk()); if (pk.timestamp > end) extra++; pk = await m.packets!.getNextPacket(pk); if (dec.decodeQueueSize < 6) continue; }
        await new Promise<void>((r) => { wake = r; setTimeout(r, 30); });
      }
    } finally { if (dec.state !== 'closed') dec.close(); }
  }
  /** The same from b down to a. Short runs are read forwards and handed out from the end. */
  async *backward(a: number, b: number): AsyncGenerator<Pic> {
    const want = this.s.use.filter((i) => i >= a && i <= b), run = Math.max(6, Math.min(48, Math.floor(32e6 / (this.w * this.h * 4))));
    for (let e = want.length; e > 0; e -= run) {
      const part = want.slice(Math.max(0, e - run), e), pics: Pic[] = [];
      for await (const p of this.forward(part[0], part[part.length - 1])) pics.push(p);
      while (pics.length) yield pics.pop()!;
    }
  }
}

/** One picture that is open: any part of it can be read, at any size, straight from the video's own pixels. */
export interface Moved { grey: Grey[]; ways: Flow[] }
export interface View { i: number; grab: (rect: readonly number[], n: number) => Uint8ClampedArray; px: (rect: readonly number[], n: number) => Promise<Uint8ClampedArray>; grey: (rect: readonly number[], n: number) => Promise<Grey[]>; moved: (rect: readonly number[], n: number, to: Grey[][], where: Uint8Array) => Promise<Moved>; eyes: (rect: readonly number[], n: number) => Uint8ClampedArray | number; send?: (rect: readonly number[], n: number) => (to: number) => number; copy: () => Promise<ImageBitmap>; keep: (rect: readonly number[], n: number) => View; free: () => void; hold?: () => View } // px, grey: the same for a picture that may be open in another worker (net/brush.ts), where `grab` is not to be had; also what they ask for is drawn before a `free` that comes after. moved: that, and where each cell was in other pictures of the same part. eyes: for the model alone, as numbers or as a ticket for them. send: the same for the shape of a person (net/figure.ts). free: a kept part is not needed any more. copy: all of it, upright. keep: one part of it that stays readable after the picture has gone. hold: the whole of it stays open until it is freed; not more than one or two at a time
/** Pictures one after the other. `on`: up to picture `goal` at once; those on the way are kept as `rect` (`thin`: only every second one, counted from there). */
export interface Walk extends AsyncGenerator<View, undefined, undefined> { on?: (goal: number, thin: number | null, rect: readonly number[], n: number) => Promise<{ v: View | null; wait: View[]; left: number[] }> }
/** All pictures of a stretch one after the other, without a copy of the whole. For the cut-out, which looks closely at one place. */
export class Close {
  // Canvases are used again and again, one kind for each size. A new one for every picture filled an iPhone's memory within
  // seconds: a browser frees them only when it tidies up, and a worker that is busy all the time never gives it the moment.
  private desk = new Map<number, OffscreenCanvasRenderingContext2D>(); private spare = new Map<number, OffscreenCanvasRenderingContext2D[]>();
  private sheet(n: number) { return new OffscreenCanvas(n, n).getContext('2d', { alpha: false, willReadFrequently: true })!; }
  private m: Media; private t: number[]; private W: number; private H: number;
  constructor(m: Media, t: number[]) { this.m = m; this.t = t; this.W = m.info.width; this.H = m.info.height; }
  /** Gives the memory of all canvases back at once. */
  end() { for (const x of [...this.desk.values(), ...[...this.spare.values()].flat()]) x.canvas.width = x.canvas.height = 1; this.desk.clear(); this.spare.clear(); }
  /** `img` drawn so that `rect` fills n by n pixels, pressed together if it is not square. What lies over the picture's rim is grey, as the model expects. */
  private put(x: OffscreenCanvasRenderingContext2D, img: CanvasImageSource, rect: readonly number[], n: number, own?: readonly number[]) {
    const k = n / rect[2], q = n / rect[3]; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#7c7468'; x.fillRect(0, 0, n, n); x.imageSmoothingQuality = Math.min(k, q) < 0.6 ? 'medium' : 'low'; x.setTransform(k, 0, 0, q, -rect[0] * k, -rect[1] * q);
    if (own) { x.drawImage(img, own[0], own[1], own[2], own[3]); return; }
    const { W, H } = this, r = this.m.info.rotation; x.translate(W / 2, H / 2); x.rotate((r * Math.PI) / 180);
    if (r % 180) x.drawImage(img, -H / 2, -W / 2, H, W); else x.drawImage(img, -W / 2, -H / 2, W, H);
  }
  view(i: number, img: CanvasImageSource, own?: readonly number[]): View {
    const grab = (rect: readonly number[], n: number) => { let x = this.desk.get(n); if (!x) this.desk.set(n, (x = this.sheet(n))); this.put(x, img, rect, n, own); return x.getImageData(0, 0, n, n).data; };
    return { i, free: () => {}, grab, px: async (rect, n) => grab(rect, n), grey: async (rect, n) => steps(greyOf(grab(rect, n), n)), moved: async (rect, n, to, where) => { const g = steps(greyOf(grab(rect, n), n)); return { grey: g, ways: to.map((x) => flow(g, x, where)) }; }, eyes: grab, keep: (rect, n) => {
      const l = this.spare.get(n) ?? [], x = l.pop() ?? this.sheet(n); this.spare.set(n, l); this.put(x, img, rect, n, own); let used = true;
      return { ...this.view(i, x.canvas, rect), free: () => { if (used) { used = false; l.push(x); } } };
    }, copy: () => { const { W, H } = this, k = Math.min(1, 1920 / Math.max(W, H)), s = Math.round(Math.max(W, H) * k), c = new OffscreenCanvas(Math.round(W * k), Math.round(H * k)); this.put(c.getContext('2d', { alpha: false, willReadFrequently: true /* it is only ever read, and Safari on a virtual Mac cannot hand out one that its graphics chip holds */ })!, img, [0, 0, Math.max(W, H), Math.max(W, H)], s, own); const out = createImageBitmap(c); void out.finally(() => { c.width = c.height = 1; }).catch(() => {}); return out; } };
  }
  /** Pictures number a to b, both counted. Each is open only until the next is asked for. */
  async *forward(a: number, b: number): AsyncGenerator<View, undefined, undefined> { for await (const [i, f] of this.frames(a, b)) yield { ...this.view(i, f), hold: () => { const g = f.clone(); return { ...this.view(i, g), free: () => g.close() }; } }; }
  private async *frames(a: number, b: number): AsyncGenerator<[number, VideoFrame]> {
    const { m, t } = this; if (b < a) return; let bad = false, wake: (() => void) | null = null, open: VideoFrame | null = null;
    const slack = t.length > 1 ? ((t[t.length - 1] - t[0]) / (t.length - 1)) * 0.4 : 0.003;
    const line = new InOrder<VideoFrame>(t.slice(a, b + 1), slack), dec = new VideoDecoder({ output: (f) => { const k = line.find(f.timestamp / 1e6 - m.base); if (k >= 0) line.put(k, still(f, true)); else f.close(); wake?.(); }, error: () => { bad = true; wake?.(); } });
    dec.ondequeue = () => wake?.();
    try {
      dec.configure({ ...m.config!, hardwareAcceleration: 'no-preference' });
      const end = t[b] + m.base; let pk: EncodedPacket | null = await startFor(m, t[a]), extra = 0, flushed = false;
      for (;;) {
        if (bad) throw new Error('This video could not be read to the end. ' + String(bad).slice(0, 160));
        const got = line.take(flushed); if (got) { open = got[1]; yield [a + got[0], open]; open.close(); open = null; continue; }
        if (line.done || flushed) return;
        if (!pk || extra > 20) { await dec.flush(); flushed = true; continue; }
        // Few at a time: open pictures belong to the video chip, which has only a handful.
        if (dec.decodeQueueSize < 2) { dec.decode(pk.toEncodedVideoChunk()); if (pk.timestamp > end) extra++; pk = await m.packets!.getNextPacket(pk); if (dec.decodeQueueSize < 2) continue; }
        await new Promise<void>((r) => { wake = r; setTimeout(r, 20); });
      }
    } finally { open?.close(); for (const f of line.rest()) f.close(); if (dec.state !== 'closed') dec.close(); }
  }
  /** The same from b down to a. Short runs are read forwards, only the part `where()` says, and handed out from the end. */
  async *backward(a: number, b: number, where: (pictures: number) => readonly number[] | Promise<readonly number[]>): AsyncGenerator<View, undefined, undefined> {
    const { W, H } = this;
    for (let e = b; e >= a;) {
      // The place may drift during a run, so the part that is kept is a good deal wider.
      const r = await where(Math.min(24, e - a + 1)), room = Math.max(W, H) * 0.12, px = Math.max(r[2] * 0.3, room), py = Math.max(r[3] * 0.3, room), x0 = Math.max(0, r[0] - px), y0 = Math.max(0, r[1] - py), x1 = Math.min(W, r[0] + r[2] + px), y1 = Math.min(H, r[1] + r[3] + py), k = Math.min(1, 1100 / Math.max(x1 - x0, y1 - y0)), w = Math.max(2, Math.round((x1 - x0) * k)), h = Math.max(2, Math.round((y1 - y0) * k)), own = [x0, y0, x1 - x0, y1 - y0];
      const s = Math.max(a, e - Math.max(5, Math.min(23, Math.floor(40e6 / (w * h * 4)))) + 1), run: [number, OffscreenCanvas][] = [];
      for await (const [i, f] of this.frames(s, e)) { const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { alpha: false, willReadFrequently: true })!, K = w / own[2]; x.setTransform(K, 0, 0, h / own[3], -x0 * K, (-y0 * h) / own[3]); x.translate(W / 2, H / 2); const q = this.m.info.rotation; x.rotate((q * Math.PI) / 180); if (q % 180) x.drawImage(f, -H / 2, -W / 2, H, W); else x.drawImage(f, -W / 2, -H / 2, W, H); run.push([i, c]); }
      while (run.length) { const [i, c] = run.pop()!, free = () => { c.width = c.height = 1; }; let held = false; yield { ...this.view(i, c, own), hold: () => { held = true; return { ...this.view(i, c, own), free }; } }; if (!held) free(); }
      e = s - 1;
    }
  }
}
