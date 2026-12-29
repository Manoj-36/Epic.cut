// A walk behind which somebody follows the camera: little ground stays in sight for a while and many corners stand on the walker. The measure of how far the
// camera goes must not get lost there, or everything put into the scene ends at that moment or shakes after it.
import { describe, expect, it } from 'vitest';
import { eye, mul3, solve, turnBy, type Pose } from '../src/ai/space/solve';
import { fileOf, solvedOf } from '../src/ai/space/keep';
import { seenAt } from '../src/ai/space/surface';
import { type Shot, sceneOf, slipped } from '../src/core/space';
import type { Trails } from '../src/ai/space/trails';
import { carried } from '../src/ui/space/place';
import type { Space } from '../src/core/model';

const W = 480, H = 854, F = 0.78;
const walk = (seed: number, { n = 240, body = 140, shake = 0.5, thin = 2, gone = [] as number[] } = {}) => {
  let s = seed; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, list: Trails['list'] = [];
  const cam = (i: number): Pose => { const r = mul3(turnBy(0.06 * Math.sin(i / 17), 0, 0), turnBy(0, -0.05 * Math.sin(i / 23 + seed), 0)), e = [0.06 * Math.sin(i / 9 + seed), -1.5 + 0.04 * Math.sin(i / 4.3), -0.045 * i]; return { r, t: [0, 1, 2].map((k) => -(r[k * 3] * e[0] + r[k * 3 + 1] * e[1] + r[k * 3 + 2] * e[2])) }; };
  const see = (i: number, p: number[]) => { const { r, t } = cam(i), z = r[6] * p[0] + r[7] * p[1] + r[8] * p[2] + t[2]; return z < 0.3 ? null : [W / 2 + (F * H * (r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + t[0])) / z, H / 2 + (F * H * (r[3] * p[0] + r[4] * p[1] + r[5] * p[2] + t[1])) / z]; };
  const add = (from: number, len: number, at: (i: number) => number[] | null) => { const xy: number[] = []; for (let i = from; i < Math.min(n, from + len); i++) { const q = at(i); if (!q || q[0] < 4 || q[1] < 4 || q[0] > W - 4 || q[1] > H - 4) break; const k = gone.includes(i) ? 30 : 1; xy.push(q[0] + (rnd() - 0.5) * 2 * shake * k, q[1] + (rnd() - 0.5) * 2 * shake * k); } if (xy.length >= 12) list.push({ from, xy }); };
  for (let i = 0; i < n; i += 6) for (let k = 0; k < (thin && i >= 90 && i < 150 ? thin : 10); k++) { rnd(); rnd(); rnd(); const d = 1.2 + rnd() * rnd() * 14, p = [(rnd() - 0.5) * d * 1.1, 0, -0.045 * i + d]; add(i, (20 + rnd() * 45) | 0, (j) => see(j, p)); }
  for (let i = 0; i < n; i += 30) for (let k = 0; k < 14; k++) { const p = [(rnd() - 0.5) * 600, -rnd() * 90, 800]; add(i, (40 + rnd() * 60) | 0, (j) => see(j, p)); }
  for (let k = 0; k < body; k++) { const f = (rnd() * n) | 0, b = [(rnd() - 0.5) * 0.5, -rnd() * 1.7, 2.6 + rnd() * 0.3], w = rnd() * 6; add(f, (15 + rnd() * 50) | 0, (j) => see(j, [b[0] + 0.02 * Math.sin(j / 5 + w), b[1] + 0.03 * Math.sin(j / 4 + w), b[2] - 0.045 * j])); }
  return { w: W, h: H, n, cuts: [], list } as Trails;
};
const paces = (poses: Pose[]) => { const l: number[] = []; for (let i = 15; i + 15 < poses.length; i += 15) l.push(Math.hypot(...[0, 1, 2].map((k) => eye(poses[i + 15])[k] - eye(poses[i])[k]))); return l; };
const T = walk(6 * 977), t = Array.from({ length: T.n }, (_, i) => i / 30), file = fileOf(T, t, 720, 1280, 0, 8, (part) => solve(part));

