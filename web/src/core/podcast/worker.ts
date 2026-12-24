/// <reference lib="webworker" />
// Works out the first cut on a thread of its own, so the window stays alive. Stopping it means ending the worker.
import { type Ready, type Source, cutOf, hear } from './index.ts';
import type { Cut, Wish } from './plan.ts';
declare const self: DedicatedWorkerGlobalScope;
export interface Job { all: Source[]; wish: Wish }
export type Told = { step: number } | { done: { ready: Ready; cut: Cut } } | { bad: string };
self.onmessage = async (e: MessageEvent<Job>) => {
  const say = (m: Told) => self.postMessage(m), { all, wish } = e.data;
  try { const ready = await hear(all, { step: (step) => say({ step: step * 0.8 }) }); say({ step: 0.9 }); const cut = cutOf(all, ready, wish); ready.talk.loud = new Uint8Array(0); say({ done: { ready, cut } }); } catch (x) { say({ bad: (x as Error).message }); }
};
