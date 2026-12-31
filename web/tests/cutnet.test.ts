// The cut-out's own program: its sums against plain ones, and its networks against the general runtime where the model files are here.
// @ts-expect-error the tests run in Node, whose types the app does not install
import fs from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { unpack } from '../src/ai/pack.ts';
import { Desk, eyesOf, keepOf, mindOf, readNet } from '../src/ai/track/net/net.ts';
import { fewOf } from '../src/ai/track/net/few.ts';
import { graphOf } from '../src/ai/track/net/graph.ts';
import { program } from '../src/ai/track/net/program.ts';
import { numbers } from '../src/ai/track/lib/cutout.js';

const some = (n: number, k = 1) => Float32Array.from({ length: n }, (_, i) => Math.sin(i * 12.9898 + k) * 1.3), off = (a: ArrayLike<number>, b: ArrayLike<number>) => { let e = 0; for (let i = 0; i < a.length; i++) e = Math.max(e, Math.abs(a[i] - b[i])); return e; };
describe('sums of the cut-out', () => {
  it('multiplies rows of any number by panels of weights', async () => {
    const d = await Desk.open(program() as BufferSource), K = 13, C = 16; for (const n of [1, 5, 6, 47, 50]) { const x = some(n * K), w = some(C * K, 2), b = some(C, 3), y = d.room(n * C); d.f.gemm(0, n, K, C, d.put(x), d.panels(w, C, K, b), y); expect(off(d.see(y, n * C), Float32Array.from({ length: n * C }, (_, i) => { const r = Math.floor(i / C), c = i % C; let s = b[c]; for (let k = 0; k < K; k++) s += x[r * K + k] * w[c * K + k]; return s; }))).toBeLessThan(1e-5); }
  });
  it('rounds like the bell curve does', async () => { const d = await Desk.open(program() as BufferSource), x = Float32Array.of(-9, -3, -1, -0.2, 0, 0.3, 1.5, 6), a = d.put(x); d.f.gelu(8, a); expect(off(d.see(a, 8), [0, -0.0040496, -0.1586553, -0.0841481, 0, 0.1853734, 1.3997892, 6])).toBeLessThan(5e-5); });
  it('gathers from others by likeness, also when their number is not a multiple of eight', async () => {
    const d = await Desk.open(program() as BufferSource), n = 7, m = 19, C = 16, q = some(n * C), k = some(m * C, 5), v = some(m * C, 6), K = d.room((m + 8) * (C + 1)), y = d.room(n * C), t = d.room(40 * 32); d.f.panels(m, C, d.put(k), K); d.f.gather(n, m, C, d.put(q), K, d.put(v), 0, t, y);
    const want = new Float32Array(n * C); for (let i = 0; i < n; i++) { const s = Array.from({ length: m }, (_, j) => { let a = 0; for (let c = 0; c < C; c++) a += q[i * C + c] * k[j * C + c]; return Math.exp(a); }), all = s.reduce((a, b) => a + b); for (let c = 0; c < C; c++) for (let j = 0; j < m; j++) want[i * C + c] += (s[j] / all) * v[j * C + c]; } expect(off(d.see(y, n * C), want)).toBeLessThan(1e-5);
  });
});

describe('places far from the thing', () => {
  it('works out one in nine of them and lets the eight around follow it', () => {
    const S = 32, near = new Uint8Array(S * S); for (let y = 4; y < 28; y++) near.fill(1, y * S + 12, y * S + 20); const few = fewOf(near)!, x = some(S * S * 256), rows = [...few.rows];
    expect(rows.length).toBeLessThan(330); for (let i = 0; i < near.length; i++) if (near[i]) expect(rows).toContain(i); expect(few.worth.reduce((a, w) => a + Math.exp(w), 0)).toBeCloseTo(S * S, 2);
    const got = new Float32Array(rows.length * 256); rows.forEach((k, i) => { for (let c = 0; c < 256; c++) got[i * 256 + c] = x[k * 256 + c] + 2; }); expect(off(few.fill(x, got), x.map((v) => v + 2))).toBeLessThan(1e-5);
    expect(fewOf(near.map(() => 1))).toBeNull();
  });
});

