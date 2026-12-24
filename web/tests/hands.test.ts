// Which pieces are the same hand, when to believe the body model, and how a drawn frame goes along with an outline.
import { describe, expect, it } from 'vitest';
import { type Hand, type HandTracker, HandShot, boxOf } from '../src/ai/track/hands.ts';
import { carried, shapeOf } from '../src/ai/track/thing.ts';
import { type Found, choose, pathOf, pickSide } from '../src/core/follow.ts';

/** A hand with its fingers up, 100 long, its wrist at x, y. */
const points = (x: number, y: number) => { const p = new Float32Array(63); for (let f = 0; f < 5; f++) for (let j = 0; j < 4; j++) { const i = 1 + f * 4 + j; p[3 * i] = x + (f - 2) * 15; p[3 * i + 1] = y - 40 - j * 20; } p[0] = x; p[1] = y; return p; };
const hand = (id: number, x: number, right: number): Hand => ({ id, points: points(x, 500), score: 0.9, right, roi: { cx: x, cy: 450, size: 200, angle: 0 }, size: 100 });
const run = async (n: number, at: (i: number) => Hand[]) => { let i = 0; const t = { cut() {}, next: async () => at(i) } as unknown as HandTracker, s = new HandShot(t, async () => [], n); for (; i < n; i++) await s.see({ data: new Uint8ClampedArray(4), width: 1, height: 1 }, i, 1 / 30); return s.done(); };

describe('hands', () => {
  it('a hand that leaves and comes back is one line, and sides stay when hands cross', async () => {
    const l = await run(60, (i) => [...(i < 20 || i > 40 ? [hand(i < 20 ? 1 : 3, 100 + i * 8, 0.1)] : []), hand(2, 600 - i * 8, 0.9)]); expect(l.map((q) => q.side)).toEqual(['left', 'right']);
    expect(l[0].parts.hand[10]![0]).toBeCloseTo(180, 0); expect(l[0].parts.hand[30]).toBeNull(); expect(l[0].parts.index[50]![0]).toBeCloseTo(485, 0); expect(l[1].parts.hand.every(Boolean)).toBe(true);
  });
  it('one wrong answer about the side does not swap the hands', async () => { const l = await run(30, (i) => [hand(1, 100, i % 5 ? 0.1 : 0.9), hand(2, 500, i % 5 ? 0.9 : 0.1)]); expect(l.find((q) => q.side === 'left')!.parts.hand[15]![0]).toBeCloseTo(100, 0); });
  it('two people have four hands', async () => { const l = await run(20, () => [hand(1, 100, 0.1), hand(2, 400, 0.9), hand(3, 700, 0.1), hand(4, 1000, 0.9)]); expect(l.length).toBe(4); });
  it('the middle hardly moves when one finger is bent, and the frame covers every point', () => { const p = points(100, 500), q = p.slice(); q[3 * 8 + 1] += 60; expect(Math.abs(boxOf(p)[1] - boxOf(q)[1])).toBeLessThan(4); const [, y, , h] = boxOf(p); expect(y - h / 2).toBeLessThanOrEqual(400.01); });
  it('the other hand is chosen from the same run, also after a cut', () => {
    const s = (x: number) => ({ hand: Array.from({ length: 5 }, () => [x, 0, 10, 10, 0] as [number, number, number, number, number]) }), f: Found = { what: 'hands', t: [...Array(10).keys()], shots: [0, 5], people: [{ shot: 0, from: 0, side: 'left', parts: s(1) }, { shot: 0, from: 0, side: 'right', parts: s(2) }, { shot: 1, from: 5, side: 'right', parts: s(3) }, { shot: 1, from: 5, side: 'left', parts: s(4) }] };
    const x = (k: 'left' | 'right') => pathOf(f, pickSide(f, k), 'hand').s.map((q) => q![0]); expect([x('left')[0], x('left')[9], x('right')[0], x('right')[9]]).toEqual([1, 4, 2, 3]);
    const c = choose(f, [{ t: 1, box: [-3, -5, 6, 5] }]); expect(c.unsure).toEqual([]);
  });
});
describe('an object by its outline', () => {
  const bar = (n: number, x0: number, y0: number, w: number, h: number) => { const v = new Float32Array(n * n); for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) v[y * n + x] = 1; return shapeOf({ rect: [0, 0, n, n], n, v })!; };
  it('the drawn frame moves and grows with it', () => { const q = carried([10, 10, 30, 30], bar(100, 10, 10, 20, 20), bar(100, 40, 50, 40, 40), 0); expect(q.map(Math.round)).toEqual([60, 70, 40, 40, 0]); });
  it('knows the direction of something long', () => { const a = bar(100, 10, 48, 80, 4); expect(a.long).toBeGreaterThan(5); expect(Math.abs(a.way)).toBeLessThan(0.01); expect(bar(100, 48, 10, 4, 80).way).toBeCloseTo(Math.PI / 2, 2); });
});
