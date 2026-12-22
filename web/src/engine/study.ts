// Studies a finished video on the device and describes how it was cut. This file walks through the
// video as fast as it decodes and keeps tiny copies of the frames; shots.ts makes sense of them.
// Nothing leaves the device and no outside model is used.
import type { Media } from './media.ts';
import { FrameSource } from './media.ts';
import { Peaks } from './analyze.ts';
import { D, type Bars, type Detail, type Feat, S, barsOf, feat, findShots, gradeOf, motionOf, nearestLook, wordsOf } from './shots.ts';
import { AudioSampleSink, type EncodedPacket } from 'mediabunny';
import type { Study, StudyShot } from '../core/template.ts';

export const STUDY_MAX = 180; // seconds; longer videos are studied up to here
type Img = VideoFrame | ImageBitmap;
type Ctx = OffscreenCanvasRenderingContext2D;

/** Draws a frame upright into a square, leaving out the bars. */
const put = (x: Ctx, img: Img, rotation: number, X: number, Y: number, side: number, bars: Bars) => {
  const w = side / (1 - 2 * bars.left), h = side / (1 - 2 * bars.top);
  x.save();
  x.beginPath(); x.rect(X, Y, side, side); x.clip();
  x.translate(X + side / 2, Y + side / 2); x.rotate((rotation * Math.PI) / 180);
  if (rotation % 180) x.drawImage(img, -h / 2, -w / 2, h, w); else x.drawImage(img, -w / 2, -h / 2, w, h);
  x.restore();
};
/** Small copies are collected on one sheet and read back together, because each read makes the graphics chip wait. */
export class Sheet {
  private x: Ctx; private ts: number[] = [];
  constructor(private side: number, private cols: number, private rows: number, private out: (d: Uint8ClampedArray, t: number) => void) {
    this.x = new OffscreenCanvas(side * cols, side * rows).getContext('2d', { alpha: false })!;
    this.x.imageSmoothingQuality = 'medium';
  }
  add(img: Img, rotation: number, t: number, bars: Bars) { const i = this.ts.length; put(this.x, img, rotation, (i % this.cols) * this.side, Math.floor(i / this.cols) * this.side, this.side, bars); this.ts.push(t); if (this.ts.length === this.cols * this.rows) this.read(); }
  read() {
    if (!this.ts.length) return;
    const W = this.side * this.cols, d = this.x.getImageData(0, 0, W, this.side * Math.ceil(this.ts.length / this.cols)).data, one = new Uint8ClampedArray(this.side * this.side * 4);
    this.ts.forEach((t, i) => { const X = (i % this.cols) * this.side, Y = Math.floor(i / this.cols) * this.side; for (let y = 0; y < this.side; y++) one.set(d.subarray(((Y + y) * W + X) * 4, ((Y + y) * W + X + this.side) * 4), y * this.side * 4); this.out(one, t); });
    this.ts = [];
  }
}
export const NONE: Bars = { kind: 'none', top: 0, left: 0 };
const grey = (d: Uint8ClampedArray) => { const g = new Uint8Array(D * D); for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 54 + d[i * 4 + 1] * 183 + d[i * 4 + 2] * 19) >> 8; return g; };

/** Plays every packet through the decoder once, in order. */
export const walk = async (m: Media, end: number, each: (f: VideoFrame, t: number) => void, cancelled: () => boolean, from = 0) => {
  let bad: Error | null = null, wake: (() => void) | null = null, done = false;
  const dec = new VideoDecoder({
    output: (f) => { try { const t = f.timestamp / 1e6; if (t < end) each(f, t); else done = true; } catch (e) { bad = e as Error; } finally { f.close(); wake?.(); } },
    error: (e) => { bad = e; wake?.(); },
  });
  dec.ondequeue = () => wake?.();
  try {
    dec.configure({ ...m.config!, hardwareAcceleration: 'no-preference' });
    let pk: EncodedPacket | null = (from > 0 ? await m.packets!.getKeyPacket(from) : null) ?? await m.packets!.getFirstKeyPacket(), extra = 0;
    while (pk && !done && !bad && extra < 20) {
      if (cancelled()) throw new Error('cancelled');
      if (dec.decodeQueueSize > 12) { await new Promise<void>((r) => { wake = r; setTimeout(r, 100); }); continue; }
      dec.decode(pk.toEncodedVideoChunk());
      if (pk.timestamp > end) extra++;
      pk = await m.packets!.getNextPacket(pk);
    }
    if (!bad && !done) await dec.flush();
    if (bad) throw new Error('This video could not be read to the end.');
  } finally { if (dec.state !== 'closed') dec.close(); }
};

