// The small copies of a finished video that the study works on. One picture of about 14 000 points per moment,
// divided into a grid of 5 by 5 point cells, plus the square copy that shots.ts uses.
import { type Feat, S, feat } from './shots.ts';

export const CELL = 5;
export interface Size { w: number; h: number; cols: number; rows: number }
/** Size of the small copies for a picture of this shape (width over height). */
export const smallSize = (asp: number): Size => { const k = Math.sqrt(Math.min(3, Math.max(1 / 3, asp))), cols = Math.round(24 * k), rows = Math.round(24 / k); return { w: cols * CELL, h: rows * CELL, cols, rows }; };

/** One moment: numbers of the square copy, the grey copy, and how much each cell differs from the moment before. */
export interface Moment extends Feat { m: Uint8Array; ch: Uint8Array; hue: Uint8Array } // hue: average colour of each cell

/** Averages an RGBA picture down to a square of S by S. */
const square = (d: ArrayLike<number>, w: number, h: number) => {
  const o = new Uint8Array(S * S * 4);
  const xs: number[] = [], ys: number[] = []; for (let i = 0; i <= S; i++) { xs.push(Math.min(w, Math.round((i * w) / S))); ys.push(Math.min(h, Math.round((i * h) / S))); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let r = 0, g = 0, b = 0; const x0 = xs[x], x1 = Math.max(x0 + 1, xs[x + 1]), y0 = ys[y], y1 = Math.max(y0 + 1, ys[y + 1]);
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const k = (j * w + i) * 4; r += d[k]; g += d[k + 1]; b += d[k + 2]; }
    const n = (x1 - x0) * (y1 - y0), k = (y * S + x) * 4; o[k] = r / n + 0.5; o[k + 1] = g / n + 0.5; o[k + 2] = b / n + 0.5; o[k + 3] = 255;
  }
  return o;
};

/** Turns the RGBA of one small copy into a moment. */
export const moment = (d: ArrayLike<number>, z: Size, t: number, last: Moment | undefined): Moment => {
  const m = new Uint8Array(z.w * z.h), n = z.cols * z.rows, ch = new Uint8Array(n), hue = new Uint8Array(n * 3), sum = new Float32Array(n), col = new Float32Array(n * 3);
  for (let y = 0, i = 0; y < z.h; y++) { const row = ((y / CELL) | 0) * z.cols; for (let x = 0; x < z.w; x++, i++) {
    const R = d[i * 4], G = d[i * 4 + 1], B = d[i * 4 + 2], v = (R * 54 + G * 183 + B * 19 + 128) >> 8, c = row + ((x / CELL) | 0);
    m[i] = v; col[c * 3] += R; col[c * 3 + 1] += G; col[c * 3 + 2] += B; if (last) sum[c] += Math.abs(v - last.m[i]);
  } }
  const k = CELL * CELL;
  for (let c = 0; c < n; c++) {
    for (let j = 0; j < 3; j++) hue[c * 3 + j] = col[c * 3 + j] / k;
    // Colour counts too: a red picture can replace a green one of the same brightness.
    let q = 0; if (last) for (let j = 0; j < 3; j++) q = Math.max(q, Math.abs(hue[c * 3 + j] - last.hue[c * 3 + j]));
    ch[c] = Math.min(255, Math.max(sum[c] / k, q * 0.8));
  }
  return { ...feat(square(d, z.w, z.h), t), m, ch, hue };
};

export const BLOCKS = 24;
/** A larger look at one moment, a few times a second: where straight seams run, and what the surface looks like. */
export interface Big {
  t: number; w: number; h: number;
  rows: Uint8Array; cols: Uint8Array; // for each line of points and each of 24 parts of it: how much of it is a sharp step, 0..255
  fine: number; rim: number; // how crisp the middle and the outer part are, about 1 for sharp footage, under 0.3 when blurred
  dots: number; // how much the surface is an even pattern of dots, 0..1
}

