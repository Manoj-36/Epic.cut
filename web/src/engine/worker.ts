/// <reference lib="webworker" />
// The engine. Everything heavy happens here, off the page's own thread: reading files, decoding,
// drawing, mixing sound, thumbnails, analysis and export. The page only sends the project and the playhead.
import { type Clip, type Project, clamp, clipEnd, mainTrack, projectDuration, sourceTime, spanFraction } from '../core/model.ts';
import { AudioReader, BufferPcm, FrameSource, Media, ReverseSource, type Source } from './media.ts';
import { Compositor, type Picture } from './compositor.ts';
import { Mixer, RATE } from './mixer.ts';
import { Peaks } from './analyze.ts';
import { Cutout } from './cutout.ts';
import { loadFonts } from './fonts.ts';
import { exportProject } from './export.ts';
import { makeDemo } from './demo.ts';
import { scanClip, studyVideo } from './study.ts';
import type { FromWorker, ToWorker } from './protocol.ts';
import { AudioSampleSink } from 'mediabunny';

declare const self: DedicatedWorkerGlobalScope;
const post = (m: FromWorker, tr: Transferable[] = []) => self.postMessage(m, tr);

export class Engine {
  comp!: Compositor;
  medias = new Map<string, Media>();
  project: Project | null = null;
  sources = new Map<string, { s: Source; key: string; used: number; last: Picture | null }>();
  mixer = new Mixer((id) => this.medias.get(id)?.audioReader ?? null);
  base = '';
  exporting = false;
  private cutoutLoad: Promise<void> | null = null;

  /** Source time to show, held inside the file so transitions can borrow or freeze frames past a cut. */
  srcAt(c: Clip, t: number) {
    const m = this.medias.get(c.assetId!);
    return clamp(sourceTime(c, t), 0, Math.max(0, (m?.info.duration ?? 1e9) - 0.001));
  }

  source(c: Clip): { s: Source; key: string; used: number; last: Picture | null } | null {
    const m = this.medias.get(c.assetId!);
    if (!m?.packets) return null;
    const key = `${c.assetId}|${c.reverse && !c.still}`;
    let e = this.sources.get(c.id);
    if (!e || e.key !== key) {
      e?.s.close();
      e = { s: c.reverse && !c.still ? new ReverseSource(m, this.exporting ? 4096 : 1280) : new FrameSource(m, this.exporting ? 6 : 4), key, used: 0, last: null };
      this.sources.set(c.id, e);
    }
    e.used = performance.now();
    return e;
  }

  late = 0;
  pics = (c: Clip, t: number): Picture | null => {
    const m = this.medias.get(c.assetId!);
    if (!m) return null;
    if (m.image) return { img: m.image, w: m.image.width, h: m.image.height, rotation: 0, key: 'image' };
    const e = this.source(c);
    if (!e) return null;
    const st = this.srcAt(c, t);
    e.s.want(st);
    const b = e.s.best(st);
    // Nothing decoded yet: keep showing the texture from last time rather than a black flash.
    if (!b) { this.late++; return e.last && { ...e.last, img: null }; }
    const cfg = m.config!;
    e.last = { img: b.img, w: b.img instanceof ImageBitmap ? b.img.width : b.img.displayWidth, h: b.img instanceof ImageBitmap ? b.img.height : b.img.displayHeight, rotation: m.info.rotation, key: `${e.key}${b.key}` };
    void cfg;
    return e.last;
  };

  /** Clips whose picture is on screen at t, counting both sides of a transition. */
  visible(p: Project, t: number): Clip[] {
    const out: Clip[] = [];
    for (const tk of p.tracks) {
      if (tk.kind === 'audio' || tk.hidden) continue;
      tk.clips.forEach((c, i) => {
        if (c.kind !== 'video') return;
        const nx = tk.kind === 'main' ? tk.clips[i + 1]?.trans : null;
        const a = c.start - (tk.kind === 'main' && c.trans ? c.trans.dur / 2 : 0), b = clipEnd(c) + (nx ? nx.dur / 2 : 0);
        if (t >= a - 1e-6 && t < b) out.push(c);
      });
    }
    return out;
  }