export const studyVideo = async (m: Media, progress: (v: number) => void, cancelled: () => boolean): Promise<Study> => {
  if (!m.packets) throw new Error('Choose a video to study.');
  const { duration, rotation, width, height } = m.info, dur = Math.min(duration, STUDY_MAX);
  if (dur < 1) throw new Error('This video is too short to study.');

  // A first look at a few moments finds black bars or a blurred frame round the picture.
  const looks: Uint8Array[] = [], src = new FrameSource(m, 1), first = new Sheet(D, 4, 2, (d) => looks.push(grey(d)));
  try { for (let i = 0; i < 8; i++) { if (cancelled()) throw new Error('cancelled'); const t = (dur * (i + 0.5)) / 8; await src.exact(t); const b = src.best(t); if (b) first.add(b.img, rotation, t, NONE); } } finally { src.close(); }
  first.read();
  const bars = barsOf(looks);
  progress(0.05);

  const f: Feat[] = [], ds: Detail[] = [], step = 1 / 31, small = new Sheet(S, 8, 4, (d, t) => f.push(feat(d, t))), big = new Sheet(D, 4, 2, (d, t) => ds.push({ t, g: grey(d) }));
  let next = -1, nextBig = -1, told = 0;
  await walk(m, dur, (img, t) => {
    if (t < next) return;
    next = Math.max(t, next < 0 ? t : next) + step * 0.98 - 0.002;
    small.add(img, rotation, t, bars);
    if (t >= nextBig) { nextBig = t + 0.19; big.add(img, rotation, t, NONE); }
    if (t - told > 0.4) { told = t; progress(0.05 + (t / dur) * 0.75); }
  }, cancelled);
  small.read(); big.read();
  if (f.length < 8) throw new Error('This video is too short to study.');

  const asp = (width * (1 - 2 * bars.left)) / (height * (1 - 2 * bars.top)), cuts = findShots(f, asp);
  progress(0.86);
  const edges = [0, ...cuts.map((c) => c.at), dur], shots: StudyShot[] = [];
  for (let s = 0; s + 1 < edges.length; s++) {
    if (cancelled()) throw new Error('cancelled');
    const pre = s ? cuts[s - 1] : null, post = cuts[s];
    const a = edges[s] + (pre ? pre.dur / 2 : 0), b = edges[s + 1] - (post ? post.dur / 2 + 0.02 : 0), q = motionOf(f, a, b, asp);
    const px = f.filter((x) => x.t >= a && x.t <= b), hop = Math.max(1, Math.floor(px.length / 6)), g = gradeOf((px.length ? px : [f[0]]).filter((_, i) => i % hop === 0).map((x) => x.rgb));
    shots.push({ dur: edges[s + 1] - edges[s], trans: pre?.id ?? '', transDur: pre?.dur ?? 0, zoom: q.zoom, dx: q.dx, dy: q.dy, shaky: q.shaky, still: q.still, flashes: q.flashes.length, flashAt: q.flashes.map((t) => t + a - edges[s]), ramp: q.ramp, luma: g.luma, contrast: g.sd, sat: g.sat, warm: g.warm, tint: g.tint });
    if (s % 6 === 5) await new Promise((r) => setTimeout(r));
  }
  const grade = nearestLook(gradeOf(f.filter((_, i) => i % Math.max(1, Math.floor(f.length / 120)) === 0).map((x) => x.rgb)));
  progress(0.92);
  const words = wordsOf(ds, cuts, width / height);
  progress(0.95);

  let bpm = 0, beats: number[] = [];
  if (m.audio && (await m.audio.canDecode().catch(() => false))) {
    const pk = new Peaks(await m.audio.getSampleRate());
    let n = 0;
    for await (const s of new AudioSampleSink(m.audio).samples(0, dur)) {
      const l = new Float32Array(s.numberOfFrames); s.copyTo(l, { planeIndex: 0, format: 'f32-planar' }); s.close(); pk.push(l, l);
      if (++n % 200 === 0) { if (cancelled()) throw new Error('cancelled'); await new Promise((r) => setTimeout(r)); }
    }
    ({ bpm, beats } = pk.beats());
  }
  progress(1);
  return { duration: dur, full: duration, width, height, shots, bpm, beats, bars, words, look: grade };
};

