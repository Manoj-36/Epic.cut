// Network files that travel small come back as they were (src/ai/pack.ts, tools/pack-models.py).
// @ts-expect-error the tests run in Node, whose types the app does not install
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { half, unpack } from '../src/ai/pack.ts';

const wide = (h: number) => { const e = (h >> 10) & 31, m = h & 1023; return (h & 0x8000 ? -1 : 1) * (e ? (1 + m / 1024) * 2 ** (e - 15) : m * 2 ** -24); };
describe('packed network files', () => {
  it('rounds to 16 bits like a processor does', () => {
    for (let h = 0; h < 0x7c00; h++) { expect(half(wide(h))).toBe(h); if (h) expect(half(-wide(h))).toBe(h | 0x8000); }
    for (let h = 1; h < 0x7bff; h += 7) { const a = wide(h), b = wide(h + 1); expect(half(a + (b - a) * 0.49)).toBe(h); expect(half(a + (b - a) * 0.51)).toBe(h + 1); expect(half((a + b) / 2)).toBe(h & 1 ? h + 1 : h); } expect(half(1e6)).toBe(0x7c00); expect(half(1e-9)).toBe(0);
  });
  it('puts weights of both widths back in their places, with what lies between', async () => {
    // four bytes, 2 channels of 3 weights in 16 bits, two bytes, 3 weights of 3 channels lying side by side, twice, in 32 bits, one byte
    const parts = [[4, 6, 2, 2, 3, 1], [18, 6, 4, 3, 1, 2]], head = new TextEncoder().encode(JSON.stringify({ size: 43, parts }).padEnd(80)), steps = Float32Array.of(0.5, 2, 1, 0.25, 0.125), a = Int8Array.of(1, -2, 3, 4, -5, 127), b = [1, 300, -300, 2, -1, 32767], rest = Uint8Array.of(9, 8, 7, 6, 5, 4, 3);
    const body = new Uint8Array(8 + head.length + 20 + 6 + 12 + 7); body.set([69, 80, 75, 49]); new DataView(body.buffer).setUint32(4, head.length, true); let o = 8; body.set(head, o); o += head.length; body.set(new Uint8Array(steps.buffer), o); o += 20; body.set(new Uint8Array(a.buffer), o); o += 6; b.forEach((v, i) => { body[o + i] = v; body[o + 6 + i] = v >> 8; }); o += 12; body.set(rest, o);
    for (const f of [body, new Uint8Array(gzipSync(body))]) { const r = await unpack(f), v = new DataView(r.buffer); expect(r.length).toBe(43); expect([...r.subarray(0, 4), ...r.subarray(16, 18), r[42]]).toEqual([...rest]); expect(Array.from({ length: 6 }, (_, i) => wide(v.getUint16(4 + 2 * i, true)))).toEqual([0.5, -1, 1.5, 8, -10, 254]); expect(Array.from({ length: 6 }, (_, i) => v.getFloat32(18 + 4 * i, true))).toEqual([1, 75, -37.5, 2, -0.25, 4095.875]); }
  });
  it('lets anything else through', async () => { const f = Uint8Array.of(8, 7, 6); expect(await unpack(f)).toBe(f); expect([...(await unpack(new Uint8Array(gzipSync(f))))]).toEqual([8, 7, 6]); });
});
