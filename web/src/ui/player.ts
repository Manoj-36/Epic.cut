// The page's side of the engine: starts its two workers, one for pictures and one for sound, and keeps both on one clock.
import { type Asset, type Clip, type Extra, type Project, backPics } from '../core/model.ts';
import { loadOwnFont } from '../engine/fonts.ts';
import type { ExportOptions, FromWorker, Stats, ToWorker } from '../engine/protocol.ts';
import type { ExportResult } from '../engine/export.ts';
import type { Device } from '../engine/device.ts';
import { VoiceFile, voiceFiles } from '../engine/parts.ts';
import { stereo } from '../engine/sound.ts';

const RATE = 48000;
type Listener = () => void;
export const appBase = () => new URL('.', document.baseURI).href;
export const spawn = () => new Worker(new URL('../engine/worker.ts', import.meta.url), { type: 'module' });
const spawnSound = () => new Worker(new URL('../engine/sound.worker.ts', import.meta.url), { type: 'module' });

/** Request/answer over a worker. */
export class Remote {
  private n = 1;
  private open = new Map<number, { ok: (v: never) => void; no: (e: Error) => void; progress?: (v: never) => void }>();
  constructor(public w: Worker, private on?: (m: FromWorker) => void) { this.hear(w); }
  protected hear(w: Worker) {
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

/**
 * A worker that surely starts. Safari never runs one that is made while the page loads from its kept copy without a network: no error, no
 * answer, though the next one made from the same file works. So whoever has not said that it is ready gets company, the first to answer
 * stays, and everything said until then waits for it.
 */
export class Sure extends Remote {
  private line: [ToWorker, Transferable[]][] | null = [];
  constructor(make: () => Worker, hello: () => ToWorker, on: (m: FromWorker) => void, waits = [2500, 6000, 12000]) {
    super(make(), on);
    const all: Worker[] = [], greet = (w: Worker) => {
      all.push(w);
      w.addEventListener('message', (e: MessageEvent<FromWorker>) => {
        if (e.data.type !== 'ready' || !this.line) return;
        clearTimeout(h); for (const x of all) if (x !== w) x.terminate();
        if (w !== this.w) { this.w = w; this.hear(w); }
        const l = this.line; this.line = null; for (const [m, tr] of l) w.postMessage(m, tr);
      });
      w.addEventListener('error', (e) => console.error('sound', e.message));
      w.postMessage(hello());
    }, again = () => { h = setTimeout(() => { greet(make()); again(); }, waits[all.length - 1]); if (all.length > waits.length) clearTimeout(h); };
    let h: ReturnType<typeof setTimeout> | undefined;
    greet(this.w); again();
  }
  override send(m: ToWorker, tr: Transferable[] = []) { if (this.line) this.line.push([m, tr]); else super.send(m, tr); }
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
  /** The worker that decodes and mixes sound for playing, and makes waveforms. */
  sound: Remote;
  time = 0;
  playing = false;
  loop = false;
  duration = 0;
  /** Since when the first picture of a project is on its way, 0 once it is there. */
  waits = 0;
  private came() { if (this.waits) { this.waits = 0; this.emit(); } }
  stats: Stats | null = null;
  /** What the engine found out about this device; decides preview size and more. */
  device: Device | null = savedDevice();
  /** Light preview copies by asset id: 0..1 while being made, 1 when in use. */
  light = new Map<string, number>();
  fatal = '';
  blobs = new Map<string, Blob>();
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  /** Pieces of sound handed to the sound output, by their first sample. A piece that has not begun can still be replaced. */
  private nodes = new Map<number, { n: AudioBufferSourceNode; at: number }>();
  private upTo = 0; // output time at which the sound in hand ends
  private held = false; // the clock is stopped until there is sound again
  private primed = { picture: false, sound: false };
  private playId = 0;
  private t0 = 0; // timeline time at ctx time c0
  private c0 = 0;
  private queue: { frame: number; l: Float32Array; r: Float32Array }[] = [];
  private patience = 0;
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
  private off = false; private seen: Listener = () => {};
  /** The editor has been left for the home screen, or is back. A phone gets the memory of the decoders back, as when the page is in the background. */
  away(off: boolean) { if (off !== this.off) { this.off = off; this.seen(); } }
  private jobs = new Set<string>();
  /** Cut out, tracking or captions are at work: nothing else that costs much is done beside them. */
  tight(who: string, on: boolean) { const was = this.jobs.size; if (on) this.jobs.add(who); else this.jobs.delete(who); if (!was !== !this.jobs.size) this.remote.send({ type: 'tight', on: this.jobs.size > 0 }); }
  onThumb: (a: string, step: number, i: number, img: ImageBitmap) => void = () => {};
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
        case 'drawn': if (m.some) this.came(); break;
        case 'shown': this.came(); break;
        case 'primed': this.came(); if (m.id === this.playId) { this.primed.picture = true; this.maybe(); } break;
        case 'ended': this.stop(); this.sound.send({ type: 'pause', t: this.time }); if (this.loop) this.play(0); else { this.time = this.duration; this.emit(); } break;
        case 'thumb': this.onThumb(m.asset, m.step, m.i, m.img); break;
        case 'needPcm': void decodePiece(this.remote, m); break;
        case 'device': this.device = m.device; this.sound.send(m); try { localStorage.setItem(DEVICE, JSON.stringify(m.device)); } catch { /* private window */ } break;
        case 'proxy': if (m.done < 0) this.light.delete(m.asset); else this.light.set(m.asset, m.done); if (m.done === 1 || m.done < 0) this.emit(); break;
        case 'note': this.onNote(m.key, m.message); break;
        case 'stats': this.stats = m.stats; break;
      }
    });
    this.sound = new Sure(spawnSound, () => ({ type: 'init', base: appBase(), device: this.device, without: without() }), (m) => {
      if (m.type === 'needPcm') void decodePiece(this.sound, m);
      else if (m.type === 'primed') { if (m.id === this.playId) { this.primed.sound = true; this.maybe(); } } else if (m.type === 'audio' && m.id === this.playId) { if (this.live) this.schedule(m.frame, m.l, m.r); else this.queue.push(m); }
    });
    let up = false; this.ready.then(() => { up = true; }, () => {});
    // Before it has started this means it never will. Later on it is one failed step, and the engine carries on.
    this.remote.w.addEventListener('error', (e) => { if (up) { console.error('engine', e.message); return; } console.error('engine', e.message); this.fatal ||= 'Epic Cut could not start. Close this page and open it again.'; no(new Error(this.fatal)); this.emit(); });
    if (!this.canvas.transferControlToOffscreen) { this.fatal = 'Epic Cut needs a newer browser. On iPhone, update to iOS 17 or later.'; no(new Error(this.fatal)); return; }
    const off = this.canvas.transferControlToOffscreen();
    this.remote.send({ type: 'init', canvas: off, base: appBase(), device: this.device, without: without() }, [off]);
    const seen = () => { if (document.hidden && this.playing) this.pause(); this.remote.send({ type: 'hidden', hidden: document.hidden || this.off }); }; this.seen = seen;
    document.addEventListener('visibilitychange', seen);
    addEventListener('pagehide', () => { if (this.playing) this.pause(); });
    addEventListener('pageshow', seen);
  }

  subscribe = (f: Listener) => { this.ls.add(f); return () => { this.ls.delete(f); }; };
  emit() { for (const f of this.ls) f(); }

  private sent = new Map<string, Clip>();
  /** Sends the project. Clips the engine already has, unchanged, go as their id only. */
  setProject(p: Project, duration: number) {
    if (duration > 0 ? !this.duration : !!this.waits) { this.waits = duration > 0 ? performance.now() : 0; this.emit(); }
    this.duration = duration;
    const now = new Map<string, Clip>();
    const tracks = p.tracks.map((t) => ({ ...t, clips: t.clips.map((c) => { now.set(c.id, c); return this.sent.get(c.id) === c ? c.id : c; }) }));
    this.sent = now;
    this.both({ type: 'project', project: { ...p, tracks } as unknown as Project });
    if (!this.playing && this.time > duration) { this.time = duration; this.both({ type: 'seek', t: duration }); this.emit(); }
  }
  private both(m: ToWorker) { this.remote.send(m); this.sound.send(m); }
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
      c.onstatechange = () => { if (c === this.ctx && this.playing && this.live && !this.silent && !this.held && c.state !== 'running') this.pause(); };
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
    this.heard = t;
    return (this.shown = Math.min(this.duration, Math.max(this.t0, t, this.shown)));
  }

  seek(t: number) {
    t = Math.min(this.duration, Math.max(0, t));
    if (this.playing) { this.play(t); return; }
    if (t === this.time) return;
    this.time = t;
    this.both({ type: 'seek', t });
    this.emit();
  }

  play(from = this.time) {
    if (this.duration <= 0) return;
    if (from >= this.duration - 0.03) from = 0;
    this.unlock();
    this.stopNodes();
    this.playing = true; this.live = false; this.queue = [];
    this.time = from;
    const id = ++this.playId;
    this.primed = { picture: false, sound: false };
    clearTimeout(this.patience);
    this.both({ type: 'play', t: from, id });
    this.emit();
  }
  /** The clock starts once the first picture is drawn and there is sound in hand. */
  private maybe() {
    if (!this.primed.picture) return;
    if (this.primed.sound) { clearTimeout(this.patience); this.begin(); return; }
    // A file whose sound cannot be read must not keep the picture from playing.
    const id = this.playId;
    this.patience = window.setTimeout(() => { if (id === this.playId && !this.live) { this.primed.sound = true; this.maybe(); } }, 4000);
  }

  private begin() {
    const c = this.ctx!;
    this.t0 = this.shown = this.time; this.c0 = Math.ceil((c.currentTime + 0.05) * RATE) / RATE; this.w0 = performance.now(); this.lastCt = c.currentTime; this.stuck = 0;
    this.live = true; this.silent = this.held = false; this.upTo = this.c0;
    for (const q of this.queue) this.schedule(q.frame, q.l, q.r);
    this.queue = [];
    clearInterval(this.syncTimer);
    this.tell();
    this.syncTimer = window.setInterval(() => {
      // The sound clock stands still: no output, or the browser did not allow it. Go on without sound rather than freeze.
      if (!this.silent && !this.held) { if (c.currentTime === this.lastCt) this.stuck++; else this.stuck = 0; this.lastCt = c.currentTime; if (this.stuck >= 5) { this.t0 = this.shown; this.w0 = performance.now(); this.silent = this.broken = true; } }
      // The sound in hand runs out before the end: stand still for a moment instead of playing a hole.
      if (!this.silent && !this.held && this.upTo - c.currentTime < 0.14 && this.t0 + this.upTo - this.c0 < this.duration - 0.05 && c.state === 'running') { this.held = true; void c.suspend().catch(() => {}); }
      this.tell();
    }, 125);
  }
  private heard = 0; // the moment that sounds right now; a little before the start until the first sound is out
  private tell() { if (!this.playing || !this.live) return; const t = this.now(); this.both({ type: 'sync', t: this.silent ? t : Math.min(t, this.heard), at: performance.timeOrigin + performance.now() }); }

  private schedule(frame: number, l: Float32Array, r: Float32Array) {
    if (this.silent) return;
    const c = this.ctx!, at = this.c0 + (frame - Math.round(this.t0 * RATE)) / RATE, old = this.nodes.get(frame);
    // An edit sends pieces anew. One that has begun, or is about to, stays as it is.
    if (old) { if (old.at < c.currentTime + 0.01) return; old.n.onended = null; old.n.stop(); old.n.disconnect(); }
    const b = c.createBuffer(2, l.length, RATE);
    b.copyToChannel(l as Float32Array<ArrayBuffer>, 0); b.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
    const n = c.createBufferSource();
    n.buffer = b; n.connect(this.master!);
    if (at >= c.currentTime) n.start(at); else if (c.currentTime - at < b.duration) n.start(c.currentTime, c.currentTime - at); else { this.upTo = Math.max(this.upTo, at + b.duration); return; }
    this.nodes.set(frame, { n, at }); n.onended = () => { if (this.nodes.get(frame)?.n === n) this.nodes.delete(frame); };
    this.upTo = Math.max(this.upTo, at + b.duration);
    if (this.held && this.upTo - c.currentTime > 0.5) { this.held = false; void c.resume().catch(() => {}); }
  }

  private stopNodes() { if (this.held) { this.held = false; void this.ctx?.resume().catch(() => {}); } for (const { n } of this.nodes.values()) { n.onended = null; try { n.stop(); } catch { /* not started */ } n.disconnect(); } this.nodes.clear(); clearInterval(this.syncTimer); }
  private stop() { this.time = this.now(); this.playing = false; this.live = false; this.silent = false; this.playId++; this.stopNodes(); }

  pause() {
    if (!this.playing) return;
    this.stop();
    this.both({ type: 'pause', t: this.time });
    this.emit();
  }
  toggle() { if (this.playing) this.pause(); else this.play(); }

  async importFile(id: string, blob: Blob, name: string) { this.blobs.set(id, blob); try { const a = await this.remote.call<Asset>('import', [id, blob, name]); if (a.hasAudio) void this.sound.call('add', [id, blob]); return a; } catch (e) { this.blobs.delete(id); throw e; } }
  /** How loud a clip is, and what brings it to a loudness (engine/loud.ts). */
  loudness(id: string, to: number, tell?: (k: number) => void) { return this.sound.call<{ was: number; gain: number } | null>('loudness', [id, to], tell as never); }
  /** Lets go of a file that no project uses any more. */
  forget(id: string) { this.blobs.delete(id); this.light.delete(id); void this.sound.call('forget', [id]); return this.remote.call('forget', [id]); }
  /** Empties the engine before another project is opened. */
  clear() { this.pause(); this.duration = 0; this.came(); this.blobs.clear(); this.light.clear(); voiceFiles.clear(); void this.sound.call('clear'); return this.remote.call('clear'); }
  /** Hands a colour table or font to the engine; fonts are needed on the page too, to measure text. */
  async giveExtra(x: Extra, blob: Blob) { if (x.kind === 'font') await loadOwnFont(x.id, blob); await this.remote.call('extra', [x, blob]); if (x.kind === 'voice') { await this.sound.call('voice', [x.id, blob]); voiceFiles.set(x.id, await VoiceFile.open(blob)); } this.blobs.set(x.id, blob); }
  restore(a: Asset, blob: Blob) { this.blobs.set(a.id, blob); if (a.hasAudio) void this.sound.call('add', [a.id, blob]); return this.remote.call('restore', [a.id, blob, a.name, a]); }
  /** A stretch of a file's sound at 48 kHz, both sides. */
  sides(id: string, from: number, n: number) { return this.sound.call<{ l: Float32Array; r: Float32Array } | null>('sides', [id, from, n]); }
  /** A stretch of a file's sound for the speech worker. */
  piece(id: string, from: number, to: number) { return this.sound.call<{ x: Float32Array; rate: number; skip: number } | null>('piece', [id, from, to]); }
  /** Waveform, tempo and beats of a file. `progress` gets the waveform as far as it is known. */
  peaks<T>(a: Asset, progress: (v: Uint8Array) => void) { return this.sound.call<T>('peaks', [a.id, a.duration], progress as never); }

  /** Exports in a second engine, so the preview stays free and a crash cannot take the edit with it. */
  export(project: Project, o: ExportOptions, toDisk: boolean, progress: (v: { done: number; fps: number }) => void) {
    this.pause();
    let r!: Remote, job = 0, stop!: (e: Error) => void, over = false;
    const run = async () => {
      if (this.device?.tier !== 'high') await this.remote.call('rest');
      const cv = new OffscreenCanvas(16, 16);
      r.send({ type: 'init', canvas: cv, base: appBase(), role: 'export', device: this.device, without: without() }, [cv]);
      const used = new Set([...backPics(project), ...project.tracks.flatMap((t) => t.clips.map((c) => c.assetId))]);
      for (const a of project.assets) { const b = this.blobs.get(a.id); if (b && used.has(a.id)) await r.call('restore', [a.id, b, a.name, a]); }
      for (const x of project.files ?? []) { const b = this.blobs.get(x.id); if (b) await r.call('extra', [x, b]).catch(() => {}); }
      r.send({ type: 'project', project });
      const q = r.call<ExportResult>('export', [o, toDisk], progress as never);
      job = q.id;
      return q;
    };
    const once = () => {
      let heard = false; job = 0; const w = spawn(), stopped = new Promise<never>((_, no) => { stop = no; }); w.addEventListener('message', () => { heard = true; }, { once: true });
      const mine: Remote = new Remote(w, (m) => { if (m.type === 'needPcm') void decodePiece(mine, m); else if (m.type === 'fatal') stop(new Error(m.message)); }); r = mine;
      w.addEventListener('error', (e) => stop(Object.assign(new Error(e.message || 'The export stopped.'), { unborn: !heard && !e.message })));
      return Promise.race([run(), stopped]).finally(() => setTimeout(() => w.terminate(), 200));
    };
    // An engine that never got to say a word was not loaded, as when the connection drops for a moment: it gets a second start.
    const done = once().catch((e: Error & { unborn?: boolean }) => (e.unborn && !over ? once() : Promise.reject(e)));
    done.catch(() => {});
    return { done, cancel: () => { over = true; if (job) { void r.call('cancel', [job]); setTimeout(() => stop(new Error('cancelled')), 1500); } else stop(new Error('cancelled')); } };
  }
}
