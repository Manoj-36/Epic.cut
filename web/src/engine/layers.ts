// Finds pictures that share the screen in a finished video: split screens that build up, panels that change on
// their own, pictures in the picture that grow, move or change. Works on the small grey copies from frames.ts.
// The idea: when only a part of the screen changes, and that part is a box with straight sides, it is a layer.
import type { Box } from '../core/template.ts';
import { BLOCKS, type Big, CELL, type Moment, type Size } from './frames.ts';

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const median = (v: number[]) => { if (!v.length) return 0; const w = [...v].sort((a, b) => a - b); return w[w.length >> 1]; };

/** A box in points of the small copy; x1 and y1 are just outside. */
export interface Rect { x0: number; y0: number; x1: number; y1: number }
export const areaOf = (r: Rect) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
export const overlap = (a: Rect, b: Rect) => areaOf({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });
export const alike = (a: Rect, b: Rect) => { const o = overlap(a, b); return o / (areaOf(a) + areaOf(b) - o || 1); };
export const inside = (a: Rect, b: Rect) => overlap(a, b) / (areaOf(a) || 1); // share of a that lies in b
export const boxOf = (r: Rect, z: Size): Box => ({ x: (r.x0 + r.x1) / 2 / z.w, y: (r.y0 + r.y1) / 2 / z.h, w: (r.x1 - r.x0) / z.w, h: (r.y1 - r.y0) / z.h });

/** The box of cells with the largest total weight. */
const heaviest = (w: Float32Array, z: Size) => {
  let best = 0, r = { x0: 0, y0: 0, x1: 0, y1: 0 }; const col = new Float32Array(z.rows);
  for (let a = 0; a < z.cols; a++) {
    col.fill(0);
    for (let b = a; b < z.cols; b++) {
      let sum = 0, from = 0;
      for (let y = 0; y < z.rows; y++) { col[y] += w[y * z.cols + b]; if (sum <= 0) { sum = 0; from = y; } sum += col[y]; if (sum > best) { best = sum; r = { x0: a, y0: from, x1: b + 1, y1: y + 1 }; } }
    }
  }
  return { best, r };
};

/** How strongly a side of a box shows as a straight line in the difference of two pictures. */
const sides = (diff: Uint8Array, z: Size, r: Rect): { r: Rect; sharp: number } => {
  // Each side is moved by up to a cell to where the change begins, looking only at the middle part of the side.
  const at = (x: number, y: number) => diff[clamp(y, 0, z.h - 1) * z.w + clamp(x, 0, z.w - 1)];
  const o = { ...r }; let sharp = 9;
  const side = (key: keyof Rect) => {
    const across = key === 'x0' || key === 'x1', dir = key === 'x0' || key === 'y0' ? 1 : -1, end = across ? z.w : z.h, from = r[key];
    const a = across ? r.y0 : r.x0, b = across ? r.y1 : r.x1, cut = Math.max(1, Math.round((b - a) * 0.12)), line = (p: number) => { let s = 0, n = 0; for (let q = a + cut; q < b - cut; q++) { s += Math.min(40, across ? at(p, q) : at(q, p)); n++; } return s / Math.max(1, n); };
    let best = -1, pos = from;
    for (let p = from - CELL - 1; p <= from + CELL + 1; p++) {
      if (p < 0 || p > end) continue;
      const inn = (dir > 0 ? [p, p + 1, p + 2] : [p - 1, p - 2, p - 3]).filter((q) => q >= 0 && q < end), out = (dir > 0 ? [p - 1, p - 2, p - 3] : [p, p + 1, p + 2]).filter((q) => q >= 0 && q < end);
      const i = inn.reduce((s, q) => s + line(q), 0) / Math.max(1, inn.length), u = out.length ? out.reduce((s, q) => s + line(q), 0) / out.length : 0, v = i - u;
      if (v > best) { best = v; pos = p; }
    }
    const inn = line(clamp(pos + (dir > 0 ? 2 : -3), 0, end - 1)), out = pos <= 0 || pos >= end ? 0 : line(clamp(pos + (dir > 0 ? -3 : 2), 0, end - 1));
    // At the rim of the picture a side only counts when what lies beyond it clearly stayed the same.
    const rim = key === 'x0' || key === 'y0' ? from <= 0 : from >= end;
    if (rim && (Math.abs(pos - from) < 3 || inn < 8 || inn / (out + 1.5) < 2.5)) return;
    o[key] = pos; if (pos > 0 && pos < end) sharp = Math.min(sharp, inn / (out + 1.5));
  };
  side('x0'); side('x1'); side('y0'); side('y1');
  return { r: o, sharp };
};

export interface Event { i: number; r: Rect; fill: number; out: number; sharp: number; solid: number; full: boolean; hole?: boolean } // hole: everything but this box changed; solid: share of the points in the box that changed

/** Marks for the cells of moment j against moment i: 1 changed, 2 the same with something to see there, 0 cannot tell. */
const marks = (f: Moment[], z: Size, i: number, j: number, base: (c: number) => number) => {
  const N = z.cols * z.rows, mark = new Uint8Array(N), next = j === i + 1; let on = 0, lively = 0;
  for (let c = 0; c < N; c++) {
    const y0 = ((c / z.cols) | 0) * CELL, x0 = (c % z.cols) * CELL, m = f[j].m, p = f[i].m; let v = f[j].ch[c];
    if (!next) { v = 0; for (let y = y0; y < y0 + CELL; y++) for (let x = x0; x < x0 + CELL; x++) v += Math.abs(m[y * z.w + x] - p[y * z.w + x]); v /= CELL * CELL; for (let k = 0; k < 3; k++) v = Math.max(v, Math.abs(f[j].hue[c * 3 + k] - f[i].hue[c * 3 + k]) * 0.8); }
    const b = base(c);
    if (v > 6 && v > b * 2.2 + 5) { mark[c] = 1; on++; continue; }
    let t = 0; for (let y = y0; y < y0 + CELL; y++) for (let x = x0; x < x0 + CELL - 1; x++) t += Math.abs(m[y * z.w + x + 1] - m[y * z.w + x]);
    if (t > CELL * (CELL - 1) * 3 || b > 4) { mark[c] = 2; lively++; }
  }
  return { mark, on: on / N, lively: lively / N };
};
/** The box in which moment j differs from moment i, or everything, or nothing that can be named. */
export const change = (f: Moment[], z: Size, i: number, j: number, base: (c: number) => number): Event | null => {
  const N = z.cols * z.rows, { mark, on, lively } = marks(f, z, i, j, base), whole = { x0: 0, y0: 0, x1: z.w, y1: z.h };
  if (on < 0.025) return null;
  const w = new Float32Array(N);
  const look = (hole: boolean) => {
    for (let c = 0; c < N; c++) w[c] = hole ? (mark[c] === 2 ? 1 : mark[c] === 0 ? 0.25 : -1.2) : mark[c] === 1 ? 1 : mark[c] === 0 ? -0.3 : -1.1;
    const { r } = heaviest(w, z); let has = 0, size = 0, spill = 0;
    for (let c = 0; c < N; c++) { const x = c % z.cols, y = (c / z.cols) | 0, hit = hole ? mark[c] !== 1 : mark[c] === 1; if (x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1) { size++; if (hit) has++; } else if (hit && (!hole || mark[c] === 2)) spill++; }
    return { r: { x0: r.x0 * CELL, y0: r.y0 * CELL, x1: r.x1 * CELL, y1: r.y1 * CELL }, fill: has / Math.max(1, size), out: spill / Math.max(1, N - size), size: size / N };
  };
  const a = look(false), all: Event = { i: j, r: whole, fill: on, out: 0, sharp: 0, solid: on, full: true };
  const diff = new Uint8Array(z.w * z.h), p = f[i].m, q = f[j].m; for (let k = 0; k < diff.length; k++) diff[k] = Math.abs(p[k] - q[k]);
  if (a.size > 0.95 || on > 0.95) {
    // A picture that leaves only a thin rim free touches every cell.
    const s = sides(diff, z, whole); if (s.sharp < 9 && s.sharp > 2.5 && s.r.x0 > 0 && s.r.y0 > 0 && s.r.x1 < z.w && s.r.y1 < z.h) return { i: j, r: s.r, fill: on, out: 0, sharp: s.sharp, solid: on, full: false };
    return all;
  }
  if (a.fill > 0.55 && a.out < 0.13 && a.size > 0.03) {
    const s = sides(diff, z, a.r); let n = 0, m = 0; for (let y = s.r.y0; y < s.r.y1; y++) for (let x = s.r.x0; x < s.r.x1; x++) { m++; if (diff[y * z.w + x] > 7) n++; }
    return { i: j, r: s.r, fill: a.fill, out: a.out, sharp: s.sharp, solid: n / Math.max(1, m), full: false };
  }
  if (on > 0.3) {
    const h = look(true);
    if (h.size > 0.04 && h.fill > 0.85 && h.out < 0.2 && lively > 0.03) { const s = sides(diff.map((v) => 40 - Math.min(40, v * 2)), z, h.r); return { i: j, r: s.r, fill: h.fill, out: h.out, sharp: s.sharp, solid: h.fill, full: false, hole: true }; }
    return all;
  }
  return null;
};
/** What each cell does anyway at this moment, because the camera or the scene moves. */
const usual = (f: Moment[], i: number) => {
  const near: Uint8Array[] = []; for (let k = 1; k <= 5; k++) { if (i - k > 0) near.push(f[i - k].ch); if (i + k < f.length) near.push(f[i + k].ch); }
  const v = new Uint8Array(near.length), n = near.length;
  return (c: number) => { for (let j = 0; j < n; j++) { const x = near[j][c]; let q = j - 1; while (q >= 0 && v[q] > x) { v[q + 1] = v[q]; q--; } v[q + 1] = x; } return n ? v[n >> 1] : 0; };
};

