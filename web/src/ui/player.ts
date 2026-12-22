// The page's side of the engine: starts the worker, keeps sound and picture on one clock.
import type { Asset, Project } from '../core/model.ts';
import type { ExportOptions, FromWorker, Stats, ToWorker } from '../engine/protocol.ts';
import type { ExportResult } from '../engine/export.ts';

const RATE = 48000;
type Listener = () => void;
export const appBase = () => new URL('.', document.baseURI).href;
export const spawn = () => new Worker(new URL('../engine/worker.ts', import.meta.url), { type: 'module' });

/** Request/answer over a worker. */
export class Remote {
  private n = 1;
  private open = new Map<number, { ok: (v: never) => void; no: (e: Error) => void; progress?: (v: never) => void }>();
  constructor(public w: Worker, private on?: (m: FromWorker) => void) {
    w.addEventListener('message', (e: MessageEvent<FromWorker>) => {
      const m = e.data;
      if (m.type === 'reply') { const p = this.open.get(m.id); this.open.delete(m.id); if (m.ok) p?.ok(m.value as never); else p?.no(new Error(String(m.value))); } else if (m.type === 'progress') this.open.get(m.id)?.progress?.(m.value as never);
      else this.on?.(m);
    });
  }
  send(m: ToWorker, tr: Transferable[] = []) { this.w.postMessage(m, tr); }
  call<T>(call: string, args: unknown[] = [], progress?: (v: never) => void): Promise<T> & { id: number } {
    const id = this.n++;
    const p = new Promise<T>((ok, no) => this.open.set(id, { ok: ok as never, no, progress })) as Promise<T> & { id: number };
    p.id = id;
    this.send({ type: 'rpc', id, call, args });
    return p;
  }
}

/** Decodes a whole file's sound on the page, for browsers whose workers cannot. */
const decodeWhole = async (blob: Blob) => {
  const c = new OfflineAudioContext(2, 1, RATE), b = await c.decodeAudioData(await blob.arrayBuffer());
  const l = b.getChannelData(0).slice(), r = (b.numberOfChannels > 1 ? b.getChannelData(1) : l).slice();
  return { l, r, rate: b.sampleRate };
};

export class Player {
  canvas = document.createElement('canvas');
  remote: Remote;
  time = 0;
  playing = false;
  loop = false;
  duration = 0;
  stats: Stats | null = null;
  fatal = '';
  blobs = new Map<string, Blob>();
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private nodes = new Set<AudioBufferSourceNode>();
  private playId = 0;
  private t0 = 0; // timeline time at ctx time c0
  private c0 = 0;
  private queue: { frame: number; l: Float32Array; r: Float32Array }[] = [];
  private live = false;
  private ls = new Set<Listener>();
  private syncTimer = 0;
  onThumb: (a: string, step: number, i: number, img: ImageBitmap) => void = () => {};
  onAmbient: (img: ImageBitmap) => void = (i) => i.close();
  onNote: (key: string, msg: string) => void = () => {};
  ready: Promise<void>;

  constructor() {
    this.canvas.className = 'view';
    let ok!: () => void, no!: (e: Error) => void;
    this.ready = new Promise((a, b) => { ok = a; no = b; });
    this.ready.catch(() => {});
    this.remote = new Remote(spawn(), (m) => {
      switch (m.type) {
        case 'ready': ok(); break;
        case 'fatal': this.fatal = m.message; no(new Error(m.message)); this.emit(); break;
        case 'primed': if (m.id === this.playId) this.begin(); break;
        case 'audio': if (m.id === this.playId) { if (this.live) this.schedule(m.frame, m.l, m.r); else this.queue.push(m); } break;
        case 'ended': this.stop(); if (this.loop) this.play(0); else { this.time = this.duration; this.emit(); } break;
        case 'thumb': this.onThumb(m.asset, m.step, m.i, m.img); break;
        case 'ambient': this.onAmbient(m.img); break;
        case 'needPcm': void decodeWhole(this.blobs.get(m.asset)!).then(({ l, r, rate }) => this.remote.send({ type: 'pcm', asset: m.asset, l, r, rate }, [l.buffer, r.buffer]), () => this.onNote('pcm', 'This browser could not read the sound in that file.')); break;
        case 'note': this.onNote(m.key, m.message); break;
        case 'stats': this.stats = m.stats; break;
      }
    });
    this.remote.w.addEventListener('error', (e) => { this.fatal ||= `The editor engine stopped: ${e.message || 'unknown error'}`; no(new Error(this.fatal)); this.emit(); });
    if (!this.canvas.transferControlToOffscreen) { this.fatal = 'Epic Cut needs a newer browser. On iPhone, update to iOS 17 or later.'; no(new Error(this.fatal)); return; }
    const off = this.canvas.transferControlToOffscreen();
    this.remote.send({ type: 'init', canvas: off, base: appBase() }, [off]);
    addEventListener('visibilitychange', () => { if (document.hidden && this.playing) this.pause(); });
  }

