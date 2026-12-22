// Reading media files: picture decoding for playback, scrubbing and reverse, and audio samples.
// Files are read from disk in pieces through a Blob; nothing is ever loaded whole or sent anywhere.
import { ALL_FORMATS, AudioSampleSink, BlobSource, EncodedPacketSink, Input, type EncodedPacket, type InputAudioTrack, type InputVideoTrack } from 'mediabunny';
import { type Asset, uid } from '../core/model.ts';

export class Media {
  input: Input | null = null;
  video: InputVideoTrack | null = null;
  audio: InputAudioTrack | null = null;
  packets: EncodedPacketSink | null = null;
  config: VideoDecoderConfig | null = null;
  image: ImageBitmap | null = null;
  first = 0;
  audioReader: AudioReader | null = null;
  info!: Asset;

  static async open(blob: Blob, name: string, id = uid('a'), known?: Asset): Promise<Media> {
    const m = new Media();
    const isImage = blob.type.startsWith('image/') || known?.kind === 'image';
    if (isImage) {
      let bmp = await createImageBitmap(blob, { premultiplyAlpha: 'premultiply' });
      const s = Math.min(1, 4096 / Math.max(bmp.width, bmp.height));
      if (s < 1) { const b = await createImageBitmap(bmp, { resizeWidth: Math.round(bmp.width * s), resizeHeight: Math.round(bmp.height * s), resizeQuality: 'high' }); bmp.close(); bmp = b; }
      m.image = bmp;
      m.info = known ?? { id, kind: 'image', name, size: blob.size, duration: 0, width: bmp.width, height: bmp.height, rotation: 0, fps: 0, hasAudio: false, codec: blob.type };
      return m;
    }
    const input = new Input({ source: new BlobSource(blob, { maxCacheSize: 24 * 2 ** 20 }), formats: ALL_FORMATS });
    m.input = input;
    try { m.video = await input.getPrimaryVideoTrack(); m.audio = await input.getPrimaryAudioTrack(); } catch { throw new Error(`Epic Cut could not read "${name}". Try an MP4, MOV or WebM file.`); }
    if (m.video) {
      m.config = await m.video.getDecoderConfig();
      if (!m.config || !(await m.video.canDecode())) {
        const c = (await m.video.getCodec()) ?? 'unknown';
        if (!m.audio) throw new Error(`This browser cannot play the ${c.toUpperCase()} video in "${name}".`);
        throw new Error(`This browser cannot play the ${c.toUpperCase()} video in "${name}". Export it as H.264 and add it again.`);
      }
      m.packets = new EncodedPacketSink(m.video);
      m.first = Math.max(0, await m.video.getFirstTimestamp());
    }
    if (m.audio) {
      const decodable = await m.audio.canDecode().catch(() => false);
      if (decodable) m.audioReader = new AudioReader(new TrackPcm(m.audio), await m.audio.getSampleRate());
    }
    if (known) { m.info = known; return m; }
    if (!m.video && !m.audio) throw new Error(`"${name}" has no video or sound in it.`);
    let duration = await input.computeDuration();
    if (m.video) duration = Math.min(duration, await m.video.computeDuration());
    const stats = m.video ? await m.video.computePacketStats(60) : null;
    m.info = {
      id, kind: m.video ? 'video' : 'audio', name, size: blob.size, duration,
      width: m.video ? await m.video.getDisplayWidth() : 0, height: m.video ? await m.video.getDisplayHeight() : 0,
      rotation: m.video ? await m.video.getRotation() : 0, fps: stats ? Math.round(stats.averagePacketRate * 100) / 100 : 0,
      hasAudio: !!m.audio, codec: (await (m.video ?? m.audio)!.getCodec()) ?? '',
    };
    return m;
  }

  close() { this.image?.close(); this.input?.dispose(); }
}

const EPS = 0.0008;
const decoderConfig = (m: Media, soft: boolean): VideoDecoderConfig => ({ ...m.config!, hardwareAcceleration: soft ? 'prefer-software' : 'no-preference' });

export interface Source {
  /** Says which moment is needed next, so decoding can run ahead. */
  want(t: number): void;
  /** Closest picture available right now. */
  best(t: number): { img: VideoFrame | ImageBitmap; key: string } | null;
  /** Waits for the exact picture. */
  exact(t: number, stop?: () => boolean): Promise<void>;
  close(): void;
}

