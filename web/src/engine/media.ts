// Reading media files: picture decoding for playback, scrubbing and reverse, and audio samples.
// Files are read from disk in pieces through a Blob; nothing is ever loaded whole or sent anywhere.
import { ALL_FORMATS, AdtsOutputFormat, AudioSampleSink, BlobSource, BufferTarget, EncodedAudioPacketSource, EncodedPacketSink, Input, Mp3OutputFormat, Mp4OutputFormat, Output, type AudioCodec, type EncodedPacket, type InputAudioTrack, type InputVideoTrack } from 'mediabunny';
import { type Asset, uid } from '../core/model.ts';
import { LIMITS, type Limits } from './device.ts';
import { hdrKind, marked, plain } from './hdr.ts';
import { stereo } from './sound.ts';
import { type Moving, loadMoving } from './moving.ts';
import { drifts, still } from './still.ts';

/** Shared settings, changed by the worker once it knows the device. */
export const tune: { limits: Limits; quick?: boolean } = { limits: LIMITS.mid }; // quick: it plays, so a picture that is a moment late does less harm than a wait
const META = { metadataOnly: true } as const;
const MB = 2 ** 20;

/** Decodes a short piece of compressed sound on the page, for browsers whose workers have no AudioDecoder. */
export type PageDecoder = (file: ArrayBuffer, rate: number) => Promise<{ l: Float32Array; r: Float32Array; rate: number }>;
let pageDecode: PageDecoder | null = null;
/** Sets that up for a worker. `ask` sends a piece to the page; hand what comes back to the function returned. */
export const askPage = (ask: (id: number, file: ArrayBuffer, rate: number) => void) => {
  const open = new Map<number, (v: { l: Float32Array | null; r: Float32Array | null; rate: number }) => void>();
  let n = 0;
  pageDecode = (file, rate) => new Promise((ok, no) => { const id = ++n; open.set(id, (v) => { if (v.l && v.r) ok({ l: v.l, r: v.r, rate: v.rate }); else no(new Error('The sound could not be decoded.')); }); ask(id, file, rate); });
  return (m: { id: number; l: Float32Array | null; r: Float32Array | null; rate: number }) => { const f = open.get(m.id); open.delete(m.id); f?.(m); };
};

/** Small copy of a picture. Through a canvas, because createImageBitmap with a size is several times slower for video
 *  frames in Chrome, holds on to more memory, and is missing for them in some Safari versions. */
let pad: OffscreenCanvas | null = null, pen: OffscreenCanvasRenderingContext2D | null = null;
export const shrink = (src: VideoFrame | ImageBitmap, max: number): ImageBitmap => {
  const w0 = src instanceof ImageBitmap ? src.width : src.displayWidth, h0 = src instanceof ImageBitmap ? src.height : src.displayHeight, s = Math.min(1, max / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * s)), h = Math.max(1, Math.round(h0 * s));
  if (!pad || !pen) { pad = new OffscreenCanvas(w, h); pen = pad.getContext('2d', { alpha: false })!; }
  if (pad.width !== w || pad.height !== h) { pad.width = w; pad.height = h; }
  pen.drawImage(src instanceof ImageBitmap ? src : plain(src, Math.min(w0, w * 2), Math.min(h0, h * 2)), 0, 0, w, h);
  return pad.transferToImageBitmap();
};

/** Where a file's clip time begins, and when its first picture comes, both in file time. */
const clockOf = async (video: InputVideoTrack | null, audio: InputAudioTrack | null): Promise<[number, number]> => {
  const v0 = video ? await video.getFirstTimestamp() : Infinity, a0 = audio ? await audio.getFirstTimestamp().catch(() => 0) : Infinity, start = Math.min(v0, a0);
  return [Number.isFinite(start) && start > 0.25 ? start : 0, v0];
};
const readerOf = async (t: InputAudioTrack, base: number) => {
  const rate = await t.getSampleRate(), codec = await t.getCodec();
  if (await t.canDecode().catch(() => false)) return new AudioReader(new TrackPcm(t, base), rate);
  return pageDecode && typeof AudioDecoder === 'undefined' && codec ? new AudioReader(new PagePcm(t, codec, base, rate), rate) : null;
};
export interface OpenSound { reader: AudioReader; close(): void }
/** Opens only the sound of a file, on the same clock as `Media.open`. */
export const openSound = async (blob: Blob): Promise<OpenSound | null> => {
  const input = new Input({ source: new BlobSource(blob, { maxCacheSize: Math.min(4, tune.limits.file / 2) * MB }), formats: ALL_FORMATS });
  const audio = await input.getPrimaryAudioTrack(), reader = audio && (await readerOf(audio, (await clockOf(await input.getPrimaryVideoTrack(), audio))[0]));
  if (!reader) { input.dispose(); return null; }
  return { reader, close: () => { reader.close(); input.dispose(); } };
};

export class Media {
  input: Input | null = null;
  video: InputVideoTrack | null = null;
  audio: InputAudioTrack | null = null;
  packets: EncodedPacketSink | null = null;
  config: VideoDecoderConfig | null = null;
  /** Photos stay decoded only while there is room; `picture()` brings one back. */
  image: ImageBitmap | null = null;
  /** The pictures of a moving GIF or WebP. */
  moving: Moving | null = null;
  /** First moment with a picture, in clip time. */
  first = 0;
  /** File time of clip time zero: some recorders start their clocks far from zero. */
  base = 0;
  audioReader: AudioReader | null = null;
  info!: Asset;
  /** Typical seconds between keyframes. 0 until looked up. */
  gop = 0;
  /** Pictures decoded per second when running flat out. 0 until seen. */
  speed = 0;
  /** Pictures the decoder swallows before the first one comes out, learned while decoding. */
  lag = 4;
  strip = new Strip();
  /** Everything reading this file's pictures. A file that goes away closes them, so no decoder waits for an answer that never comes. */
  readers = new Set<FrameSource>();
  /** Small copy where every picture is a keyframe. Preview only. */
  proxy: Media | null = null;
  used = 0;
  private blob!: Blob;
  private loading: Promise<void> | null = null;
  closed = false;

