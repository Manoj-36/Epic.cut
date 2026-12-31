// The quick people finder: the file holds the network it was made from, for pictures of any shape. The steps are worked out here in plain
// sums; what the graphics chip makes of the same picture is checked in a browser (tests/e2e/scenarios/32-cutline.mjs, people).
// @ts-expect-error the tests run in Node, whose types the app does not install
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { unpack } from '../src/ai/pack.ts';
import { type Plan, readPlan, sizesOf, viewFor } from '../src/engine/cutout.ts';
import known from './fixtures/people.json';

const FILE = new URL('../public/models/people.bin', import.meta.url).pathname;
/** The made-up picture of tools/convert_people.py. */
export const drawn = (S: number) => { const p = new Uint8ClampedArray(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let c = [(x * 5 + y * 3) % 256, Math.floor((x * y) / 32) % 256, (y * 7) % 256]; if (Math.hypot((x - 96) / 40, (y - 118) / 78) < 1) c = [90, 60, 50]; if (Math.hypot(x - 96, y - 42) < 22) c = [200, 150, 130]; p.set([...c, 255], (y * S + x) * 4); } return p; };
const run = ({ ops, sum, weights }: Plan, px: Uint8ClampedArray, W: number, H: number): Float32Array => {
  const S = sizesOf(ops, W, H), v: Float32Array[] = [new Float32Array(W * H * 3)]; for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) v[0][i * 3 + c] = px[i * 4 + c] / 127.5 - 1;
  const act: Record<string, (r: number) => number> = { relu: (r) => Math.max(0, r), hswish: (r) => (r * Math.min(6, Math.max(0, r + 3))) / 6, hsig: (r) => Math.min(1, Math.max(0, r * 0.2 + 0.5)) };
  ops.forEach((o, n) => {
    const a = v[o.i], [h, w, c] = S[o.i], [H1, W1, C] = S[n + 1], y = new Float32Array(H1 * W1 * C);
    if (o.op === 'conv' || o.op === 'dw') { const k = o.k!, p = k >> 1, I = o.op === 'dw' ? 1 : c; for (let j = 0; j < H1; j++) for (let i = 0; i < W1; i++) for (let q = 0; q < C; q++) { let r = 0; for (let e = 0; e < k; e++) for (let d = 0; d < k; d++) { const Y = j * o.stride! + e - p, X = i * o.stride! + d - p; if (Y < 0 || X < 0 || Y >= h || X >= w) continue; const z = (Y * w + X) * c; if (o.op === 'dw') r += a[z + q] * weights[o.w! + q * k * k + e * k + d]; else for (let b = 0; b < I; b++) r += a[z + b] * weights[o.w! + (q * I + b) * k * k + e * k + d]; } y[(j * W1 + i) * C + q] = r * sum[o.f! + q] + sum[o.f! + C + q]; } }
    else if (o.op === 'pool') for (let j = 0; j < H1; j++) for (let i = 0; i < W1; i++) { const a0 = Math.floor((j * h) / H1), a1 = Math.ceil(((j + 1) * h) / H1), b0 = Math.floor((i * w) / W1), b1 = Math.ceil(((i + 1) * w) / W1); for (let q = 0; q < C; q++) { let r = 0; for (let e = a0; e < a1; e++) for (let d = b0; d < b1; d++) r += a[(e * w + d) * c + q]; y[(j * W1 + i) * C + q] = r / ((a1 - a0) * (b1 - b0)); } }
    else if (o.op === 'add') y.forEach((_, i) => { y[i] = a[i] + v[o.j!][i]; });
    else if (o.op === 'mul') y.forEach((_, i) => { y[i] = a[i] * v[o.j!][i % C]; });
    else if (o.op === 'cat') { let at = 0; for (const i of o.all!) { const m = S[i][2]; for (let p = 0; p < H1 * W1; p++) for (let q = 0; q < m; q++) y[p * C + at + q] = v[i][p * m + q]; at += m; } }
    else { const ax = (n0: number, n1: number, i: number) => { const p = Math.min(n0 - 1, Math.max(0, ((i + 0.5) * n0) / n1 - 0.5)), l = Math.floor(p); return [l, Math.min(n0 - 1, l + 1), p - l]; }; for (let j = 0; j < H1; j++) { const [e, f, u] = ax(h, H1, j); for (let i = 0; i < W1; i++) { const [b, d, s] = ax(w, W1, i); for (let q = 0; q < C; q++) y[(j * W1 + i) * C + q] = (a[(e * w + b) * c + q] * (1 - s) + a[(e * w + d) * c + q] * s) * (1 - u) + (a[(f * w + b) * c + q] * (1 - s) + a[(f * w + d) * c + q] * s) * u; } } if (o.op === 'out') y.forEach((r, i) => { y[i] = 1 / (1 + Math.exp(-r)); }); }
    if (o.act) y.forEach((r, i) => { y[i] = act[o.act!](r); }); v.push(y);
  });
  return v[v.length - 1];
};

describe('the quick people finder', async () => {
  const plan = readPlan(await unpack(new Uint8Array(fs.readFileSync(FILE))));
  it('answers what the original network answers', () => {
    const S = known.side, m = run(plan, drawn(S), S, S), want = Uint8Array.from(atob(known.answer), (c) => c.charCodeAt(0)), s = S / 4; let far = 0, off = 0;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const d = Math.abs(m[(y * 4 + 2) * S + x * 4 + 2] * 255 - want[y * s + x]); off += d; if (d > 40) far++; }
    expect(off / (s * s)).toBeLessThan(2); expect(far / (s * s)).toBeLessThan(0.01); expect(want.some((v) => v > 200)).toBe(true); expect(want.some((v) => v < 20)).toBe(true);
  }, 60000);
  it('fits pictures of every shape it is shown', () => {
    for (const [w, h, light] of [[1920, 1080, 0], [1080, 1920, 0], [1000, 1000, 0], [1920, 1080, 1], [1080, 1920, 1], [1000, 1000, 1]]) { const [W, H] = viewFor(w, h, !!light), s = sizesOf(plan.ops, W, H); expect(W % 32 + H % 32).toBe(0); expect(W > H).toBe(w > h); expect(s.every((q) => q.every(Number.isInteger))).toBe(true); for (const o of plan.ops) if (o.op === 'add') expect(s[o.i]).toEqual(s[o.j!]); for (const o of plan.ops) if (o.op === 'cat') for (const i of o.all!) { expect(s[i].slice(0, 2)).toEqual(s[o.i].slice(0, 2)); expect(s[i][2] % 4).toBe(0); } }
  });
});
