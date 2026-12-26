/// <reference lib="webworker" />
// Shapes of persons, one picture after the other, beside the cut-out itself. It keeps its own list of what is still to be done,
// so that it need not wait for the cut-out between two of them.
import { breath } from '../breath.ts';
import { type Figure, figureOf } from './figure.ts';
declare const self: DedicatedWorkerGlobalScope;
/** `px`: a number is the ticket of a picture that comes from the drawing part through `from`. `soon`: before all that wait without it. */
export type ToFigure = { type: 'open'; file: Uint8Array; from: MessagePort } | { type: 'see'; n: number; px: Uint8ClampedArray | number; soon: boolean };
export type FromFigure = { type: 'ready' } | { type: 'seen'; n: number; m: Uint8Array } | { type: 'bad'; message: string };
let see: Figure | null = null, busy = false; const line: Extract<ToFigure, { type: 'see' }>[] = [], came = new Map<number, Uint8ClampedArray>(), say = (m: FromFigure, move: ArrayBufferLike[] = []) => self.postMessage(m, move as ArrayBuffer[]);
const bad = (e: unknown) => say({ type: 'bad', message: String((e as Error)?.message ?? e) });
const pump = async () => {
  if (busy || !see) return; busy = true;
  try { for (;;) {
    const here = (q: (typeof line)[0]) => typeof q.px !== 'number' || came.has(q.px); let i = line.findIndex((q) => q.soon && here(q)); if (i < 0) i = line.findIndex(here); if (i < 0) break; const [q] = line.splice(i, 1); let px = q.px as Uint8ClampedArray; if (typeof q.px === 'number') { px = came.get(q.px)!; came.delete(q.px); }
    const m = see(px); say({ type: 'seen', n: q.n, m }, [m.buffer]); await breath();
  } } catch (e) { bad(e); } finally { busy = false; }
};
self.onmessage = async (ev: MessageEvent<ToFigure>) => {
  const m = ev.data; if (m.type === 'see') { line.push(m); void pump(); return; }
  m.from.onmessage = (e: MessageEvent<{ ticket: number; px: Uint8ClampedArray }>) => { came.set(e.data.ticket, e.data.px); void pump(); };
  try { see = await figureOf(m.file); say({ type: 'ready' }); void pump(); } catch (e) { bad(e); }
};
