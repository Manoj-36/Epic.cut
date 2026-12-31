// The network that knows a marked spot again, and what is made of its looks. The scene is drawn here, so every place is known.
// @ts-expect-error the tests run in Node, whose types the app does not install
import fs from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { unpack } from '../src/ai/pack.ts';
import { Dots, Trace, squeeze } from '../src/ai/track/dots.ts';
import type { Shot } from '../src/ai/track/point.ts';

const W = 320, H = 180, N = 26, FILE = new URL('../public/models/tracking/dots.bin', import.meta.url).pathname;
const rough = (x: number, y: number, s: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
/** Ground of soft patches, a flat card of its own pattern that flies over it, and a post that it passes behind. */
const soft = (x: number, y: number, s: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = (p: number, q: number) => rough(p, q, s); return (a(i, j) * (1 - u) + a(i + 1, j) * u) * (1 - v) + (a(i, j + 1) * (1 - u) + a(i + 1, j + 1) * u) * v; };
const card = (t: number): [number, number] => [50 + t * 8.6, 90 + Math.sin(t / 4) * 25], POST = [150, 185];
const scene = (t: number): Shot => { const d = new Uint8ClampedArray(W * H * 4), [cx, cy] = card(t); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, u = x - cx, v = y - cy; for (let c = 0; c < 3; c++) d[o + c] = x >= POST[0] && x < POST[1] ? 60 + 60 * soft(x / 9, y / 40, 9 + c) : Math.abs(u) < 26 && Math.abs(v) < 22 ? 40 + 215 * soft((u + 50) / 7, (v + 50) / 7, 3 + c) : 90 + 90 * soft(x / 14, y / 14, c); d[o + 3] = 255; } return { w: W, h: H, d }; };
const SPOT: [number, number] = [6, -5], at = (t: number): [number, number] => [card(t)[0] + SPOT[0], card(t)[1] + SPOT[1]], hid = (t: number) => at(t)[0] > POST[0] && at(t)[0] < POST[1], far = (p: { x: number; y: number }, t: number) => Math.hypot(p.x * W - at(t)[0], p.y * H - at(t)[1]);

describe('a spot looked for again', () => {
  let dots: Dots; beforeAll(async () => { dots = await Dots.create(await unpack(new Uint8Array(fs.readFileSync(FILE)))); });
  it('takes a picture of any shape as a square', () => {
    const d = new Uint8ClampedArray(400 * 100 * 4); for (let i = 0; i < 40000; i++) d[i * 4] = i % 400 < 200 ? 0 : 255; const p = squeeze({ w: 400, h: 100, d }); expect(p.length).toBe(3 * 65536); expect(p[100 * 256 + 20]).toBeCloseTo(-1); expect(p[100 * 256 + 200]).toBeCloseTo(1); expect(p[65536 + 9]).toBeCloseTo(-1);
  });
  it('is found again after it was hidden', () => {
    const t = new Trace(dots, new Map([[0, [[at(0)[0] / W, at(0)[1] / H]]]]), 16, 6); for (let i = 0; i < N; i++) { const l = dots.see(scene(i)); if (!i) t.begin(l, 0); t.take(l, i); } t.settle();
    for (let i = 0; i < N; i++) { const p = t.where(i, 0)!, edge = Math.min(Math.abs(at(i)[0] - POST[0]), Math.abs(at(i)[0] - POST[1])); if (hid(i)) { if (edge > 9) expect(p.seen, `hidden at ${i}`).toBeLessThan(0.5); } else { expect(far(p, i), `place at ${i}`).toBeLessThan(5); if (edge > 9) expect(p.seen, `seen at ${i}`).toBeGreaterThan(0.5); } }
  }, 60000);
  it('says where it is between two looks, and starts anew from a later mark', () => {
    const marks = new Map<number, [number, number][]>([[0, [[at(0)[0] / W, at(0)[1] / H]]], [6, [[(at(6)[0] - 14) / W, (at(6)[1] + 12) / H]]]]), t = new Trace(dots, marks); for (const i of [0, 3, 6, 9]) { const l = dots.see(scene(i)); if (!i) t.begin(l, 0); t.take(l, i); } t.settle();
    const p = t.where(1, 0)!, a = t.where(0, 0)!, b = t.where(3, 0)!; expect(p.x).toBeCloseTo(a.x + (b.x - a.x) / 3); expect(far(t.where(3, 0)!, 3)).toBeLessThan(5); const q = t.where(9, 0)!; expect(Math.hypot(q.x * W - at(9)[0] + 14, q.y * H - at(9)[1] - 12)).toBeLessThan(5); expect(t.where(30, 0)).toEqual(t.where(9, 0));
  }, 60000);
  it('needs no newer instructions of the processor', async () => {
    const old = await Dots.create(await unpack(new Uint8Array(fs.readFileSync(FILE))), true), a = dots.see(scene(3)), b = old.see(scene(3)); a.forEach((g, l) => { let off = 0; for (let i = 0; i < g.v.length; i++) off = Math.max(off, Math.abs(g.v[i] - b[l].v[i])); expect(off).toBeLessThan(3); });
  }, 60000);
});