/** Moments at which a box of the picture changes and the rest does not. `full` ones change everywhere. */
export const boxEvents = (f: Moment[], z: Size): Event[] => {
  const ev: Event[] = [], N = z.cols * z.rows;
  for (let i = 1; i < f.length; i++) { let hot = 0; for (let c = 0; c < N; c++) if (f[i].ch[c] > 7) hot++; if (hot < N * 0.025) continue; const e = change(f, z, i - 1, i, usual(f, i)); if (e) ev.push(e); }
  return ev;
};

/** Share of a box's outline, on the sides inside the picture, where there is a sharp step. The weakest side counts most. */
export const outline = (f: Moment[], z: Size, r: Rect, from: number, to: number): number => {
  const ks = [...new Set([from, (from + to) >> 1, to])].filter((k) => k >= 0 && k < f.length), v: number[] = [];
  const w = r.x1 - r.x0, h = r.y1 - r.y0, cx = Math.round(w * 0.15), cy = Math.round(h * 0.15);
  for (const [on, edge, a, b, upright, dir] of [[r.x0 > 1, r.x0, r.y0 + cy, r.y1 - cy, true, 1], [r.x1 < z.w - 1, r.x1, r.y0 + cy, r.y1 - cy, true, -1], [r.y0 > 1, r.y0, r.x0 + cx, r.x1 - cx, false, 1], [r.y1 < z.h - 1, r.y1, r.x0 + cx, r.x1 - cx, false, -1]] as const) {
    if (!on) continue; let hit = 0, n = 0;
    for (const k of ks) { const m = f[k].m, at = (p: number, q: number) => m[upright ? clamp(q, 0, z.h - 1) * z.w + clamp(p, 0, z.w - 1) : clamp(p, 0, z.h - 1) * z.w + clamp(q, 0, z.w - 1)];
      for (let q = a; q < b; q++) { let best = 0; for (const o of [-1, 0, 1]) { const e = edge + o, i1 = dir > 0 ? e + 1 : e - 2, o1 = dir > 0 ? e - 2 : e + 1, step = Math.abs(at(i1, q) - at(o1, q)), calm = Math.abs(at(i1, q) - at(i1 + dir, q)) + Math.abs(at(o1, q) - at(o1 - dir, q)); if (step > 7 && step > calm * 1.2) best = 1; } hit += best; n++; } }
    v.push(hit / Math.max(1, n));
  }
  if (!v.length) return 0;
  return 0.5 * Math.min(...v) + (0.5 * v.reduce((p, q) => p + q, 0)) / v.length;
};

/** The box around the middle of the picture whose outline is clearest over a few moments, and how clear it is (as `outline` counts it). Finds a picture even when everything behind it moves. */
export const middleBox = (f: Moment[], z: Size, from: number, to: number): { r: Rect; v: number; usual: number } => {
  const { w, h } = z, U = new Uint16Array((w + 1) * (h + 1)), V = new Uint16Array((w + 1) * (h + 1)), ks = [...new Set([from, to])].filter((k) => k >= 0 && k < f.length);
  for (const k of ks) { const m = f[k].m;
    const hit = (p: number, d: number) => { const a = m[p - 2 * d], b = m[p + d], s = Math.abs(a - b); return s > 7 && s > (Math.abs(b - m[p + 2 * d]) + Math.abs(a - m[p - 3 * d])) * 1.2; }; // the step between two points on either side of an edge, against how calm it is beside it
    for (let y = 0; y < h; y++) for (let x = 5; x < w - 5; x++) if (hit(y * w + x - 1, 1) || hit(y * w + x, 1) || hit(y * w + x + 1, 1)) U[(y + 1) * (w + 1) + x]++;
    for (let y = 5; y < h - 5; y++) for (let x = 0; x < w; x++) if (hit((y - 1) * w + x, w) || hit(y * w + x, w) || hit((y + 1) * w + x, w)) V[y * (w + 1) + x + 1]++; }
  for (let x = 0; x <= w; x++) for (let y = 1; y <= h; y++) U[y * (w + 1) + x] += U[(y - 1) * (w + 1) + x];
  for (let y = 0; y <= h; y++) for (let x = 1; x <= w; x++) V[y * (w + 1) + x] += V[y * (w + 1) + x - 1];
  let v = 0, r: Rect = { x0: 0, y0: 0, x1: w, y1: h }, sum = 0, count = 0;
  for (let a = Math.round(w * 0.1); a <= w / 2 - 5; a++) for (let b = Math.round(h * 0.08); b <= h / 2 - 5; b++) {
    const x0 = Math.round(w / 2 - a), x1 = w - x0, y0 = Math.round(h / 2 - b), y1 = h - y0, cx = Math.round(a * 0.3), cy = Math.round(b * 0.3), p = y0 + cy, q = y1 - cy, s = x0 + cx, e = x1 - cx, n = (q - p) * ks.length, k = (e - s) * ks.length;
    const l = (U[q * (w + 1) + x0] - U[p * (w + 1) + x0]) / n, g = (U[q * (w + 1) + x1] - U[p * (w + 1) + x1]) / n, t = (V[y0 * (w + 1) + e] - V[y0 * (w + 1) + s]) / k, d = (V[y1 * (w + 1) + e] - V[y1 * (w + 1) + s]) / k;
    const o = 0.5 * Math.min(l, g, t, d) + (l + g + t + d) / 8; sum += o; count++; if (o > v) { v = o; r = { x0, y0, x1, y1 }; }
  }
  return { r, v, usual: sum / Math.max(1, count) };
};

