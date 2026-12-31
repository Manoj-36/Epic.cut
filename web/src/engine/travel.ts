// Edits without cuts, in which one view travels over several still pictures: the endless zoom, where each picture lies small
// in the next one, and the strip, where pictures stand in a row and scroll by. Nothing is ever cut there, so what shots.ts and
// layers.ts look for does not happen. Here the travel itself is measured, moment by moment, and then the frames of the
// pictures are looked for along it. Works on the small grey copies from frames.ts; pure numbers.
import { BLOCKS, CELL, type Big, type Moment, type Size } from './frames.ts';

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const median = (v: number[]) => { if (!v.length) return 0; const w = [...v].sort((a, b) => a - b); return w[w.length >> 1]; };

/** How a view changes from one moment to another: what was at p from the middle is then at s * p + (x, y). In widths of the view. */
export interface Step { s: number; x: number; y: number }
export const SAME: Step = { s: 1, x: 0, y: 0 };
/** First a, then b. (Never call an export "then": a module that has one is taken for a promise by import().) */
export const follow = (a: Step, b: Step): Step => ({ s: a.s * b.s, x: b.s * a.x + b.x, y: b.s * a.y + b.y });
export const undo = (a: Step): Step => ({ s: 1 / a.s, x: -a.x / a.s, y: -a.y / a.s });

interface Plane { d: Float32Array; w: number; h: number; off?: Uint8Array } // off: points that belong to words lying still on top
const half = (p: Plane): Plane => {
  const w = p.w >> 1, h = p.h >> 1, d = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = 2 * y * p.w + 2 * x; d[y * w + x] = (p.d[i] + p.d[i + 1] + p.d[i + p.w] + p.d[i + p.w + 1]) / 4; }
  let off: Uint8Array | undefined; if (p.off) { off = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = 2 * y * p.w + 2 * x; off[y * w + x] = p.off[i] | p.off[i + 1] | p.off[i + p.w] | p.off[i + p.w + 1]; } }
  return { d, w, h, off };
};
/** Points that hardly change while everything around them does: words and marks that lie still on top of a moving picture. They would hold the measuring back. */
export const stillOn = (f: Moment[], z: Size): Uint8Array | undefined => {
  const { w, h } = z, c = new Float32Array(w * h), out = new Uint8Array(w * h); let last = 0, n = 0, any = 0;
  for (let i = 1; i < f.length; i++) { const a = f[last].m, b = f[i].m; let d = 0; for (let k = 0; k < a.length; k += 2) d += Math.abs(a[k] - b[k]); if (d * 2 < a.length * 3) continue; for (let k = 0; k < c.length; k++) c[k] += Math.min(60, Math.abs(a[k] - b[k])); last = i; n++; }
  if (n < 12) return undefined;
  /** What most of the line of points around a place changes by. Without it a moving picture with ribs would look like lines of words. */
  const across = (x: number, y: number) => { const v: number[] = []; for (let p = -15; p <= 15; p += 3) if (x + p >= 0 && x + p < w) v.push(c[y * w + x + p]); v.sort((p, q) => q - p); return v[v.length >> 2]; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v: number[] = []; for (let q = -6; q <= 6; q += 3) for (let p = -8; p <= 8; p += 4) if (x + p >= 0 && y + q >= 0 && x + p < w && y + q < h) v.push(c[(y + q) * w + x + p]); if (c[y * w + x] < median(v) * 0.72 && c[y * w + x] < across(x, y) * 0.8) { any++; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) if (x + p >= 0 && y + q >= 0 && x + p < w && y + q < h) out[(y + q) * w + x + p] = 1; } }
  return any && any < w * h * 0.2 ? out : undefined;
};
/** Smaller and smaller copies of a moment, only for the moments in use. */
export const planes = (f: Moment[], z: Size, off?: Uint8Array) => {
  const kept = new Map<number, Plane[]>();
  return (i: number) => { let p = kept.get(i); if (!p) { const a: Plane = { d: Float32Array.from(f[i].m), w: z.w, h: z.h, off }, b = half(a); p = [a, b, half(b)]; if (kept.size > 40) kept.delete(kept.keys().next().value as number); kept.set(i, p); } return p; };
};

