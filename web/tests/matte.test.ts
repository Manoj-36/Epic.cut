import { describe, expect, it } from 'vitest';
import { type Outline, matteAt, moved, outlinesOf, packCells, packMatte, placed, readMatte, unpackCells } from '../src/engine/matte.ts';
/** A figure with an arm, w by h cells, soft at its edge. */
const figure = (w: number, h: number, a = 0) => Uint8Array.from({ length: w * h }, (_, i) => { const x = ((i % w) + 0.5) / w - 0.5, y = ((i / w) | 0) / h - 0.5, body = Math.hypot(x / 0.16, y / 0.4) - 1, c = Math.cos(a), s = Math.sin(a), u = x * c + (y + 0.15) * s, v = -x * s + (y + 0.15) * c, arm = Math.max(Math.abs(v) - 0.03, Math.abs(u - 0.2) - 0.2), d = Math.min(body * 0.16, arm) * w; return Math.max(0, Math.min(255, 127 - d * 60)); });
const pic = (t: number, x: number, a = 0): Outline => ({ t, rect: [x, 100, 200, 300], w: 170, h: 256, bytes: packCells(figure(170, 256, a), 170, 256) });
describe('outlines', () => {
  it('come back in 16 steps, and are small', () => {
    for (const [w, h] of [[170, 256], [341, 512], [128, 128], [13, 7]]) { const c = figure(w, h, 0.4), p = packCells(c, w, h), r = unpackCells(p, w, h); let off = 0; for (let i = 0; i < c.length; i++) off = Math.max(off, Math.abs(c[i] - r[i])); expect(off).toBeLessThan(10); console.log(w, h, p.length); if (w === 341) expect(p.length).toBeLessThan(1500); }
    const noise = Uint8Array.from({ length: 90 * 70 }, (_, i) => ((i * 7919) % 16) * 17); expect(unpackCells(packCells(noise, 90, 70), 90, 70)).toEqual(noise);
    for (const v of [0, 255]) expect(unpackCells(packCells(new Uint8Array(400).fill(v), 20, 20), 20, 20)).toEqual(new Uint8Array(400).fill(v));
  });
  it('are read back from a file, any one at once', async () => {
    const b = packMatte(720, 1280, [pic(0, 10), pic(0.1, 30, 0.5)]), m = await readMatte(b); expect([...m.t]).toEqual([0, Math.fround(0.1)]); expect(m.get(1)).toEqual(unpackCells(pic(0, 0, 0.5).bytes, 170, 256));
    const c = await readMatte(packMatte(720, 1280, [pic(0, 10), pic(0.1, 90)])), at = placed(c, matteAt(c, 0.05)); expect(moved(c, 0, 1)[0] * 720).toBeCloseTo(80, 1); expect(at.a[0] * 720).toBeCloseTo(50, 1); expect(at.b[0] * 720).toBeCloseTo(50, 1); expect(at.box[3] * 1280).toBeCloseTo(300, 1); expect((await outlinesOf(b))[1].bytes).toEqual(pic(0, 0, 0.5).bytes);
  });
  it('broken files are refused', async () => { await expect(readMatte(new Blob([new Uint8Array(40)]))).rejects.toThrow(); const b = packMatte(720, 1280, [pic(0, 0)]); await expect(readMatte(b.slice(0, b.size - 9))).rejects.toThrow(); });
  it('files of the first kind still open', async () => {
    const S = 64, n = (S * S) / 2, cells = new Uint8Array(2 * n); cells.fill(0xff, 100, 200); cells.fill(0xff, n + 100, n + 300); const d = cells.slice(); for (let i = 2 * n - 1; i >= n; i--) d[i] ^= d[i - n];
    const head = new Uint8Array(20), v = new DataView(head.buffer); head.set([69, 67, 77, 49]); v.setUint32(4, S, true); v.setUint32(8, 2, true); v.setFloat32(16, 0.5, true);
    const z = await new Response(new Blob([d]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer(), m = await readMatte(new Blob([head, z])); expect([...m.rect.slice(0, 4)]).toEqual([0, 0, 1, 1]); expect(m.get(0)[250]).toBe(255); expect(m.get(0)[450]).toBe(0); expect(m.get(1)[450]).toBe(255);
  });
  it('a moment lies between two pictures and stays at the ends', () => { const m = { t: Float32Array.of(0, 0.1, 2), rect: new Float32Array(12), size: new Uint16Array(6), get: () => new Uint8Array(1) }; expect(matteAt(m, 0.05)).toEqual({ i: 0, j: 1, u: 0.5 }); expect(matteAt(m, -1).u).toBe(0); expect(matteAt(m, 9)).toEqual({ i: 2, j: 2, u: 0 }); expect(matteAt(m, 1)).toEqual({ i: 1, j: 2, u: 0 }); });
});
