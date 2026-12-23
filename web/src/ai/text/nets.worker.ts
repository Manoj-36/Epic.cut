/// <reference lib="webworker" />
// Runs the text reader's nets away from the engine. One question at a time, in the order they come.
import { type Ask, type Nets, netsHere } from './nets.ts';

declare const self: DedicatedWorkerGlobalScope;
let nets: Nets, turn: Promise<unknown> = Promise.resolve();
const answer = async (m: Ask) => {
  if (m.do === 'open') { nets = await netsHere(m.base, m.find); return null; }
  return m.do === 'find' ? nets.find(m.f, m.side, m.y0, m.y1, m.single) : m.do === 'latin' ? nets.latin(m.rgb, m.w) : nets.indic(m.ink, m.w, m.h, m.script);
};
self.onmessage = ({ data }: MessageEvent<Ask>) => { turn = turn.then(() => answer(data)).then((v) => self.postMessage({ id: data.id, v }), (e: Error) => self.postMessage({ id: data.id, bad: e.message || 'failed' })); };
