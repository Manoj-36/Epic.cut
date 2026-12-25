// The cut-out's own program: its sums against plain ones, and its networks against the general runtime where the model files are here.
// @ts-expect-error the tests run in Node, whose types the app does not install
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Desk, eyesOf, keepOf, mindOf, readNet } from '../src/ai/track/net/net.ts';
import { program } from '../src/ai/track/net/program.ts';
import { numbers } from '../src/ai/track/lib/cutout.js';

const some = (n: number, k = 1) => Float32Array.from({ length: n }, (_, i) => Math.sin(i * 12.9898 + k) * 1.3), off = (a: ArrayLike<number>, b: ArrayLike<number>) => { let e = 0; for (let i = 0; i < a.length; i++) e = Math.max(e, Math.abs(a[i] - b[i])); return e; };
describe('sums of the cut-out', () => {
  it('multiplies rows of any number by panels of weights', async () => {
    const d = await Desk.open(program() as BufferSource), K = 13, C = 16; for (const n of [1, 5, 6, 47, 50]) { const x = some(n * K), w = some(C * K, 2), b = some(C, 3), y = d.room(n * C); d.f.gemm(0, n, K, C, d.put(x), d.panels(w, C, K, b), y); expect(off(d.see(y, n * C), Float32Array.from({ length: n * C }, (_, i) => { const r = Math.floor(i / C), c = i % C; let s = b[c]; for (let k = 0; k < K; k++) s += x[r * K + k] * w[c * K + k]; return s; }))).toBeLessThan(1e-5); }
  });
  it('rounds like the bell curve does', async () => { const d = await Desk.open(program() as BufferSource), x = Float32Array.of(-9, -3, -1, -0.2, 0, 0.3, 1.5, 6), a = d.put(x); d.f.gelu(8, a); expect(off(d.see(a, 8), [0, -0.0040496, -0.1586553, -0.0841481, 0, 0.1853734, 1.3997892, 6])).toBeLessThan(1e-5); });
  it('gathers from others by likeness, also when their number is not a multiple of eight', async () => {
    const d = await Desk.open(program() as BufferSource), n = 7, m = 19, C = 16, q = some(n * C), k = some(m * C, 5), v = some(m * C, 6), K = d.room((m + 8) * (C + 1)), y = d.room(n * C), t = d.room(40 * 32); d.f.panels(m, C, d.put(k), K); d.f.gather(n, m, C, d.put(q), K, d.put(v), 0, t, y);
    const want = new Float32Array(n * C); for (let i = 0; i < n; i++) { const s = Array.from({ length: m }, (_, j) => { let a = 0; for (let c = 0; c < C; c++) a += q[i * C + c] * k[j * C + c]; return Math.exp(a); }), all = s.reduce((a, b) => a + b); for (let c = 0; c < C; c++) for (let j = 0; j < m; j++) want[i * C + c] += (s[j] / all) * v[j * C + c]; } expect(off(d.see(y, n * C), want)).toBeLessThan(1e-5);
  });
});

const M = new URL('../public/models/cutout/', import.meta.url).pathname, here = fs.existsSync(`${M}shared/encoder.onnx`);
describe.runIf(here)('networks of the cut-out', () => {
  const size = 512, s = 32, read = (n: string) => new Uint8Array(fs.readFileSync(M + n)), runtime = async () => { const ort = await import('onnxruntime-web/wasm'); ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error'; return ort; }, open = async (n: string, more = {}) => (await runtime()).InferenceSession.create(read(n), { executionProviders: ['wasm'], extra: { session: { disable_quant_qdq: '1' } }, ...more });
  it('see the same in a picture', async () => {
    const ort = await runtime(), px = new Uint8ClampedArray(size * size * 4).map((_, i) => 127 + 90 * Math.sin(i / 71) * Math.cos(i / 9001)), r = await (await open('shared/encoder.onnx', { freeDimensionOverrides: { size } })).run({ pixels: new ort.Tensor('float32', numbers(px, size), [1, 3, size, size]) }), o = eyesOf(await Desk.open(program() as BufferSource), readNet(read('shared/encoder.onnx')), size)(px);
    for (const k of ['feats0', 'feats1', 'feats2']) { expect(o[k].dims).toEqual([...r[k].dims]); expect(off(o[k].data, r[k].data as Float32Array)).toBeLessThan(1e-3); }
  }, 60000);
  it('remember the same, and in two halves as in one', async () => {
    const ort = await runtime(), g = 128, f = some(256 * s * s), mask = Float32Array.from({ length: g * g }, (_, i) => 8 * Math.sin((i % g) / 9) * Math.cos(Math.floor(i / g) / 11)), keep = keepOf(await Desk.open(program() as BufferSource), readNet(read('512/memory-encoder.onnx')), s), S = await open('512/memory-encoder.onnx'), T = (d: Float32Array, dims: number[]) => new ort.Tensor('float32', d, dims);
    for (const hand of [0, 1]) { const r = await S.run({ feats2: T(f, [1, 256, s, s]), mask: T(mask, [1, 1, g, g]), from_click: T(Float32Array.of(hand), [1]) }), o = keep(f, mask, !!hand); expect(off(o.tokens, r.tokens.data as Float32Array)).toBeLessThan(5e-3); expect(off(o.pos, r.tokens_pos.data as Float32Array)).toBeLessThan(1e-6); }
    const o = keep(f, mask, false), k = JSON.parse(fs.readFileSync(`${M}512/constants.json`, 'utf8')) as { places: number[]; none: number }, m = 512 + 4, mem = new Float32Array(m * 64), pos = new Float32Array(m * 64), at = new Int32Array(m).fill(k.none); mem.set(o.tokens); mem.set(some(256, 9), 512 * 64); pos.set(o.pos); at.set(k.places);
    const r = (await (await open('512/memory-attention.onnx')).run({ feats2: T(f, [1, 256, s, s]), memory: T(mem, [1, m, 64]), memory_pos: T(pos, [1, m, 64]), memory_index: new ort.Tensor('int32', at, [m]) })).conditioned.data as Float32Array;
    const mind = mindOf(await Desk.open(program() as BufferSource), readNet(read('512/memory-attention.onnx')), s), N = s * s; mind.start(mem, pos, at); let x = mind.first(f), y = x.slice(); for (const q of [0, 1] as const) { x = mind.round(q, x, 0, N); const z = new Float32Array(N * 256); z.set(mind.round(q, y, 0, 600)); z.set(mind.round(q, y, 600, N), 600 * 256); y = z; }
    expect(off(x, y)).toBeLessThan(1e-4); expect(off(mind.last(x), r)).toBeLessThan(0.1);
  }, 60000);
});
