// What lies under a finger. The corners around the place are looked at as they lie in one picture: on a flat surface one over
// their distance changes evenly from side to side, so the surface is a plain slope there. The slope that most near corners agree on wins.
import { eye, type Pose, type Solved } from './solve.ts';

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

/** A flat surface through marked corners. slope: one over the distance is a * u + b * v + c in picture i. off: which of the marked ones do not lie on it, by their place in the list. */
export interface Through { i: number; slope: [number, number, number]; n: number[]; off: boolean[]; share: number; far: boolean }
/** How exact one over the distance of a corner is, seen from picture i: what the camera's way across the line of sight makes of the small slips in the pictures. */
const exactness = (s: Solved, i: number, k: number, e: number[]): number => {
  const { p, err, n, from = Math.max(0, i - 60), to = Math.min(s.poses.length - 1, i + 60) } = s.points[k], q = s.poses[i], c = [0, 1, 2].map((a) => p[a] - e[a] * p[3]), l = Math.hypot(...c) || 1, eyes: number[][] = []; for (let j = 0; j < 14; j++) { const z = Math.round(from + ((to - from) * j) / 13); if (s.sure[z] > 0.3) eyes.push(eye(s.poses[z])); }
  const mid = [0, 1, 2].map((a) => eyes.reduce((z, x) => z + x[a], 0) / (eyes.length || 1)), way = Math.sqrt(eyes.reduce((z, x) => { const d = x.map((v, a) => v - mid[a]), g = (d[0] * c[0] + d[1] * c[1] + d[2] * c[2]) / l; return z + Math.max(0, d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - g * g); }, 0) / (eyes.length || 1)), ahead = Math.max(0.2, (q.r[6] * c[0] + q.r[7] * c[1] + q.r[8] * c[2]) / l);
  return (0.06 + err) / 1281 / Math.sqrt(Math.max(1, n / 12)) / (s.f * Math.max(way * ahead, 1e-6));
};
/** Which way a slope of picture i faces, in the scene. */
const facing = (s: Solved, i: number, [a, b, c]: number[]) => { const { r } = s.poses[i], x = [-a * s.f, -b * s.f, -c], l = Math.hypot(...x) || 1; return [0, 1, 2].map((k) => (r[k] * x[0] + r[k + 3] * x[1] + r[k + 6] * x[2]) / l); };
const HELP = 5; // from so many marks on they speak for themselves
const ROUGH = 0.007; // of the distance, one step of unevenness that is let pass
type Seen = { u: number; v: number; d: number; by: number; w: number };
/**
 * The flat surface that most of the marked corners agree on. As in `under` this is a plain slope of one over the distance, which is as exact for a hill as for
 * a stone. Few corners leave open how it leans, or which of them is off: then the ones around them that are not marked have a small say too.
 */