  /** Opens decoders for clips about to start, and closes those left behind. */
  warm(p: Project, t: number, playing: boolean) {
    const near = new Set(this.visible(p, t).map((c) => c.id));
    if (playing) for (const tk of p.tracks) if (tk.kind !== 'audio' && !tk.hidden) for (const c of tk.clips) {
      if (c.kind !== 'video') continue;
      const at = c.start - (c.trans ? c.trans.dur / 2 : 0);
      if (at > t && at < t + 1.3) { near.add(c.id); const e = this.source(c); e?.s.want(this.srcAt(c, at)); }
    }
    const spare = [...this.sources].filter(([id]) => !near.has(id)).sort((a, b) => b[1].used - a[1].used);
    for (const [id, e] of spare.slice(playing ? 0 : 2)) { e.s.close(); this.sources.delete(id); }
  }

  async exact(p: Project, t: number, stop?: () => boolean) {
    if (p.tracks.some((k) => k.clips.some((c) => c.cutout))) await this.needCutout();
    await Promise.all(this.visible(p, t).map((c) => this.source(c)?.s.exact(this.srcAt(c, t), stop)));
  }

  needCutout() {
    return (this.cutoutLoad ??= Cutout.load(this.comp.gl, new URL('models/segmenter.bin', this.base).href).then((c) => { this.comp.cutout = c; }, (e) => post({ type: 'note', key: 'cutout', message: String(e.message ?? e) })));
  }

  async add(id: string, blob: Blob, name: string, known?: Media['info']) {
    const m = await Media.open(blob, name, id, known);
    this.medias.set(id, m);
    if (m.info.hasAudio && !m.audioReader) post({ type: 'needPcm', asset: id });
    return m.info;
  }
}

const eng = new Engine();
let view = { w: 540, h: 960 };
let quality = 1; // lowered automatically when the device cannot keep up
let now = 0;
let playing = 0; // id of the current play request, 0 when paused
let clock = { t: 0, at: 0 };
const wall = () => performance.timeOrigin + performance.now();
const raf = (f: () => void) => (typeof self.requestAnimationFrame === 'function' ? self.requestAnimationFrame(f) : setTimeout(f, 1000 / 60));

const size = (p: Project, q = 1): [number, number] => {
  const s = Math.min(1, view.w / p.width, view.h / p.height) * q;
  return [Math.max(2, Math.round((p.width * s) / 2) * 2), Math.max(2, Math.round((p.height * s) / 2) * 2)];
};
const draw = (t: number, q = 1) => { const p = eng.project!; const [w, h] = size(p, q); return eng.comp.render(p, t, eng.pics, w, h); };

// ---- paused and scrubbing ----
let busy = false, again = false;
const still = async () => {
  if (busy) { again = true; return; }
  busy = true;
  try {
    do {
      again = false;
      const p = eng.project;
      if (!p || playing) break;
      const t = Math.min(now, Math.max(0, projectDuration(p) - 1e-4));
      eng.warm(p, t, false);
      await eng.exact(p, t, () => again || !!playing);
      if (playing) break;
      draw(t);
      post({ type: 'drawn', t });
      ambient();
      if (again) await new Promise<void>((r) => raf(() => r()));
    } while (again);
  } catch (e) { console.error(e); post({ type: 'note', key: 'draw', message: String((e as Error).message ?? e) }); } finally { busy = false; if (again && !playing) void still(); else if (!playing) void thumbs(); }
};

// Read back from the compositor, never from the canvas: taking a picture of a WebGL canvas makes Chrome drop the frame it was about to show.
const ambient = () => { if (!eng.exporting) eng.comp.glow((d) => void createImageBitmap(new ImageData(d, 24, 24)).then((img) => post({ type: 'ambient', img }, [img]))); };

// Compiles the shaders this project uses one at a time between other work, so no first use hitches.
let compiling = false;
const compile = () => {
  if (compiling) return;
  compiling = true;
  const step = () => { if (!playing && !busy && !eng.exporting && !eng.comp.warm(eng.project)) { compiling = false; return; } setTimeout(step, playing || eng.exporting ? 300 : 12); };
  setTimeout(step, 60);
};