/** Rounding of a box's corners, 0 to 1, from the points that changed when it appeared (`d`: the difference, or the step against what is outside). */
const roundOf = (f: Moment[], z: Size, r: Rect, i: number): number => {
  const w = r.x1 - r.x0, h = r.y1 - r.y0, half = Math.min(w, h) / 2;
  if (r.x0 < 1 || r.y0 < 1 || r.x1 > z.w - 1 || r.y1 > z.h - 1 || half < 6) return 0;
  const P = Math.max(4, Math.round(half * 0.7)), p = f[i - 1].m, q = f[i].m, cs: [number, number, number, number][] = [[r.x0, r.y0, 1, 1], [r.x1 - 1, r.y0, -1, 1], [r.x0, r.y1 - 1, 1, -1], [r.x1 - 1, r.y1 - 1, -1, -1]];
  // Points of the corners that did not change belong to the picture behind.
  const same: number[] = [], seen = new Uint8Array(P * P), moved = new Uint8Array(P * P);
  for (const [cx, cy, sx, sy] of cs) for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) { const k = (cy + sy * y) * z.w + cx + sx * x; seen[y * P + x]++; if (Math.abs(p[k] - q[k]) > 7) moved[y * P + x]++; }
  for (let k = 0; k < P * P; k++) same.push(moved[k] / seen[k]);
  let best = 1e9, out = 0;
  for (let R = 0; R <= half; R += 0.5) { let e = 0; for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) { const dx = R - x - 0.5, dy = R - y - 0.5, inn = dx <= 0 || dy <= 0 ? 1 : clamp(R - Math.hypot(dx, dy) + 0.5, 0, 1); e += Math.abs(inn - same[y * P + x]); } if (e < best - 0.15) { best = e; out = R; } }
  return clamp((out + (out > 0 ? 0.3 : 0)) / half, 0, 1);
};

const flatness = (f: Moment, z: Size, r: Rect) => { let lo = 255, hi = 0, s = 0, n = 0; const h = new Uint32Array(256); for (let y = Math.max(0, r.y0); y < Math.min(z.h, r.y1); y++) for (let x = Math.max(0, r.x0); x < Math.min(z.w, r.x1); x++) { const v = f.m[y * z.w + x]; h[v]++; s += v; n++; } let c = 0; for (let v = 0; v < 256; v++) { c += h[v]; if (c > n * 0.04 && lo === 255) lo = v; if (c >= n * 0.96) { hi = v; break; } } return { range: hi - lo, mean: s / Math.max(1, n) }; };

/** Whether a box holds letters rather than a picture: the plain ground around it shows between them, in most of its eight parts. */
const lettered = (b: Moment, z: Size, r: Rect) => {
  const at = (x: number, y: number) => b.m[clamp(y, 0, z.h - 1) * z.w + clamp(x, 0, z.w - 1)], rim: number[] = [];
  for (let x = r.x0; x < r.x1; x++) rim.push(at(x, r.y0 - 3), at(x, r.y1 + 2)); for (let y = r.y0; y < r.y1; y++) rim.push(at(r.x0 - 3, y), at(r.x1 + 2, y));
  const g = median(rim); if (rim.filter((v) => Math.abs(v - g) < 14).length < rim.length * 0.65) return false;
  const same = new Float32Array(8), all = new Float32Array(8);
  for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) { const k = (y * 2 < r.y0 + r.y1 ? 0 : 4) + Math.min(3, (((x - r.x0) * 4) / (r.x1 - r.x0)) | 0); all[k]++; if (Math.abs(at(x, y) - g) < 14) same[k]++; }
  return same.filter((v, k) => v > all[k] * 0.12).length > 5;
};

/** Straight steps along a line of the picture that are there in every one of these looks. 0..1 for each of 24 parts. */
const lines = (bs: Big[], up: boolean) => {
  const L = up ? bs[0].w : bs[0].h, o = new Float32Array(L * BLOCKS), n = bs.length, src = bs.map((b) => (up ? b.cols : b.rows)), v = new Uint8Array(n), k = n >> 2;
  for (let i = 0; i < o.length; i++) {
    for (let j = 0; j < n; j++) { const x = src[j][i]; let q = j - 1; while (q >= 0 && v[q] > x) { v[q + 1] = v[q]; q--; } v[q + 1] = x; }
    o[i] = v[k] / 255;
  }
  return { L, o };
};
/** Average over a part of a line, given as shares of its length. */
const part = (l: { o: Float32Array }, p: number, a: number, b: number) => { let s = 0, n = 0; for (let k = 0; k < BLOCKS; k++) { const w = Math.min(b, (k + 1) / BLOCKS) - Math.max(a, k / BLOCKS); if (w > 0) { s += l.o[p * BLOCKS + k] * w; n += w; } } return n ? s / n : 0; };
const during = (big: Big[], from: number, to: number) => { const all = big.filter((b) => b.t >= from - 0.002 && b.t < to - 0.004), hop = Math.max(1, Math.floor(all.length / 9)); return all.filter((_, i) => i % hop === 0).slice(0, 10); };

/** Cuts a stretch of the video into panels where dead straight seams run all the way across. Horizons and walls hardly ever do. */
const panels = (f: Moment[], z: Size, bs: Big[], i: number, least = 0): Rect[] => {
  const V = lines(bs, true), H = lines(bs, false), out: Rect[] = [], plain = (r: Rect) => flatness(f[i], z, r).range < 10;
  const cut = (r: { x0: number; y0: number; x1: number; y1: number }, deep: number) => {
    let best = 0, at = 0, up = false;
    for (const u of [true, false]) {
      const l = u ? V : H, lo = u ? r.x0 : r.y0, hi = u ? r.x1 : r.y1; if (hi - lo < 0.2) continue;
      for (let p = Math.ceil((lo + 0.008) * l.L); p < (hi - 0.008) * l.L; p++) { const s = part(l, p, u ? r.y0 : r.x0, u ? r.y1 : r.x1), neat = [0.5, 1 / 3, 2 / 3, 0.25, 0.75].some((x) => Math.abs(x - p / l.L) < 0.02), v = s - Math.max(neat ? 0.48 : deep ? 0.62 : 0.76, deep ? 0 : least); if (v > best) { best = v; at = p / l.L; up = u; } }
    }
    if (deep > 6 || best <= 0) { out.push({ x0: Math.round(r.x0 * z.w), y0: Math.round(r.y0 * z.h), x1: Math.round(r.x1 * z.w), y1: Math.round(r.y1 * z.h) }); return; }
    cut(up ? { ...r, x1: at } : { ...r, y1: at }, deep + 1); cut(up ? { ...r, x0: at } : { ...r, y0: at }, deep + 1);
  };
  cut({ x0: 0, y0: 0, x1: 1, y1: 1 }, 0);
  // Narrow plain strips between panels are the background showing through; narrow pictures mean the seams were part of the scene.
  const thin = (r: Rect) => r.x1 - r.x0 < z.w * 0.12 || r.y1 - r.y0 < z.h * 0.1, wide = out.filter((r) => !thin(r));
  return wide.length > 1 && out.every((r) => !thin(r) || plain(r) || Math.min((r.x1 - r.x0) / z.w, (r.y1 - r.y0) / z.h) < 0.03) ? wide : [];
};
/** A framed picture that is there from the first moment of a stretch. */
const framed = (z: Size, bs: Big[]): Rect | null => {
  const V = lines(bs, true), H = lines(bs, false);
  const strong = (l: { L: number; o: Float32Array }) => { const v: { p: number; s: number }[] = []; for (let p = 4; p < l.L - 4; p++) { let run = 0, top = 0; for (let k = 0; k < BLOCKS; k++) { run = l.o[p * BLOCKS + k] > 0.4 ? run + l.o[p * BLOCKS + k] : 0; top = Math.max(top, run); } if (top > 1.6) v.push({ p, s: top }); } v.sort((a, b) => b.s - a.s); const o: typeof v = []; for (const x of v) if (!o.some((q) => Math.abs(q.p - x.p) < 5) && o.length < 12) o.push(x); return o.sort((a, b) => a.p - b.p); };
  const vs = strong(V), hs = strong(H); let top = 0, r: Rect | null = null;
  for (let a = 0; a < vs.length; a++) for (let b = a + 1; b < vs.length; b++) for (let c = 0; c < hs.length; c++) for (let d = c + 1; d < hs.length; d++) {
    const x0 = vs[a].p / V.L, x1 = vs[b].p / V.L, y0 = hs[c].p / H.L, y1 = hs[d].p / H.L, w = x1 - x0, h = y1 - y0; if (w < 0.16 || h < 0.1) continue;
    const mx = w * 0.14, my = h * 0.14, on = [part(V, vs[a].p, y0 + my, y1 - my), part(V, vs[b].p, y0 + my, y1 - my), part(H, hs[c].p, x0 + mx, x1 - mx), part(H, hs[d].p, x0 + mx, x1 - mx)], low = Math.min(...on), mean = on.reduce((p, q) => p + q, 0) / 4;
    if (low < 0.36 || mean < 0.52 || (w * h < 0.2 && (low < 0.56 || mean < 0.72))) continue; // a small one may as well be a window or a sign in the picture
    // Beyond its corners the lines must end.
    const past = Math.max(part(V, vs[a].p, 0, y0 - 0.02), part(V, vs[b].p, 0, y0 - 0.02), part(H, hs[c].p, 0, x0 - 0.02), part(H, hs[d].p, x1 + 0.02, 1)); if (past > 0.4) continue;
    const v = mean * Math.sqrt(w * h); if (v > top) { top = v; r = { x0: Math.round(x0 * z.w), y0: Math.round(y0 * z.h), x1: Math.round(x1 * z.w), y1: Math.round(y1 * z.h) }; }
  }
  return r;
};

