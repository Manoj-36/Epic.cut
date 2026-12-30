// A calmer camera and even light. What was measured in the footage (how the whole picture moved, and how bright it was, picture by
// picture) is kept with the project; from it follows how far each picture is moved, turned and made larger so that the way becomes smooth.
import { leaning } from './geometry.ts';
import { type Clip, clamp } from './model.ts';

/** way: for each picture how the camera had moved up to it: right, down (long sides), turn (radians), size (log). light: how bright its red, green and blue had become (log). cuts: pictures that begin a new shot. */
export interface SteadyFile { v: 1; w: number; h: number; from: number; to: number; t: number[]; way: number[]; light: number[]; cuts: number[] }
export interface Steady { id: string; level: 0 | 1 | 2 | 3; calm?: number } // level: how strongly it is held; calm: flickering taken out, 0 to 1
export const LEVELS = [{ id: 0, name: 'None' }, { id: 1, name: 'Minimal cropping' }, { id: 2, name: 'Recommended' }, { id: 3, name: 'Most stable' }] as const;
const ROOM = [0, 0.05, 0.1, 0.22], SPAN = [0, 0.45, 0.9, 2]; // the share that may be cut away, and over how many seconds the way is smoothed

/** Read files by the id of the extra file, on the page and in the engine alike. */
export const steadyFiles = new Map<string, SteadyFile>();
export const readSteady = (text: string): SteadyFile => { const f = JSON.parse(text) as SteadyFile; if (f?.v !== 1 || !Array.isArray(f.way) || f.way.length !== f.t.length * 4) throw new Error('What was measured in this clip could not be read.'); return f; };
export const covers = (f: SteadyFile, c: Pick<Clip, 'in' | 'span'>) => c.in >= f.from - 0.1 && c.in + c.span <= f.to + 0.1;

