// The heavy networks of the cut-out, opened: alone in this worker, or shared with a second one.
import { Desk, type Mind, type Out, eyesOf, keepOf, mindOf, readNet } from './net.ts';
import { graphOf } from './graph.ts';
import type { Files, FromHalf, ToHalf } from './half.worker.ts';

type Keep = ReturnType<typeof keepOf>;
export interface Hands { see: (px: Uint8ClampedArray) => Out; mind: Mind }
export const hands = async (f: Files): Promise<Hands> => { const see = eyesOf(await Desk.open(f.program as BufferSource), readNet(f.eyes), f.size), mind = mindOf(await Desk.open(f.program as BufferSource), readNet(f.mind), f.size / 16); return { see, mind }; };

const keeper = async (f: Files): Promise<Keep> => keepOf(await Desk.open(f.program as BufferSource), readNet(f.keep!), f.size / 16);

/** What the cut-out asks for (lib/cutout.js). `two`: two pictures can be on their way at once. */
type Draw = ReturnType<typeof graphOf>;
const drawer = async (f: Files): Promise<Draw> => graphOf(await Desk.open(f.program.slice() as BufferSource), readNet(f.draw!), ['mask', 'iou', 'score', 'pointer']);
export interface Own { draw: Draw; two: boolean; see: (px: Uint8ClampedArray, after?: number) => Promise<Out>; hurry?: () => void; recall: (feats: Float32Array, mem: Float32Array, pos: Float32Array, at: Int32Array) => Promise<Float32Array>; keep: Keep; close: () => void }
export const alone = async (f: Files): Promise<Own> => {
  const h = await hands(f), keep = await keeper(f), draw = await drawer(f);
  return { two: false, keep, draw, see: async (px) => h.see(px), recall: async (feats, mem, pos, at) => { const m = h.mind, N = feats.length / 256; m.start(mem, pos, at); let x = m.first(feats); for (const r of [0, 1] as const) x = m.round(r, x, 0, N); return m.last(x); }, close: () => {} };
};
const SHARE = 0.5; // of the remembering that stays here; the second worker also does all of the looking
export const shared = async (f: Files): Promise<Own> => {
  const C = 256, mind = mindOf(await Desk.open(f.program.slice() as BufferSource), readNet(f.mind), f.size / 16), keep = await keeper(f), draw = await drawer(f); delete f.keep; delete f.draw;
  return new Promise<Own>((ok, no) => {
    const w = new Worker(new URL('./half.worker.ts', import.meta.url), { type: 'module' }), seen = new Map<number, { ok: (o: Out) => void; no: (e: Error) => void }>(); let n = 0, up = false, rows: { ok: (x: Float32Array) => void; no: (e: Error) => void } | null = null, early: Float32Array[] = [], bad: Error | null = null;
    const fail = (e: Error) => { bad = e; clearTimeout(late); w.terminate(); if (!up) no(e); for (const q of seen.values()) q.no(e); seen.clear(); rows?.no(e); rows = null; }, late = setTimeout(() => fail(new Error('the second part did not start')), 60000);
    const say = (m: ToHalf, move: ArrayBufferLike[]) => w.postMessage(m, move as ArrayBuffer[]), theirs = () => new Promise<Float32Array>((ok, no) => { if (bad) no(bad); else if (early.length) ok(early.shift()!); else rows = { ok, no }; });
    w.onerror = (e) => { e.preventDefault(); fail(new Error(e.message || 'the second part stopped')); };
    w.onmessage = (e: MessageEvent<FromHalf>) => {
      const m = e.data; if (m.type === 'bad') { fail(new Error(m.message)); return; } if (m.type === 'seen') { seen.get(m.n)?.ok(m.out); seen.delete(m.n); return; }
      if (m.type === 'rows') { if (rows) { const q = rows; rows = null; q.ok(m.x); } else early.push(m.x); return; }
      up = true; clearTimeout(late); ok({
        two: true, keep, draw, close: () => fail(new Error('cancelled')),
        hurry: () => say({ type: 'hurry' }, []), see: (px, after = 0) => new Promise((ok, no) => { if (bad) { no(bad); return; } const id = ++n; seen.set(id, { ok, no }); say({ type: 'see', n: id, px, after }, [px.buffer]); }),
        recall: async (feats, mem, pos, at) => {
          const N = feats.length / C, cut = Math.round((N * SHARE) / 6) * 6; early = []; say({ type: 'mind', n: ++n, feats, mem, pos, at, from: cut }, []);
          mind.start(mem, pos, at); let x = mind.first(feats); const a = mind.round(0, x, 0, cut); x.set(a); say({ type: 'rows', x: a }, [a.buffer]); x.set(await theirs(), cut * C);
          const b = mind.round(1, x, 0, cut), y = new Float32Array(N * C); y.set(b); y.set(await theirs(), cut * C); x = y; return mind.last(x);
        },
      });
    };
    say({ type: 'open', ...f }, [f.program.buffer, f.eyes.buffer, f.mind.buffer]);
  });
};