  static async open(blob: Blob, name: string, id = uid('a'), known?: Asset): Promise<Media> {
    const m = new Media();
    m.blob = blob;
    const isImage = blob.type.startsWith('image/') || known?.kind === 'image' || /\.(jpe?g|png|webp|gif|avif|heic|heif|bmp|svg)$/i.test(name);
    if (isImage && known) { m.info = known; return m; } // decoded when first needed, so a project full of photos opens in little memory
    if (isImage) {
      const [w, h] = await m.loadImage().catch(() => { throw new Error(`This browser cannot open the picture "${name}". Save it as JPG or PNG and add it again.`); });
      m.info = known ?? { id, kind: 'image', name, size: blob.size, duration: 0, width: w, height: h, rotation: 0, fps: 0, hasAudio: false, codec: blob.type };
      return m;
    }
    const input = new Input({ source: new BlobSource(blob, { maxCacheSize: tune.limits.file * MB }), formats: ALL_FORMATS });
    m.input = input;
    try { m.video = await input.getPrimaryVideoTrack(); m.audio = await input.getPrimaryAudioTrack(); } catch { throw new Error(`Epic Cut could not read "${name}". Try an MP4, MOV or WebM file.`); }
    if (m.video) {
      m.config = await m.video.getDecoderConfig();
      if (!m.config || !(await m.video.canDecode())) {
        const c = ((await m.video.getCodec()) ?? 'unknown').toUpperCase(), nice = { AVC: 'H.264', HEVC: 'HEVC (H.265)', UNKNOWN: 'format of the' }[c] ?? c;
        throw new Error(`This browser cannot play the ${nice} video in "${name}". Save it as H.264 MP4 and add it again.`);
      }
      // The compositor turns the picture itself, so the decoder must not.
      const plain = { ...m.config } as VideoDecoderConfig & { rotation?: number; flip?: boolean }; delete plain.rotation; delete plain.flip; m.config = plain;
      m.packets = new EncodedPacketSink(m.video);
    }
    const [base, v0] = await clockOf(m.video, m.audio);
    m.base = base;
    m.first = m.video ? Math.max(0, v0 - base) : 0;
    if (m.audio) m.audioReader = await readerOf(m.audio, base);
    if (known) { m.info = known; return m; }
    if (!m.video && !m.audio) throw new Error(`"${name}" has no video or sound in it.`);
    let duration = await input.computeDuration();
    if (m.video) duration = Math.min(duration, await m.video.computeDuration());
    const stats = m.video ? await m.video.computePacketStats(60) : null;
    m.info = {
      id, kind: m.video ? 'video' : 'audio', name, size: blob.size, duration: Math.max(0.03, duration - m.base),
      width: m.video ? await m.video.getDisplayWidth() : 0, height: m.video ? await m.video.getDisplayHeight() : 0,
      rotation: m.video ? await m.video.getRotation() : 0, fps: stats ? Math.round(stats.averagePacketRate * 100) / 100 : 0,
      hasAudio: !!m.audio, codec: (await (m.video ?? m.audio)!.getCodec()) ?? '',
    };
    return m;
  }

  private async loadImage(): Promise<[number, number]> {
    let bmp = await createImageBitmap(this.blob, { premultiplyAlpha: 'premultiply' });
    const w = bmp.width, h = bmp.height, s = Math.min(1, tune.limits.still / Math.max(w, h));
    if (s < 1) { const b = await createImageBitmap(bmp, { resizeWidth: Math.round(w * s), resizeHeight: Math.round(h * s), resizeQuality: 'high' }); bmp.close(); bmp = b; }
    const mv = await loadMoving(this.blob, Math.min(64, tune.limits.images / 3) * 2 ** 20);
    if (this.closed) { bmp.close(); for (const f of mv?.frames ?? []) f.close(); return [w, h]; }
    this.dropImage(); this.image = bmp; this.moving = mv; this.used = performance.now();
    const k = Math.min(1, 4096 / Math.max(w, h));
    return [Math.round(w * k), Math.round(h * k)];
  }
  /** Makes sure a photo is decoded. */
  picture() { this.used = performance.now(); return this.image ? null : (this.loading ??= this.loadImage().then(() => {}, () => {}).finally(() => { this.loading = null; })); }
  dropImage() { this.image?.close(); this.image = null; for (const f of this.moving?.frames ?? []) f.close(); this.moving = null; }
  /** Bytes its decoded pictures take. */
  get held() { return (this.image ? this.image.width * this.image.height * 4 : 0) + (this.moving?.bytes ?? 0); }

  /** Looks at the first keyframes to learn how far apart they are. Reads only the file's index. */
  async measure() {
    if (this.gop || !this.packets) return this.gop;
    let k = await this.packets.getFirstKeyPacket(META), n = 0;
    const t0 = k?.timestamp ?? 0; let t = t0;
    const by = performance.now() + 400;
    while (k && n < 5 && performance.now() < by) { k = await this.packets.getNextKeyPacket(k, META); if (k) { t = k.timestamp; n++; } }
    return (this.gop = n ? (t - t0) / n : Math.max(0.1, this.info.duration));
  }

  /** Gives back all that can be read from the file again. */
  rest() { this.dropImage(); this.strip.clear(); }
  close() { this.closed = true; for (const r of [...this.readers]) r.close(); this.rest(); this.proxy?.close(); this.proxy = null; this.input?.dispose(); }
}