// ---- playing ----
const BLOCK = 9600; // 0.2 s
let audioAt = 0;
let audioBusy = false;
const feed = async (id: number, lead: number) => {
  if (audioBusy) return;
  audioBusy = true;
  try {
    while (playing === id && eng.project && audioAt / RATE < clockNow() + lead && audioAt / RATE < projectDuration(eng.project) + 0.2) {
      const f = audioAt; audioAt += BLOCK;
      await eng.mixer.prepare(eng.project, f / RATE, BLOCK / RATE);
      if (playing !== id) break;
      const [l, r] = eng.mixer.mix(eng.project, f, BLOCK);
      post({ type: 'audio', id, frame: f, l, r }, [l.buffer, r.buffer]);
    }
  } catch (e) { console.warn('audio', e); } finally { audioBusy = false; }
};
let running = false; // false until the page's audio clock has started
const clockNow = () => (running ? clock.t + (wall() - clock.at) / 1000 : clock.t);

const play = async (t: number, id: number) => {
  playing = id; running = false; now = t; clock = { t, at: wall() };
  const p = eng.project!;
  eng.mixer.reset();
  audioAt = Math.round(t * RATE);
  while (audioBusy) await new Promise((r) => setTimeout(r, 4));
  if (playing !== id) return;
  eng.warm(p, t, true);
  await Promise.all([Promise.race([eng.exact(p, t, () => playing !== id), new Promise((r) => setTimeout(r, 1500))]), feed(id, 0.4)]);
  if (playing !== id) return;
  draw(t, quality);
  post({ type: 'primed', id });
  let last = performance.now(), frames = 0, since = last, slow = 0, n = 0;
  eng.late = 0;
  const step = () => {
    if (playing !== id || !eng.project) return;
    const a = performance.now();
    if (running) {
      const q = eng.project, T = clockNow(), end = projectDuration(q);
      now = Math.min(T, end);
      if (T >= end) { playing = 0; now = end; post({ type: 'ended' }); void still(); return; }
      eng.warm(q, T, true);
      draw(T, quality);
      frames++;
      if (++n % 12 === 0) ambient();
      if (a - last > 24) slow++;
      if (a - since > 1000) {
        const fps = (frames * 1000) / (a - since);
        post({ type: 'stats', stats: { fps, late: eng.late, frames, scale: quality } });
        // Under 45 frames a second twice in a row: draw smaller. The picture recovers when paused.
        if (fps < 45 && quality > 0.45) quality *= 0.82;
        else if (fps > 57 && slow < 2 && quality < 1) quality = Math.min(1, quality * 1.08);
        frames = 0; since = a; eng.late = 0; slow = 0;
      }
      void feed(id, 0.7);
    }
    last = a;
    raf(step);
  };
  raf(step);
};

// ---- thumbnails ----
let wanted: { asset: string; step: number; i: number }[] = [];
let thumbing = false;
const thumbs = async () => {
  if (thumbing || playing || eng.exporting) return;
  thumbing = true;
  let src: FrameSource | null = null, open = '';
  try {
    while (wanted.length && !playing && !busy) {
      const { asset, step, i } = wanted.shift()!;
      const m = eng.medias.get(asset);
      if (!m) continue;
      const H = 96;
      if (m.image) { const img = await createImageBitmap(m.image, { resizeHeight: H, resizeWidth: Math.max(1, Math.round((m.image.width / m.image.height) * H)) }); post({ type: 'thumb', asset, step, i, img }, [img]); continue; }
      if (!m.packets) continue;
      if (open !== asset) { src?.close(); src = new FrameSource(m, 1); open = asset; }
      const t = Math.min(i * step, Math.max(0, m.info.duration - 0.05));
      await src!.exact(t, () => !!playing || busy);
      const b = src!.best(t);
      if (playing || busy) { wanted.unshift({ asset, step, i }); break; }
      if (!b) continue;
      const f = b.img as VideoFrame, turned = m.info.rotation % 180 !== 0;
      const w = Math.max(1, Math.round((m.info.width / m.info.height) * H));
      const cv = new OffscreenCanvas(w, H), x = cv.getContext('2d')!;
      x.translate(w / 2, H / 2); x.rotate((m.info.rotation * Math.PI) / 180);
      x.drawImage(f, turned ? -H / 2 : -w / 2, turned ? -w / 2 : -H / 2, turned ? H : w, turned ? w : H);
      const img = cv.transferToImageBitmap();
      post({ type: 'thumb', asset, step, i, img }, [img]);
    }
  } catch (e) { console.warn('thumbs', e); } finally { src?.close(); thumbing = false; }
};

/** Runs a one-off drawing job when the preview is not drawing, so the two never pull the decoders apart. */
const alone = async <T>(f: () => Promise<T>): Promise<T> => {
  while (busy) await new Promise((r) => setTimeout(r, 4));
  busy = true;
  try { return await f(); } finally { busy = false; if (again) void still(); }
};

