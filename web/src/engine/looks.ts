// Looks that lie over a whole shot, a part of it, or one layer: two colours only, printed dots, blur, black and white,
// and slow fades to and from black. Works on the small copies from frames.ts.
import { type Big, CELL, type Moment, type Size } from './frames.ts';
import type { Rect } from './layers.ts';
import { S } from './shots.ts';

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const hex = (c: number[]) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');

export interface Tone { kind: '' | 'mono' | 'duo'; dark: string; light: string; off: number }
/** Whether all colours of a part of the picture lie on one line between two colours. `skip`: boxes that do not belong to it. */
export const toneOf = (f: Moment, z: Size, r: Rect, skip: Rect[] = [], loose = false): Tone => {
  const p: number[][] = [];
  for (let c = 0; c < z.cols * z.rows; c++) {
    const x = (c % z.cols) * CELL, y = ((c / z.cols) | 0) * CELL;
    if (x < r.x0 || y < r.y0 || x + CELL > r.x1 || y + CELL > r.y1 || skip.some((s) => x + CELL > s.x0 - 2 && x < s.x1 + 2 && y + CELL > s.y0 - 2 && y < s.y1 + 2)) continue;
    p.push([f.hue[c * 3], f.hue[c * 3 + 1], f.hue[c * 3 + 2]]);
  }
  const none: Tone = { kind: '', dark: '#000000', light: '#ffffff', off: 99 }, n = p.length;
  if (n < 12) return none;
  const m = [0, 1, 2].map((k) => p.reduce((s, c) => s + c[k], 0) / n), C = [0, 1, 2].map((i) => [0, 1, 2].map((j) => p.reduce((s, c) => s + (c[i] - m[i]) * (c[j] - m[j]), 0) / n));
  // The main direction of the colours, by repeated multiplication.
  let v = [0.5, 0.6, 0.4]; for (let k = 0; k < 24; k++) { const w = C.map((q) => q[0] * v[0] + q[1] * v[1] + q[2] * v[2]), l = Math.hypot(...w) || 1; v = w.map((q) => q / l); }
  const len2 = v.reduce((s, q, i) => s + q * (C[i][0] * v[0] + C[i][1] * v[1] + C[i][2] * v[2]), 0), off = Math.sqrt(Math.max(0, C[0][0] + C[1][1] + C[2][2] - len2)), len = Math.sqrt(len2);
  if (len < 7) return none;
  const along = p.map((c) => (c[0] - m[0]) * v[0] + (c[1] - m[1]) * v[1] + (c[2] - m[2]) * v[2]).sort((a, b) => a - b), sign = v[1] >= 0 ? 1 : -1, end = (q: number) => { const t = along[Math.floor((n - 1) * q)]; return m.map((c, i) => c + v[i] * t); };
  const a = end(sign > 0 ? 0.02 : 0.98), b = end(sign > 0 ? 0.98 : 0.02), sat = Math.max(...[0.1, 0.5, 0.9].map((q) => { const e = end(q); return Math.max(...e) - Math.min(...e); }));
  if (sat < 9 || loose ? off > (loose ? 4 : 3) : off > 2.4 || off / len > 0.09) return { ...none, off };
  if (sat >= 9 && sat < 20) return { ...none, off }; // a picture of grey things, not one that was tinted
  return { kind: sat < 9 ? 'mono' : 'duo', dark: hex(a), light: hex(b), off };
};

/** 1 for the same shapes, 0 for unrelated ones, whatever the colours and brightness. */
export const sameShapes = (a: Moment, b: Moment, z: Size) => {
  // Edges are compared, not brightness: two dark pictures are not the same picture. The coarse copy forgives printed dots.
  const on = (p: Uint8Array, q: Uint8Array, w: number, h: number) => { let ab = 0, aa = 0, bb = 0; for (let y = 1; y < h; y++) for (let x = 1; x < w; x++) { const i = y * w + x; for (const o of [1, w]) { const u = p[i] - p[i - o], v = q[i] - q[i - o]; ab += u * v; aa += u * u; bb += v * v; } } return ab / Math.sqrt(aa * bb + 1); };
  return Math.max(on(a.m, b.m, z.w, z.h), on(a.g, b.g, S, S));
};

/** Crispness of a small copy: near 0.3 when it is blurred, 1 and more for sharp footage. */
export const crispOf = (f: Moment, z: Size, r: Rect, skip: Rect[] = []) => {
  let a = 0, b = 0;
  for (let y = Math.max(1, r.y0 + 1); y < Math.min(z.h - 1, r.y1 - 1); y++) for (let x = Math.max(1, r.x0 + 1); x < Math.min(z.w - 1, r.x1 - 1); x++) { if (skip.some((s) => x > s.x0 - 3 && x < s.x1 + 3 && y > s.y0 - 3 && y < s.y1 + 3)) continue; const i = y * z.w + x, m = f.m, d = Math.abs(m[i] - m[i - 1]) + Math.abs(m[i] - m[i - z.w]); if (d < 3) continue; a += Math.abs(2 * m[i] - m[i - 1] - m[i + 1]) + Math.abs(2 * m[i] - m[i - z.w] - m[i + z.w]); b += d; }
  return b < (r.x1 - r.x0) * (r.y1 - r.y0) * 0.15 ? 1 : a / b; // too little to see to say anything
};
export const dotsIn = (big: Big[], from: number, to: number) => { const v = big.filter((b) => b.t >= from - 0.01 && b.t < to - 0.01).map((b) => b.dots).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length * 0.7)] : 0; };

/** A slow fade from black at the start or to black at the end: the moments it runs between, or null. */
export const fadeOf = (f: Moment[], end: boolean): { a: number; b: number } | null => {
  const n = f.length, at = (k: number) => f[end ? n - 1 - k : k]; let k = 0;
  if (at(0).luma > 26) return null;
  while (k < n - 1 && at(k).luma < 9) k++;
  const from = Math.max(0, k - 1); let top = k;
  while (top < n - 1 && at(top + 1).luma > at(top).luma + 0.35 && top - k < 60) top++;
  if (top - from < 4 || at(top).luma < at(from).luma + 14) return null;
  // One big step is a cut out of black, not a fade.
  let big = 0; for (let q = from + 1; q <= top; q++) big = Math.max(big, at(q).luma - at(q - 1).luma);
  if (big > (at(top).luma - at(from).luma) * 0.55) return null;
  return end ? { a: n - 1 - top, b: n - 1 - from } : { a: from, b: top };
};
