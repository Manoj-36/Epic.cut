// The files of the cut-out come to the device by themselves, quietly, while a project with a picture or a video is open, so
// that the tool is there when somebody opens it. They stay, and nothing on the screen speaks of them.
import cpuFile from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import gpuFile from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { chipHere } from './chip.ts';
import { careful } from './track.ts';
import { NoNetwork, Shelf } from '../../ai/speech/shelf.ts';
import { appBase } from '../player.ts';
import { get, player, subscribe } from '../store.ts';

type Files = { path: string; size: number; sha256: string }[];
let here = false, on: Promise<void> | null = null, at = 0; const ears = new Set<(v: number) => void>();
export const toolHere = () => here;
/** Brings in what is missing, once, however many ask. Never fails: the tool itself says what is wrong when it is used. */
export const bringTool = (progress?: (v: number) => void): Promise<void> => {
  if (here) return Promise.resolve(); if (progress) { ears.add(progress); progress(at); }
  on ??= (async () => {
    const base = appBase(), shelf = new Shelf(base, 'epic-cutout-2', 'models/cutout'), r = await fetch(new URL('models/cutout/manifest.json', base), { credentials: 'same-origin' }); if (!r.ok) throw new NoNetwork();
    const l = (await r.json()) as { shared: Files; sizes: Record<string, Files> }, chip = await chipHere(), want = [...l.shared.filter((p) => chip?.half || !p.path.endsWith('encoder-f16.bin')), ...l.sizes[512], ...(!careful() && get().project.assets.some((a) => a.kind === 'image') ? l.sizes[768] : []) /* the finer size is for photos only */].map((p) => ({ ...p })), total = want.reduce((n, p) => n + p.size, 0), had = total - (await shelf.missing(want)).reduce((n, p) => n + p.size, 0);
    const tell = (v: number) => { at = Math.max(at, Math.min(0.99, v)); for (const f of ears) f(at); }; let last = 0;
    await shelf.fetch(want, (n) => { const now = performance.now(); if (now - last > 100) { last = now; tell((had + n) / total); } });
    await new Shelf(base).file(cpuFile, () => {}); if (chip) await shelf.file(gpuFile, () => {}); here = true; console.info('cut-out: its files are here');
  })().catch((e) => { console.info('cut-out: its files are not here yet:', String(e).slice(0, 120)); }).finally(() => { on = null; ears.clear(); });
  return on;
};
/** Waits for a calm moment: the project is open, nothing plays, and the preview has long been drawn. */
export const bringSoon = () => {
  let h = 0, tries = 0; const net = (navigator as { connection?: { saveData?: boolean } }).connection;
  const look = () => { clearTimeout(h); if (here || tries > 3 || net?.saveData || get().view !== 'editor' || !get().project.assets.some((a) => a.kind !== 'audio')) return; h = window.setTimeout(() => { if (player.playing || get().importing.length) { look(); return; } tries++; void bringTool(); }, 6000); };
  subscribe(look); look();
};
