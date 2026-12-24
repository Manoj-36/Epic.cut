// What lies under a finger. The corners around the place are looked at as they lie in one picture: on a flat surface one over
// their distance changes evenly from side to side, so the surface is a plain slope there. The slope that most near corners agree on wins.
import { eye, type Pose, type Solved } from './solve';

export interface Under { p: number[]; n: number[]; sure: number } // place in space, direction the surface faces (towards the camera), 0..1

/** The corners a picture could show, with one over their distance. */
const inView = (s: Solved, q: Pose) => s.points.flatMap(({ p, n, err }) => { const { r, t } = q, Z = r[6] * p[0] + r[7] * p[1] + r[8] * p[2] + t[2] * p[3]; if (Z < 1e-6 || err > 3) return []; return [{ u: (s.f * (r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + t[0] * p[3])) / Z, v: (s.f * (r[3] * p[0] + r[4] * p[1] + r[5] * p[2] + t[1] * p[3])) / Z, d: p[3] / Z, w: Math.min(1, n / 20) / (0.5 + err) }]; });
const solve3 = (m: number[], b: number[]): number[] | null => { const [a, c, d, e, f, g] = m, A = e * g - f * f, B = d * f - c * g, C = c * f - d * e, det = a * A + c * B + d * C; if (!(Math.abs(det) > 1e-14)) return null; return [(A * b[0] + B * b[1] + C * b[2]) / det, (B * b[0] + (a * g - d * d) * b[1] + (c * d - a * f) * b[2]) / det, (C * b[0] + (c * d - a * f) * b[1] + (a * e - c * c) * b[2]) / det]; };

/** u, v: from the picture's middle, in long sides. */
export const under = (s: Solved, i: number, u: number, v: number): Under => {
  const q = s.poses[i], { r } = q, e = eye(q), ray = [u / s.f, v / s.f, 1], out = (d: number, a: number, b: number, sure: number): Under => {
    const z = 1 / d, c = [ray[0] * z, ray[1] * z, z], w = (x: number[]) => [r[0] * x[0] + r[3] * x[1] + r[6] * x[2], r[1] * x[0] + r[4] * x[1] + r[7] * x[2], r[2] * x[0] + r[5] * x[1] + r[8] * x[2]], p = w(c).map((x, k) => x + e[k]);
    const nn = [-a * s.f, -b * s.f, -(d - a * u - b * v)], l = Math.hypot(...nn) || 1; return { p, n: w(nn.map((x) => x / l)), sure };
  };
  if (s.kind !== 'moves') return out(1, 0, 0, 1);
  const all = inView(s, q).map((o) => ({ ...o, far: Math.hypot(o.u - u, o.v - v) })).sort((a, b) => a.far - b.far).slice(0, 36); if (all.length < 4) return out(all[0]?.d || 1, 0, 0, 0);
  // how exact a distance can be: what the camera's own way through space makes of it in the picture
  const eyes = s.poses.filter((_, k) => s.sure[k] > 0.3 && Math.abs(k - i) < 90).map(eye), base = eyes.map((c) => Math.hypot(c[0] - e[0], c[1] - e[1], c[2] - e[2])).sort((a, b) => a - b)[Math.floor(eyes.length * 0.8)] || 1e-6, tol = 0.0016 / (s.f * base), reach = Math.max(0.04, all[Math.min(all.length - 1, 11)].far);
  for (const o of all) o.w *= Math.exp(-((o.far / reach) ** 2) / 2);
  let best: number[] | null = null, most = -1, seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, votes = ([a, b, c]: number[], k: number) => all.reduce((sum, o) => sum + o.w / (1 + ((a * o.u + b * o.v + c - o.d) / (tol * k)) ** 2), 0);
  const middle = all[0].d; for (let go = 0; go < 160; go++) {
    const [A, B, C] = [0, 0, 0].map(() => all[Math.floor(rnd() ** 1.6 * all.length)]), k = (B.u - A.u) * (C.v - A.v) - (C.u - A.u) * (B.v - A.v); if (Math.abs(k) < reach * reach * 0.1) continue;
    const a = ((B.d - A.d) * (C.v - A.v) - (C.d - A.d) * (B.v - A.v)) / k, b = ((C.d - A.d) * (B.u - A.u) - (B.d - A.d) * (C.u - A.u)) / k, m = [a, b, A.d - a * A.u - b * A.v]; if (a * u + b * v + m[2] <= 0) continue; const n = votes(m, 1); if (n > most) { most = n; best = m; }
  }
  if (!best) return out(Math.max(middle, 1e-6), 0, 0, 0.2);
  for (let go = 0; go < 6; go++) { const m = [0, 0, 0, 0, 0, 0], y = [0, 0, 0]; for (const o of all) { const w = o.w / (1 + ((best[0] * o.u + best[1] * o.v + best[2] - o.d) / tol) ** 2) ** 2; m[0] += w * (o.u * o.u); m[1] += w * o.u * o.v; m[2] += w * o.u; m[3] += w * o.v * o.v; m[4] += w * o.v; m[5] += w; y[0] += w * o.u * o.d; y[1] += w * o.v * o.d; y[2] += w * o.d; } const x = solve3(m, y); if (!x || x[0] * u + x[1] * v + x[2] <= 0) break; best = x; }
  return out(best[0] * u + best[1] * v + best[2], best[0], best[1], Math.min(1, votes(best, 1) / all.reduce((q2, o) => q2 + o.w, 0)));
};
/** Where a place in space is in a picture, from the middle in long sides; null when it is behind the camera. */
export const seenAt = (s: Solved, i: number, p: number[]): [number, number] | null => { const { r, t } = s.poses[i], Z = r[6] * p[0] + r[7] * p[1] + r[8] * p[2] + t[2]; return Z < 1e-6 ? null : [(s.f * (r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + t[0])) / Z, (s.f * (r[3] * p[0] + r[4] * p[1] + r[5] * p[2] + t[1])) / Z]; };
