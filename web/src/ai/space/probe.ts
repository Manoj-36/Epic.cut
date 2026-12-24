// How far away a tapped spot is, to a fine point. The cameras are known by now, so in every other picture the spot can only lie
// on one line. For each distance the small patch around it is laid over some pictures before and after, tilted like the surface;
// where most of them look the same, that is the distance. Works on spots that have no corner of their own.
import { eye, type Solved } from './solve';
import { seenAt, under, type Under } from './surface';
import type { Shot } from '../track/point';

/** The pictures worth fetching for a spot tapped in picture i: near ones for a safe hold, far ones for exactness. */
export const beside = (s: Solved, i: number, u: number, v: number): number[] => {
  const at = under(s, i, u, v), out: number[] = []; const ok = (k: number) => { if (k < 0 || k >= s.poses.length || s.sure[k] < 0.3) return false; const q = seenAt(s, k, at.p); return !!q && Math.abs(q[0]) < 0.5 && Math.abs(q[1]) < 0.5; };
  for (const d of [3, 6, 10, 15, 22, 32, 46, 64, 100, 150, 220]) for (const k of [i - d, i + d]) if (ok(k)) out.push(k); return out;
};
const R = 8, M = 2 * R + 1;
const grey = (s: Shot, x: number, y: number) => { const i = x | 0, j = y | 0; if (x < 0 || y < 0 || i > s.w - 2 || j > s.h - 2) return -1; const a = x - i, b = y - j, o = (j * s.w + i) * 4, d = s.d, g = (k: number) => d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114; return (g(o) * (1 - a) + g(o + 4) * a) * (1 - b) + (g(o + s.w * 4) * (1 - a) + g(o + s.w * 4 + 4) * a) * b; };

/** here: the picture that was tapped. others: pictures by number, see beside. */
export const probe = (s: Solved, i: number, u: number, v: number, here: Shot, others: { i: number; s: Shot }[]): Under => {
  const first = under(s, i, u, v); if (s.kind !== 'moves' || others.length < 2) return first;
  const L = Math.max(here.w, here.h), q = s.poses[i], e = eye(q), { r } = q, cx = u * L + here.w / 2 - 0.5, cy = v * L + here.h / 2 - 0.5, back = (a: number, b: number) => { const x = a / s.f, y = b / s.f; return [r[0] * x + r[3] * y + r[6], r[1] * x + r[4] * y + r[7], r[2] * x + r[5] * y + r[8]]; }, dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const ray = back(u, v), ref = new Float64Array(M * M), rays: number[][] = [], w = new Float64Array(M * M); let mean = 0, W = 0;
  for (let y = -R, k = 0; y <= R; y++) for (let x = -R; x <= R; x++, k++) { rays.push(back(u + x / L, v + y / L)); const g = grey(here, cx + x, cy + y); if (g < 0) return first; ref[k] = g; w[k] = Math.exp(-(x * x + y * y) / (2 * 25)); W += w[k]; mean += g * w[k]; }
  mean /= W; let vr = 0; for (let k = 0; k < ref.length; k++) { ref[k] -= mean; vr += w[k] * ref[k] * ref[k]; } if (vr / W < 6) return first; // nothing to see there: the corners around it know better
  const z0 = dot([first.p[0] - e[0], first.p[1] - e[1], first.p[2] - e[2]], [r[6], r[7], r[8]]), got = new Float64Array(M * M), marks = new Float64Array(others.length);
  const like = (d: number, n: number[]): number => { // d: one over the distance
    const z = 1 / d, c = dot(n, ray) * z;
    for (let o = 0; o < others.length; o++) {
      const { r: a, t } = s.poses[others[o].i], S = others[o].s; let m = 0, out = false;
      for (let k = 0; k < rays.length && !out; k++) { const g = rays[k], l = c / dot(n, g), X = e[0] + g[0] * l, Y = e[1] + g[1] * l, Z = e[2] + g[2] * l, zz = a[6] * X + a[7] * Y + a[8] * Z + t[2], h = zz > 1e-6 && l > 0 ? grey(S, (s.f * (a[0] * X + a[1] * Y + a[2] * Z + t[0]) / zz) * L + S.w / 2 - 0.5, (s.f * (a[3] * X + a[4] * Y + a[5] * Z + t[1]) / zz) * L + S.h / 2 - 0.5) : -1; if (h < 0) out = true; got[k] = h; m += w[k] * h; }
      if (out) { marks[o] = -2; continue; } m /= W; let xy = 0, yy = 0; for (let k = 0; k < got.length; k++) { const h = got[k] - m; xy += w[k] * ref[k] * h; yy += w[k] * h * h; } marks[o] = xy / Math.sqrt(vr * yy + 1e-6);
    }
    const l = Array.from(marks).filter((x) => x > -2).sort((a, b) => b - a); if (l.length < 2) return -1; const n2 = Math.max(2, Math.ceil(l.length * 0.6)); let sum = 0; for (let k = 0; k < n2; k++) sum += Math.max(0, l[k]) ** 2; return sum / n2; // the better part of them: something may stand in front in the others
  };
  const facing = [r[6], r[7], r[8]].map((x) => -x), tilts = [first.n, facing].filter((n) => dot(n, ray) < -0.12 * Math.hypot(...ray)); if (!tilts.length) return first;
  // how far the spot runs along its line per step decides how fine to look
  const far = others.map((o) => { const a = seenAt(s, o.i, e.map((x, k) => x + ray[k] * z0)), b = seenAt(s, o.i, e.map((x, k) => x + ray[k] * z0 * 1.02)); return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) * L : 0; }).sort((a, b) => b - a)[Math.floor(others.length * 0.3)] / 0.02 || 0; if (far < 1.5) return first;
  // from endlessly far to four times as near, in even steps of the line; the corners' own answer has a small lead
  let best = -1, bd = 1 / z0, bn = tilts[0]; const step = Math.max(0.01, Math.min(0.06, 0.8 / far)), lead = (g: number) => 0.05 * Math.min(1, Math.abs(g - 1));
  for (const n of tilts) for (let g = 1e-4; g <= 4; g += step * Math.max(1, g)) { const m = like(g / z0, n) - lead(g); if (m > best) { best = m; bd = g / z0; bn = n; } }
  for (let h = step / 2; h > 0.05 / far; h /= 2) for (const k of [-h, h]) { const g = Math.max(1e-4, bd * z0 + k), m = like(g / z0, bn) - lead(g); if (m > best) { best = m; bd = g / z0; } }
  if (best < 0.45) return first; return { p: e.map((x, k) => x + ray[k] / bd), n: bn === facing ? first.n : bn, sure: Math.min(1, best) };
};