/** Small pictures from passes the decoder already made, so scrubbing back over them shows something at once. */
class Strip {
  private pics: { ts: number; img: ImageBitmap }[] = []; // in time order
  private bytes = 0;
  static all = new Set<Strip>();
  static size = 0;
  static cost = 0; // milliseconds one small copy takes, on average
  private at(ts: number) { let lo = 0, hi = this.pics.length; while (lo < hi) { const m = (lo + hi) >> 1; if (this.pics[m].ts < ts) lo = m + 1; else hi = m; } return lo; }
  near(ts: number): { ts: number; img: ImageBitmap } | null { const i = this.at(ts), a = this.pics[i - 1], b = this.pics[i]; return !a ? b ?? null : !b ? a : ts - a.ts <= b.ts - ts ? a : b; }
  add(ts: number, img: ImageBitmap) {
    const i = this.at(ts);
    if (Math.abs((this.pics[i]?.ts ?? Infinity) - ts) < 0.002) { img.close(); return; }
    this.pics.splice(i, 0, { ts, img }); Strip.all.add(this);
    const b = img.width * img.height * 4; this.bytes += b; Strip.size += b;
    // Over budget: thin out the longest strip, one picture in two, so coverage stays even.
    while (Strip.size > tune.limits.strip * MB) { let big: Strip = this; for (const s of Strip.all) if (s.bytes > big.bytes) big = s; if (big.pics.length < 4) { big.clear(); continue; } const keep: typeof this.pics = []; big.pics.forEach((p, k) => { if (k % 2) big.drop(p); else keep.push(p); }); big.pics = keep; }
  }
  private drop(p: { img: ImageBitmap }) { const b = p.img.width * p.img.height * 4; this.bytes -= b; Strip.size -= b; p.img.close(); }
  clear() { for (const p of this.pics) this.drop(p); this.pics = []; Strip.all.delete(this); }
}

const EPS = 0.0008;
const decoderConfig = (m: Media, soft: boolean): VideoDecoderConfig => ({ ...m.config!, hardwareAcceleration: soft ? 'prefer-software' : 'no-preference' });

const spread = <T>(l: T[], n: number): T[] => (l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.round(((i + 1) * l.length) / n) - 1]));
export interface Shot { img: VideoFrame | ImageBitmap; key: string; ts: number }
export interface Source {
  /** Says which moment is needed next, so decoding can run ahead. */
  want(t: number): void;
  /** Closest picture available right now. */
  best(t: number): Shot | null;
  /** Pictures between two moments that are ready, without the one shown at the first of them: at most `n`, spread evenly. */
  between(from: number, to: number, n: number): Shot[];
  /** The picture that comes after best(t) in the file, if it is ready. */
  after(t: number): Shot | null;
  /** Waits, after exact(), until the pictures up to `to` are there, or as many of them as are ever kept. */
  ahead(to: number, stop?: () => boolean): Promise<void>;
  /** Waits for the exact picture. */
  exact(t: number, stop?: () => boolean): Promise<void>;
  /** True when a newer picture than best() should already be on screen. */
  late(t: number): boolean;
  close(): void;
  /** Wakes anyone waiting in exact(), so it can notice that it should stop. */
  poke(): void;
}

/**
 * Decodes forward from a moving target, keeping only a few pictures. Seeks by keyframe.
 *
 * Rules that keep it right whatever the timing:
 *  - `gen` changes on every restart; anything that comes back from an older one is thrown away.
 *  - Pictures are kept sorted by time, because Safari before 26.4 can hand out H.264 pictures in decode order.
 *  - exact() asks the file's index which picture belongs at that time and waits for that very one.
 *  - A decoder is never fed without a limit, because its own queue length reads 0 in some browsers.
 */
export class FrameSource implements Source {
  private dec: VideoDecoder | null = null;
  private frames: VideoFrame[] = []; // by time
  private due: { us: number; n: number }[] = []; // given to the decoder, not back yet
  private next: EncodedPacket | null = null;
  private target = 0; // all times in here are file times
  private low = Infinity; // earliest picture still reachable without going back to a keyframe
  private seek: number | null = 0;
  private started = false;
  private fed = -Infinity; // latest picture time given to the decoder
  private fedNo = -1; // decode-order number of the last packet given
  private n = 0;
  private gen = 0;
  private eof = false;
  private flushed = false;
  private done = false; // every picture up to the end has come out
  private busy = false; // reading the next packet
  private turning = false; // a restart is under way: the pictures still held belong to the old place
  private closed = false;
  private wake: (() => void)[] = [];
  private errors = 0;
  private good = 0; // pictures since the last error
  private failedAt = 0;
  private broke = -Infinity; // how far into the file the decoder was when it gave up
  private back = 0; // seconds to start earlier after a keyframe that turned out not to be one
  private soft = false;
  private jump = -Infinity; // target for which a later keyframe was last looked up
  private stall: ReturnType<typeof setTimeout> | 0 = 0;
  private runAt = 0; private runN = 0; // speed measurement
  private owes = false; // given something since it was set up, and nothing has come out yet
  private lastStrip = -Infinity;
  /** Keep small copies of pictures passed on the way to the target. Set while scrubbing. */
  trail = false;
  private ended: Promise<null>; private end!: () => void;
  constructor(readonly m: Media, public depth = 3) { this.ended = new Promise((r) => { this.end = () => r(null); }); if (m.closed) this.close(); else m.readers.add(this); }

  private notify() { if (!this.wake.length) return; const w = this.wake; this.wake = []; for (const f of w) f(); }
  poke() { this.notify(); }
  private wait(ms = 500) { return new Promise<void>((r) => { const k = setTimeout(r, ms); this.wake.push(() => { clearTimeout(k); r(); }); }); }
  private at(t: number) { return Math.max(this.m.first, t) + this.m.base; }

