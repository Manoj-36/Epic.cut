// What is kept on one picture, as the screen needs it: a small alpha picture with its place, the line along its edge, and
// a cover that hides everything else.
import type { FromTrack } from '../../ai/track/protocol.ts';

type Rect = [x: number, y: number, w: number, h: number];
/** Alpha from 0 to 255, `w` by `h`, laid over `rect` of the upright picture. Outside of it nothing is kept. */
export interface Outline { w: number; h: number; rect: Rect; a: Uint8Array; share: number }

export const outlineOf = (m: Extract<FromTrack, { type: 'peeked' }>, W: number, H: number): Outline => {
  const w = m.w ?? m.side!, h = m.h ?? m.side!; let a = m.cells;
  if (a.length < w * h) { a = new Uint8Array(w * h); for (let i = 0; i < a.length; i++) a[i] = ((m.cells[i >> 1] >> (i & 1 ? 4 : 0)) & 15) * 17; }
  return { w, h, rect: m.rect ?? [0, 0, W, H], a, share: m.share };
};
/** From a grey picture that covers the whole frame. */
export const fromGrey = (d: ImageData, rect: Rect): Outline => { const a = new Uint8Array(d.width * d.height); let n = 0; for (let i = 0; i < a.length; i++) { a[i] = d.data[i * 4]; if (a[i] > 127) n++; } return { w: d.width, h: d.height, rect, a, share: n / a.length }; };

/** The edge at half cover as short lines, x0 y0 x1 y1 and so on, in cells. The rim of the picture closes it. */
export const borders = (a: Uint8Array, w: number, h: number): number[] => {
  const out: number[] = [], at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : a[y * w + x]), L = 127.5;
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const p = at(x, y), q = at(x + 1, y), r = at(x + 1, y + 1), s = at(x, y + 1), k = (p > L ? 1 : 0) | (q > L ? 2 : 0) | (r > L ? 4 : 0) | (s > L ? 8 : 0); if (!k || k === 15) continue;
    const X = x + 0.5, Y = y + 0.5, f = (u: number, v: number) => (L - u) / (v - u), up = () => out.push(X + f(p, q), Y), right = () => out.push(X + 1, Y + f(q, r)), low = () => out.push(X + f(s, r), Y + 1), left = () => out.push(X, Y + f(p, s));
    if (k === 1 || k === 14) { left(); up(); } else if (k === 2 || k === 13) { up(); right(); } else if (k === 4 || k === 11) { right(); low(); } else if (k === 8 || k === 7) { low(); left(); } else if (k === 3 || k === 12) { left(); right(); } else if (k === 6 || k === 9) { up(); low(); } else if (k === 5) { left(); low(); up(); right(); } else { left(); up(); right(); low(); }
  }
  return out;
};
/** The same line as a path in pixels of the picture. */
export const lineOf = (o: Outline): Path2D => { const l = borders(o.a, o.w, o.h), p = new Path2D(), [x, y, w, h] = o.rect, kx = w / o.w, ky = h / o.h; for (let i = 0; i < l.length; i += 4) { p.moveTo(x + l[i] * kx, y + l[i + 1] * ky); p.lineTo(x + l[i + 2] * kx, y + l[i + 3] * ky); } return p; };

const sheet = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
export type Ground = 'dim' | 'check' | 'black' | 'white';
/** One picture's worth of `ground` with a hole where something is kept. Drawn over the picture it shows what a cut-out would look like. */
export const coverOf = (o: Outline, W: number, H: number, ground: Ground): HTMLCanvasElement => {
  const k = Math.min(1, 1024 / Math.max(W, H)), c = sheet(W * k, H * k), x = c.getContext('2d')!, m = sheet(o.w, o.h), y = m.getContext('2d')!, d = y.createImageData(o.w, o.h);
  if (ground === 'check') { const n = Math.max(6, Math.round(Math.max(c.width, c.height) / 40)); x.fillStyle = '#d9d9d9'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#a6a6a6'; for (let v = 0; v * n < c.height; v++) for (let u = v & 1; u * n < c.width; u += 2) x.fillRect(u * n, v * n, n, n); } else { x.fillStyle = ground === 'white' ? '#fff' : ground === 'black' ? '#000' : '#000000b8'; x.fillRect(0, 0, c.width, c.height); }
  for (let i = 0; i < o.a.length; i++) d.data[i * 4 + 3] = o.a[i]; y.putImageData(d, 0, 0);
  x.globalCompositeOperation = 'destination-out'; x.imageSmoothingQuality = 'high'; x.drawImage(m, o.rect[0] * k, o.rect[1] * k, o.rect[2] * k, o.rect[3] * k); return c;
};