export interface Scan { t: number[]; sharp: number[]; motion: number[]; luma: number[]; people: number[]; cx: number[]; cy: number[] }
/** A quick look through a clip for the automatic tools: about two moments a second, fewer in long videos. */
export const scanClip = async (m: Media, look: ((c: OffscreenCanvas) => { share: number; cx: number; cy: number }) | null, progress: (v: number) => void, cancelled: () => boolean): Promise<Scan> => {
  const o: Scan = { t: [], sharp: [], motion: [], luma: [], people: [], cx: [], cy: [] }, side = 256, cv = new OffscreenCanvas(side, side), x = cv.getContext('2d', { alpha: false })!, tiny = new OffscreenCanvas(S, S).getContext('2d', { alpha: false, willReadFrequently: true })!;
  x.imageSmoothingQuality = 'medium'; tiny.imageSmoothingQuality = 'medium';
  const dur = m.info.duration, gap = Math.max(0.4, dur / 240);
  let last: Feat | null = null, shot = 0;
  const see = (img: Img, t: number) => {
    put(x, img, m.image ? 0 : m.info.rotation, 0, 0, side, NONE);
    tiny.drawImage(cv, 0, 0, S, S);
    const f = feat(tiny.getImageData(0, 0, S, S).data, t), p = look?.(cv) ?? { share: 0, cx: 0.5, cy: 0.5 };
    let d = 0; if (last) for (let i = 0; i < f.g.length; i++) d += Math.abs(f.g[i] - last.g[i]);
    o.t.push(t); o.sharp.push((f.gx + f.gy) / (f.sd + 12)); o.motion.push(last ? d / f.g.length / 255 / Math.max(0.2, t - last.t) : 0); o.luma.push(f.luma / 255); o.people.push(p.share); o.cx.push(p.cx); o.cy.push(p.cy);
    if (o.motion.length === 2) o.motion[0] = o.motion[1];
    last = f; progress(Math.min(1, t / Math.max(0.1, dur)));
  };
  if (m.image) { see(m.image, 0); return o; }
  if (!m.packets) return o;
  if (dur <= 40) { await walk(m, dur, (f, t) => { if (t >= shot) { shot = t + gap; see(f, t); } }, cancelled); return o; }
  // Long files: only the frames that can be decoded on their own, so most of the file is skipped.
  const keys: EncodedPacket[] = [];
  for (let t = 0; t < dur; t += gap) { const k = await m.packets.getKeyPacket(t); if (k && keys[keys.length - 1]?.timestamp !== k.timestamp) keys.push(k); if (keys.length % 20 === 0 && cancelled()) throw new Error('cancelled'); }
  const dec = new VideoDecoder({ output: (f) => { see(f, f.timestamp / 1e6); f.close(); }, error: () => {} });
  try { dec.configure({ ...m.config!, hardwareAcceleration: 'no-preference' }); for (const k of keys) { if (cancelled()) throw new Error('cancelled'); dec.decode(k.toEncodedVideoChunk()); while (dec.decodeQueueSize > 4) await new Promise<void>((r) => { dec.ondequeue = () => r(); setTimeout(r, 60); }); } await dec.flush(); } finally { if (dec.state !== 'closed') dec.close(); }
  return o;
};