  want(t: number) { this.aim(this.at(t)); }
  private aim(t: number) {
    if (this.closed) return;
    const back = t < this.low - EPS;
    this.target = t;
    if (!this.started) { this.started = true; this.seek = t; } else if (this.seek !== null) this.seek = t;
    else if (back && this.low !== Infinity) this.seek = t;
    if (this.errors > 3 && Math.abs(t - this.failedAt) > 0.5) { this.errors = 0; this.back = 0; this.seek = t; } // a new place in the file gets a new chance
    this.trim();
    this.pump();
  }

  private trim() {
    const f = this.frames;
    let k = 0;
    while (k + 1 < f.length && f[k + 1].timestamp / 1e6 <= this.target + EPS) k++;
    if (!k) return;
    for (let i = 0; i < k; i++) this.drop(f[i]);
    f.splice(0, k);
    this.low = Math.max(this.low, f[0].timestamp / 1e6);
  }
  private drop(f: VideoFrame) {
    // Dense just before the target, where the finger is likely to go next, sparse elsewhere, sparser when copies are slow.
    const ts = f.timestamp / 1e6, gap = (this.target - ts < 0.5 ? 0.03 : 0.25) * Math.max(1, Strip.cost / 8);
    if (this.trail && Math.abs(ts - this.lastStrip) >= gap - EPS) {
      this.lastStrip = ts;
      const t0 = performance.now();
      try { this.m.strip.add(ts - this.m.base, shrink(f, 360)); } catch { this.trail = false; }
      Strip.cost = Strip.cost * 0.8 + (performance.now() - t0) * 0.2;
    }
    f.close();
  }

  private pick(t: number) { let hit: VideoFrame | null = null; for (const f of this.frames) if (!hit || f.timestamp / 1e6 <= t + EPS) hit = f; else break; return hit; }
  private shot: Shot = { img: null as never, key: '', ts: 0 };
  best(t: number) {
    const f = this.pick(this.at(t));
    if (!f) return null;
    const ts = f.timestamp / 1e6 - this.m.base, s = this.shot;
    if (s.img !== f) { s.img = f; s.ts = ts; s.key = `${this.m.info.id}${this.m.base}:${f.timestamp}`; }
    return s;
  }
  between(from: number, to: number, n: number): Shot[] {
    const a = this.at(from), b = this.at(to), base = this.pick(a);
    return spread(this.frames.filter((f) => f !== base && f.timestamp / 1e6 > a + EPS && f.timestamp / 1e6 <= b + EPS), n).map((f) => ({ img: f, ts: f.timestamp / 1e6 - this.m.base, key: `${this.m.info.id}${this.m.base}:${f.timestamp}` }));
  }
  after(t: number): Shot | null {
    const f = this.frames[this.frames.indexOf(this.pick(this.at(t))!) + 1]; return f && this.pick(this.at(t)) ? { img: f, ts: f.timestamp / 1e6 - this.m.base, key: `${this.m.info.id}${this.m.base}:${f.timestamp}` } : null;
  }
  async ahead(to: number, stop?: () => boolean) {
    const x = this.target, end = this.at(to), t0 = performance.now();
    while (!this.closed && !stop?.() && this.target === x && !this.done && this.errors <= 3 && this.frames.length <= this.depth && performance.now() - t0 < 1500) {
      const f = this.frames[this.frames.length - 1]; if (f && f.timestamp / 1e6 >= end - EPS) return;
      this.pump(); await this.wait();
    }
  }
  late(t: number) {
    const x = this.at(t), f = this.pick(x);
    if (!f) return !this.done;
    if (this.done || f !== this.frames[this.frames.length - 1]) return f.timestamp / 1e6 > x + EPS;
    return f.timestamp / 1e6 + (f.duration ? f.duration / 1e6 : 1 / (this.m.info.fps || 30)) * 1.05 < x;
  }

  async exact(t: number, stop?: () => boolean) {
    const x = this.at(t);
    this.aim(x);
    const p = this.m.packets!, look = async () => (await p.getPacket(x + EPS / 2, META)) ?? (await p.getKeyPacket(x, META)) ?? (await p.getFirstPacket(META));
    const want = await Promise.race([look().catch((e) => { if (this.closed) return null; throw e; }), this.ended]);
    const us = want ? want.microsecondTimestamp : 0;
    this.heard = performance.now();
    while (!this.closed && !stop?.() && this.target === x) {
      if (this.errors > 3) return;
      if (performance.now() - this.heard > 6000) return; // nothing came back for six seconds: the nearest picture stands in
      if (this.seek === null && !this.turning && this.settled(x, us, want?.sequenceNumber ?? 0)) return;
      await this.wait(this.passed(us) ? 40 : 500);
      this.pump();
    }
  }
  /** Later pictures are out, this one is not. Some files hold pictures that a decoder swallows. */
  private passed(us: number) { const f = this.frames; return f.length > 1 && f[f.length - 1].timestamp > us + 400; }
  private outOfOrder = false; private lastOut = -Infinity; private copied = 0; // when a picture was last copied
  private heard = 0; // when the decoder last gave a picture
  private settled(x: number, us: number, no: number) {
    const f = this.pick(x);
    if (f && Math.abs(f.timestamp - us) <= 400) return true;
    if (this.done) return true;
    // Given to the decoder, never came back, and later ones did: the picture is broken, so the nearest one stands in.
    if (!f || this.fedNo < no || !this.passed(us)) return false;
    // Or it is still listed as on its way, but the decoder, which gives pictures in their order, has rested since a later one. Where it gives them
    // in the order of the file, a longer rest is needed to be sure. (Without this, such a picture held everything up for six seconds.)
    return !this.due.some((d) => Math.abs(d.us - us) <= 400) || performance.now() - this.heard > (this.outOfOrder ? 400 : 70);
  }