/** Decodes forward from a moving target, keeping only a few pictures. Seeks by keyframe. */
export class FrameSource implements Source {
  private dec: VideoDecoder | null = null;
  private frames: VideoFrame[] = [];
  private next: EncodedPacket | null = null;
  private target = 0;
  private fed = -1; // timestamp of the last packet given to the decoder
  private floor = Infinity; // pictures before this were already dropped
  private seek: number | null = null;
  private gen = 0;
  private flushed = false;
  private done = false; // every picture up to the end has come out
  private pumping = false;
  private closed = false;
  private wake: (() => void)[] = [];
  private errors = 0;
  private soft = false;
  private started = false;
  constructor(private m: Media, private ahead = 4) {}

  private notify() { const w = this.wake; this.wake = []; for (const f of w) f(); }
  private wait() { return new Promise<void>((r) => { this.wake.push(r); setTimeout(r, 250); }); }
  private ts(f: VideoFrame) { return f.timestamp / 1e6; }

  want(t: number) {
    t = Math.max(this.m.first, t);
    this.target = t;
    if (!this.started) { this.started = true; this.seek = t; }
    else if (t < Math.min(this.floor, this.frames.length ? this.ts(this.frames[0]) : Infinity) - EPS && this.floor !== Infinity) this.seek = t;
    this.trim();
    void this.pump();
  }

  private trim() {
    while (this.frames.length > 1 && this.ts(this.frames[1]) <= this.target + EPS) { this.floor = this.ts(this.frames[1]); this.frames.shift()!.close(); }
    if (this.frames.length && this.floor === Infinity) this.floor = this.ts(this.frames[0]);
  }

  private ready(t = this.target) {
    const f = this.frames;
    if (!f.length) return this.done;
    if (this.ts(f[0]) > t + EPS) return this.floor <= t + EPS ? false : true;
    return f.length > 1 || this.done;
  }

  best(t: number) {
    let hit: VideoFrame | null = null;
    for (const f of this.frames) if (!hit || this.ts(f) <= t + EPS) hit = f; else break;
    return hit ? { img: hit, key: `${this.gen}:${hit.timestamp}` } : null;
  }

  async exact(t: number, stop?: () => boolean) {
    this.want(t);
    for (let i = 0; !this.closed && !stop?.() && !(this.seek === null && this.ready(Math.max(this.m.first, t))) && i < 400; i++) { if (this.errors > 3) return; await this.wait(); void this.pump(); }
  }

  private open() {
    const g = this.gen;
    this.dec = new VideoDecoder({
      output: (f) => {
        if (g !== this.gen || this.closed) { f.close(); return; }
        // Pictures come out in display order.
        this.frames.push(f);
        this.trim();
        this.notify();
      },
      error: () => { if (g !== this.gen) return; this.errors++; if (this.errors > 1) this.soft = true; if (this.errors <= 3) this.seek = this.target; this.notify(); void this.pump(); },
    });
    this.dec.configure(decoderConfig(this.m, this.soft));
    this.dec.ondequeue = () => this.notify();
  }

  private clear() { for (const f of this.frames) f.close(); this.frames = []; this.floor = Infinity; }

  private async pump() {
    if (this.pumping || this.closed) return;
    this.pumping = true;
    try {
      while (!this.closed && this.errors <= 3) {
        if (this.seek !== null) {
          const at = this.seek; this.seek = null;
          this.gen++;
          this.flushed = this.done = false; this.fed = -1; this.next = null;
          this.clear();
          if (this.dec && this.dec.state !== 'closed') { if (this.errors) { this.dec.close(); this.open(); } else { this.dec.reset(); this.dec.close(); this.open(); } } else this.open();
          this.next = (await this.m.packets!.getKeyPacket(at)) ?? (await this.m.packets!.getFirstKeyPacket());
          continue;
        }
        const enough = this.frames.length > this.ahead && this.ts(this.frames[0]) <= this.target + EPS;
        if (enough || this.done) break;
        // A jump past the next keyframe starts there instead of decoding everything between.
        if (this.fed >= 0 && this.target > this.fed + 0.6 && this.next) {
          const key = await this.m.packets!.getKeyPacket(this.target);
          if (this.seek === null && key && key.timestamp > this.fed + 0.01 && key.sequenceNumber > this.next.sequenceNumber) { this.seek = this.target; continue; }
        }
        const dec = this.dec!;
        if (dec.state === 'closed') { this.seek = this.target; continue; }
        if (dec.decodeQueueSize > 4 || this.frames.length > this.ahead + 3) { await this.wait(); continue; }
        if (this.next) {
          const g = this.gen, pk = this.next;
          dec.decode(pk.toEncodedVideoChunk());
          this.fed = Math.max(this.fed, pk.timestamp);
          const nx = await this.m.packets!.getNextPacket(pk);
          if (g === this.gen) this.next = nx;
        } else if (!this.flushed) {
          this.flushed = true;
          const g = this.gen;
          await dec.flush().catch(() => {});
          if (g === this.gen) { this.done = true; this.notify(); }
        } else break;
      }
    } catch (e) { if (!this.closed) { this.errors++; console.warn('decode', e); this.seek = this.target; } } finally { this.pumping = false; this.notify(); }
  }

