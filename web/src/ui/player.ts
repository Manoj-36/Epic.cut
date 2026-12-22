// The page's side of the engine: starts the worker, keeps sound and picture on one clock.
import type { Asset, Clip, Extra, Project } from '../core/model.ts';
import { loadOwnFont } from '../engine/fonts.ts';
import type { ExportOptions, FromWorker, Stats, ToWorker } from '../engine/protocol.ts';
import type { ExportResult } from '../engine/export.ts';
import type { Device } from '../engine/device.ts';
import { stereo } from '../engine/sound.ts';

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

/** Decodes a short piece of sound on the page, for browsers whose workers cannot (Safari before 26). */
const decodePiece = async (r: Remote, m: { id: number; file: ArrayBuffer; rate: number }) => {
  try {
    const c = new OfflineAudioContext(2, 1, Math.min(96000, Math.max(8000, m.rate))), b = await c.decodeAudioData(m.file);
    const [l, q] = stereo(b.numberOfChannels, b.length, (ch, into) => b.copyFromChannel(into, ch)), x = q === l ? l.slice() : q;
    r.send({ type: 'pcm', id: m.id, l, r: x, rate: b.sampleRate }, [l.buffer, x.buffer]);
  } catch { r.send({ type: 'pcm', id: m.id, l: null, r: null, rate: m.rate }); }
};
const DEVICE = 'epic.device';
const savedDevice = (): Device | null => { try { return JSON.parse(localStorage.getItem(DEVICE) ?? 'null') as Device | null; } catch { return null; } };
const without = () => new URLSearchParams(location.search).get('without')?.split(',').filter(Boolean);

