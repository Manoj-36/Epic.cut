// The WebAssembly kernel must give the numbers of the TypeScript it replaces.
// @ts-expect-error the types of Node are not part of this project
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { kernelOf } from '../src/engine/kernel.ts';
import { greys, seamsOf } from '../src/engine/frames.ts';
import { S, align, alignWith, feat } from '../src/engine/shots.ts';

const scene = (dx: number, dy: number, z: number, seed: number) => { const d = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = (x - 24) * z + dx, v = (y - 24) * z + dy; for (let c = 0; c < 3; c++) d[(y * S + x) * 4 + c] = 128 + 60 * Math.sin(u / (5 + c) + seed) + 50 * Math.cos(v / 7 + c) + 15 * Math.sin((u + v) / 3); } return d; };
it('kernel and TypeScript agree', async () => {
  const k = await kernelOf(readFileSync(new URL('../src/engine/study.wasm', import.meta.url)));
  for (const [i, [dx, dy, z]] of ([[0, 0, 1], [2, -1, 1], [0.4, 3, 1.05], [-6, 2, 0.93], [12, 9, 1]] as const).entries()) for (const wide of [false, true]) {
    const a = feat(scene(0, 0, 1, i), 0), b = feat(scene(dx, dy, z, i), 0.03);
    alignWith(null); const p = align(a, b, 0.56, wide); alignWith(k.align); const q = align(a, b, 0.56, wide); alignWith(null);
    for (const f of ['x', 'y', 'z', 'r'] as const) expect(q[f]).toBeCloseTo(p[f], 3); expect(q.err).toBeCloseTo(p.err, 1);
  }
  const w = 200, h = 120, d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) d[(y * w + x) * 4 + c] = (x < 100 ? 40 : 170) + (y < 60 ? 0 : 50) + ((x * 7 + y * 13 + c * 5) % 23);
  const g = greys(d, w, h), one = seamsOf(g, w, h), two = k.lines(d, w, h);
  expect(two.g).toEqual(g); expect(two.rows).toEqual(one.rows); expect(two.cols).toEqual(one.cols);
});
