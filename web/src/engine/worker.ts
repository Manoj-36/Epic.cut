/// <reference lib="webworker" />
// The engine. Everything heavy happens here, off the page's own thread: reading files, decoding,
// drawing, mixing sound, thumbnails, analysis and export. The page only sends the project and the playhead.
import { plain } from './hdr.ts';
import { frameAt } from './moving.ts';
import { type Clip, type Extra, type Project, backPics, clamp, clipEnd, mainTrack, projectDuration, sourceTime, spanFraction, speedAt } from '../core/model.ts';
import { FrameSource, Media, ReverseSource, type Shot, type Source, askPage, tune } from './media.ts';
import { Compositor, type Picture } from './compositor.ts';
import { type Device, EXPORT_LIMITS, LIMITS, guess, measureDraw, update } from './device.ts';
import { Proxies } from './proxy.ts';
import { calm, cover } from './hidden.ts';
import { CARE, shutter } from './smear.ts';
import { Mixer, RATE } from './mixer.ts';
import { Cutout } from './cutout.ts';
import { allFonts, onFonts, loadOwnFont } from './fonts.ts';
import { wantFont } from './morefonts.ts';
import { wantFonts } from './standins.ts';
import { readMatte } from './matte.ts';
import { needsPeople, readScene } from '../core/space.ts';
import { readSteady, steadyFiles } from '../core/steady.ts';
import { VoiceFile, voiceFiles } from './parts.ts';
import { coverOf } from '../core/cover.ts';
import { livecut } from '../core/wear.ts';
import { readCube } from '../core/grade.ts';
import { standIn } from './standin.ts';
import { exportProject } from './export.ts';
import { frameSize } from './sizes.ts';
import { makeDemo } from './demo.ts';
import { scanClip, studyVideo } from './study.ts';
import { type Spot, seenAt } from './seen.ts';
import type { Lesson } from '../core/learned.ts';
import { cutsIn } from './scenes.ts';
import type { FromWorker, ToWorker } from './protocol.ts';

declare const self: DedicatedWorkerGlobalScope;
const post = (m: FromWorker, tr: Transferable[] = []) => self.postMessage(m, tr);
let grumbled = -1e9;
/** Tells the page that drawing failed, but not sixty times a second. */
const grumble = (e: unknown) => { console.error(e); const n = performance.now(); if (n - grumbled > 15000) { grumbled = n; post({ type: 'note', key: 'draw', message: String((e as Error).message ?? e) }); } };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** When the last picture has jumped into Close-up box, in seconds. */
const STANDS = 0.6;

/** One open decoder and what it last showed. Two clips that follow each other without a gap share one. */
interface Entry { s: Source; m: Media; key: string; used: number; pic: Picture | null; shown: number }

export class Engine {
  comp!: Compositor;
  medias = new Map<string, Media>();
  project: Project | null = null;
  sources = new Map<string, Entry>();
  base = '';
  exporting = false;
  /** Paused and settled: use originals even where a light copy exists. */
  full = false;
  /** Scrubbing: small stand-in pictures are welcome while the exact one is on its way. */
  loose = false;
  private cutoutLoad: Promise<void> | null = null;
  private near = new Set<string>();

  /** Source time to show, held inside the file so transitions can borrow or freeze frames past a cut. */
  srcAt(c: Clip, t: number) {
    const m = this.medias.get(c.assetId!); if (c.effect === 'closeupbox' && c.effectAmount >= 0.5) t = Math.min(t, c.start + STANDS / (c.effectSpeed ?? 1)); // the picture in the box stands still
    return clamp(sourceTime(c, t), 0, Math.max(0, (m?.info.duration ?? 1e9) - 0.001));
  }
  /** The file to read for a clip: the light copy while things move, the original otherwise. */
  private view(m: Media) { return this.full || !m.proxy ? m : m.proxy; }

  source(c: Clip): Entry | null {
    const o = this.medias.get(c.assetId!);
    if (!o?.packets) return null;
    const m = this.view(o), back = c.reverse && !c.still, id = m === o && o.proxy ? `${c.id}#` : c.id, key = `${m.info.id}|${back}`;
    let e = this.sources.get(id);
    if (!e || e.key !== key || e.m !== m) {
      if (e) { this.sources.delete(id); this.release(e); }
      e = (back ? null : this.follow(c, key) ?? this.spare(key)) ?? { s: back ? new ReverseSource(m, tune.limits.reverse, this.exporting ? 2 : 3) : new FrameSource(m, tune.limits.ahead), m, key, used: 0, pic: null, shown: -1 };
      this.sources.set(id, e);
    }
    e.used = performance.now();
    return e;
  }
  /** A cut inside one take needs no second decoder: the one already running simply carries on. */
  private follow(c: Clip, key: string): Entry | null {
    if (c.trans || !this.project) return null;
    for (const tk of this.project.tracks) {
      const i = tk.clips.indexOf(c), p = tk.clips[i - 1];
      if (i <= 0 || p.assetId !== c.assetId || p.reverse || Math.abs(clipEnd(p) - c.start) > 1e-3) continue;
      const e = this.sources.get(p.id);
      return e && e.key === key && Math.abs(sourceTime(p, clipEnd(p) - 1e-6) - sourceTime(c, c.start)) < 0.05 ? e : null;
    }
    return null;
  }
  /** Reuses a decoder of the same file that no visible clip needs any more. */
  private spare(key: string): Entry | null {
    for (const [id, e] of this.sources) if (e.key === key && !this.near.has(id.replace('#', '')) && !this.shared(e, id)) { this.sources.delete(id); return e; }
    return null;
  }
  private shared(e: Entry, id: string) { for (const [k, x] of this.sources) if (x === e && k !== id) return true; return false; }
  private release(e: Entry) { for (const x of this.sources.values()) if (x === e) return; e.s.close(); }

