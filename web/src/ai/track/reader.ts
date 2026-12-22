// Reads a stretch of a video as small upright copies for the trackers: forwards one by one, or backwards in short runs.
// Only as many pictures are open as the trackers can keep up with.
import type { EncodedPacket } from 'mediabunny';
import type { Media } from '../../engine/media.ts';
import type { Frame } from './lib/track-common.js';

export interface Pic extends Frame { i: number }
export interface Stretch { t: number[]; use: number[] } // every picture's time, and the numbers of those that are looked at

/** The times of all pictures shown between two moments, at most about 30 a second, and every n-th of them to look at. */
export const plan = async (m: Media, a: number, b: number, every: number): Promise<Stretch> => {
  let t: number[] = []; const p = m.packets!, first = await p.getKeyPacket(a + m.base, { metadataOnly: true }) ?? await p.getFirstKeyPacket({ metadataOnly: true });
  for (let k: EncodedPacket | null = first; k; k = await p.getNextPacket(k, { metadataOnly: true })) { const s = k.timestamp - m.base; if (s > b + 1) break; t.push(s); }
  t.sort((x, y) => x - y);
  let i = t.findIndex((x) => x > a + 1e-4); i = i < 0 ? t.length - 1 : Math.max(0, i - 1); // the picture that is already showing at `a`
  t = t.slice(i).filter((x) => x < b - 1e-4);
  const pace = t.length > 1 ? (t[t.length - 1] - t[0]) / (t.length - 1) : 1, n = Math.max(1, Math.round(1 / 30 / pace - 0.2));
  if (n > 1) t = t.filter((_, k) => k % n === 0);
  return { t, use: t.map((_, k) => k).filter((k) => k % every === 0 || k === t.length - 1) };
};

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
  /** Pictures number a to b (both counted), of those that are looked at. */
  async *forward(a: number, b: number): AsyncGenerator<Pic> {
    const { m, s: { t, use } } = this, want = use.filter((i) => i >= a && i <= b); if (!want.length) return;
    const ready: Pic[] = []; let next = 0, bad: Error | null = null, wake: (() => void) | null = null;
    const half = t.length > 1 ? ((t[t.length - 1] - t[0]) / (t.length - 1)) * 0.5 : 0.003; // one picture alone: exactly that one, not the first that can be read
    const dec = new VideoDecoder({
      output: (f) => {
        try { const at = f.timestamp / 1e6 - m.base; while (next < want.length && t[want[next]] < at - half) next++; if (next < want.length && Math.abs(t[want[next]] - at) < half) ready.push({ ...this.copy(f), i: want[next++] }); } catch (e) { bad = e as Error; } finally { f.close(); wake?.(); }
      },
      error: (e) => { bad = e; wake?.(); },
    });
    dec.ondequeue = () => wake?.();
    try {
      dec.configure({ ...m.config!, hardwareAcceleration: 'no-preference' });
      const end = t[want[want.length - 1]] + m.base; let pk: EncodedPacket | null = await m.packets!.getKeyPacket(t[want[0]] + m.base + 1e-4) ?? await m.packets!.getFirstKeyPacket(), extra = 0, flushed = false;
      for (;;) {
        if (bad) throw new Error('This video could not be read to the end.');
        if (ready.length) { yield ready.shift()!; continue; }
        if (next >= want.length || flushed) return;
        if (!pk || extra > 20) { await dec.flush(); flushed = true; continue; }
        if (dec.decodeQueueSize < 6) { dec.decode(pk.toEncodedVideoChunk()); if (pk.timestamp > end) extra++; pk = await m.packets!.getNextPacket(pk); if (dec.decodeQueueSize < 6 && !ready.length) continue; }
        if (!ready.length) await new Promise<void>((r) => { wake = r; setTimeout(r, 30); });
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
