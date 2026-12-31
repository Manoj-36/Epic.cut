// The network that knows a voice, run piece by piece: it hands on what it remembers from one piece to the next.
import type { Net } from './part.ts';

type Ort = typeof import('onnxruntime-web/wasm');
/** What it remembers: rows and width of each of its nine memories. */
const MEMORY: [number, number][] = [[40, 64], [40, 64], [48, 64], [48, 64], [1, 256], [1, 256], [1, 256], [1, 256], [1, 256]];
export const sessionOf = (ort: Ort, file: Uint8Array) => ort.InferenceSession.create(file, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
/** Begins a new sound. */
export const begin = (ort: Ort, s: Awaited<ReturnType<typeof sessionOf>>): Net => {
  let memory = MEMORY.map(([r, w]) => new ort.Tensor('float32', new Float32Array(r * w), [1, r, w]));
  return async (erb, spec, frames) => {
    const out = await s.run({ erb: new ort.Tensor('float32', erb, [1, 1, frames + 2, 481]), spec: new ort.Tensor('float32', spec, [1, 2, frames + 6, 96]), ...Object.fromEntries(memory.map((m, i) => [`h${i}`, m])) });
    memory = MEMORY.map((_, i) => out[`g${i}`] as typeof memory[number]); return { mask: out.mask.data as Float32Array, mix: out.coefs.data as Float32Array };
  };
};
export const netOf = async (ort: Ort, file: Uint8Array): Promise<Net> => begin(ort, await sessionOf(ort, file));