  late = 0;
  pics = (c: Clip, t: number): Picture | null => {
    if (!c.assetId) return standIn(c);
    const m = this.medias.get(c.assetId);
    if (!m) return null;
    if (m.info.kind === 'image') { m.used = performance.now(); if (!m.image) { void m.picture()?.then(() => { if (!playing) void still(); }); return this.held(m); } return this.photo(m, t - c.start); }
    const e = this.source(c);
    if (!e) return null;
    const st = this.srcAt(c, t);
    e.s.want(st);
    let b: Shot | null = e.s.best(st);
    if (this.loose) b = this.stand(e, b, st);
    if (e.s.late(st)) this.late++;
    // Nothing decoded yet: keep showing the texture from last time rather than a black flash.
    if (!b) { if (e.pic) e.pic.img = null; return e.pic; }
    const p = (e.pic ??= { img: null, w: 0, h: 0, rotation: 0, key: '' });
    const to = this.loose ? null : this.rushTo(c, t, st);
    p.more = to === null ? undefined : e.s.between(st, to, CARE[this.comp.care].pictures);
    p.next = this.loose || p.more?.length ? undefined : this.tween(c, t, st, e, b);
    p.img = b.img; p.key = b.key; p.rotation = m.info.rotation; p.at = e.shown = b.ts;
    if (b.img instanceof ImageBitmap) { p.w = b.img.width; p.h = b.img.height; } else { p.w = b.img.displayWidth; p.h = b.img.displayHeight; }
    return p;
  };
  /** Sped-up footage with motion blur shows every picture that went by while the shutter was open. Up to which one, or null.
   *  While playing, footage at its own pace goes without: that would cost a second picture for every one shown and hardly be seen. */
  private rushTo(c: Clip, t: number, st: number): number | null {
    if (!c.motion || !this.project || c.still) return null;
    const fps = this.medias.get(c.assetId!)?.info.fps || 30, d = speedAt(c, clamp(t - c.start, 0, c.dur)) * shutter(c.motion, this.project.fps);
    return d * fps < (this.comp.care === 2 ? 1.2 : 2.2) ? null : c.reverse ? Math.max(0, st - d) : st + d;
  }
  /** Slowed footage that should run smoothly: the next filmed picture, and how far on the way to it this moment lies. */
  private tween(c: Clip, t: number, st: number, e: Entry, b: Shot): Picture['next'] {
    if (!slowed(c, t, e.m.info.fps, this.project?.fps ?? 30) || (this.comp.care === 0 && playing)) return undefined;
    const n = e.s.after(st), gap = n ? n.ts - b.ts : 0; if (!n || gap < 1e-4 || gap > 0.25) return undefined;
    const k = Math.round(clamp((st - b.ts) / gap, 0, 1) * 64) / 64; return k > 0 && k < 1 ? { img: n.img, key: n.key, k, way: c.slowmo === 'flow' } : undefined;
  }
  private photos = new WeakMap<Media, Picture>();
  private photo(m: Media, t: number) {
    // A moving picture gives a new object each time: two clips of it can stand at different places.
    if (m.moving) { const k = frameAt(m.moving, t), i = m.moving.frames[k], p = { img: i, w: i.width, h: i.height, rotation: 0, key: `image${m.info.id}-${k}` }; this.photos.set(m, p); return p; }
    const i = m.image!, p: Picture = this.photos.get(m) ?? { img: i, w: i.width, h: i.height, rotation: 0, key: `image${m.info.id}` }; p.img = i; this.photos.set(m, p); return p;
  }
  private held(m: Media) { const p = this.photos.get(m); if (p) p.img = null; return p ?? null; }

  private spot: Shot = { img: null as never, key: '', ts: 0 };
  /** While scrubbing: whichever is closest of the decoded picture, a small kept one, and what is already on screen. */
  private stand(e: Entry, b: Shot | null, st: number): Shot | null {
    const near = e.m.strip.near(st), half = 0.5 / (e.m.info.fps || 30);
    let d = e.pic && e.shown >= 0 ? Math.abs(e.shown - st) - half : Infinity, out: Shot | null = null;
    if (b && Math.abs(b.ts - st) <= Math.min(d, 1e9)) { d = Math.abs(b.ts - st); out = b; }
    if (near && Math.abs(near.ts - st) < d - half) { const s = this.spot; s.img = near.img; s.ts = near.ts; s.key = `s${e.m.info.id}:${near.ts}`; out = s; }
    return out;
  }
  /** True when drawing now would bring some clip closer to its right picture. */
  closer(p: Project, t: number) { for (const c of this.visible(p, t)) { const e = this.source(c); if (e) { const st = this.srcAt(c, t); if (this.stand(e, e.s.best(st), st)) return true; } } return false; }

  private seen: Clip[] = [];
  /** Clips with a file whose picture is on screen at t, counting both sides of a transition and leaving out what lies hidden. */
  visible(p: Project, t: number): Clip[] {
    const out = this.seen, top = cover(p, t)?.c; out.length = 0;
    let on = !top;
    for (const tk of p.tracks) {
      if (tk.kind === 'audio' || tk.hidden || (top && tk.kind === 'main')) continue;
      for (let i = 0; i < tk.clips.length; i++) {
        const c = tk.clips[i];
        if (c === top) on = true;
        if (!on || (c.kind !== 'video' && c.kind !== 'image') || c.off) continue;
        const nx = tk.kind === 'main' ? tk.clips[i + 1]?.trans : null;
        const a = c.start - (tk.kind === 'main' && c.trans ? c.trans.dur / 2 : 0), b = clipEnd(c) + (nx ? nx.dur / 2 : 0);
        if (t >= a - 1e-6 && t < b) out.push(c);
      }
    }
    return out;
  }