// ---- calls with an answer ----
const cancels = new Set<number>();
const calls: Record<string, (id: number, ...a: never[]) => Promise<unknown>> = {
  import: async (_id, aid: string, blob: Blob, name: string) => { const i = await eng.add(aid, blob, name); return i; },
  restore: async (_id, aid: string, blob: Blob, name: string, info: Media['info']) => { await eng.add(aid, blob, name, info); void still(); return true; },
  forget: async (_id, aid: string) => { eng.medias.get(aid)?.close(); eng.medias.delete(aid); return true; },
  peaks: async (id, aid: string) => {
    const m = eng.medias.get(aid);
    if (!m?.audioReader) return { peaks: new Uint8Array(0), bpm: 0, beats: [] };
    const pk = new Peaks(m.audioReader.rate);
    let last = performance.now();
    const step = async (l: Float32Array, r: Float32Array) => { pk.push(l, r); if (performance.now() - last > 400) { last = performance.now(); self.postMessage({ type: 'progress', id, value: Uint8Array.from(pk.peaks) }); while (playing) await new Promise((q) => setTimeout(q, 120)); } };
    if (m.audio && (await m.audio.canDecode())) {
      let at = 0;
      for await (const s of new AudioSampleSink(m.audio).samples()) {
        const l = new Float32Array(s.numberOfFrames), r = new Float32Array(s.numberOfFrames);
        s.copyTo(l, { planeIndex: 0, format: 'f32-planar' }); if (s.numberOfChannels > 1) s.copyTo(r, { planeIndex: 1, format: 'f32-planar' }); else r.set(l);
        const gap = Math.round((s.timestamp - at) * s.sampleRate);
        if (gap > 16 && at === 0) { const z = new Float32Array(gap); await step(z, z); }
        at = s.timestamp + s.duration; s.close();
        await step(l, r);
      }
    } else {
      const n = m.audioReader.rate * 2, l = new Float32Array(n), r = new Float32Array(n);
      for (let t = 0; t < m.info.duration; t += 2) { await m.audioReader.ensure(t, t + 1.99); m.audioReader.sample(t, 1 / m.audioReader.rate, n, l, r); await step(l, r); }
    }
    return { peaks: Uint8Array.from(pk.peaks), ...pk.beats() };
  },
  snapshot: (_id, t: number, height: number) => alone(async () => {
    const p = eng.project!, k = height / Math.min(p.width, p.height), w = Math.round((p.width * k) / 2) * 2, h = Math.round((p.height * k) / 2) * 2;
    const at = Math.min(t, Math.max(0, projectDuration(p) - 1e-4));
    await eng.exact(p, at);
    eng.comp.render(p, at, eng.pics, w, h);
    const b = await eng.comp.canvas.convertToBlob({ type: height > 400 ? 'image/png' : 'image/jpeg', quality: 0.8 });
    draw(at);
    return b;
  }),
  /** One upright picture from a file, for the pickers' tiles and the auto tools. */
  frame: async (_id, aid: string, t: number, side: number) => {
    const m = eng.medias.get(aid);
    if (!m || (!m.image && !m.packets)) return null;
    const k = Math.min(1, side / Math.min(m.info.width, m.info.height)), w = Math.max(1, Math.round(m.info.width * k)), h = Math.max(1, Math.round(m.info.height * k));
    const cv = new OffscreenCanvas(w, h), x = cv.getContext('2d')!, src = m.image ? null : new FrameSource(m, 1);
    try {
      await src?.exact(Math.min(t, Math.max(0, m.info.duration - 0.05)));
      const img = m.image ?? src?.best(t)?.img;
      if (!img) return null;
      const r = m.info.rotation, turned = r % 180 !== 0, W = turned ? h : w, H = turned ? w : h;
      x.translate(w / 2, h / 2); x.rotate((r * Math.PI) / 180); x.drawImage(img, -W / 2, -H / 2, W, H);
      return cv.transferToImageBitmap();
    } finally { src?.close(); }
  },
  /** Small JPEG of whatever the preview shows, for the project list. */
  cover: () => alone(async () => {
    const t = Math.min(now, Math.max(0, projectDuration(eng.project!) - 1e-4));
    draw(t);
    const c = eng.comp.canvas, k = 320 / Math.max(c.width, c.height), b = await createImageBitmap(c, { resizeWidth: Math.max(1, Math.round(c.width * k)), resizeHeight: Math.max(1, Math.round(c.height * k)) });
    if (!playing) draw(t); // the picture just taken is not shown, so put it back
    const o = new OffscreenCanvas(b.width, b.height); o.getContext('2d')!.drawImage(b, 0, 0); b.close();
    return o.convertToBlob({ type: 'image/jpeg', quality: 0.7 });
  }),
  /** Reads back the picture as RGBA, for tests and for the colour picker. */
  pixels: (_id, t: number, w: number, h: number) => alone(async () => {
    const p = eng.project!;
    await eng.exact(p, t);
    eng.comp.render(p, t, eng.pics, w, h);
    const g = eng.comp.gl, d = new Uint8Array(w * h * 4);
    g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, d);
    const out = new Uint8Array(d.length);
    for (let y = 0; y < h; y++) out.set(d.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    draw(t);
    return out;
  }),
  mixdown: async (_id, t: number, dur: number) => {
    const m = new Mixer((a) => eng.medias.get(a)?.audioReader ?? null), n = Math.round(dur * RATE), L = new Float32Array(n), R = new Float32Array(n), f0 = Math.round(t * RATE);
    for (let o = 0; o < n; o += BLOCK) { const k = Math.min(BLOCK, n - o); await m.prepare(eng.project!, (f0 + o) / RATE, k / RATE); const [l, r] = m.mix(eng.project!, f0 + o, k); L.set(l, o); R.set(r, o); }
    return { l: L, r: R };
  },
  export: async (id, o: never, toDisk: never) => { eng.exporting = true; return exportProject(eng, o, toDisk, (v) => self.postMessage({ type: 'progress', id, value: v }), () => cancels.has(id)); },
  cancel: async (_id, other: number) => { cancels.add(other); return true; },
  demo: async (id) => makeDemo((v) => self.postMessage({ type: 'progress', id, value: v })),
  scan: async (id, aid: string) => { await eng.needCutout(); const cut = eng.comp.cutout; return scanClip(eng.medias.get(aid)!, cut && ((c) => cut.look(c)), (v) => self.postMessage({ type: 'progress', id, value: v }), () => cancels.has(id)); },
  study: async (id, aid: string) => studyVideo(eng.medias.get(aid)!, (v) => self.postMessage({ type: 'progress', id, value: v }), () => cancels.has(id)),
};