/** Smoothed over time inside each shot. At the ends the way is thought on as it began, so that it does not hang back. */
export const smoothed = (t: number[], v: ArrayLike<number>, k: number, of: number, cuts: number[], span: number): Float64Array => {
  const n = t.length, out = new Float64Array(n), ends = [0, ...cuts, n];
  for (let s = 0; s + 1 < ends.length; s++) {
    const a = ends[s], b = ends[s + 1]; if (b - a < 2) { if (b > a) out[a] = v[a * of + k]; continue; }
    const step = (t[b - 1] - t[a]) / (b - 1 - a) || 1 / 30, sig = Math.max(0.6, Math.min(span / step, (b - a) / 3)), R = Math.ceil(sig * 2.6), g = Array.from({ length: R + 1 }, (_, i) => Math.exp((-i * i) / (2 * sig * sig))), at = (i: number) => (i < a ? 2 * v[a * of + k] - v[Math.min(b - 1, 2 * a - i) * of + k] : i >= b ? 2 * v[(b - 1) * of + k] - v[Math.max(a, 2 * (b - 1) - i) * of + k] : v[i * of + k]);
    for (let i = a; i < b; i++) { let x = 0, w = 0; for (let j = -R; j <= R; j++) { const q = g[Math.abs(j)]; x += q * at(i + j); w += q; } out[i] = x / w; }
  }
  return out;
};
/** From a place in the picture that is shown to the place in the footage it comes from, both in long sides from the middle: turn and size as one complex number, then a shift. */
type Move = [co: number, si: number, x: number, y: number];
const moveOf = (x: number, y: number, a: number, z: number, zoom: number): Move => { const k = Math.exp(-z) / zoom, co = Math.cos(a) * k, si = -Math.sin(a) * k; return [co, si, -(Math.cos(a) * x + Math.sin(a) * y) * Math.exp(-z), -(-Math.sin(a) * x + Math.cos(a) * y) * Math.exp(-z)]; };
const inside = ([co, si, x, y]: Move, hw: number, hh: number) => { for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const u = sx * hw, v = sy * hh; if (Math.abs(co * u - si * v + x) > hw + 1e-6 || Math.abs(si * u + co * v + y) > hh + 1e-6) return false; } return true; };
const plans = new Map<string, { of: SteadyFile; m: Float64Array }>();
/** For every picture its move, all made larger by the same amount, so that no edge ever comes into sight. */
export const planOf = (id: string, f: SteadyFile, level: number): Float64Array => {
  const key = `${id}|${level}`, had = plans.get(key); if (had?.of === f) return had.m;
  const n = f.t.length, S = [0, 1, 2, 3].map((k) => smoothed(f.t, f.way, k, 4, f.cuts, SPAN[level])), d = (k: number, i: number) => S[k][i] - f.way[i * 4 + k], L = Math.max(f.w, f.h), hw = f.w / L / 2, hh = f.h / L / 2, most = 1 / (1 - ROOM[level]);
  const fits = (i: number, share: number, zoom: number) => inside(moveOf(d(0, i) * share, d(1, i) * share, d(2, i) * share, d(3, i) * share, zoom), hw, hh);
  // Only as much larger as this clip needs, never more than the level allows.
  let lo = 1, hi = most; const all = (z: number) => { for (let i = 0; i < n; i++) if (!fits(i, 1, z)) return false; return true; }; if (all(most)) for (let q = 0; q < 12; q++) { const z = (lo + hi) / 2; if (all(z)) hi = z; else lo = z; } const zoom = hi;
  // Where that is not enough it is held less, and that comes and goes softly.
  const share = new Float64Array(n).fill(1); for (let i = 0; i < n; i++) if (!fits(i, 1, zoom)) { let a = 0, b = 1; for (let q = 0; q < 12; q++) { const s = (a + b) / 2; if (fits(i, s, zoom)) a = s; else b = s; } share[i] = a; }
  const step = n > 1 ? (f.t[n - 1] - f.t[0]) / (n - 1) || 1 / 30 : 1 / 30, R = Math.round(0.35 / step), low = share.map((_, i) => { let v = 1; for (let j = Math.max(0, i - R); j <= Math.min(n - 1, i + R); j++) v = Math.min(v, share[j]); return v; }), soft = low.map((_, i) => { let v = 0, w = 0; for (let j = -R; j <= R; j++) { const o = i + j; if (o < 0 || o >= n) continue; const q = 1 + Math.cos((Math.PI * j) / (R + 1)); v += q * low[o]; w += q; } return v / w; });
  const m = new Float64Array(n * 4); for (let i = 0; i < n; i++) m.set(moveOf(d(0, i) * soft[i], d(1, i) * soft[i], d(2, i) * soft[i], d(3, i) * soft[i], zoom), i * 4);
  if (plans.size > 24) plans.clear(); plans.set(key, { of: f, m }); return m;
};
/** Between which two pictures a time lies, and how far on. The picture on screen is the one that began last, so the nearest one counts. */
const nearest = (t: number[], at: number) => { let a = 0, b = t.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (t[m] <= at + 1e-4) a = m; else b = m; } return t.length > 1 && t[b] <= at + 1e-4 ? b : a; };
/** The gain of red, green and blue that keeps the light even at a time, or null. */
const lights = new Map<SteadyFile, Float64Array[]>();
export const calmAt = (s: Steady | undefined, at: number): [number, number, number] | null => {
  const f = s?.calm ? steadyFiles.get(s.id) : undefined; if (!f || !s?.calm) return null;
  let l = lights.get(f); if (!l) { l = [0, 1, 2].map((k) => smoothed(f.t, f.light, k, 3, f.cuts, 0.5)); lights.set(f, l); }
  const i = nearest(f.t, at); return [0, 1, 2].map((k) => Math.exp(clamp((l[k][i] - f.light[i * 3 + k]) * s.calm!, -0.7, 0.7))) as [number, number, number];
};
/** How the shown part of an upright picture lies in it, when it is straightened or held steady: file = m * shown + shift, in shares of the picture. */
export type Bend = [number, number, number, number, number, number];
export const bendOf = (c: Pick<Clip, 'crop' | 'steady' | 'still'>, aspect: number, at: number): Bend | null => {
  const f = c.steady?.level && !c.still ? steadyFiles.get(c.steady.id) : undefined; if (!f && !c.crop.a) return null;
  const q = c.crop, x = (q.l + 1 - q.r) / 2, y = (q.t + 1 - q.b) / 2, [k, s] = q.a ? leaning(q, aspect) : [1, 0];
  // straightened around the middle of what is cut out
  let m: Bend = [k, s / aspect, -s * aspect, k, x - k * x - (s / aspect) * y, y + s * aspect * x - k * y];
  if (f) {
    const p = planOf(c.steady!.id, f, c.steady!.level), i = nearest(f.t, at) * 4, co = p[i], si = p[i + 1], L = Math.max(aspect, 1), sx = aspect / L, sy = 1 / L; // long sides per picture
    const a = co, b = (-si * sy) / sx, e = (si * sx) / sy, g = co, tx = 0.5 + p[i + 2] / sx - a * 0.5 - b * 0.5, ty = 0.5 + p[i + 3] / sy - e * 0.5 - g * 0.5;
    m = [a * m[0] + b * m[2], a * m[1] + b * m[3], e * m[0] + g * m[2], e * m[1] + g * m[3], a * m[4] + b * m[5] + tx, e * m[4] + g * m[5] + ty];
  }
  return m;
};
/** The other way round: where a place of the file is shown. */
export const unbend = ([a, b, c, d, x, y]: Bend, u: number, v: number): [number, number] => { const det = a * d - b * c, p = u - x, q = v - y; return [(d * p - b * q) / det, (a * q - c * p) / det]; };