  /** Cost of going to t from here, in seconds of decoding. */
  async cost(t: number) {
    const x = this.at(t), key = await this.m.packets!.getKeyPacket(x, META);
    if (!key) return 0;
    const from = this.low <= x + EPS && this.fed >= key.timestamp ? Math.min(this.fed, x) : key.timestamp;
    return ((x - from) * (this.m.info.fps || 30)) / (this.m.speed || 90);
  }

  /** Lets the decoder go. A phone has only a few, so none may be left open. */
  private letGo() { const d = this.dec; this.dec = null; if (d && d.state !== 'closed') d.close(); }
  private open() {
    const dec: VideoDecoder = new VideoDecoder({
      output: (f) => { if (dec !== this.dec || this.closed) f.close(); else this.out(marked(f, hdrKind(this.m.config?.colorSpace))); },
      error: (e) => { if (dec === this.dec) this.fail(e); },
    });
    dec.ondequeue = () => this.pump();
    this.dec = dec;
  }

  private out(f: VideoFrame) {
    this.heard = performance.now(); this.owes = false;
    const us = f.timestamp, i = this.due.findIndex((d) => Math.abs(d.us - us) <= 1);
    if (i < 0) { f.close(); return; } // left over from before a reset
    if (us < this.lastOut) this.outOfOrder = true; this.lastOut = us;
    const n = this.due[i].n;
    this.due.splice(i, 1);
    // Some packets never give a picture. Forget them once enough later ones have.
    for (let k = this.due.length - 1; k >= 0; k--) if (this.due[k].n < n - 20) this.due.splice(k, 1);
    if (this.stall) { clearTimeout(this.stall); this.stall = 0; }
    if (++this.good >= 12 && this.errors && us / 1e6 > this.broke) { this.errors = 0; this.back = 0; } // got past the bad spot
    this.runN++;
    const ts = us / 1e6;
    if (ts < this.low - EPS) f.close();
    // Every kept picture is copied on Android. On the way to a far one a glance now and then is enough.
    else if (drifts() && ts < this.target - 0.1 && this.frames.length && performance.now() - this.copied < 70) f.close();
    else { this.copied = performance.now();
      let k = this.frames.length;
      while (k && this.frames[k - 1].timestamp > us) k--;
      this.frames.splice(k, 0, still(f, !tune.quick && ts >= this.target - 0.05));
      if (ts <= this.target + EPS) this.trim();
      else if (this.runN > 10 && this.runAt) { const s = (this.runN * 1000) / Math.max(1, performance.now() - this.runAt); this.m.speed = this.m.speed ? this.m.speed * 0.6 + s * 0.4 : s; this.runAt = 0; }
      else this.runAt = 0;
    }
    this.notify();
    this.pump();
  }

  private fail(e: unknown) {
    if (this.closed) return;
    this.gen++;
    this.good = 0; this.broke = Math.max(this.fed, this.frames.length ? this.frames[this.frames.length - 1].timestamp / 1e6 : 0);
    // A phone may take the decoder back when the page was hidden. That is not the file's fault.
    if ((e as DOMException)?.name !== 'QuotaExceededError') { this.errors++; if (this.errors === 2) this.soft = true; this.back += this.errors > 1 ? 1 : 0; }
    this.letGo(); this.busy = this.turning = false;
    this.seek = this.failedAt = this.target;
    this.notify();
    if (this.errors <= 3) setTimeout(() => this.pump(), 0);
  }

  private clear() { for (const f of this.frames) f.close(); this.frames.length = 0; this.due.length = 0; if (this.stall) { clearTimeout(this.stall); this.stall = 0; } }

  private async restart() {
    this.busy = this.turning = true;
    const at = this.seek!, g = ++this.gen, p = this.m.packets!;
    this.seek = null; this.low = -Infinity;
    try {
      const key = (await p.getKeyPacket(Math.max(0, at - this.back))) ?? (await p.getFirstKeyPacket());
      if (g !== this.gen || this.closed) return;
      this.clear(); this.turning = false; this.lastOut = -Infinity;
      this.eof = this.flushed = this.done = false; this.fed = -Infinity; this.fedNo = -1; this.lastStrip = -Infinity;
      this.jump = this.back ? at : -Infinity; // starting early on purpose: do not hop back to the bad keyframe
      // Chrome on Android: a decoder that is reset before its first picture has come out never gives one again, and one that is reset while it
      // still works now and then takes the whole page down with it (tests 97-decoder/reset against renewed). Another takes its place.
      if (this.owes || (drifts() && this.dec && (this.due.length || this.dec.decodeQueueSize))) this.letGo();
      if (this.dec && this.dec.state !== 'closed') this.dec.reset(); else this.open();
      this.owes = false;
      this.dec!.configure(decoderConfig(this.m, this.soft));
      this.next = key;
      this.low = key ? key.timestamp : -Infinity;
      if (key && this.target < key.timestamp - EPS && this.target > this.m.first + this.m.base + EPS && this.target < at) this.seek = this.target; // moved back meanwhile
      if (!key) { this.eof = this.done = true; this.notify(); }
      this.runAt = performance.now(); this.runN = 0;
    } catch (e) { if (g === this.gen) { this.busy = false; this.fail(e); } return; } finally { if (g === this.gen) this.busy = false; }
    this.pump();
  }

