// Handles over the preview. The picture itself is drawn by the engine; this file places a box over it,
// turns fingers into edits (one per frame at most) and shows guides. No React in here.
import { type Clip, type Mask, type Project, clamp, clipEnd, findClip, keyed, live, mainTrack } from '../../core/model.ts';
import * as ops from '../../core/ops.ts';
import { fitted, leaning } from '../../core/geometry.ts';
import { groupOf } from '../../core/groups.ts';
import { assetOf } from '../../core/model.ts';
import { show as showFraming } from './framing.ts';
import { act, edit, editClip, get, hold, player, previewAs, primary, select, set, settle, showPreview, subscribe, tapSelect } from '../store.ts';
import { isPhone, tick } from '../phone.ts';
import { onFonts } from '../../engine/fonts.ts';
import { type Box, boxAt, handled, extent, forgetText, inside, pickAt } from './shape.ts';
import { endPick, setStageUi, stageUi } from './ui.ts';

/** What the way back and Export take at the top of a phone. */
const HEAD = 50;
export interface Parts { host: HTMLElement; frame: HTMLElement; layer: HTMLElement; box: HTMLElement; dots: HTMLElement[]; rot: HTMLElement; gx: HTMLElement; gy: HTMLElement; tip: HTMLElement; mask: HTMLElement; maskDots: HTMLElement[]; crop: HTMLElement; cropBox: HTMLElement; loupe: HTMLElement }
interface Pt { x: number; y: number; x0: number; y0: number; touch: boolean }
type G =
  | { m: 'press'; hit: string | null; ed: string | null; time: number }
  | { m: 'drag'; id: string; mates: { id: string; x: number; y: number }[]; b: Box; x: number; y: number; ax: number; ay: number; sx: number | null; sy: number | null }
  | { m: 'scale' | 'rotate'; id: string; b: Box; v: number; d0: number; a0: number; stuck: boolean; sign?: string }
  | { m: 'pinch'; id: string; b: Box; x: number; y: number; s: number; r: number; d0: number; a0: number; mx: number; my: number; stuck: boolean }
  | { m: 'mask'; id: string; how: string; k: Mask; b: Box; sx: number; sy: number }
  | { m: 'crop'; id: string; how: string; r: [number, number, number, number] }
  | { m: 'pick' };

const CROP_SCALE = 0.9;
const solo = (p: Project, c: Clip, over: Partial<Clip>): Project => ({ ...p, bg: { ...p.bg, type: 'color', color: '#0d0d0d' }, tracks: [{ ...mainTrack(p), hidden: false, clips: [{ ...c, trans: null, effect: '', animIn: '', animOut: '', animLoop: '', ...over }] }] });

export class StageView {
  private W = 0; private H = 0; private fx = 0; private fy = 0; private fw = 1; private fh = 1;
  private g: G | null = null; private pts = new Map<number, Pt>();
  private raf = 0; private todo: (() => void) | null = null; private offs: (() => void)[] = [];
  private seen = get(); private lastTap = { t: 0, id: '' }; private sizeTimer = 0; private sized = '';
  private pix: { d: Uint8Array; w: number; h: number } | null = null; private pixKey = ''; private mode = 'none';

  constructor(private el: Parts, private editText: (id: string) => void) {
    const h = el.host;
    const on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { h.addEventListener(k, f as EventListener, o); this.offs.push(() => h.removeEventListener(k, f as EventListener)); };
    on('pointerdown', this.down); on('pointermove', this.moved); on('pointerup', this.up); on('pointercancel', this.lost); on('wheel', this.wheel, { passive: false });
    for (const k of ['gesturestart', 'gesturechange']) { const f = (e: Event) => e.preventDefault(); h.addEventListener(k, f, { passive: false }); this.offs.push(() => h.removeEventListener(k, f)); }
    const ro = new ResizeObserver(() => this.layout()); ro.observe(h); this.offs.push(() => ro.disconnect());
    { let q: MediaQueryList | null = null; const moved = () => { q?.removeEventListener('change', moved); q = matchMedia(`(resolution: ${devicePixelRatio || 1}dppx)`); q.addEventListener('change', moved); this.layout(); }; moved(); this.offs.push(() => q?.removeEventListener('change', moved)); } // another screen, or the page made larger
    this.offs.push(subscribe(this.onStore), player.subscribe(() => this.wake()));
    onFonts(() => { forgetText(); this.wake(); });
    this.layout(); this.enter();
  }
  close() { cancelAnimationFrame(this.raf); clearTimeout(this.sizeTimer); for (const f of this.offs) f(); if (previewAs.f) { previewAs.f = null; showPreview(); } }