self.onmessage = async (ev: MessageEvent<ToWorker>) => {
  const m = ev.data;
  switch (m.type) {
    case 'init':
      try {
        eng.base = m.base;
        eng.comp = new Compositor(m.canvas);
        post({ type: 'ready' });
        void loadFonts(m.base).then(() => { eng.comp.fontEpoch++; void still(); });
        setTimeout(compile, 400);
      } catch (e) { post({ type: 'fatal', message: String((e as Error).message ?? e) }); }
      break;
    case 'project': eng.project = m.project; compile(); if (m.project.tracks.some((k) => k.clips.some((c) => c.cutout))) void eng.needCutout()?.then(() => { if (!playing) void still(); }); if (!playing) void still(); break;
    case 'size': view = { w: m.w, h: m.h }; if (!playing && eng.project) void still(); break;
    case 'seek': now = m.t; if (!playing) void still(); break;
    case 'play': if (eng.project) void play(m.t, m.id); break;
    case 'sync': clock = { t: m.t, at: m.at }; running = true; break;
    case 'pause': playing = 0; running = false; now = m.t; void still(); break;
    case 'thumbs': wanted = m.want.sort((a, b) => (a.asset < b.asset ? -1 : a.asset > b.asset ? 1 : a.i * a.step - b.i * b.step)); if (!busy) void thumbs(); break;
    case 'pcm': { const x = eng.medias.get(m.asset); if (x) x.audioReader = new AudioReader(new BufferPcm(m.l, m.r, m.rate), m.rate); break; }
    case 'rpc':
      try { post({ type: 'reply', id: m.id, ok: true, value: await calls[m.call](m.id, ...(m.args as never[])) }); } catch (e) { post({ type: 'reply', id: m.id, ok: false, value: String((e as Error).message ?? e) }); }
      break;
  }
};
export { mainTrack, spanFraction };