  private room() {
    const have = this.frames.length, rush = this.m.info.width * this.m.info.height > 2.3e6 ? 3 : tune.limits.rush; // big pictures fill memory fast
    if (this.dec!.decodeQueueSize > (this.fed <= this.target ? rush : 3)) return false;
    // On the way to the target nothing is kept, so only the queue limits how much goes in.
    if (!have || this.fed <= this.target) return this.due.length < this.m.lag + 3 + rush || this.starve();
    return have + this.due.length <= this.depth + this.m.lag || (have <= this.depth && this.starve());
  }
  /** Nothing comes out although the decoder has all it may have: it wants more before giving the first picture. */
  private starve() {
    if (this.m.lag >= 24) {
      // As much as any decoder needs has gone in and nothing came out: this stretch is damaged. Go on at the next keyframe.
      this.stall ||= setTimeout(() => {
        this.stall = 0;
        if (this.closed || !this.due.length || this.busy || !this.dec) return;
        const g = this.gen, from = this.next;
        this.m.lag = 4; this.due.length = 0;
        if (!from) return;
        this.busy = true;
        this.m.packets!.getNextKeyPacket(from).then((k) => { if (g !== this.gen) return; this.busy = false; this.next = k; if (!k) this.eof = true; this.notify(); this.pump(); }, () => { if (g === this.gen) { this.busy = false; this.eof = true; this.next = null; this.pump(); } });
      }, 400);
    } else this.stall ||= setTimeout(() => { this.stall = 0; if (this.closed || !this.due.length) return; this.m.lag = Math.min(24, this.m.lag + 3); this.pump(); }, 60);
    return false;
  }

  private pump() {
    if (this.busy || this.closed || !this.started || this.errors > 3) return;
    if (this.seek !== null) { void this.restart(); return; }
    const dec = this.dec, pk = this.next;
    if (!dec) return;
    if (dec.state === 'closed') { this.seek = this.target; void this.restart(); return; }
    if (this.done) return;
    if (!pk) {
      if (this.eof && !this.flushed) {
        this.flushed = true;
        const g = this.gen;
        dec.flush().then(() => { if (g === this.gen) { this.done = true; this.due.length = 0; this.notify(); } }, () => {});
      }
      return;
    }
    // A jump past a later keyframe starts there instead of decoding everything between.
    if (this.target > this.fed + 0.4 && this.target > this.jump + 0.2 && this.fed > -Infinity) {
      this.jump = this.target; this.busy = true;
      const g = this.gen;
      this.m.packets!.getKeyPacket(this.target, META).then((k) => { if (g !== this.gen) return; this.busy = false; if (this.seek === null && k && k.sequenceNumber > pk.sequenceNumber && k.timestamp > this.fed) this.seek = this.target; this.pump(); }, () => { if (g === this.gen) { this.busy = false; this.pump(); } });
      return;
    }
    if (!this.room()) return;
    const g = this.gen;
    this.busy = true;
    try {
      this.due.push({ us: pk.microsecondTimestamp, n: this.n++ }); this.owes = true;
      dec.decode(pk.toEncodedVideoChunk());
    } catch (e) { this.busy = false; this.fail(e); return; }
    this.fed = Math.max(this.fed, pk.timestamp); this.fedNo = pk.sequenceNumber;
    this.m.packets!.getNextPacket(pk).then((nx) => {
      if (g !== this.gen) return;
      this.busy = false; this.next = nx; if (!nx) this.eof = true;
      this.pump();
    }, (e) => { if (g === this.gen) { this.busy = false; this.fail(e); } });
  }

  /** Every picture in order, for making a light copy. */
  async *all(from = 0): AsyncGenerator<{ f: VideoFrame; ts: number }> {
    let t = from;
    for (;;) {
      await this.exact(t);
      const f = this.pick(this.at(t));
      if (!f || this.closed || this.errors > 3) return;
      yield { f, ts: f.timestamp / 1e6 - this.m.base };
      if (this.closed) return;
      while (this.frames[this.frames.length - 1] === f && !this.done && !this.closed && this.errors <= 3) { await this.wait(); this.pump(); }
      const nx = this.frames[this.frames.indexOf(f) + 1];
      if (!nx) return;
      t = nx.timestamp / 1e6 - this.m.base;
    }
  }

  close() { if (this.closed) return; this.closed = true; this.m.readers.delete(this); this.end(); this.gen++; this.clear(); this.letGo(); this.notify(); }
}

/** For reversed clips: decodes short windows and keeps their pictures as bitmaps. */
export class ReverseSource implements Source {
  private wins = new Map<number, Shot[] | Promise<void>>();
  private closed = false;
  private chain: Promise<void> = Promise.resolve();
  private src: FrameSource;
  static LEN = 0.4;
  constructor(readonly m: Media, private maxSide = 1280, private keep = 3) { this.src = new FrameSource(m, 2); }
  private idx(t: number) { return Math.floor(Math.max(this.m.first, t) / ReverseSource.LEN); }

  private load(i: number): Promise<void> {
    const w = this.wins.get(i);
    if (Array.isArray(w)) return Promise.resolve();
    if (w) return w;
    // The promise doubles as a ticket: once the window is dropped or asked for anew, the old job does nothing.
    const p: Promise<void> = this.chain.then(() => (this.closed || this.wins.get(i) !== p ? undefined : this.decode(i, () => this.closed || this.wins.get(i) !== p))).catch(() => { if (this.wins.get(i) === p) this.wins.delete(i); });
    this.chain = p;
    this.wins.set(i, p);
    return p;
  }

  private async decode(i: number, stop: () => boolean) {
    const from = Math.max(this.m.first, i * ReverseSource.LEN), to = (i + 1) * ReverseSource.LEN, out: Shot[] = [];
    for await (const { f, ts } of this.src.all(from)) {
      if (ts >= to - EPS || stop()) break;
      const img = shrink(f, this.maxSide);
      out.push({ ts, img, key: `r${this.m.info.id}:${Math.round(ts * 1e6)}` });
    }
    if (stop()) { for (const o of out) (o.img as ImageBitmap).close(); return; }
    this.wins.set(i, out);
  }