export interface Layer { r: Rect; a: number; b: number; round: number; anim: string; settled: number; keys?: { i: number; r: Rect }[]; end: 'cut' | 'covered' | 'gone' } // a, b: first moment and the one after the last
/** What the layers say about the picture behind them: when it changes, and when it is nothing but a colour. */
export interface Stack { layers: Layer[]; cuts: { i: number; why: 'all' | 'under' }[]; drop: Set<number>; solid: { a: number; b: number; luma: number }[]; joined: { a: number; b: number }[] }

/** Follows a box over time by its outline, for pictures that drift or keep growing. */
const follow = (f: Moment[], z: Size, r0: Rect, a: number, b: number) => {
  const keys: { i: number; r: Rect }[] = [{ i: a, r: r0 }]; let r = { ...r0 };
  const line = (m: Uint8Array, key: keyof Rect, p: number, q: Rect) => { const up = key === 'x0' || key === 'x1', L = up ? z.w : z.h, dir = key === 'x0' || key === 'y0' ? 1 : -1, s = up ? q.y0 : q.x0, e = up ? q.y1 : q.x1, c = Math.round((e - s) * 0.18); if (p < 3 || p > L - 3) return -1; let v = 0; for (let k = s + c; k < e - c; k++) { const g = (o: number) => m[up ? k * z.w + clamp(o, 0, z.w - 1) : clamp(o, 0, z.h - 1) * z.w + k], i1 = dir > 0 ? p + 1 : p - 2, o1 = dir > 0 ? p - 2 : p + 1; v += Math.min(50, Math.abs(g(i1) - g(o1))); } return v / Math.max(1, e - s - 2 * c); };
  const hop = Math.max(1, Math.round((b - a) / 24));
  for (let i = a + hop; i < b; i += hop) {
    const n = { ...r }; let ok = 0, all = 0;
    for (const key of ['x0', 'y0', 'x1', 'y1'] as const) { if (r[key] < 2 || r[key] > (key[0] === 'x' ? z.w : z.h) - 2) continue; all++; let best = 0, at = r[key]; const own = line(f[i].m, key, r[key], r); for (let o = -4; o <= 4; o++) { const v = line(f[i].m, key, r[key] + o, r) - Math.abs(o) * 0.35; if (v > best) { best = v; at = r[key] + o; } } if (best > 5) { ok++; if (best > own + 2) n[key] = at; } }
    if (!all || ok < all) return null;
    r = n; keys.push({ i, r: { ...r } });
  }
  return keys;
};

