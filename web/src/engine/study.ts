// Studies a finished video on the device and describes how it was cut. This file walks through the video once, as fast
// as it decodes, and keeps small copies of the frames (frames.ts). describe.ts makes sense of them, with shots.ts for
// cuts and moves, layers.ts for pictures that share the screen, looks.ts for looks and fades. ai/text reads the words.
// Nothing leaves the device, nothing is written anywhere, and no outside model is used here.
import type { Media } from './media.ts';
import { FrameSource } from './media.ts';
import { Peaks } from './analyze.ts';
import { type Big, type Moment, bigOf, greys, moment, smallSize } from './frames.ts';
import { describe } from './describe.ts';
import { steady } from './steady.ts';
import { D, type Bars, type Cut, type Detail, type Feat, S, feat, wordsOf } from './shots.ts';
import { type Fine, innerOf, settled, surroundOf } from './surround.ts';
import { AudioSampleSink, type EncodedPacket } from 'mediabunny';
import { type Study, beatShare } from '../core/template.ts';
import type { FoundText } from '../ai/text/types.ts';
import { cards } from './cards.ts';
import { wordLayers } from './layers.ts';
import { onlyWords, settle } from './settle.ts';
import { type Lesson, applyLessons } from '../core/learned.ts';
import { Strokes, averaged, joinStrokes, noLetters } from './strokes.ts';
import { Ink, bothWays } from './ink.ts';
import { shrinks } from './shrinks.ts';
import { moreOf } from '../ai/text/more.ts';

export const STUDY_MAX = 180; // seconds; longer videos are studied up to here
const BIG = 480; // width of the larger looks, and of the pictures the reader of words gets
type Img = VideoFrame | ImageBitmap;
type Ctx = OffscreenCanvasRenderingContext2D;

/** Draws a frame upright into a box, leaving out the bars. */
const put = (x: Ctx, img: Img, rotation: number, X: number, Y: number, W: number, H: number, bars: Bars) => {
  const r = innerOf(bars), w = W / (r.x1 - r.x0), h = H / (r.y1 - r.y0);
  x.save();
  x.beginPath(); x.rect(X, Y, W, H); x.clip();
  x.translate(X + W / 2 + (0.5 - (r.x0 + r.x1) / 2) * w, Y + H / 2 + (0.5 - (r.y0 + r.y1) / 2) * h); x.rotate((rotation * Math.PI) / 180);
  if (rotation % 180) x.drawImage(img, -h / 2, -w / 2, h, w); else x.drawImage(img, -w / 2, -h / 2, w, h);
  x.restore();
};
/** Small copies are collected on one sheet and read back together, because each read makes the graphics chip wait. */
export class Sheet {
  private x: Ctx; private ts: number[] = [];
  constructor(private w: number, private h: number, private cols: number, private rows: number, private out: (d: Uint8ClampedArray, t: number) => void) {
    this.x = new OffscreenCanvas(w * cols, h * rows).getContext('2d', shrinks(rows * cols === 1))!;
    this.x.imageSmoothingQuality = 'medium';
  }
  add(img: Img, rotation: number, t: number, bars: Bars) { const i = this.ts.length; put(this.x, img, rotation, (i % this.cols) * this.w, Math.floor(i / this.cols) * this.h, this.w, this.h, bars); this.ts.push(t); if (this.ts.length === this.cols * this.rows) this.read(); }
  read() {
    if (!this.ts.length) return;
    const { w, h, cols } = this, W = w * cols, d = this.x.getImageData(0, 0, W, h * Math.ceil(this.ts.length / cols)).data;
    if (cols === 1) this.ts.forEach((t, i) => this.out(d.subarray(i * w * h * 4, (i + 1) * w * h * 4), t));
    else { const one = new Uint8ClampedArray(w * h * 4); this.ts.forEach((t, i) => { const X = (i % cols) * w, Y = Math.floor(i / cols) * h; for (let y = 0; y < h; y++) one.set(d.subarray(((Y + y) * W + X) * 4, ((Y + y) * W + X + w) * 4), y * w * 4); this.out(one, t); }); }
    this.ts = [];
  }
}
export const NONE: Bars = { kind: 'none', top: 0, left: 0 };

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

