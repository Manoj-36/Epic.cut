// Which chip does the work of the cut-out. Where the browser offers the graphics chip (WebGPU), one picture is cut on
// both, once per device and version of the models: only if the graphics chip gives the same outline and is clearly
// faster is it used from then on. Any error later puts the work back on the processor without a word.
import gpuFile from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { makeRoom } from '../room.ts';
import type { Ort } from '../speech/graphs.ts';
import type { Shelf } from '../speech/shelf.ts';
import { type Answer, Cutout, Thing } from './lib/cutout.js';

export type Chip = 'webgpu' | 'wasm';
type Read = (name: string) => Promise<Uint8Array>;
const NOTE = 'epic-cutout-chip', page = (id: string) => new URL(`chip/2/${encodeURIComponent(id)}`, self.location.origin).href;
/** What was found out before. Null: never tried. */
export const noted = async (id: string): Promise<Chip | null> => { try { const r = await (await caches.open(NOTE)).match(page(id)); return r ? ((await r.text()) as Chip) : null; } catch { return null; } };
export const note = async (id: string, chip: Chip) => { try { await (await caches.open(NOTE)).put(page(id), new Response(chip)); } catch { /* found out again next time */ } };
/** A graphics chip that is only imitated by the processor does not count. half: it can work with 16-bit numbers. */
export const graphicsHere = async (): Promise<{ half: boolean } | null> => { try { const a = await (navigator as { gpu?: { requestAdapter: (o?: object) => Promise<{ features?: { has: (n: string) => boolean }; isFallbackAdapter?: boolean; info?: { isFallbackAdapter?: boolean } } | null> } }).gpu?.requestAdapter({ powerPreference: 'high-performance' }); return a && !(a.isFallbackAdapter ?? a.info?.isFallbackAdapter) ? { half: !!a.features?.has('shader-f16') } : null; } catch { return null; } };

let graphic: Promise<Ort> | null = null;
export const onGraphics = async (shelf: Shelf, read: Read): Promise<Cutout> => {
  graphic ??= (async () => { makeRoom(); const bytes = await shelf.file(gpuFile, () => {}), ort = (await import('onnxruntime-web/webgpu')) as unknown as Ort; ort.env.logLevel = 'error'; ort.env.wasm.wasmBinary = bytes.buffer as ArrayBuffer; ort.env.wasm.numThreads = 1; return ort; })();
  try { return await Cutout.create(await graphic, read, { executionProviders: ['webgpu'] }); } catch (e) { graphic = null; throw e; }
};
/** How much of two answers is the same, from 0 to 1. */
const alike = (a: Answer, b: Answer) => { let both = 0, any = 0; for (let i = 0; i < a.mask.length; i++) { const p = a.mask[i] > 0, q = b.mask[i] > 0; if (p && q) both++; if (p || q) any++; } return any ? both / any : 0; };
/** One whole round on a picture, marking and following, and how long following took. Given up when it is plainly too slow. */
const round = async (k: Cutout, px: Uint8ClampedArray, most = Infinity) => {
  const s = k.size, one = new Thing(); let t = performance.now(); const f = await k.see(px), r = await k.tap(f, [[s * 0.19, s * 0.19], [s * 0.81, s * 0.81]], [2, 3]); await k.keep(f, one, r, 0, true); let ms = performance.now() - t, n = r;
  for (let i = 0; i < 2 && ms < most; i++) { t = performance.now(); const g = await k.see(px); n = await k.next(g, one); await k.keep(g, one, n, i + 1); k.free(g); ms = performance.now() - t; }
  k.free(f); return { first: r, then: n, ms };
};
/** The graphics chip has to be this much quicker: on the processor several parts work at the same time, and that is more than one round by itself shows. */
const GAIN = 0.5;
/** Compares both on a picture that has the object in its middle. The one that lost is closed. */
export const settle = async (id: string, cpu: Cutout, make: () => Promise<Cutout>, px: Uint8ClampedArray): Promise<{ k: Cutout; chip: Chip; ms: [number, number] | null }> => {
  let gpu: Cutout | null = null;
  try {
    const c = await round(cpu, px); gpu = await make(); const g = await round(gpu, px, 15000), like = Math.min(alike(g.first, c.first), alike(g.then, c.then)), good = like > 0.93 && g.ms < c.ms * GAIN; console.info(`cut-out: both chips agree to ${(like * 100).toFixed(1)}%`); void note(id, good ? 'webgpu' : 'wasm');
    if (good) { void cpu.release(); return { k: gpu, chip: 'webgpu', ms: [g.ms, c.ms] }; }
    void gpu.release(); return { k: cpu, chip: 'wasm', ms: [g.ms, c.ms] };
  } catch (e) { console.info('cut-out stays on the processor:', String(e).slice(0, 200)); void gpu?.release(); void note(id, 'wasm'); return { k: cpu, chip: 'wasm', ms: null }; }
};
