/// <reference lib="webworker" />
// The second pair of hands of the cut-out: it looks at the next picture while the first pair still works on this one, and
// takes over a part of the remembering.
import { breath } from '../breath.ts';
import { fewOf } from './few.ts';
import { type Hands, type Keep, hands, keeper } from './hands.ts';
import type { Out, Part } from './net.ts';
declare const self: DedicatedWorkerGlobalScope;
export interface Files { program: Uint8Array; eyes: Uint8Array; mind: Uint8Array; keep?: Uint8Array; draw?: Uint8Array; size: number }
export type ToHalf = ({ type: 'open' } & Files) | { type: 'see'; n: number; px: Uint8ClampedArray | number; after: number; part?: Part | null } // after: so many `mind`s for the pictures before come first. px: a number is the ticket of one that comes from the drawing part
  | { type: 'eyes'; from: MessagePort } | { type: 'lost' } // where those come from; and that no more will come
  | { type: 'hurry' } // the oldest picture still waiting for such a `mind` is needed now
  | { type: 'mind'; n: number; feats: Float32Array; mem: Float32Array; pos: Float32Array; at: Int32Array; from: number; near?: Uint8Array | null } | { type: 'rows'; x: Float32Array }
  | { type: 'keep'; n: number; feats: Float32Array; mask: Float32Array; byHand: boolean; near?: Uint8Array | null };
export type FromHalf = { type: 'ready' } | { type: 'seen'; n: number; out: Out } | { type: 'rows'; n: number; x: Float32Array } | { type: 'kept'; n: number; tokens: Float32Array; pos: Float32Array } | { type: 'bad'; message: string };

let h: Hands | null = null, keep: Keep | null = null, busy = false, rows1: ((x: Float32Array) => void) | null = null; const early: Float32Array[] = [], line: (ToHalf & { type: 'see' | 'mind' | 'keep' })[] = [], came = new Map<number, Uint8ClampedArray>();
const say = (m: FromHalf, move: ArrayBufferLike[] = []) => self.postMessage(m, move as ArrayBuffer[]);
const pump = async () => {
  if (busy || !h) return; busy = true;
  try {
    for (;;) {
      let i = line.findIndex((q) => q.type === 'mind'); if (i < 0) i = line.findIndex((q) => q.type === 'keep'); if (i < 0) i = line.findIndex((q) => q.type === 'see' && !q.after && (typeof q.px !== 'number' || came.has(q.px))); if (i < 0) break; const [m] = line.splice(i, 1);
      if (m.type === 'see') { const px = typeof m.px === 'number' ? came.get(m.px)! : m.px; if (typeof m.px === 'number') came.delete(m.px); const out = h.see(px, m.part); say({ type: 'seen', n: m.n, out }, Object.values(out).map((v) => v.data.buffer)); await breath(); continue; }
      if (m.type === 'keep') { const r = keep!(m.feats, m.mask, m.byHand, m.near); say({ type: 'kept', n: m.n, tokens: r.tokens, pos: r.pos }, [r.tokens.buffer]); await breath(); continue; }
      const q = h.mind, C = 256, few = m.near ? fewOf(m.near) : null, N = few?.rows.length ?? m.feats.length / C; q.start(m.mem, m.pos, m.at); const x = q.first(m.feats), a = q.round(0, x, m.from, N, few), other = new Promise<Float32Array>((ok) => { if (early.length) ok(early.shift()!); else rows1 = ok; }), y = new Float32Array(N * C); y.set(a, m.from * C); say({ type: 'rows', n: m.n, x: a }, [a.buffer]);
      y.set(await other, 0); const b = q.round(1, few ? few.fill(x, y) : y, m.from, N, few); say({ type: 'rows', n: m.n, x: b }, [b.buffer]); for (const s of line) if (s.type === 'see' && s.after) s.after--;
    }
  } catch (e) { say({ type: 'bad', message: String((e as Error)?.message ?? e) }); } finally { busy = false; }
};
self.onmessage = async (ev: MessageEvent<ToHalf>) => {
  const m = ev.data;
  if (m.type === 'open') { try { const z = await hands(m); keep = await keeper(m); h = z; say({ type: 'ready' }); void pump(); } catch (e) { say({ type: 'bad', message: String((e as Error)?.message ?? e) }); } return; }
  if (m.type === 'rows') { if (rows1) { const f = rows1; rows1 = null; f(m.x); } else early.push(m.x); return; }
  if (m.type === 'hurry') { const s = line.find((q) => q.type === 'see'); if (s?.type === 'see' && s.after) { s.after = 0; void pump(); } return; }
  if (m.type === 'eyes') { came.clear(); m.from.onmessage = (e: MessageEvent<{ ticket: number; px: Uint8ClampedArray }>) => { came.set(e.data.ticket, e.data.px); void pump(); }; return; }
  if (m.type === 'lost') { came.clear(); for (let i = line.length; i--; ) { const q = line[i]; if (q.type === 'see' && typeof q.px === 'number') line.splice(i, 1); } return; }
  line.push(m); void pump();
};