  want(t: number) {
    const i = this.idx(t);
    // Forget what fell out of reach first, waiting windows included, so a jump does not wait for old work.
    for (const [k, w] of this.wins) if (k > i + 1 || k <= i - this.keep) { if (Array.isArray(w)) for (const o of w) o.img.close(); this.wins.delete(k); }
    for (let k = i; k > i - this.keep && k >= 0; k--) void this.load(k);
  }
  best(t: number) {
    for (const i of [this.idx(t), this.idx(t) + 1, this.idx(t) - 1]) {
      const w = this.wins.get(i);
      if (Array.isArray(w) && w.length) { let hit = w[0]; for (const o of w) if (o.ts <= t + EPS) hit = o; return hit; }
    }
    return null;
  }
  between(from: number, to: number, n: number): Shot[] {
    const base = this.best(from), out: Shot[] = [];
    for (let i = this.idx(to); i <= this.idx(from); i++) { const w = this.wins.get(i); if (Array.isArray(w)) for (const o of w) if (o !== base && o.ts >= to - EPS && o.ts < from + EPS) out.push(o); }
    return spread(out.reverse(), n);
  }
  after(t: number): Shot | null {
    const base = this.best(t); if (!base) return null; let hit: Shot | null = null;
    for (let i = this.idx(base.ts); i <= this.idx(base.ts) + 1; i++) { const w = this.wins.get(i); if (Array.isArray(w)) for (const o of w) if (o.ts > base.ts + EPS && (!hit || o.ts < hit.ts)) hit = o; }
    return hit;
  }
  async ahead(to: number, stop?: () => boolean) { if (this.idx(to) >= 0 && !stop?.()) await this.load(this.idx(to)); }
  late(t: number) { return !Array.isArray(this.wins.get(this.idx(t))); }
  async exact(t: number, stop?: () => boolean) { this.want(t); const i = this.idx(t); await Promise.race([this.load(i), new Promise<void>((r) => { const k = setInterval(() => { if (this.closed || stop?.() || Array.isArray(this.wins.get(i))) { clearInterval(k); r(); } }, 40); })]); }
  poke() { this.src.poke(); }
  close() { this.closed = true; this.src.close(); for (const w of this.wins.values()) if (Array.isArray(w)) for (const o of w) o.img.close(); this.wins.clear(); }
}

// ---------- audio ----------

type Piece = { at: number; l: Float32Array; r: Float32Array };
interface Pcm { read(from: number, to: number): Promise<Piece[]> }

class TrackPcm implements Pcm {
  private sink: AudioSampleSink;
  constructor(t: InputAudioTrack, private base: number) { this.sink = new AudioSampleSink(t); }
  async read(from: number, to: number) {
    const out: Piece[] = [];
    for await (const s of this.sink.samples(from + this.base, to + this.base)) {
      const [l, r] = stereo(s.numberOfChannels, s.numberOfFrames, (planeIndex, into) => s.copyTo(into, { planeIndex, format: 'f32-planar' }));
      out.push({ at: s.timestamp - this.base, l, r });
      s.close();
    }
    return out;
  }
}

/** Cuts the wanted seconds of compressed sound into a tiny file of its own and lets the page decode that. */
class PagePcm implements Pcm {
  private sink: EncodedPacketSink;
  private mp4 = false;
  constructor(private t: InputAudioTrack, private codec: AudioCodec, private base: number, private rate: number) { this.sink = new EncodedPacketSink(t); }

  async read(from: number, to: number): Promise<Piece[]> {
    const list: EncodedPacket[] = [];
    let pk = (await this.sink.getPacket(Math.max(0, from + this.base - 0.06))) ?? (await this.sink.getFirstPacket());
    while (pk && pk.timestamp < to + this.base) { list.push(pk); pk = await this.sink.getNextPacket(pk); }
    if (!list.length) return [];
    const last = list[list.length - 1], secs = last.timestamp + last.duration - list[0].timestamp;
    for (const mp4 of this.mp4 ? [true] : [false, true]) try {
      const { l, r, rate } = await pageDecode!(await this.wrap(list, mp4), this.rate);
      this.mp4 = mp4;
      // Decoders may swallow the start of a stream. What is missing went missing at the front.
      const lost = Math.max(0, secs - l.length / rate);
      return [{ at: list[0].timestamp - this.base + (lost > 0.002 ? lost : 0), l: rate === this.rate ? l : resample(l, rate, this.rate), r: rate === this.rate ? r : resample(r, rate, this.rate) }];
    } catch (e) { if (mp4) { console.warn('sound', e); return []; } }
    return [];
  }

  private async wrap(list: EncodedPacket[], mp4: boolean) {
    const target = new BufferTarget(), format = !mp4 && this.codec === 'aac' ? new AdtsOutputFormat() : !mp4 && this.codec === 'mp3' ? new Mp3OutputFormat({ xingHeader: false }) : new Mp4OutputFormat({ fastStart: 'in-memory' });
    const out = new Output({ format, target }), src = new EncodedAudioPacketSource(this.codec), t0 = list[0].timestamp;
    let decoderConfig = (await this.t.getDecoderConfig())!;
    if (this.codec === 'opus' && decoderConfig.description) {
      // The header says how much to skip at the start of the recording. This piece starts elsewhere, so skip nothing.
      const d = decoderConfig.description as ArrayBuffer | ArrayBufferView, h = (ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array(d)).slice(); h[10] = h[11] = 0;
      decoderConfig = { ...decoderConfig, description: h };
    }
    out.addAudioTrack(src);
    await out.start();
    let first = true;
    for (const p of list) { await src.add(p.clone({ timestamp: p.timestamp - t0 }), first ? { decoderConfig } : undefined); first = false; }
    await out.finalize();
    return target.buffer!;
  }
}
const resample = (x: Float32Array, from: number, to: number) => { const n = Math.round((x.length * to) / from), o = new Float32Array(n), k = from / to; for (let i = 0; i < n; i++) { const p = i * k, j = Math.floor(p), f = p - j; o[i] = x[j] + ((x[j + 1] ?? x[j]) - x[j]) * f; } return o; };

