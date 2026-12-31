// Edits without cuts, in which one view travels over several still pictures: the endless zoom, where each picture lies small
// in the next one, and the strip, where pictures stand in a row and scroll by. Nothing is ever cut there, so what shots.ts and
// layers.ts look for does not happen. Here the travel itself is measured, moment by moment, and then the frames of the
// pictures are looked for along it. Works on the small grey copies from frames.ts; pure numbers.
import { BLOCKS, type Big, type Moment, type Size } from './frames.ts';

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const median = (v: number[]) => { if (!v.length) return 0; const w = [...v].sort((a, b) => a - b); return w[w.length >> 1]; };

/** How a view changes from one moment to another: what was at p from the middle is then at s * p + (x, y). In widths of the view. */
export interface Step { s: number; x: number; y: number }
export const SAME: Step = { s: 1, x: 0, y: 0 };
/** First a, then b. */
export const then = (a: Step, b: Step): Step => ({ s: a.s * b.s, x: b.s * a.x + b.x, y: b.s * a.y + b.y });
export const undo = (a: Step): Step => ({ s: 1 / a.s, x: -a.x / a.s, y: -a.y / a.s });

interface Plane { d: Float32Array; w: number; h: number }
const half = (p: Plane): Plane => {
  const w = p.w >> 1, h = p.h >> 1, d = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = 2 * y * p.w + 2 * x; d[y * w + x] = (p.d[i] + p.d[i + 1] + p.d[i + p.w] + p.d[i + p.w + 1]) / 4; }
  return { d, w, h };
};
/** Smaller and smaller copies of a moment, only for the moments in use. */
export const planes = (f: Moment[], z: Size) => {
  const kept = new Map<number, Plane[]>();
  return (i: number) => { let p = kept.get(i); if (!p) { const a: Plane = { d: Float32Array.from(f[i].m), w: z.w, h: z.h }, b = half(a); p = [a, b, half(b)]; if (kept.size > 40) kept.delete(kept.keys().next().value as number); kept.set(i, p); } return p; };
};