  /** Opens decoders for clips about to start, and closes those left behind. */
  warm(p: Project, t: number, moving: boolean) {
    const near = this.near; near.clear();
    for (const c of this.visible(p, t)) near.add(c.id);
    const busyWith = near.size;
    if (moving) for (const tk of p.tracks) if (tk.kind !== 'audio' && !tk.hidden) for (const c of tk.clips) {
      if (c.start > t + 2) break;
      if ((c.kind !== 'video' && c.kind !== 'image') || c.off || near.has(c.id)) continue;
      const at = c.start - (c.trans ? c.trans.dur / 2 : 0);
      if (at <= t || at > t + 1.3) continue;
      const m = this.medias.get(c.assetId!);
      if (c.kind === 'image') { void m?.picture(); near.add(c.id); continue; }
      if (busyWith && near.size >= tune.limits.decoders && !this.sources.has(c.id)) continue;
      near.add(c.id);
      const e = this.source(c);
      if (e && !this.shared(e, c.id)) e.s.want(this.srcAt(c, at));
    }
    const top = moving ? cover(p, t) : null;
    // What a full picture hides comes back when that ends: have it ready by then.
    if (top && top.until < t + 1.3) for (const c of this.visible(p, top.until + 1e-3)) if (!near.has(c.id)) { near.add(c.id); if (c.kind === 'image') void this.medias.get(c.assetId!)?.picture(); else this.source(c)?.s.want(this.srcAt(c, top.until)); }
    if (this.sources.size > near.size) {
      const keep = moving ? 0 : Math.max(0, tune.limits.decoders - near.size);
      const spare = [...this.sources].filter(([id]) => !near.has(id.replace('#', '')) || (id.endsWith('#') && !this.full)).sort((a, b) => b[1].used - a[1].used);
      for (const [id, e] of spare.slice(keep)) { this.sources.delete(id); this.release(e); }
    }
    this.roomForPhotos();
  }
  /** Closes the photos not seen for longest when they take more memory than this device should give them. */
  private roomForPhotos() {
    let sum = 0;
    for (const m of this.medias.values()) sum += m.held;
    while (sum > tune.limits.images * 2 ** 20) {
      let old: Media | null = null; const now = performance.now();
      for (const m of this.medias.values()) if (m.image && m.used < now - 1500 && (!old || m.used < old.used)) old = m;
      if (!old) return;
      sum -= old.held; old.dropImage();
    }
  }

  /** `sure`: the picture is read, not only looked at, so everything belongs in it however busy the person is. */
  async exact(p: Project, t: number, stop?: () => boolean, sure = false, W = 0, H = 0) {
    if (W) { this.comp.W = W; this.comp.H = H; } // copies of earlier moments are taken as finely as the picture they are for
    for (const k of p.tracks) if (k.clips.some((c) => needsPeople(c) || livecut(c))) { await this.needCutout(); break; }
    for (const id of backPics(p)) await this.medias.get(id)?.picture();
    // After a jump the copies an effect leaves behind are made up for, the oldest first. Not under a moving finger.
    if (sure || this.exporting || performance.now() - touched > 200) for (const c of [...this.visible(p, t)]) for (const m of this.comp.owes(c, t)) { await this.close(c, m, stop); if (stop?.()) break; this.comp.remember(p, c, m + 1e-4, this.pics); }
    await Promise.all(this.visible(p, t).map((c) => (c.kind === 'image' ? this.medias.get(c.assetId!)?.picture() : this.close(c, t, stop))));
  }
  private async close(c: Clip, t: number, stop?: () => boolean) {
    const e = this.source(c), st = this.srcAt(c, t), to = this.rushTo(c, t, st);
    await e?.s.exact(st, stop);
    if (to !== null && this.comp.care === 2) await e?.s.ahead(to, stop);
    else if (e && slowed(c, t, e.m.info.fps, this.project?.fps ?? 30) && !c.reverse) await e.s.ahead((e.s.best(st)?.ts ?? st) + 0.9 / (e.m.info.fps || 30), stop);
  }
  last = ''; // what the canvas shows, empty when that is not known
  private lastOf: Project | null = null;
  /** True when the frame at t would come out exactly like the last one: nothing moves and no video has a new picture. */
  same(p: Project, t: number, q: number): boolean {
    const still = calm(p, t, cover(p, t)?.c ?? null);
    const late = this.late;
    let k = still ? `${q}|${this.comp.fontEpoch}` : '';
    if (still) for (const c of still) {
      k += `|${c.id}`;
      if (c.kind === 'video' || c.kind === 'image') { const x = this.pics(c, t); if (!x) { k = ''; break; } k += x.key; if (x.next) k += `>${x.next.key}@${x.next.k}`; }
    }
    const r = !!k && k === this.last && p === this.lastOf;
    this.last = k; this.lastOf = p;
    if (!r) this.late = late; // drawing asks again
    return r;
  }
  poke() { for (const e of this.sources.values()) e.s.poke(); }
  /** While scrubbing, decoders leave small copies of what they pass. */
  trail(on: boolean) { for (const e of this.sources.values()) if (e.s instanceof FrameSource) e.s.trail = on && !e.m.info.id.startsWith('light-') && e.m.gop > 0.7; }

  needCutout() {
    return (this.cutoutLoad ??= Cutout.load(this.comp.gl, new URL('models/people.bin', this.base).href).then((c) => { this.comp.cutout = c; }, (e) => post({ type: 'note', key: 'cutout', message: String(e.message ?? e) })));
  }
  /** The graphics chip was reset (common on phones after a while in the background): everything on it is gone. */
  restored() { this.cutoutLoad = null; this.comp.cutout = null; }

  async add(id: string, blob: Blob, name: string, known?: Media['info']) {
    const m = await Media.open(blob, name, id, known);
    this.medias.get(id)?.close();
    this.medias.set(id, m);
    return m.info;
  }
  /** Closes every decoder and picture. The next drawing opens what it needs again. */
  rest() {
    for (const [k, e] of this.sources) { this.sources.delete(k); this.release(e); }
    for (const m of this.medias.values()) m.rest();
    this.comp.rest(); this.last = '';
  }
  forget(id: string) {
    const m = this.medias.get(id);
    if (!m) return;
    for (const [k, e] of this.sources) if (e.m === m || e.m === m.proxy) { this.sources.delete(k); this.release(e); }
    m.audioReader?.close(); m.close(); this.medias.delete(id);
  }
}

/** Whether a clip asks for pictures in between, and runs slowly enough here to need them. */
const slowed = (c: Clip, t: number, fps: number, out: number) => !!c.slowmo && !c.still && speedAt(c, clamp(t - c.start, 0, c.dur)) * (fps || 30) < out * 0.97;

