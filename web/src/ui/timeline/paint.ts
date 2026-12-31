// Draws clips and the ruler on the timeline canvas. Nothing here keeps state between frames except small
// caches; every function takes screen coordinates in CSS pixels.
import { type Clip, type Project, clamp, clipEnd, spanFraction } from '../../core/model.ts';
import { EFFECTS, FILTERS, TRANSITIONS } from '../../core/catalog.ts';
import { drawSticker } from '../../engine/text.ts';
import { iconPath } from '../icons.tsx';
import type { Sound } from '../store.ts';
import { crowd, type Row, beatsOf, keysOf, pxPerSource, rulerStep } from './layout.ts';
import { MAX_LEVEL, MIN_LEVEL, type Thumbs } from './thumbs.ts';

export type Ctx = CanvasRenderingContext2D;
export interface Paint {
  c: Ctx; dpr: number; zoom: number; phone: boolean; project: Project; sound: Record<string, Sound>; thumbs: Thumbs;
  x0: number; x1: number; // painted range
}
/** The same colours as in theme.css: a canvas cannot read them from there cheaply. */
export const C = {
  bg: '#000000', row: '#121212', rowMain: '#181818', ink: '#f2f2f2', dim: '#b5b5b5', faint: '#979797', line: 'rgba(255,255,255,.09)', hot: '#266ff0', hotInk: '#ffffff', hotSoft: 'rgba(38,111,240,.2)',
  text: '#85601f', textInk: '#fff', audio: '#206a57', wave: '#7fcabd', fx: '#5a479c', sticker: '#7d3b63', media: '#34495e', over: '#7d3b63', mark: '#f5cd6b', chip: '#1d1d1d', shade: 'rgba(12,12,12,.72)',
};
const FONT = '"Geist Variable", Geist, system-ui, sans-serif';
export const font = (px: number, w = 500) => `${w} ${px}px ${FONT}`;
const F10 = font(10, 560), F11 = font(11, 520), F115 = font(11.5, 560), F12 = font(12.5, 560);

// Small things that repeat are drawn once onto a sheet and copied from there. Copies of one sheet go to the graphics
// chip as a single cheap step; fine curves and clipping to round shapes were most of the cost of a repaint.
const CELL = 64, SHEET = 1024;
/** Canvas pixels in a CSS pixel, set at the start of each repaint. */
export const screen = { dpr: 2 };
let sheet: { cv: HTMLCanvasElement; x: CanvasRenderingContext2D; at: Map<string, number> } | null = null;
const sprite = (c: Ctx, key: string, x: number, y: number, s: number, make: (q: CanvasRenderingContext2D, s: number) => void) => {
  if (!sheet || sheet.at.size >= (SHEET / CELL) ** 2) { const cv = document.createElement('canvas'); cv.width = cv.height = SHEET; sheet = { cv, x: cv.getContext('2d')!, at: new Map() }; }
  const dpr = screen.dpr, px = Math.min(CELL - 2, Math.round(s * dpr)), k = `${key}|${px}`;
  let i = sheet.at.get(k);
  const X = (n: number) => (n % (SHEET / CELL)) * CELL + 1, Y = (n: number) => Math.floor(n / (SHEET / CELL)) * CELL + 1;
  if (i === undefined) { i = sheet.at.size; sheet.at.set(k, i); const q = sheet.x; q.save(); q.translate(X(i), Y(i)); q.scale(px / s, px / s); make(q, s); q.restore(); }
  c.drawImage(sheet.cv, X(i), Y(i), px, px, Math.round(x * dpr) / dpr, Math.round(y * dpr) / dpr, px / dpr, px / dpr);
};
const paths = new Map<string, Path2D>();
export const icon = (c: Ctx, name: string, x: number, y: number, s: number, color: string, w = 1.7) => sprite(c, `${name}|${color}|${w}`, x, y, s, (q) => {
  let p = paths.get(name);
  if (!p) paths.set(name, (p = new Path2D(iconPath(name))));
  q.scale(s / 24, s / 24);
  q.strokeStyle = color; q.lineWidth = w; q.lineCap = q.lineJoin = 'round';
  q.stroke(p);
});
/** Rounds the corners of something already drawn by covering them with the colour behind it. */
/** At which ends a clip meets a trim handle beside it. There it is square, so that both are one piece without a gap. */
export interface Ends { l?: boolean; r?: boolean }
const corners = (p: Paint, x: number, y: number, w: number, h: number, r: number, bg: string, join: Ends = {}) => {
  const d = p.dpr, l = Math.round(x * d) / d, t = Math.round(y * d) / d, z = Math.round((x + w) * d) / d, b = Math.round((y + h) * d) / d;
  const at = (n: number, X: number, Y: number) => { if (X > p.x0 - r && X < p.x1) sprite(p.c, `corner${n}${bg}${r}`, X, Y, r, (q) => { q.fillStyle = bg; q.beginPath(); q.rect(0, 0, r, r); q.arc(n & 1 ? 0 : r, n & 2 ? 0 : r, r, 0, 7); q.fill('evenodd'); }); };
  if (!join.l) { at(0, l, t); at(2, l, b - r); } if (!join.r) { at(1, z - r, t); at(3, z - r, b - r); }
};

