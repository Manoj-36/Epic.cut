// A small, self-made version of the accuracy test in docs/study-accuracy.md: scenes and edits drawn in code.
import { groundOf } from '../src/engine/cards.ts';
import { describe, expect, it } from 'vitest';
import { D, S, type Feat, barsOf, feat, findShots, gradeOf, gradePixel, motionOf, nearestLook, wordsOf } from '../src/engine/shots.ts';
import { lookOf } from '../src/core/catalog.ts';
import { ZERO_ADJUST } from '../src/core/model.ts';

type Pic = (x: number, y: number) => [number, number, number]; // x and y from 0 to 1
const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
/** A made-up scene: soft shapes in its own colours. */
const scene = (n: number): Pic => { const c = [0, 1, 2, 3, 4, 5].map((k) => 30 + 200 * hash(n * 7.7, k * 3.1)); return (x, y) => { const v = 0.6 * noise(x * 5 + n * 9, y * 5) + 0.4 * noise(x * 13, y * 13 + n * 5), k = v > 0.5 ? 1 : 0, m = 0.55 + v * 0.8; return [c[k * 3] * m, c[k * 3 + 1] * m, c[k * 3 + 2] * m]; }; };
const FPS = 30;
const draw = (p: Pic) => { const d = new Uint8ClampedArray(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const [r, g, b] = p((x + 0.5) / S, (y + 0.5) / S), i = (y * S + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; } return d; };
const zoomed = (p: Pic, z: number, dx = 0, dy = 0): Pic => (x, y) => p((x - 0.5) / z + 0.5 - dx, (y - 0.5) / z + 0.5 - dy);
const mixed = (a: Pic, b: Pic, k: number): Pic => (x, y) => { const p = a(x, y), q = b(x, y); return [0, 1, 2].map((i) => p[i] * (1 - k) + q[i] * k) as [number, number, number]; };
const JOIN: Record<string, (a: Pic, b: Pic, k: number) => Pic> = {
  mix: mixed, black: (a, b, k) => (x, y) => (k < 0.5 ? a : b)(x, y).map((v) => v * Math.abs(1 - 2 * k)) as [number, number, number],
  wipeR: (a, b, k) => (x, y) => (x < k ? b : a)(x, y), slideL: (a, b, k) => (x, y) => (x < 1 - k ? a(x + k, y) : b(x - 1 + k, y)), slideU: (a, b, k) => (x, y) => (y < 1 - k ? a(x, y + k) : b(x, y - 1 + k)),
};
/** Joins scenes with the given changes; '' is a plain cut. Every shot drifts a little, like real footage. */
const film = (joins: string[], secs = 1.6, len = 0.5) => {
  const f: Feat[] = [], truth: { t: number; id: string }[] = []; let i = 0;
  const shot = (n: number, k: number) => zoomed(scene(n), 1 + 0.02 * k, 0.012 * k);
  for (let n = 0; n <= joins.length; n++) {
    for (let k = 0; k < secs * FPS; k++) f.push(feat(draw(shot(n, k / FPS)), i++ / FPS));
    if (n < joins.length) { const m = joins[n] ? Math.round(len * FPS) : 0; truth.push({ t: (i + m / 2) / FPS, id: joins[n] }); for (let k = 0; k < m; k++) f.push(feat(draw(JOIN[joins[n]](shot(n, secs), shot(n + 1, 0), (k + 1) / (m + 1))), i++ / FPS)); }
  }
  return { f, truth };
};

describe('finding cuts', () => {
  it('finds plain cuts to the frame and nothing else', () => {
    const { f, truth } = film(Array(9).fill('')), got = findShots(f);
    expect(got.map((c) => c.id)).toEqual(truth.map(() => '')); got.forEach((c, i) => expect(Math.abs(c.at - truth[i].t)).toBeLessThan(1.01 / FPS));
  });
  it('finds and names gradual changes', () => {
    const { f, truth } = film(['mix', 'wipeR', '', 'slideL', 'black', 'slideU', 'mix']), got = findShots(f);
    expect(got.map((c) => c.id)).toEqual(truth.map((t) => t.id)); got.forEach((c, i) => expect(Math.abs(c.at - truth[i].t)).toBeLessThan(0.12));
  }, 30000);
  it('does not take a flash or a fast pan for a cut', () => {
    const p = scene(3), f = Array.from({ length: 90 }, (_, i) => { const lit = i === 40 || i === 41 ? 150 : i === 42 ? 60 : 0, q = zoomed(p, 1.6, i > 60 && i < 75 ? (i - 60) * 0.02 : i >= 75 ? 0.28 : 0); return feat(draw((x, y) => q(x, y).map((v) => v + lit) as [number, number, number]), i / FPS); });
    expect(findShots(f)).toEqual([]); expect(motionOf(f, 0, 1.9).flashes.length).toBe(1);
  });
});
describe('inside a shot', () => {
  const run = (g: (i: number) => Pic, n = 45) => motionOf(Array.from({ length: n }, (_, i) => feat(draw(g(i)), i / FPS)), 0, 9);
  it('measures zooms and pans', () => {
    expect(run((i) => zoomed(scene(2), 1.2 * (1 + 0.25 * (i / 44)))).zoom).toBeCloseTo(1.25, 1); expect(run((i) => zoomed(scene(2), 1.25 - 0.2 * (i / 44))).zoom).toBeCloseTo(0.84, 1);
    const m = run((i) => zoomed(scene(5), 1.5, (0.15 * i) / 44 / 1.5)); expect(m.dx).toBeCloseTo(0.15, 1); expect(Math.abs(m.dy)).toBeLessThan(0.03);
  });
  it('tells shaking from standing still', () => { expect(run((i) => zoomed(scene(4), 1.3, 0.012 * Math.sin(i * 2.1), 0.012 * Math.cos(i * 1.7))).shaky).toBe(true); const q = run(() => scene(4)); expect(q.shaky).toBe(false); expect(q.still).toBe(true); });
});
describe('things laid over', () => {
  const grey = (p: Pic) => { const g = new Uint8Array(D * D); for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) { const [r, gg, b] = p((x + 0.5) / D, (y + 0.5) / D); g[y * D + x] = Math.max(0, Math.min(255, r * 0.21 + gg * 0.72 + b * 0.07)); } return g; };
  it('finds black bars', () => { const ds = [1, 2, 3, 4].map((n) => grey((x, y) => (y < 0.125 || y > 0.875 ? [0, 0, 0] : scene(n)(x, y)))); const b = barsOf(ds); expect(b.kind).toBe('color'); expect(b.top).toBeCloseTo(0.125, 1); expect(barsOf([1, 2, 3, 4].map((n) => grey(scene(n)))).kind).toBe('none'); });
  it('finds words by when and where they show', () => {
    const letters = (p: Pic): Pic => (x, y) => (y > 0.76 && y < 0.84 && x > 0.25 && x < 0.75 && (x * 40) % 2 < 1.1 ? [250, 250, 250] : y > 0.75 && y < 0.85 && x > 0.24 && x < 0.76 ? [10, 10, 10] : p(x, y));
    const ds = Array.from({ length: 30 }, (_, i) => { const p = zoomed(scene(6), 1 + i * 0.01); return { t: i * 0.2, g: grey(i >= 8 && i < 20 ? letters(p) : p) }; }), w = wordsOf(ds, []);
    expect(w.length).toBe(1); expect(w[0].start).toBeCloseTo(1.5, 0); expect(w[0].end).toBeCloseTo(3.9, 0); expect(w[0].y).toBeCloseTo(0.8, 1);
  });
  it('names a strong look and leaves plain footage alone', () => {
    const px = (id: string) => { const o: number[] = []; for (let n = 0; n < 8; n++) for (let i = 0; i < 80; i++) { const c = [0.62, 0.5, 0.42].map((v, k) => Math.min(1, Math.max(0.02, v * (0.15 + 1.5 * hash(n, i)) + (hash(i, n + k * 3) - 0.5) * 0.22))) as [number, number, number]; o.push(...gradePixel(c, lookOf(ZERO_ADJUST, id, 1)).map((v) => v * 255)); } return [o]; };
    expect(nearestLook(gradeOf(px('ink'))).filter).toMatch(/ink|charcoal|platinum|noir/); expect(nearestLook(gradeOf(px('mist'))).filter).toMatch(/mist|platinum|charcoal/);
  });
});