  private onStore = () => {
    const s = get(), o = this.seen; this.seen = s;
    if (s.project.width !== o.project.width || s.project.height !== o.project.height) this.layout();
    if (s.mode !== o.mode || (s.mode !== 'none' && s.sel !== o.sel)) this.enter();
    if (s.project !== o.project || s.sel !== o.sel || s.mode !== o.mode) this.wake();
  };
  private wake() { if (!this.raf) this.raf = requestAnimationFrame(this.frame); }
  private frame = () => { this.raf = 0; const f = this.todo; this.todo = null; if (f) f(); this.place(); };
  /** Runs once in the next frame; a newer move replaces it. */
  private soon(f: () => void) { this.todo = f; this.wake(); }

  /** Fits the project's shape into the space there is. */
  private layout() {
    const r = this.el.host.getBoundingClientRect(), p = get().project; if (!r.width || !r.height) return;
    this.W = r.width; this.H = r.height;
    // An upright picture on a phone shares its room with the way back and Export: it stands between them or below them, whichever shows it larger.
    const pad = stageUi().full ? 0 : isPhone() ? 5 : 14, corners = !stageUi().full && !!this.el.host.closest('.phone.tall'), fit = (side: number, top: number) => Math.min((this.W - side * 2) / p.width, (this.H - top - pad) / p.height);
    const below = corners && fit(pad, HEAD) > fit(60, pad), top = below ? HEAD : pad, k = corners && !below ? fit(60, pad) : fit(pad, top);
    // All in whole points of the screen, also where one of them is not a whole pixel of the page (a PC set to 125 or 150%). Otherwise the browser shifts the picture by a part of a point, and it goes soft.
    const D = devicePixelRatio || 1, whole = (v: number) => Math.round(v * D) / D, on = (v: number, from: number) => Math.round((from + v) * D) / D - from;
    this.fw = Math.max(1, whole(p.width * k)); this.fh = Math.max(1, whole(p.height * k));
    this.fx = on((this.W - this.fw) / 2, r.left); this.fy = on(top + (this.H - top - pad - this.fh) / 2, r.top);
    { const s = this.el.frame.style; s.left = `${this.fx}px`; s.top = `${this.fy}px`; s.width = `${this.fw}px`; s.height = `${this.fh}px`; }
    const send = () => {
      const d = Math.min(isPhone() ? 2 : 3, devicePixelRatio || 1), q = Math.min(1, (isPhone() ? 1920 : 2560) / Math.max(this.fw * d, this.fh * d)), w = this.fw * d * q, h = this.fh * d * q, key = `${Math.round(w)}x${Math.round(h)}`;
      if (key !== this.sized) { this.sized = key; player.resize(w, h); }
    };
    clearTimeout(this.sizeTimer);
    if (!this.sized) send(); else this.sizeTimer = window.setTimeout(send, 140);
    this.wake();
  }