export const through = (s: Solved, i: number, marks: number[]): Through | null => {
  const q = s.poses[i], { r, t } = q, e = eye(q), see = (k: number): Seen | null => { const { p } = s.points[k], Z = r[6] * p[0] + r[7] * p[1] + r[8] * p[2] + t[2] * p[3]; return Z < 1e-6 ? null : { u: (s.f * (r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + t[0] * p[3])) / Z, v: (s.f * (r[3] * p[0] + r[4] * p[1] + r[5] * p[2] + t[1] * p[3])) / Z, d: p[3] / Z, by: 0, w: 1 }; };
  const at = marks.map(see), l = at.filter((o) => !!o), n = l.length; if (!n) return null;
  if (s.kind !== 'moves') return { i, slope: [0, 0, 1], n: facing(s, i, [0, 0, 1]), off: marks.map(() => false), share: 1, far: false };
  const half = (z: number[]) => { z.sort((a, b) => a - b); return z.length & 1 ? z[z.length >> 1] : (z[z.length / 2 - 1] + z[z.length / 2]) / 2; }, U = half(l.map((o) => o.u)), V = half(l.map((o) => o.v)), D = half(l.map((o) => o.d)), slip = (k: number) => Math.max(exactness(s, i, k, e), D * 0.002);
  at.forEach((o, k) => { if (o) o.by = slip(marks[k]); }); const usual = half(l.map((o) => o.by)), all = [...l];
  if (n < 3) { // one or two: the surface that lies under them, moved so that it goes through them
    const o = under(s, i, U, V), c = [0, 1, 2].map((k) => r[k * 3] * o.n[0] + r[k * 3 + 1] * o.n[1] + r[k * 3 + 2] * o.n[2]), deep = -(c[0] * U + c[1] * V + c[2] * s.f), [a, b] = deep > 0.12 * Math.hypot(U, V, s.f) ? [(-c[0] / deep) * D, (-c[1] / deep) * D] : [0, 0], z = half(l.map((q) => q.d - a * q.u - b * q.v)), slope: [number, number, number] = [a, b, z], off = at.map((q) => !q || Math.abs(a * q.u + b * q.v + z - q.d) > Math.max(6 * q.by, 0.03 * D));
    if (l.some((q) => a * q.u + b * q.v + z <= 0)) { slope[0] = slope[1] = 0; slope[2] = Math.max(D, 1e-6); } return { i, slope, n: facing(s, i, slope), off: n === 1 ? [false] : off, share: 1 - off.filter(Boolean).length / marks.length, far: D < usual * 1.5 };
  }
  if (n < HELP) {
    const wide = Math.max(...l.map((o) => Math.hypot(o.u - U, o.v - V))), mine = new Set(marks), near = s.points.flatMap((p, k) => { if (mine.has(k) || p.err > 1.5 || (p.from !== undefined && (i < p.from - 4 || i > p.to! + 4))) return []; const o = see(k); return o && Math.abs(o.u) < 0.55 && Math.abs(o.v) < 0.55 ? [{ o, k, far: Math.min(...l.map((m) => Math.hypot(m.u - o.u, m.v - o.v))) }] : []; }).sort((a, b) => a.far - b.far).slice(0, 24), reach = Math.max(0.02, wide * 0.5);
    for (const { o, k, far } of near) { const w = 0.12 * Math.exp(-((far / reach) ** 2)); if (w < 0.02) continue; o.by = slip(k); o.w = w; all.push(o); }
  }
  const N = all.length, loose = (Math.max(D, usual) * 4) / s.f /* steeper than about 80 degrees is seldom marked, since it hardly shows */, miss = ([a, b, z]: number[], o: Seen) => (a * o.u + b * o.v + z - o.d) / o.by, prior = ([a, b]: number[]) => (a * a + b * b) / loose ** 2, votes = (m: number[]) => all.reduce((z, o) => z + o.w / (1 + miss(m, o) ** 2 / 4), 0) - 0.3 * Math.min(4, prior(m));
  let best: number[] = [0, 0, D], most = votes(best), seed = 11, off: boolean[] = [], on: Seen[] = []; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, take = (m: number[]) => { const v = votes(m); if (v > most) { most = v; best = m; } };
  const three = (A: Seen, B: Seen, C: Seen) => { const k = (B.u - A.u) * (C.v - A.v) - (C.u - A.u) * (B.v - A.v); if (Math.abs(k) < 1e-5) return; const a = ((B.d - A.d) * (C.v - A.v) - (C.d - A.d) * (B.v - A.v)) / k, b = ((C.d - A.d) * (B.u - A.u) - (B.d - A.d) * (C.u - A.u)) / k; take([a, b, A.d - a * A.u - b * A.v]); };
  // First as strict as the points allow. Real ground is rough: when too few agree on one surface, more and more unevenness is let pass, up to a fiftieth of the distance.
  const strict = new Map(all.map((o) => [o, o.by])), lies = (o: Seen) => Math.abs(miss(best, o)) < 4.5 || Math.abs(miss(best, o)) * o.by < 0.006 * D;
  for (const slack of n < 5 ? [1] : [1, 2.5, 6]) {
    for (const o of all) o.by = Math.max(strict.get(o)!, Math.min(strict.get(o)! * slack, ROUGH * D)); best = [0, 0, D]; most = votes(best); for (const o of l.slice(0, 60)) take([0, 0, o.d]);
    if (N > 2) { if (N < 13) for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) for (let z = b + 1; z < N; z++) three(all[a], all[b], all[z]); else for (let go = 0; go < 360; go++) { const a = Math.floor(rnd() * (n < HELP && go & 1 ? n : N)), b = Math.floor(rnd() * N), z = Math.floor(rnd() * N); if (a !== b && b !== z && a !== z) three(all[a], all[b], all[z]); } }
    for (let go = 0; go < 12; go++) { // all that lie on it, together
      const g = 1 / (loose * (1 + prior(best))) ** 2, m = [g, 0, 0, g, 0, 0], y = [0, 0, 0]; for (const o of all) { const w = o.w / (1 + miss(best, o) ** 2 / 4) ** 2 / o.by ** 2; m[0] += w * o.u * o.u; m[1] += w * o.u * o.v; m[2] += w * o.u; m[3] += w * o.v * o.v; m[4] += w * o.v; m[5] += w; y[0] += w * o.u * o.d; y[1] += w * o.v * o.d; y[2] += w * o.d; }
      const x = solve3(m, y); if (!x) break; best = x;
    }
    off = at.map((o) => !o || !lies(o)); on = l.filter(lies); if (on.length >= 0.75 * marks.length) break;
  }
  if (!on.length) return null;
  if (on.some((o) => best[0] * o.u + best[1] * o.v + best[2] <= 0)) { const z = on.reduce((a, o) => a + o.d, 0) / on.length; best = [0, 0, Math.max(z, 1e-6)]; } // endlessly far: it faces the one who looks
  return { i, slope: best as [number, number, number], n: facing(s, i, best), off, share: on.length / marks.length, far: D < usual * 1.5 };
};
/** Where the line of sight through a place of picture i meets such a surface. Null past its edge, where it is never met. */
export const meets = (s: Solved, o: Pick<Through, 'i' | 'slope'>, u: number, v: number): number[] | null => { const q = s.poses[o.i], { r } = q, e = eye(q), d = o.slope[0] * u + o.slope[1] * v + o.slope[2]; if (d < 1e-7) return null; const x = u / s.f / d, y = v / s.f / d, z = 1 / d; return [0, 1, 2].map((k) => e[k] + r[k] * x + r[k + 3] * y + r[k + 6] * z); };