const studied = async (m: Media, base: string, progress: (v: number) => void, cancelled: () => boolean, open: { close(): void }[], lessons: Lesson[]): Promise<Study> => {
  if (!m.packets) throw new Error('Choose a video to study.');
  const { duration, rotation, width, height } = m.info, dur = Math.min(duration, STUDY_MAX);
  if (dur < 1) throw new Error('This video is too short to study.');
  const stop = () => { if (cancelled()) throw new Error('cancelled'); };

  // A first look at a few moments finds bars, a card or a blurred frame round the picture.
  const looks: Uint8ClampedArray[] = [], fine: Fine[] = [], src = new FrameSource(m, 1), k = 640 / Math.max(width, height), fw = Math.round(width * k), fh = Math.round(height * k), first = new Sheet(D, D, 4, 2, (d) => looks.push(d.slice())), near = new Sheet(fw, fh, 1, 1, (d) => fine.push({ d: d.slice(), w: fw, h: fh }));
  try { for (let i = 0; i < 8; i++) { stop(); const t = (dur * (i + 0.5)) / 8; await src.exact(t); const b = src.best(t); if (b) { first.add(b.img, rotation, t, NONE); near.add(b.img, rotation, t, NONE); } } } finally { src.close(); }
  first.read(); near.read();
  const bars = settled(surroundOf(looks), fine), inner = innerOf(bars); fine.length = 0;
  progress(0.04);

  const more = moreOf(m), text = await import('../ai/text/index.ts').then((r) => new r.TextStudy({ width, height, duration: dur, fps: m.info.fps, base, more, own: lessons.filter((l) => l.on && l.kind === 'word').map((l) => l.to) }), () => null); open.push(more); if (text) open.push(text);
  const wide = width * (inner.x1 - inner.x0), high = height * (inner.y1 - inner.y0), z = smallSize(wide / high), bh = Math.max(64, Math.round((BIG * high) / wide / 2) * 2), th = Math.max(64, Math.round((BIG * height) / width / 2) * 2);
  const f: Moment[] = [], big: Big[] = [], ds: Detail[] = [], step = 1 / 31;
  const small = new Sheet(z.w, z.h, 1, 12, (d, t) => f.push(moment(d, z, t, f[f.length - 1]))), large = new Sheet(BIG, bh, 1, 1, (d, t) => { big.push(bigOf(greys(d, BIG, bh), BIG, bh, t)); }), words = text ? null : new Sheet(D, D, 4, 2, (d, t) => ds.push({ t, g: greys(d, D, D) }));
  const page = text ? new OffscreenCanvas(BIG, th) : null, px = page?.getContext('2d', { alpha: false, willReadFrequently: true });
  // Thin lines are looked for in small pictures. The browser's own way of making them small lets such lines fall between the points, so whole blocks are averaged here.
  const pens = [320, 480].map((long) => new Strokes(width, height, long)), ink = new Ink(pens[1].w, pens[1].h), penW = pens[1].w * 2, penH = pens[1].h * 2, penPage = new OffscreenCanvas(penW, penH).getContext('2d', { alpha: false, willReadFrequently: true })!; penPage.imageSmoothingQuality = 'medium';
  let next = -1, nextBig = -1, nextWords = -1, told = 0;
  await walk(m, dur, (img, t) => {
    if (t >= next) {
      next = Math.max(t, next < 0 ? t : next) + step * 0.98 - 0.002;
      small.add(img, rotation, t, bars);
      if (t >= nextBig) { nextBig = t + 0.12; large.add(img, rotation, t, bars); }
      if (words && t >= nextWords) { nextWords = t + 0.19; words.add(img, rotation, t, NONE); }
    }
    if (text && page && text.wants(t)) { put(px!, img, rotation, 0, 0, BIG, th, NONE); text.push(page, t); }
    if (t >= pens[1].next) { put(penPage, img, rotation, 0, 0, penW, penH, NONE); const d = penPage.getImageData(0, 0, penW, penH).data; for (const pen of pens) { const e = averaged(d, penW, penH, pen.w, pen.h); pen.push(e, t); if (pen === pens[1]) ink.push(e, t); } }
    if (t - told > 0.4) { told = t; progress(0.04 + (t / dur) * (text ? 0.56 : 0.74)); }
  }, cancelled);
  small.read(); words?.read();
  if (f.length < 8) throw new Error('This video is too short to study.');
  stop();

  let bpm = 0, beats: number[] = [];
  if (m.audio && (await m.audio.canDecode().catch(() => false))) {
    const pk = new Peaks(await m.audio.getSampleRate());
    let n = 0;
    for await (const s of new AudioSampleSink(m.audio).samples(0, dur)) {
      const l = new Float32Array(s.numberOfFrames); s.copyTo(l, { planeIndex: 0, format: 'f32-planar' }); s.close(); pk.push(l, l);
      if (++n % 200 === 0) { stop(); await new Promise((r) => setTimeout(r)); }
    }
    ({ bpm, beats } = pk.beats());
  }
  const past = text ? 0.62 : 0.84; progress(past);
  await new Promise((r) => setTimeout(r)); stop();
  const o = describe({ f, big, z, width, height, duration: dur, bars });
  progress(past + 0.06);
  let texts: FoundText[] | undefined;
  if (text) texts = await text.finish((v: number) => progress(past + 0.06 + v * (0.94 - past)), cancelled).catch((e: Error) => { if (e.message === 'cancelled') throw e; return undefined; });
  stop();
  // The small copies show only what lies inside the bars; the words are placed on the whole screen.
  const inn = innerOf(bars), kx = inn.x1 - inn.x0, ky = inn.y1 - inn.y0, within = (ts: FoundText[]) => (bars.kind === 'none' ? ts : ts.map((q) => ({ ...q, x: (q.x - inn.x0) / kx, y: (q.y - inn.y0) / ky, w: q.w / kx, h: q.h / ky }))), back = (ts: FoundText[]) => (bars.kind === 'none' ? ts : ts.map((q) => ({ ...q, x: inn.x0 + q.x * kx, y: inn.y0 + q.y * ky, w: q.w * kx, h: q.h * ky })));
  if (texts?.length) onlyWords(o.shots, within(texts), f, z);
  const joins: Cut[] = []; let at = 0; for (const [i, q] of o.shots.entries()) { if (i) joins.push({ at, id: q.trans, dur: q.transDur, a: 0, b: 0 }); at += q.dur; }
  if (texts?.length) texts = back(settle(within(texts), f, z, joins.map((j) => j.at), dur));
  // Each word by itself in the sharpest pictures: its own weight, font, colour and size, and the picture at which it comes and goes.
  if (texts?.length) { const had = texts, { relook } = await import('../ai/text/relook.ts'); texts = await relook(had, { width, height, more, fps: m.info.fps, duration: dur, brief: (navigator.hardwareConcurrency || 4) <= 2, cancelled }).catch((e: Error) => { if (e.message === 'cancelled') throw e; return had; }); }
  if (texts?.length && o.runs) texts = back(steady(within(texts), o.runs, f, z));
  if (texts?.length && o.layers) o.layers = wordLayers(o.layers, texts);
  if (text && texts) { const n = cards(o.shots, f, z, texts); o.notes = [...(o.notes ?? []), ...(n ? [`${n === 1 ? 'A colored card' : `${n} colored cards`} came back in one plain color, without the texture.`] : []), ...text.notes]; }
  const came = ink.find(joins.map((j) => j.at), texts ?? [], dur); if (ink.tips.size) texts = texts?.filter((q) => !ink.tips.has(q));
  const [thick, thin] = pens.map((pen) => pen.find(joins.map((j) => j.at), texts ?? [], dur)), strokes = noLetters(bothWays(came, joinStrokes(thick, thin).filter((q) => ink.backs(q))), texts ?? [], width / height);
  const all = { ...o, ...(strokes.length ? { strokes } : {}), full: duration, bpm, beats, ...(texts ? { texts } : { words: wordsOf(ds, joins, width / height) }) };
  progress(1);
  // The person's own corrections come last. What was seen stays noted beside them.
  const known = await text?.words().catch(() => null); return applyLessons({ ...all, beatLock: beatShare(all) }, lessons, (w) => known?.has(w) ?? true);
};
export const studyVideo = async (m: Media, base: string, progress: (v: number) => void, cancelled: () => boolean, lessons: Lesson[] = []): Promise<Study> => {
  const open: { close(): void }[] = []; try { return await studied(m, base, progress, cancelled, open, lessons); } finally { for (const o of open) o.close(); }
};

export interface Scan { t: number[]; sharp: number[]; motion: number[]; luma: number[]; people: number[]; cx: number[]; cy: number[] }
/** A quick look through a clip for the automatic tools: about two moments a second, fewer in long videos. */
export const scanClip = async (m: Media, look: ((c: OffscreenCanvas) => { share: number; cx: number; cy: number }) | null, progress: (v: number) => void, cancelled: () => boolean): Promise<Scan> => {
  const o: Scan = { t: [], sharp: [], motion: [], luma: [], people: [], cx: [], cy: [] }, side = 256, cv = new OffscreenCanvas(side, side), x = cv.getContext('2d', shrinks())!, tiny = new OffscreenCanvas(S, S).getContext('2d', { alpha: false, willReadFrequently: true })!;
  x.imageSmoothingQuality = 'medium'; tiny.imageSmoothingQuality = 'medium';
  const dur = m.info.duration, gap = Math.max(0.4, dur / 240);
  let last: Feat | null = null, shot = 0;
  const see = (img: Img, t: number) => {
    put(x, img, m.image ? 0 : m.info.rotation, 0, 0, side, side, NONE);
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
