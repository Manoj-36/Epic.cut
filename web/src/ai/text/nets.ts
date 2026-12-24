// The nets that find and read letters, behind one small door. They run in a worker of their own, so that searching goes on
// while the video is still being walked through, and their memory is free again the moment the study ends. Where a worker
// cannot start another one, they run right here.
import { Detector, type Line } from './detect.ts';
import { FILES, fetchFile, runtimeOf } from './files.ts';
import type { Frame } from './pixels.ts';
import { LatinReader, TessReader } from './read.ts';
import type { Script } from './script.ts';

export interface Read { text: string; conf: number; at: number[]; each: number[] }
export interface Nets {
  /** Lines of writing between the rows `y0` and `y1` of a frame, and how long that took. */
  find(f: Frame, side: number, y0: number, y1: number, single?: boolean): Promise<{ lines: Line[]; ms: number }>; // single: with the newer finder, better at single letters and big words and good at small sizes; the older one keeps to the edges of small print
  latin(rgb: Float32Array, w: number): Promise<Read>;
  indic(ink: Float32Array, w: number, h: number, script: Exclude<Script, 'latin'>): Promise<{ text: string; conf: number }>;
  close(): void;
  /** Whether they work beside the caller, not in its way. */
  beside: boolean;
}
export type Ask = { id: number; do: 'open'; base: string; find: boolean } | { id: number; do: 'find'; f: Frame; side: number; y0: number; y1: number; single?: boolean } | { id: number; do: 'latin'; rgb: Float32Array; w: number } | { id: number; do: 'indic'; ink: Float32Array; w: number; h: number; script: Exclude<Script, 'latin'> };

/** Loads each part when it is first needed. The finder is needed at once, or not at all. */
export const netsHere = async (base: string, finds = true): Promise<Nets> => {
  const ort = await runtimeOf(base), det = finds ? await Detector.open(ort, await fetchFile(base, FILES.finder)) : null; let det5: Promise<Detector> | null = null, latin: Promise<LatinReader> | null = null, tess: Promise<TessReader> | null = null, last: Promise<unknown> = Promise.resolve();
  // Two lines may be read side by side; the nets take one question at a time.
  const turn = <T>(f: () => Promise<T>): Promise<T> => { const p = last.then(f); last = p.catch(() => {}); return p; };
  return {
    beside: false,
    find: async (f, side, y0, y1, single) => { const d = single ? await (det5 ??= fetchFile(base, FILES.finder5).then((q) => Detector.open(ort, q))) : det!, t = performance.now(), lines = await d.find(f, side, y0, y1); return { lines, ms: performance.now() - t }; },
    latin: (rgb, w) => turn(async () => (await (latin ??= LatinReader.open(ort, base))).read(rgb, w)),
    indic: (ink, w, h, script) => turn(async () => (await (tess ??= TessReader.open(base))).read(ink, w, h, script)),
    close: () => { det?.close(); void det5?.then((d) => d.close(), () => {}); void latin?.then((l) => l.close(), () => {}); void tess?.then((t) => t.close(), () => {}); },
  };
};

const netsBeside = (base: string, find = true) => new Promise<Nets>((ok, no) => {
  const w = new Worker(new URL('./nets.worker.ts', import.meta.url), { type: 'module' }), wait = new Map<number, { ok: (v: never) => void; no: (e: Error) => void }>(); let n = 0, open = false;
  const ask = <T>(m: object, move: Transferable[] = []) => new Promise<T>((ok2, no2) => { wait.set(++n, { ok: ok2 as never, no: no2 }); w.postMessage({ ...m, id: n }, move); });
  const fail = (why: string) => { const e = new Error(why); for (const q of wait.values()) q.no(e); wait.clear(); if (!open) { w.terminate(); no(e); } };
  w.onerror = (e) => { e.preventDefault(); fail(e.message || 'The text reader stopped.'); };
  w.onmessage = ({ data: { id, v, bad } }) => { const q = wait.get(id); wait.delete(id); if (bad) q?.no(new Error(bad)); else q?.ok(v as never); };
  ask({ do: 'open', base, find }).then(() => {
    open = true;
    ok({
      beside: true, close: () => { w.terminate(); fail('cancelled'); },
      find: (f, side, y0, y1, single) => ask({ do: 'find', f, side, y0, y1, single }),
      latin: (rgb, W) => ask({ do: 'latin', rgb, w: W }, [rgb.buffer]),
      indic: (ink, W, h, script) => ask({ do: 'indic', ink, w: W, h, script }, [ink.buffer]),
    });
  }, no);
});
/** Reads lines with one more worker beside the first where the device has cores and memory to spare. `many`: how many further lines are worth beginning early. */
export const helpers = (first: Nets, base: string): Pick<Nets, 'latin' | 'indic' | 'close'> & { many: number } => {
  const n = navigator as { hardwareConcurrency?: number; deviceMemory?: number }, all = [{ nets: first, busy: 0 }]; let over = false;
  const roomy = first.beside && (n.hardwareConcurrency ?? 1) >= 4 && (n.deviceMemory ?? 0) >= 4;
  if (roomy) netsBeside(base, false).then((q) => { if (over) q.close(); else all.push({ nets: q, busy: 0 }); }, () => {});
  const ask = async <T>(f: (q: Nets) => Promise<T>) => { const w = all.reduce((a, b) => (b.busy < a.busy ? b : a)); w.busy++; try { return await f(w.nets); } finally { w.busy--; } };
  return { many: roomy ? 2 : 1, latin: (rgb, w) => ask((q) => q.latin(rgb, w)), indic: (ink, w, h, script) => ask((q) => q.indic(ink, w, h, script)), close: () => { over = true; for (const q of all) if (q.nets !== first) q.nets.close(); } };
};
export const openNets = async (base: string): Promise<Nets> => { if (typeof Worker === 'undefined') return netsHere(base); try { return await netsBeside(base); } catch { return netsHere(base); } };
