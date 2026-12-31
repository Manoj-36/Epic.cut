// A video whose decoder breaks off on the way is read on from where it stopped, and given up when it never works.
import { describe, expect, it } from 'vitest';
import { Reader } from '../src/ai/track/reader.ts';

const reader = (once: (a: number, b: number) => AsyncGenerator<{ i: number }>) => Object.assign(Object.create(Reader.prototype) as object, { once }) as unknown as { forward(a: number, b: number): AsyncGenerator<{ i: number }> };
const all = async (g: AsyncGenerator<{ i: number }>) => { const l: number[] = []; for await (const p of g) l.push(p.i); return l; };
describe('reading a video', () => {
  it('goes on where it broke off', async () => {
    let n = 0; const r = reader(async function* (a, b) { n++; for (let i = a; i <= b; i++) { if (n < 3 && i === 4 + n) throw new Error('broke off'); yield { i }; } });
    expect(await all(r.forward(2, 9))).toEqual([2, 3, 4, 5, 6, 7, 8, 9]); expect(n).toBe(3);
  });
  it('gives up when it breaks off at the same place every time', async () => { let n = 0; const r = reader(async function* () { n++; yield* []; throw new Error('cannot be read'); }); await expect(all(r.forward(0, 3))).rejects.toThrow('cannot be read'); expect(n).toBe(4); }, 10000);
  it('stops when nobody asks for more', async () => { let closed = false; const r = reader(async function* () { try { for (let i = 0; ; i++) yield { i }; } finally { closed = true; } }); for await (const p of r.forward(0, 9)) if (p.i === 2) break; expect(closed).toBe(true); });
});