/** Improves a guess of the change from A to B. `only`: look at this part of B (in points of the plane), because the rest shows something else. */
const refine = (A: Plane, B: Plane, g: Step, turns: number, only?: { x0: number; y0: number; x1: number; y1: number }): Step & { err: number } => {
  const { w, h } = B, cx = (w - 1) / 2, cy = (h - 1) / 2, a = A.d, b = B.d; let s = g.s, tx = g.x * w, ty = g.y * w, light = 0, err = 99;
  const X0 = Math.max(0, Math.floor(only?.x0 ?? 0)), X1 = Math.min(w, Math.ceil(only?.x1 ?? w)), Y0 = Math.max(0, Math.floor(only?.y0 ?? 0)), Y1 = Math.min(h, Math.ceil(only?.y1 ?? h)), hop = (X1 - X0) * (Y1 - Y0) > 5000 ? 2 : 1;
  for (let it = 0; it < turns; it++) {
    let m00 = 0, m01 = 0, m02 = 0, m03 = 0, m11 = 0, m12 = 0, m13 = 0, m22 = 0, m23 = 0, m33 = 0, v0 = 0, v1 = 0, v2 = 0, v3 = 0, sum = 0, n = 0;
    for (let y = Y0; y < Y1; y += hop) for (let x = X0 + ((y / hop) & 1 ? hop >> 1 : 0); x < X1; x += hop) {
      const px = (x - cx - tx) / s, py = (y - cy - ty) / s, u = px + cx, v = py + cy; if (u < 1 || v < 1 || u >= w - 2 || v >= h - 2) continue;
      const i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * w + i, p = a[k], q = a[k + 1], r = a[k + w], t = a[k + w + 1];
      const e = b[y * w + x] - ((p * (1 - fu) + q * fu) * (1 - fv) + (r * (1 - fu) + t * fu) * fv) - light, gx = ((q - p) * (1 - fv) + (t - r) * fv) / s, gy = ((r - p) * (1 - fu) + (t - q) * fu) / s, ae = e < 0 ? -e : e, wt = 1 / (1 + (ae * ae) / 100);
      // How the shade here changes with the shift, with the size and with the light.
      const j0 = -gx, j1 = -gy, j2 = -(gx * px + gy * py) * s; n++; sum += ae < 40 ? ae : 40;
      m00 += wt * j0 * j0; m01 += wt * j0 * j1; m02 += wt * j0 * j2; m03 += wt * j0; m11 += wt * j1 * j1; m12 += wt * j1 * j2; m13 += wt * j1; m22 += wt * j2 * j2; m23 += wt * j2; m33 += wt; v0 += wt * j0 * e; v1 += wt * j1 * e; v2 += wt * j2 * e; v3 += wt * e;
    }
    if (n < 60) return { s, x: tx / w, y: ty / w, err: 99 };
    err = sum / n;
    const d = solve4([m00 + 1, m01, m02, m03, m01, m11 + 1, m12, m13, m02, m12, m22 + 100, m23, m03, m13, m23, m33 + 0.1], [v0, v1, v2, v3]); if (!d) break;
    const lim = w * 0.08; tx += clamp(d[0], -lim, lim); ty += clamp(d[1], -lim, lim); s *= Math.exp(clamp(d[2], -0.15, 0.15)); light = clamp(light + d[3], -25, 25);
    if (s < 0.02 || s > 50) return { ...g, err: 99 };
    if (Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) * w * 0.4 < 0.01) break;
  }
  return { s, x: tx / w, y: ty / w, err };
};
const solve4 = (m: number[], v: number[]): number[] | null => {
  const a = [0, 1, 2, 3].map((i) => [...m.slice(i * 4, i * 4 + 4), v[i]]);
  for (let i = 0; i < 4; i++) { let k = i; for (let j = i + 1; j < 4; j++) if (Math.abs(a[j][i]) > Math.abs(a[k][i])) k = j; if (Math.abs(a[k][i]) < 1e-9) return null; [a[i], a[k]] = [a[k], a[i]]; for (let j = 0; j < 4; j++) if (j !== i) { const q = a[j][i] / a[i][i]; for (let x = i; x < 5; x++) a[j][x] -= q * a[i][x]; } }
  return a.map((r, i) => r[4] / r[i]);
};
/** How well the change explains B: share of the points that both show and that agree, and how much of B it speaks for. */
export const fits = (A: Plane, B: Plane, g: Step, off = 14): { good: number; seen: number; rough: number } => {
  const { w, h } = B, cx = (w - 1) / 2, cy = (h - 1) / 2; let ok = 0, n = 0, all = 0, bad = 0, busy = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    all++; const u = (x - cx - g.x * w) / g.s + cx, v = (y - cy - g.y * w) / g.s + cy; if (u < 0.5 || v < 0.5 || u >= w - 1.5 || v >= h - 1.5) continue;
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * w + i, a = A.d, e = Math.abs(B.d[y * w + x] - ((a[k] * (1 - fu) + a[k + 1] * fu) * (1 - fv) + (a[k + w] * (1 - fu) + a[k + w + 1] * fu) * fv)), t = Math.abs(B.d[y * w + x + 1] - B.d[y * w + x - 1]) + Math.abs(B.d[(y + 1) * w + x] - B.d[(y - 1) * w + x]);
    n++; if (e < off + t * 0.35) ok++; if (t > 12) { busy++; if (e > off + t * 0.35) bad++; }
  }
  return { good: ok / Math.max(1, n), seen: n / all, rough: bad / Math.max(1, busy) };
};
/** The change from A to B when nothing is known about it. */
const search = (A: Plane[], B: Plane[]): Step & { err: number } => {
  const a = A[2], b = B[2], { w, h } = b, cx = (w - 1) / 2, cy = (h - 1) / 2; let best = 1e9, g: Step = SAME;
  for (const s of [1, 0.88, 1.14, 0.76, 1.32]) for (let ty = -Math.round(h * 0.5); ty <= h * 0.5; ty++) for (let tx = -Math.round(w * 0.5); tx <= w * 0.5; tx++) {
    let sum = 0, n = 0; for (let y = 1; y < h; y += 3) for (let x = 1 + (y % 2); x < w; x += 3) { const u = Math.round((x - cx - tx) / s + cx), v = Math.round((y - cy - ty) / s + cy); if (u < 0 || v < 0 || u >= w || v >= h) continue; const e = Math.abs(b.d[y * w + x] - a.d[v * w + u]); sum += e < 40 ? e : 40; n++; }
    if (n < (w * h) / 32) continue; const v = sum / n + (1 - (n * 9) / (w * h)) * 4; if (v < best) { best = v; g = { s, x: tx / w, y: ty / w }; }
  }
  return refine(A[1], B[1], refine(a, b, g, 8), 8);
};