describe('the measure of a walk', { timeout: 30000 }, () => {
  it('stays the same all along, and places hold in one piece', () => { const q = file.shots[0], l = paces(solvedOf(q).poses); expect(q.kind).toBe('moves'); expect(Math.max(...l) / Math.min(...l)).toBeLessThan(5); expect(q.whole).toHaveLength(1); expect(q.whole[0][1] - q.whole[0][0]).toBeGreaterThan(7.3); expect(slipped(file)).toBe(false); });
  it('holds on together over a few pictures that are too shaken to be sure of', () => { const s = solve(walk(3 * 977, { thin: 0, body: 40, gone: [100, 101, 102, 103, 104] })), at = s.whole.find(([a, b]) => a <= 100 && b >= 104); expect(at).toBeTruthy(); const e = s.poses.map(eye), way = (i: number) => Math.hypot(...[0, 1, 2].map((k) => e[i + 1][k] - e[i][k])), usual = paces(s.poses)[2] / 15; for (let i = 97; i < 108; i++) expect(way(i)).toBeLessThan(usual * 6); });
  it('keeps small ways to a fine point, so that nothing moves in jumps', () => {
    const n = 90, poses: Pose[] = Array.from({ length: n }, (_, i) => ({ r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [-i * 2e-6, 0, 0] })), q: Shot = { ...sceneOf({ kind: 'moves', f: F, poses, whole: [[0, n - 1]], err: 0 }, t.slice(0, n), W, H), sure: new Array(n).fill(1), points: [], up: [0, -1, 0] }, s = solvedOf(q);
    for (let i = 1; i + 1 < n; i++) { const x = [i - 1, i, i + 1].map((k) => seenAt(s, k, [0, 0, 2e-4])![0] * 1280); expect(Math.abs(x[0] - 2 * x[1] + x[2])).toBeLessThan(0.2); }
  });
  it('knows an older scan that lost its measure, and takes what stands in it over to the new one as it looked', () => {
    // the scan as it was made before: from the middle on everything goes a thousandth of its way
    const old = structuredClone(file), q = old.shots[0], s = solvedOf(file.shots[0]); delete old.by; const e = s.poses.map(eye), mid = 130; s.poses.forEach(({ r }, i) => { if (i <= mid) return; const g = [0, 1, 2].map((k) => e[mid][k] + (e[i][k] - e[mid][k]) * 1e-3); q.cam.splice(i * 7 + 4, 3, ...[0, 1, 2].map((k) => -(r[k * 3] * g[0] + r[k * 3 + 1] * g[1] + r[k * 3 + 2] * g[2]))); });
    expect(slipped(old)).toBe(true); expect(slipped({ ...old, by: 2 })).toBe(false); // a new scan is never asked for twice
    const double = structuredClone(old), d = double.shots[0]; d.cam = d.cam.map((v, i) => (i % 7 > 3 ? v * 2.5 : v)); d.points = d.points.map((v, i) => (i % 6 < 3 ? v * 2.5 : v)); d.whole = [[0, 4.2]];
    const i = 60, a = solvedOf(d), b = solvedOf(file.shots[0]), eyeA = eye(a.poses[i]), from: Space = { scene: 'old', shot: 0, t: i / 30, at: [eyeA[0] + 0.1, eyeA[1] + 1, eyeA[2] + 4], turn: [0, 0, 0, 1], size: 1, stand: 'wall', hold: [0, 0, 0] };
    const to = carried(double, file, from, 'new')!; expect(to.scene).toBe('new'); expect(to.hold).toBeUndefined(); const was = seenAt(a, i, from.at)!, now = seenAt(b, i, to.at)!; expect(Math.hypot(was[0] - now[0], was[1] - now[1])).toBeLessThan(0.002); expect(to.size).toBeCloseTo(0.4, 1);
  });
});
