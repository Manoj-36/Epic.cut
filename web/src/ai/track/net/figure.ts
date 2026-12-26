// The shape of a person in a square picture of 256 pixels, from the small body tracker: rough, but it never forgets a shoe or a raised hand.
import { bodyOf } from './body.ts';
import type { FromFigure, ToFigure } from './figure.worker.ts';
import { Desk, readNet } from './net.ts';
import { program } from './program.ts';

/** 0 to 255 in 256 by 256 cells. */
export type Figure = (px: Uint8ClampedArray) => Uint8Array;
export const figureOf = async (file: Uint8Array): Promise<Figure> => {
  const see = bodyOf(await Desk.open(program()), readNet(file));
  return (px) => {
    let m = 0, n = 0; for (let i = 0; i < px.length; i += 28) if (px[i + 1]) { m += px[i] + px[i + 1] + px[i + 2]; n += 765; } m /= n || 1; // in poor light it sees more in a brighter picture
    return see(px, m > 0.3 || !n ? 1 : Math.min(10, 0.42 / m));
  };
};
/** How to have a picture drawn straight for worker number `to`; the ticket for it comes back. */
export type Send = (to: number) => number;
/** `px`: a picture, or how to get one if it is needed here. `send`: where another part can draw it. `soon`: before all that wait without it. `more` starts the workers and says where each takes drawn pictures: until they are there, and where none starts, it is done here. */
export interface Figures { see: (px: () => Promise<Uint8ClampedArray>, soon?: boolean, send?: Send) => Promise<Uint8Array>; more: (link?: (to: number, port: MessagePort) => void) => void; close: () => void }
/** `many` workers, from `more` on: a clip without a person needs none, and each takes up memory. */
export const figures = async (file: Uint8Array, many: number): Promise<Figures> => {
  let here: Promise<Figure> | null = null, over = false, n = 0; interface Job { px: () => Promise<Uint8ClampedArray>; ok: (m: Uint8Array) => void; no: (e: unknown) => void } interface Hand { w: Worker; to: number; ready: boolean; jobs: Map<number, Job> }
  let all: Hand[] = []; const self1 = async (px: Job['px']) => { const d = await px(); return (await (here ??= figureOf(file)))(d); };
  const drop = (h: Hand) => { h.w.terminate(); all = all.filter((x) => x !== h); for (const j of h.jobs.values()) self1(j.px).then(j.ok, j.no); h.jobs.clear(); };
  return {
    see: async (px, soon = false, send) => {
      const h = all.filter((x) => x.ready).sort((a, b) => a.jobs.size - b.jobs.size)[0]; if (!h) return self1(px); const id = ++n, done = new Promise<Uint8Array>((ok, no) => { h.jobs.set(id, { px, ok, no }); });
      if (send) h.w.postMessage({ type: 'see', n: id, px: send(h.to), soon } satisfies ToFigure); else void px().then((d) => { if (h.jobs.has(id)) h.w.postMessage({ type: 'see', n: id, px: d, soon } satisfies ToFigure); }, (e) => { h.jobs.get(id)?.no(e); h.jobs.delete(id); });
      return done;
    },
    more: (link) => { if (over || all.length) return; for (let i = 0; i < many; i++) try {
      const w = new Worker(new URL('./figure.worker.ts', import.meta.url), { type: 'module' }), h: Hand = { w, to: i, ready: false, jobs: new Map() }, { port1, port2 } = new MessageChannel(); all.push(h); link?.(i, port2);
      w.onerror = (e) => { e.preventDefault(); drop(h); }; w.onmessage = (e: MessageEvent<FromFigure>) => { const m = e.data; if (m.type === 'bad') drop(h); else if (m.type === 'ready') { h.ready = true; here = null; } else { h.jobs.get(m.n)?.ok(m.m); h.jobs.delete(m.n); } };
      w.postMessage({ type: 'open', file, from: port1 } satisfies ToFigure, [port1]);
    } catch { /* it goes on here */ } },
    close: () => { over = true; for (const h of all) h.w.terminate(); all = []; here = null; },
  };
};
