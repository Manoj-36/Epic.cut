import { afterEach, expect, it, vi } from 'vitest';
import { limits } from '../src/ai/room.ts';
const Real = WebAssembly.Memory; afterEach(() => { WebAssembly.Memory = Real; vi.resetModules(); });
it('a phone never asks for more than 2 GB, and everybody goes down step by step', () => {
  expect(limits(65536, false)).toEqual([65536, 32768, 16384, 8192]); expect(limits(65536, true)).toEqual([32768, 16384, 8192]);
});
it('a memory that is refused is asked for once more, smaller', async () => {
  const asked: number[] = []; WebAssembly.Memory = class { constructor(d: WebAssembly.MemoryDescriptor) { asked.push(d.maximum!); if (d.maximum! > 16384) throw new RangeError('Out of memory'); return new Real(d); } } as unknown as typeof WebAssembly.Memory;
  const { makeRoom } = await import('../src/ai/room.ts?refused' as string) as typeof import('../src/ai/room.ts'); makeRoom(false);
  const m = new WebAssembly.Memory({ initial: 16, maximum: 65536, shared: true }); expect(asked).toEqual([65536, 32768, 16384]); expect(m.buffer.byteLength).toBe(16 * 65536);
  asked.length = 0; new WebAssembly.Memory({ initial: 1, maximum: 2 }); expect(asked).toEqual([2]);
});