const widths = new Map<string, number>();
/** Text width, remembered: measuring is slow on phones. */
export const wide = (c: Ctx, s: string, f: string) => {
  const k = f + s;
  let w = widths.get(k);
  if (w === undefined) { if (widths.size > 1500) widths.clear(); c.font = f; w = c.measureText(s).width; widths.set(k, w); }
  return w;
};

const box = (c: Ctx, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); };

const pill = (c: Ctx, x: number, y: number, s: string, bg: string, ink: string, ic?: string) => {
  const w = (s ? wide(c, s, F10) + 8 : 4) + (ic ? 13 : 0);
  c.fillStyle = bg; box(c, x, y, w, 15, 4); c.fill();
  if (ic) icon(c, ic, x + 3, y + 1.5, 12, ink, 2.2);
  if (s) { c.font = F10; c.fillStyle = ink; c.textBaseline = 'middle'; c.fillText(s, x + (ic ? 16 : 4), y + 8); }
  return w + 3;
};

const fmt = (n: number) => (n >= 10 ? n.toFixed(0) : n.toFixed(1).replace(/\.0$/, ''));
export const secs = (n: number) => (n < 60 ? `${n.toFixed(1)}s` : `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`);

/** Filmstrip: one picture per cell, cells fixed to source time so they glide with the clip instead of swimming. */
const film = (p: Paint, k: Clip, x: number, y: number, w: number, h: number) => {
  const { c } = p, a = p.project.assets.find((q) => q.id === k.assetId);
  if (!a) return;
  const asp = clamp((a.width || 16) / (a.height || 9), 0.4, 2.6), tw = Math.max(24, h * asp);
  const l = Math.max(x, p.x0), r = Math.min(x + w, p.x1);
  if (r <= l) return;
  const cell = (img: ImageBitmap | null, cx: number, cw: number) => {
    if (!img) return;
    const ia = img.width / img.height, ca = cw / h;
    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    if (ca > ia) { sh = sw / ca; sy = (img.height - sh) / 2; } else { sw = sh * ca; sx = (img.width - sw) / 2; }
    const d = p.dpr, X = Math.round(cx * d) / d, X2 = Math.round((cx + cw) * d) / d;
    c.drawImage(img, sx, sy, sw, sh, X, y, X2 - X, h);
  };
  if (k.kind === 'image' || k.still || !k.span) {
    const lv = k.kind === 'image' ? 0 : -2, i = k.kind === 'image' ? 0 : Math.round(k.in * 4), img = p.thumbs.get(a.id, lv, i);
    if (img) for (let j = Math.floor((l - x) / tw); x + j * tw < r; j++) cell(img, x + j * tw, tw);
    return;
  }
  const pps = pxPerSource(k, p.zoom);
  const lv = clamp(Math.round(Math.log2(tw / pps)), MIN_LEVEL, MAX_LEVEL), step = 2 ** lv, last = Math.floor(Math.max(0, a.duration - 0.05) / step);
  if (k.curve) {
    for (let j = Math.floor((l - x) / tw); x + j * tw < r; j++) {
      let u = clamp(spanFraction(k, ((j + 0.5) * tw) / p.zoom), 0, 1); if (k.reverse) u = 1 - u;
      cell(p.thumbs.get(a.id, lv, Math.min(last, Math.round((k.in + u * k.span) / step))), x + j * tw, tw);
    }
    return;
  }
  const cw = step * pps, end = k.in + k.span;
  const sa = k.reverse ? end - (r - x) / pps : k.in + (l - x) / pps, sb = k.reverse ? end - (l - x) / pps : k.in + (r - x) / pps;
  for (let i = Math.floor(sa / step + 1e-6); i * step < sb - 1e-6; i++) {
    if (i < 0) continue;
    cell(p.thumbs.get(a.id, lv, Math.min(i, last)), k.reverse ? x + (end - (i + 1) * step) * pps : x + (i * step - k.in) * pps, cw);
  }
};

