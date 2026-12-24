/// <reference lib="webworker" />
// Works out the first cut on a thread of its own, so the window stays alive. Stopping it means ending the worker.
import { type Ready, type Source, cutOf, hear } from './index.ts';
import type { Cut, Wish } from './plan.ts';
import type { Read } from './fine.ts';
import { to16k } from '../../ai/speech/dsp.ts';
declare const self: DedicatedWorkerGlobalScope;
export interface Job { all: Source[]; wish: Wish }
/** A piece of real sound the window was asked for. */
export interface Piece { n: number; x: Float32Array | null; rate: number; skip: number }
export type Told = { step: number } | { need: number; id: string; from: number; to: number } | { done: { ready: Ready; cut: Cut } } | { bad: string };
const waits = new Map<number, (p: Piece) => void>(), say = (m: Told) => self.postMessage(m); let asks = 0;
const read: Read = async (id, from, secs) => { const n = ++asks, p = await new Promise<Piece>((ok) => { waits.set(n, ok); say({ need: n, id, from, to: from + secs }); }); return p.x && to16k(p.x, p.rate, p.skip, Math.round(secs * 16000)); };
self.onmessage = async (e: MessageEvent<Job | Piece>) => {
  if ('n' in e.data) { waits.get(e.data.n)?.(e.data); waits.delete(e.data.n); return; }
  const { all, wish } = e.data;
  try { const ready = await hear(all, { step: (step) => say({ step: step * 0.8 }), read }); say({ step: 0.9 }); const cut = cutOf(all, ready, wish); ready.talk.loud = new Uint8Array(0); say({ done: { ready, cut } }); } catch (x) { say({ bad: (x as Error).message }); }
};
