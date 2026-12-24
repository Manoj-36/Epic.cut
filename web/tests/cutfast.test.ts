import { describe, expect, it } from 'vitest';
import { type Grid, overlap, resample } from '../src/ai/track/crop.ts';
import { Cutter, apart, opened } from '../src/ai/track/cut.ts';
import { type Asked, type Told, farRuntime } from '../src/ai/track/far.ts';
import { around, carry, flow, greyOf, joined, steps } from '../src/ai/track/flow.ts';
import type { Answer, Cutout } from '../src/ai/track/lib/cutout.js';
import type { View } from '../src/ai/track/reader.ts';
import { lighter } from '../src/ui/track/outline.ts';

const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number, y: number) => { const i = Math.floor(x / 5), j = Math.floor(y / 5), u = x / 5 - i, v = y / 5 - j; return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const iou = (p: ArrayLike<number>, q: ArrayLike<number>) => { let a = 0, b = 0; for (let i = 0; i < p.length; i++) { a += Math.min(p[i], q[i]); b += Math.max(p[i], q[i]); } return b ? a / b : 1; };

describe('carrying an outline over a long way', () => {
  it('many small steps find an arm that one large step loses', () => {
    const n = 192, scene = (a: number) => { const px = new Uint8ClampedArray(n * n * 4), m = new Float32Array(n * n), c = Math.cos(a), s = Math.sin(a); for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { const X = x - 90, Y = y - 60, u = X * c + Y * s, v = -X * s + Y * c, d = Math.max(Math.abs(v) - 6, Math.abs(u - 35) - 35), k = Math.max(0, Math.min(1, 0.5 - d)); m[i] = k; px[4 * i] = px[4 * i + 1] = px[4 * i + 2] = (60 + 150 * noise(x, y)) * (1 - k) + (30 + 50 * noise(u + 200, v + 100)) * k; } return { g: steps(greyOf(px, n)), m }; };
    const from = scene(0.2), to = scene(0.9); let f = undefined as ReturnType<typeof flow> | undefined, g: Float32Array = from.m, was = from.g, ms = 0; for (let k = 1; k <= 10; k++) { const q = scene(0.2 + 0.07 * k).g, w = around([g], n, 16), t = performance.now(), one = flow(q, was, w); f = f ? flow(q, from.g, w, joined(one, f)) : one; g = carry(from.m, f); ms += performance.now() - t; was = q; } console.log('ms a step', (ms / 10).toFixed(1), iou(g, to.m));
    const once = carry(from.m, flow(to.g, from.g, around([from.m], n, 16))); expect(iou(g, to.m)).toBeGreaterThan(0.65); expect(iou(g, to.m)).toBeGreaterThan(iou(once, to.m) + 0.1);
  });
  it('a lost arm counts, an edge that trembles does not', () => {
    const n = 192, body = new Float32Array(n * n), arm = new Float32Array(n * n), wide = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const b = x > 60 && x < 110 && y > 20 && y < 180; body[y * n + x] = b ? 1 : 0; arm[y * n + x] = b || (x >= 110 && x < 160 && y > 60 && y < 72) ? 1 : 0; wide[y * n + x] = x > 59 && x < 111 && y > 19 && y < 181 ? 1 : 0; }
    expect(apart(body, arm, n)).toBeGreaterThan(0.4); expect(apart(body, wide, n)).toBeLessThan(0.15);
  });
});

