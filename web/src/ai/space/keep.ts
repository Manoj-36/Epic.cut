// From what the sums give to what is kept with a project, and back. No pictures, no browser.
import { type SceneFile, type Shot, type V3, digits, sceneOf } from '../../core/space.ts';
import type { Solved } from './solve.ts';
import { under } from './surface.ts';
import type { Trails } from './trails.ts';

const round = (v: number, n: number) => Math.round(v * 10 ** n) / 10 ** n;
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
/** How many corners are kept: 800 for a clip of up to ten seconds, and 60 more for every further one, as each is seen for a while only. */
const most = (seconds: number) => Math.round(800 + 60 * Math.max(0, seconds - 10));
/** The corners worth keeping: at every moment the best one of every part of the picture, then the best of the rest. */
const best = (s: Solved, part: Trails, limit: number): { points: number[]; span: number[] } => {
  const all = s.points.flatMap((q) => { const l = part.list[q.seen]; return l && q.err < 3 && q.p.every(Number.isFinite) ? [{ q, from: l.from, to: l.from + l.xy.length / 2 - 1, xy: l.xy, worth: q.n / (0.5 + q.err) }] : []; }).sort((a, b) => b.worth - a.worth), took = new Set<(typeof all)[number]>();
  for (let round = 1; round < 4 && took.size < Math.min(limit, all.length); round++) for (let i = 4; i < part.n && took.size < limit; i += 8) { // a grid of 8 by 14, a look every eight pictures
    const full = new Map<number, number>(), cell = (o: (typeof all)[number]) => { const k = (i - o.from) * 2; return Math.floor((o.xy[k + 1] / part.h) * 14) * 8 + Math.floor((o.xy[k] / part.w) * 8); }, here = all.filter((o) => o.from <= i && o.to >= i);
    for (const o of here) if (took.has(o)) full.set(cell(o), (full.get(cell(o)) ?? 0) + 1); for (const o of here) { const c = cell(o); if (took.has(o) || (full.get(c) ?? 0) >= round || took.size >= limit) continue; took.add(o); full.set(c, (full.get(c) ?? 0) + 1); }
  }
  for (const o of all) { if (took.size >= limit) break; took.add(o); }
  const l = [...took].sort((a, b) => a.from - b.from), fine = digits(s.poses); return { points: l.flatMap(({ q }) => [...q.p.slice(0, 3).map((v) => round(v, fine)), round(q.p[3] ?? 1, 6), Math.min(999, q.n), round(q.err, 2)]), span: l.flatMap((o) => [o.from, o.to]) };
};
export const shotOf = (s: Solved, t: number[], w: number, h: number, part: Trails): Shot => ({ ...sceneOf(s, t, w, h), sure: s.sure.map((v) => round(v, 2)), ...best(s, part, most(t[t.length - 1] - t[0])), up: upOf(s).map((v) => round(v, 5)) as V3 });

const opened = new WeakMap<Shot, Solved>();
/** A kept shot as the sums know it, so that a place can be looked up in it. */
export const solvedOf = (q: Shot): Solved => {
  let s = opened.get(q); if (s) return s;
  const poses = q.t.map((_, i) => { const [x, y, z, w] = q.cam.slice(i * 7, i * 7 + 4), t = q.cam.slice(i * 7 + 4, i * 7 + 7); return { r: [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], t }; });
  const points: Solved['points'] = []; for (let k = 0; k < q.points.length; k += 6) points.push({ p: q.points.slice(k, k + 4), n: q.points[k + 4], err: q.points[k + 5], seen: -1, ...(q.span ? { from: q.span[k / 3], to: q.span[k / 3 + 1] } : {}) });
  s = { kind: q.kind, f: q.lens, poses, sure: q.sure, points, err: q.left, whole: q.whole.map(([a, b]) => [q.t.findIndex((x) => x >= a - 1e-3), q.t.findIndex((x) => x >= b - 1e-3)]) }; opened.set(q, s); return s;
};

/** The trails of one stretch between two cuts. */
export const partOf = (T: Trails, a: number, b: number): Trails => ({ w: T.w, h: T.h, n: b - a, cuts: [], list: T.list.filter((t) => t.from < b && t.from + t.xy.length / 2 > a).map((t) => { const s = Math.max(0, a - t.from), e = Math.min(t.xy.length / 2, b - t.from); return { from: t.from + s - a, xy: t.xy.slice(s * 2, e * 2) }; }) });
export const SHORT = 12; // pictures; a shorter stretch is left alone
/** All stretches of a clip, worked out one after the other. `each` does the sums for one. */
export const fileOf = (T: Trails, t: number[], w: number, h: number, from: number, to: number, each: (part: Trails, done: number, share: number) => Solved): SceneFile => {
  const edges = [0, ...T.cuts, T.n], shots: Shot[] = [];
  for (let k = 0; k + 1 < edges.length; k++) { const a = edges[k], b = edges[k + 1]; if (b - a < SHORT) { shots.push({ kind: 'still', lens: 0.8, w, h, t: t.slice(a, b), cam: t.slice(a, b).flatMap(() => [0, 0, 0, 1, 0, 0, 0]), whole: [], left: 0, sure: new Array(b - a).fill(0), points: [], up: [0, -1, 0] }); continue; } const part = partOf(T, a, b); shots.push(shotOf(each(part, a / T.n, (b - a) / T.n), t.slice(a, b), w, h, part)); }
  return { v: 1, by: 2, w, h, from, to, shots };
};