/** Puts the box changes together into layers with a beginning and an end. `cuts` are whole-picture changes already found, as [first moment after, last moment before]. */
export const findLayers = (f: Moment[], big: Big[], z: Size, cuts: { a: number; b: number; soft: boolean }[], trace?: (...x: unknown[]) => void, asOne: (a: number, b: number) => boolean = () => false): Stack => {
  const n = f.length, fps = (n - 1) / Math.max(1e-3, f[n - 1].t - f[0].t), W = z.w * z.h, ev = boxEvents(f, z), by = new Map(ev.map((e) => [e.i, e]));
  const layers: Layer[] = [], under: Stack['cuts'] = [], drop = new Set<number>(); let live: Layer[] = [];
  const large = (r: Rect) => areaOf(r) > W * 0.035 && r.x1 - r.x0 >= z.w * 0.16 && r.y1 - r.y0 >= z.h * 0.1;
  const good = (e: Event) => !e.full && large(e.r) && e.solid > 0.5 && ((e.sharp > 2.6 && e.fill > 0.6) || (e.sharp > 1.3 && e.fill > 0.85 && e.out < 0.05 && outline(f, z, e.r, e.i, Math.min(n - 1, e.i + 2)) > 0.85));
  const found = new Map<number, Rect>();
  const lighting: { a: number; b: number }[] = [], mine = cuts.filter((c) => {
    // Something slides in, but it stops before it fills the picture.
    if (c.soft) { const on = ev.filter((e) => e.i > c.a && e.i <= c.b + 1), own = on.filter((e) => good(e) && outline(f, z, e.r, e.i, e.i + 1) > 0.7); if (own.length > 1 && !on.some((e) => e.full || areaOf(e.r) > W * 0.62) && own.every((e, k) => !k || inside(own[k - 1].r, e.r) > 0.9) && outline(f, z, own[own.length - 1].r, Math.min(n - 1, c.b + 2), Math.min(n - 1, c.b + 4)) > 0.6) { drop.add(c.b); trace?.('stops short', f[c.b].t); return false; } }
    // It lit up in the very same box for moments on end, and only then became as bright as the picture beside it.
    const lit = c.soft ? ev.filter((q) => q.i > c.a && q.i <= c.b) : []; if (lit.length > 1 && lit.length === c.b - c.a && lit.every((q) => good(q) && q.sharp > 6 && alike(q.r, lit[0].r) > 0.95) && lit.filter((q) => outline(f, z, q.r, q.i, q.i) > 0.7).length > 1) { drop.add(c.b); lighting.push(c); return false; }
    const e = change(f, z, c.a, c.b, c.b === c.a + 1 ? usual(f, c.b) : () => 3); const box = !!e && !e.full && !e.hole && good(e) && outline(f, z, e.r, c.b, Math.min(n - 1, c.b + 2)) > 0.7; if (box) { drop.add(c.b); return false; }
    // A busy picture behind can hide the box in the numbers, but its frame can still be seen, and around it nothing new.
    if (e && !e.full) return true;
    const bs = during(big, f[c.b].t, f[Math.min(n - 1, c.b + Math.round(fps * 0.25))].t), p = bs.length ? framed(z, bs) : null;
    if (!p || !large(p) || outline(f, z, p, c.b, Math.min(n - 1, c.b + 2)) < 0.8 || outline(f, z, p, Math.max(0, c.a - 2), c.a) > 0.6) return true;
    const { mark } = marks(f, z, c.a, c.b, usual(f, c.b)); let out = 0, hot = 0; for (let k = 0; k < mark.length; k++) { const x = (k % z.cols) * CELL + 2, y = ((k / z.cols) | 0) * CELL + 2; if (x < p.x0 - 3 || x > p.x1 + 3 || y < p.y0 - 3 || y > p.y1 + 3) { out++; if (mark[k] === 1) hot++; } }
    if (out < mark.length * 0.12 || hot > out * 0.35) return true;
    found.set(c.b, p); drop.add(c.b); return false; });
  interface Step { solid?: number; sure?: boolean; maybe?: boolean; middle?: boolean; full?: boolean; i: number; from: number; r: Rect; kind: 'box' | 'hole' | 'all'; anim: string; settled: number }
  const steps: Step[] = [];
  const soft = mine.filter((c) => c.soft), inSoft = (i: number) => soft.find((c) => i > c.a && i <= c.b);
  // A layer that slides or grows into place changes the picture for several moments in a row.
  const used = new Set<number>();
  for (let k = 0; k < ev.length; k++) {
    let q = k; const run = [ev[k]];
    while (q + 1 < ev.length && ev[q + 1].i - ev[q].i <= 1 && !ev[q + 1].full && !ev[q].full && run.length < fps * 0.9) run.push(ev[++q]);
    if (run.length < 3 || ev[k].full) continue;
    // Several separate boxes, each in its own place, are panels appearing one after another.
    const parts = run.filter((e) => good(e) && outline(f, z, e.r, e.i, e.i + 1) > 0.72);
    if (parts.length === run.length && run.every((e, i) => !i || overlap(e.r, run[i - 1].r) < areaOf(e.r) * 0.1)) continue;
    for (let s = 0; s < run.length - 1; s++) {
      let done = false; if (inSoft(run[s].i) || inSoft(run[s].i + 1)) continue; // a wipe or a slide of the whole picture
      for (let e = Math.min(run.length - 1, s + Math.round(fps * 0.8)); e >= s + 2; e--) {
        const a = run[s].i - 1, b = Math.min(n - 1, run[e].i), c = change(f, z, a, b, () => 3);
        if (!c || c.full || c.hole || !large(c.r) || c.sharp < 3 || c.solid < 0.62 || c.fill < 0.7 || c.out > 0.06) continue;
        const after = outline(f, z, c.r, b, Math.min(n - 1, b + 2)); if (after < 0.74) continue;
        // A box that was simply there from one moment to the next did not slide in, whatever moved behind it.
        const rows = (i: number) => { let d = 0, t = 0; const p = f[a].m, q = f[i].m; for (let y = c.r.y0; y < c.r.y1; y += 2) for (let x = c.r.x0; x < c.r.x1; x += 2) { t++; if (Math.abs(p[y * z.w + x] - q[y * z.w + x]) > 9) d++; } return d / t; };
        if (Array.from({ length: b - a }, (_, i) => rows(a + i + 1)).some((v, i, l) => (l[i - 1] ?? 0) < 0.12 && v > 0.6)) continue;
        // On the way in, the box already found is a smaller or shifted form of the last one.
        const way: { i: number; r: Rect }[] = []; for (let i = a + 1; i < b; i++) { const m = change(f, z, a, i, () => 3); if (m && !m.full && !m.hole && m.solid > 0.5) way.push({ i, r: m.r }); }
        const anim = way.length ? arrival(way[0].r, c.r, z) : ''; if (!anim) continue;
        steps.push({ i: run[s].i, from: a, r: c.r, kind: 'box', anim, settled: b }); for (let x = s; x <= e; x++) used.add(run[x].i); s = e; done = true; break;
      }
      if (done) continue;
    }
    k = q;
  }
  for (const [i, r] of found) { steps.push({ i, from: i - 1, r, kind: 'box', anim: '', settled: i }); used.add(i); }
  for (const e of ev) {
    if (used.has(e.i)) continue;
    if (e.full) { if (mine.some((c) => !c.soft && c.b === e.i)) steps.push({ i: e.i, from: e.i - 1, r: e.r, kind: 'all', anim: '', settled: e.i }); continue; }
    if (e.hole) { steps.push({ i: e.i, from: e.i - 1, r: e.r, kind: 'hole', anim: '', settled: e.i }); continue; }
    if (good(e)) steps.push({ solid: e.solid, sure: e.sharp >= 4 && e.fill > 0.95 && e.solid > 0.75 && e.out < 0.02, i: e.i, from: e.i - 1, r: e.r, kind: 'box', anim: '', settled: e.i });
    else if (e.fill > 0.6 && e.solid > 0.5 && large(e.r)) steps.push({ maybe: true, full: e.fill > 0.85 && e.solid > 0.8, i: e.i, from: e.i - 1, r: e.r, kind: 'box', anim: '', settled: e.i });
  }
  // A picture in the middle, over something that moves so much that the change is no longer a clean box: its outline appears from one moment to the next.
  const hits = (i: number, r: Rect, inn: boolean) => { let o = 0, c = 0; const a = f[i - 1].m, b = f[i].m; for (let y = 0; y < z.h; y += 2) for (let x = 0; x < z.w; x += 2) { if ((x >= r.x0 - 1 && x <= r.x1 && y >= r.y0 - 1 && y <= r.y1) !== inn) continue; c++; if (Math.abs(a[y * z.w + x] - b[y * z.w + x]) > 12) o++; } return o / Math.max(1, c); };
  const core = { x0: Math.round(z.w * 0.38), y0: Math.round(z.h * 0.38), x1: Math.round(z.w * 0.62), y1: Math.round(z.h * 0.62) };
  for (let i = 3; i < n - 2; i++) {
    if (hits(i, core, true) < 0.4) continue;
    const m = middleBox(f, z, i, i + 1), had = steps.find((s) => s.kind === 'box' && !s.maybe && Math.abs(s.i - i) < 2 && outline(f, z, s.r, s.settled, Math.min(n - 1, s.settled + 1)) > 0.7);
    // Three of the sides are the same and the fourth ran off to the edge of the picture: the middle one is right.
    if (had && !(had.anim && m.v > 0.9 && m.v - m.usual > 0.4) && !(had.i === i && m.v > 0.9 && [m.r.x0 - had.r.x0, m.r.y0 - had.r.y0, m.r.x1 - had.r.x1, m.r.y1 - had.r.y1].filter((d) => Math.abs(d) < 3).length === 3)) continue;
    if (m.v < 0.7 || m.v - m.usual < 0.4 || areaOf(m.r) < W * 0.06 || hits(i, m.r, false) > 0.45 || (m.v < 0.86 && mine.some((c) => i > c.a && i <= c.b + 3)) || hits(i, m.r, true) < 0.4 || outline(f, z, m.r, i - 3, i - 2) > 0.45) continue;
    trace?.('middle', f[i].t, m.v, boxOf(m.r, z)); for (let k = steps.length - 1; k >= 0; k--) if (Math.abs(steps[k].i - i) < 2 && steps[k].kind !== 'all') steps.splice(k, 1);
    steps.push({ sure: true, middle: true, i, from: i - 1, r: m.r, kind: 'box', anim: '', settled: i });
  }
  for (const c of mine) if (c.soft) steps.push({ i: c.b, from: c.a, r: { x0: 0, y0: 0, x1: z.w, y1: z.h }, kind: 'all', anim: '', settled: c.b }); else if (!steps.some((s) => s.i === c.b)) steps.push({ i: c.b, from: c.a, r: { x0: 0, y0: 0, x1: z.w, y1: z.h }, kind: 'all', anim: '', settled: c.b });
  steps.sort((a, b) => a.i - b.i || +(a.kind === 'all') - +(b.kind === 'all'));
  const finish = (l: Layer, i: number, end: Layer['end']) => { l.b = i; l.end = end; live = live.filter((q) => q !== l); if (l.b > l.a) layers.push(l); };
  const start = (r: Rect, i: number, s: Step | null): Layer => { const l: Layer = { r, a: i, b: n, round: s ? roundOf(f, z, r, s.settled) : 0, anim: s?.anim ?? '', settled: s?.settled ?? i, end: 'cut' }; live.push(l); return l; };
  let last = 0; const faint: Step[] = [];
  /** Panels or a frame that were there from the start of a stretch, found by their seams. */
  const scan = (a: number, b: number) => {
    const next = steps.find((s) => s.i > a && s.kind === 'box' && s.i < b)?.i ?? b, end = Math.min(next, b, n - 1), bs = during(big, f[a].t, f[end].t);
    if (bs.length < 2 || f[end].t - f[a].t < 0.24) return; // too short to be sure that a line stands still
    const one = asOne(a, end), ps = panels(f, z, bs, (a + end) >> 1, one ? 0.8 : 0); // the camera went closer to all of it at once, or all of it lies blurred behind itself: one picture, unless the seam is beyond doubt
    trace?.('scan', f[a].t, f[end].t, bs.length, ps.length);
    if (ps.length > 1) { for (const r of ps) if (flatness(f[a], z, r).range >= 10 || flatness(f[(a + end) >> 1], z, r).range >= 10) start(r, a, null); return; }
    const p = one ? null : framed(z, bs); if (p && flatness(f[(a + end) >> 1], z, p).range >= 10) start(p, a, null);
  };
  const nextAll = (i: number) => steps.find((s) => s.i > i && s.kind === 'all')?.from ?? n - 1;
  scan(0, nextAll(0) + 1);
  for (const s of steps) {
    if (s.i < last || (s.kind === 'all' && drop.has(s.i))) continue;
    if (s.maybe) {
      // Not clear by itself. If a picture stands in the same place already, look for the same shape at another size.
      // The box itself changed all over and is still there: the next picture in the same place.
      const next = live.find((q) => alike(q.r, s.r) > 0.8 && s.i - q.settled > 1); if (next && s.full && outline(f, z, next.r, s.i, Math.min(n - 1, s.i + 2)) > Math.max(0.55, outline(f, z, next.r, Math.max(0, s.i - 3), s.i - 1) * 0.75)) { finish(next, s.i, 'covered'); const l = start(next.r, s.i, s); l.round = next.round; drop.add(s.i); trace?.('next', f[s.i].t); continue; }
      const l = live.find((q) => inside(q.r, s.r) > 0.9 && s.i - q.settled > 1), g = l && grown(f, z, l.r, s.i); if (!l || !g) {
        const g0 = live.find((l) => alike(l.r, s.r) > 0.8 && s.i - l.settled > 1); if (g0) { const a = outline(f, z, g0.r, s.i, Math.min(n - 1, s.i + 2)), b = outline(f, z, g0.r, Math.max(0, s.i - 3), s.i - 1); if (a < b * 0.6 && b > 0.6) { finish(g0, s.i, 'gone'); drop.add(s.i); continue; } }
        continue;
      }
      finish(l, s.i, 'covered'); start(g, s.i, { ...s, r: g }); drop.add(s.i); trace?.('grown', f[s.i].t, boxOf(g, z)); continue;
    }
    if (s.kind === 'all') {
      const old = [...live]; for (const l of old) finish(l, s.from + 1, 'cut');
      last = s.i; scan(s.i, nextAll(s.i) + 1);
      // The same split screen before and after what looked like a slow change: something moved in it, and it never ended.
      if (s.i - s.from > 1 && old.length > 1 && live.length === old.length && live.every((l) => old.some((q) => alike(q.r, l.r) > 0.85))) { for (const l of old) { const k = layers.indexOf(l); if (k >= 0) layers.splice(k, 1); l.b = n; l.end = 'cut'; } live = old; drop.add(s.i); trace?.('split goes on', f[s.i].t); }
      continue;
    }
    const wait = steps.find((q) => q.i > s.i)?.from ?? n - 1, until = Math.min(n - 1, s.settled + 2, Math.max(s.settled, wait)), after = outline(f, z, s.r, s.settled, until), before = s.i > 2 ? outline(f, z, s.r, Math.max(0, s.from - 2), s.from) : 0;
    if (s.kind === 'box' && [s.r.x0 < 2, s.r.y0 < 2, s.r.x1 > z.w - 2, s.r.y1 > z.h - 2].filter(Boolean).length === 3) {
      // Along one side of the picture, and a blink later everywhere: a whole new picture on its way in.
      const dark = (k: number) => { let v = 0, c = 0; for (let y = 0; y < z.h; y += 2) for (let x = 0; x < z.w; x += 2) if (x < s.r.x0 - 2 || x > s.r.x1 + 2 || y < s.r.y0 - 2 || y > s.r.y1 + 2) { v += f[k].m[y * z.w + x]; c++; } return v / Math.max(1, c) < 24; };
      if (dark(s.i) && Array.from({ length: Math.max(2, Math.round(fps * 0.09)) }, (_, k) => Math.min(n - 1, s.settled + 1 + k)).some((k) => !dark(k) && change(f, z, s.from, k, () => 3)?.full)) { trace?.('on its way', f[s.i].t); drop.delete(s.i); for (const l of [...live]) finish(l, s.i, 'cut'); continue; }
    }
    const same = live.find((l) => alike(l.r, s.r) > 0.8);
    if (s.kind === 'hole') {
      // The picture behind changed and the layer stayed.
      const l = live.find((q) => alike(q.r, s.r) > 0.7);
      if (l) { for (const q of [...live]) if (q !== l) finish(q, s.i, 'cut'); under.push({ i: s.i, why: 'under' }); drop.add(s.i); trace?.('under', f[s.i].t); }
      continue;
    }
    trace?.('box', f[s.i].t.toFixed(3), s.anim, boxOf(s.r, z), 'after', after.toFixed(2), 'before', before.toFixed(2), same ? 'same' : '');
    // The same box as one that came too faintly to be sure, and now its frame goes: the two together are a picture that was there in between.
    const came = !same && before > 0.45 && after < before * 0.75 ? faint.find((q) => alike(q.r, s.r) > 0.88 && q.i >= last && s.i - q.i > fps * 0.2 && outline(f, z, q.r, (q.i + s.i) >> 1, Math.min(n - 1, ((q.i + s.i) >> 1) + 1)) > 0.45) : undefined;
    if (came) { const l = start(came.r, came.i, came); finish(l, s.i, 'gone'); drop.add(came.i); drop.add(s.i); trace?.('faint', f[came.i].t, f[s.i].t); continue; }
    // While a picture lights up its frame may melt into one of the same brightness beside it. It is not gone then.
    const lost = !!same && after < Math.max(0.5, before * 0.68), other = lost && lighting.some((c) => s.i > c.a && s.i <= c.b);
    // Where a picture went is often plainer than where it came. Going back from there, its frame was there up to some moment: also over a cut of the picture behind it.
    const since = (l: Rect, i: number) => {
      const v = (k: number) => outline(f, z, l, clamp(k, 0, n - 1), clamp(k, 0, n - 1)), near = (k: number, by: number) => median([0, 1, 2, 3].map((q) => v(k + by * q)));
      for (let k = i - 3; k > 1; k--) { if (hits(k, l, true) < 0.35) continue; const a = near(k - 1, -1), b = near(k, 1); if (b > 0.6 && a < b * 0.72) return k; if (b < 0.6) return i; }
      return i;
    };
    if (lost && !other) { if (cuts.some((c) => Math.abs(c.b - same.a) < 2)) { const k = since(same.r, s.i); if (k < same.a - 2) { trace?.('since', f[same.a].t, f[k].t); same.a = k; } } finish(same, s.i, 'gone'); drop.add(s.i); continue; }
    if (!same && !s.anim && s.kind === 'box' && before > 0.72 && after < before * 0.45 && areaOf(s.r) > W * 0.04 && areaOf(s.r) < W * 0.6) { const k = since(s.r, s.i), rival = [...live, ...layers].filter((l) => alike(l.r, s.r) > 0.3 && l.b > k && l.a < s.i), clear = (r: Rect) => median([0.2, 0.35, 0.5, 0.65, 0.8].map((q) => { const m = Math.round(k + (s.i - k) * q); return outline(f, z, r, m, m); })); trace?.('since', f[s.i].t, f[k].t, rival.length); if (s.i - k > fps * 0.3 && rival.every((l) => clear(l.r) < clear(s.r) - 0.1)) { live = live.filter((l) => !rival.includes(l)); for (const l of rival) if (layers.includes(l)) layers.splice(layers.indexOf(l), 1); const l = start(s.r, k, { ...s, i: k, from: k, settled: k }); finish(l, s.i, 'gone'); drop.add(s.i); continue; } }
    // Bigger around the same middle, or longer on one side, a moment after it came: it is still on its way.
    // Panels under this box whose edges can still be seen were not covered. Something moved in them.
    const under2 = live.filter((l) => inside(l.r, s.r) > 0.9 && alike(l.r, s.r) < 0.8); if (under2.length > 1 && under2.reduce((v, l) => v + areaOf(l.r), 0) > areaOf(s.r) * 0.9 && under2.some((l) => { let o = 0, c = 0; const a = f[s.from].m, b = f[s.settled].m; for (let y = l.r.y0; y < l.r.y1; y += 2) for (let x = l.r.x0; x < l.r.x1; x += 2) { c++; if (Math.abs(a[y * z.w + x] - b[y * z.w + x]) > 12) o++; } return o < c * 0.4; }) && under2.every((l) => outline(f, z, l.r, s.settled, Math.min(n - 1, s.settled + 2)) > 0.7)) { trace?.('panels stay', f[s.i].t); drop.add(s.i); continue; }
    const close = (p: number, q: number) => Math.abs(p - q) < 3, grew = s.kind === 'box' && live.find((l) => s.i - l.settled <= 2 && f[s.i].t - f[l.a].t < 0.45 && inside(l.r, s.r) > 0.9 && areaOf(s.r) > areaOf(l.r) * 1.06
      && ((Math.abs(l.r.x0 + l.r.x1 - s.r.x0 - s.r.x1) < z.w * 0.08 && Math.abs(l.r.y0 + l.r.y1 - s.r.y0 - s.r.y1) < z.h * 0.08) || [close(l.r.x0, s.r.x0), close(l.r.y0, s.r.y0), close(l.r.x1, s.r.x1), close(l.r.y1, s.r.y1)].filter(Boolean).length === 3));
    if (grew && after > 0.4) { grew.anim ||= arrival(grew.r, s.r, z) || 'grow'; const q = { ...s.r }, g = grew.r; if (q.x0 < g.x0 && q.x0 < z.w * 0.08) q.x0 = 0; if (q.y0 < g.y0 && q.y0 < z.h * 0.08) q.y0 = 0; if (q.x1 > g.x1 && q.x1 > z.w * 0.92) q.x1 = z.w; if (q.y1 > g.y1 && q.y1 > z.h * 0.92) q.y1 = z.h; // the last bit of the way is too small a change to be seen
      grew.r = q; grew.settled = s.settled; drop.add(s.i); continue; }
    const need = live.some((l) => inside(l.r, s.r) > 0.85 || inside(s.r, l.r) > 0.85) ? 0.66 : 0.72;
    if (after < (s.sure ? 0.35 : need)) { if (after > 0.35 && !s.anim) faint.push(s); continue; } // over a busy surface the outline is hard to see, but the change itself was a clean box
    // Letters on a plain ground are not a picture.
    if (s.solid !== undefined && s.solid < 0.75 && !s.anim && lettered(f[s.settled], z, s.r)) continue;
    // Words on a plain box are not a picture.
    const flat = flatness(f[Math.min(n - 1, s.settled + 1)], z, s.r); if (flat.range < 16) { if (same) { finish(same, s.i, 'gone'); drop.add(s.i); } continue; }
    if (inSoft(s.i) && !s.anim && !s.middle) { const c = inSoft(s.i)!; if (ev.filter((e) => e.i > c.a && e.i <= c.b && good(e) && outline(f, z, e.r, e.i, e.i + 1) > 0.72).length < 1) continue; }
    if (areaOf(s.r) > W * 0.95) { for (const l of [...live]) finish(l, s.i, 'cut'); continue; }
    if (same && (other || s.i - same.a < fps * 0.09)) { same.r = s.r; same.settled = s.settled; drop.add(s.i); continue; }
    if (same) finish(same, s.i, 'covered');
    for (const l of [...live]) if (inside(l.r, s.r) > 0.9) finish(l, s.settled, 'covered');
    start(s.r, s.i, s); drop.add(s.i);
  }
  for (const l of [...live]) finish(l, n, 'cut');
  for (const l of layers) {
    if (l.b - l.settled >= 5) { const k = follow(f, z, l.r, l.settled, l.b); if (k) { const e = k[k.length - 1].r; if (Math.abs(e.x0 - l.r.x0) + Math.abs(e.x1 - l.r.x1) + Math.abs(e.y0 - l.r.y0) + Math.abs(e.y1 - l.r.y1) > 7) l.keys = k; } }
  }
  // Its frame is seen clearly for a while and then never again: that is where it went, even when the busy picture behind hid the change. The same for where it came.
  for (const l of layers) {
    if (l.keys || l.end !== 'cut' || l.b - l.settled < fps * 0.4) continue;
    const v: number[] = []; for (let k = l.settled; k < l.b - 1; k++) v.push(outline(f, z, l.r, k, k + 1));
    const base = median(v.slice(0, Math.max(4, Math.round(fps * 0.2)))); if (base < 0.6) continue;
    let k = v.length - 1; while (k > 0 && v[k] < base * 0.5) k--;
    if (v.length - 1 - k >= Math.max(3, fps * 0.09) && k > fps * 0.2 && v[k - 1] > base * 0.7) { trace?.('went', f[l.a].t, f[l.settled + k + 1].t); l.b = l.settled + k + 2; l.end = 'gone'; }
  }
  // Something square in the scene that drives or falls through the picture has a frame when it comes in, but it does not stay there.
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i], life = l.b - l.settled; if (l.keys || l.end !== 'cut' || life < fps * 0.25) continue;
    const at = (q: number) => { const k = Math.min(l.b - 2, l.settled + Math.round(life * q)); return outline(f, z, l.r, k, Math.min(l.b - 1, k + 1)); }, first = at(0), later = [0.35, 0.5, 0.65, 0.8, 0.92].map(at).sort((p, q) => p - q)[2]; trace?.('stays', f[l.a].t, +first.toFixed(2), +later.toFixed(2)); if (later < 0.4 && later < first * 0.55) layers.splice(i, 1);
  }
  // Too short to be meant, or nearly the whole picture with a rest along one edge: words or the scene, not a layer.
  for (let i = layers.length - 1; i >= 0; i--) { const l = layers[i], r = l.r, touch = [r.x0 < 2, r.y0 < 2, r.x1 > z.w - 2, r.y1 > z.h - 2].filter(Boolean).length; if ((l.b - l.a) / fps < 0.09 || (touch >= 3 && areaOf(r) > W * 0.8)) layers.splice(i, 1); }
  // The picture behind a large layer can change while only a rim of it shows.
  for (const l of layers) {
    if (areaOf(l.r) < W * 0.4 || areaOf(l.r) > W * 0.96 || l.b - l.a < 4) continue;
    const out: number[] = [], inn: number[] = [];
    for (let i = l.a + 1; i < l.b; i++) { let o = 0, c = 0, p = 0, q = 0; const a = f[i - 1].m, b = f[i].m; for (let y = 0; y < z.h; y += 2) for (let x = 0; x < z.w; x++) { const d = Math.abs(a[y * z.w + x] - b[y * z.w + x]), on = x > l.r.x0 + 1 && x < l.r.x1 - 2 && y > l.r.y0 + 1 && y < l.r.y1 - 2; if (on) { p += d; q++; } else if (x < l.r.x0 - 1 || x > l.r.x1 || y < l.r.y0 - 1 || y > l.r.y1) { o += d; c++; } } out.push(o / Math.max(1, c)); inn.push(p / Math.max(1, q)); }
    out.forEach((v, k) => { const i = l.a + 1 + k; if (v > 10 && v > 4 * median(out) + 3 && inn[k] < v * 0.3 && i - l.a > 1 && l.b - i > 1 && !under.some((u) => Math.abs(u.i - i) < 3) && !layers.some((q) => q !== l && (Math.abs(q.a - i) < 2 || Math.abs(q.b - i) < 2))) under.push({ i, why: 'under' }); });
  }
  layers.sort((a, b) => a.a - b.a || a.r.y0 - b.r.y0 || a.r.x0 - b.r.x0);
  // Parts that arrive almost together, fill the frame and show no seam between them are one new picture.
  const joined: Stack['joined'] = [];
  for (const up of [true, false]) for (let i = 0; i < layers.length; i++) {
    const lo = (r: Rect) => (up ? r.x0 : r.y0), hi = (r: Rect) => (up ? r.x1 : r.y1), L = up ? z.w : z.h, g = layers.filter((l) => l.a >= layers[i].a && l.a - layers[i].a <= Math.round(fps * 0.1) && Math.abs(l.b - layers[i].b) < 2 && (up ? l.r.y1 - l.r.y0 > z.h * 0.96 : l.r.x1 - l.r.x0 > z.w * 0.96)).sort((p, q) => lo(p.r) - lo(q.r));
    if (g.length < 2 || !g.includes(layers[i]) || lo(g[0].r) > L * 0.04 || hi(g[g.length - 1].r) < L * 0.96 || g.some((l, k) => k && Math.abs(lo(l.r) - hi(g[k - 1].r)) > 3)) continue;
    const from = Math.max(...g.map((l) => l.settled)), bs = during(big, f[from].t, f[Math.min(n - 1, g[0].b - 1)].t); if (bs.length < 3) continue;
    const l = lines(bs, up), seam = Math.max(...g.slice(1).map((q) => { let v = 0; const at = Math.round((lo(q.r) / L) * l.L), d = Math.ceil(l.L / 40); for (let p = Math.max(0, at - d); p <= Math.min(l.L - 1, at + d); p++) v = Math.max(v, part(l, p, 0, 1)); return v; }));
    trace?.('seam', f[layers[i].a].t, seam); if (seam > 0.4) continue;
    const a = Math.min(...g.map((q) => q.a)) - 1, b = Math.max(...g.map((q) => q.a)); joined.push({ a, b }); drop.delete(b); for (const q of g) layers.splice(layers.indexOf(q), 1); i = -1;
  }
  // Behind the layers there may be nothing but a colour.
  const solid: Stack['solid'] = []; let from = -1, sum = 0;
  for (let i = 0; i <= n; i++) {
    let plain = false, luma = 0;
    if (i < n) {
      const on = layers.filter((l) => i >= l.a && i < l.b), m = f[i].m; if (from >= 0 && on.some((l) => i < l.settled)) { sum += sum / Math.max(1, i - from); continue; } // while a layer is on its way in, what is behind it stays as it was
      let lo = 255, hi = 0, c = 0, s = 0, odd = 0; const h = new Uint32Array(256);
      for (let y = 1; y < z.h; y += 3) for (let x = 1; x < z.w; x += 3) { if (on.some((l) => x >= l.r.x0 - 2 && x < l.r.x1 + 2 && y >= l.r.y0 - 2 && y < l.r.y1 + 2)) continue; const v = m[y * z.w + x]; h[v]++; c++; s += v; }
      if (c > 6) { let q = 0; for (let v = 0; v < 256; v++) { q += h[v]; if (q > c * 0.06 && lo === 255) lo = v; if (q >= c * 0.94) { hi = v; break; } } plain = hi - lo < 9; luma = s / c; void odd; } else if (on.length) { plain = true; luma = from >= 0 ? sum / Math.max(1, i - from) : 0; }
    }
    if (plain && from < 0) { from = i; sum = 0; }
    if (plain) sum += luma;
    if (!plain && from >= 0) { if (i - from >= 2) solid.push({ a: from, b: i, luma: sum / (i - from) }); from = -1; }
  }
  return { layers, cuts: under, drop, solid, joined };
};
/** The box around the same middle, with the same shape, whose outline shows best at moment i. */
const grown = (f: Moment[], z: Size, r: Rect, i: number): Rect | null => {
  const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, w = (r.x1 - r.x0) / 2, h = (r.y1 - r.y0) / 2; let best = 0, out: Rect | null = null;
  for (let k = 1.05; k < 2.2; k += 0.02) { const q = { x0: Math.round(cx - w * k), y0: Math.round(cy - h * k), x1: Math.round(cx + w * k), y1: Math.round(cy + h * k) }; if (q.x0 < 1 || q.y0 < 1 || q.x1 > z.w - 1 || q.y1 > z.h - 1) break; const v = outline(f, z, q, i, Math.min(f.length - 1, i + 2)) - outline(f, z, q, Math.max(0, i - 3), i - 1) * 0.3; if (v > best) { best = v; out = q; } }
  return best > 0.6 ? out : null;
};
/** The way a layer came in, from its first box to its last. */
const arrival = (a: Rect, b: Rect, z: Size): string => {
  const ca = [(a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2], cb = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], w = b.x1 - b.x0, h = b.y1 - b.y0, small = areaOf(a) < areaOf(b) * 0.85;
  if (small && Math.abs(ca[0] - cb[0]) < Math.max(3, w * 0.09) && Math.abs(ca[1] - cb[1]) < Math.max(3, h * 0.09)) return 'grow';
  // Slides from outside the picture are cut off by its edge at first.
  const dx = ca[0] - cb[0], dy = ca[1] - cb[1];
  if (Math.abs(dx) / w > Math.abs(dy) / h && Math.abs(dx) > 2) return dx > 0 ? 'left' : 'right';
  if (Math.abs(dy) > 2) return dy > 0 ? 'frombottom' : 'fromtop';
  void z; return '';
};
/** Large words that come and go look like small pictures laid on top, until they have been read: what stands where words are is no picture. Several words after one another, or side by side, count together. */
export const wordLayers = <L extends { start: number; dur: number; box: Box }>(ls: L[], texts: { start: number; end: number; x: number; y: number; w: number; h: number }[]): L[] => ls.filter((l) => {
  const N = 8, x0 = l.box.x - l.box.w / 2, y0 = l.box.y - l.box.h / 2, end = l.start + l.dur, near = texts.filter((w) => Math.min(w.end, end) - Math.max(w.start, l.start) > 0.02); let one = false;
  for (const w of near) { const u = Math.min(x0 + l.box.w, w.x + w.w / 2) - Math.max(x0, w.x - w.w / 2), v = Math.min(y0 + l.box.h, w.y + w.h / 2) - Math.max(y0, w.y - w.h / 2); if (u > 0 && v > 0 && u * v > l.box.w * l.box.h * 0.45 && Math.min(w.end, end) - Math.max(w.start, l.start) > Math.min(0.5, l.dur * 0.5)) one = true; }
  if (one) return false;
  let sum = 0; for (let k = 0; k < 12; k++) { const t = l.start + (l.dur * (k + 0.5)) / 12, on = near.filter((w) => w.start - 0.06 < t && w.end + 0.06 > t); let hit = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = x0 + ((x + 0.5) / N) * l.box.w, Y = y0 + ((y + 0.5) / N) * l.box.h; if (on.some((w) => Math.abs(X - w.x) < w.w / 2 && Math.abs(Y - w.y) < w.h / 2)) hit++; } sum += hit / (N * N); }
  // Quick words one after another in one place change like a picture does.
  if (new Set(near).size > 2 && l.box.h < 0.25 && near.filter((w) => Math.abs(w.y - l.box.y) < l.box.h / 2 && Math.abs(w.x - l.box.x) < l.box.w / 2).reduce((a, w) => a + Math.min(w.end, end) - Math.max(w.start, l.start), 0) > l.dur * 0.7) return false;
  return sum / 12 < 0.4;
});
