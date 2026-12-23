// Which chip does the work of the cut-out. Where the browser offers the graphics chip (WebGPU), one picture is cut on
// both, once per device and version of the models: only if the graphics chip gives the same outline and is clearly
// faster is it used from then on. Any error later puts the work back on the processor without a word.
import gpuFile from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import type { Ort } from '../speech/graphs.ts';
import type { Shelf } from '../speech/shelf.ts';
import { CutoutTracker, type Cutting } from './lib/cutout-track.js';

export type Chip = 'webgpu' | 'wasm';
type Read = (name: string) => Promise<Uint8Array>;
const NOTE = 'epic-cutout-chip', page = (id: string) => new URL(`chip/${encodeURIComponent(id)}`, self.location.origin).href;
/** What was found out before. Null: never tried. */
export const noted = async (id: string): Promise<Chip | null> => { try { const r = await (await caches.open(NOTE)).match(page(id)); return r ? ((await r.text()) as Chip) : null; } catch { return null; } };
export const note = async (id: string, chip: Chip) => { try { await (await caches.open(NOTE)).put(page(id), new Response(chip)); } catch { /* found out again next time */ } };
/** A graphics chip that is only imitated by the processor does not count. */
export const graphicsHere = async () => { try { const a = await (navigator as { gpu?: { requestAdapter: (o?: object) => Promise<{ isFallbackAdapter?: boolean; info?: { isFallbackAdapter?: boolean } } | null> } }).gpu?.requestAdapter({ powerPreference: 'high-performance' }); return !!a && !(a.isFallbackAdapter ?? a.info?.isFallbackAdapter); } catch { return false; } };

let graphic: Promise<Ort> | null = null;
export const onGraphics = async (shelf: Shelf, read: Read): Promise<CutoutTracker> => {
  graphic ??= (async () => { const bytes = await shelf.file(gpuFile, () => {}), ort = (await import('onnxruntime-web/webgpu')) as unknown as Ort; ort.env.logLevel = 'error'; ort.env.wasm.wasmBinary = bytes.buffer as ArrayBuffer; ort.env.wasm.numThreads = 1; return ort; })();
  try { return await CutoutTracker.create(await graphic, read, { executionProviders: ['webgpu'] }, true); } catch (e) { graphic = null; throw e; }
};
/** How much of two answers is the same, from 0 to 1. */
const alike = (a: Cutting, b: Cutting) => { let both = 0, any = 0; for (let i = 0; i < a.mask.length; i++) { const p = a.mask[i] > 0, q = b.mask[i] > 0; if (p && q) both++; if (p || q) any++; } return any ? both / any : 0; };
/** One whole round on a picture, marking and following, and how long following took. Given up when it is plainly too slow. */
const round = async (k: CutoutTracker, px: Uint8ClampedArray, most = Infinity) => {
  const s = k.size; k.reset(); let t = performance.now(); const f = await k.see(px), r = await k.point(f, [[s * 0.22, s * 0.22], [s * 0.78, s * 0.78]], [2, 3]); await k.start(f, r); let ms = performance.now() - t, n = r;
  for (let i = 0; i < 2 && ms < most; i++) { t = performance.now(); const g = await k.see(px); n = await k.next(g); await k.keep(g, n); k.free(g); ms = performance.now() - t; }
  k.free(f); k.reset(); return { first: r, then: n, ms };
};
/** Compares both on a picture that has the object in its middle. The one that lost is closed. */
export const settle = async (id: string, cpu: CutoutTracker, make: () => Promise<CutoutTracker>, px: Uint8ClampedArray): Promise<{ k: CutoutTracker; chip: Chip; ms: [number, number] | null }> => {
  let gpu: CutoutTracker | null = null;
  try {
    const c = await round(cpu, px); gpu = await make(); const g = await round(gpu, px, 15000), like = Math.min(alike(g.first, c.first), alike(g.then, c.then)), good = like > 0.93 && g.ms < c.ms * 0.8; console.info(`cut-out: both chips agree to ${(like * 100).toFixed(1)}%`); void note(id, good ? 'webgpu' : 'wasm');
    if (good) { cpu.close(); return { k: gpu, chip: 'webgpu', ms: [g.ms, c.ms] }; }
    gpu.close(); return { k: cpu, chip: 'wasm', ms: [g.ms, c.ms] };
  } catch (e) { console.info('cut-out stays on the processor:', String(e).slice(0, 200)); gpu?.close(); void note(id, 'wasm'); return { k: cpu, chip: 'wasm', ms: null }; }
};