/** A red disc over busy ground, and a model that knows red. */
const W = 320, H = 320, SIDE = 96;
const film = (at: (i: number) => [number, number], count: number) => {
  const looked: number[] = [], held = { now: 0, most: 0, all: 0 }, view = (i: number): View => ({ i, keep: () => { let on = true; held.all++; held.most = Math.max(held.most, ++held.now); return { ...view(i), done: () => { if (on) held.now--; on = false; } }; }, copy: async () => { throw new Error('not here'); }, grab: (r, n) => { const px = new Uint8ClampedArray(n * n * 4), [cx, cy] = at(i); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = r[0] + ((x + 0.5) / n) * r[2], Y = r[1] + ((y + 0.5) / n) * r[3], on = Math.hypot(X - cx, Y - cy) < 34, o = 4 * (y * n + x), g = 120 * noise(X, Y), u = 90 * noise(X - cx + 300, Y - cy + 300); px[o] = on ? 165 + u : g; px[o + 1] = on ? u / 3 : g; px[o + 2] = on ? 0 : g; px[o + 3] = i; } return px; } });
  const answer = (px: Uint8ClampedArray): Answer => { const mask = new Float32Array(SIDE * SIDE); let n = 0; for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) { const o = 4 * (y * SIDE + x), red = px[o] - px[o + 1] > 130; mask[y * SIDE + x] = red ? 9 : -9; if (red) n++; } return { mask, side: SIDE, score: n ? 5 : -5, sure: 0.95, pointer: new Float32Array(256) }; };
  const model = { size: SIDE, side: SIDE, memory: 4, see: async (px: Uint8ClampedArray) => px, free: () => {}, tap: async (f: Uint8ClampedArray) => { return answer(f); }, next: async (f: Uint8ClampedArray) => { looked.push(f[3]); return answer(f); }, keep: async (_f: unknown, thing: { marked: unknown[] }, _r: unknown, t: number, hand: boolean) => { if (hand) thing.marked.push({ t }); } } as unknown as Cutout;
  const marked = async () => { const c = new Cutter(model, W, H); c.fine = 96; const m = await c.mark(view(0), 'a', [[...at(0), 1]], null); await m.learn(); c.forget(); c.begin(m, true); return { c, m }; };
  const run = async (ahead: boolean, step: number) => {
    const c = new Cutter(model, W, H); c.fine = 96; c.ahead = ahead; const m = await c.mark(view(0), 'a', [[...at(0), 1]], null); await m.learn(); c.forget(); c.begin(m, true); const out = new Map<number, ReturnType<typeof opened>>(), t = Array.from({ length: count }, (_, i) => i / 30);
    await c.run((async function* () { for (let i = 0; i < count; i++) yield view(i); })(), m, t, count - 1, () => step, (i, l) => out.set(i, opened(l, [0, 0, W, H], 160)), () => {}); return out;
  };
  const truth = (i: number) => { const [cx, cy] = at(i), v = new Float32Array(160 * 160); for (let y = 0; y < 160; y++) for (let x = 0; x < 160; x++) v[y * 160 + x] = Math.hypot(2 * x + 1 - cx, 2 * y + 1 - cy) < 34 ? 1 : 0; return v; };
  return { run, marked, view, looked, held, truth };
};
describe('following with few looks', { timeout: 30000 }, () => {
  it('every picture has its outline, the same with and without helpers', async () => {
    const f = film((i) => [90 + 1.5 * i, 150 + 12 * Math.sin(i / 6)], 31), a = await f.run(false, 10), n = f.looked.length, b = await f.run(true, 10);
    expect(n).toBeLessThan(16); for (let i = 0; i < 31; i++) { expect(iou(a.get(i)!.v, f.truth(i))).toBeGreaterThan(0.85); expect(iou(a.get(i)!.v, b.get(i)!.v)).toBeGreaterThan(0.93); }
  });
  it('a sudden jump is looked at more closely', async () => {
    const calm = film(() => [150, 150], 21), jump = film((i) => (i < 7 ? [80, 80] : [230, 220]), 21); await calm.run(false, 10); const j = await jump.run(false, 10); expect(jump.looked.length).toBeGreaterThan(calm.looked.length); for (const i of [4, 5, 6, 8, 9, 10]) expect([i, iou(j.get(i)!.v, jump.truth(i)) > 0.8]).toEqual([i, true]);
  });
});
describe('coming back', { timeout: 30000 }, () => {
  it('a picture between two looks whose window cuts the thing off is looked at with a window that fits, if enough of it was kept', async () => {
    const f = film(() => [160, 160], 1), { c, m } = await f.marked(), cut: [number, number, number, number] = [100, 165, 110, 110], size = (g: Grid) => overlap(resample(g, [0, 0, W, H], 160), { rect: [0, 0, W, H], n: 160, v: f.truth(0) });
    expect(size((await c.next(f.view(0), m, cut, true)).grid)).toBeGreaterThan(0.85); expect(size((await c.next({ ...f.view(0), room: cut }, m, cut, true)).grid)).toBeLessThan(0.6);
  });
});
describe('memory', { timeout: 30000 }, () => {
  it('kept pictures are given back as soon as their stretch is done', async () => {
    for (const ahead of [false, true]) { const f = film((i) => [90 + 1.5 * i, 150], 61); await f.run(ahead, 4); expect(f.held.all).toBeGreaterThan(40); expect(f.held.now).toBe(0); expect(f.held.most).toBeLessThan(ahead ? 13 : 6); }
  });
});
describe('helpers', () => {
  const side = (log: string[], name: string, bad = false) => ({ onmessage: null as ((e: MessageEvent<Told>) => void) | null, onerror: null as ((e: ErrorEvent) => void) | null, terminate() { log.push(`${name} ends`); }, postMessage(m: Asked) { log.push(`${name} ${m.type}`); queueMicrotask(() => this.onmessage?.({ data: m.type === 'open' ? { id: m.id, session: 0, inputs: ['x'] } : bad ? { id: m.id, error: 'out of memory' } : { id: m.id, out: { y: m.feeds.x } } } as MessageEvent<Told>)); } });
  it('the part that sees goes to the first, the rest to the second', async () => {
    const log: string[] = [], sides = [side(log, 'one'), side(log, 'two', true)], f = farRuntime(() => sides.shift()! as never, ''), ort = f.ort as unknown as { Tensor: new (t: string, d: Float32Array, n: number[]) => unknown; InferenceSession: { create: (b: Uint8Array, o: object) => Promise<{ run: (x: object) => Promise<{ y: { getData: () => Promise<Float32Array> } }> }> } };
    const eye = await ort.InferenceSession.create(new Uint8Array(4), { freeDimensionOverrides: { size: 768 } }), rest = await ort.InferenceSession.create(new Uint8Array(4), {}), x = new ort.Tensor('float32', Float32Array.of(1, 2), [2]);
    expect([...(await (await eye.run({ x })).y.getData())]).toEqual([1, 2]); await expect(rest.run({ x })).rejects.toMatchObject({ name: 'Helper', message: 'out of memory' }); expect(log).toEqual(['one open', 'two open', 'one run', 'two run']);
    f.end(); await expect(eye.run({ x })).rejects.toMatchObject({ name: 'Helper' });
  });
});
it('a lighter look is said in words', () => { expect(lighter(1024)).toBeNull(); expect(lighter(768)).toMatch(/medium/); expect(lighter(512)).toMatch(/small/); });