export class Player {
  canvas = document.createElement('canvas');
  remote: Remote;
  time = 0;
  playing = false;
  loop = false;
  duration = 0;
  stats: Stats | null = null;
  /** What the engine found out about this device; decides preview size and more. */
  device: Device | null = savedDevice();
  /** Light preview copies by asset id: 0..1 while being made, 1 when in use. */
  light = new Map<string, number>();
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
  private lat = 0; // smoothed time between handing sound over and hearing it (large with Bluetooth)
  private shown = 0; // the clock never runs backwards while playing
  private w0 = 0; // when playing without sound: page time at t0
  private silent = false; // no running sound output, so the page's own clock drives playback
  private stuck = 0;
  private lastCt = -1;
  private broken = false; // the sound output has to be made anew at the next tap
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
        case 'needPcm': void decodePiece(this.remote, m); break;
        case 'device': this.device = m.device; try { localStorage.setItem(DEVICE, JSON.stringify(m.device)); } catch { /* private window */ } break;
        case 'proxy': if (m.done < 0) this.light.delete(m.asset); else this.light.set(m.asset, m.done); if (m.done === 1 || m.done < 0) this.emit(); break;
        case 'note': this.onNote(m.key, m.message); break;
        case 'stats': this.stats = m.stats; break;
      }
    });
    let up = false; this.ready.then(() => { up = true; }, () => {});
    // Before it has started this means it never will. Later on it is one failed step, and the engine carries on.
    this.remote.w.addEventListener('error', (e) => { if (up) { console.error('engine', e.message); return; } this.fatal ||= `The editor engine stopped: ${e.message || 'unknown error'}`; no(new Error(this.fatal)); this.emit(); });
    if (!this.canvas.transferControlToOffscreen) { this.fatal = 'Epic Cut needs a newer browser. On iPhone, update to iOS 17 or later.'; no(new Error(this.fatal)); return; }
    const off = this.canvas.transferControlToOffscreen();
    this.remote.send({ type: 'init', canvas: off, base: appBase(), device: this.device, without: without() }, [off]);
    const seen = () => { if (document.hidden && this.playing) this.pause(); this.remote.send({ type: 'hidden', hidden: document.hidden }); };
    document.addEventListener('visibilitychange', seen);
    addEventListener('pagehide', () => { if (this.playing) this.pause(); });
    addEventListener('pageshow', seen);
  }

  subscribe = (f: Listener) => { this.ls.add(f); return () => { this.ls.delete(f); }; };
  emit() { for (const f of this.ls) f(); }

  private sent = new Map<string, Clip>();
  /** Sends the project. Clips the engine already has, unchanged, go as their id only. */
  setProject(p: Project, duration: number) {
    this.duration = duration;
    const now = new Map<string, Clip>();
    const tracks = p.tracks.map((t) => ({ ...t, clips: t.clips.map((c) => { now.set(c.id, c); return this.sent.get(c.id) === c ? c.id : c; }) }));
    this.sent = now;
    this.remote.send({ type: 'project', project: { ...p, tracks } as unknown as Project });
    if (!this.playing && this.time > duration) { this.time = duration; this.remote.send({ type: 'seek', t: duration }); this.emit(); }
  }
  resize(w: number, h: number) { this.remote.send({ type: 'size', w: Math.round(w), h: Math.round(h) }); }

  /** Silences the speakers without touching the edit, so a voice-over does not record the timeline. */
  hush(on: boolean) { this.unlock(); this.master!.gain.value = on ? 0 : 1; }

  /** Call from a tap once, so the phone lets the page make sound. */
  unlock() {
    // After a phone call or a while in the background, iPhones can leave the output dead although it says it runs.
    if (this.ctx && (this.broken || (this.ctx.state as string) === 'interrupted' || this.ctx.state === 'closed')) { void this.ctx.close().catch(() => {}); this.ctx = null; }
    this.broken = false;
    if (!this.ctx) {
      const c = new AudioContext({ sampleRate: RATE, latencyHint: 'interactive' });
      this.ctx = c; this.lat = 0;
      this.master = c.createGain(); this.master.connect(c.destination);
      c.onstatechange = () => { if (c === this.ctx && this.playing && this.live && !this.silent && c.state !== 'running') this.pause(); };
      // iPhone: play even when the ring switch is on silent, as video apps do.
      const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession; if (s) try { s.type = 'playback'; } catch { /* not allowed here */ }
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  now() {
    if (!this.playing || !this.live || !this.ctx) return this.time;
    if (this.silent) return Math.min(this.duration, this.t0 + (performance.now() - this.w0) / 1000);
    const lat = Math.min(0.6, this.ctx.outputLatency || this.ctx.baseLatency || 0);
    this.lat = this.lat ? this.lat + (lat - this.lat) * 0.05 : lat;
    const t = this.t0 + this.ctx.currentTime - this.c0 - this.lat;
    return (this.shown = Math.min(this.duration, Math.max(this.t0, t, this.shown)));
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
    this.t0 = this.shown = this.time; this.c0 = c.currentTime + 0.04; this.w0 = performance.now(); this.lastCt = c.currentTime; this.stuck = 0;
    this.live = true; this.silent = false;
    for (const q of this.queue) this.schedule(q.frame, q.l, q.r);
    this.queue = [];
    clearInterval(this.syncTimer);
    this.tell();
    this.syncTimer = window.setInterval(() => {
      // The sound clock stands still: no output, or the browser did not allow it. Go on without sound rather than freeze.
      if (!this.silent) { if (c.currentTime === this.lastCt) this.stuck++; else this.stuck = 0; this.lastCt = c.currentTime; if (this.stuck >= 3) { this.t0 = this.shown; this.w0 = performance.now(); this.silent = this.broken = true; } }
      this.tell();
    }, 125);
  }
  private tell() { if (this.playing && this.live) this.remote.send({ type: 'sync', t: this.now(), at: performance.timeOrigin + performance.now() }); }

  private schedule(frame: number, l: Float32Array, r: Float32Array) {
    if (this.silent) return;
    const c = this.ctx!, b = c.createBuffer(2, l.length, RATE);
    b.copyToChannel(l as Float32Array<ArrayBuffer>, 0); b.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
    const at = this.c0 + frame / RATE - this.t0, n = c.createBufferSource();
    n.buffer = b; n.connect(this.master!);
    if (at >= c.currentTime) n.start(at); else if (c.currentTime - at < b.duration) n.start(c.currentTime, c.currentTime - at); else return;
    this.nodes.add(n); n.onended = () => this.nodes.delete(n);
  }

  private stopNodes() { for (const n of this.nodes) { n.onended = null; try { n.stop(); } catch { /* not started */ } n.disconnect(); } this.nodes.clear(); clearInterval(this.syncTimer); }
  private stop() { this.time = this.now(); this.playing = false; this.live = false; this.silent = false; this.playId++; this.stopNodes(); }

  pause() {
    if (!this.playing) return;
    this.stop();
    this.remote.send({ type: 'pause', t: this.time });
    this.emit();
  }
  toggle() { if (this.playing) this.pause(); else this.play(); }

  async importFile(id: string, blob: Blob, name: string) { this.blobs.set(id, blob); try { return await this.remote.call<Asset>('import', [id, blob, name]); } catch (e) { this.blobs.delete(id); throw e; } }
  /** Lets go of a file that no project uses any more. */
  forget(id: string) { this.blobs.delete(id); this.light.delete(id); return this.remote.call('forget', [id]); }
  /** Empties the engine before another project is opened. */
  clear() { this.pause(); this.blobs.clear(); this.light.clear(); return this.remote.call('clear'); }
  /** Hands a colour table or font to the engine; fonts are needed on the page too, to measure text. */
  async giveExtra(x: Extra, blob: Blob) { if (x.kind === 'font') await loadOwnFont(x.id, blob); await this.remote.call('extra', [x, blob]); this.blobs.set(x.id, blob); }
  restore(a: Asset, blob: Blob) { this.blobs.set(a.id, blob); return this.remote.call('restore', [a.id, blob, a.name, a]); }

  /** Exports in a second engine, so the preview stays free and a crash cannot take the edit with it. */
  export(project: Project, o: ExportOptions, toDisk: boolean, progress: (v: { done: number; fps: number }) => void) {
    this.pause();
    const r: Remote = new Remote(spawn(), (m) => { if (m.type === 'needPcm') void decodePiece(r, m); else if (m.type === 'fatal') stop(new Error(m.message)); });
    let job = 0, stop!: (e: Error) => void;
    const stopped = new Promise<never>((_, no) => { stop = no; });
    r.w.addEventListener('error', (e) => stop(new Error(e.message || 'The export stopped.')));
    const run = async () => {
      const cv = new OffscreenCanvas(16, 16);
      r.send({ type: 'init', canvas: cv, base: appBase(), role: 'export', device: this.device, without: without() }, [cv]);
      const used = new Set([project.bg.assetId, ...project.tracks.flatMap((t) => t.clips.map((c) => c.assetId))]);
      for (const a of project.assets) { const b = this.blobs.get(a.id); if (b && used.has(a.id)) await r.call('restore', [a.id, b, a.name, a]); }
      for (const x of project.files ?? []) { const b = this.blobs.get(x.id); if (b) await r.call('extra', [x, b]).catch(() => {}); }
      r.send({ type: 'project', project });
      const q = r.call<ExportResult>('export', [o, toDisk], progress as never);
      job = q.id;
      return q;
    };
    const done = Promise.race([run(), stopped]).finally(() => setTimeout(() => r.w.terminate(), 200));
    done.catch(() => {});
    return { done, cancel: () => { if (job) { void r.call('cancel', [job]); setTimeout(() => stop(new Error('cancelled')), 1500); } else stop(new Error('cancelled')); } };
  }
}