const M = new URL('../public/models/cutout/', import.meta.url).pathname, here = fs.existsSync(`${M}shared/encoder.bin`);
describe.runIf(here)('networks of the cut-out', () => {
  const size = 512, s = 32, files = new Map<string, Uint8Array>(), read = (n: string) => files.get(n)!, runtime = async () => { const ort = await import('onnxruntime-web/wasm'); ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error'; return ort; }, open = async (n: string, more = {}) => (await runtime()).InferenceSession.create(read(n), { executionProviders: ['wasm'], extra: { session: { disable_quant_qdq: '1' } }, ...more });
  beforeAll(async () => { for (const n of ['shared/encoder.bin', '512/decoder.bin', '768/decoder.bin', '1024/decoder.bin', '512/memory-encoder.bin', '512/memory-attention.bin']) files.set(n, await unpack(new Uint8Array(fs.readFileSync(M + n)))); });
  it('see the same in a picture', async () => {
    const ort = await runtime(), px = new Uint8ClampedArray(size * size * 4).map((_, i) => 127 + 90 * Math.sin(i / 71) * Math.cos(i / 9001)), r = await (await open('shared/encoder.bin', { freeDimensionOverrides: { size } })).run({ pixels: new ort.Tensor('float32', numbers(px, size), [1, 3, size, size]) }), o = eyesOf(await Desk.open(program() as BufferSource), readNet(read('shared/encoder.bin')), size)(px);
    for (const k of ['feats0', 'feats1', 'feats2']) { expect(o[k].dims).toEqual([...r[k].dims]); expect(off(o[k].data, r[k].data as Float32Array)).toBeLessThan(1e-3); }
  }, 60000);
  it('see the same in a part of a picture whose rest is plain grey', async () => {
    const px = new Uint8ClampedArray(size * size * 4).map((_, i) => { const x = (i >> 2) % size, y = (i >> 2) / size | 0; return x >= 160 && x < 352 && y >= 32 && y < 480 ? 127 + 90 * Math.sin(i / 71) * Math.cos(i / 9001) : [124, 116, 104, 255][i & 3]; }), see = eyesOf(await Desk.open(program() as BufferSource), readNet(read('shared/encoder.bin')), size), a = see(px).feats2.data.slice(), b = see(px, [128, 0, 384, 512]).feats2.data;
    let top = 0, far = 0; for (let c = 0; c < 256; c++) for (let y = 4; y < 28; y++) for (let x = 12; x < 20; x++) { const i = (c * s + y) * s + x; far += (a[i] - b[i]) ** 2; top += a[i] ** 2; } expect(Math.sqrt(far / top)).toBeLessThan(0.35); expect(b.length).toBe(a.length);
  }, 60000);
  it('remember the same, and in two halves as in one', async () => {
    const ort = await runtime(), g = 128, f = some(256 * s * s), mask = Float32Array.from({ length: g * g }, (_, i) => 8 * Math.sin((i % g) / 9) * Math.cos(Math.floor(i / g) / 11)), keep = keepOf(await Desk.open(program() as BufferSource), readNet(read('512/memory-encoder.bin')), s), S = await open('512/memory-encoder.bin'), T = (d: Float32Array, dims: number[]) => new ort.Tensor('float32', d, dims);
    for (const hand of [0, 1]) { const r = await S.run({ feats2: T(f, [1, 256, s, s]), mask: T(mask, [1, 1, g, g]), from_click: T(Float32Array.of(hand), [1]) }), o = keep(f, mask, !!hand); expect(off(o.tokens, r.tokens.data as Float32Array)).toBeLessThan(5e-3); expect(off(o.pos, r.tokens_pos.data as Float32Array)).toBeLessThan(1e-6); }
    const o = keep(f, mask, false), k = JSON.parse(fs.readFileSync(`${M}512/constants.json`, 'utf8')) as { places: number[]; none: number }, m = 512 + 4, mem = new Float32Array(m * 64), pos = new Float32Array(m * 64), at = new Int32Array(m).fill(k.none); mem.set(o.tokens); mem.set(some(256, 9), 512 * 64); pos.set(o.pos); at.set(k.places);
    const r = (await (await open('512/memory-attention.bin')).run({ feats2: T(f, [1, 256, s, s]), memory: T(mem, [1, m, 64]), memory_pos: T(pos, [1, m, 64]), memory_index: new ort.Tensor('int32', at, [m]) })).conditioned.data as Float32Array;
    const mind = mindOf(await Desk.open(program() as BufferSource), readNet(read('512/memory-attention.bin')), s), N = s * s; mind.start(mem, pos, at); let x = mind.first(f), y = x.slice(); for (const q of [0, 1] as const) { x = mind.round(q, x, 0, N); const z = new Float32Array(N * 256); z.set(mind.round(q, y, 0, 600)); z.set(mind.round(q, y, 600, N), 600 * 256); y = z; }
    expect(off(x, y)).toBeLessThan(1e-4); expect(off(mind.last(x), r)).toBeLessThan(0.1);
  }, 60000);
  it('draw the same outline, with one point or several, a mask before it, and again after other pictures', async () => {
    for (const kind of [512, 768]) {
      const g = kind / 4, q = kind / 16, r = await open(`${kind}/decoder.bin`), own = graphOf(await Desk.open(program() as BufferSource), readNet(read(`${kind}/decoder.bin`)), ['mask', 'iou', 'score', 'pointer']); const ort = await runtime();
      for (const [n, prior, multi] of [[1, 0, 1], [3, 1, 0], [2, 0, 0], [1, 0, 1]]) {
        const f: Record<string, [Float32Array | Int32Array, number[]]> = { feats0: [some(32 * g * g), [1, 32, g, g]], feats1: [some(16 * g * g), [1, 64, g / 2, g / 2]], feats2: [some(256 * q * q), [1, 256, q, q]], points: [some(n * 2, 7).map((x) => kind / 2 + x * 100), [1, 1, n, 2]], labels: [Int32Array.from({ length: n }, (_, i) => (i + 1) % 2), [1, 1, n]], prior: [some(g * g, 4), [1, 1, g, g]], use_prior: [Float32Array.of(prior), [1]], multi: [Float32Array.of(multi), [1]] };
        const want = await r.run(Object.fromEntries(Object.entries(f).map(([k, [d, s]]) => [k, new ort.Tensor(k === 'labels' ? 'int32' : 'float32', d as never, s)])) as never) as unknown as Record<string, { data: Float32Array; dims: number[] }>, got = own(Object.fromEntries(Object.entries(f).map(([k, [data, dims]]) => [k, { data, dims }])));
        for (const k of ['mask', 'iou', 'score', 'pointer']) { expect(got[k].dims).toEqual([...want[k].dims]); expect(off(got[k].data, want[k].data)).toBeLessThan(k === 'mask' ? 5e-3 : 1e-3); }
      }
    }
  }, 90000);
  it('draw the same while every request for room moves all that is there', async () => {
    const plain = await Desk.open(program() as BufferSource), moving = await Desk.open(program() as BufferSource), room = moving.room.bind(moving); moving.room = (n) => { room(17000); return room(n); };
    const net = readNet(read('512/decoder.bin')), names = ['mask', 'iou', 'score', 'pointer'], a = graphOf(plain, net, names), b = graphOf(moving, net, names), g = 128, q = 32;
    for (const n of [1, 4, 9, 2]) {
      const f = { feats0: { data: some(32 * g * g), dims: [1, 32, g, g] }, feats1: { data: some(16 * g * g), dims: [1, 64, g / 2, g / 2] }, feats2: { data: some(256 * q * q), dims: [1, 256, q, q] }, points: { data: some(n * 2, 7).map((x) => 256 + x * 100), dims: [1, 1, n, 2] }, labels: { data: Int32Array.from({ length: n }, (_, i) => (i + 1) % 2), dims: [1, 1, n] }, prior: { data: some(g * g, 4), dims: [1, 1, g, g] }, use_prior: { data: Float32Array.of(1), dims: [1] }, multi: { data: Float32Array.of(0), dims: [1] } };
      const x = a(f), y = b(f); for (const k of names) expect(off(y[k].data, x[k].data)).toBe(0);
    }
  }, 60000);
});