/** Whole-file sound decoded elsewhere. */
export class BufferPcm implements Pcm {
  constructor(private l: Float32Array, private r: Float32Array, private rate: number) {}
  async read(from: number, to: number) { const a = Math.max(0, Math.floor(from * this.rate)), b = Math.min(this.l.length, Math.ceil(to * this.rate)); return b > a ? [{ at: a / this.rate, l: this.l.subarray(a, b), r: this.r.subarray(a, b) }] : []; }
}

const CHUNK = 2; // seconds
/** Random access to decoded sound through a small cache of two-second chunks, shared by all files. */
export class AudioReader {
  private chunks = new Map<number, { l: Float32Array; r: Float32Array; used: number }>();
  private loading = new Map<number, Promise<void>>();
  private static all = new Set<AudioReader>();
  private static bytes = 0;
  private static tick = 0;
  constructor(private pcm: Pcm, public rate: number) {}

  async ensure(from: number, to: number) {
    let jobs: Promise<void>[] | null = null;
    for (let i = Math.max(0, Math.floor(from / CHUNK)); i <= Math.floor(Math.max(0, to) / CHUNK); i++) { const c = this.chunks.get(i); if (c) c.used = ++AudioReader.tick; else (jobs ??= []).push(this.load(i)); }
    if (jobs) await Promise.all(jobs);
  }

  private load(i: number) {
    let p = this.loading.get(i);
    if (!p) {
      p = (async () => {
        const n = Math.round(CHUNK * this.rate), l = new Float32Array(n), r = new Float32Array(n);
        // Start a little early so the decoder has settled by the time the chunk begins.
        for (const s of await this.pcm.read(i * CHUNK - 0.12, (i + 1) * CHUNK)) {
          const off = Math.round((s.at - i * CHUNK) * this.rate);
          const a = Math.max(0, -off), b = Math.min(s.l.length, n - off);
          if (b > a) { l.set(s.l.subarray(a, b), off + a); r.set(s.r.subarray(a, b), off + a); }
        }
        this.chunks.set(i, { l, r, used: ++AudioReader.tick });
        AudioReader.all.add(this); AudioReader.bytes += n * 8;
        AudioReader.evict();
      })().finally(() => this.loading.delete(i));
      this.loading.set(i, p);
    }
    return p;
  }
  private static evict() {
    while (this.bytes > tune.limits.sound * MB) {
      let who: AudioReader | null = null, at = -1, old = this.tick - 24; // never the ones in use for the block being mixed
      for (const a of this.all) for (const [k, c] of a.chunks) if (c.used < old) { old = c.used; who = a; at = k; }
      if (!who) return;
      this.bytes -= who.chunks.get(at)!.l.length * 8; who.chunks.delete(at);
    }
  }
  close() { for (const c of this.chunks.values()) AudioReader.bytes -= c.l.length * 8; this.chunks.clear(); AudioReader.all.delete(this); }

  /** Copies samples `from + i * step` (seconds) into out, with cubic interpolation. */
  sample(from: number, step: number, n: number, L: Float32Array, R: Float32Array, off = 0) {
    const N = Math.round(CHUNK * this.rate), sr = this.rate, dx = step * sr, x0 = from * sr;
    let i = 0;
    while (i < n) {
      const x = x0 + i * dx;
      if (x < 0) { L[off + i] = R[off + i] = 0; i++; continue; }
      const j = Math.floor(x + 1e-6), k = Math.floor(j / N), o = j - k * N, c = this.chunks.get(k);
      // How many samples can be read before leaving this chunk? Those need no checks.
      const run = dx > 0 ? Math.min(n - i, Math.floor((N - 4 - o) / dx)) : dx < 0 ? Math.min(n - i, Math.floor((o - 2) / -dx)) : n - i;
      if (run > 0 && o >= 2 && o < N - 3) {
        if (!c) { L.fill(0, off + i, off + i + run); R.fill(0, off + i, off + i + run); i += run; continue; }
        c.used = AudioReader.tick;
        const l = c.l, r = c.r, y = x - k * N;
        if (Math.abs(dx - 1) < 1e-9 && Math.abs(y - o) < 1e-3) { L.set(l.subarray(o, o + run), off + i); if (R !== L) R.set(r.subarray(o, o + run), off + i); } else for (let q = 0; q < run; q++) {
          const p = y + q * dx, a = Math.floor(p), f = p - a, h = 0.5 * f;
          let e0 = l[a - 1], e1 = l[a], e2 = l[a + 1], e3 = l[a + 2];
          L[off + i + q] = e1 + h * (e2 - e0 + f * (2 * e0 - 5 * e1 + 4 * e2 - e3 + f * (3 * (e1 - e2) + e3 - e0)));
          e0 = r[a - 1]; e1 = r[a]; e2 = r[a + 1]; e3 = r[a + 2];
          R[off + i + q] = e1 + h * (e2 - e0 + f * (2 * e0 - 5 * e1 + 4 * e2 - e3 + f * (3 * (e1 - e2) + e3 - e0)));
        }
        i += run; continue;
      }
      // At the seam between two chunks: one sample at a time.
      const f = Math.max(0, x - j);
      for (const ch of [0, 1] as const) {
        const g = (z: number) => { if (z < 0) z = 0; const q = this.chunks.get(Math.floor(z / N)); return q ? (ch ? q.r : q.l)[z - Math.floor(z / N) * N] : 0; };
        const a = g(j - 1), b = g(j), q = g(j + 1), d = g(j + 2);
        (ch ? R : L)[off + i] = b + 0.5 * f * (q - a + f * (2 * a - 5 * b + 4 * q - d + f * (3 * (b - q) + d - a)));
      }
      i++;
    }
  }
}