const eng = new Engine();
let device: Device = guess();
tune.limits = LIMITS[device.tier];
let fixed = false; // ?without=learning: stays with the first guess and at full size, to look at what a fast computer shows on a slow one
const learn = (o: Partial<Device>) => { if (fixed) return; const was = device.tier; device = update(device, o); if (!eng.exporting) tune.limits = LIMITS[device.tier]; if (eng.comp) { eng.comp.blurMax = tune.limits.blur; eng.comp.room = tune.limits.textures; } post({ type: 'device', device }); if (was !== device.tier && !playing) void still(); };
let view = { w: 540, h: 960 };
let now = 0;
let playing = 0; // id of the current play request, 0 when paused
let clock = { t: 0, at: 0 };
let hidden = false, tight = false;
let touched = 0; // when the person last did something that moved the picture
const wall = () => performance.timeOrigin + performance.now();
const raf = (f: () => void) => (typeof self.requestAnimationFrame === 'function' ? self.requestAnimationFrame(f) : setTimeout(f, 1000 / 60));
const frame = () => new Promise<void>((r) => { let k = false; const f = () => { if (!k) { k = true; r(); } }; raf(f); setTimeout(f, 50); });
const proxies = new Proxies(() => !playing && !busy && !thumbing && !hidden && !tight && !eng.exporting && performance.now() - touched > 2500, () => device, (asset, done) => { post({ type: 'proxy', asset, done }); if (done === 1 && !playing) void still(); });

/** Size of the canvas on screen. It stays the same while playing; a slow device draws smaller and stretches the result. */
const outSize = (p: Project): [number, number] => {
  // Point for point as large as its place on the screen: one row more or less would soften the whole picture.
  const top = Math.min(1, tune.limits.side / Math.min(p.width, p.height)), fits = Math.abs(view.w * p.height - view.h * p.width) <= 2 * Math.max(p.width, p.height); if (fits && view.w <= p.width * top + 1) return [Math.max(2, view.w), Math.max(2, view.h)];
  const s = Math.min(top, view.w / p.width, view.h / p.height); return [Math.max(2, Math.round(p.width * s)), Math.max(2, Math.round(p.height * s))];
};
const draw = (t: number, q = 1, keep = true, quick = !!playing) => { eng.comp.posed = !quick; eng.comp.lightly = !eng.exporting && (device.tier === 'low' || (quick && device.tier !== 'high')); eng.comp.care = !quick && q === 1 && !eng.loose ? 2 : device.tier === 'low' || q < 0.95 ? 0 : 1; eng.comp.rough = quick && q < 0.95; eng.comp.fine = eng.comp.rough ? 8 : eng.comp.care === 2 || device.tier === 'high' ? 1.03 : device.tier === 'mid' ? 1.25 : 2.5; const p = eng.project!, [w, h] = outSize(p); return eng.comp.render(p, t, eng.pics, q === 1 ? w : Math.max(2, Math.round((w * q) / 2) * 2), q === 1 ? h : Math.max(2, Math.round((h * q) / 2) * 2), w, h, keep); };

// ---- paused and scrubbing ----
let busy = false, again = false;
const still = async () => {
  if (eng.exporting) return; // nobody sees it, and it would pull the decoder away from the picture being written
  if (hidden) { again = false; return; }
  if (busy) { again = true; eng.poke(); return; }
  busy = true;
  try {
    let drawnAt = 0;
    do {
      again = false;
      const p = eng.project;
      if (!p || playing) break;
      const t = Math.min(now, Math.max(0, projectDuration(p) - 1e-4)), stop = () => again || !!playing;
      const dragging = performance.now() - touched < 250;
      eng.full = false;
      eng.warm(p, t, false);
      eng.trail(dragging);
      let ready = false;
      eng.comp.care = 2;
      const job = eng.exact(p, t, stop).then(() => { ready = true; }, (e) => { ready = true; console.warn('seek', e); });
      // Until the exact picture is there, show whatever comes closest: something under the finger within a frame or two.
      await Promise.race([job, sleep(4)]);
      while (!ready || stop()) {
        if (playing) break;
        const n = performance.now();
        // A finger that moves wants something new at once. After a single jump, drawing every picture on the way would only slow down the decoding.
        if (n - drawnAt > (n - touched < 120 ? 30 : 160) && eng.comp.free && eng.project && eng.closer(p, t)) { drawnAt = n; eng.loose = true; try { draw(t, dragging ? pace.q : 1); post({ type: 'shown' }); } finally { eng.loose = false; } }
        if (stop()) break;
        await Promise.race([job, frame()]);
      }
      if (playing) break;
      if (again) { await Promise.race([job, frame()]); continue; }
      const some = p.tracks.some((k) => k.clips.length > 0), light = eng.visible(p, t).some((c) => eng.medias.get(c.assetId!)?.proxy);
      draw(t); drawnAt = performance.now(); if (light) post({ type: 'shown' });
      if (dragging && eng.visible(p, t).some((c) => eng.comp.owes(c, t).length)) { await sleep(260); if (playing) break; again = true; continue; }
      if (!light) { post({ type: 'drawn', t, some }); }
      else {
        // Playing and dragging use the light copy. Once the finger rests, bring in the original.
        for (let i = 0; i < 6 && !stop(); i++) await sleep(25);
        if (stop()) continue;
        eng.full = true;
        await eng.exact(p, t, stop);
        if (!stop()) { draw(t); post({ type: 'drawn', t, some }); }
        eng.full = false;
      }
    } while (again && !playing);
  } catch (e) { grumble(e); } finally { eng.full = false; busy = false; if (again && !playing) { again = false; void still(); } else if (!playing) void thumbs(); }
};

// Compiles the shaders this project uses one at a time between other work, so no first use hitches.
let compiling = false;
const compile = () => {
  if (compiling) return;
  compiling = true;
  const step = () => { const now = !busy && !eng.exporting && (!playing || eng.comp.eager); if (now && !eng.comp.warm(eng.project)) { compiling = false; return; } setTimeout(step, playing || !now ? 60 : 12); };
  setTimeout(step, 60);
};