/** Improves a guess of the change from A to B. `only`: look at this part of B (in points of the plane), because the rest shows something else. */
const refine = (A: Plane, B: Plane, g: Step, turns: number, only?: { x0: number; y0: number; x1: number; y1: number }): Step & { err: number } => {
  const { w, h } = B, cx = (w - 1) / 2, cy = (h - 1) / 2, a = A.d, b = B.d, off = B.off; let s = g.s, tx = g.x * w, ty = g.y * w, light = 0, err = 99;
  const X0 = Math.max(0, Math.floor(only?.x0 ?? 0)), X1 = Math.min(w, Math.ceil(only?.x1 ?? w)), Y0 = Math.max(0, Math.floor(only?.y0 ?? 0)), Y1 = Math.min(h, Math.ceil(only?.y1 ?? h)), hop = (X1 - X0) * (Y1 - Y0) > 5000 ? 2 : 1;
  for (let it = 0; it < turns; it++) {
    let m00 = 0, m01 = 0, m02 = 0, m03 = 0, m11 = 0, m12 = 0, m13 = 0, m22 = 0, m23 = 0, m33 = 0, v0 = 0, v1 = 0, v2 = 0, v3 = 0, sum = 0, n = 0;
    for (let y = Y0; y < Y1; y += hop) for (let x = X0 + ((y / hop) & 1 ? hop >> 1 : 0); x < X1; x += hop) {
      const px = (x - cx - tx) / s, py = (y - cy - ty) / s, u = px + cx, v = py + cy; if (u < 1 || v < 1 || u >= w - 2 || v >= h - 2) continue;
      const i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * w + i; if (off && (off[y * w + x] | off[k])) continue; const p = a[k], q = a[k + 1], r = a[k + w], t = a[k + w + 1];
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
  const { w, h, off: ink } = B, cx = (w - 1) / 2, cy = (h - 1) / 2; let ok = 0, n = 0, all = 0, bad = 0, busy = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    all++; if (ink?.[y * w + x]) continue; const u = (x - cx - g.x * w) / g.s + cx, v = (y - cy - g.y * w) / g.s + cy; if (u < 0.5 || v < 0.5 || u >= w - 1.5 || v >= h - 1.5) continue;
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * w + i, a = A.d; if (ink?.[k]) continue; const e = Math.abs(B.d[y * w + x] - ((a[k] * (1 - fu) + a[k + 1] * fu) * (1 - fv) + (a[k + w] * (1 - fu) + a[k + w + 1] * fu) * fv)), t = Math.abs(B.d[y * w + x + 1] - B.d[y * w + x - 1]) + Math.abs(B.d[(y + 1) * w + x] - B.d[(y - 1) * w + x]);
    n++; if (e < off + t * 0.35) ok++; if (t > 12) { busy++; if (e > off + t * 0.35) bad++; }
  }
  return { good: ok / Math.max(1, n), seen: n / all, rough: bad / Math.max(1, busy) };
};
/** How far B is from A under a change, counted most where there is something to see. */
const apart = (A: Plane, B: Plane, g: Step): number => {
  const { w, h, off } = B, cx = (w - 1) / 2, cy = (h - 1) / 2, a = A.d, b = B.d; let sum = 0, all = 0, n = 0; if (!(g.s > 0.05 && g.s < 20)) return 99;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const o = y * w + x; if (off?.[o]) continue; const u = (x - cx - g.x * w) / g.s + cx, v = (y - cy - g.y * w) / g.s + cy; if (u < 1 || v < 1 || u >= w - 2 || v >= h - 2) continue; const i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * w + i; if (off?.[k]) continue;
    const e = Math.abs(b[o] - ((a[k] * (1 - fu) + a[k + 1] * fu) * (1 - fv) + (a[k + w] * (1 - fu) + a[k + w + 1] * fu) * fv)), t = Math.abs(b[o + 1] - b[o - 1]) + Math.abs(b[o + w] - b[o - w]) + Math.abs(a[k + 1] - a[k - 1]) + Math.abs(a[k + w] - a[k - w]) + 1; sum += (e < 40 ? e : 40) * t; all += t; n++;
  }
  return n < w * h * 0.08 ? 99 : sum / all;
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

const EASY = 7; // a first guess that fits this well needs no others beside it
export interface Travel { a: number; b: number; steps: Step[] } // steps[i]: from moment a + i to the next one
/** The change between two moments, when all of the picture took part in it. `hint`: how it moved just before. */
export const stepOf = (P: (i: number) => Plane[], i: number, j: number, hint: Step = SAME): Step | null => {
  const A = P(i), B = P(j); let best: (Step & { err: number }) | null = null;
  const good = (g: Step) => { const q = fits(A[1], B[1], g); return q.good > 0.9 && q.seen > 0.3 && q.rough < 0.35; };
  // From several places at once: a star field or a dull sky pulls a single guess to wherever it stood.
  const near = (g: Step) => { const r = refine(A[1], B[1], refine(A[2], B[2], g, 6), 8); return { ...r, err: apart(A[1], B[1], r) }; }, first = near(hint), tried = first.err < EASY ? [first] : [first, ...(hint === SAME ? [] : [SAME]), ...[0.9, 0.8, 1.1, 1.25].map((s) => ({ s, x: hint.x, y: hint.y }))].map((g, i) => (i ? near(g) : first)).sort((a, b) => a.err - b.err);
  for (const g of tried.slice(0, 2)) { const r = refine(A[0], B[0], g, 8); r.err = apart(A[0], B[0], r); if (!best || r.err < best.err) best = r; }
  if (best && good(best)) return { s: best.s, x: best.x, y: best.y };
  const r = search(A, B); if (r.err < 40) { const q = refine(A[0], B[0], r, 8); if (good(q)) return { s: q.s, x: q.x, y: q.y }; }
  return null;
};
/** All stretches in which every moment follows from the one before by one common move. A few moments that cannot be explained (a smear, light, a picture that is only just coming in) are bridged when the view goes on the same way behind them. */
export const travels = (f: Moment[], z: Size): Travel[] => {
  const P = planes(f, z, stillOn(f, z)), n = f.length, quiet = (i: number) => { let d = 0; const a = f[i - 1].m, b = f[i].m; for (let k = 0; k < a.length; k += 3) if (Math.abs(a[k] - b[k]) > 5) d++; return d * 3 < a.length * 0.004; };
  const steps: (Step | null)[] = [null]; let hint: Step = SAME;
  for (let i = 1; i < n; i++) { const s = quiet(i) ? SAME : stepOf(P, i - 1, i, hint); steps.push(s); if (s && s !== SAME) hint = s; else if (!s) hint = SAME; }
  const pace = (from: number, to: number) => { let l = 0, x = 0, y = 0, c = 0; for (let i = Math.max(1, from); i <= Math.min(n - 1, to); i++) { const s = steps[i]; if (!s) continue; l += Math.log(s.s); x += s.x; y += s.y; c++; } return c > 1 ? { l: l / c, x: x / c, y: y / c } : null; };
  for (let i = 1; i < n; i++) {
    if (steps[i]) continue; let j = i; while (j + 1 < n && !steps[j + 1]) j++;
    const a = pace(i - 4, i - 1), b = pace(j + 1, j + 4), gone = j - i + 1;
    if (gone <= 5 && a && b && ((Math.sign(a.l) === Math.sign(b.l) && Math.min(Math.abs(a.l), Math.abs(b.l)) > 0.004) || (Math.hypot(a.x, a.y) > 0.004 && a.x * b.x + a.y * b.y > 0))) {
      // Straight over the gap when that can be seen, otherwise on at the pace of both sides; more of it where the picture changed more.
      const part: number[] = []; for (let k = i; k <= j; k++) { let d = 0; const p = f[k - 1].m, q = f[k].m; for (let c = 0; c < p.length; c += 3) d += Math.abs(p[c] - q[c]); part.push(d); }
      const most = Math.max(1, ...part), big = part.map((d) => (d < most * 0.25 ? 0 : d)), all = big.reduce((x, y) => x + y) || 1, mid: Step = { s: Math.exp((a.l + b.l) / 2), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; let guess: Step = SAME; for (let k = 0; k < gone; k++) guess = follow(guess, mid);
      const over = gone > 1 ? stepOf(P, i - 1, j, guess) : null;
      for (let k = i; k <= j; k++) { const q = over ? big[k - i] / all : 1; steps[k] = over ? { s: over.s ** q, x: over.x * q, y: over.y * q } : mid; }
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
    sides.push(best); edge.push(best < 0 ? (k ? h / 2 : 0.5) * sign : at); if (best >= 0) least = Math.min(least, count);
  }
  return { sides, r: { x: (edge[0] + edge[1]) / 2, y: (edge[2] + edge[3]) / 2, w: edge[1] - edge[0], h: edge[3] - edge[2] }, n: least };
};

export interface Pic { r: Spot; e: number } // a picture: its frame in the view of moment e
export interface Nest { a: number; b: number; out: boolean; at: Step[]; pics: Pic[] } // at[i]: the view of moment a + i seen from the first one; pics in the order they fill the view
/** How sure a frame is: its two weakest sides. One side may never come into view. */
const sure = (o: { sides: number[]; n: number }) => { const v = o.sides.filter((q) => q >= 0).sort((p, q) => p - q); return v.length < 3 ? 0 : ((v[0] + v[1]) / 2) * (v.length < 4 ? 0.95 : 1); };

/** An endless zoom: still pictures that lie small in one another, one after the other filling the view. Null when the travel is something else. */
export const nestOf = (t: Travel, f: Moment[], big: Big[], z: Size): Nest | null => {
  const at: Step[] = [SAME]; for (const s of t.steps) at.push(follow(at[at.length - 1], s));
  const N = at.length, total = Math.log(at[N - 1].s), out = total < 0, h = z.h / z.w, far = t.steps.reduce((v, s) => v + Math.abs(Math.log(s.s)), 0);
  if (Math.abs(total) < 1 || Math.abs(total) < far * 0.8) return null;
  // How far along the zoom each moment is; the picture that is left behind gets smaller in the looks on that side.
  const way = at.map((g) => Math.abs(Math.log(g.s))), looks = big.map((b) => ({ b, i: f.findIndex((m) => Math.abs(m.t - b.t) < 0.004) - t.a })).filter((q) => q.i >= 0 && q.i < N); if (!out) looks.reverse();
  const seen = way.map((_, e) => {
    if (e && t.steps[e - 1].s === 1 && t.steps[e - 1].x === 0 && t.steps[e - 1].y === 0) return null;
    const inv = undo(at[e]), l: { b: Big; g: Step }[] = []; for (const { b, i } of looks) { if (out ? i < e : i > e) continue; const g = follow(inv, at[i]); if (g.s > 0.93) continue; if (g.s < 0.14) break; l.push({ b, g }); }
    // Where exactly it lies is best seen while it is still large: footage may go on moving inside its frame.
    const o = frameOf(l, h), c = sure(o); if (c > 0.3) { const large = frameOf(l.filter((q) => q.g.s > 0.55), h); if (sure(large) > c * 0.8) o.r = large.r; } return { e, w: way[e], c, o };
  }).filter((q) => q !== null);
  const firm = seen.filter((q) => q.c > 0.42 && seen.every((p) => Math.abs(p.w - q.w) > 0.45 || p.c <= q.c)).filter((q, i, all) => !i || q.w - all[i - 1].w > 0.3);
  if (!firm.length || (firm.length < 2 && firm[0].c < 0.55)) return null;
  // Pictures follow each other in even steps. Where one step is as wide as two, a frame that hardly shows is looked for in between.
  const gaps = firm.slice(1).map((q, i) => q.w - firm[i].w).sort((p, q) => p - q), all = [...firm]; let step = gaps.length > 1 ? gaps[gaps.length >> 2] : gaps[0] ?? 2;
  // No picture is put into the next one at a fortieth of its size. A step that wide has a faint frame half way.
  if (step > 3) { const k = firm.findIndex((q, i) => i > 0 && Math.abs(q.w - firm[i - 1].w - step) < 1e-6), mid = k > 0 ? (firm[k].w + firm[k - 1].w) / 2 : way[0], best = Math.max(0, ...seen.filter((q) => Math.abs(q.w - mid) < step * 0.12).map((q) => q.c)); if (k > 0 && best > 0.25) step /= 2; }
  const fill = (from: number, to: number, open: -1 | 0 | 1) => {
    const k = open ? Math.floor((to - from) / step + 0.25) : Math.round((to - from) / step) - 1; if (k < 1 || k > 12 || step < 0.6) return;
    for (let j = 1; j <= k; j++) { const want = open < 0 ? to - j * step : from + (open ? j * step : (j * (to - from)) / (k + 1)), best = seen.filter((q) => Math.abs(q.w - want) < step * 0.3).sort((p, q) => q.c - Math.abs(q.w - want) / step - (p.c - Math.abs(p.w - want) / step))[0]; if (best && best.c > (open ? 0.2 : 0.1)) all.push(best); }
  };
  for (let i = 1; i < firm.length; i++) fill(firm[i - 1].w, firm[i].w, 0);
  fill(way[0], firm[0].w, -1); fill(firm[firm.length - 1].w, way[N - 1], 1);
  all.sort((p, q) => p.w - q.w);
  // The widest picture has no frame of its own to be seen: it is as large as all that was looked at after the last frame.
  const rest = out ? [all[all.length - 1].e, N - 1] : [0, all[0].e], home = out ? N - 1 : 0, b = { x0: -0.5, y0: -h / 2, x1: 0.5, y1: h / 2 };
  for (let i = rest[0]; i <= rest[1]; i++) { const v = moved({ x: 0, y: 0, w: 1, h }, follow(undo(at[i]), at[home])); if (v.w > 1.02) continue; b.x0 = Math.min(b.x0, v.x - v.w / 2); b.x1 = Math.max(b.x1, v.x + v.w / 2); b.y0 = Math.min(b.y0, v.y - v.h / 2); b.y1 = Math.max(b.y1, v.y + v.h / 2); }
  const wide: Pic = { e: home, r: { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, w: b.x1 - b.x0, h: b.y1 - b.y0 } }, pics = all.map((q): Pic => ({ e: q.e, r: q.o.r }));
  return { a: t.a, b: t.b, out, at, pics: out ? [...pics, wide] : [wide, ...pics] };
};

type Key = { t: number; box: { x: number; y: number; w: number; h: number } };
/** Leaves out keys as long as nothing in view moves by more than a hair for it. */
export const thinned = (ks: Key[], hair = 0.004): Key[] => {
  const keep = [0], go = (i: number, j: number) => {
    if (j - i < 2) return; const a = ks[i], b = ks[j]; let far = 0, at = i;
    for (let k = i + 1; k < j; k++) { const q = ks[k].box, u = (ks[k].t - a.t) / (b.t - a.t), d = (p: 'x' | 'y' | 'w' | 'h') => a.box[p] + (b.box[p] - a.box[p]) * u - q[p], off = Math.max(Math.abs(d('x')) + Math.abs(d('w') / q.w) * Math.min(q.w / 2, 0.5 + Math.abs(q.x - 0.5)), Math.abs(d('y')) + Math.abs(d('h') / q.h) * Math.min(q.h / 2, 0.5 + Math.abs(q.y - 0.5))); if (off > far) { far = off; at = k; } }
    if (far > hair) { go(i, at); keep.push(at); go(at, j); }
  };
  go(0, ks.length - 1); if (ks.length > 1) keep.push(ks.length - 1); return keep.map((k) => ks[k]);
};
/** The pictures of a zoom as layers: when each one is seen, where it lies all that time, and which lies on top. Boxes are shares of the view. */
export const layersOf = (n: Nest, f: Moment[], z: Size): { start: number; end: number; box: Key['box']; keys: Key[]; layer: number; e: number }[] => {
  const h = z.h / z.w, N = n.at.length, boxes = n.pics.map(({ r, e }) => n.at.map((g) => moved(r, follow(undo(n.at[e]), g))));
  const covers = (q: Spot) => q.x - q.w / 2 < -0.497 && q.x + q.w / 2 > 0.497 && q.y - q.h / 2 < -h / 2 + 0.003 && q.y + q.h / 2 > h / 2 - 0.003, gone = (q: Spot) => q.w < 0.012 || Math.abs(q.x) - q.w / 2 > 0.5 || Math.abs(q.y) - q.h / 2 > h / 2;
  // Until the next picture shows, one picture is all there is and fills the view. Where the measured move says otherwise, that was footage moving by itself.
  n.pics.forEach((p, k) => { if (n.out ? k < n.pics.length - 1 : k > 0) for (let i = n.out ? 0 : p.e + 1; i < (n.out ? p.e : N); i++) if (!covers(boxes[k][i])) boxes[k][i] = boxes[k][p.e]; });
  return n.pics.flatMap((p, k) => {
    // The smaller one lies on top. While it covers the view, the wider one behind it is not needed.
    const above = boxes[n.out ? k - 1 : k + 1]; let i0 = -1, i1 = -1;
    for (let i = 0; i < N; i++) { if (gone(boxes[k][i]) || (above && covers(above[i]))) continue; if (i0 < 0) i0 = i; i1 = i; }
    if (i0 < 0) return []; i0 = Math.max(0, i0 - 1); i1 = Math.min(N - 1, i1 + 1);
    const start = f[n.a + i0].t, share = (q: Spot) => ({ x: 0.5 + q.x, y: 0.5 + q.y / h, w: q.w, h: q.h / h }), keys = thinned(boxes[k].slice(i0, i1 + 1).map((q, j) => ({ t: f[n.a + i0 + j].t - start, box: share(q) })));
    return [{ start, end: n.a + i1 + 1 < f.length ? f[n.a + i1 + 1].t : Infinity, box: share(p.r), keys, layer: n.out ? n.pics.length - k : k + 1, e: n.a + p.e }];
  });
};

export interface Strip { a: number; b: number; up: boolean; at: number[]; parts: [number, number][]; ground?: string } // up: the row stands upright; at: how far the row has moved; parts: where each picture begins and ends along the row, in widths of the view, 0 is the middle of the first view
/** Pictures in a row that scrolls by. Null when the travel is something else. */
export const stripOf = (t: Travel, f: Moment[], big: Big[], z: Size): Strip | null => {
  const g: Step[] = [SAME]; for (const s of t.steps) g.push(follow(g[g.length - 1], s));
  const h = z.h / z.w, sum = (k: 'x' | 'y') => t.steps.reduce((v, s) => v + Math.abs(s[k]), 0), sx = sum('x'), sy = sum('y') / h, up = sy > sx, go = Math.max(sx, sy);
  if (go < 0.8 || Math.min(sx, sy) > go * 0.06 || t.steps.reduce((v, s) => v + Math.abs(Math.log(s.s)), 0) > 0.12) return null;
  const at = g.map((s) => (up ? s.y : s.x)), len = up ? h : 1, lo = Math.min(...at.map((v) => -v)) - len / 2, hi = Math.max(...at.map((v) => -v)) + len / 2;
  // How much of each line across the row is a sharp step, on average over all looks in which the line can be seen.
  const FINE = 1 / 480, n = Math.ceil((hi - lo) / FINE), S = new Float32Array(n), N = new Float32Array(n);
  for (const b of big) {
    const i = f.findIndex((m) => Math.abs(m.t - b.t) < 0.004) - t.a; if (i < 0 || i >= at.length) continue; const L = up ? b.h : b.w, src = up ? b.rows : b.cols;
    for (let p = 4; p < L - 4; p++) { let v = 0; for (let k = 0; k < BLOCKS; k++) v += Math.min(1, src[p * BLOCKS + k] / 200); const c = Math.floor(((p / L - 0.5) * len - at[i] - lo) / FINE); if (c >= 0 && c < n) { S[c] += v / BLOCKS; N[c]++; } }
  }
  const raw = S.map((v, i) => (N[i] ? v / N[i] : 0)), line = raw.map((_, i) => Math.max(raw[i - 1] ?? 0, raw[i], raw[i + 1] ?? 0));
  // Where the row rests: the way from one rest to the next is the way from one picture to the next.
  const rests: number[] = []; for (let i = 0, from = 0; i <= t.steps.length; i++) if (i === t.steps.length || Math.abs(up ? t.steps[i].y : t.steps[i].x) > 0.002) { if (f[t.a + i].t - f[t.a + from].t > 0.12) rests.push(at[from]); from = i + 1; }
  const ways = rests.slice(1).map((v, i) => Math.abs(v - rests[i])).filter((v) => v > len * 0.2), way = median(ways), even = ways.length > 1 && ways.every((v) => Math.abs(v / way - Math.max(1, Math.round(v / way))) < 0.05);
  const shade = (c0: number, c1: number) => {
    // What a part of the row looks like, from up to six moments: its colour, and whether it is one plain colour.
    const v: number[] = [], hue = [0, 0, 0]; let q = 0, step = Math.max(1, Math.floor(at.length / 6));
    for (let i = 0; i < at.length; i += step) { const M = f[t.a + i], x0 = (c0 + at[i]) / len + 0.5, x1 = (c1 + at[i]) / len + 0.5, L = up ? z.h : z.w, a = Math.max(0, Math.ceil(x0 * L)), b = Math.min(L, Math.floor(x1 * L)); for (let p = a; p < b; p++) for (let k = 2; k < (up ? z.w : z.h) - 2; k += 3) { const x = up ? k : p, y = up ? p : k, c = (((y / CELL) | 0) * z.cols + ((x / CELL) | 0)) * 3; v.push(M.m[y * z.w + x]); for (let j = 0; j < 3; j++) hue[j] += M.hue[c + j]; q++; } }
    if (v.length < 12) return { plain: false, color: '', n: v.length }; const mid = median(v), off = v.filter((k) => Math.abs(k - mid) > 6).length / v.length, wide = hue.map((k) => k / q);
    return { plain: off < 0.03, n: v.length, color: off < 0.03 ? (mid < 18 ? '#000000' : mid > 240 && Math.min(...wide) > 236 ? '#ffffff' : '#' + (Math.abs(wide[0] * 0.21 + wide[1] * 0.72 + wide[2] * 0.07 - mid) < 8 ? wide : [mid, mid, mid]).map((k) => Math.round(k).toString(16).padStart(2, '0')).join('')) : '' };
  };
  const near = (c: number, by: number) => { let top = 0, k = c; for (let i = Math.max(0, Math.floor((c - by - lo) / FINE)); i <= Math.min(n - 1, Math.ceil((c + by - lo) / FINE)); i++) if (raw[i] > top) { top = raw[i]; k = lo + (i + 0.5) * FINE; } return { top, at: k }; };
  let parts: [number, number][] = [], ground: string | undefined;
  if (even) {
    // The same two sides, as far from the middle, at every rest.
    const mids = rests.map((v) => -v), F = (d: number) => mids.reduce((v, m) => v + near(m + d, 0.012).top, 0) / mids.length, L: [number, number][] = [], R: [number, number][] = [];
    for (let d = way * 0.27; d <= way * 0.73; d += 0.008) { L.push([-d, F(-d)]); R.push([d, F(d)]); }
    let best = 0.7, l = -way / 2, r = way / 2; for (const [p, a] of L) for (const [q, b] of R) { if (q - p > way + 0.012 || q - p < way * 0.6) continue; const v = a + b - Math.abs(p + q) * 0.5 + (q - p) * 0.05; if (v > best) { best = v; l = p; r = q; } }
    const all = [...new Map(mids.map((m) => [Math.round(m / way), m])).values()].sort((p, q) => p - q);
    for (let k = 1; k < all.length; k++) while (all[k] - all[k - 1] > way * 1.4) all.splice(k, 0, all[k] - way);
    while (all[0] - way + r > lo + 0.06) all.unshift(all[0] - way); while (all[all.length - 1] + way + l < hi - 0.06) all.push(all[all.length - 1] + way);
    parts = all.map((m) => { const p = near(m + l, 0.018), q = near(m + r, 0.018); return [p.top > 0.5 ? p.at : m + l, q.top > 0.5 ? q.at : m + r]; });
  } else {
    const cuts: number[] = []; for (let i = 0; i < n; i++) { if (raw[i] < 0.6 || N[i] < 2) continue; const c = lo + (i + 0.5) * FINE, last = cuts[cuts.length - 1]; if (last !== undefined && c - last < 0.012) { if (raw[i] > near(last, 0.002).top) cuts[cuts.length - 1] = c; } else cuts.push(c); }
    if (cuts.length < 2) return null; const all = [lo, ...cuts, hi]; parts = all.slice(1).map((c, i): [number, number] => [all[i], c]).filter(([p, q]) => q - p > len * 0.12);
  }
  parts = parts.filter(([p, q]) => { const c = shade(Math.max(lo, p) + 0.02, Math.min(hi, q) - 0.02); if (c.plain) ground ??= c.color; return !c.plain; });
  if (parts.length < 2) return null;
  for (let i = 1; i < parts.length && !ground; i++) if (parts[i][0] - parts[i - 1][1] > 0.02) { const c = shade(parts[i - 1][1] + 0.004, parts[i][0] - 0.004); if (c.plain) ground = c.color; }
  return { a: t.a, b: t.b, up, at, parts, ...(ground ? { ground } : {}) };
};
/** The pictures of a row as layers. */
export const rowLayers = (s: Strip, f: Moment[], z: Size) => {
  const h = z.h / z.w; return s.parts.map(([p, q], k) => {
    const box = (v: number) => ({ x: 0.5 + (s.up ? 0 : (p + q) / 2 + v), y: 0.5 + (s.up ? ((p + q) / 2 + v) / h : 0), w: s.up ? 1 : q - p, h: s.up ? (q - p) / h : 1 }), seen = (v: number) => { const b = box(v); return s.up ? Math.abs(b.y - 0.5) < (1 + b.h) / 2 : Math.abs(b.x - 0.5) < (1 + b.w) / 2; };
    let i0 = s.at.findIndex(seen), i1 = s.at.findLastIndex(seen); if (i0 < 0) return null; i0 = Math.max(0, i0 - 1); i1 = Math.min(s.at.length - 1, i1 + 1);
    const start = f[s.a + i0].t, rest = s.at.slice(i0, i1 + 1).reduce((b, v) => (Math.abs((p + q) / 2 + v) < Math.abs((p + q) / 2 + b) ? v : b));
    return { start, end: s.a + i1 + 1 < f.length ? f[s.a + i1 + 1].t : Infinity, box: box(rest), keys: thinned(s.at.slice(i0, i1 + 1).map((v, j) => ({ t: f[s.a + i0 + j].t - start, box: box(v) }))), layer: 1 + k, e: s.a + s.at.indexOf(rest) };
  }).filter((l) => l !== null);
};

/** How the camera went over one still picture between two moments, when that is more than an even push or pan: keys of size and shift, 1 and 0 where the picture just fills the view. */
export const pathOf = (went: Travel[], f: Moment[], z: Size, a: number, b: number): { t: number; s: number; x: number; y: number }[] | null => {
  const t = went.find((q) => Math.min(b - 1, q.b) - Math.max(a, q.a) > (b - 1 - a) * 0.85); if (!t || b - a < 5) return null;
  const x0 = Math.max(a, t.a), x1 = Math.min(b - 1, t.b), g: Step[] = [SAME]; for (let i = x0; i < x1; i++) g.push(follow(g[g.length - 1], t.steps[i - t.a]));
  const pull = t.steps.slice(x0 - t.a, x1 - t.a).map((q) => Math.log(q.s)); if (pull.some((v, i) => i && Math.min(Math.abs(v), Math.abs(pull[i - 1])) > 0.08 && v * pull[i - 1] < 0)) return null; // in and out again within a blink is a slip of the measuring
  const wide = g.reduce((p, q) => (q.s < p.s ? q : p)), h = z.h / z.w, on = g.map((q) => follow(undo(wide), q)), n = on.length - 1, top = Math.max(...on.map((q) => q.s)), far = Math.max(...on.map((q) => Math.max(Math.abs(q.x), Math.abs(q.y))));
  if ((top < 1.055 && far < 0.06) || top > 2.5) return null;
  // An even push or pan has a simpler form already.
  const off = on.reduce((v, q, i) => { const u = i / n, e = (k: 's' | 'x' | 'y') => Math.abs(on[0][k] + (on[n][k] - on[0][k]) * u - q[k]); return Math.max(v, e('s') / 2, e('x'), e('y')); }, 0); if (off < 0.012) return null;
  // Waves, clouds and people walking pass from one moment to the next. Only when the ends still show the same picture, laid over each other, did the camera do it.
  const P = planes(f, z), same = (i: number, j: number) => { const q = fits(P(x0 + i)[1], P(x0 + j)[1], follow(undo(on[i]), on[j]), 16); return q.good > 0.86 && q.rough < 0.4; }; if (![[0, n >> 1], [n >> 1, n], [0, n]].every(([i, j]) => same(i, j))) return null;
  const more = on.reduce((v, q) => Math.max(v, (1 + 2 * Math.abs(q.x)) / q.s, (1 + (2 * Math.abs(q.y)) / h) / q.s), 1); if (more > 1.35) return null; // the picture has to cover the view all the time
  return thinned(on.map((q, i) => ({ t: f[x0 + i].t - f[a].t, box: { x: 0.5 + q.x, y: 0.5 + q.y / h, w: q.s * more, h: q.s * more } })), 0.006).map((k) => ({ t: k.t, s: k.box.w, x: k.box.x - 0.5, y: k.box.y - 0.5 }));
};