/** Bars every 3 px, anchored to the clip so they do not flicker while scrolling. */
const wave = (p: Paint, k: Clip, peaks: Uint8Array, x: number, y: number, w: number, h: number, color: string, mid: boolean) => {
  if (!peaks.length || !k.span) return;
  const { c } = p, l = Math.max(x, p.x0), r = Math.min(x + w, p.x1), pps = pxPerSource(k, p.zoom), end = k.in + k.span;
  const gain = Math.min(1.4, k.volume);
  const at = (px: number) => {
    if (k.curve) { let u = clamp(spanFraction(k, px / p.zoom), 0, 1); if (k.reverse) u = 1 - u; return k.in + u * k.span; }
    return k.reverse ? end - px / pps : k.in + px / pps;
  };
  c.fillStyle = color;
  for (let j = Math.floor((l - x) / 3); x + j * 3 < r; j++) {
    let a = at(j * 3) * 50, b = at(j * 3 + 3) * 50;
    if (a > b) { const t = a; a = b; b = t; }
    let m = 0;
    for (let i = Math.max(0, Math.floor(a)), n = Math.min(peaks.length, Math.max(i + 1, Math.ceil(b))), q = Math.max(1, (n - i) >> 4); i < n; i += q) if (peaks[i] > m) m = peaks[i];
    const v = Math.max(1, Math.min(h, Math.pow(m / 255, 0.75) * h * gain));
    c.fillRect(x + j * 3 + 0.5, mid ? y + (h - v) / 2 : y + h - v, 2, v);
  }
};

const stickers = new Map<string, HTMLCanvasElement>();
const stickerPic = (id: string) => {
  let e = stickers.get(id);
  if (!e) { e = document.createElement('canvas'); e.width = e.height = 64; drawSticker(e.getContext('2d')!, id, 64); stickers.set(id, e); }
  return e;
};
export const fxName = (k: Clip) => (k.effect && EFFECTS.find((e) => e.id === k.effect)?.name) || (k.filter && FILTERS.find((e) => e.id === k.filter)?.name) || 'Adjustment';
const fxRow = (k: Clip) => fxName(k) + (k.mainOnly ? ' · Main video' : '');
export const clipName = (p: Project, k: Clip) => (k.kind === 'text' ? k.text!.text.replace(/\s+/g, ' ') : k.kind === 'fx' ? fxRow(k) : k.kind === 'sticker' ? (k.sticker!.startsWith('shape:') ? k.sticker!.split(':')[1].replace(/^d-/, '') : k.sticker!.startsWith('label:') ? k.sticker!.split(':')[3] : k.sticker!.startsWith('draw:') ? 'Drawn line' : 'Sticker') : k.place && !k.assetId ? `Place ${k.place.n}` : k.solid ? (k.space ? 'Surface' : 'Color') : (k.parts && !k.parts.voice ? 'Background of ' : '') + (p.assets.find((a) => a.id === k.assetId)?.name.replace(/(?<=.)\.\w{2,4}$/, '') ?? 'Missing file'));