  // ---------- drawing the handles ----------
  private px(v: number) { return (v * this.fw) / get().project.width; } // project pixels to screen
  private put(e: HTMLElement, x: number, y: number, w: number, h: number, rot = 0) { const s = e.style; s.width = `${w.toFixed(1)}px`; s.height = `${h.toFixed(1)}px`; s.transform = `translate(${(x - w / 2).toFixed(1)}px,${(y - h / 2).toFixed(1)}px) rotate(${rot.toFixed(2)}deg)`; }
  private spot(e: HTMLElement, x: number, y: number) { e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
  /** The furthest point from (x,y) towards (dx,dy), at most that far, that is still on the stage. */
  private reach(x: number, y: number, dx: number, dy: number, m = 15): [number, number] {
    let k = 1;
    if (x + dx < m) k = Math.min(k, (m - x) / dx); if (x + dx > this.W - m) k = Math.min(k, (this.W - m - x) / dx);
    if (y + dy < m) k = Math.min(k, (m - y) / dy); if (y + dy > this.H - m) k = Math.min(k, (this.H - m - y) / dy);
    k = clamp(k, 0, 1); return [x + dx * k, y + dy * k];
  }
  /** Beside an upright picture the way back and Export stand in the upper corners: a handle that would lie there slides down along its side. */
  private clear(p: [number, number], to: [number, number]): [number, number] {
    if (!this.el.host.closest('.phone.tall') || stageUi().full) return p;
    const low = 72, [x, y] = p; if (y >= low || (x > 68 && x < this.W - 84) || to[1] <= low) return p;
    const k = (low - y) / (to[1] - y); return [x + (to[0] - x) * k, low];
  }
  private signs = '';
  /** A tap on a corner that carries a sign. */
  private sign(what: string | undefined, id: string) { const c = findClip(get().project, id)?.clip; if (!c) return; tick(); if (what === 'close') act.remove(); else if (what === 'duplicate') act.duplicate(); else if (what === 'edit') this.editText(id); else if (what === 'anim') set({ sheet: 'i:anim', inspect: 'anim' }); }
  private target() {
    const s = get(); if (s.sel.length !== 1 || stageUi().full) return null;
    const f = findClip(s.project, s.sel[0]);
    return f && !f.track.hidden ? f : null;
  }
  /** The frame for the handles. On a cut the picture is already the next clip's, so this one has none there; text without a word yet has nothing to hold. */
  private boxNow(): { c: Clip; b: Box; locked: boolean } | null { const f = this.target(); if (f && !handled(get().project, f.clip, player.time)) return null; const b = f && (f.clip.kind !== 'fx' || get().mode === 'mask') && boxAt(get().project, f.clip, player.time); return f && b ? { c: f.clip, b, locked: f.track.locked } : null; }

  private place() {
    const { el } = this, { mode, project: p } = get(), q = player.playing ? null : this.boxNow();
    const show = !!q && (mode === 'none' || mode === 'mask');
    el.box.classList.toggle('show', show); el.box.classList.toggle('soft', mode === 'mask');
    const free = show && mode === 'none' && !q!.locked;
    for (const d of el.dots) d.classList.toggle('show', free); const signs = free && isPhone() ? signsFor(p, q!.c) : ''; if (signs !== this.signs) { this.signs = signs; el.dots.forEach((d, i) => { const s = signs ? signs.split(' ')[i] : 'none'; d.dataset.sign = s === 'none' ? '' : s; }); } el.rot.classList.toggle('show', free);
    if (show) {
      const { b } = q!, x = this.fx + this.px(b.cx), y = this.fy + this.px(b.cy), w = this.px(b.w), h = this.px(b.h), a = (b.rot * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a);
      this.put(el.box, x, y, w, h, b.rot);
      if (free) {
const at = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const u = (i * (this.signs ? Math.max(w, 60) : w)) / 2, v = (j * (this.signs ? Math.max(h, 54) : h)) / 2; return this.reach(x, y, u * co - v * si, u * si + v * co, 7); });
        at.forEach((z, n) => this.spot(el.dots[n], ...this.clear(z, at[3 - n])));
        const d = h / 2 + 30, z = this.reach(x, y, -si * d, co * d, 22); this.spot(el.rot, z[0], z[1]);
      }
      if (mode === 'mask') this.placeMask(live(q!.c, player.time - q!.c.start), w, h);
    }
    el.mask.classList.toggle('show', show && mode === 'mask' && q!.c.mask.shape !== 'none');
    const c = mode === 'crop' ? this.target()?.clip : null;
    el.crop.classList.toggle('show', !!c); el.crop.classList.toggle('lean', !!c?.crop.a);
    if (c) {
      const [x, y, w, h] = this.picture(p, c), [l, t, r, b] = this.cropRect(live(c, player.time - c.start));
      this.put(el.crop, x + w / 2, y + h / 2, w, h);
      const s = el.cropBox.style; s.left = `${l * 100}%`; s.top = `${t * 100}%`; s.right = `${(1 - r) * 100}%`; s.bottom = `${(1 - b) * 100}%`;
    }
    const g = this.g, gx = g?.m === 'drag' ? g.sx : null, gy = g?.m === 'drag' ? g.sy : null;
    el.gx.classList.toggle('show', gx !== null); el.gy.classList.toggle('show', gy !== null);
    if (gx !== null) el.gx.style.transform = `translateX(${clamp(this.px(gx), 0, this.fw - 1)}px)`;
    if (gy !== null) el.gy.style.transform = `translateY(${clamp(this.px(gy), 0, this.fh - 1)}px)`;
  }
  private say(s: string) { const t = this.el.tip; if (t.textContent !== s) t.textContent = s; t.classList.toggle('show', !!s); }

  // ---------- modes ----------
  private enter() {
    const { mode } = get(), c = primary(), pic = c && (c.kind === 'video' || c.kind === 'image');
    this.el.host.dataset.mode = mode; this.pix = null; this.pixKey = '';
    if (mode === 'pick' && stageUi().pick) { if (player.playing) player.pause(); if (previewAs.f) { previewAs.f = null; showPreview(); } this.mode = mode; this.el.loupe.classList.remove('show'); requestAnimationFrame(() => requestAnimationFrame(() => void this.grab())); this.wake(); return; }
    if (this.mode === 'pick' && stageUi().pick) setStageUi({ pick: null });
    if (mode !== 'none' && !pic && !(mode === 'mask' && c?.kind === 'fx')) { set({ mode: 'none' }); return; }
    if (c && mode !== 'none' && (player.time < c.start || player.time >= clipEnd(c))) player.seek(clamp(player.time, c.start + 0.001, clipEnd(c) - 0.02));
    if (mode !== 'none' && player.playing) player.pause();
    if (mode === 'detail' || mode === 'match') { this.mode = mode; showFraming(); this.wake(); return; }
    // Cropping shows the whole picture; colour picking shows it before anything was keyed out.
    const id = c?.id, f = mode === 'crop' ? (p: Project) => { const k = findClip(p, id)?.clip; return k ? solo(p, k, { kf: {}, ...this.leaned(p, live(k, player.time - k.start)), opacity: 1, blend: 'normal', fit: 'contain', crop: { l: 0, t: 0, r: 0, b: 0 }, mask: { ...k.mask, shape: 'none' } }) : p; }
      : mode === 'pick' ? (p: Project) => { const k = findClip(p, id)?.clip; return k ? solo(p, k, { blend: 'normal', chroma: { ...k.chroma, on: false }, cutout: false }) : p; } : null;
    if (f || previewAs.f) { previewAs.f = f; showPreview(); }
    if (mode === 'crop' && this.mode !== 'crop') setStageUi({ ratio: 0 });
    if (mode === 'mask' && c && c.mask.shape === 'none') editClip(c.id, (k) => { k.mask.shape = 'circle'; });
    if (mode === 'pick') { this.el.loupe.classList.remove('show'); requestAnimationFrame(() => requestAnimationFrame(() => void this.grab())); }
    this.mode = mode; this.wake();
  }
  private async grab() {
    const p = get().project, k = 420 / Math.max(p.width, p.height), w = Math.round((p.width * k) / 2) * 2, h = Math.round((p.height * k) / 2) * 2, key = `${player.time}`;
    if (this.pixKey === key) return;
    this.pixKey = key;
    try { const d = await player.remote.call<Uint8Array>('pixels', [player.time, w, h]); if (get().mode === 'pick' && this.pixKey === key) this.pix = { d, w, h }; } catch { this.pixKey = ''; }
  }

  /** How the whole picture lies while cropping: turned under the frame as far as it is to be straightened. */
  private leaned(p: Project, c: Clip) {
    if (!c.crop.a) return { x: 0, y: 0, scale: CROP_SCALE, rotation: 0 };
    const a = assetOf(p, c), aw = a?.width || 16, ah = a?.height || 9, [w, h] = fitted({ ...c, fit: 'contain', crop: { l: 0, t: 0, r: 0, b: 0 } }, aw, ah, p.width, p.height), [co, si] = leaning(c.crop, aw / ah), z = Math.hypot(co, si), way = c.flipH !== c.flipV ? -1 : 1;
    const [l, t, r, b] = this.cropRect(c), X = ((l + r) / 2 - 0.5) * w * CROP_SCALE, Y = ((t + b) / 2 - 0.5) * h * CROP_SCALE, C = co / z / z, S = (way * si) / z / z;
    return { x: (X - (C * X - S * Y)) / p.width, y: (Y - (S * X + C * Y)) / p.height, scale: CROP_SCALE / z, rotation: way * c.crop.a };
  }
  /** Where the whole picture sits while cropping, on screen. */
  private picture(p: Project, c: Clip): [number, number, number, number] {
    const a = assetOf(p, c), [w, h] = fitted({ ...c, fit: 'contain', crop: { l: 0, t: 0, r: 0, b: 0 } }, a?.width || 16, a?.height || 9, p.width, p.height);
    const W = this.px(w * CROP_SCALE), H = this.px(h * CROP_SCALE);
    return [this.fx + (this.fw - W) / 2, this.fy + (this.fh - H) / 2, W, H];
  }
  private cropRect(c: Clip): [number, number, number, number] { const q = c.crop, l = c.flipH ? q.r : q.l, r = c.flipH ? q.l : q.r, t = c.flipV ? q.b : q.t, b = c.flipV ? q.t : q.b; return [l, t, 1 - r, 1 - b]; }

  private placeMask(c: Clip, w: number, h: number) {
    const m = c.mask, { mask } = this.el; if (m.shape === 'none') return;
    const line = m.shape === 'linear' || m.shape === 'mirror', far = Math.hypot(w, h) * 1.2, mw = line ? far : m.w * w, mh = m.shape === 'linear' ? 0 : m.h * h;
    mask.dataset.shape = m.shape;
    this.put(mask, w / 2 + m.x * w, h / 2 + m.y * h, mw, mh, m.rotation);
    const [size, rot] = this.el.maskDots;
    this.spot(size, line ? mw / 2 : mw, mh); size.classList.toggle('show', m.shape !== 'linear');
    this.spot(rot, mw / 2, Math.max(-Math.max(26, 0), -26)); rot.classList.toggle('show', m.shape !== 'circle' || Math.abs(m.w * w - m.h * h) > 1);
  }

  // ---------- pointers ----------
  private at(e: { clientX: number; clientY: number }) { const r = this.el.host.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  private inProject(x: number, y: number): [number, number] { const k = get().project.width / this.fw; return [(x - this.fx) * k, (y - this.fy) * k]; }
  private angle(b: Box, x: number, y: number) { const [u, v] = this.inProject(x, y); return (Math.atan2(v - b.cy, u - b.cx) * 180) / Math.PI; }
  private dist(b: Box, x: number, y: number) { const [u, v] = this.inProject(x, y); return Math.hypot(u - b.cx, v - b.cy); }

  private down = (e: PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, input, textarea')) return;
    const { x, y } = this.at(e), touch = e.pointerType === 'touch', s = get();
    try { this.el.host.setPointerCapture(e.pointerId); } catch { /* the pointer already left */ }
    this.pts.set(e.pointerId, { x, y, x0: x, y0: y, touch });
    if (s.mode === 'pick') { this.g = { m: 'pick' }; void this.grab(); this.aim(x, y); return; }
    const h = (e.target as HTMLElement).closest<HTMLElement>('[data-h]')?.dataset.h, now = this.boxNow();
    if (this.pts.size === 2) {
      if (s.mode !== 'none' || !now || now.locked || (this.g && this.g.m !== 'press' && this.g.m !== 'drag')) return;
      const [a, b] = [...this.pts.values()], c = now.c, l = player.time - c.start;
      if (this.g?.m !== 'drag') hold();
      this.g = { m: 'pinch', id: c.id, b: now.b, x: keyed(c, 'x', l), y: keyed(c, 'y', l), s: keyed(c, 'scale', l), r: keyed(c, 'rotation', l), d0: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), a0: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, stuck: false };
      this.wake();
      return;
    }
    if (this.pts.size > 2) return;
    if (s.mode === 'crop') { const c = this.target()?.clip; if (c && h) { hold(); this.g = { m: 'crop', id: c.id, how: h, r: this.cropRect(live(c, player.time - c.start)) }; } return; }
    if (s.mode === 'mask') {
      if (!now) return;
      const k = live(now.c, player.time - now.c.start).mask, m = this.maskAt(now.b, x, y); hold();
      this.g = { m: 'mask', id: now.c.id, how: h ?? 'move', k: { ...k }, b: now.b, sx: m[0], sy: m[1] };
      return;
    }
    if (h && now && !now.locked) {
      const l = player.time - now.c.start, m = h === 'rot' ? 'rotate' : 'scale'; hold();
      this.g = { m, id: now.c.id, b: now.b, v: keyed(now.c, m === 'scale' ? 'scale' : 'rotation', l), d0: Math.max(4, this.dist(now.b, x, y)), a0: this.angle(now.b, x, y), stuck: false, sign: (e.target as HTMLElement).closest<HTMLElement>('[data-sign]')?.dataset.sign || undefined };
      return;
    }
    const [u, v] = this.inProject(x, y), k = get().project.width / this.fw;
    const hit = stageUi().full ? null : pickAt(s.project, player.time, u, v, touch ? 14 * k : 4 * k);
    this.g = { m: 'press', hit: hit?.id ?? null, ed: now && !now.locked && (touch || inside(now.b, u, v, 4 * k)) ? now.c.id : null, time: performance.now() };
  };

  private moved = (e: PointerEvent) => {
    const { x, y } = this.at(e), pt = this.pts.get(e.pointerId);
    if (!pt) { if (get().mode === 'pick') this.aim(x, y); return; }
    pt.x = x; pt.y = y;
    const g = this.g; if (!g) return;
    if ((g.m === 'scale' || g.m === 'rotate') && g.sign) { if (Math.hypot(x - pt.x0, y - pt.y0) < 7) return; g.sign = undefined; }
    if (g.m === 'press') {
      if (Math.hypot(x - pt.x0, y - pt.y0) < (pt.touch ? 6 : 3) || player.playing || stageUi().full) return;
      let id = g.ed; // a finger anywhere moves the selected clip
      if (!id) { const f = findClip(get().project, g.hit); if (!f || (pt.touch && f.track.kind === 'main')) return; id = f.clip.id; if (!get().sel.includes(id)) select(id); }
      const c = findClip(get().project, id)!.clip, b = boxAt(get().project, c, player.time); if (!b) return;
      const l = player.time - c.start; hold();
      const p = get().project, main = id, mates = groupOf(p, get().sel) ? get().sel.map((q) => findClip(p, q)!).filter((q) => q.clip.id !== main && q.track.kind !== 'main' && q.track.kind !== 'audio' && q.track.kind !== 'fx').map(({ clip: q }) => ({ id: q.id, x: keyed(q, 'x', player.time - q.start), y: keyed(q, 'y', player.time - q.start) })) : [];
      this.g = { m: 'drag', id, mates, b, x: keyed(c, 'x', l), y: keyed(c, 'y', l), ax: pt.x0, ay: pt.y0, sx: null, sy: null };
    }
    if (g.m === 'pick') { this.aim(x, y); return; }
    this.soon(() => this.step());
  };

  private step() {
    const g = this.g, pt = this.pts.values().next().value as Pt | undefined; if (!g || !pt) return;
    const p = get().project, k = p.width / this.fw;
    const put = (id: string, v: Partial<Record<'x' | 'y' | 'scale' | 'rotation', number>>) => editClip(id, (c) => { const l = player.time - c.start; for (const n in v) ops.setProp(c, n as 'x', Math.round(v[n as 'x']! * 1e5) / 1e5, l); }, 'stage');
    if (g.m === 'drag') {
      let dx = (pt.x - g.ax) * k, dy = (pt.y - g.ay) * k; const tol = 7 * k, [ex, ey] = extent(g.b), was = [g.sx, g.sy];
      const stick = (c: number, half: number, size: number): [number, number | null] => { // [shift, guide]
        const at: [number, number][] = [[size / 2 - c, size / 2]];
        // A picture as large as the canvas only sticks to the centre; its edges mean nothing until it is smaller.
        if (Math.abs(half * 2 - size) > 2) at.push([half - c, 0], [size - half - c, size]);
        let best: [number, number | null] = [0, null], d = tol;
        for (const [s, line] of at) if (Math.abs(s) < d) { d = Math.abs(s); best = [s, line]; }
        return best;
      };
      g.sx = g.sy = null;
      if (get().snap) { const [a, lx] = stick(g.b.cx + dx, ex, p.width), [b, ly] = stick(g.b.cy + dy, ey, p.height); dx += a; dy += b; g.sx = lx; g.sy = ly; }
      if ((g.sx !== null && g.sx !== was[0]) || (g.sy !== null && g.sy !== was[1])) tick();
      if (!g.mates.length) put(g.id, { x: g.x + dx / p.width, y: g.y + dy / p.height });
      else edit((d) => { for (const q of [g, ...g.mates]) { const c = findClip(d, q.id)?.clip; if (c) for (const [n, v] of [['x', q.x + dx / p.width], ['y', q.y + dy / p.height]] as const) ops.setProp(c, n, Math.round(v * 1e5) / 1e5, player.time - c.start); } }, 'stage');
    } else if (g.m === 'scale') {
      let v = clamp((g.v * this.dist(g.b, pt.x, pt.y)) / g.d0, 0.05, 12); const on = Math.abs(v - 1) < 0.025; if (on) v = 1; if (on && !g.stuck) tick(); g.stuck = on;
      put(g.id, { scale: v }); this.say(`${Math.round(v * 100)}%`);
    } else if (g.m === 'rotate') { const v = this.turn(g, g.v + this.angle(g.b, pt.x, pt.y) - g.a0); put(g.id, { rotation: v }); this.say(`${Math.round(v)}\u00b0`); } else if (g.m === 'pinch') {
      const [a, b] = [...this.pts.values()]; if (!b) return;
      let s = clamp((g.s * Math.hypot(a.x - b.x, a.y - b.y)) / g.d0, 0.05, 12); if (Math.abs(s - 1) < 0.02) s = 1;
      let r = ((Math.atan2(b.y - a.y, b.x - a.x) - g.a0) * 180) / Math.PI; r = ((r + 540) % 360) - 180;
      if (Math.abs(r) < 4 && !g.stuck && g.r % 45 === 0) r = 0; // ignore the small twist of an ordinary pinch
      const turn = this.turn(g, g.r + r);
      put(g.id, { scale: s, rotation: turn, x: g.x + (((a.x + b.x) / 2 - g.mx) * k) / p.width, y: g.y + (((a.y + b.y) / 2 - g.my) * k) / p.height });
      this.say(turn !== g.r ? `${Math.round(s * 100)}%  ${Math.round(turn)}\u00b0` : `${Math.round(s * 100)}%`);
    } else if (g.m === 'mask') this.stepMask(g, pt); else if (g.m === 'crop') this.stepCrop(g, pt);
  }
  /** Rotation that rests at each eighth of a turn. */
  private turn(g: { stuck: boolean }, v: number) {
    v = ((v % 360) + 540) % 360 - 180;
    const n = Math.round(v / 45) * 45, on = Math.abs(v - n) < 3.5; if (on && !g.stuck) tick(); g.stuck = on;
    return on ? (n === -180 ? 180 : n) : v;
  }

  /** A screen point in the clip's own upright pixels, from its centre. */
  private maskAt(b: Box, x: number, y: number): [number, number] { const [u, v] = this.inProject(x, y), a = (-b.rot * Math.PI) / 180, dx = u - b.cx, dy = v - b.cy; return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]; }
  private stepMask(g: Extract<G, { m: 'mask' }>, pt: Pt) {
    const [x, y] = this.maskAt(g.b, pt.x, pt.y), { k, b } = g, n: Partial<Mask> = {}, mx = k.x * b.w, my = k.y * b.h;
    if (g.how === 'mrot') { const a0 = Math.atan2(g.sy - my, g.sx - mx), a = Math.atan2(y - my, x - mx); n.rotation = this.turn({ stuck: true }, k.rotation + ((a - a0) * 180) / Math.PI); this.say(`${Math.round(n.rotation)}\u00b0`); } else if (g.how === 'msize') {
      const a = (-k.rotation * Math.PI) / 180, u = Math.abs((x - mx) * Math.cos(a) - (y - my) * Math.sin(a)) * 2, v = Math.abs((x - mx) * Math.sin(a) + (y - my) * Math.cos(a)) * 2;
      if (k.shape !== 'mirror') n.w = clamp(u / b.w, 0.04, 3); n.h = clamp(v / b.h, 0.04, 3);
      if (k.shape === 'heart' || k.shape === 'star' || k.shape === 'circle') { const r = Math.max(u / (k.w * b.w), v / (k.h * b.h)); n.w = clamp(k.w * r, 0.04, 3); n.h = clamp(k.h * r, 0.04, 3); }
    } else { n.x = clamp(k.x + (x - g.sx) / b.w, -1, 1); n.y = clamp(k.y + (y - g.sy) / b.h, -1, 1); if (Math.abs(n.x * b.w) < b.w * 0.012) n.x = 0; if (Math.abs(n.y * b.h) < b.h * 0.012) n.y = 0; }
    editClip(g.id, (c) => { const l = player.time - c.start; for (const [p, v] of [['maskX', n.x], ['maskY', n.y], ['maskW', n.w], ['maskH', n.h], ['maskR', n.rotation]] as const) if (v !== undefined) ops.setProp(c, p, v, l); }, 'mask');
  }

  private stepCrop(g: Extract<G, { m: 'crop' }>, pt: Pt) {
    const p = get().project, c = findClip(p, g.id)?.clip; if (!c) return;
    const [, , w, h] = this.picture(p, c), dx = (pt.x - pt.x0) / w, dy = (pt.y - pt.y0) / h, MIN = 0.06;
    let [l, t, r, b] = g.r; const ratio = stageUi().ratio;
    if (g.how === 'cmove') { const x = clamp(dx, -l, 1 - r), y = clamp(dy, -t, 1 - b); l += x; r += x; t += y; b += y; } else {
      const H = g.how.slice(1); // a mix of l t r b
      if (H.includes('l')) l = clamp(l + dx, 0, r - MIN); if (H.includes('r')) r = clamp(r + dx, l + MIN, 1);
      if (H.includes('t')) t = clamp(t + dy, 0, b - MIN); if (H.includes('b')) b = clamp(b + dy, t + MIN, 1);
      if (ratio) {
        const f = (ratio * h) / w; // width per height in picture fractions
        let nw = r - l, nh = b - t; if (H === 't' || H === 'b' || (H.length === 2 && nh * f > nw)) nw = nh * f; else nh = nw / f;
        const left = H.includes('l'), up = H.includes('t'), maxW = left ? r : 1 - l, maxH = up ? b : 1 - t, z = Math.min(1, maxW / nw, maxH / nh); nw *= z; nh *= z;
        if (left) l = r - nw; else r = l + nw; if (up) t = b - nh; else b = t + nh;
      }
    }
    setCrop(g.id, [l, t, r, b]);
  }

  private colour(x: number, y: number) { const q = this.pix; if (!q) return null; const i = clamp(Math.floor(((x - this.fx) / this.fw) * q.w), 1, q.w - 2), j = clamp(Math.floor(((y - this.fy) / this.fh) * q.h), 1, q.h - 2); let r = 0, g = 0, b = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const o = ((j + v) * q.w + i + u) * 4; r += q.d[o]; g += q.d[o + 1]; b += q.d[o + 2]; } return `#${[r, g, b].map((n) => Math.round(n / 9).toString(16).padStart(2, '0')).join('')}`; }
  /** The colour that was tapped. A slow phone may still be reading the picture: the tap waits for it. */
  private async picked(x: number, y: number) {
    for (let i = 0; i < 100 && !this.pix && get().mode === 'pick'; i++) { if (!this.pixKey) void this.grab(); await new Promise((r) => setTimeout(r, 60)); }
    const c = get().mode === 'pick' ? this.colour(x, y) : null, k = primary(); if (!c) return;
    if (stageUi().pick) { tick(); endPick(c); return; }
    if (k) { tick(); editClip(k.id, (q) => { q.chroma.on = true; q.chroma.color = c; }); settle(); set({ mode: 'none' }); }
  }
  private aim(x: number, y: number) {
    const e = this.el.loupe, c = this.colour(x, y), ok = x >= this.fx && x <= this.fx + this.fw && y >= this.fy && y <= this.fy + this.fh;
    e.classList.toggle('show', !!c && ok); if (c) e.style.setProperty('--c', c); this.spot(e, x, y);
  }

  private up = (e: PointerEvent) => {
    const pt = this.pts.get(e.pointerId); if (!pt) return;
    if (this.todo) { const f = this.todo; this.todo = null; f(); }
    this.pts.delete(e.pointerId);
    const g = this.g; if (!g) return;
    if (g.m === 'pinch') { if (this.pts.size) return; this.end(); return; }
    if (this.pts.size) return;
    if (g.m === 'pick') { const { x, y } = e.clientX || e.clientY ? this.at(e) : pt; this.g = null; this.el.loupe.classList.remove('show'); void this.picked(x, y); return; }
    if ((g.m === 'scale' || g.m === 'rotate') && g.sign) { const { sign, id } = g; this.end(); this.sign(sign, id); return; }
    if (g.m !== 'press') { this.end(); return; }
    this.g = null;
    if (Math.hypot(pt.x - pt.x0, pt.y - pt.y0) > 12) return;
    if (player.playing || stageUi().full) { player.toggle(); return; }
    const now = performance.now(), twice = !!g.hit && this.lastTap.id === g.hit && now - this.lastTap.t < 350;
    this.lastTap = { t: now, id: g.hit ?? '' };
    if (g.hit) { if (get().sel.length !== 1 || get().sel[0] !== g.hit) tapSelect(g.hit); if (twice && findClip(get().project, g.hit)?.clip.kind === 'text') this.editText(g.hit); } else if (get().sel.length) { const s = get().sheet; set({ sel: [], sheet: s?.startsWith('i:') ? null : s }); }
  };
  private lost = (e: PointerEvent) => { this.pts.delete(e.pointerId); if (!this.pts.size && this.g) this.end(); };
  private end() { this.g = null; settle(); this.say(''); this.wake(); }

  /** Ctrl and wheel, or a trackpad pinch, scales the selected clip. */
  private wheel = (e: WheelEvent) => {
    e.preventDefault(); const n = this.boxNow(); if (!e.ctrlKey || !n || n.locked || get().mode !== 'none') return;
    const l = player.time - n.c.start, v = clamp(keyed(n.c, 'scale', l) * Math.exp(-clamp(e.deltaY, -50, 50) * 0.008), 0.05, 12);
    editClip(n.c.id, (c) => ops.setProp(c, 'scale', v, l), 'wheel');
  };
  relayout() { this.layout(); }
}

/** What the corners of a layer do when they are tapped, from the upper left round: as people know it from other editors. Dragged, they still change its size. */
const signsFor = (p: Project, c: Clip) => (mainTrack(p).clips.some((x) => x.id === c.id) || c.kind === 'fx' || c.kind === 'audio' ? '' : `close ${c.kind === 'text' ? 'edit' : 'anim'} none duplicate`);

/** Sets the crop from the rectangle as seen on screen, which a mirrored clip stores the other way round. */
export const setCrop = (id: string, [l, t, r, b]: [number, number, number, number]) => editClip(id, (c) => { const at = player.time - c.start; for (const [k, v] of [['cropL', c.flipH ? 1 - r : l], ['cropR', c.flipH ? l : 1 - r], ['cropT', c.flipV ? 1 - b : t], ['cropB', c.flipV ? t : 1 - b]] as const) ops.setProp(c, k, v, at); }, 'crop');
export { edit };