// ---- playing ----
let running = false; // false until the page's audio clock has started
const clockNow = () => (running ? clock.t + (wall() - clock.at) / 1000 : clock.t);
/** Follows the page's sound clock. Small differences are taken up slowly, so motion stays even; big ones at once. */
const sync = (t: number, at: number) => {
  const err = t + (wall() - at) / 1000 - clockNow();
  if (!running || Math.abs(err) > 0.06) clock = { t, at }; else clock.t += err * 0.25;
  running = true;
};

/** Picture size while playing. Drops in proportion to the pictures lost, goes back when that did not help because the
 *  delay lies elsewhere, and returns only after a calm
 *  stretch that grows each time going back up turned out too much, so it does not swing back and forth. */
const pace = {
  q: 1, due: 0, missed: 0, calm: 0, wait: 3, upAt: -1e9, checked: 0,
  from: null as { q: number; got: number } | null, vain: 0, rest: 0, // before the last drop, drops that brought nothing, no drops until
  start() { this.due = this.missed = 0; this.calm = 0; this.checked = performance.now(); },
  /** `step`: how many project frames went by since the last picture. Every one more than one was lost. */
  tick(step: number, n: number) {
    if (fixed) return;
    this.due += step; this.missed += step - 1;
    const ms = n - this.checked, got = 1 - this.missed / Math.max(1, this.due), was = this.q;
    if (ms < (got < 0.6 ? 250 : 500) || this.due < 6) return;
    this.checked = n; this.due = this.missed = 0;
    if (got < 0.88) {
      this.calm = 0;
      if (n < this.rest) return;
      if (n - this.upAt < 4000) this.wait = Math.min(60, this.wait * 2);
      // The work grows with the number of pixels, so each side shrinks by the root of what is missing.
      if (this.from && got < this.from.got * 1.05) { if (++this.vain > 2) { this.q = Math.max(this.q, this.from.q * 0.75); this.rest = n + 8000; this.from = null; this.vain = 0; } } else { this.from = { q: this.q, got }; this.vain = 0; }
      if (n >= this.rest) this.q = Math.max(tune.limits.rough, this.q * clamp(Math.sqrt(got), 0.6, 0.92));
    } else {
      this.from = null; this.vain = 0;
      if (got > 0.97) { this.calm += ms / 1000; if (this.calm > this.wait && this.q < 1) { this.q = Math.min(1, this.q * 1.18); this.calm = 0; this.upAt = n; } } else this.calm = 0;
    }
    if (was !== this.q) eng.comp.blurMax = tune.limits.blur * Math.max(0.6, this.q);
  },
};

const play = async (t: number, id: number) => {
  playing = id; tune.quick = true; running = false; now = t; clock = { t, at: wall() };
  const p = eng.project!;
  eng.poke();
  while (busy) { await sleep(3); if (playing !== id) return; }
  eng.full = false;
  eng.trail(false); eng.comp.care = 1;
  eng.warm(p, t, true);
  await Promise.race([eng.exact(p, t, () => playing !== id), sleep(1200)]);
  if (playing !== id) return;
  draw(t, pace.q);
  post({ type: 'primed', id });
  let since = performance.now(), frames = 0, skipped = 0, shown = -1;
  eng.late = 0; eng.last = '';
  pace.start();
  const step = () => {
    if (playing !== id || !eng.project) return;
    const a = performance.now();
    if (running && !hidden) try {
      const q = eng.project, T = Math.max(t, clockNow()), end = projectDuration(q);
      now = Math.min(T, end);
      if (T >= end) { playing = 0; tune.quick = false; now = end; post({ type: 'ended' }); void still(); return; }
      // Draw once per picture of the project, at the very moments the export uses. Drawing more often only heats the phone.
      const k = Math.floor(T * q.fps + 1e-4);
      if (k !== shown && eng.comp.free) {
        const jump = shown < 0 || k < shown ? 1 : k - shown;
        shown = k;
        const at = (k + 0.02) / q.fps;
        eng.warm(q, at, true);
        if (!eng.same(q, at, pace.q)) draw(at, pace.q, false);
        frames++; skipped += jump - 1;
        pace.tick(jump, a);
        if (a - since > 1000) {
          post({ type: 'stats', stats: { fps: (frames * 1000) / (a - since), late: skipped + eng.late, frames, scale: pace.q } });
          frames = skipped = 0; since = a; eng.late = 0;
        }
      }
    } catch (e) { grumble(e); }
    raf(step);
  };
  raf(step);
};

/** What decoding showed about this device, passed on when it changes the picture. */
const learnSpeed = () => {
  let best = 0;
  for (const m of eng.medias.values()) if (m.speed && m.info.codec === 'avc') best = Math.max(best, (m.speed * m.info.width * m.info.height) / 2073600);
  if (best && (!device.decode || best > device.decode * 1.3 || best < device.decode * 0.6)) learn({ decode: Math.round(best) });
};

