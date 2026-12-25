import { describe, expect, it } from 'vitest';
import { type Bar, type Look, type Pic, bars, lane, strip, wayOf } from '../src/ai/track/bar.ts';
import { calm, filled, freeEnd, gripped, guide, handAt, heldBy, heldEnd, holdOf, look, onward, pieces, place, spotsOf, stickAt, tipAt } from '../src/ai/track/stick.ts';

const W = 240, H = 426;
/** Speckled ground, the same in every picture but shifted, with a pole on it whose ends are known. An arm lies across a piece of it when `arm` says so. */
const ground = (() => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, g = new Float32Array(400 * 600); for (let i = 0; i < g.length; i++) g[i] = r(); const b = new Float32Array(g.length); for (let y = 2; y < 598; y++) for (let x = 2; x < 398; x++) { let m = 0; for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) m += g[(y + j) * 400 + x + k]; b[y * 400 + x] = m / 9; } return b; })();
const draw = (n: number, pole: [number, number, number, number] | null, arm = false): Pic => {
  const d = new Uint8ClampedArray(W * H * 4), L = pole ? Math.hypot(pole[2] - pole[0], pole[3] - pole[1]) : 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const g = ground[(y + 20 + (n % 40)) * 400 + x + 20 + ((n * 2) % 90)], i = (y * W + x) * 4; let c = [90 + g * 120, 100 + g * 110, 50 + g * 60];
    if (pole) { const ux = (pole[2] - pole[0]) / L, uy = (pole[3] - pole[1]) / L, a = (x - pole[0]) * ux + (y - pole[1]) * uy, s = Math.abs((y - pole[1]) * ux - (x - pole[0]) * uy); if (a >= 0 && a <= L && s < 2.6) { const u = Math.min(1, 2.6 - s); c = c.map((v, k) => v + ([64, 44, 30][k] - v) * u); } }
    if (arm && pole && Math.abs(y - (pole[1] + 45)) < 14 && x < W * 0.8) c = [28, 30, 44];
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  }
  return { w: W, h: H, d };
};
const swing = (n: number): [number, number, number, number] => { const a = 1.45 + Math.sin(n / 14) * 0.3, x = 120 + Math.sin(n / 21) * 40, y = 95 + Math.sin(n / 9) * 6; return [x, y, x + Math.cos(a) * 190, y + Math.sin(a) * 190]; };
const off = (b: Bar, p: number[]) => Math.max(Math.hypot(b.x1 - p[2], b.y1 - p[3]), Math.abs((b.y0 - p[1]) * (p[2] - p[0]) - (b.x0 - p[0]) * (p[3] - p[1])) / 190);