  subscribe = (f: Listener) => { this.ls.add(f); return () => { this.ls.delete(f); }; };
  emit() { for (const f of this.ls) f(); }

  setProject(p: Project, duration: number) { this.duration = duration; this.remote.send({ type: 'project', project: p }); }
  resize(w: number, h: number) { this.remote.send({ type: 'size', w: Math.round(w), h: Math.round(h) }); }

  /** Silences the speakers without touching the edit, so a voice-over does not record the timeline. */
  hush(on: boolean) { this.unlock(); this.master!.gain.value = on ? 0 : 1; }

  /** Call from a tap once, so the phone lets the page make sound. */
  unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ sampleRate: RATE, latencyHint: 'interactive' });
      this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
      // iPhone: play even when the ring switch is on silent, as video apps do.
      const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession; if (s) s.type = 'playback';
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
    return this.ctx;
  }

  now() {
    if (!this.playing || !this.live || !this.ctx) return this.time;
    const lat = this.ctx.outputLatency || this.ctx.baseLatency || 0;
    return Math.min(this.duration, Math.max(this.t0, this.t0 + this.ctx.currentTime - this.c0 - lat));
  }

  seek(t: number) {
    t = Math.min(this.duration, Math.max(0, t));
    if (this.playing) { this.play(t); return; }
    if (t === this.time) return;
    this.time = t;
    this.remote.send({ type: 'seek', t });
    this.emit();
  }

  play(from = this.time) {
    if (this.duration <= 0) return;
    if (from >= this.duration - 0.03) from = 0;
    this.unlock();
    this.stopNodes();
    this.playing = true; this.live = false; this.queue = [];
    this.time = from;
    this.playId++;
    this.remote.send({ type: 'play', t: from, id: this.playId });
    this.emit();
  }

  private begin() {
    const c = this.ctx!;
    this.t0 = this.time; this.c0 = c.currentTime + 0.04;
    this.live = true;
    for (const q of this.queue) this.schedule(q.frame, q.l, q.r);
    this.queue = [];
    const sync = () => { if (this.playing) this.remote.send({ type: 'sync', t: this.now(), at: performance.timeOrigin + performance.now() }); };
    sync();
    clearInterval(this.syncTimer);
    this.syncTimer = window.setInterval(sync, 250);
  }

  private schedule(frame: number, l: Float32Array, r: Float32Array) {
    const c = this.ctx!, b = c.createBuffer(2, l.length, RATE);
    b.copyToChannel(l as Float32Array<ArrayBuffer>, 0); b.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
    const at = this.c0 + frame / RATE - this.t0, n = c.createBufferSource();
    n.buffer = b; n.connect(this.master!);
    if (at >= c.currentTime) n.start(at); else if (c.currentTime - at < b.duration) n.start(c.currentTime, c.currentTime - at); else return;
    this.nodes.add(n); n.onended = () => this.nodes.delete(n);
  }

  private stopNodes() { for (const n of this.nodes) { n.onended = null; try { n.stop(); } catch { /* not started */ } n.disconnect(); } this.nodes.clear(); clearInterval(this.syncTimer); }
  private stop() { this.time = this.now(); this.playing = false; this.live = false; this.playId++; this.stopNodes(); }

  pause() {
    if (!this.playing) return;
    this.stop();
    this.remote.send({ type: 'pause', t: this.time });
    this.emit();
  }
  toggle() { if (this.playing) this.pause(); else this.play(); }

  async importFile(id: string, blob: Blob, name: string) { this.blobs.set(id, blob); try { return await this.remote.call<Asset>('import', [id, blob, name]); } catch (e) { this.blobs.delete(id); throw e; } }
  restore(a: Asset, blob: Blob) { this.blobs.set(a.id, blob); return this.remote.call('restore', [a.id, blob, a.name, a]); }

  /** Exports in a second engine, so the preview stays free and a crash cannot take the edit with it. */
  export(project: Project, o: ExportOptions, toDisk: boolean, progress: (v: { done: number; fps: number }) => void) {
    this.pause();
    const r = new Remote(spawn(), (m) => { if (m.type === 'needPcm') void decodeWhole(this.blobs.get(m.asset)!).then(({ l, r: q, rate }) => r.send({ type: 'pcm', asset: m.asset, l, r: q, rate }, [l.buffer, q.buffer])); });
    let job = 0;
    const done = (async () => {
      const cv = new OffscreenCanvas(16, 16);
      r.send({ type: 'init', canvas: cv, base: appBase() }, [cv]);
      const used = new Set(project.tracks.flatMap((t) => t.clips.map((c) => c.assetId)));
      for (const a of project.assets) { const b = this.blobs.get(a.id); if (b && used.has(a.id)) await r.call('restore', [a.id, b, a.name, a]); }
      r.send({ type: 'project', project });
      const q = r.call<ExportResult>('export', [o, toDisk], progress as never);
      job = q.id;
      return q;
    })().finally(() => setTimeout(() => r.w.terminate(), 200));
    return { done, cancel: () => { if (job) void r.call('cancel', [job]); else r.w.terminate(); } };
  }
}