/** Greys of an RGBA picture. */
export const greys = (d: ArrayLike<number>, w: number, h: number) => { const g = new Uint8Array(w * h); for (let i = 0, k = 0; i < g.length; i++, k += 4) g[i] = (d[k] * 54 + d[k + 1] * 183 + d[k + 2] * 19 + 128) >> 8; return g; };
export const bigOf = (g: Uint8Array, w: number, h: number, t: number, had?: { rows: Uint8Array; cols: Uint8Array }): Big => ({ t, w, h, ...(had ?? seamsOf(g, w, h)), ...crisp(g, w, h), dots: dots(g, w, h) });
/** For every line of points: how much of each of its 24 parts is a sharp step. The same is in kernel/src/lib.rs, `lines`. */
export const seamsOf = (g: Uint8Array, w: number, h: number) => {
  const rows = new Uint8Array(h * BLOCKS), cols = new Uint8Array(w * BLOCKS), n = new Uint16Array(BLOCKS), abs = Math.abs;
  // Every second point along a line is enough.
  for (let y = 3; y < h - 3; y++) {
    n.fill(0); const o = y * w;
    for (let x = 0; x < w; x += 2) { const i = o + x, a = g[i + w], b = g[i - 2 * w], s = abs(a - b); if (s > 10 && s > 2 * (abs(g[i + 2 * w] - a) + abs(b - g[i - 3 * w]))) n[((x * BLOCKS) / w) | 0]++; }
    for (let b = 0; b < BLOCKS; b++) rows[y * BLOCKS + b] = Math.min(255, (n[b] * 510 * BLOCKS) / w);
  }
  const m = new Uint16Array(w);
  for (let b = 0; b < BLOCKS; b++) {
    m.fill(0); const y0 = Math.floor((b * h) / BLOCKS), y1 = Math.floor(((b + 1) * h) / BLOCKS); let c = 0;
    for (let y = y0; y < y1; y += 2, c++) { const o = y * w; for (let x = 3; x < w - 3; x++) { const i = o + x, p = g[i + 1], q = g[i - 2], s = abs(p - q); if (s > 10 && s > 2 * (abs(g[i + 2] - p) + abs(q - g[i - 3]))) m[x]++; } }
    for (let x = 0; x < w; x++) cols[x * BLOCKS + b] = Math.min(255, (m[x] * 255) / c);
  }
  return { rows, cols };
};
const crisp = (g: Uint8Array, w: number, h: number) => {
  const a = [0, 0], b = [0, 0];
  for (let y = 4; y < h - 4; y += 4) for (let x = 4; x < w - 4; x += 3) { const i = y * w + x, d1 = Math.abs(g[i] - g[i - 1]) + Math.abs(g[i] - g[i - w]); if (d1 < 2) continue; const c = Math.hypot(x / w - 0.5, y / h - 0.5) < 0.3 ? 0 : 1; a[c] += Math.abs(2 * g[i] - g[i - 1] - g[i + 1]) + Math.abs(2 * g[i] - g[i - w] - g[i + w]); b[c] += d1; }
  return { fine: a[0] / (b[0] + 1), rim: a[1] / (b[1] + 1) };
};
/** Compares patches of the picture with shifted copies of themselves. Printed dots line up again at every step of their grid. */
const dots = (g: Uint8Array, w: number, h: number) => {
  const N = 44, R = 20, got: number[] = [];
  for (const [u, v] of [[0.3, 0.3], [0.7, 0.35], [0.5, 0.5], [0.3, 0.7], [0.7, 0.72]]) {
    const X = Math.round(u * w - N / 2), Y = Math.round(v * h - N / 2), M = N + 2 * R; if (X - R < 2 || Y - R < 2 || X + N + R > w - 2 || Y + N + R > h - 2) continue;
    // Take the slow changes out first, so only the surface is compared.
    const p = new Float32Array(M * M); let e = 0;
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const i = (Y - R + y) * w + X - R + x; let s = 0; for (const [dx, dy] of RING) s += g[clampI(i + dy * w + dx, g.length)]; p[y * M + x] = g[i] - s / RING.length; }
    for (let y = R; y < R + N; y += 2) for (let x = R; x < R + N; x += 2) e += p[y * M + x] ** 2;
    if (e / (N * N / 4) < 30) continue;
    // A straight edge matches itself all along its length; dots match again only after a gap.
    const r = new Float32Array((2 * R + 1) * (R + 1)), at = (dx: number, dy: number) => r[(dy < 0 ? -dy : dy) * (2 * R + 1) + (dy < 0 ? -dx : dx) + R];
    for (let dy = 0; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { let s = 0, q = 0; for (let y = R; y < R + N; y += 2) for (let x = R; x < R + N; x += 2) { const b = p[(y + dy) * M + x + dx]; s += p[y * M + x] * b; q += b * b; } r[dy * (2 * R + 1) + dx + R] = s / Math.sqrt(e * q + 1); }
    let top = 0, ax = 0, ay = 0, two = 0;
    const gain = (dx: number, dy: number) => at(dx, dy) - Math.max(0, at(Math.round(dx / 2), Math.round(dy / 2)));
    for (let dy = 0; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { if (dx * dx + dy * dy < 25) continue; const v = gain(dx, dy); if (v > top) { top = v; ax = dx; ay = dy; } }
    for (let dy = 0; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { if (dx * dx + dy * dy < 25 || Math.abs(dx * ay - dy * ax) < 0.5 * Math.hypot(dx, dy) * Math.hypot(ax, ay)) continue; two = Math.max(two, gain(dx, dy)); }
    top = Math.min(top, two);
    got.push(top);
  }
  got.sort((a, b) => b - a);
  return got[1] ?? 0; // two places must agree
};
const RING = [[-6, 0], [6, 0], [0, -6], [0, 6], [-4, -4], [4, -4], [-4, 4], [4, 4], [-9, 0], [9, 0], [0, -9], [0, 9]];
const clampI = (i: number, n: number) => (i < 0 ? 0 : i >= n ? n - 1 : i);