describe('long thin things', () => {
  it('finds a pole as the best line, also behind an arm, and nothing like it without one', { timeout: 120000 }, () => {
    for (const n of [0, 20, 47]) for (const arm of [false, true]) { const b = bars(draw(n, swing(n), arm), { thick: 5, long: 90 })[0], p = swing(n), way = Math.abs(Math.atan2(b.y1 - b.y0, b.x1 - b.x0) - Math.atan2(p[3] - p[1], p[2] - p[0])) % Math.PI; expect(Math.min(way, Math.PI - way)).toBeLessThan(0.06); expect(b.score).toBeGreaterThan(80); }
    expect(bars(draw(3, null), { thick: 5, long: 90 })[0]?.score ?? 0).toBeLessThan(60);
  });
  it('follows it through a clip, is quiet while it is away, and finds it again', { timeout: 120000 }, () => {
    const away = (n: number) => n >= 60 && n < 102, pic = (n: number) => draw(n, away(n) ? null : swing(n), n > 24 && n < 48), p0 = swing(0), first = stickAt(pic(0), [p0[0] + 3, p0[1] + 6], [p0[2] - 2, p0[3] - 8])!; expect(first).toBeTruthy();
    const looks: Look[] = [{ i: 0, bars: [first] }]; for (let n = 3; n <= 150; n += 3) looks.push(look(pic(n), first, n));
    const g = guide(first, looks, W, 1 / 30), got: (Bar | null)[] = []; for (let n = 0; n <= 150; n += 5) { const w = g(n); got.push(w && place(pic(n), w, first.thick)); }
    const l = calm(got, 1); let bad = 0, false_ = 0; l.forEach((b, k) => { const n = k * 5; if (away(n)) { if (b) false_++; } else if (!b || off(b, swing(n)) > 9) bad++; });
    expect(false_).toBeLessThanOrEqual(1); expect(bad).toBeLessThanOrEqual(2);
    const s = spotsOf(l, first, 1, [100, 80, 140, 300]); expect(s.lower[0]![1]).toBeGreaterThan(s.upper[0]![1]); expect(s.object[0]!.slice(2, 4)).toEqual([40, 220]);
  });
  it('fills a stretch with the short piece that stays in the hand, and leaves it empty when there is none', { timeout: 120000 }, () => {
    const p0 = swing(0), first: Bar = { x0: p0[0], y0: p0[1], x1: p0[2], y1: p0[3], thick: 5, full: 1, score: 150, mean: [70, 50, 35] }, hand = (n: number) => { const p = swing(n); return { x: p[0] + (p[2] - p[0]) * 0.1, y: p[1] + (p[3] - p[1]) * 0.1, size: 170 }; };
    const short = (n: number): [number, number, number, number] => { const p = swing(n); return [p[0], p[1], p[0] + (p[2] - p[0]) * 0.45, p[1] + (p[3] - p[1]) * 0.45]; }, way = (there: boolean) => filled(first, () => null, Array.from({ length: 9 }, (_, k) => ({ i: k * 3, p: pieces(draw(k * 3, there ? short(k * 3) : null), [hand(k * 3)]) })), 1 / 30);
    const got = way(true), none = way(false); let seen = 0, wrong = 0; for (let k = 0; k < 9; k++) { const w = got(k * 3), p = swing(k * 3); if (w) seen++; if (w && Math.abs(Math.atan2(w.at.y1 - w.at.y0, w.at.x1 - w.at.x0) - Math.atan2(p[3] - p[1], p[2] - p[0])) > 0.12) wrong++; if (none(k * 3)) wrong++; }
    expect(seen).toBeGreaterThanOrEqual(7); expect(wrong).toBeLessThanOrEqual(1);
  });
  it('finds the end above the hand that holds it, and does not go on without a hand', { timeout: 120000 }, () => {
    // An arm covers it from 31 to 59 below its top; what is found begins under the arm.
    const run = (hand: boolean) => { const l = Array.from({ length: 16 }, (_, n) => { const p = swing(n * 2), u = [Math.cos(Math.atan2(p[3] - p[1], p[2] - p[0])), Math.sin(Math.atan2(p[3] - p[1], p[2] - p[0]))], b: Bar = { x0: p[0] + u[0] * 64, y0: p[1] + u[1] * 64, x1: p[2], y1: p[3], thick: 5, full: 1, score: 100, mean: [64, 44, 30] }, s = strip(draw(n * 2, p, true), b, false); return { s, hold: hand ? holdOf(s, 126, [{ x: p[0] + u[0] * 40, y: p[1] + u[1] * 40, size: 200 }]) : null }; }); return heldEnd(l, 1 / 15).map((e, n) => Math.hypot(e![0] - swing(n * 2)[0], e![1] - swing(n * 2)[1])); };
    expect(run(true).filter((d) => d > 8).length).toBeLessThanOrEqual(1); expect(Math.min(...run(false))).toBeGreaterThan(55);
  });
  it('chooses the free end through all pictures: one that shade cut short, or grass made longer, does not count', { timeout: 120000 }, () => {
    const l = Array.from({ length: 16 }, (_, n) => { const p = swing(n * 2), a = Math.atan2(p[3] - p[1], p[2] - p[0]), k = n === 5 ? -40 : n === 9 ? 24 : 0, b: Bar = { x0: p[0], y0: p[1], x1: p[2] + Math.cos(a) * k, y1: p[3] + Math.sin(a) * k, thick: 5, full: 1, score: 100, mean: [64, 44, 30] }; return lane(draw(n * 2, p), b, true); });
    expect(freeEnd(l, 1 / 15).filter((e, n) => Math.hypot(e![0] - swing(n * 2)[2], e![1] - swing(n * 2)[3]) > 12).length).toBeLessThanOrEqual(1);
  });
  it('learns what the ground looks like: found much too long in every picture, it is still cut at its end', { timeout: 120000 }, () => {
    const l = Array.from({ length: 16 }, (_, n) => { const p = swing(n * 2), a = Math.atan2(p[3] - p[1], p[2] - p[0]), b: Bar = { x0: p[0], y0: p[1], x1: p[2] + Math.cos(a) * 50, y1: p[3] + Math.sin(a) * 50, thick: 5, full: 1, score: 100, mean: [64, 44, 30] }; return lane(draw(n * 2, p), b, true); });
    expect(freeEnd(l, 1 / 15).filter((e, n) => Math.hypot(e![0] - swing(n * 2)[2], e![1] - swing(n * 2)[3]) > 12).length).toBeLessThanOrEqual(1);
  });
  it('a tap on an end finds the pole, also past the hand, and a tap elsewhere does not', { timeout: 120000 }, () => {
    const p = swing(6), pic = draw(6, p), held = draw(6, p, true); const low = tipAt(pic, p[2], p[3]), top = tipAt(held, p[0], p[1]);
    expect(low && Math.max(low.last ? low.bar.y1 : low.bar.y0)).toBeGreaterThan(p[3] - 15); expect(top && (top.last ? top.bar.y1 < top.bar.y0 : top.bar.y0 < top.bar.y1)).toBe(true);
    expect(tipAt(pic, (p[0] + p[2]) / 2, (p[1] + p[3]) / 2)).toBeNull(); expect(tipAt(pic, 40, 300)).toBeNull(); expect(tipAt(draw(6, null), p[2], p[3])).toBeNull();
  });
  it('prefers the line that lies in the hand', { timeout: 120000 }, () => {
    const bar = (x: number, score: number): Bar => ({ x0: x, y0: 100, x1: x, y1: 260, thick: 5, full: 1, score, mean: [60, 45, 30] }), first = bar(100, 150), hand = [{ x: 104, y: 110, size: 150 }], looks = [{ i: 0, bars: [first] }, ...Array.from({ length: 8 }, (_, n) => ({ i: 3 * n + 3, bars: [bar(135, 95), bar(100, 80)] }))];
    expect(gripped(looks[1], hand).grip![1]).toBeGreaterThan(0.9); expect(gripped(looks[1], hand).grip![0]).toBeLessThan(0.6); expect(gripped(looks[1], [])).toBe(looks[1]);
    expect(wayOf(first, looks.map((l) => gripped(l, hand)), W).every((b) => b?.x0 === 100)).toBe(true);
  });
  it('goes on from the rim of a stretch without it, as far as a hand can turn it, and leaves the edge of a blue sleeve alone', () => {
    const line = (turn: number, long: number, mean: [number, number, number]): Bar => ({ x0: 100, y0: 100, x1: 100 + Math.sin(turn) * long, y1: 100 + Math.cos(turn) * long, thick: 4, full: 1, score: long * 0.9, mean }), wood: [number, number, number] = [120, 95, 60], dark: [number, number, number] = [60, 47, 28];
    const looks: Look[] = [0, 3, 6, 9, 12].map((i) => ({ i, bars: i < 6 ? [line(0, 150, wood)] : i < 9 ? [line(0.08, 60, dark), line(1.2, 140, wood)] : [line(0.1, 60, [40, 45, 75])] })), known = (i: number) => (i <= 3 ? { at: looks[0].bars[0], room: 6 } : null), g = onward(known, looks, [], W, 1 / 30, 0);
    expect(g(3)!.at.y1).toBeCloseTo(250, 0); expect(g(6)!.at.x1).toBeCloseTo(100 + Math.sin(0.08) * 60, 1); expect(g(9)).toBeNull(); expect(g(12)).toBeNull();
  });
  it('does not pull a moving end along at the rim of a stretch', () => {
    const l = Array.from({ length: 12 }, (_, i): Bar | null => (i < 4 ? null : { x0: 50, y0: 40 + i * 12, x1: 60, y1: 240 + i * 12, thick: 4, full: 1, score: 100, mean: [0, 0, 0] })); expect(calm(l, 5)[4]!.y0).toBeCloseTo(88, 0); expect(calm(l, 5)[7]!.y0).toBeCloseTo(124, 0);
  });
  it('says which end is held', () => {
    const b: Bar = { x0: 100, y0: 100, x1: 100, y1: 300, thick: 5, full: 1, score: 100, mean: [0, 0, 0] }, h = (x: number, y: number) => ({ x, y, size: 100 });
    expect(handAt(b, h(104, 120))).toBeLessThan(1); expect(handAt(b, h(130, 120))).toBeGreaterThan(1);
    expect(heldBy([{ b, h: [h(102, 110), h(20, 20)] }])).toBe(0); expect(heldBy([{ b, h: [h(98, 305)] }])).toBe(1); expect(heldBy([{ b, h: [h(100, 200)] }])).toBeNull(); expect(heldBy([{ b, h: [h(10, 10)] }])).toBeNull();
  });
  it('is not taken in by a thick or short mark', () => { expect(stickAt(draw(0, null), [60, 100], [70, 110])).toBeNull(); expect(stickAt(draw(0, null), [60, 100], [150, 300])).toBeNull(); });
});
