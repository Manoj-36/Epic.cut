// Small picture tools: compact frames, upright cut-outs from them, and connected shapes in masks.
import type { Picture } from './types.ts';

/** A frame with full brightness and half-size colour, less than half as big as plain RGB. */
export interface Frame { t: number; w: number; h: number; y: Uint8Array; u: Uint8Array; v: Uint8Array; uw: number }
/** A turned box in pixels of some frame: middle, size, angle in radians. */
export interface Box { cx: number; cy: number; w: number; h: number; a: number }
/** Three planes (brightness, blue, red) of one cut-out. */
export interface Patch { w: number; h: number; d: Float32Array }

export const dataOf = (p: Picture): ImageData => ('data' in p ? p : p.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, p.width, p.height));

export const frameOf = (p: Picture, t: number): Frame => {
  const { data: d, width: w, height: h } = dataOf(p), uw = (w + 1) >> 1, uh = (h + 1) >> 1;
  const y = new Uint8Array(w * h), u = new Uint8Array(uw * uh), v = new Uint8Array(uw * uh);
  for (let i = 0, j = 0; i < y.length; i++, j += 4) y[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
  for (let q = 0; q < uh; q++) for (let p2 = 0; p2 < uw; p2++) {
    const a = (q * 2 * w + p2 * 2) * 4, b = p2 * 2 + 1 < w ? a + 4 : a, c = q * 2 + 1 < h ? a + w * 4 : a, e = c + b - a;
    const r = d[a] + d[b] + d[c] + d[e], g = d[a + 1] + d[b + 1] + d[c + 1] + d[e + 1], l = d[a + 2] + d[b + 2] + d[c + 2] + d[e + 2], i = q * uw + p2;
    u[i] = 128 + (-43 * r - 85 * g + 128 * l) / 1024; v[i] = 128 + (128 * r - 107 * g - 21 * l) / 1024;
  }
  return { t, w, h, y, u, v, uw };
};

/** A piece of a larger frame. `x0`, `y0`: where it lies there; `k`: that frame's size against the small frames. */
export interface Crop extends Frame { x0: number; y0: number; k: number }
/** The upright piece of `p` that holds a (turned) box given in small frame pixels. */
export const cropOf = (p: Picture, b: Box, k: number): Crop => {
  const c = Math.abs(Math.cos(b.a)), s = Math.abs(Math.sin(b.a)), hw = ((b.w * c + b.h * s) / 2) * k + 3, hh = ((b.w * s + b.h * c) / 2) * k + 3, x0 = Math.max(0, Math.floor(b.cx * k - hw)), y0 = Math.max(0, Math.floor(b.cy * k - hh)), w = Math.max(4, Math.min(p.width, Math.ceil(b.cx * k + hw)) - x0), h = Math.max(4, Math.min(p.height, Math.ceil(b.cy * k + hh)) - y0);
  if (!('data' in p)) return { ...frameOf(p.getContext('2d', { willReadFrequently: true })!.getImageData(x0, y0, w, h), 0), x0, y0, k };
  const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) if (y + y0 < p.height) d.set(p.data.subarray(((y + y0) * p.width + x0) * 4, ((y + y0) * p.width + Math.min(p.width, x0 + w)) * 4), y * w * 4);
  return { ...frameOf({ data: d, width: w, height: h } as ImageData, 0), x0, y0, k };
};

