import { describe, expect, it } from 'vitest';
import { apart, middles } from '../src/ai/track/cut.ts';

const n = 64, box = (x0: number, y0: number, x1: number, y1: number, on = new Float32Array(n * n)) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) on[y * n + x] = 1; return on; };
describe('what an outline lacks beside the shape of a person', () => {
  it('an edge that lies one cell to the side is no difference', () => { expect([...apart(box(10, 10, 40, 40), box(11, 10, 41, 40), n, 2)].some((x) => x)).toBe(false); });
  it('a missing foot is one, and nothing else is', () => {
    const g = box(20, 45, 32, 57, box(10, 10, 40, 45)), on = apart(box(10, 10, 40, 45), g, n, 2); let foot = 0, else_ = 0; for (let i = 0; i < on.length; i++) if (on[i]) { const x = i % n, y = Math.floor(i / n); if (x >= 18 && x < 34 && y >= 43) foot++; else else_++; }
    expect(foot).toBeGreaterThan(100); expect(else_).toBe(0);
    const [m, ...more] = middles(on, n, 4); expect(more).toEqual([]); expect(Math.abs(m.x - 26)).toBeLessThan(2); expect(Math.abs(m.y - 51)).toBeLessThan(3); expect(m.far).toBeLessThan(12);
  });
  it('the largest patch comes first, and the middle lies on the patch', () => {
    const on = Uint8Array.from(box(2, 2, 6, 6, box(30, 30, 33, 60, box(30, 57, 60, 60)))), m = middles(on, n, 4); expect(m).toHaveLength(2); expect(on[m[0].y * n + m[0].x]).toBe(1); expect(m[1].x).toBeLessThan(6);
  });
});
