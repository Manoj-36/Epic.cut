/// <reference lib="webworker" />
// Shapes of persons, one picture after the other, beside the cut-out itself.
import { type Figure, figureOf } from './figure.ts';
declare const self: DedicatedWorkerGlobalScope;
export type ToFigure = { type: 'open'; file: Uint8Array } | { type: 'see'; n: number; px: Uint8ClampedArray };
export type FromFigure = { type: 'ready' } | { type: 'seen'; n: number; m: Uint8Array } | { type: 'bad'; message: string };
let see: Promise<Figure> | null = null; const say = (m: FromFigure, move: ArrayBufferLike[] = []) => self.postMessage(m, move as ArrayBuffer[]);
self.onmessage = async (ev: MessageEvent<ToFigure>) => {
  const m = ev.data;
  try { if (m.type === 'open') { see = figureOf(m.file); await see; say({ type: 'ready' }); return; } const r = (await see!)(m.px); say({ type: 'seen', n: m.n, m: r }, [r.buffer]); } catch (e) { say({ type: 'bad', message: String((e as Error)?.message ?? e) }); }
};
