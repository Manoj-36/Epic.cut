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
export interface Figures { see: (px: Uint8ClampedArray) => Promise<Uint8Array>; close: () => void }
/** `many` workers that take turns. Where none starts, it is done here. */
export const figures = async (file: Uint8Array, many: number): Promise<Figures> => {
  let here: Promise<Figure> | null = null; const self1 = async (px: Uint8ClampedArray) => (await (here ??= figureOf(file)))(px);
  interface Job { px: Uint8ClampedArray; ok: (m: Uint8Array) => void } const line: Job[] = [], free: { w: Worker; job: Job | null }[] = []; let all: { w: Worker; job: Job | null }[] = [], n = 0;
  const pump = () => { while (line.length && free.length) { const h = free.shift()!, j = (h.job = line.shift()!); h.w.postMessage({ type: 'see', n: ++n, px: j.px } satisfies ToFigure); } if (!all.length) for (const j of line.splice(0)) void self1(j.px).then(j.ok); };
  const drop = (h: { w: Worker; job: Job | null }) => { h.w.terminate(); all = all.filter((x) => x !== h); const i = free.indexOf(h); if (i >= 0) free.splice(i, 1); if (h.job) { line.unshift(h.job); h.job = null; } pump(); };
  await Promise.all(Array.from({ length: many }, () => new Promise<void>((ok) => {
    try {
      const w = new Worker(new URL('./figure.worker.ts', import.meta.url), { type: 'module' }), h: { w: Worker; job: Job | null } = { w, job: null }, late = setTimeout(() => { drop(h); ok(); }, 20000); all.push(h);
      w.onerror = (e) => { e.preventDefault(); clearTimeout(late); drop(h); ok(); };
      w.onmessage = (e: MessageEvent<FromFigure>) => { const m = e.data; if (m.type === 'bad') { clearTimeout(late); drop(h); ok(); return; } if (m.type === 'ready') { clearTimeout(late); ok(); } else { h.job?.ok(m.m); h.job = null; } free.push(h); pump(); };
      w.postMessage({ type: 'open', file } satisfies ToFigure);
    } catch { ok(); }
  })));
  return { see: (px) => (all.length ? new Promise((ok) => { line.push({ px, ok }); pump(); }) : self1(px)), close: () => { for (const h of all) h.w.terminate(); all = []; free.length = 0; } };
};
