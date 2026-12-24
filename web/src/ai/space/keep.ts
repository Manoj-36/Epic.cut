// From what the sums give to what is kept with a project, and back. No pictures, no browser.
import { type SceneFile, type Shot, type V3, sceneOf } from '../../core/space.ts';
import type { Solved } from './solve.ts';
import { under } from './surface.ts';
import type { Trails } from './trails.ts';

const MOST = 400, round = (v: number, n: number) => Math.round(v * 10 ** n) / 10 ** n;
const len = (a: number[]) => Math.hypot(...a) || 1, dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** What is up: at first the way the pictures stand on the whole, then, if there is one, the way the ground faces. */
export const upOf = (s: Solved): V3 => {
  const sum = [0, 0, 0]; for (const { r } of s.poses) for (let k = 0; k < 3; k++) sum[k] -= r[3 + k]; let up = sum.map((v) => v / len(sum));
  if (s.kind !== 'moves') return up as V3; const found: number[][] = [], n = s.poses.length;
  for (let k = 0; k < 6; k++) { const i = Math.floor(((k + 0.5) / 6) * n); if (s.sure[i] < 0.4) continue; for (const v of [0.12, 0.22, 0.34]) for (const u of [-0.16, 0, 0.16]) { const g = under(s, i, u, v); if (g.sure > 0.45 && dot(g.n, up) > 0.8) found.push(g.n); } }
  if (found.length < 6) return up as V3;
  // the direction that most of them share
  let most = -1; for (const a of found) { const l = found.filter((b) => dot(a, b) > 0.985); if (l.length > most && l.length >= found.length * 0.35) { most = l.length; const q = [0, 1, 2].map((k) => l.reduce((z, b) => z + b[k], 0)); up = q.map((v) => v / len(q)); } }
  return up as V3;
};
/** The corners worth keeping: those seen longest and held best, spread over the whole clip. */
const best = (s: Solved): number[] => {
  const all = s.points.filter((q) => q.err < 3 && q.p.every(Number.isFinite)).sort((a, b) => a.seen - b.seen), step = Math.max(1, all.length / MOST), out: number[] = [];
  for (let k = 0; k < all.length; k += step) { const some = all.slice(Math.floor(k), Math.max(Math.floor(k) + 1, Math.floor(k + step))), q = some.reduce((a, b) => (b.n / (0.5 + b.err) > a.n / (0.5 + a.err) ? b : a)); const w = q.p[3] ?? 1; out.push(...q.p.slice(0, 3).map((v) => round(v, 5)), round(w, 6), Math.min(999, q.n), round(q.err, 2)); }
  return out;
};
export const shotOf = (s: Solved, t: number[], w: number, h: number): Shot => ({ ...sceneOf(s, t, w, h), sure: s.sure.map((v) => round(v, 2)), points: best(s), up: upOf(s).map((v) => round(v, 5)) as V3 });

const opened = new WeakMap<Shot, Solved>();
/** A kept shot as the sums know it, so that a place can be looked up in it. */
export const solvedOf = (q: Shot): Solved => {
  let s = opened.get(q); if (s) return s;
  const poses = q.t.map((_, i) => { const [x, y, z, w] = q.cam.slice(i * 7, i * 7 + 4), t = q.cam.slice(i * 7 + 4, i * 7 + 7); return { r: [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], t }; });
  const points: Solved['points'] = []; for (let k = 0; k < q.points.length; k += 6) points.push({ p: q.points.slice(k, k + 4), n: q.points[k + 4], err: q.points[k + 5], seen: -1 });
  s = { kind: q.kind, f: q.lens, poses, sure: q.sure, points, err: q.left, whole: q.whole.map(([a, b]) => [q.t.findIndex((x) => x >= a - 1e-3), q.t.findIndex((x) => x >= b - 1e-3)]) }; opened.set(q, s); return s;
};

/** The trails of one stretch between two cuts. */
export const partOf = (T: Trails, a: number, b: number): Trails => ({ w: T.w, h: T.h, n: b - a, cuts: [], list: T.list.filter((t) => t.from < b && t.from + t.xy.length / 2 > a).map((t) => { const s = Math.max(0, a - t.from), e = Math.min(t.xy.length / 2, b - t.from); return { from: t.from + s - a, xy: t.xy.slice(s * 2, e * 2) }; }) });
export const SHORT = 12; // pictures; a shorter stretch is left alone
/** All stretches of a clip, worked out one after the other. `each` does the sums for one. */
export const fileOf = (T: Trails, t: number[], w: number, h: number, from: number, to: number, each: (part: Trails, done: number, share: number) => Solved): SceneFile => {
  const edges = [0, ...T.cuts, T.n], shots: Shot[] = [];
  for (let k = 0; k + 1 < edges.length; k++) { const a = edges[k], b = edges[k + 1]; if (b - a < SHORT) { shots.push({ kind: 'still', lens: 0.8, w, h, t: t.slice(a, b), cam: t.slice(a, b).flatMap(() => [0, 0, 0, 1, 0, 0, 0]), whole: [], left: 0, sure: new Array(b - a).fill(0), points: [], up: [0, -1, 0] }); continue; } shots.push(shotOf(each(partOf(T, a, b), a / T.n, (b - a) / T.n), t.slice(a, b), w, h)); }
  return { v: 1, w, h, from, to, shots };
};