  close() { this.closed = true; this.gen++; this.clear(); if (this.dec && this.dec.state !== 'closed') this.dec.close(); this.notify(); }
}

/** For reversed clips: decodes short windows and keeps their pictures as bitmaps. */
export class ReverseSource implements Source {
  private wins = new Map<number, { ts: number; img: ImageBitmap }[] | Promise<void>>();
  private closed = false;
  private chain: Promise<void> = Promise.resolve();
  static LEN = 0.4;
  constructor(private m: Media, private maxSide = 1280) {}
  private idx(t: number) { return Math.floor(Math.max(this.m.first, t) / ReverseSource.LEN); }

  private load(i: number): Promise<void> {
    const w = this.wins.get(i);
    if (Array.isArray(w)) return Promise.resolve();
    if (w) return w;
    const p = this.chain.then(() => (this.closed ? undefined : this.decode(i)));
    this.chain = p.catch(() => {});
    this.wins.set(i, p);
    return p;
  }

  private async decode(i: number) {
    const from = i * ReverseSource.LEN, to = from + ReverseSource.LEN;
    const out: { ts: number; img: ImageBitmap }[] = [];
    const jobs: Promise<void>[] = [];
    let before: VideoFrame | null = null;
    const c = this.m.config!, W = c.codedWidth!, H = c.codedHeight!, s = Math.min(1, this.maxSide / Math.max(W, H));
    const keep = (f: VideoFrame) => { const ts = f.timestamp / 1e6; jobs.push(createImageBitmap(f, { resizeWidth: Math.round(W * s), resizeHeight: Math.round(H * s) }).then((img) => { out.push({ ts, img }); f.close(); })); };
    const dec = new VideoDecoder({
      output: (f) => {
        const ts = f.timestamp / 1e6;
        if (ts < from + EPS) { before?.close(); before = f; } else if (ts < to + EPS) keep(f); else f.close();
      },
      error: (e) => console.warn('reverse', e),
    });
    dec.configure(decoderConfig(this.m, false));
    let pk = (await this.m.packets!.getKeyPacket(Math.max(from, this.m.first))) ?? (await this.m.packets!.getFirstKeyPacket());
    let past = 0;
    while (pk && !this.closed && past < 8) {
      if (dec.decodeQueueSize > 8) { await new Promise<void>((r) => { dec.ondequeue = () => r(); setTimeout(r, 50); }); continue; }
      dec.decode(pk.toEncodedVideoChunk());
      if (pk.timestamp >= to) past++;
      pk = await this.m.packets!.getNextPacket(pk);
    }
    await dec.flush().catch(() => {});
    dec.close();
    if (before) keep(before);
    await Promise.all(jobs);
    out.sort((a, b) => a.ts - b.ts);
    if (this.closed) { for (const o of out) o.img.close(); return; }
    this.wins.set(i, out);
  }