const byte = (x: number) => Math.max(0, Math.min(255, Math.round(x)));
export const rgbOf = (y: number, u: number, v: number): [number, number, number] => [byte(y + 1.402 * (v - 128)), byte(y - 0.344 * (u - 128) - 0.714 * (v - 128)), byte(y + 1.772 * (u - 128))];
export const hex = (y: number, u: number, v: number) => `#${rgbOf(y, u, v).map((x) => x.toString(16).padStart(2, '0')).join('')}`;
export const yuvOf = (h: string): [number, number, number] => { const n = parseInt(h.slice(1, 7), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return [0.299 * r + 0.587 * g + 0.114 * b, 128 - 0.169 * r - 0.331 * g + 0.5 * b, 128 + 0.5 * r - 0.419 * g - 0.081 * b]; };

const bi = (a: Uint8Array, w: number, h: number, x: number, y: number) => {
  x = x < 0 ? 0 : x > w - 1.001 ? w - 1.001 : x; y = y < 0 ? 0 : y > h - 1.001 ? h - 1.001 : y;
  const i = x | 0, j = y | 0, p = x - i, q = y - j, k = j * w + i;
  return (a[k] * (1 - p) + a[k + 1] * p) * (1 - q) + (a[k + w] * (1 - p) + a[k + w + 1] * p) * q;
};
/** The part of a frame under a box, turned upright, as `w` by `h` pixels. Box pixels are frame pixels. */
export const cut = (f: Frame, b: Box, w: number, h: number, colour = true): Patch => {
  const n = w * h, d = new Float32Array(colour ? n * 3 : n), c = Math.cos(b.a), s = Math.sin(b.a), uh = f.u.length / f.uw;
  for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i++) {
    const dx = ((k + 0.5) / w - 0.5) * b.w, dy = ((j + 0.5) / h - 0.5) * b.h, x = b.cx + dx * c - dy * s - 0.5, y = b.cy + dx * s + dy * c - 0.5;
    d[i] = bi(f.y, f.w, f.h, x, y);
    if (colour) { const p = x / 2 - 0.25, q = y / 2 - 0.25; d[n + i] = bi(f.u, f.uw, uh, p, q); d[2 * n + i] = bi(f.v, f.uw, uh, p, q); }
  }
  return { w, h, d };
};

export interface Shape { x0: number; y0: number; x1: number; y1: number; n: number; id: number }
/** Connected areas of a mask, with a label for every pixel (0: outside). */
export const shapesOf = (m: ArrayLike<number>, w: number, h: number, eight = true): { shapes: Shape[]; label: Int32Array } => {
  const label = new Int32Array(w * h), shapes: Shape[] = [], st: number[] = [];
  for (let s = 0; s < label.length; s++) {
    if (!m[s] || label[s]) continue;
    const o: Shape = { x0: w, y0: h, x1: 0, y1: 0, n: 0, id: shapes.length + 1 }; shapes.push(o); st.push(s); label[s] = o.id;
    while (st.length) {
      const i = st.pop()!, x = i % w, y = (i / w) | 0; o.n++;
      if (x < o.x0) o.x0 = x; if (x + 1 > o.x1) o.x1 = x + 1; if (y < o.y0) o.y0 = y; if (y + 1 > o.y1) o.y1 = y + 1;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
        if ((!p && !q) || (!eight && p && q)) continue;
        const X = x + p, Y = y + q, j = Y * w + X;
        if (X >= 0 && Y >= 0 && X < w && Y < h && m[j] && !label[j]) { label[j] = o.id; st.push(j); }
      }
    }
  }
  return { shapes, label };
};
/** Distance of every pixel to the nearest marked one, good to a few percent. */
export const distance = (m: ArrayLike<number>, w: number, h: number): Float32Array => {
  const d = new Float32Array(w * h), D = Math.SQRT2;
  for (let i = 0; i < d.length; i++) d[i] = m[i] ? 0 : 1e6;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { if (x) d[i] = Math.min(d[i], d[i - 1] + 1); if (y) { d[i] = Math.min(d[i], d[i - w] + 1); if (x) d[i] = Math.min(d[i], d[i - w - 1] + D); if (x < w - 1) d[i] = Math.min(d[i], d[i - w + 1] + D); } }
  for (let y = h - 1, i = d.length - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) { if (x < w - 1) d[i] = Math.min(d[i], d[i + 1] + 1); if (y < h - 1) { d[i] = Math.min(d[i], d[i + w] + 1); if (x < w - 1) d[i] = Math.min(d[i], d[i + w + 1] + D); if (x) d[i] = Math.min(d[i], d[i + w - 1] + D); } }
  return d;
};
export const median = (a: ArrayLike<number>, q = 0.5) => { if (!a.length) return 0; const s = Float32Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

/** Smallest upright area that holds everything stronger than `on`: left, top, right, bottom. */
export const inkBox = (m: ArrayLike<number>, w: number, h: number, on = 0.35): [number, number, number, number] | null => {
  let a = w, b = h, c = 0, d = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x] > on) { if (x < a) a = x; if (x >= c) c = x + 1; if (y < b) b = y; if (y >= d) d = y + 1; }
  return c > a ? [a, b, c, d] : null;
};
