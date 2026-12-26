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
/** `more` starts the workers: until they are there, and where none starts, it is done here. */
export interface Figures { see: (px: Uint8ClampedArray) => Promise<Uint8Array>; more: () => void; close: () => void }
/** `many` workers that take turns, from `more` on: a clip without a person needs none, and each takes up memory. */
export const figures = async (file: Uint8Array, many: number): Promise<Figures> => {
  let here: Promise<Figure> | null = null, over = false; const self1 = async (px: Uint8ClampedArray) => (await (here ??= figureOf(file)))(px);
  interface Job { px: Uint8ClampedArray; ok: (m: Uint8Array) => void; no: (e: unknown) => void } interface Hand { w: Worker; job: Job | null; ready: boolean }
  const line: Job[] = []; let all: Hand[] = [], n = 0; const some = () => all.some((h) => h.ready);
  const pump = () => { for (const h of all) if (h.ready && !h.job && line.length) { const j = (h.job = line.shift()!); h.w.postMessage({ type: 'see', n: ++n, px: j.px } satisfies ToFigure); } if (!some()) for (const j of line.splice(0)) self1(j.px).then(j.ok, j.no); };
  const drop = (h: Hand) => { h.w.terminate(); all = all.filter((x) => x !== h); if (h.job) { line.unshift(h.job); h.job = null; } pump(); };
  return {
    see: (px) => (some() ? new Promise((ok, no) => { line.push({ px, ok, no }); pump(); }) : self1(px)),
    more: () => { if (over || all.length) return; for (let i = 0; i < many; i++) try {
      const w = new Worker(new URL('./figure.worker.ts', import.meta.url), { type: 'module' }), h: Hand = { w, job: null, ready: false }; all.push(h);
      w.onerror = (e) => { e.preventDefault(); drop(h); }; w.onmessage = (e: MessageEvent<FromFigure>) => { const m = e.data; if (m.type === 'bad') { drop(h); return; } if (m.type === 'ready') { h.ready = true; here = null; } else { h.job?.ok(m.m); h.job = null; } pump(); };
      w.postMessage({ type: 'open', file } satisfies ToFigure);
    } catch { /* it goes on here */ } },
    close: () => { over = true; for (const h of all) h.w.terminate(); all = []; here = null; },
  };
};