  want(t: number) {
    const i = this.idx(t);
    void this.load(i);
    if (i > 0) void this.load(i - 1);
    if (i > 1) void this.load(i - 2);
    for (const [k, w] of this.wins) if (Array.isArray(w) && (k > i + 1 || k < i - 3)) { for (const o of w) o.img.close(); this.wins.delete(k); }
  }
  best(t: number) {
    for (const i of [this.idx(t), this.idx(t) + 1, this.idx(t) - 1]) {
      const w = this.wins.get(i);
      if (Array.isArray(w) && w.length) { let hit = w[0]; for (const o of w) if (o.ts <= t + EPS) hit = o; return { img: hit.img, key: `r${hit.ts}` }; }
    }
    return null;
  }
  async exact(t: number) { this.want(t); await this.load(this.idx(t)); }
  close() { this.closed = true; for (const w of this.wins.values()) if (Array.isArray(w)) for (const o of w) o.img.close(); this.wins.clear(); }
}

// ---------- audio ----------

interface Pcm { read(from: number, to: number): Promise<{ at: number; l: Float32Array; r: Float32Array }[]> }

class TrackPcm implements Pcm {
  private sink: AudioSampleSink;
  constructor(t: InputAudioTrack) { this.sink = new AudioSampleSink(t); }
  async read(from: number, to: number) {
    const out: { at: number; l: Float32Array; r: Float32Array }[] = [];
    for await (const s of this.sink.samples(Math.max(0, from), to)) {
      const l = new Float32Array(s.numberOfFrames);
      s.copyTo(l, { planeIndex: 0, format: 'f32-planar' });
      let r = l;
      if (s.numberOfChannels > 1) { r = new Float32Array(s.numberOfFrames); s.copyTo(r, { planeIndex: 1, format: 'f32-planar' }); }
      out.push({ at: s.timestamp, l, r });
      s.close();
    }
    return out;
  }
}

/** Whole-file audio decoded elsewhere, for browsers without an audio decoder in workers. */
export class BufferPcm implements Pcm {
  constructor(private l: Float32Array, private r: Float32Array, private rate: number) {}
  async read(from: number, to: number) { const a = Math.max(0, Math.floor(from * this.rate)), b = Math.min(this.l.length, Math.ceil(to * this.rate)); return b > a ? [{ at: a / this.rate, l: this.l.subarray(a, b), r: this.r.subarray(a, b) }] : []; }
}

const CHUNK = 2; // seconds
/** Random access to decoded sound through a small cache of two-second chunks. */
export class AudioReader {
  private chunks = new Map<number, { l: Float32Array; r: Float32Array; used: number }>();
  private loading = new Map<number, Promise<void>>();
  private tick = 0;
  constructor(private pcm: Pcm, public rate: number) {}

  async ensure(from: number, to: number) {
    const jobs: Promise<void>[] = [];
    for (let i = Math.max(0, Math.floor(from / CHUNK)); i <= Math.floor(Math.max(0, to) / CHUNK); i++) if (!this.chunks.has(i)) jobs.push(this.load(i));
    if (jobs.length) await Promise.all(jobs);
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
        this.chunks.set(i, { l, r, used: this.tick });
        if (this.chunks.size > 14) { let old = -1, u = Infinity; for (const [k, c] of this.chunks) if (c.used < u && k !== i) { u = c.used; old = k; } this.chunks.delete(old); }
      })().finally(() => this.loading.delete(i));
      this.loading.set(i, p);
    }
    return p;
  }

  /** Copies samples `from + i * step` (seconds) into out, with cubic interpolation. */
  sample(from: number, step: number, n: number, L: Float32Array, R: Float32Array, off = 0) {
    this.tick++;
    const N = Math.round(CHUNK * this.rate), sr = this.rate;
    let ci = -1, c: { l: Float32Array; r: Float32Array; used: number } | undefined;
    const get = (i: number, ch: 0 | 1) => { const k = Math.floor(i / N); if (k !== ci) { ci = k; c = this.chunks.get(k); if (c) c.used = this.tick; } return c ? (ch ? c.r : c.l)[i - k * N] : 0; };
    for (let i = 0; i < n; i++) {
      const x = (from + i * step) * sr;
      if (x < 0) { L[off + i] = R[off + i] = 0; continue; }
      const j = Math.floor(x), f = x - j;
      for (const ch of [0, 1] as const) {
        const b = get(j, ch);
        let v = b;
        if (f > 1e-4) { const a = j > 0 ? get(j - 1, ch) : b, q = get(j + 1, ch), d = get(j + 2, ch); v = b + 0.5 * f * (q - a + f * (2 * a - 5 * b + 4 * q - d + f * (3 * (b - q) + d - a))); }
        (ch ? R : L)[off + i] = v;
      }
    }
  }
}
