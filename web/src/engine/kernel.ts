// The study's number kernel in WebAssembly (kernel/src/lib.rs). Gives exactly the numbers of the TypeScript it stands in
// for, only sooner. When it cannot start, for example on an iPhone older than iOS 16.4, nothing changes but the speed.
import type { Align } from './shots.ts';

interface Exports { memory: WebAssembly.Memory; a(): number; b(): number; out(): number; align(light: number, asp: number, wide: number): void; room(w: number, h: number): number; grey(w: number, h: number): number; lines(w: number, h: number): number }
export interface Kernel {
  align: Align;
  /** Greys and seam counts of an RGBA picture. Both are copies. */
  lines(rgba: ArrayLike<number>, w: number, h: number): { g: Uint8Array; rows: Uint8Array; cols: Uint8Array };
}
const N = 48 * 48, BLOCKS = 24;
export const kernelOf = async (bytes: BufferSource): Promise<Kernel> => {
  const k = (await WebAssembly.instantiate(bytes)).instance.exports as unknown as Exports, pa = k.a(), pb = k.b(), po = k.out();
  let mem: ArrayBuffer | null = null, A!: Float32Array, B!: Float32Array, O!: Float64Array;
  const views = () => { if (mem === k.memory.buffer) return; mem = k.memory.buffer; A = new Float32Array(mem, pa, N); B = new Float32Array(mem, pb, N); O = new Float64Array(mem, po, 6); };
  return {
    align: (a, b, light, asp, wide) => { views(); A.set(a); B.set(b); k.align(light, asp, wide ? 1 : 0); return { x: O[0], y: O[1], z: O[2], r: O[3], err: O[4], base: O[5] }; },
    lines: (rgba, w, h) => {
      const p = k.room(w, h); new Uint8Array(k.memory.buffer, p, w * h * 4).set(rgba);
      const q = k.lines(w, h), m = k.memory.buffer;
      return { g: new Uint8Array(m, k.grey(w, h), w * h).slice(), rows: new Uint8Array(m, q, h * BLOCKS).slice(), cols: new Uint8Array(m, q + h * BLOCKS, w * BLOCKS).slice() };
    },
  };
};
let once: Promise<Kernel | null> | null = null;
export const loadKernel = () => (once ??= fetch(new URL('./study.wasm', import.meta.url)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then(kernelOf).catch(() => null));
