// The timeline itself: one canvas, driven by hand outside React.
//
// How it stays smooth: the canvas is wider than the screen on both sides. While the view only scrolls
// (playing, scrubbing, a flick) the canvas is moved by a transform and nothing is redrawn until the spare
// margin runs out. It redraws only when something on it changed. Pointer events only record where the
// finger is; the work happens once per animation frame. Moving a clip changes nothing in the project
// until it is dropped.
import { type Clip, type Project, clamp, clipEnd, findClip, mainTrack, projectDuration } from '../../core/model.ts';
import * as ops from '../../core/ops.ts';
import * as groups from '../../core/groups.ts';
import { edit, get, hold, player, select, set, settle, subscribe, tapSelect } from '../store.ts';
import { tick } from '../phone.ts';
import { headTime, slow } from './clock.ts';
import { crowd, GAP, RULER, type Row, foldedOf, keysOf, nearest, pxPerSource, rowsHeight, rowsOf, slotOn, snapPoints } from './layout.ts';
import { C, type Paint, clip as drawClip, cut, emptyMain, handles, icon, keyX, layerOf, line, marker, rowState, ruler, screen, secs } from './paint.ts';
import { layersOpen, onLayers, setLayers } from './layers.ts';
import { Thumbs } from './thumbs.ts';
import { picksAt } from '../../core/keys.ts';
import { type KeyDrag, chooseKeys, chosenOf, clearKeys, dragKeys, dropKeys, grabKeys, keySel, onKeySel } from '../keysel.ts';

export interface Parts { host: HTMLElement; canvas: HTMLCanvasElement; head: HTMLElement; tip: HTMLElement; side: HTMLCanvasElement | null; heads: HTMLElement | null; plus?: HTMLButtonElement | null; add?: HTMLElement | null; lead?: HTMLElement | null }
export interface MenuAt { x: number; y: number; id: string | null; marker: number | null; t: number }
interface Hooks { menu: (m: MenuAt) => void; addMedia: () => void }

type Hit =
  | { k: 'ruler' } | { k: 'marker'; i: number } | { k: 'empty'; row: Row | null } | { k: 'handle'; id: string; edge: 'l' | 'r' }
  | { k: 'cut'; id: string } | { k: 'chip'; row: Row; what: 'on' | 'lock' } | { k: 'clip'; id: string; row: Row } | { k: 'key'; id: string; t: number } | { k: 'start' } | { k: 'lines'; id: string | null };
type Target = { k: 'main'; index: number } | { k: 'track'; id: string; start: number } | { k: 'new'; start: number; y: number; before: string | null } | { k: 'shift'; dt: number };

interface Pt { x: number; y: number; x0: number; y0: number; t0: number; touch: boolean }
/** `ids`: the whole group when its outer end is dragged. `was`: where clips on other tracks stood before. */
interface Trim { m: 'trim'; id: string; ids: string[]; bases: Clip[]; from: number; was: Map<string, number>; edge: 'l' | 'r'; base: Clip; next: Clip['trans']; main: boolean; index: number; x0: number; sx0: number; pts: number[]; d: number; want: number; snap: number | null; back: number }
interface Move { m: 'move'; id: string; ids: string[]; skip: Set<string>; clip: Clip; main: boolean; grab: number; gy: number; w0: number; pts: number[]; to: Target; at: number; y: number; snap: number | null }
interface Sort { m: 'sort'; id: string; from: number; to: number; scroll: number; x: number }
interface Pan { m: 'pan'; x0: number; y0: number; t0: number; sx0: number; sy0: number; axis: 'x' | 'y' }
interface Press { m: 'press'; soft?: HTMLButtonElement | null; hit: Hit; timer: number; stopped: boolean; add: boolean; was: boolean }
interface Pinch { m: 'pinch'; d0: number; z0: number }
interface Keys { m: 'keys'; k: KeyDrag; x0: number; sx0: number; clip: Clip }
interface Marquee { m: 'marquee'; t0: number; y0: number; keep: string[] }
type Gesture = Trim | Move | Sort | Pan | Press | Pinch | Marquee | Keys | { m: 'scrub' };

const SPARE = 180; // extra canvas on each side, CSS pixels
const SLOT = 60, SGAP = 6; // tiles while reordering on a phone
const still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const ORDER = { text: 0, fx: 1, overlay: 2, main: 3, audio: 4 };

export class TimelineView {
  W = 0; H = 0; dpr = 1; zoom: number;
  pressMs = 330; // how long a finger rests before a clip lifts
  private c: CanvasRenderingContext2D;
  private sx = 0; private sy = 0; private ox = 0; private spare = 0;
  private had = false; private syTo: number | null = null; private sxTo: number | null = null;
  private dirty = true; private raf = 0; private last = 0; private odd = false;
  private rows: Row[] = []; private rowFor: unknown = null;
  private cur = new Map<string, number>(); private aim: Map<string, number> | null = null; private easing = false;
  private g: Gesture | null = null; private pts = new Map<number, Pt>();
  private track: { t: number; x: number }[] = [];
  private fling = 0; private over = 0; private free = false; private packed = 0; private lastSort: Sort | null = null;
  private seen = get(); private offs: (() => void)[] = [];
  private thumbs: Thumbs; private lastTap = { t: 0, id: '' }; private ours = false; private hover: Hit | null = null;
  private dur = 0; private pid = ''; private drop: { t: number; main: boolean } | null = null;
  private paintCount = 0; private played = false;
  /** 1: the layers lie folded as thin lines, 0: they stand as full rows, between: on their way. */
  private fold = layersOpen() ? 0 : 1; private full: { y: number; h: number }[] = []; private thin: { y: number; h: number }[] = [];

