import { describe, expect, it } from 'vitest';
import { cellsOf, matteAt, packMatte, readMatte } from '../src/engine/matte.ts';
(globalThis as { ImageData?: unknown }).ImageData ??= class { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } };
const S = 64, disc = (x: number) => Float32Array.from({ length: S * S }, (_, i) => 12 - Math.hypot((i % S) - x, ((i / S) | 0) - 32)), of = (xs: number[]) => { const cells = new Uint8Array(xs.length * S * S / 2); xs.forEach((x, i) => cells.set(cellsOf(disc(x)), i * S * S / 2)); return { side: S, t: Float32Array.from(xs, (_, i) => i / 15), cells }; };
describe('outlines', () => {
  it('comes back from its file as it was, and is small', async () => { const m = of(Array.from({ length: 75 }, (_, i) => 15 + i * 0.4)), b = await packMatte(m), r = await readMatte(b); expect(r).toEqual(m); expect(b.size).toBeLessThan(75 * 400); });
  it('refuses a broken file', async () => { await expect(readMatte(new Blob([new Uint8Array(40)]))).rejects.toThrow(); const b = await packMatte(of([20, 21])); await expect(readMatte(b.slice(0, b.size - 9))).rejects.toThrow(); });
  it('goes evenly between two pictures and stays at the ends', () => {
    const m = of([20, 24]), wide = (s: number) => { const d = matteAt(m, s).data.data; let x = 0, w = 0; for (let i = 0; i < S; i++) { const v = d[(32 * S + i) * 4] > 127 ? 1 : 0; x += i * v; w += v; } return x / w; };
    expect(wide(0)).toBeCloseTo(20, 0); expect(wide(1 / 30)).toBeCloseTo(22, 0); expect(wide(1 / 15)).toBeCloseTo(24, 0); expect(wide(9)).toBeCloseTo(24, 0); expect(wide(-1)).toBeCloseTo(20, 0);
  });
});
