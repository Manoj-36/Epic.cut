import { describe, expect, it } from 'vitest';
import { TIGHT, type Bounds, type Grid, alike, at, boundsOf, overlap, resample, roomIn, spread, trim, windowFor } from '../src/ai/track/crop.ts';
import { around, carry, flow, greyOf, steps } from '../src/ai/track/flow.ts';
import { shares, tidy } from '../src/ai/track/tidy.ts';
const N = 64, make = (f: (x: number, y: number) => number, n = N) => Float32Array.from({ length: n * n }, (_, i) => f(i % n, (i / n) | 0));
const box = (x: number, y: number, a: number, b: number, c: number, d: number) => x >= a && y >= b && x < c && y < d;
describe('where to look', () => {
  it('a tight window is narrow for a person who stands, wide for one who lies, and has room to every side', () => {
    for (const b of [[500, 400, 620, 800], [100, 900, 700, 1040], [300, 300, 460, 460]] as Bounds[]) {
      const [x, y, w, h] = windowFor(b, 1080, 1920, 0, TIGHT), long = Math.max(b[2] - b[0], b[3] - b[1]), tall = b[3] - b[1] > b[2] - b[0]; expect(Math.max(w, h)).toBeCloseTo(long * 1.4); expect(Math.max(w, h) / Math.min(w, h)).toBeLessThanOrEqual(2.001); if (w !== h) expect(h > w).toBe(tall);
      expect(Math.min(b[0] - x, b[1] - y, x + w - b[2], y + h - b[3])).toBeGreaterThan(long * 0.12); expect(roomIn([x, y, w, h], b, 1080, 1920, 0.1, 0, TIGHT.loose)).toBe(true);
    }
  });
  it('a window drawn in advance counts only where it is nearly the one drawn now', () => {
    expect(alike([100, 100, 400, 400], [110, 92, 400, 400])).toBe(true); expect(alike([100, 100, 400, 400], [125, 100, 400, 400])).toBe(false);
    expect(alike([100, 100, 440, 440], [100, 100, 400, 400])).toBe(false); // another size
  });
  it('a window around the object that jumps only when it must', () => {
    const r = windowFor([100, 200, 200, 600], 1080, 1920); expect(r).toEqual([0, 80, 640, 640]); expect(windowFor([200, 300, 500, 1100], 720, 1280)).toEqual([0, 0, 720, 1280]); expect(windowFor([0, 0, 20, 20], 720, 1280)).toEqual([0, 0, 128, 128]);
    expect(roomIn(r, [100, 200, 200, 600], 1080, 1920)).toBe(true); expect(roomIn(r, [0, 200, 100, 600], 1080, 1920)).toBe(true); // the picture's own rim
    expect(roomIn(r, [600, 200, 700, 600], 1080, 1920)).toBe(false); expect(roomIn(r, [300, 200, 340, 420], 1080, 1920)).toBe(false); expect(roomIn(r, [300, 200, 340, 420], 1080, 1920, 0.1, 400)).toBe(true);
  });
  it('grids move between rectangles and back', () => {
    const g: Grid = { rect: [10, 20, 128, 128], n: N, v: make((x, y) => (box(x, y, 20, 10, 40, 50) ? 1 : 0)) }; expect(boundsOf(g)).toEqual([50, 40, 90, 120]); expect(at(g, 70, 80)).toBe(1); expect(at(g, 0, 0)).toBe(0);
    const p = trim(g); expect([p.w, p.h]).toEqual([22, 42]); expect(p.rect).toEqual([48, 38, 44, 84]); expect(overlap(g, spread(p, [30, 20, 128, 128], N))).toBeGreaterThan(0.99); expect(overlap(g, resample(g, [0, 0, 160, 160], 96))).toBeGreaterThan(0.93);
    expect(trim({ ...g, v: make(() => 0) }).cells.length).toBe(1);
  });
});
describe('clean-up', () => {
  const body = (x: number, y: number) => box(x, y, 24, 10, 40, 54);
  it('leaves the gap between arm and body, closes specks', () => {
    const arm = (x: number, y: number) => box(x, y, 40, 14, 52, 18) || box(x, y, 48, 14, 52, 40) || box(x, y, 40, 36, 52, 40), s = make((x, y) => (body(x, y) || arm(x, y) ? (x === 30 && y === 30 ? -1 : 6) : -8)); tidy(s, N);
    expect(s[25 * N + 44]).toBeLessThan(0); expect(s[30 * N + 30]).toBeGreaterThan(0);
  });
  it('drops a patch far away, keeps one close by, one that was there before and one that was tapped', () => {
    const at2 = (x: number, y: number) => body(x, y) || box(x, y, 42, 20, 46, 24) || box(x, y, 58, 50, 63, 56), one = () => make((x, y) => (at2(x, y) ? 6 : -8));
    let s = tidy(one(), N); expect(s[22 * N + 44]).toBeGreaterThan(0); expect(s[52 * N + 60]).toBeLessThan(0);
    s = tidy(one(), N, { taps: [[60, 52]] }); expect(s[52 * N + 60]).toBeGreaterThan(0);
    s = tidy(one(), N, { before: { rect: [0, 0, N, N], n: N, v: shares(one()) }, here: [0, 0, N, N] }); expect(s[52 * N + 60]).toBeGreaterThan(0);
  });
});
describe('carrying an outline along', () => {
  it('an arm that swings over a busy ground', () => {
    const n = 192, noise = (x: number, y: number) => { const f = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, i = Math.floor(x / 5), j = Math.floor(y / 5), u = x / 5 - i, v = y / 5 - j; return (f(i, j) * (1 - u) + f(i + 1, j) * u) * (1 - v) + (f(i, j + 1) * (1 - u) + f(i + 1, j + 1) * u) * v; };
    const scene = (a: number) => { const px = new Uint8ClampedArray(n * n * 4), m = new Float32Array(n * n), c = Math.cos(a), s = Math.sin(a); for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { const X = x - 90, Y = y - 60, u = X * c + Y * s, v = -X * s + Y * c, d = Math.max(Math.abs(v) - 6, Math.abs(u - 35) - 35), k = Math.max(0, Math.min(1, 0.5 - d)); m[i] = k; const g = 60 + 150 * noise(x, y), o = 30 + 50 * noise(u + 200, v + 100); px[4 * i] = px[4 * i + 1] = px[4 * i + 2] = g * (1 - k) + o * k; } return { g: steps(greyOf(px, n)), m }; };
    const A = scene(0.2), K = scene(0.32), w = around([A.m], n, 16), t0 = performance.now(), f = flow(K.g, A.g, w), ms = performance.now() - t0, got = carry(A.m, f);
    const iou = (p: Float32Array, q: Float32Array) => { let a = 0, b = 0; for (let i = 0; i < p.length; i++) { a += Math.min(p[i], q[i]); b += Math.max(p[i], q[i]); } return a / b; };
    console.log('stays', iou(A.m, K.m).toFixed(3), 'carried', iou(got, K.m).toFixed(3), 'ms', ms.toFixed(1)); expect(iou(got, K.m)).toBeGreaterThan(0.85); expect(iou(got, K.m)).toBeGreaterThan(iou(A.m, K.m) + 0.1);
  });
});