  constructor(private el: Parts, readonly phone: boolean, private hooks: Hooks) {
    this.c = el.canvas.getContext('2d', { alpha: false })!;
    this.zoom = get().zoom;
    this.thumbs = new Thumbs(phone ? 260 : 700, () => this.invalidate());
    const on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { el.host.addEventListener(k, f as EventListener, o); this.offs.push(() => el.host.removeEventListener(k, f as EventListener)); };
    on('pointerdown', this.down); on('pointermove', this.moved); on('pointerup', this.up); on('pointercancel', (e) => this.cancel(e));
    on('wheel', this.wheel, { passive: false }); on('contextmenu', this.menu); on('pointerleave', () => { this.hover = null; });
    on('dragover', this.dragOver); on('dragleave', () => { this.drop = null; this.invalidate(); }); on('drop', this.dropped);
    // Safari's own pinch: used on a Mac trackpad, and stopped from zooming the page on an iPhone.
    let z0 = 1;
    for (const k of ['gesturestart', 'gesturechange', 'gestureend']) {
      const f = (e: Event) => { e.preventDefault(); const q = e as Event & { scale: number; clientX: number }; if (this.pts.size) return; if (k === 'gesturestart') z0 = this.zoom; else if (k === 'gesturechange') this.setZoom(z0 * q.scale, q.clientX - el.host.getBoundingClientRect().left); };
      el.host.addEventListener(k, f, { passive: false }); this.offs.push(() => el.host.removeEventListener(k, f));
    }
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(el.host); this.offs.push(() => ro.disconnect());
    this.offs.push(subscribe(this.onStore), player.subscribe(this.onPlayer), onKeySel(() => this.invalidate()), onLayers(() => this.invalidate()));
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && this.g && this.g.m !== 'press') { e.stopPropagation(); e.preventDefault(); this.abort(); } };
    addEventListener('keydown', esc, true); this.offs.push(() => removeEventListener('keydown', esc, true));
    void document.fonts?.ready.then(() => this.invalidate());
    this.resize();
  }
  close() { cancelAnimationFrame(this.raf); for (const f of this.offs) f(); this.thumbs.close(); if (this.g) { this.abort(); } }

  // ---------- geometry ----------
  private get pad() { return this.phone ? this.W / 2 : 16; }
  private get rh() { return this.phone ? RULER.phone : RULER.desk; }
  private X(t: number) { return this.pad + t * this.zoom - this.sx; }
  private T(x: number) { return (x - this.pad + this.sx) / this.zoom; }
  private get room() { return this.H - this.rh - (this.phone ? 0 : 50); } // on a computer the scissors stand under the rows
  private get tall() { return rowsHeight(this.rows); }
  /** Puts every row where it stands between full and folded. */
  private arrange() { const f = this.fold * this.fold * (3 - 2 * this.fold); this.rows.forEach((r, i) => { const a = this.full[i], b = this.thin[i]; r.y = a.y + (b.y - a.y) * f; r.h = a.h + (b.h - a.h) * f; }); }
  get folded() { return this.fold > 0.5; }
  private get top() { const free = this.room - this.tall; return this.rh + (free < 16 ? 8 : this.phone ? free / 2 : Math.min(34, free / 2)); }
  private get maxSy() { return Math.max(0, this.tall + 16 - this.room); }
  private rowY(r: Row) { return this.top + r.y - this.sy; }
  private get maxSx() { return Math.max(0, this.dur * this.zoom - this.W * 0.4); }
  private get emptyW() { return this.phone ? this.W / 2 - 14 : 300; }
  minZoom() { return Math.min(4, Math.max(0.15, (this.W - 40) / Math.max(1, this.dur) * 0.8)); }
  /** Where a clip is on screen, for tests and for the pointer. */
  rect(id: string) { const f = findClip(get().project, id), r = f && this.rows.find((q) => q.id === f.track.id); return f && r ? { x: this.X(f.clip.start), y: this.rowY(r), w: f.clip.dur * this.zoom, h: r.h } : null; }
  get paints() { return this.paintCount; }

  private resize() {
    const r = this.el.host.getBoundingClientRect(), t = this.phone ? 0 : null;
    if (!r.width || !r.height) return;
    this.W = r.width; this.H = r.height; this.dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.round((this.W + SPARE * 2) * this.dpr), h = Math.round(this.H * this.dpr), cv = this.el.canvas;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; cv.style.width = `${this.W + SPARE * 2}px`; cv.style.height = `${this.H}px`; }
    void t;
    this.layout(); this.invalidate();
  }

  setZoom(z: number, x?: number) {
    z = clamp(z, this.minZoom(), 600);
    if (Math.abs(z - this.zoom) < 1e-6) return;
    this.anchorZoom(z, x); set({ zoom: z });
  }
  private anchorZoom(z: number, x?: number) {
    if (!this.phone) {
      if (x === undefined) { const h = this.X(player.now()); x = h >= 0 && h <= this.W ? h : this.W / 2; }
      const t = this.T(x);
      this.zoom = z; this.sx = clamp(this.pad + t * z - x, 0, Math.max(0, this.dur * z)); this.sxTo = null;
    } else this.zoom = z;
    this.dirty = true;
  }
  fit() { const z = clamp((this.W - 48) / Math.max(0.5, this.dur), 0.15, 300); this.zoom = z; this.sx = 0; this.sxTo = null; this.dirty = true; set({ zoom: z }); }

  // ---------- changes from outside ----------
  private onStore = () => {
    const s = get(), o = this.seen; this.seen = s;
    if (s.zoom !== this.zoom) this.anchorZoom(s.zoom);
    if (s.project === o.project && s.sel === o.sel && s.adding === o.adding && s.zoom === o.zoom && s.sound === o.sound) return;
    if (s.project !== o.project) { this.layout(); this.easing = true; }
    if (s.sel !== o.sel && !this.g) this.reveal();
    this.invalidate();
  };
  private onPlayer = () => {
    if (!this.ours) this.fling = 0; // something else moved the playhead
    if (!player.playing && !this.phone && !this.ours && !this.g) { const x = this.X(player.time); if (x < 4 || x > this.W - 4) this.sxTo = clamp(player.time * this.zoom - this.W * 0.4, 0, Math.max(0, this.dur * this.zoom)); }
    if (this.played && !player.playing) this.dirty = true; // thumbnails skipped while playing are asked for now
    this.played = player.playing;
    this.wake();
  };
  private layout() {
    const p = get().project;
    this.dur = projectDuration(p);
    if (p.id !== this.pid) this.fold = layersOpen() ? 0 : 1;
    if (p.tracks !== this.rowFor || this.foldFor !== this.room) { this.rowFor = p.tracks; this.foldFor = this.room; this.rows = rowsOf(p, this.phone); this.full = this.rows.map((r) => ({ y: r.y, h: r.h })); this.thin = foldedOf(p, this.phone, this.room); this.arrange(); }
    const full = mainTrack(p).clips.length > 0, first = full && !this.had; this.had = full; // a whole edit laid out at once: its film in sight, not the lines and texts above it
    if (p.id !== this.pid || first) { this.pid = p.id; this.cur.clear(); this.sx = 0; this.sy = 0; const m = this.rows.find((r) => r.kind === 'main'); if (m && this.maxSy) this.sy = clamp(m.y + m.h + 14 - this.room, 0, this.maxSy); /* the top rows first, as long as the clips themselves are in sight */ }
    this.sy = clamp(this.sy, 0, this.maxSy);
  }
  private foldFor = 0;
  /** Brings the selected clip's row into view. */
  private reveal() {
    const f = findClip(get().project, get().sel.at(-1)), r = f && this.rows.find((q) => q.id === f.track.id);
    if (!r) return;
    const y = this.rowY(r);
    if (y < this.rh + 2) this.syTo = clamp(this.sy + y - this.rh - 8, 0, this.maxSy);
    else if (y + r.h > this.H - 2) this.syTo = clamp(this.sy + y + r.h - this.H + 10, 0, this.maxSy);
  }

  invalidate = () => { this.dirty = true; this.wake(); };
  private wake() { if (!this.raf) this.raf = requestAnimationFrame(this.frame); }

  // ---------- the frame ----------
  private frame = () => {
    this.raf = 0;
    if (player.playing && !this.g && !this.dirty && slow() && (this.odd = !this.odd)) { this.wake(); return; }
    const now = performance.now(), dt = clamp(now - this.last, 4, 50); this.last = now;
    let more = false;
    if (this.g) more = this.step(dt);
    if (this.fling) {
      this.fling *= Math.pow(0.9976, dt);
      const t = this.sx / this.zoom - (this.fling * dt) / this.zoom;
      if (Math.abs(this.fling) < 0.025) this.fling = 0;
      else if (this.phone) { const q = clamp(t, 0, this.dur); if (q !== t) { this.over = clamp(-this.fling * 22, -26, 26); this.fling = 0; } this.seek(q); more = true; }
      else { this.sx = clamp(this.sx - this.fling * dt, 0, this.maxSx); more = true; }
    }
    if (this.over && !(this.g?.m === 'pan')) { this.over *= Math.exp(-dt / 70); if (Math.abs(this.over) < 0.3) this.over = 0; more = true; }
    const t = headTime();
    if (this.phone) { if (!this.free) this.sx = t * this.zoom + this.over; } else if (player.playing && !this.g) {
      const x = this.pad + t * this.zoom - (this.sxTo ?? this.sx);
      if (x > this.W - 30 || x < 0) this.sxTo = Math.max(0, t * this.zoom - 60);
    }
    const k = 1 - Math.exp(-dt / 60);
    if (this.sxTo !== null) { this.sx += (this.sxTo - this.sx) * k; if (Math.abs(this.sxTo - this.sx) < 0.5) { this.sx = this.sxTo; this.sxTo = null; } more = true; }
    if (this.syTo !== null) { this.sy += (this.syTo - this.sy) * k; if (Math.abs(this.syTo - this.sy) < 0.5) { this.sy = this.syTo; this.syTo = null; } this.dirty = more = true; }
    if (this.easing && this.ease(k)) more = this.dirty = true;
    const fo = layersOpen() ? 0 : 1;
    if (this.fold !== fo) {
      const d = dt / 220, was = this.fold; this.fold = still?.matches ? fo : fo > was ? Math.min(fo, was + d) : Math.max(fo, was - d);
      this.arrange(); this.sy = clamp(this.sy, 0, this.maxSy); if (this.fold === fo) this.reveal(); this.dirty = more = true;
    }
    const pk = this.g?.m === 'sort' ? 1 : 0;
    if (this.packed !== pk) { this.packed += (pk - this.packed) * k; if (Math.abs(pk - this.packed) < 0.01) { this.packed = pk; if (!pk) this.lastSort = null; } this.dirty = more = true; }
    if (this.dirty || Math.abs(this.sx - this.ox) > this.spare) this.paint();
    this.place(t);
    if (more || player.playing) this.wake();
  };

  private place(t: number) {
    const d = this.dpr, off = Math.round((this.sx - this.ox) * d) / d;
    this.el.canvas.style.transform = `translate3d(${-SPARE - off}px,0,0)`; this.adds();
    if (!this.phone) { const x = this.X(t); this.el.head.style.transform = `translate3d(${Math.round(x * d) / d}px,0,0)`; this.el.head.style.visibility = x < -8 || x > this.W + 8 ? 'hidden' : ''; }
  }

  /** Slides clips towards where they belong. Returns true while any is still on its way. */
  private ease(k: number) {
    const g = this.g, tr = g?.m === 'trim' ? g : null;
    let busy = false;
    for (const r of this.rows) r.track.clips.forEach((c, i) => {
      const to = this.aim?.get(c.id) ?? c.start;
      if (tr) { this.cur.set(c.id, to + (tr.main && tr.edge === 'l' && (r.kind === 'main' ? i >= tr.index : this.pulled(tr, c)) ? tr.d : 0)); return; }
      const at = this.cur.get(c.id);
      if (at === undefined || Math.abs(at - to) * this.zoom < 0.4) { this.cur.set(c.id, to); return; }
      this.cur.set(c.id, at + (to - at) * k); busy = true;
    });
    if (!busy) { this.easing = false; if (this.cur.size > 600) { const p = get().project; for (const id of [...this.cur.keys()]) if (!findClip(p, id)) this.cur.delete(id); } }
    return busy;
  }
  /** Whether a clip on another track went along when the main track closed up during a trim. */
  private pulled(g: Trim, c: Clip) { const w = g.was.get(c.id); return w !== undefined && Math.abs(w - c.start) > 1e-6; }
  private shown(c: Clip) { return this.cur.get(c.id) ?? c.start; }

  // ---------- drawing ----------
  private paint() {
    if (!this.W) return;
    this.paintCount++; screen.dpr = this.dpr;
    const { c, dpr, H, W, phone, g } = this, s = get(), p = s.project, d = dpr;
    // During a gesture every frame redraws, so the spare margin is not worth filling.
    const live = g && g.m !== 'press' && g.m !== 'pan';
    this.spare = live ? 0 : SPARE;
    this.ox = Math.round(this.sx * d) / d;
    const keep = this.sx; this.sx = this.ox;
    c.setTransform(d, 0, 0, d, SPARE * d, 0);
    const q: Paint = { c, dpr: d, zoom: this.zoom, phone, project: p, sound: s.sound, thumbs: this.thumbs, x0: -this.spare, x1: W + this.spare };
    const { x0, x1 } = q;
    this.dirty = false;
    this.thumbs.begin();
    c.fillStyle = C.bg; c.fillRect(-SPARE, 0, W + SPARE * 2, H);
    const mv = g?.m === 'move' ? g : null, sel = new Set(s.sel), prim = s.sel.at(-1), begin = this.X(0);
    const srt = this.lastSort, fade = 1 - this.packed * 0.65;
    c.save(); c.beginPath(); c.rect(x0, this.rh, x1 - x0, H - this.rh); c.clip();
    let hx: [Clip, number, number, number, number] | null = null;
    const ends = this.ends();
    for (const r of this.rows) {
      const y = this.rowY(r);
      if (y > H || y + r.h < this.rh) continue;
      const main = r.kind === 'main', st = rowState(r);
      c.globalAlpha = main ? 1 : fade;
      if (!main && this.fold > 0.3) { line(q, r, y, (k) => this.X(this.shown(k)), this.fold); c.globalAlpha = 1; continue; }
      if (main && !r.track.clips.length) { if (!mv) emptyMain(q, begin, y, this.emptyW, r.h); continue; }
      if (main && srt && this.packed > 0) { c.globalAlpha = 1; this.paintSort(q, srt, r, y); continue; }
      const cs = r.track.clips;
      // Clips are in time order: skip ahead to the first one on screen.
      let lo = 0;
      if (!this.easing && cs.length > 40) { let hi = cs.length; const t0 = this.T(x0) - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (clipEnd(cs[m]) < t0) lo = m + 1; else hi = m; } }
      for (let i = lo; i < cs.length; i++) {
        const k = cs[i], x = this.X(this.shown(k));
        if (x > x1 && !this.easing) break;
        if (mv && mv.skip.has(k.id)) { if (mv.to.k !== 'main' || !main) { c.globalAlpha = 0.25; c.fillStyle = '#fff'; c.beginPath(); c.roundRect(x, y, k.dur * this.zoom, r.h, 7); if (!main) c.fill(); c.globalAlpha = 1; } continue; }
        const w = k.dur * this.zoom, on = sel.has(k.id);
        c.globalAlpha = fade;
        drawClip(q, k, x, y, w, r.h, { sel: on, ...st, off: st.off || (main ? false : fade < 0.9), behind: fade === 1 || main ? C.bg : undefined, piece: r.kind === 'overlay', keys: on && k.id === prim ? chosenOf(k) : undefined, join: !on || mv || st.locked || this.packed !== 0 ? undefined : k.id === prim && s.sel.length === 1 ? { l: true, r: true } : ends ? { l: ends.l.id === k.id, r: ends.r.id === k.id } : undefined });
        if (on && k.id === prim && s.sel.length === 1 && !st.locked) hx = [k, x, y, w, r.h];
        else if (ends && !mv && !st.locked && this.packed === 0) for (const e of ['l', 'r'] as const) if (ends[e].id === k.id) handles(q, x, y, w, r.h, g?.m === 'trim' ? g.edge : null, e);
      }
      c.globalAlpha = 1;
      if (hx && hx[2] === y && this.packed === 0 && !mv) handles(q, hx[1], hx[2], hx[3], hx[4], g?.m === 'trim' ? g.edge : null);
      if (main && !mv && g?.m !== 'trim' && this.packed === 0) for (let i = Math.max(1, lo); i < cs.length; i++) {
        const x = this.X(this.shown(cs[i])); if (x > x1 + 60) break;
        if (this.cutShown(cs, i)) cut(q, cs[i], x, y, r.h, this.hover?.k === 'cut' && this.hover.id === cs[i].id, sel.has(cs[i].id) || sel.has(cs[i - 1].id));
      }
    }
    if (mv) this.paintMove(q, mv);
    if (this.drop) { const m = this.rows.find((r) => r.kind === 'main')!, x = this.X(this.drop.t); c.fillStyle = C.hot; if (this.drop.main) { const y = this.rowY(m); c.fillRect(x - 1.5, y - 4, 3, m.h + 8); } else c.fillRect(x - 1, this.rh, 2, H); }
    if (g?.m === 'marquee') { const pt = this.first()!, xa = this.X(g.t0), ya = g.y0 - this.sy; c.fillStyle = C.hotSoft; c.strokeStyle = C.hot; c.lineWidth = 1; c.beginPath(); c.rect(Math.min(xa, pt.x), Math.min(ya, pt.y), Math.abs(pt.x - xa), Math.abs(pt.y - ya)); c.fill(); c.stroke(); }
    c.restore();
    ruler(q, (t) => this.X(t), (x) => this.T(x), this.rh, this.dur);
    for (const t of p.markers) { const x = this.X(t); if (x > x0 - 8 && x < x1 + 8) { marker(c, x, this.rh - 11); } }
    const sn = g?.m === 'trim' || g?.m === 'move' ? g.snap : g?.m === 'keys' && g.k.snap !== null ? g.clip.start + g.k.snap : null;
    if (sn !== null) { const x = this.X(sn); c.strokeStyle = C.mark; c.lineWidth = 1.5; c.setLineDash([4, 3]); c.beginPath(); c.moveTo(x, this.rh); c.lineTo(x, H); c.stroke(); c.setLineDash([]); }
    this.sx = keep;
    if (!live) this.thumbs.end(g ? 60 : 90); else this.thumbs.end(160);
    this.signs();
  }
  private headFor = ''; private plusFor = '-'; private addFor = '-'; private leadFor = '-';
  /** The quiet "Add audio" and "Add text" under the clips: only while a kind is missing, nothing is chosen and there is room. */
  private adds() {
    this.leads(); const e = this.el.add; if (!e) return; const p = get().project, has = (k: string) => p.tracks.some((t) => t.kind === k && t.clips.length), low = Math.max(...this.rows.filter((r) => r.track.clips.length).map((r) => this.rowY(r) + r.h), 0) + 5;
    const a = !has('audio'), x = !has('text'), show = has('main') && (a || x) && !get().sel.length && this.packed < 0.5 && low + 36 <= this.H, key = show ? `${Math.round(Math.max(48, this.X(0)))},${Math.round(low)},${+a}${+x}` : ''; if (key === this.addFor) return;
    this.addFor = key; e.hidden = !show; if (!show) return; const [l, y] = key.split(','); e.style.transform = `translate(${l}px, ${y}px)`; (e.children[0] as HTMLElement).hidden = !a; (e.children[1] as HTMLElement).hidden = !x;
  }
  /** Before the first clip: the sound of all clips, and the cover. */
  private leads() {
    const e = this.el.lead; if (!e) return; const m = this.rows.find((r) => r.kind === 'main'), x = Math.round(this.X(0)) - 100, show = !!m?.track.clips.length && this.packed < 0.5 && x >= 44 && !get().sel.length, key = show ? `${x},${Math.round(this.rowY(m!) + m!.h / 2 - 22)}` : ''; if (key === this.leadFor) return;
    this.leadFor = key; e.hidden = !show; if (show) { const [l, y] = key.split(','); e.style.transform = `translate(${l}px, ${y}px)`; }
  }
  /** The small signs at the left, which stand still while the time runs past under them. */
  private signs() {
    const { heads, side, plus } = this.el, dy = this.top - this.sy;
    if (plus) { const m = this.rows.find((r) => r.kind === 'main'), any = !!m?.track.clips.length && this.packed < 0.5, y = m ? Math.round(this.rowY(m) + m.h / 2 - 22) : 0; const key = any ? `${y}` : ''; if (key !== this.plusFor) { this.plusFor = key; plus.hidden = !any; plus.style.transform = `translateY(${y}px)`; } }
    if (heads) {
      heads.style.transform = `translateY(${dy}px)`; const key = `${this.fold}|${this.rows.map((r) => r.id + r.h)}`;
      if (key !== this.headFor) { this.headFor = key; heads.classList.toggle('folded', this.fold > 0); this.rows.forEach((r, i) => { const e = heads.children[i] as HTMLElement | undefined; if (e) { const h = Math.max(r.h, 16); e.style.top = `${r.y + (r.h - h) / 2}px`; e.style.height = `${h}px`; } }); }
      return;
    }
    if (!side) return;
    const d = this.dpr, w = 52, h = this.H, p = get().project;
    if (side.width !== Math.round(w * d) || side.height !== Math.round(h * d)) { side.width = Math.round(w * d); side.height = Math.round(h * d); side.style.width = `${w}px`; side.style.height = `${h}px`; }
    const c = side.getContext('2d')!; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
    if (this.packed > 0.5 || !p.tracks.some((t) => t.clips.length)) return;
    const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#000'); g.addColorStop(0.62, '#000'); g.addColorStop(1, '#0000'); c.fillStyle = g; c.fillRect(0, this.rh, w, h);
    c.save(); c.beginPath(); c.rect(0, this.rh, w, h); c.clip();
    const s = 18 - 3 * this.fold, seen = new Set<number>();
    for (const r of this.rows) {
      const y = this.rowY(r) + r.h / 2, at = Math.round(y); if (!r.track.clips.length || seen.has(at) || (r.kind === 'main' && this.fold > 0.5 && !r.track.muted && !r.track.locked)) continue;
      seen.add(at); const snd = r.kind === 'main' || r.kind === 'audio', [sign, tint] = layerOf(p, r), off = snd ? r.track.muted : r.track.hidden, z = r.kind === 'main' ? 18 : s;
      icon(c, r.track.locked ? 'lock' : off ? (snd ? 'mute' : 'eyeOff') : sign, 20 - z / 2, y - z / 2, z, off || r.track.locked ? '#fff' : tint, 2);
    }
    c.restore();
  }

  private cutShown(cs: Clip[], i: number) {
    if (cs[i].start - clipEnd(cs[i - 1]) > 1e-3) return false;
    const a = cs[i - 1].dur * this.zoom, b = cs[i].dur * this.zoom, id = get().sel.at(-1);
    if (this.phone && get().sel.length === 1 && (id === cs[i].id || id === cs[i - 1].id)) return false;
    return Math.min(a, b) > (cs[i].trans ? 26 : 38);
  }

  private paintMove(q: Paint, g: Move) {
    const { c } = this, p = get().project;
    const ghost = (k: Clip, start: number, y: number, h: number) => {
      const x = this.X(start), w = k.dur * this.zoom, l = Math.max(x, q.x0 - 10), r = Math.min(x + w, q.x1 + 10);
      c.save(); c.shadowColor = 'rgba(0,0,0,.65)'; c.shadowBlur = 16 * this.dpr; c.shadowOffsetY = 5 * this.dpr; c.fillStyle = C.media; c.beginPath(); c.roundRect(l, y, Math.max(2, r - l), h, 7); c.fill(); c.restore();
      drawClip(q, k, x, y, w, h, { sel: true });
    };
    if (g.to.k === 'shift') {
      for (const r of this.rows) for (const k of r.track.clips) if (g.skip.has(k.id)) ghost(k, k.start + g.to.dt, this.rowY(r) - 2, r.h);
      return;
    }
    if (g.to.k === 'main') { const m = this.rows.find((r) => r.kind === 'main')!, y = this.rowY(m), t = this.aimGap; c.fillStyle = C.hotSoft; c.strokeStyle = C.hot; c.lineWidth = 1.5; c.beginPath(); c.roundRect(this.X(t), y, Math.max(3, g.clip.dur * this.zoom), m.h, 7); c.fill(); c.stroke(); }
    if (g.to.k === 'new') { c.fillStyle = C.hot; c.beginPath(); c.roundRect(Math.max(q.x0, this.X(0)), g.to.y - 1.5, q.x1, 3, 1.5); c.fill(); }
    const h = this.rows.find((r) => r.track.clips.some((k) => k.id === g.id))!.h;
    ghost(findClip(p, g.id)!.clip, g.at, g.y, h);
  }
  private aimGap = 0;

  /** Phone reorder: every main clip becomes a tile so a long film can be rearranged under one thumb. */
  private paintSort(q: Paint, g: Sort, r: Row, y: number) {
    const cs = r.track.clips, u = this.packed, e = u * u * (3 - 2 * u), { c } = this;
    const order = cs.map((k) => k.id).filter((id) => id !== g.id); if (this.g === g) order.splice(g.to, 0, g.id); else order.splice(cs.findIndex((k) => k.id === g.id), 0, g.id);
    const lifted = cs.find((k) => k.id === g.id);
    for (const k of cs) {
      if (k === lifted) continue;
      const slot = order.indexOf(k.id) * (SLOT + SGAP) - g.scroll, was = this.tile.get(k.id) ?? slot, now = was + (slot - was) * 0.28;
      this.tile.set(k.id, Math.abs(now - slot) < 0.4 ? slot : now);
      const x = this.X(this.shown(k)), w = k.dur * this.zoom;
      const X = x + (now - x) * e, W = w + (SLOT - w) * e;
      if (X < q.x1 && X + W > q.x0) drawClip(q, k, X, y, W, r.h, { bare: u > 0.4, behind: C.bg });
    }
    if (!lifted) return;
    const x = this.X(this.shown(lifted)), w = lifted.dur * this.zoom, live = this.g === g, tx = live ? g.x - SLOT / 2 : order.indexOf(g.id) * (SLOT + SGAP) - g.scroll;
    const X = x + (tx - x) * e, W = w + (SLOT - w) * e, up = live ? 8 * e : 0;
    c.save(); c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 18 * this.dpr; c.shadowOffsetY = 6 * this.dpr; c.fillStyle = C.media; c.beginPath(); c.roundRect(Math.max(X, q.x0 - 20), y - up, Math.max(4, Math.min(W, q.x1 - q.x0 + 40)), r.h, 7); c.fill(); c.restore();
    drawClip(q, lifted, X, y - up, W, r.h, { sel: true, bare: u > 0.4 });
    this.dirty = true;
  }
  private tile = new Map<string, number>();

  /** The first and last clip of the group that is selected as a whole. */
  private ends(): { l: Clip; r: Clip; ids: string[] } | null {
    const { sel, project: p } = get(); if (sel.length < 2 || !groups.groupOf(p, sel)) return null;
    let l: Clip | null = null, r: Clip | null = null;
    for (const id of sel) { const c = findClip(p, id)!.clip; if (!l || c.start < l.start - 1e-6) l = c; if (!r || clipEnd(c) > clipEnd(r) + 1e-6) r = c; }
    return { l: l!, r: r!, ids: sel };
  }

  // ---------- finding what is under the pointer ----------
  private hit(x: number, y: number, touch: boolean): Hit {
    const s = get(), p = s.project, coarse = touch || this.phone;
    if (y < this.rh + (coarse ? 0 : 1)) { const i = p.markers.findIndex((t) => Math.abs(this.X(t) - x) < 9); return i >= 0 ? { k: 'marker', i } : { k: 'ruler' }; }
    const lined = this.folded && y > this.rh ? this.lineAt(x, y) : null; if (lined) return lined;
    const f = s.sel.length === 1 ? findClip(p, s.sel[0]) : null;
    if (f && !f.track.locked) {
      const r = this.rect(f.clip.id)!;
      if (y > r.y - 6 && y < r.y + r.h + 6) {
        // Keys come first inside the clip, so that one at its very start or end can be reached; the handles have the space outside.
        const ky = r.y + (f.clip.kind === 'video' ? r.h * 0.52 : r.h / 2);
        if (x >= r.x && x <= r.x + r.w && Math.abs(y - ky) < (coarse ? 18 : 8)) {
          let kt: number | null = null, far = coarse ? 15 : 7; const near = crowd(keysOf(f.clip), this.zoom); for (const t of [...near.alone, ...near.runs.flat()]) { const d = Math.abs(keyX(r.x, r.w, t * this.zoom) - x); if (d < far) { far = d; kt = t; } }
          if (kt !== null) return { k: 'key', id: f.clip.id, t: f.clip.start + kt };
        }
        if (coarse) { const i = Math.min(9, r.w / 4); if (x > r.x - 26 && x < r.x + i) return { k: 'handle', id: f.clip.id, edge: 'l' }; if (x > r.x + r.w - i && x < r.x + r.w + 26) return { k: 'handle', id: f.clip.id, edge: 'r' }; }
      }
    }
    const e = coarse ? this.ends() : null;
    if (e) for (const [k, edge] of [[e.l, 'l'], [e.r, 'r']] as const) { const r = this.rect(k.id); if (!r || y < r.y - 6 || y > r.y + r.h + 6) continue; const i = Math.min(9, r.w / 4), at = edge === 'l' ? r.x : r.x + r.w; if (edge === 'l' ? x > at - 26 && x < at + i : x > at - i && x < at + 26) return { k: 'handle', id: k.id, edge }; }
    const row = this.rows.find((r) => { const q = this.rowY(r); return y >= q - GAP / 2 && y < q + r.h + GAP / 2; }) ?? null;
    if (!row) return { k: 'empty', row };
    const cs = row.track.clips, y0 = this.rowY(row);
    if (row.kind === 'main' && !cs.length) return x > this.X(0) && x < this.X(0) + this.emptyW ? { k: 'start' } : { k: 'empty', row };
    if (this.phone && cs.length && x < 40) { // the sign of a layer that is off or locked gives it back
      const t = row.track;
      if (t.locked) return { k: 'chip', row, what: 'lock' };
      if (row.kind === 'main' || row.kind === 'audio' ? t.muted : t.hidden) return { k: 'chip', row, what: 'on' };
    }
    if (row.kind === 'main') for (let i = 1; i < cs.length; i++) if (Math.abs(this.X(cs[i].start) - x) < (coarse ? 20 : 12) && Math.abs(y - y0 - row.h / 2) < (coarse ? 26 : 12) && this.cutShown(cs, i)) return { k: 'cut', id: cs[i].id };
    for (const k of cs) {
      const a = this.X(k.start), w = k.dur * this.zoom;
      if (x < a || x >= a + w) continue;
      if (!coarse && !row.track.locked) { const e = Math.min(8, w / 4); if (x < a + e) return { k: 'handle', id: k.id, edge: 'l' }; if (x > a + w - e) return { k: 'handle', id: k.id, edge: 'r' }; }
      return { k: 'clip', id: k.id, row };
    }
    return { k: 'empty', row };
  }

  /** Folded, everything beside the clips is one large target: a finger does not have to meet a thin line. The piece nearest to it is chosen. */
  private lineAt(x: number, y: number): Hit | null {
    const rs = this.rows.filter((r) => r.kind !== 'main' && r.track.clips.length), m = this.rows.find((r) => r.kind === 'main'); if (!rs.length || !m) return null;
    const a = this.rowY(m), b = a + m.h, over = y < a - 2, ys = rs.map((r) => this.rowY(r) + r.h / 2).filter((q) => q < a === over);
    if ((!over && y <= b + 2) || !ys.length || y < Math.min(...ys) - 12 || y > Math.max(...ys) + 14) return null;
    let id: string | null = null, far = 11;
    for (const r of rs) for (const k of r.track.clips) { const l = this.X(k.start), dy = Math.abs(this.rowY(r) + r.h / 2 - y); if (x > 40 && x >= l - 4 && x <= l + k.dur * this.zoom + 4 && dy < far) { far = dy; id = k.id; } }
    return { k: 'lines', id };
  }

  // ---------- pointers ----------
  private at(e: MouseEvent) { const r = this.el.host.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  private first() { return this.pts.values().next().value as Pt | undefined; }
  private seek(t: number) { this.ours = true; player.seek(t); this.ours = false; }

  private down = (e: PointerEvent) => {
    if (e.button === 2 || (e.target as HTMLElement).closest('button:not([data-soft])')) return;
    const { x, y } = this.at(e), touch = e.pointerType === 'touch', coarse = touch || this.phone;
    const soft = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-soft]');
    if (!soft) try { this.el.host.setPointerCapture(e.pointerId); } catch { /* the pointer already left */ }
    this.pts.set(e.pointerId, { x, y, x0: x, y0: y, t0: performance.now(), touch });
    if (!touch) this.el.host.focus({ preventScroll: true });
    if (this.pts.size === 2) {
      if (this.g && this.g.m !== 'press' && this.g.m !== 'pan') return;
      this.dropPress(); this.fling = 0;
      const [a, b] = [...this.pts.values()];
      if (player.playing) player.pause();
      this.g = { m: 'pinch', d0: Math.max(24, Math.hypot(a.x - b.x, (a.y - b.y) * 0.5)), z0: this.zoom };
      return;
    }
    if (this.pts.size > 2) return;
    const stopped = this.fling !== 0; this.fling = 0; this.sxTo = this.syTo = null;
    this.track = [{ t: e.timeStamp, x }];
    if (e.button === 1) { this.pan(x, y, Math.abs(1)); return; }
    const hit = this.hit(x, y, touch), was = hit.k === 'clip' && get().sel.includes(hit.id);
    if (hit.k === 'handle' && !stopped) { this.beginTrim(hit.id, hit.edge, x); return; }
    if (!coarse && hit.k === 'ruler') { if (player.playing) player.pause(); this.g = { m: 'scrub' }; this.wake(); return; }
    const add = e.shiftKey || e.metaKey || e.ctrlKey;
    if (!coarse && hit.k === 'clip' && !was && !add) select(hit.id);
    const press: Press = { m: 'press', soft, hit, timer: 0, stopped, add, was };
    if (coarse && (hit.k === 'clip' || hit.k === 'key')) press.timer = window.setTimeout(() => requestAnimationFrame(() => setTimeout(() => { if (this.g === press) this.lift(); })), this.pressMs); // the extra turn lets a late move cancel it
    this.g = press;
  };

  private moved = (e: PointerEvent) => {
    const { x, y } = this.at(e), pt = this.pts.get(e.pointerId);
    if (!pt) { // hovering
      const h = this.hit(x, y, false), old = this.hover; this.hover = h;
      this.el.host.style.cursor = h.k === 'handle' ? 'ew-resize' : h.k === 'cut' || h.k === 'start' || h.k === 'key' || h.k === 'marker' ? 'pointer' : '';
      if ((h.k === 'cut') !== (old?.k === 'cut') || (h.k === 'cut' && old?.k === 'cut' && h.id !== old.id)) this.invalidate();
      return;
    }
    pt.x = x; pt.y = y;
    if (this.pts.size === 1) { this.track.push({ t: e.timeStamp, x }); if (this.track.length > 12) this.track.shift(); }
    const g = this.g;
    if (g?.m === 'press') {
      const dx = x - pt.x0, dy = y - pt.y0, coarse = pt.touch || this.phone;
      if (Math.hypot(dx, dy) < (coarse ? 7 : 4)) return;
      clearTimeout(g.timer);
      // A finger moves a key once it is chosen, so that a swipe that happens to start on one still scrolls.
      if (g.hit.k === 'key' && (!coarse || (this.isChosen(g.hit) && Math.abs(dx) > Math.abs(dy)))) { this.beginKeys(g.hit, pt.x0); this.wake(); return; }
      if (coarse) { const h = Math.hypot(dx, dy) / 7; this.pan(pt.x0 + dx / h, pt.y0 + dy / h, Math.abs(dx) >= Math.abs(dy) || !this.maxSy ? 1 : 0); return; }
      if (g.hit.k === 'clip') { if (g.add) select(g.hit.id, true); this.beginMove(g.hit.id, pt.x0, pt.y0); } else if (g.hit.k === 'empty') this.g = { m: 'marquee', t0: this.T(pt.x0), y0: pt.y0 + this.sy, keep: g.add ? get().sel : [] };
      else if (g.hit.k === 'cut') { // the button on a cut lies over both clips' edges: a click opens it, a drag trims
        const id = g.hit.id, cs = mainTrack(get().project).clips, i = cs.findIndex((c) => c.id === id), sel = get().sel.at(-1);
        if (i < 1 || this.rows.find((r) => r.kind === 'main')?.track.locked) return;
        const left = sel === cs[i - 1].id || (sel !== id && pt.x0 < this.X(cs[i].start));
        this.beginTrim(left ? cs[i - 1].id : id, left ? 'r' : 'l', pt.x0);
      } else return;
    }
    if (this.g) this.wake();
  };

  private pan(x: number, y: number, horizontal: number) {
    if (player.playing) player.pause();
    this.g = { m: 'pan', x0: x, y0: y, t0: player.now(), sx0: this.sx, sy0: this.sy, axis: horizontal ? 'x' : 'y' };
    this.wake();
  }
  private dropPress() { if (this.g?.m === 'press') clearTimeout(this.g.timer); this.g = null; }

  private up = (e: PointerEvent) => {
    const pt = this.pts.get(e.pointerId); if (!pt) return;
    const { x, y } = e.clientX || e.clientY ? this.at(e) : pt; pt.x = x; pt.y = y; // Safari may lift a finger without saying where: then it is where it was last
    const g = this.g;
    if (g && g.m !== 'press' && g.m !== 'pinch' && this.pts.size === 1) this.step(16);
    this.pts.delete(e.pointerId);
    if (!g) return;
    if (g.m === 'pinch') { if (!this.pts.size) this.g = null; else { const r = this.first()!; if (this.phone || r.touch) this.pan(r.x, r.y, 1); } this.invalidate(); return; }
    if (this.pts.size) return;
    this.g = null;
    if (g.m === 'press') { clearTimeout(g.timer); if (!g.stopped) this.tap(g, x, y, pt.touch || this.phone, e.pointerType !== 'touch' && !this.phone); }
    else if (g.m === 'pan') {
      const r = this.track.filter((q) => e.timeStamp - q.t < 90);
      if (g.axis === 'x' && r.length > 1) { const v = (r[r.length - 1].x - r[0].x) / Math.max(8, r[r.length - 1].t - r[0].t); if (Math.abs(v) > 0.12 && !this.over) this.fling = clamp(v, -5, 5); }
    } else if (g.m === 'trim') this.endTrim(g);
    else if (g.m === 'move') this.endMove(g);
    else if (g.m === 'sort') this.endSort(g); else if (g.m === 'keys') dropKeys(g.k);
    this.el.tip.style.opacity = '0';
    this.invalidate();
  };
  private cancel(e: PointerEvent) { this.pts.delete(e.pointerId); if (!this.pts.size) this.abort(); }

  /** Gives a gesture up without applying it. */
  private abort() {
    const g = this.g; this.g = null; this.pts.clear();
    if (!g) return;
    if (g.m === 'press') clearTimeout(g.timer);
    if (g.m === 'trim') { edit((p) => this.trimTo(p, g, 0), 'trim'); g.d = 0; this.endTrim(g); }
    if (g.m === 'keys') dropKeys(g.k, false);
    this.aim = null; this.easing = true; this.el.tip.style.opacity = '0';
    this.invalidate();
  }

  private tap(g: Press, x: number, y: number, coarse: boolean, mouse: boolean) {
    if (g.soft) return; // the quiet buttons under the clips: a tap is their own click, a drag moves the time as anywhere else
    const h = g.hit, now = performance.now();
    const twice = h.k === 'clip' && this.lastTap.id === h.id && now - this.lastTap.t < 330;
    this.lastTap = { t: now, id: h.k === 'clip' ? h.id : '' };
    if (h.k !== 'key') clearKeys();
    switch (h.k) {
      case 'clip': {
        if (g.add || get().adding) select(h.id, true); else if (coarse || get().sel.length > 1) { if (g.was) tapSelect(h.id); else select(h.id); }
        const c = findClip(get().project, h.id)?.clip;
        if (twice && c?.kind === 'text') set(this.phone ? { sheet: 'i:text' } : { inspect: 'text' });
        break;
      }
      case 'cut': select(h.id); set({ panel: 'transitions', sheet: this.phone ? 'transitions' : null }); break;
      case 'key': {
        const add = g.add || keySel().several, two = this.lastKey.t === h.t && now - this.lastKey.at < 330; this.lastKey = { t: h.t, at: now };
        chooseKeys(...this.keyAt(h), add); if (!add) this.seek(h.t);
        if (two) set(this.phone ? { sheet: 'i:kf', inspect: 'kf' } : { inspect: 'kf' });
        break;
      }
      case 'marker': this.seek(get().project.markers[h.i]); break;
      case 'chip': { const { id, kind } = h.row, what = h.what; tick(); edit((p) => { const t = p.tracks.find((q) => q.id === id)!; if (what === 'lock') t.locked = !t.locked; else if (kind === 'main' || kind === 'audio') t.muted = !t.muted; else t.hidden = !t.hidden; }); break; }
      case 'start': this.hooks.addMedia(); break;
      case 'lines': tick(); setLayers(true); if (h.id) select(h.id, get().adding); break;
      case 'ruler': this.seek(this.T(x)); break;
      case 'empty': if (!g.add) { if (get().sel.length) { const s = get().sheet; set({ sel: [], sheet: s?.startsWith('i:') ? null : s }); } if (mouse) this.seek(Math.max(0, this.T(x))); }
    }
    void y;
  }

  private wheel = (e: WheelEvent) => {
    e.preventDefault();
    if (this.g) return;
    const u = e.deltaMode === 1 ? 16 : 1, dx = e.deltaX * u, dy = e.deltaY * u;
    if (e.ctrlKey || e.metaKey) { this.setZoom(this.zoom * Math.exp(-clamp(dy, -60, 60) * 0.0065), this.at(e).x); return; }
    let h = dx, v = dy;
    if (e.shiftKey && !h) { h = v; v = 0; } else if (!this.maxSy && Math.abs(v) > Math.abs(h)) { h = v; v = 0; }
    this.sxTo = this.syTo = null; this.fling = 0;
    if (this.phone) { if (h) { if (player.playing) player.pause(); this.seek(clamp(player.now() + h / this.zoom, 0, this.dur)); } } else this.sx = clamp(this.sx + h, 0, Math.max(this.maxSx, Math.min(this.sx, this.dur * this.zoom)));
    if (v) { const y = clamp(this.sy + v, 0, this.maxSy); if (y !== this.sy) { this.sy = y; this.dirty = true; } }
    this.wake();
  };

  private menu = (e: MouseEvent) => {
    e.preventDefault();
    if (this.pts.size || this.phone) return;
    const { x, y } = this.at(e), h = this.hit(x, y, false);
    const id = h.k === 'clip' || h.k === 'handle' || h.k === 'key' || h.k === 'cut' ? h.id : null;
    if (id && !get().sel.includes(id)) select(id);
    this.hooks.menu({ x: e.clientX, y: e.clientY, id, marker: h.k === 'marker' ? h.i : null, t: Math.max(0, this.T(x)) });
  };

  // ---------- one step of a gesture, once per frame ----------
  private scrollAt(x: number, dt: number) {
    const z = this.phone ? 46 : 54, v = x < z ? -(z - x) / z : x > this.W - z ? (x - this.W + z) / z : 0;
    return clamp(v, -1, 1) * Math.abs(clamp(v, -1, 1)) * 0.95 * dt;
  }
  private step(dt: number): boolean {
    const g = this.g, pt = this.first(); if (!g || !pt) return false;
    switch (g.m) {
      case 'press': return false;
      case 'scrub': { this.seek(clamp(this.T(pt.x), 0, this.dur)); const v = this.scrollAt(pt.x, dt); if (v) { this.sx = clamp(this.sx + v, 0, this.maxSx); return true; } return false; }
      case 'pan':
        if (g.axis === 'y') { const y = clamp(g.sy0 - (pt.y - g.y0), 0, this.maxSy); if (y !== this.sy) { this.sy = y; this.dirty = true; } } else if (this.phone) {
          const raw = g.t0 - (pt.x - g.x0) / this.zoom, q = clamp(raw, 0, this.dur), o = (raw - q) * this.zoom;
          this.over = Math.sign(o) * 70 * (1 - 1 / (Math.abs(o) / 130 + 1));
          this.seek(q);
        } else this.sx = clamp(g.sx0 - (pt.x - g.x0), 0, Math.max(this.maxSx, g.sx0));
        return false;
      case 'pinch': {
        const [a, b] = [...this.pts.values()]; if (!b) return false;
        this.setZoom((g.z0 * Math.max(24, Math.hypot(a.x - b.x, (a.y - b.y) * 0.5))) / g.d0, (a.x + b.x) / 2);
        return false;
      }
      case 'marquee': {
        const ta = Math.min(g.t0, this.T(pt.x)), tb = Math.max(g.t0, this.T(pt.x)), ya = Math.min(g.y0, pt.y + this.sy), yb = Math.max(g.y0, pt.y + this.sy);
        const ids = [...g.keep];
        for (const r of this.rows) { const y = this.rowY(r) + this.sy; if (y > yb || y + r.h < ya || r.track.locked) continue; for (const c of r.track.clips) if (c.start < tb && clipEnd(c) > ta && !ids.includes(c.id)) ids.push(c.id); }
        if (ids.join() !== get().sel.join()) set({ sel: ids });
        const v = this.scrollAt(pt.x, dt); this.sx = clamp(this.sx + v, 0, Math.max(this.maxSx, this.sx)); this.dirty = true;
        return v !== 0;
      }
      case 'trim': return this.stepTrim(g, pt, dt);
      case 'move': return this.stepMove(g, pt, dt);
      case 'sort': return this.stepSort(g, pt, dt);
      case 'keys': {
        const v = this.phone ? 0 : this.scrollAt(pt.x, dt), was = g.k.snap; if (v) this.sx = clamp(this.sx + v, 0, this.maxSx);
        const t = dragKeys(g.k, (pt.x - g.x0 + this.sx - g.sx0) / this.zoom, 7 / this.zoom); if (g.k.snap !== null && g.k.snap !== was) tick();
        this.tipAt(`${secs(t)}${g.k.picks.length > 1 ? `, ${g.k.picks.length} keys` : ''}`, clamp(this.X(g.clip.start + t), 40, this.W - 40)); this.dirty = true;
        return v !== 0;
      }
    }
  }

  // ---------- keys ----------
  private lastKey = { t: -1, at: 0 };
  private keyAt(h: { id: string; t: number }): [Clip, ReturnType<typeof picksAt>] { const c = findClip(get().project, h.id)!.clip; return [c, picksAt(c, h.t - c.start)]; }
  private isChosen(h: { id: string; t: number }) { const [c, picks] = this.keyAt(h), all = chosenOf(c); return all.some((q) => picks.some((r) => r.prop === q.prop && r.t === q.t)); }
  private beginKeys(h: { id: string; t: number }, x: number) {
    if (!this.isChosen(h)) chooseKeys(...this.keyAt(h));
    const c = findClip(get().project, h.id)!.clip, k = grabKeys(c, h.t - c.start); if (!k) { this.g = null; return; }
    this.g = { m: 'keys', k, x0: x, sx0: this.sx, clip: c }; tick(); this.invalidate();
  }

  // ---------- trimming ----------
  private beginTrim(id: string, edge: 'l' | 'r', x: number) {
    const f = findClip(get().project, id)!;
    if (player.playing) player.pause();
    const p = get().project, main = f.track.kind === 'main' && !p.gaps;
    let ids: string[] = [];
    if (f.clip.group && !(get().sel.length === 1 && get().sel[0] === id)) {
      select(id); const e = this.ends();
      if (e && Math.abs(edge === 'l' ? e.l.start - f.clip.start : clipEnd(e.r) - clipEnd(f.clip)) < 0.02) ids = [...e.ids];
    }
    if (!ids.length && (get().sel.length !== 1 || get().sel[0] !== id)) set({ sel: [id] });
    const bases = ids.map((q) => structuredClone(findClip(p, q)!.clip)), mains = main || (!p.gaps && ids.some((q) => findClip(p, q)!.track.kind === 'main')), index = main && !ids.length ? f.index : Math.min(...ids.map((q) => { const o = findClip(p, q)!; return o.track.kind === 'main' ? o.index : Infinity; }), Infinity);
    const was = new Map<string, number>(); if (mains && edge === 'l') for (const t of p.tracks) if (t.kind !== 'main') for (const c of t.clips) was.set(c.id, c.start);
    this.g = { m: 'trim', id, ids, bases, from: edge === 'l' ? f.clip.start : clipEnd(f.clip), was, edge, base: structuredClone(f.clip), next: structuredClone(f.track.clips[f.index + 1]?.trans ?? null), main: mains, index, x0: x, sx0: this.sx, pts: snapPoints(p, get().sound, new Set([id, ...ids]), player.now()), d: 0, want: 0, snap: null, back: player.now() };
    this.free = true; hold(); tick();
    this.wake();
  }
  private trimTo(p: Project, g: Trim, d: number) {
    const f = findClip(p, g.id); if (!f) return;
    if (g.ids.length) {
      for (const b of g.bases) { const o = findClip(p, b.id); if (o) o.track.clips[o.index] = structuredClone(b); }
      ops.normalize(p); g.d = d ? groups.trimAll(p, g.ids, g.edge, d) : 0;
      return;
    }
    f.track.clips[f.index] = structuredClone(g.base);
    const nx = f.track.clips[f.index + 1]; if (g.main && nx) nx.trans = structuredClone(g.next);
    if (d) g.d = ops.trim(p, g.id, g.edge, d); else g.d = 0;
  }
  private stepTrim(g: Trim, pt: Pt, dt: number) {
    const v = this.scrollAt(pt.x, dt);
    if (v) this.sx = clamp(this.sx + v, 0, Math.max(this.sx, this.dur * this.zoom + (this.phone ? 0 : 200)));
    const from = g.from;
    let to = from + (pt.x - g.x0 + this.sx - g.sx0) / this.zoom, snap: number | null = null;
    if (get().snap && Math.abs(pt.x - g.x0) > 2) snap = nearest(g.pts, to, 9 / this.zoom);
    if (snap !== null) to = snap;
    if (Math.abs(to - from - g.want) > 1e-5) {
      g.want = to - from;
      edit((p) => this.trimTo(p, g, g.want), 'trim');
      const c = findClip(get().project, g.id)!.clip, fps = get().project.fps;
      if (snap !== null && Math.abs(g.d - g.want) > 0.002) snap = null; // the clip ran out before the snap point
      if (snap !== g.snap && snap !== null) tick();
      this.easing = true;
      this.seek(g.edge === 'l' ? c.start + 0.001 : Math.max(c.start, clipEnd(c) - 0.5 / fps));
      this.tipAt(`${secs(c.dur)}  ${g.d > 0 ? '+' : g.d < 0 ? '\u2212' : ''}${Math.abs(g.d).toFixed(2)}s`, clamp(this.X(from + g.d), 40, this.W - 40));
    } else snap = g.snap;
    g.snap = snap; this.dirty = true;
    return v !== 0;
  }
  private endTrim(g: Trim) {
    settle();
    let t = this.phone ? this.sx / this.zoom : g.back;
    const p = get().project, cs = mainTrack(p).clips;
    if (g.main && g.edge === 'l' && g.d) {
      if (this.phone && t >= g.from + g.d - 0.01) {
        // Keep the picture under the playhead still: earlier clips close the gap instead.
        t -= g.d;
        cs.forEach((c, i) => this.cur.set(c.id, i < g.index ? c.start - g.d : c.start));
        for (const k of p.tracks) if (k.kind !== 'main') for (const c of k.clips) this.cur.set(c.id, this.pulled(g, c) ? c.start : c.start - g.d);
      } else { cs.forEach((c, i) => this.cur.set(c.id, i < g.index ? c.start : c.start + g.d)); for (const k of p.tracks) if (k.kind !== 'main') for (const c of k.clips) if (this.pulled(g, c)) this.cur.set(c.id, c.start + g.d); }
    }
    this.free = false; this.easing = true;
    this.seek(clamp(t, 0, projectDuration(p)));
  }
  private tipAt(s: string, x: number, y?: number) { const e = this.el.tip; if (e.textContent !== s) e.textContent = s; e.style.opacity = '1'; e.style.transform = `translate3d(${x}px,${y ?? 1}px,0) translateX(-50%)`; }

  // ---------- moving ----------
  private lift() {
    const g = this.g, pt = this.first(); if (g?.m === 'press' && g.hit.k === 'key' && pt) { if (keySel().several) chooseKeys(...this.keyAt(g.hit)); this.beginKeys(g.hit, pt.x); return; }
    if (g?.m !== 'press' || g.hit.k !== 'clip' || !pt) return;
    if (g.hit.row.track.locked) return;
    const id = g.hit.id; tick();
    if (player.playing) player.pause();
    if (g.hit.row.kind === 'main' && this.phone && !get().project.gaps) {
      select(id);
      const i = findClip(get().project, id)!.index;
      this.tile.clear();
      this.g = this.lastSort = { m: 'sort', id, from: i, to: i, scroll: i * (SLOT + SGAP) - (pt.x - SLOT / 2), x: pt.x };
    } else { if (!get().sel.includes(id)) select(id); this.beginMove(id, pt.x, pt.y); }
    this.invalidate();
  }
  private beginMove(id: string, x: number, y: number) {
    const s = get(), packs = !s.project.gaps; let f = findClip(s.project, id)!; if (f.track.locked) { this.g = null; return; }
    if (player.playing) player.pause();
    // A group that holds main clips is carried by them: the main track only has an order, not free times.
    if (packs && f.track.kind !== 'main' && s.sel.includes(id) && groups.groupOf(s.project, s.sel)) { const m = mainTrack(s.project).clips.find((c) => s.sel.includes(c.id)); if (m) { id = m.id; f = findClip(s.project, id)!; } }
    const main = f.track.kind === 'main' && packs, group = s.sel.includes(id) && s.sel.length > 1;
    const ids = group ? s.sel.filter((q) => { const o = findClip(s.project, q); return o && !o.track.locked && (o.track.kind === 'main' && packs) === main; }) : [id];
    const skip = new Set(ids), row = this.rows.find((r) => r.id === f.track.id)!;
    this.g = { m: 'move', id, ids, skip, clip: f.clip, main, grab: this.T(x) - f.clip.start, gy: y - this.rowY(row), w0: 0, pts: snapPoints(s.project, s.sound, skip, player.now()), to: main ? { k: 'main', index: f.index } : { k: 'track', id: f.track.id, start: f.clip.start }, at: f.clip.start, y: this.rowY(row), snap: null };
    this.wake();
  }
  private stepMove(g: Move, pt: Pt, dt: number) {
    const v = this.scrollAt(pt.x, dt);
    if (v) { if (this.phone) this.seek(clamp(player.now() + v / this.zoom, 0, this.dur)); else this.sx = clamp(this.sx + v, 0, this.dur * this.zoom + 200); if (this.phone) this.sx = player.now() * this.zoom; }
    // Many tracks: dragging to the top or bottom edge scrolls them.
    if (this.maxSy) { const q = pt.y < this.rh + 22 ? -0.25 : pt.y > this.H - 18 ? 0.25 : 0; if (q) this.sy = clamp(this.sy + q * dt, 0, this.maxSy); }
    const p = get().project, k = g.clip, dur = k.dur, canSnap = get().snap;
    let t = this.T(pt.x) - g.grab, snap: number | null = null;
    if (canSnap) { const a = nearest(g.pts, t, 9 / this.zoom), b = nearest(g.pts, t + dur, 9 / this.zoom); if (a !== null && (b === null || Math.abs(a - t) <= Math.abs(b - t - dur))) { t = a; snap = a; } else if (b !== null) { t = b - dur; snap = b; } }
    const over = this.rows.find((r) => { const y = this.rowY(r); return pt.y >= y - GAP / 2 && pt.y < y + r.h + GAP / 2; });
    const kind = ops.trackKindFor(k), picture = k.kind === 'video' || k.kind === 'image';
    let to: Target, y = pt.y - g.gy;
    if (g.ids.length > 1 && !g.main) {
      let least = Infinity; for (const id of g.ids) least = Math.min(least, findClip(p, id)!.clip.start);
      t = Math.max(t, k.start - least); to = { k: 'shift', dt: t - k.start };
    } else if (picture && !p.gaps && (over?.kind === 'main' && !over.track.locked || g.ids.length > 1)) {
      const rest = mainTrack(p).clips.filter((c) => !g.skip.has(c.id)), px = this.T(pt.x);
      // Judged against the clips as they stand now, gap included, so they do not flutter around the pointer.
      let i = 0; while (i < rest.length && px > (this.aim?.get(rest[i].id) ?? rest[i].start) + rest[i].dur / 2) i++;
      to = { k: 'main', index: i }; snap = null; t = this.T(pt.x) - g.grab;
    } else {
      t = Math.max(0, t);
      // The very edge of another row means "a new track here".
      const lip = over ? Math.min(7, over.h * 0.16) : 0, oy = over ? pt.y - this.rowY(over) : 0;
      const same = over && (over.kind === kind || (over.kind === 'main' && picture)) && !over.track.locked && (over.track.clips.some((c) => g.skip.has(c.id)) || (oy > lip && oy < over.h - lip)) ? over : null;
      const s = same ? slotOn(same.track, t, dur, g.skip, Math.max(46 / this.zoom, 0.05)) : null;
      if (same && s !== null) { if (Math.abs(s - t) > 1e-4) snap = s > t ? s : s + dur; to = { k: 'track', id: same.id, start: s }; t = s; y += (this.rowY(same) - y) * 0.75; } else if (same?.kind === 'main') {
        // No room for it here: it goes in at the nearest cut and the rest makes way.
        const rest = same.track.clips.filter((c) => !g.skip.has(c.id)); let i = 0; while (i < rest.length && this.T(pt.x) > rest[i].start + rest[i].dur / 2) i++;
        to = { k: 'main', index: i }; snap = null;
      } else {
        const mine = this.rows.filter((r) => (kind === 'audio' ? r.kind === kind : r.kind !== 'audio' && r.kind !== 'main')); // a picture layer may go between any others
        let before: string | null = null, ly: number;
        if (mine.length) { const n = mine.find((r) => pt.y < this.rowY(r) + r.h / 2); if (n) { before = n.id; ly = this.rowY(n) - GAP / 2; } else { const l = mine[mine.length - 1]; ly = this.rowY(l) + l.h + GAP / 2; } } else { const n = this.rows.find((r) => ORDER[r.kind] > ORDER[kind]); if (n) ly = this.rowY(n) - GAP / 2; else { const l = this.rows[this.rows.length - 1]; ly = this.rowY(l) + l.h + GAP / 2; } }
        to = { k: 'new', start: t, y: ly, before };
      }
    }
    const changed = to.k !== g.to.k || (to.k === 'main' && g.to.k === 'main' && to.index !== g.to.index) || (to.k === 'track' && g.to.k === 'track' && to.id !== g.to.id);
    if ((snap !== g.snap && snap !== null) || changed) tick();
    g.to = to; g.at = t; g.y = y; g.snap = snap;
    if (changed || !this.aim) this.aimMain(g);
    this.tipAt(to.k === 'main' ? `Position ${to.index + 1}` : label(Math.max(0, to.k === 'shift' ? k.start + to.dt : t)), clamp(this.X(t) + 24, 40, this.W - 40));
    this.dirty = true;
    return v !== 0;
  }
  /** Where main-track clips stand while one is held: closed up, with a gap where it would land. */
  private aimMain(g: Move) {
    const p = get().project, m = mainTrack(p).clips, aim = new Map<string, number>(); let at = 0, i = 0;
    if (p.gaps) { const rest = m.filter((c) => !g.skip.has(c.id)); this.aimGap = g.to.k === 'main' && g.to.index ? clipEnd(rest[g.to.index - 1]) : 0; this.aim = null; return; }
    let gap = 0; for (const id of g.ids) gap += g.main ? findClip(get().project, id)!.clip.dur : g.clip.dur;
    for (const c of m) { if (g.skip.has(c.id)) continue; if (g.to.k === 'main' && g.to.index === i) { this.aimGap = at; at += gap; } aim.set(c.id, at); at += c.dur; i++; }
    if (g.to.k === 'main' && g.to.index >= i) this.aimGap = at;
    this.aim = aim; this.easing = true;
  }
  private endMove(g: Move) {
    const { to } = g; this.aim = null; this.easing = true;
    const f = findClip(get().project, g.id); if (!f) return;
    const same = to.k === 'track' ? to.id === f.track.id && Math.abs(to.start - f.clip.start) < 1e-4 : to.k === 'shift' ? Math.abs(to.dt) < 1e-4 : to.k === 'main' && g.main && g.ids.length === 1 && to.index === f.index;
    if (same) return;
    settle();
    const sel = get().sel, group = sel.includes(g.id) && !!groups.groupOf(get().project, sel);
    edit((p) => {
      if (to.k === 'main') {
        if (g.main) groups.reorder(p, group ? sel : g.ids, to.index); else ops.move(p, g.id, 0, 'main', to.index);
      } else if (to.k === 'track') ops.move(p, g.id, to.start, to.id);
      else if (to.k === 'shift') {
        groups.moveAll(p, g.ids, to.dt);
      } else {
        ops.move(p, g.id, to.start, 'new');
        if (findClip(p, g.id)!.track.kind !== 'audio') { ops.stack(p, g.id, to.before ?? mainTrack(p).id, true); return; } // rows run front to back on screen
        const i = p.tracks.findIndex((t) => t.clips.some((c) => c.id === g.id)), [t] = p.tracks.splice(i, 1), b = p.tracks.findIndex((q) => q.id === to.before); p.tracks.splice(b >= 0 ? b : p.tracks.length, 0, t);
      }
    });
    settle();
    this.cur.set(g.id, g.at);
  }

  private stepSort(g: Sort, pt: Pt, dt: number) {
    const v = this.scrollAt(pt.x, dt), n = mainTrack(get().project).clips.length;
    if (v) g.scroll = clamp(g.scroll + v, Math.min(g.scroll, -this.W / 2), Math.max(g.scroll, n * (SLOT + SGAP) - this.W / 2));
    g.x = pt.x;
    const to = clamp(Math.floor((pt.x + g.scroll) / (SLOT + SGAP)), 0, n - 1);
    if (to !== g.to) { g.to = to; tick(); }
    this.dirty = true;
    return true;
  }
  private endSort(g: Sort) {
    if (g.to === g.from) return;
    settle();
    const sel = get().sel, all = groups.groupOf(get().project, sel) ? sel : [g.id];
    edit((p) => groups.reorder(p, all, Math.min(g.to, mainTrack(p).clips.filter((c) => !all.includes(c.id)).length)));
    settle();
    const c = findClip(get().project, g.id)!.clip;
    for (const k of mainTrack(get().project).clips) this.cur.set(k.id, k.start);
    this.seek(c.start + 0.001);
  }

  // ---------- files dragged in ----------
  onFiles: (f: File[], t: number, main: boolean) => void = () => {};
  onAsset: (id: string, t: number, main: boolean) => void = () => {};
  private dragOver = (e: DragEvent) => {
    const ty = e.dataTransfer?.types; if (!ty || !(ty.includes('Files') || ty.includes('application/x-epic-asset'))) return;
    e.preventDefault(); e.stopPropagation(); e.dataTransfer!.dropEffect = 'copy';
    this.drop = this.dropAt(e); this.invalidate();
  };
  private dropAt(e: DragEvent) {
    const { x, y } = this.at(e), m = this.rows.find((r) => r.kind === 'main'), my = m ? this.rowY(m) : 0, main = !m || y > my - 14;
    let t = Math.max(0, this.T(x));
    if (main) { const p = get().project, i = ops.insertIndexAt(p, t), cs = mainTrack(p).clips; t = cs[i]?.start ?? (cs.length ? clipEnd(cs[cs.length - 1]) : 0); } else if (get().snap) t = nearest(snapPoints(get().project, get().sound, new Set(), player.now()), t, 9 / this.zoom) ?? t;
    return { t, main };
  }
  private dropped = (e: DragEvent) => {
    if (!this.drop || !e.dataTransfer) return;
    e.preventDefault(); e.stopPropagation();
    const at = this.dropAt(e), fs = [...e.dataTransfer.files], id = e.dataTransfer.getData('application/x-epic-asset');
    this.drop = null; this.invalidate();
    if (id) this.onAsset(id, at.t, at.main); else if (fs.length) this.onFiles(fs, at.t, at.main);
  };
}
const label = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(2).padStart(5, '0')}`;
export { icon, pxPerSource };
/** The timeline on screen now, for the toolbar's zoom and fit. */
export const live: { view: TimelineView | null } = { view: null };