// ---- thumbnails ----
let wanted: { asset: string; step: number; i: number }[] = [];
let thumbing = false;
const thumbs = async () => {
  if (thumbing || playing || busy || hidden || eng.exporting) return;
  thumbing = true;
  let src: FrameSource | null = null, open: Media | null = null;
  const stop = () => !!playing || busy || hidden;
  try {
    while (wanted.length && !stop()) {
      const { asset, step, i } = wanted.shift()!;
      const m = eng.medias.get(asset);
      if (!m) continue;
      const H = tune.limits.thumb;
      if (m.info.kind === 'image') { await m.picture(); if (!m.image) continue; const img = await createImageBitmap(m.image, { resizeHeight: H, resizeWidth: Math.max(1, Math.round((m.image.width / m.image.height) * H)) }); post({ type: 'thumb', asset, step, i, img }, [img]); continue; }
      if (!m.packets) continue;
      const from = m.proxy ?? m;
      if (open !== from) { src?.close(); src = new FrameSource(from, 1); open = from; }
      let t = Math.min(i * step, Math.max(0, m.info.duration - 0.05));
      // Zoomed out, the nearest keyframe says the same and costs one picture instead of hundreds.
      if (from === m && step > 0.8 && (await m.measure()) > 0.5) { const k = await m.packets.getKeyPacket(t + m.base, { metadataOnly: true }); if (k && t - (k.timestamp - m.base) < Math.max(step, m.gop) * 0.75) t = Math.max(0, k.timestamp - m.base); }
      await src!.exact(t, stop);
      const b = src!.best(t);
      if (stop()) { wanted.unshift({ asset, step, i }); break; }
      if (!b) continue;
      const turned = m.info.rotation % 180 !== 0, w = Math.max(1, Math.round((m.info.width / m.info.height) * H));
      const cv = new OffscreenCanvas(w, H), x = cv.getContext('2d')!;
      x.translate(w / 2, H / 2); x.rotate((m.info.rotation * Math.PI) / 180);
      x.drawImage(b.img, turned ? -H / 2 : -w / 2, turned ? -w / 2 : -H / 2, turned ? H : w, turned ? w : H);
      const img = cv.transferToImageBitmap();
      post({ type: 'thumb', asset, step, i, img }, [img]);
    }
  } catch (e) { console.warn('thumbs', e); } finally { src?.close(); thumbing = false; learnSpeed(); if (wanted.length && !stop()) void thumbs(); }
};

/** Runs a one-off drawing job when the preview is not drawing, so the two never pull the decoders apart. */
const alone = async <T>(f: () => Promise<T>): Promise<T> => {
  while (busy) await sleep(4);
  busy = true; eng.full = true; eng.comp.care = 2; eng.comp.posed = true; eng.comp.lightly = false;
  try { return await f(); } finally { eng.full = false; busy = false; if (again) void still(); else if (!playing) void thumbs(); }
};

const stillAt = async (t: number, height: number) => {
  const p = eng.project!, [w, h] = frameSize(p.width, p.height, height), at = Math.min(t, Math.max(0, projectDuration(p) - 1e-4));
  await eng.exact(p, at, undefined, false, w, h);
  eng.comp.render(p, at, eng.pics, w, h, 0, 0);
  const c = new OffscreenCanvas(w, h); c.getContext('2d')!.putImageData(new ImageData(eng.comp.read(w, h), w, h), 0, 0);
  return c.convertToBlob({ type: height > 400 ? 'image/png' : 'image/jpeg', quality: 0.8 });
};

/**
 * The picture a project is known by: where the person left it, or, when that is black, white or empty there, the best
 * of a few early moments. Judged on tiny pictures, drawn once at a size that fills a phone.
 */
const coverStill = async () => {
  const p = eng.project!, all = projectDuration(p), draw = async (t: number, side: number) => { const [w, h] = frameSize(p.width, p.height, side); await eng.exact(p, t, undefined, false, w, h); eng.comp.render(p, t, eng.pics, w, h, 0, 0); return { w, h, d: eng.comp.read(w, h) }; };
  const own = coverOf(p); if (own) { const [w, h] = frameSize(p.width, p.height, 720); await eng.exact(own.p, own.t, undefined, false, w, h); eng.comp.render(own.p, own.t, eng.pics, w, h, 0, 0); const c = new OffscreenCanvas(w, h); c.getContext('2d')!.putImageData(new ImageData(eng.comp.read(w, h), w, h), 0, 0); return c.convertToBlob({ type: 'image/jpeg', quality: 0.82 }); }
  let best = 0, top = -1;
  for (const t of [Math.min(now, all - 0.05), all * 0.08, all * 0.2, all * 0.35, all * 0.55].map((x) => Math.max(0, x))) {
    const { d } = await draw(t, 72); let sum = 0, two = 0, n = 0; for (let i = 0; i < d.length; i += 16) { const y = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; sum += y; two += y * y; n++; }
    const mean = sum / n, mark = Math.min(Math.sqrt(Math.max(0, two / n - mean * mean)), 40) + Math.min(mean, 60) - Math.max(0, mean - 215); // contrast, and light without glare
    if (mark > top + 8) { top = mark; best = t; } if (top > 62) break;
  }
  const { w, h, d } = await draw(best, 720), c = new OffscreenCanvas(w, h); c.getContext('2d')!.putImageData(new ImageData(d, w, h), 0, 0);
  return c.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
};

