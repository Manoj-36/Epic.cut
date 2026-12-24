import { describe, expect, it } from 'vitest';
import { solve, turnBy, mul3, type Pose } from '../src/ai/space/solve';
import { seenAt, under } from '../src/ai/space/surface';
import { onPicture, sceneOf, standOn } from '../src/core/space';
import type { Trails } from '../src/ai/space/trails';

const W = 480, H = 854, F = 0.9;
/** Points in space seen by a known camera, with a tremble in every place, some that walk about, and cameras given in our own way of writing. */
const made = (n: number, at: (i: number) => Pose, points: number[][], shake = 0.25, wrong = 0): Trails => {
  let s = 5; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, list: Trails['list'] = [];
  points.forEach((p, k) => { const bad = k < points.length * wrong, dx = rnd() * 3 - 1.5, dy = rnd() * 3 - 1.5; let run: Trails['list'][0] | null = null; for (let i = 0; i < n; i++) { const { r, t } = at(i), Z = r[6] * p[0] + r[7] * p[1] + r[8] * p[2] + t[2], x = ((F * (r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + t[0])) / Z) * H + W / 2 - 0.5 + (bad ? dx * i : 0), y = ((F * (r[3] * p[0] + r[4] * p[1] + r[5] * p[2] + t[1])) / Z) * H + H / 2 - 0.5 + (bad ? dy * i : 0); if (Z < 0.1 || x < 0 || y < 0 || x > W || y > H) { run = null; continue; } if (!run) list.push((run = { from: i, xy: [] })); run.xy.push(x + (rnd() - 0.5) * 2 * shake, y + (rnd() - 0.5) * 2 * shake); } });
  return { w: W, h: H, n, cuts: [], list };
};
const cam = (x: number, y: number, z: number, yaw: number, pitch = 0): Pose => { const r = mul3(turnBy(pitch, 0, 0), turnBy(0, -yaw, 0)); return { r, t: [0, 1, 2].map((i) => -(r[i * 3] * x + r[i * 3 + 1] * y + r[i * 3 + 2] * z)) }; };
let q = 9; const any = () => (q = (q * 48271) % 2147483647) / 2147483647;
const room = Array.from({ length: 260 }, () => [any() * 8 - 4, any() * 8 - 4, 3 + any() * 9]);
const wall = Array.from({ length: 220 }, () => { const x = any() * 8 - 4; return [x, any() * 8 - 4, 5 + x * 0.3]; });
/** Puts things on the first picture where a true point is and looks how far off they are in all others, in points of 720. */
const off = (T: Trails, at: (i: number) => Pose, points: number[][]) => { const s = solve(T), d: number[] = [], long = (p: number[], i: number) => { const { r, t } = at(i), Z = r[6] * p[0] + r[7] * p[1] + r[8] * p[2] + t[2]; return [(F * (r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + t[0])) / Z, (F * (r[3] * p[0] + r[4] * p[1] + r[5] * p[2] + t[1])) / Z]; }; for (const p of points.slice(-60)) { const a = long(p, 0); if (Math.abs(a[0]) > 0.26 || Math.abs(a[1]) > 0.48) continue; const u = under(s, 0, a[0], a[1]).p; for (let i = 0; i < T.n; i += 5) { const b = long(p, i), c = seenAt(s, i, u); if (Math.abs(b[0]) > 0.28 || Math.abs(b[1]) > 0.5) continue; d.push(c ? Math.hypot(b[0] - c[0], b[1] - c[1]) * H * 1.5 : 99); } } d.sort((x, y) => x - y); return { s, half: d[d.length >> 1], most: d[Math.floor(d.length * 0.9)] }; };

describe('camera from trails', { timeout: 20000 }, () => {
  it('finds a camera that walks along a wall, and what stands on the wall', () => { const at = (i: number) => cam(-0.6 + i * 0.02, 0.05 * Math.sin(i / 5), 0, 0.02 * Math.sin(i / 7)), r = off(made(60, at, wall), at, wall); expect(r.s.kind).toBe('moves'); expect(r.half).toBeLessThan(1); expect(r.most).toBeLessThan(3); });
  it('is not led astray when a sixth of the corners go their own way', () => { const at = (i: number) => cam(0.02 * i, 0.04 * Math.sin(i / 6), i * 0.02, 0.004 * i), T = made(60, at, [...wall, ...room.slice(0, 40)], 0.25, 0.16), r = off(T, at, [...wall].slice(60)); expect(r.s.kind).toBe('moves'); expect(r.most).toBeLessThan(4); });
  it('says that a camera only turns, and finds its lens', () => { const at = (i: number) => cam(0, 0, 0, i * 0.008, 0.05 * Math.sin(i / 9)), r = off(made(60, at, room), at, room); expect(r.s.kind).toBe('turns'); expect(r.s.f).toBeGreaterThan(0.82); expect(r.s.f).toBeLessThan(0.98); expect(r.most).toBeLessThan(2); });
  it('leaves a camera that stands still alone', () => { const at = () => cam(0, 0, 0, 0), r = off(made(50, at, room), at, room); expect(r.s.kind).toBe('still'); expect(r.most).toBeLessThan(1); });
  it('makes nothing up from too little', () => { const s = solve({ w: W, h: H, n: 30, cuts: [], list: [] }); expect(s.sure.every((v) => v === 0)).toBe(true); });
});

describe('a thing in the scene', () => {
  const poses = [cam(0, 0, 0, 0), cam(1, 0, 0.5, 0.3, 0.1)], s = sceneOf({ kind: 'moves', f: F, poses, whole: [[0, 1]], err: 0 }, [2, 3], W, H), at = (m: number[], a: number, b: number) => { const z = m[2] * a + m[5] * b + m[8]; return [(m[0] * a + m[3] * b + m[6]) / z, (m[1] * a + m[4] * b + m[7]) / z]; };
  it('lies in the picture where the camera sees it', () => { const th = standOn([0.4, 0.2, 5], [0, 0, -1], 2); for (const [k, t] of [[0, 2], [1, 3]]) { const { r, t: q } = poses[k], see = (p: number[]) => { const Z = r[6] * p[0] + r[7] * p[1] + r[8] * p[2] + q[2]; return [(F * H * (r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + q[0])) / Z / W + 0.5, (F * (r[3] * p[0] + r[4] * p[1] + r[5] * p[2] + q[1])) / Z + 0.5]; }, m = onPicture(s, th, t, 2)!; for (const [a, b, p] of [[0.5, 0.5, [0.4, 0.2, 5]], [0, 0, [-0.6, -0.3, 5]], [1, 1, [1.4, 0.7, 5]]] as [number, number, number[]][]) { const x = at(m, a, b), y = see(p); expect(x[0]).toBeCloseTo(y[0], 4); expect(x[1]).toBeCloseTo(y[1], 4); } } });
  it('reads upright on the ground and is gone where places do not hold', () => { const m = onPicture(s, standOn([0, 1.5, 5], [0, -1, 0], 2), 2, 2)!, tl = at(m, 0, 0), tr = at(m, 1, 0), bl = at(m, 0, 1), br = at(m, 1, 1); expect(tl[0]).toBeLessThan(tr[0]); expect(tl[1]).toBeLessThan(bl[1]); expect(br[0] - bl[0]).toBeGreaterThan(tr[0] - tl[0]); expect(onPicture(s, standOn([0, 0, 5], [0, 0, -1], 1), 9, 1)).toBeNull(); });
});