const GROUPS = ['#7fd4ff', '#c3f07a', '#ffb3d1', '#ffd05c', '#b9a5ff', '#7ff0c8'], marks = new Map<string, string>();
const groupColor = (g: string) => { let v = marks.get(g); if (!v) { if (marks.size > 200) marks.clear(); marks.set(g, (v = GROUPS[marks.size % GROUPS.length])); } return v; };
const FILL: Record<string, string> = { text: C.text, sticker: C.sticker, fx: C.fx, audio: C.audio, video: C.media, image: C.media };

/** One clip. `x`,`w` may lie far outside the canvas; only the part in range is drawn. `behind` is the plain colour it lies on, if it lies on one. */
export const clip = (p: Paint, k: Clip, x: number, y: number, w: number, h: number, o: { piece?: boolean; sel?: boolean; off?: boolean; locked?: boolean; bare?: boolean; behind?: string; keys?: { t: number }[]; join?: Ends } = {}) => {
  const { c } = p, join = p.phone ? o.join ?? {} : {};
  const gap = w > 4 ? 1 : 0; x += gap / 2; w -= gap;
  if (x > p.x1 || x + w < p.x0) return;
  // A clip can be hundreds of thousands of pixels wide; keep path coordinates near the view.
  const L = Math.max(x, p.x0 - 20), R = Math.min(x + w, p.x1 + 20), rad = p.phone ? 7 : 6, round = (r: number) => { const q = Math.min(r, (R - L) / 2, h / 2), a = join.l ? 0 : q, b = join.r ? 0 : q; return [a, b, b, a]; };
  c.globalAlpha = o.off || k.off ? 0.38 : 1;
  const piece = !!o.piece && (k.kind === 'video' || k.kind === 'image'); // lies over the clips: a named piece with its picture at the left
  c.fillStyle = piece ? C.over : FILL[k.kind];
  if (w < 5) { c.fillRect(L, y, Math.max(1, R - L), h); c.globalAlpha = 1; if (o.sel) { c.fillStyle = C.hot; c.fillRect(L, y, Math.max(1, R - L), 2); } return; }
  const picture = !piece && (k.kind === 'video' || k.kind === 'image'), d = p.dpr, X0 = Math.round(L * d) / d, X1 = Math.round(R * d) / d;
  const cover = picture && !!o.behind; // round corners by covering them, where the colour behind is known
  if (cover) c.fillRect(X0, y, X1 - X0, h); else { c.beginPath(); c.roundRect(X0, y, X1 - X0, h, round(rad)); c.fill(); }
  c.save(); if (cover || !picture) { c.beginPath(); c.rect(X0, y, X1 - X0, h); } c.clip(); // a plain box on whole pixels: the cheapest kind of clipping
  const snd = k.assetId ? p.sound[k.assetId] : undefined;
  const lip = o.sel && !p.phone ? 9 : 0; // the trim handles sit inside the clip on the desktop
  const tx = (L > x ? L + 26 : x + 7) + lip; // labels stay in view while a long clip scrolls past
  if (picture) {
    film(p, k, x, y, w, h);
    if (k.cutout && k.matte && w > 24) { c.fillStyle = 'rgba(214,214,214,.42)'; c.beginPath(); const q = h / 5; for (let i = Math.max(0, Math.floor((L - x) / q)); x + i * q < R; i++) for (let j = i % 2; j < 5; j += 2) c.rect(x + i * q, y + j * q, q, q); c.fill(); } // nothing there, as on a checker
    if (!o.bare && k.kind === 'video' && !k.still && snd?.peaks.length) {
      const sh = p.phone ? 13 : 15;
      c.fillStyle = 'rgba(12,20,19,.66)'; c.fillRect(L, y + h - sh, R - L, sh);
      wave(p, k, snd.peaks, x, y + h - sh + 1, w, sh - 2, k.muted ? 'rgba(255,255,255,.22)' : C.wave, false);
    }
  } else if (piece) {
    const cw = Math.min(h * 1.1, w * 0.6), px = Math.max(x, Math.min(L > x ? L + (p.phone ? 26 : 20) : x, x + w - cw));
    c.save(); c.beginPath(); c.rect(px, y, cw, h); c.clip(); film(p, { ...k, curve: null, still: true, kind: k.kind } as Clip, px, y, cw, h); c.restore();
    if (!o.bare && w > cw + 20) { const s = clipName(p.project, k); c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = F12; c.fillStyle = '#fff'; c.fillText(s, px + cw + 8, y + h / 2 + 0.5); if (k.muted === false && snd?.peaks.length && w > cw + 40) wave(p, k, snd.peaks, x, y + h - 9, w, 8, 'rgba(255,255,255,.35)', false); }
  } else if (k.kind === 'audio') {
    if (snd) wave(p, k, snd.peaks, x, y + 15, w, h - 18, k.muted ? 'rgba(255,255,255,.25)' : C.wave, true);
    const bs = beatsOf(k, snd);
    if (bs.length) {
      const every = Math.ceil(5 / Math.max(0.01, (w / bs.length)));
      c.fillStyle = C.mark; c.beginPath();
      for (let i = 0; i < bs.length; i += every) { const bx = x + bs[i] * p.zoom; if (bx > L - 3 && bx < R + 3) { c.moveTo(bx + 1.7, y + h - 4); c.arc(bx, y + h - 4, 1.7, 0, 7); } }
      c.fill();
    }
  }
  if (!o.bare) {
    // Sound fades as dark wedges.
    if (k.fadeIn > 0 || k.fadeOut > 0) {
      const a = k.fadeIn * p.zoom, b = k.fadeOut * p.zoom, base = k.kind === 'video' ? y + h - 15 : y;
      c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath();
      if (a > 1) { c.moveTo(x, base); c.lineTo(x + a, base); c.lineTo(x, y + h); }
      if (b > 1) { c.moveTo(x + w, base); c.lineTo(x + w - b, base); c.lineTo(x + w, y + h); }
      c.fill();
    }
    // Entrance and exit animations as light bars along the bottom.
    if ((k.animIn || k.animOut || k.animLoop) && w > 20) {
      c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath();
      if (k.animIn) c.rect(x, y + h - 3, Math.min(k.animInDur, k.dur) * p.zoom, 2.5);
      if (k.animOut) { const q = Math.min(k.animOutDur, k.dur) * p.zoom; c.rect(x + w - q, y + h - 3, q, 2.5); }
      if (k.animLoop && !k.animIn && !k.animOut) for (let q = Math.max(x + 3, L); q < Math.min(x + w, R); q += 7) c.rect(q, y + h - 3, 4, 2);
      c.fill();
    }
    if (w > 22) {
      c.textBaseline = 'middle'; c.textAlign = 'left';
      if (k.kind === 'text') { c.font = F12; c.fillStyle = C.textInk; c.fillText(clipName(p.project, k), tx + 3, y + h / 2 + 0.5); }
      else if (k.kind === 'sticker') { c.drawImage(stickerPic(k.sticker!), tx - 2, y + (h - 24) / 2, 24, 24); }
      else if (k.kind === 'fx') { c.font = F12; c.fillStyle = '#fff'; c.fillText(fxRow(k), tx + 3, y + h / 2 + 0.5); }
      else if (k.kind === 'audio') { c.font = F11; c.fillStyle = '#dcf5f0'; c.fillText(clipName(p.project, k), tx, y + 9); }
      if (picture && w > 34) {
        let bx = tx - 3; const by = y + 4;
        if (k.curve) bx += pill(c, bx, by, 'Curve', C.shade, '#fff', 'speed');
        else if (Math.abs(k.speed - 1) > 0.005) bx += pill(c, bx, by, `${fmt(k.speed)}x`, C.shade, '#fff');
        if (k.reverse) bx += pill(c, bx, by, '', C.shade, '#fff', 'reverse');
        if (k.still) bx += pill(c, bx, by, '', C.shade, '#fff', 'freeze');
        if (k.muted && k.kind === 'video' && !k.still) bx += pill(c, bx, by, '', C.shade, '#fff', 'mute');
        if (k.effect) bx += pill(c, bx, by, '', C.fx, '#fff', 'effects');
        if (k.cutout) bx += pill(c, bx, by, '', C.shade, '#fff', 'cutout');
        if (!p.phone && w > 90) { const s = clipName(p.project, k), a = Math.min(wide(c, s, F11) + 10, R - bx - 6 - lip); if (a > 34) { c.fillStyle = C.shade; box(c, bx, by, a, 15, 4); c.fill(); c.save(); c.beginPath(); c.rect(bx, by, a - 4, 15); c.clip(); c.font = F11; c.fillStyle = '#e9ecef'; c.fillText(s, bx + 5, by + 8); c.restore(); } }
        if (o.sel) { const s = secs(k.dur), q = wide(c, s, F10) + 8; if (R - L > q + 40 && x + w <= p.x1 + 20) pill(c, x + w - q - 4 - lip, by, s, C.shade, '#fff'); }
      } else if (k.kind === 'audio' && w > 80 && (k.curve || Math.abs(k.speed - 1) > 0.005)) pill(c, tx + Math.min(w - 50, wide(c, clipName(p.project, k), F11) + 6), y + 2, k.curve ? 'Curve' : `${fmt(k.speed)}x`, 'rgba(0,0,0,.4)', '#fff');
    }
    const ks = keysOf(k);
    if (ks.length) {
      const ky = y + (k.kind === 'video' ? h * 0.52 : h / 2);
      c.fillStyle = '#fff'; c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 1.5; c.beginPath();
      const dia = (t: number, s: number) => { const q = keyX(x, w, t * p.zoom); if (q < L - 8 || q > R + 8) return; c.moveTo(q, ky - s); c.lineTo(q + s, ky); c.lineTo(q, ky + s); c.lineTo(q - s, ky); c.closePath(); };
      const { alone, runs } = crowd(ks, p.zoom);
      for (const t of alone) dia(t, 5.5);
      for (const [a, b] of runs) { dia(a, 4); dia(b, 4); }
      c.stroke(); c.fill();
      // Many keys side by side, as following something makes them, are one thin line: single ones would hide the clip and could not be told apart.
      for (const [a, b] of runs) { const l = Math.max(L, keyX(x, w, a * p.zoom)), r = Math.min(R, keyX(x, w, b * p.zoom)); if (r <= l) continue; c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(l, ky - 2, r - l, 4); c.fillStyle = '#fff'; c.fillRect(l, ky - 1, r - l, 2); }
      if (o.keys?.length) { c.beginPath(); for (const q of o.keys) dia(q.t, 7.5); c.fillStyle = C.hot; c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.fill(); c.stroke(); }
    }
    if (o.locked) { c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 3; c.beginPath(); for (let q = Math.floor(L / 12) * 12 - h; q < R; q += 12) { c.moveTo(q, y + h); c.lineTo(q + h, y); } c.stroke(); }
  }
  // Grouped clips carry a line in the colour of their group along the top.
  if (k.group && !o.bare) { c.fillStyle = groupColor(k.group); c.fillRect(L, y, R - L, 3); }
  c.restore();
  c.globalAlpha = 1;
  if (cover) corners(p, X0, y, X1 - X0, h, rad, o.behind!, join);
  if (k.off && w > 26) icon(c, 'eyeOff', Math.max(L, x) + (R - L) / 2 - 9, y + h / 2 - 9, 18, '#fff', 2);
  if (o.sel) { c.strokeStyle = C.hot; c.lineWidth = 2; c.beginPath(); c.roundRect(L + 0.5, y + 1, R - L - 1, h - 2, round(rad)); c.stroke(); }
};