// ---- calls with an answer ----
const cancels = new Set<number>();
const calls: Record<string, (id: number, ...a: never[]) => Promise<unknown>> = {
  import: async (_id, aid: string, blob: Blob, name: string) => { const i = await eng.add(aid, blob, name); void eng.medias.get(aid)?.measure().then(() => proxies.consider(eng.medias.get(aid)!)); return i; },
  restore: async (_id, aid: string, blob: Blob, name: string, info: Media['info']) => { await eng.add(aid, blob, name, info); if (!eng.exporting) { void still(); void eng.medias.get(aid)?.measure().then(() => proxies.consider(eng.medias.get(aid)!)); } return true; },
  /** A colour table or a font from the device. */
  extra: async (_id, x: Extra, b: Blob) => { if (x.kind === 'lut' && b.size > 9e7) throw new Error('This file is too big for a color table.'); if (x.kind === 'lut') eng.comp.tables.set(x.id, readCube(await b.text())); else if (x.kind === 'matte') eng.comp.mattes.set(x.id, await readMatte(b)); else if (x.kind === 'voice') voiceFiles.set(x.id, await VoiceFile.open(b)); else if (x.kind === 'steady') steadyFiles.set(x.id, readSteady(await b.text())); else if (x.kind === 'scene') eng.comp.scenes.set(x.id, readScene(await b.text())); else { await loadOwnFont(x.id, b); eng.comp.fontEpoch++; } if (!playing && !eng.exporting) void still(); return true; },
  forget: async (_id, aid: string) => { const m = eng.medias.get(aid); eng.forget(aid); if (m) await proxies.drop(m); return true; },
  /** Lets go of every file, when another project is opened. Light copies on disk stay. */
  clear: async () => { eng.project = null; voiceFiles.clear(); for (const id of [...eng.medias.keys()]) eng.forget(id); wanted = []; return true; },
  /** One upright picture from a file, for the pickers' tiles and the auto tools. */
  frame: async (_id, aid: string, t: number, side: number) => {
    const m = eng.medias.get(aid);
    if (!m) return null;
    if (m.info.kind === 'image') await m.picture(); else if (!m.packets) return null;
    const k = Math.min(1, side / Math.min(m.info.width, m.info.height)), w = Math.max(1, Math.round(m.info.width * k)), h = Math.max(1, Math.round(m.info.height * k));
    const cv = new OffscreenCanvas(w, h), x = cv.getContext('2d')!, src = m.image ? null : new FrameSource(m, 1);
    try {
      await src?.exact(Math.min(t, Math.max(0, m.info.duration - 0.05)));
      const got = m.image ?? src?.best(t)?.img, img = got instanceof VideoFrame ? plain(got) : got;
      if (!img) return null;
      const r = m.info.rotation, turned = r % 180 !== 0, W = turned ? h : w, H = turned ? w : h;
      x.translate(w / 2, h / 2); x.rotate((r * Math.PI) / 180); x.drawImage(img, -W / 2, -H / 2, W, H);
      return cv.transferToImageBitmap();
    } finally { src?.close(); }
  },
  /** The same as a small JPEG. Packing it here keeps the page free. */
  poster: async (id, aid: string, t: number, side: number) => {
    const b = (await calls.frame(id, ...([aid, t, side] as never[]))) as ImageBitmap | null;
    if (!b) return null;
    const cv = new OffscreenCanvas(b.width, b.height); cv.getContext('2d')!.drawImage(b, 0, 0); b.close();
    return cv.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
  },
  /** A still of any moment and size: PNG when large, JPEG when small. The picture on screen is not touched. */
  snapshot: (_id, t: number, height: number) => alone(() => stillAt(t, height)),
  /** What is filmed at a moment, without the words over it. */
  bare: (_id, t: number, side: number) => alone(async () => {
    const q = eng.project!, p = { ...q, tracks: q.tracks.filter((x) => x.kind !== 'text') }, k = side / Math.max(p.width, p.height), w = Math.max(2, Math.round(p.width * k)), h = Math.max(2, Math.round(p.height * k));
    await eng.exact(p, t, undefined, false, w, h); eng.comp.render(p, t, eng.pics, w, h, 0, 0); return { data: new Uint8ClampedArray(eng.comp.read(w, h)), width: w, height: h };
  }),
  /** The cover as it will be, as large as asked. */
  coverAs: (_id, height: number) => alone(async () => { const p = eng.project!, own = coverOf(p) ?? { p, t: 0 }, [w, h] = frameSize(p.width, p.height, height); await eng.exact(own.p, own.t, undefined, false, w, h); eng.comp.render(own.p, own.t, eng.pics, w, h, 0, 0); const c = new OffscreenCanvas(w, h); c.getContext('2d')!.putImageData(new ImageData(eng.comp.read(w, h), w, h), 0, 0); return c.convertToBlob({ type: height > 400 ? 'image/png' : 'image/jpeg', quality: 0.85 }); }),
  /** Small JPEG of the moment the playhead is at, for the project list. */
  cover: () => alone(coverStill),
  /** The picture at a moment as RGBA, for tests and for the colour picker. */
  pixels: (_id, t: number, w: number, h: number, asPreview = false) => alone(async () => {
    const p = eng.project!; eng.full = !asPreview;
    await eng.exact(p, t, undefined, true, w, h);
    eng.comp.render(p, t, eng.pics, w, h, 0, 0);
    return eng.comp.read(w, h);
  }),
  /** Makes a light copy even if this device could do without. */
  lighten: async (_id, aid: string) => { const m = eng.medias.get(aid); if (m) void proxies.consider(m, true); return !!m; },
  /** Before an export: a phone's memory goes to the engine that writes the file. */
  rest: async () => { while (busy) await sleep(4); if (!playing) eng.rest(); return true; },
  /** For tests: what is open and how much of it. */
  inside: async () => ({ device, textures: Math.round(eng.comp.held), limits: tune.limits, scale: pace.q, sources: eng.sources.size, proxies: [...eng.medias.values()].filter((m) => m.proxy).map((m) => m.info.id), medias: [...eng.medias.values()].map((m) => ({ id: m.info.id, gop: m.gop, speed: Math.round(m.speed), lag: m.lag, base: m.base, first: m.first })) }),
  /** For tests: draws n frames of the project from t on as playing does, at size q, each as soon as its pictures are there. Says how many were drawn. */
  steps: (_id, t: number, n: number, q: number) => alone(async () => {
    const p = eng.project!, px = new Uint8Array(4), gl = eng.comp.gl; let drawn = 0;
    eng.full = false; eng.last = '';
    for (let i = 0; i < n; i++) {
      const at = t + (i + 0.02) / p.fps;
      eng.comp.care = device.tier === 'low' ? 0 : 1; eng.warm(p, at, true); await eng.exact(p, at);
      if (eng.same(p, at, q)) continue;
      draw(at, q, false, true); drawn++;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    }
    return drawn;
  }),
  /** For tests: throws the graphics context away and brings it back, as phones do. */
  loseContext: async () => { const x = eng.comp.gl.getExtension('WEBGL_lose_context'); x?.loseContext(); await sleep(150); x?.restoreContext(); await sleep(150); return !!x; },
  mixdown: async (_id, t: number, dur: number) => {
    const m = new Mixer((a) => eng.medias.get(a)?.audioReader ?? null), n = Math.round(dur * RATE), L = new Float32Array(n), R = new Float32Array(n), f0 = Math.round(t * RATE), BLOCK = 9600;
    for (let o = 0; o < n; o += BLOCK) { const k = Math.min(BLOCK, n - o); await m.prepare(eng.project!, (f0 + o) / RATE, k / RATE); const [l, r] = m.mix(eng.project!, f0 + o, k); L.set(l, o); R.set(r, o); }
    return { l: L, r: R };
  },
  export: async (id, o: never, toDisk: never) => { eng.exporting = true; return exportProject(eng, o, toDisk, (v) => self.postMessage({ type: 'progress', id, value: v }), () => cancels.has(id)); },
  cancel: async (_id, other: number) => { cancels.add(other); return true; },
  demo: async (id) => makeDemo((v) => self.postMessage({ type: 'progress', id, value: v }), device.tier === 'low' || (!device.draw && device.tier === 'mid')),
  scan: async (id, aid: string) => { await eng.needCutout(); const cut = eng.comp.cutout; return scanClip(eng.medias.get(aid)!, cut && ((c) => cut.look(c)), (v) => self.postMessage({ type: 'progress', id, value: v }), () => cancels.has(id)); },
  /** Source times between two moments of a file where the picture jumps to another shot. */
  cuts: async (id, aid: string, from: number, to: number) => cutsIn(eng.medias.get(aid)!, from, to, (v) => self.postMessage({ type: 'progress', id, value: v }), () => cancels.has(id)),
  study: async (id, aid: string, base: string, lessons?: Lesson[]) => studyVideo(eng.medias.get(aid)!, base, (v) => self.postMessage({ type: 'progress', id, value: v }), () => cancels.has(id), lessons),
  /** Studies a file that never becomes part of the project: it is read where it lies, and nothing of it is kept. */
  studyFile: async (id, blob: Blob, name: string, base: string, lessons?: Lesson[]) => { const m = await Media.open(blob, name); try { return await studyVideo(m, base, (v) => self.postMessage({ type: 'progress', id, value: v }), () => cancels.has(id), lessons); } finally { m.close(); } },
  /** What kind of shot stands at some moments of such a file, see seen.ts. Without the finder of people there is nothing to say. */
  seenFile: async (id, blob: Blob, name: string, spots: Spot[]) => { await eng.needCutout(); const cut = eng.comp.cutout; if (!cut) return null; const m = await Media.open(blob, name); try { return await seenAt(m, spots, (c) => cut.look(c), () => cancels.has(id)); } finally { m.close(); } },
};