export interface Travel { a: number; b: number; steps: Step[] } // steps[i]: from moment a + i to the next one
/** The change between two moments, when all of the picture took part in it. `hint`: how it moved just before. */
export const stepOf = (P: (i: number) => Plane[], i: number, j: number, hint: Step = SAME): Step | null => {
  const A = P(i), B = P(j); let best: (Step & { err: number }) | null = null;
  const good = (g: Step) => { const q = fits(A[1], B[1], g); return q.good > 0.9 && q.seen > 0.3 && q.rough < 0.35; };
  for (const g of hint === SAME ? [SAME] : [SAME, hint]) { const r = refine(A[0], B[0], refine(A[1], B[1], g, 8), 6); if (!best || r.err < best.err) best = r; }
  if (best && best.err < 30 && good(best)) return { s: best.s, x: best.x, y: best.y };
  const r = search(A, B); if (r.err < 40) { const q = refine(A[0], B[0], r, 8); if (good(q)) return { s: q.s, x: q.x, y: q.y }; }
  return null;
};
/** All stretches in which every moment follows from the one before by one common move. A few moments that cannot be explained (a smear, light, a picture that is only just coming in) are bridged when the view goes on the same way behind them. */
export const travels = (f: Moment[], z: Size): Travel[] => {
  const P = planes(f, z), n = f.length, quiet = (i: number) => { let d = 0; const a = f[i - 1].m, b = f[i].m; for (let k = 0; k < a.length; k += 3) if (Math.abs(a[k] - b[k]) > 5) d++; return d * 3 < a.length * 0.004; };
  const steps: (Step | null)[] = [null]; let hint: Step = SAME;
  for (let i = 1; i < n; i++) { const s = quiet(i) ? SAME : stepOf(P, i - 1, i, hint); steps.push(s); hint = s ?? SAME; }
  const pace = (from: number, to: number) => { let l = 0, x = 0, y = 0, c = 0; for (let i = Math.max(1, from); i <= Math.min(n - 1, to); i++) { const s = steps[i]; if (!s) continue; l += Math.log(s.s); x += s.x; y += s.y; c++; } return c > 1 ? { l: l / c, x: x / c, y: y / c } : null; };
  for (let i = 1; i < n; i++) {
    if (steps[i]) continue; let j = i; while (j + 1 < n && !steps[j + 1]) j++;
    const a = pace(i - 4, i - 1), b = pace(j + 1, j + 4), gone = j - i + 1;
    if (gone <= 5 && a && b && ((Math.sign(a.l) === Math.sign(b.l) && Math.min(Math.abs(a.l), Math.abs(b.l)) > 0.004) || (Math.hypot(a.x, a.y) > 0.004 && a.x * b.x + a.y * b.y > 0))) {
      // Straight over the gap when that can be seen, otherwise on at the pace of both sides.
      const mid: Step = { s: Math.exp((a.l + b.l) / 2), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; let guess: Step = SAME; for (let k = 0; k < gone; k++) guess = then(guess, mid);
      const over = gone > 1 ? stepOf(P, i - 1, j, guess) : null, one: Step = over ? { s: over.s ** (1 / gone), x: over.x / gone, y: over.y / gone } : mid; for (let k = i; k <= j; k++) steps[k] = one;
    }
    i = j;
  }
  const out: Travel[] = []; let now: Travel | null = null;
  for (let i = 1; i < n; i++) { const s = steps[i]; if (s) { (now ??= { a: i - 1, b: i, steps: [] }).steps.push(s); now.b = i; } else if (now) { out.push(now); now = null; } }
  if (now) out.push(now); return out;
};

/** A part of the view: its middle, counted from the middle of the view, and its size, all in widths of the view. */
export interface Spot { x: number; y: number; w: number; h: number }
export const moved = (r: Spot, g: Step): Spot => ({ x: r.x * g.s + g.x, y: r.y * g.s + g.y, w: r.w * g.s, h: r.h * g.s });

/** How clearly the four sides of a box show in a moment: for each side the share of its length where the largest step near it is right there. -1: that side is outside the picture. */
export const rims = (m: Uint8Array, z: Size, r: Spot): number[] => {
  const { w, h } = z, cx = w / 2, cy = h / 2, x0 = cx + (r.x - r.w / 2) * w, x1 = cx + (r.x + r.w / 2) * w, y0 = cy + (r.y - r.h / 2) * w, y1 = cy + (r.y + r.h / 2) * w, out: number[] = [];
  for (const [at, from, to, up] of [[x0, y0, y1, true], [x1, y0, y1, true], [y0, x0, x1, false], [y1, x0, x1, false]] as const) {
    const L = up ? w : h, M = up ? h : w, e = Math.round(at), a = Math.max(0, Math.ceil(from + (to - from) * 0.06)), b = Math.min(M, Math.floor(to - (to - from) * 0.06));
    if (e < 3 || e > L - 3 || b - a < 5) { out.push(-1); continue; }
    const px = (p: number, q: number) => m[up ? q * w + p : p * w + q], lo = Math.max(2, e - 5), hi = Math.min(L - 2, e + 5); let n = 0;
    // The strongest step near this place is right here, not beside it.
    for (let q = a; q < b; q++) { let top = 0, at0 = 0; for (let p = lo; p <= hi; p++) { const s = Math.abs(px(p + 1, q) - px(p - 2, q)) + Math.abs(px(p, q) - px(p - 1, q)); if (s > top) { top = s; at0 = p; } } if (top > 6 && Math.abs(at0 - e) < 2) n++; }
    out.push(n / (b - a));
  }
  return out;
};

/** Share of a line of points in a larger look, between two places along it, that is a sharp step: the best of the lines right beside `at`. All as shares of the look. -1: outside the picture. */
const lineOf = (b: Big, up: boolean, at: number, from: number, to: number): number => {
  const L = up ? b.w : b.h, src = up ? b.cols : b.rows, e = Math.round(at * L), a = Math.max(0, from), z = Math.min(1, to), l = z - a; if (e < 4 || e > L - 4 || l < 0.05) return -1;
  let top = 0; for (let p = Math.max(3, e - 1); p <= Math.min(L - 4, e + 1); p++) { let s = 0, n = 0; for (let k = 0; k < BLOCKS; k++) { const q = Math.min(z - l * 0.05, (k + 1) / BLOCKS) - Math.max(a + l * 0.05, k / BLOCKS); if (q > 0) { s += src[p * BLOCKS + k] * q; n += q; } } if (n) top = Math.max(top, s / n / 255); }
  return top;
};
const SLACK = 14, FINE = 0.0022; // each side may lie a little off the edge of the view: this many steps of this size, in widths of the view
/** Looks for the frame of a picture that filled the view: how clearly each side shows on average while the picture gets smaller, and where exactly it lies. `seen`: larger looks, each with the change from the moment the picture filled the view. */
export const frameOf = (seen: { b: Big; g: Step }[], h: number): { sides: number[]; r: Spot; n: number } => {
  const sides: number[] = [], edge: number[] = []; let least = 99;
  for (const [k, sign] of [[0, -1], [0, 1], [1, -1], [1, 1]] as const) {
    let best = -1, at = 0, count = 0;
    for (let d = -SLACK; d <= SLACK; d++) {
      const own = (k ? h / 2 : 0.5) * sign + d * FINE; let s = 0, n = 0;
      for (const { b, g } of seen) { const q = b.w / b.h, X = 0.5 + own * g.s + g.x, Y = 0.5 + (own * g.s + g.y) * q, v = k ? lineOf(b, false, Y, 0.5 - g.s / 2 + g.x, 0.5 + g.s / 2 + g.x) : lineOf(b, true, X, 0.5 + (g.y - (h * g.s) / 2) * q, 0.5 + (g.y + (h * g.s) / 2) * q); if (v >= 0) { s += v; n++; } }
      const m = n > 1 ? s / n - Math.abs(d) * 0.002 : -1; if (m > best) { best = m; at = own; count = n; }
    }
    sides.push(best); edge.push(at); least = Math.min(least, count);
  }
  return { sides, r: { x: (edge[0] + edge[1]) / 2, y: (edge[2] + edge[3]) / 2, w: edge[1] - edge[0], h: edge[3] - edge[2] }, n: least };
};
