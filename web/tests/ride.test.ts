import { describe, expect, it } from 'vitest';
import type { Spot } from '../src/core/follow.ts';
import type { Body } from '../src/ai/track/lib/body-track.js';
import type { Box } from '../src/ai/track/lib/track-common.js';
import { Ride, boneAt, boneOf, skin } from '../src/ai/track/ride.ts';

/** A standing person seen from behind, moved by `x`, `y`, `k` times as large. The left hand (15, 19) can be moved on its own. */
const body = (x = 0, y = 0, k = 1, hand = 0, seen = 1): Body => {
  const at: Record<number, [number, number]> = { 0: [0, -80], 7: [-10, -78], 8: [10, -78], 11: [-30, -50], 12: [30, -50], 13: [-40, 0], 14: [40, 0], 15: [-45, 40], 16: [45, 40], 19: [-45, 50], 20: [45, 50], 23: [-18, 40], 24: [18, 40], 25: [-18, 90], 26: [18, 90], 27: [-18, 140], 28: [18, 140], 29: [-18, 145], 30: [18, 145], 31: [-18, 150], 32: [18, 150] };
  const points = new Float32Array(99), s = new Float32Array(33).fill(1); for (let i = 0; i < 33; i++) { const [a, b] = at[i] ?? [0, 0], m = i === 15 || i === 19 ? hand : 0; points[3 * i] = x + (a + m) * k; points[3 * i + 1] = y + b * k; } s[15] = s[19] = seen;
  return { score: 1, points, seen: s, size: 150 * k, roi: { cx: x, cy: y, size: 375 * k, angle: 0 } };
};
const TRUNK = 3, LEFT = 1, frame = (x: number, y: number, w: number, h = w): Box => [x - w / 2, y - h / 2, x + w / 2, y + h / 2];

describe('things marked on a person', () => {
  it('knows the bone under a mark, and that beside a person there is none', () => { const b = body(); expect(boneAt(b, 5, -10)?.n).toBe(TRUNK); expect(boneAt(b, -46, 46)?.n).toBe(LEFT); expect(boneAt(b, 0, -85)?.n).toBe(0); expect(boneAt(b, 160, 0)).toBeNull(); });
  it('carries a trunk along, larger as the person comes nearer, and is not upset by one wild answer', () => {
    const r = new Ride(TRUNK, boneOf(body(), TRUNK), frame(0, 0, 70, 90), 2); expect(r.whole).toBe(true);
    for (let i = 0; i <= 20; i += 2) r.put(i, boneOf(i === 10 ? body(400, 90) : body(i * 3, 0, 1 + i / 20), TRUNK));
    const { q } = r.spot(20)!; expect(q[0]).toBeCloseTo(60, 0); expect(Math.abs(q[2] - 140)).toBeLessThan(10); expect(Math.abs(r.spot(10)!.q[0] - 30)).toBeLessThan(4); expect(Math.abs(r.spot(7)!.q[0] - 21)).toBeLessThan(4); expect(r.spot(40)).toBeNull();
  });
  it('lets a frame around the whole trunk lean on shoulders and hips, but leaves a badge where it is', () => {
    const at = (box: Box, i: number) => { const r = new Ride(TRUNK, boneOf(body(), TRUNK), box, 1); for (let k = 0; k <= 30; k++) r.put(k, boneOf(body(), TRUNK)); return r.spot(i)!.q[1]; };
    expect(at(frame(0, -25, 70, 90), 0)).toBeCloseTo(-25, 1); expect(at(frame(0, -25, 70, 90), 30)).toBeCloseTo(-11.8, 1); expect(at(frame(10, -25, 20), 30)).toBeCloseTo(-25, 1); // its middle: -9.5
  });
  it('leaves a frame around the chest alone, and believes two looks at the end of a clip', () => {
    const long = boneOf(body(), TRUNK).long, r = new Ride(TRUNK, boneOf(body(), TRUNK), frame(0, -25, 70, long * 0.7), 1); for (let k = 0; k <= 30; k++) r.put(k, boneOf(body(), TRUNK)); expect(r.spot(30)!.q[1]).toBeCloseTo(-25, 1);
    r.put(40, boneOf(body(100, 0), TRUNK)); r.put(41, boneOf(body(200, 0), TRUNK)); expect(r.spot(40)!.q[0]).toBeCloseTo(100, 0); expect(r.spot(41)!.q[0]).toBeCloseTo(200, 0);
  });
  it('believes somebody who comes into the picture quickly, but not one wild answer', () => {
    const r = new Ride(TRUNK, boneOf(body(), TRUNK), frame(0, -25, 70, 90), 1); r.put(0, boneOf(body(), TRUNK)); for (let i = 20; i < 26; i++) r.put(i, boneOf(body(0, (26 - i) * 90), TRUNK)); expect(r.spot(20)).not.toBeNull(); expect(r.spot(25)).not.toBeNull();
    for (let i = 40; i < 50; i++) r.put(i, boneOf(body(i === 45 ? 300 : 0), TRUNK)); expect(r.spot(45)!.q[0]).toBeCloseTo(0, 0);
  });
  const run = (seen: (i: number) => number, thing: (i: number) => Spot | null) => { const r = new Ride(LEFT, boneOf(body(), LEFT), frame(-45, 45, 20), 1), l = new Map<number, Spot | null>(); expect(r.whole).toBe(false); for (let i = 0; i <= 40; i++) { r.put(i, boneOf(body(i, 0, 1, 0, seen(i)), LEFT)); l.set(i, thing(i)); } r.fill(l, 5); return l; };
  it('stands in for a lost outline while the bone shows, and only then', () => {
    const on = (i: number): Spot => [-43 + i, 47, 20, 20, 0], l = run((i) => (i > 24 && i < 30 ? 0.05 : 1), (i) => ((i > 8 && i < 16) || (i > 20 && i < 36) ? null : on(i)));
    for (const i of [9, 12, 15, 22, 34]) { expect(l.get(i)![0]).toBeCloseTo(-43 + i, 0); expect(l.get(i)![1]).toBeCloseTo(47, 0); } for (const i of [27, 28]) expect(l.get(i)).toBeNull();
  });
  it('leaves a thing alone that has left the hand, and does not guess on for long at the end', () => {
    const l = run(() => 1, (i) => (i < 10 ? [-45 + i, 45, 20, 20, 0] : i > 20 && i < 30 ? [200, 45, 20, 20, 0] : null)); expect(l.get(15)).toBeNull(); expect(l.get(35)).toBeNull();
    expect(run(() => 1, (i) => (i < 20 ? [-45 + i, 45, 20, 20, 0] : null)).get(30)).toBeNull(); expect(run(() => 1, (i) => (i < 37 ? [-45 + i, 45, 20, 20, 0] : null)).get(40)).not.toBeNull();
  });
  it('knows a hand by its place, its size and the colour of skin', () => {
    const b = body(), n = boneAt(b, 45, 46)!.n, of = (z: number) => new Ride(n, boneOf(b, n), [45 - z, 46 - z, 45 + z, 46 + z], 1).hand; expect(of(b.size * 0.1)).toBe(true); expect(of(b.size * 0.4)).toBe(false); expect(new Ride(3, boneOf(b, 3), [-5, 0, 5, 10], 1).hand).toBe(false);
    const all = (...c: number[]) => skin([...c, 255], () => true); for (const c of [[224, 172, 142], [150, 100, 78], [86, 56, 42], [60, 36, 26]]) expect(all(...c)).toBe(1); for (const c of [[24, 27, 46], [110, 112, 60], [240, 240, 238], [90, 92, 96]]) expect(all(...c)).toBe(0);
  });
});