/** Where a key stands on a clip that starts at `x`: the ones at its very ends move in a little, so that they can be seen and touched. */
export const keyX = (x: number, w: number, at: number) => (w < 24 ? x + at : Math.min(Math.max(x + at, x + 7), x + w - 7));

/** Trim handles. On phones they sit outside the clip so they never cover its first and last frame. */
export const handles = (p: Paint, x: number, y: number, w: number, h: number, active: 'l' | 'r' | null, only?: 'l' | 'r') => {
  const { c } = p, s = p.phone ? 15 : 9;
  for (const e of ['l', 'r'] as const) {
    if (only && e !== only) continue;
    const hx = p.phone ? (e === 'l' ? x - s + 2 : x + w - 2) : e === 'l' ? x : x + w - s;
    if (hx > p.x1 || hx + s < p.x0) continue;
    c.fillStyle = active === e ? '#63a0ff' : C.hot;
    c.beginPath(); c.roundRect(hx, y, s, h, e === 'l' ? [7, 0, 0, 7] : [0, 7, 7, 0]); c.fill();
    c.fillStyle = C.hotInk; c.beginPath(); c.roundRect(hx + s / 2 - 1, y + h / 2 - (p.phone ? 8 : 7), 2, p.phone ? 16 : 14, 1); c.fill();
  }
};

