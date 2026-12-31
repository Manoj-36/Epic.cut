// The heavy networks of the cut-out, opened: alone in this worker, or shared with a second one.
import { Desk, type Mind, type Out, type Part, eyesOf, keepOf, mindOf, readNet } from './net.ts';
import { fewOf } from './few.ts';
import { graphOf } from './graph.ts';
import type { Files, FromHalf, ToHalf } from './half.worker.ts';

export type Keep = ReturnType<typeof keepOf>;
export interface Hands { see: (px: Uint8ClampedArray, part?: Part | null) => Out; mind: Mind }
export const hands = async (f: Files): Promise<Hands> => { const see = eyesOf(await Desk.open(f.program as BufferSource), readNet(f.eyes), f.size), mind = mindOf(await Desk.open(f.program as BufferSource), readNet(f.mind), f.size / 16); return { see, mind }; };

export const keeper = async (f: Files): Promise<Keep> => keepOf(await Desk.open(f.program as BufferSource), readNet(f.keep!), f.size / 16);

/** What the cut-out asks for (lib/cutout.js). `two`: two pictures can be on their way at once. */
type Draw = ReturnType<typeof graphOf>;
const drawer = async (f: Files): Promise<Draw> => graphOf(await Desk.open(f.program.slice() as BufferSource), readNet(f.draw!), ['mask', 'iou', 'score', 'pointer']);
export interface Own { draw: Draw; two: boolean; see: (px: Uint8ClampedArray | number, after?: number, part?: Part | null) => Promise<Out>; hurry?: () => void; eyes?: () => { port: MessagePort; lost: (e: Error) => void }; recall: (feats: Float32Array, mem: Float32Array, pos: Float32Array, at: Int32Array, near?: Uint8Array | null) => Promise<Float32Array>; keep: (...a: Parameters<Keep>) => ReturnType<Keep> | Promise<ReturnType<Keep>>; close: () => void }
export const alone = async (f: Files): Promise<Own> => {
  const h = await hands(f), keep = await keeper(f), draw = await drawer(f);
  return { two: false, keep, draw, see: async (px, _, part) => h.see(px as Uint8ClampedArray, part), recall: async (feats, mem, pos, at, near) => { const m = h.mind, N = feats.length / 256, few = near ? fewOf(near) : null; m.start(mem, pos, at); let x = m.first(feats); for (const r of [0, 1] as const) x = few ? few.fill(x, m.round(r, x, 0, few.rows.length, few)) : m.round(r, x, 0, N); return m.last(x); }, close: () => {} };
};
const SHARE = 0.6; // of the remembering that stays here; the second worker also does all of the looking and the learning
export const shared = async (f: Files): Promise<Own> => {
  const C = 256, mind = mindOf(await Desk.open(f.program.slice() as BufferSource), readNet(f.mind), f.size / 16), draw = await drawer(f); delete f.draw;
  return new Promise<Own>((ok, no) => {
    const w = new Worker(new URL('./half.worker.ts', import.meta.url), { type: 'module' }), seen = new Map<number, { ok: (o: Out) => void; no: (e: Error) => void }>(); const saved = new Map<number, { ok: (r: ReturnType<Keep>) => void; no: (e: Error) => void }>(); let n = 0, up = false, rows: { ok: (x: Float32Array) => void; no: (e: Error) => void } | null = null, early: Float32Array[] = [], bad: Error | null = null; const far1 = new Set<number>(); // looks at pictures that come from the drawing part
    const fail = (e: Error) => { bad = e; clearTimeout(late); w.terminate(); if (!up) no(e); for (const q of seen.values()) q.no(e); seen.clear(); for (const q of saved.values()) q.no(e); saved.clear(); rows?.no(e); rows = null; }, late = setTimeout(() => fail(new Error('the second part did not start')), 60000);
    const say = (m: ToHalf, move: ArrayBufferLike[]) => w.postMessage(m, move as ArrayBuffer[]), theirs = () => new Promise<Float32Array>((ok, no) => { if (bad) no(bad); else if (early.length) ok(early.shift()!); else rows = { ok, no }; });
    w.onerror = (e) => { e.preventDefault(); fail(new Error(e.message || 'the second part stopped')); };
    w.onmessage = (e: MessageEvent<FromHalf>) => {
      const m = e.data; if (m.type === 'bad') { fail(new Error(m.message)); return; } if (m.type === 'seen') { seen.get(m.n)?.ok(m.out); seen.delete(m.n); far1.delete(m.n); return; }
      if (m.type === 'kept') { saved.get(m.n)?.ok(m); saved.delete(m.n); return; }
      if (m.type === 'rows') { if (rows) { const q = rows; rows = null; q.ok(m.x); } else early.push(m.x); return; }
      up = true; clearTimeout(late); ok({
        two: true, draw, keep: (feats, mask, byHand, near) => new Promise((ok, no) => { if (bad) { no(bad); return; } const id = ++n; saved.set(id, { ok, no }); say({ type: 'keep', n: id, feats, mask, byHand, near }, []); }), close: () => fail(new Error('cancelled')),
        hurry: () => say({ type: 'hurry' }, []), see: (px, after = 0, part) => new Promise((ok, no) => { if (bad) { no(bad); return; } const id = ++n, far = typeof px === 'number'; seen.set(id, { ok, no: (e) => { far1.delete(id); no(e); } }); if (far) far1.add(id); say({ type: 'see', n: id, px, after, part }, far ? [] : [px.buffer]); }),
        // A way for pictures that are drawn by a third part to come straight to the second one.
        eyes: () => { const { port1, port2 } = new MessageChannel(); w.postMessage({ type: 'eyes', from: port1 } satisfies ToHalf, [port1]); return { port: port2, lost: (e) => { w.postMessage({ type: 'lost' } satisfies ToHalf); for (const id of [...far1]) { seen.get(id)?.no(e); seen.delete(id); } far1.clear(); } }; },
        recall: async (feats, mem, pos, at, near) => {
          const few = near ? fewOf(near) : null, N = few?.rows.length ?? feats.length / C, cut = Math.round((N * SHARE) / 6) * 6; early = []; say({ type: 'mind', n: ++n, feats, mem, pos, at, from: cut, near: few && near }, []);
          mind.start(mem, pos, at); let x = mind.first(feats); for (const r of [0, 1] as const) {
            const a = mind.round(r, x, 0, cut, few), y = new Float32Array(N * C); y.set(a); if (!r) say({ type: 'rows', x: a }, [a.buffer]); y.set(await theirs(), cut * C); x = few ? few.fill(x, y) : y;
          } return mind.last(x);
        },
      });
    };
    say({ type: 'open', ...f }, [f.program.buffer, f.eyes.buffer, f.mind.buffer, f.keep!.buffer]);
  });
};