let answer: ReturnType<typeof askPage> | null = null;
const measure = async () => {
  await sleep(500);
  while (playing || busy) await sleep(200);
  if (!eng.comp.lost) learn({ draw: measureDraw(eng.comp.gl) });
};

self.onmessage = async (ev: MessageEvent<ToWorker>) => {
  const m = ev.data;
  switch (m.type) {
    case 'init':
      try {
        // Lets tests and curious people see how the app does without a feature, for example ?without=AudioDecoder.
        for (const k of m.without ?? []) delete (self as unknown as Record<string, unknown>)[k];
        fixed = !!m.without?.includes('learning'); answer = askPage((id, file, rate) => post({ type: 'needPcm', id, file, rate }, [file]));
        eng.base = m.base;
        eng.exporting = m.role === 'export';
        if (m.device) device = { ...m.device };
        tune.limits = eng.exporting ? EXPORT_LIMITS(device.tier) : LIMITS[device.tier];
        eng.comp = new Compositor(m.canvas!);
        eng.comp.blurMax = tune.limits.blur; eng.comp.room = tune.limits.textures; eng.comp.lite = () => (eng.exporting || eng.full ? 1 : tune.limits.lite);
        eng.comp.onRestore = () => { eng.restored(); if (!playing) void still(); };
        post({ type: 'ready' });
        onFonts(() => { eng.comp.fontEpoch++; if (!playing) void still(); }); void allFonts(m.base);
        if (!eng.exporting) {
          setTimeout(compile, 400);
          if (!m.device?.draw || Date.now() - m.device.at > 14 * 864e5) void measure();
        }
      } catch (e) { post({ type: 'fatal', message: String((e as Error).message ?? e) }); }
      break;
    case 'project': {
      // The page sends clips it has not changed as their id. Keep the ones we have.
      const have = new Map(eng.project?.tracks.flatMap((t) => t.clips.map((c) => [c.id, c] as const)));
      for (const t of m.project.tracks) t.clips = (t.clips as (Clip | string)[]).flatMap((c) => (typeof c === 'string' ? have.get(c) ?? [] : c));
      eng.project = m.project; compile(); for (const t of m.project.tracks) for (const c of t.clips) if (c.text) { wantFonts(c.text.text); wantFont(c.text.font); }; // before they are first seen
      if (m.project.tracks.some((k) => k.clips.some((c) => needsPeople(c) || livecut(c)))) void eng.needCutout()?.then(() => { if (!playing) void still(); }); if (!playing) void still(); break; }
    case 'size': view = { w: m.w, h: m.h }; if (!playing && eng.project) void still(); break;
    case 'seek': now = m.t; touched = performance.now(); if (!playing) void still(); break;
    case 'play': touched = performance.now(); if (eng.project) void play(m.t, m.id); break;
    case 'sync': if (playing) sync(m.t, m.at); break;
    case 'pause': playing = 0; tune.quick = false; running = false; now = m.t; touched = performance.now(); void still(); break;
    case 'tight': tight = m.on; if (tight && !busy && !playing && device.tier !== 'high') eng.rest(); break;
    case 'hidden':
      hidden = m.hidden;
      // Phones close pages in the background that hold the most memory first.
      if (hidden && device.tier !== 'high') setTimeout(() => { if (hidden && !busy && !playing) eng.rest(); }, 1500);
      if (!hidden && !playing) void still();
      break;
    case 'thumbs': wanted = m.want.sort((a, b) => (a.asset < b.asset ? -1 : a.asset > b.asset ? 1 : a.i * a.step - b.i * b.step)); if (!busy) void thumbs(); break;
    case 'pcm': answer?.(m); break;
    case 'rpc':
      try { post({ type: 'reply', id: m.id, ok: true, value: await calls[m.call](m.id, ...(m.args as never[])) }); } catch (e) { post({ type: 'reply', id: m.id, ok: false, value: String((e as Error).message ?? e) }); }
      break;
  }
};
export { mainTrack, spanFraction };