/** The button on a main-track cut, and the overlap of its transition unless a clip beside it is selected: that one shows its handles. */
export const cut = (p: Paint, k: Clip, x: number, y: number, h: number, on: boolean, beside: boolean) => {
  const { c } = p, set = !!k.trans, s = p.phone ? 26 : 22, cy = y + h / 2;
  if (x < p.x0 - 200 || x > p.x1 + 200) return;
  if (set && !beside) {
    const d = k.trans!.dur * p.zoom;
    c.fillStyle = 'rgba(255,255,255,.26)'; c.beginPath(); c.moveTo(x - d / 2, y); c.lineTo(x + d / 2, y); c.lineTo(x + d / 2, y + h); c.closePath(); c.fill();
    c.fillStyle = 'rgba(12,12,12,.4)'; c.beginPath(); c.moveTo(x - d / 2, y); c.lineTo(x + d / 2, y + h); c.lineTo(x - d / 2, y + h); c.closePath(); c.fill();
  }
  c.fillStyle = on ? '#fff' : '#f2f2f2';
  // A plain cut is a slim white mark; with a transition on it, a button with its sign.
  if (!set) { const b = Math.min(24, h * 0.34); c.strokeStyle = C.bg; c.lineWidth = 2; box(c, x - 2.5, cy - b / 2, 5, b, 2.5); c.stroke(); c.fill(); return; }
  c.strokeStyle = 'rgba(12,12,12,.85)'; c.lineWidth = 2.5;
  box(c, x - s / 2, cy - s / 2, s, s, 7); c.stroke(); c.fill();
  icon(c, 'transitions', x - s * 0.36, cy - s * 0.36, s * 0.72, '#171717', 2);
};
export const transName = (id: string) => TRANSITIONS.find((t) => t.id === id)?.name ?? 'Transition';