describe('coloured cards', () => {
  const z = { cols: 24, rows: 18 }, cell = (f: (x: number, y: number) => [number, number, number]) => { const hue = new Uint8Array(24 * 18 * 3); for (let y = 0; y < 18; y++) for (let x = 0; x < 24; x++) hue.set(f(x, y), (y * 24 + x) * 3); return { hue }; };
  it('are found under a rough grain and behind words', () => {
    expect(groundOf(cell((x, y) => [220 + ((x * 7 + y * 5) % 20), 20 + ((x + y) % 14), 18]), z, [])!.c[0]).toBeGreaterThan(215);
    const words = [{ x: 0.5, y: 0.5, w: 0.5, h: 0.2 }], on = cell((x, y) => (Math.abs(x - 11.5) < 6 && Math.abs(y - 8.5) < 2 ? [250, 250, 250] : [0, 0, 0])); expect(groundOf(on, z, words)!.c).toEqual([0, 0, 0]); expect(groundOf(on, z, [])).toBeNull();
  });
  it('are not a dim room, a drawing on paper or a sky', () => {
    expect(groundOf(cell((x, y) => (x > 9 && x < 15 && y > 6 ? [90, 80, 40] : [8, 12, 10])), z, [])).toBeNull();
    expect(groundOf(cell((x, y) => (Math.hypot(x - 12, y - 10) < 3 ? [60, 60, 60] : [238, 236, 235])), z, [])).toBeNull();
    expect(groundOf(cell((_, y) => [40 + y * 8, 90 + y * 7, 200]), z, [])).toBeNull();
  });
});
