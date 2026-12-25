/// <reference lib="webworker" />
// Works on the stretches of a live recording, one after the other, on a thread of its own. It remembers where it was.
import { type Grown, type LiveFile, type LiveState, grow, newLive } from './live.ts';
import type { Switch } from './switch.ts';
import type { Read } from './fine.ts';
import type { Piece } from './worker.ts';
declare const self: DedicatedWorkerGlobalScope;
export interface LiveJob { files: LiveFile[]; last: boolean; wait: number; log?: Switch[]; pause?: number }
export type LiveTold = { need: number; id: string; from: number; to: number } | { done: Grown } | { bad: string };
const live: LiveState = newLive(), waits = new Map<number, (p: Piece) => void>(), say = (m: LiveTold) => self.postMessage(m); let asks = 0;
const read: Read = async (id, from, secs) => { const n = ++asks, p = await new Promise<Piece>((ok) => { waits.set(n, ok); say({ need: n, id, from, to: from + secs }); }); return p.x && { x: p.x, rate: p.rate, skip: p.skip }; };
self.onmessage = async (e: MessageEvent<LiveJob | Piece>) => {
  if ('n' in e.data) { waits.get(e.data.n)?.(e.data); waits.delete(e.data.n); return; }
  try { const g = await grow(live, e.data.files, { read, last: e.data.last, wait: e.data.wait, log: e.data.log, pause: e.data.pause }); say({ done: { ...g, talk: { ...g.talk, loud: new Uint8Array(0) } } }); } catch (x) { say({ bad: (x as Error).message }); }
};