const label = (t: number, step: number, fps: number) => {
  const m = Math.floor(t / 60 + 1e-9), s = t - m * 60;
  if (step >= 1) { const q = Math.round(s); return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(q).padStart(2, '0')}` : `${m}:${String(q).padStart(2, '0')}`; }
  const f = Math.round((s % 1) * fps);
  return f % fps === 0 ? `${m}:${String(Math.round(s)).padStart(2, '0')}` : `${f}f`;
};
/** Time marks along the top. `X` turns seconds into pixels. */
export const ruler = (p: Paint, X: (t: number) => number, T: (x: number) => number, h: number, end: number) => {
  const { c } = p, [step, n] = rulerStep(p.zoom, p.project.fps), small = step / n;
  c.fillStyle = C.bg; c.fillRect(p.x0, 0, p.x1 - p.x0, h);
  const a = Math.max(0, Math.floor(T(p.x0 - 40) / small)), b = Math.ceil(T(p.x1) / small);
  c.font = F10; c.textBaseline = 'middle'; c.textAlign = 'left';
  c.fillStyle = C.faint;
  for (let i = a; i <= b; i++) if (i % n) c.fillRect(X(i * small) - 1, h / 2 - 1, 2, 2);
  c.textAlign = 'center';
  for (let i = Math.ceil(a / n) * n; i <= b; i += n) { const t = i * small; c.fillStyle = t <= end + 0.01 ? C.dim : C.faint; c.fillText(label(t, step, p.project.fps), X(t), h / 2 + 0.5); }
  c.textAlign = 'left';
};

export const marker = (c: Ctx, x: number, y: number) => { c.fillStyle = C.mark; c.beginPath(); c.moveTo(x - 5, y); c.lineTo(x + 5, y); c.lineTo(x + 5, y + 6); c.lineTo(x, y + 11); c.lineTo(x - 5, y + 6); c.closePath(); c.fill(); };

/** What stands for a kind of layer: its sign and its colour as a thin line. */
export const LAYER: Record<string, [sign: string, line: string]> = { text: ['text', '#cfa450'], fx: ['effects', '#9a8ae0'], overlay: ['overlay', '#dd83b1'], main: ['media', '#d6d6d6'], audio: ['audio', '#5bbd9b'], voice: ['voice', '#5bbd9b'] };
/** Spoken takes have a sign of their own among the sounds. */
export const layerOf = (p: Project, r: Row) => (r.kind === 'audio' && r.track.clips.length && r.track.clips.every((k) => /voice|record|take|speech/i.test(clipName(p, k))) ? LAYER.voice : LAYER[r.kind]);
/** A layer on its way between full row and thin line: plain pieces in one colour, each at its true place and length. */
export const line = (p: Paint, r: Row, y: number, X: (k: Clip) => number, fold: number) => {
  const { c } = p; c.fillStyle = fold > 0.6 ? layerOf(p.project, r)[1] : r.kind === 'overlay' ? C.over : FILL[r.kind]; c.globalAlpha = r.track.hidden || (r.kind === 'audio' && r.track.muted) ? 0.38 : 1; c.beginPath();
  for (const k of r.track.clips) { const x = X(k), l = Math.max(x, p.x0 - 10), e = Math.min(x + k.dur * p.zoom - 2, p.x1 + 10); if (e > l) c.roundRect(l, y, Math.max(3, e - l), r.h, Math.min(8, r.h / 2, Math.max(3, e - l) / 2)); }
  c.fill(); c.globalAlpha = 1;
};
export const rowState = (r: Row) => ({ off: r.track.hidden || (r.kind === 'audio' && r.track.muted), locked: r.track.locked });
export const emptyMain = (p: Paint, x: number, y: number, w: number, h: number) => {
  const { c } = p;
  c.fillStyle = C.rowMain; box(c, x, y, w, h, 8); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1.2; c.setLineDash([5, 5]); box(c, x + 0.6, y + 0.6, w - 1.2, h - 1.2, 8); c.stroke(); c.setLineDash([]);
  icon(c, 'plus', x + 14, y + h / 2 - 9, 18, C.ink);
  c.font = F12; c.fillStyle = C.ink; c.textBaseline = 'middle'; c.textAlign = 'left';
  c.fillText(p.phone ? 'Add videos' : 'Drop videos here, or click to choose', x + 42, y + h / 2 + 0.5);
};
export const endOf = clipEnd;
