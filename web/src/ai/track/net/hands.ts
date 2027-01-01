// The heavy networks of the cut-out, opened: alone in this worker, or shared with a second one.
import { Desk, type Mind, type Out, eyesOf, keepOf, mindOf, readNet } from './net.ts';
import { graphOf } from './graph.ts';
import type { Files, FromHalf, ToHalf } from './half.worker.ts';

type Keep = ReturnType<typeof keepOf>;
export interface Hands { see: (px: Uint8ClampedArray) => Out; mind: Mind }
export const hands = async (f: Files, only?: 'see' | 'mind'): Promise<Hands> => { const none = null as never, see = only === 'mind' ? none : eyesOf(await Desk.open(f.program as BufferSource), readNet(f.eyes), f.size), mind = only === 'see' ? none : mindOf(await Desk.open(f.program as BufferSource), readNet(f.mind), f.size / 16); return { see, mind }; };

export const keeper = async (f: Files): Promise<Keep> => keepOf(await Desk.open(f.program as BufferSource), readNet(f.keep!), f.size / 16);

/** What the cut-out asks for (lib/cutout.js). `two`: two pictures can be on their way at once. */
export type Draw = ReturnType<typeof graphOf>;
export const drawer = async (f: Files): Promise<Draw> => graphOf(await Desk.open(f.program.slice() as BufferSource), readNet(f.draw!), ['mask', 'iou', 'score', 'pointer']);
export interface Own { draw: Draw; two: boolean; see: (px: Uint8ClampedArray | number, after?: number) => Promise<Out>; hurry?: () => void; eyes?: () => { port: MessagePort; lost: (e: Error) => void }; recall: (feats: Float32Array, mem: Float32Array, pos: Float32Array, at: Int32Array, busy?: number) => Promise<Float32Array>; keep: Keep; keepBy?: (feats: Float32Array, mask: Float32Array, byHand: boolean) => Promise<ReturnType<Keep>> /* the same in another part */; nextBy?: (k: number, seen: Out, mem: { mem: Float32Array; pos: Float32Array; at: Int32Array }, ask: Out) => Promise<Out> /* one more look for a second thing, in another part */; close: () => void }
export const alone = async (f: Files): Promise<Own> => {
  const h = await hands(f), keep = await keeper(f), draw = await drawer(f);
  return { two: false, keep, draw, see: async (px) => h.see(px as Uint8ClampedArray), recall: async (feats, mem, pos, at) => { const m = h.mind, N = feats.length / 256; m.start(mem, pos, at); let x = m.first(feats); for (const r of [0, 1] as const) x = m.round(r, x, 0, N); return m.last(x); }, close: () => {} };
};
const SHARE = 0.53; // of the remembering that stays here; the second worker also does all of the looking
export const shared = async (f: Files): Promise<Own> => {
  const C = 256, mind = mindOf(await Desk.open(f.program.slice() as BufferSource), readNet(f.mind), f.size / 16), keep = await keeper(f), draw = await drawer(f); delete f.keep; delete f.draw;
  return new Promise<Own>((ok, no) => {
    const w = new Worker(new URL('./half.worker.ts', import.meta.url), { type: 'module' }), seen = new Map<number, { ok: (o: Out) => void; no: (e: Error) => void }>(); let n = 0, up = false, rows: { ok: (x: Float32Array) => void; no: (e: Error) => void } | null = null, early: Float32Array[] = [], bad: Error | null = null; const far1 = new Set<number>(); // looks at pictures that come from the drawing part
    const fail = (e: Error) => { bad = e; clearTimeout(late); w.terminate(); if (!up) no(e); for (const q of seen.values()) q.no(e); seen.clear(); rows?.no(e); rows = null; }, late = setTimeout(() => fail(new Error('the second part did not start')), 60000);
    const say = (m: ToHalf, move: ArrayBufferLike[]) => w.postMessage(m, move as ArrayBuffer[]), theirs = () => new Promise<Float32Array>((ok, no) => { if (bad) no(bad); else if (early.length) ok(early.shift()!); else rows = { ok, no }; });
    w.onerror = (e) => { e.preventDefault(); fail(new Error(e.message || 'the second part stopped')); };
    w.onmessage = (e: MessageEvent<FromHalf>) => {
      const m = e.data; if (m.type === 'bad') { fail(new Error(m.message)); return; } if (m.type === 'seen') { seen.get(m.n)?.ok(m.out); seen.delete(m.n); far1.delete(m.n); return; }
      if (m.type === 'rows') { if (rows) { const q = rows; rows = null; q.ok(m.x); } else early.push(m.x); return; }
      up = true; clearTimeout(late); ok({
        two: true, keep, draw, close: () => fail(new Error('cancelled')),
        hurry: () => say({ type: 'hurry' }, []), see: (px, after = 0) => new Promise((ok, no) => { if (bad) { no(bad); return; } const id = ++n, far = typeof px === 'number'; seen.set(id, { ok, no: (e) => { far1.delete(id); no(e); } }); if (far) far1.add(id); say({ type: 'see', n: id, px, after }, far ? [] : [px.buffer]); }),
        // A way for pictures that are drawn by a third part to come straight to the second one.
        eyes: () => { const { port1, port2 } = new MessageChannel(); w.postMessage({ type: 'eyes', from: port1 } satisfies ToHalf, [port1]); return { port: port2, lost: (e) => { w.postMessage({ type: 'lost' } satisfies ToHalf); for (const id of [...far1]) { seen.get(id)?.no(e); seen.delete(id); } far1.clear(); } }; },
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

/**
 * For a computer with processors to spare: one part only looks, and `many` more remember. Where two things are followed, each has a part of its own.
 * Those that are left help this one, each for a share of the places. After the first of two rounds everyone needs the rows of all the others, so they come here and go out again as a whole.
 */
export const team = (many: number) => async (f: Files): Promise<Own> => {
  const C = 256, N = (f.size / 16) ** 2, mind = mindOf(await Desk.open(f.program.slice() as BufferSource), readNet(f.mind), f.size / 16), keep = await keeper(f), draw = await drawer(f), none = new Uint8Array(0);
  interface Part { w: Worker; rows: Float32Array[]; wait: ((x: Float32Array) => void) | null }
  let bad: Error | null = null, up = false, n = 0; const all: Worker[] = [], parts: Part[] = [], drawn = new Map<number, { ok: (o: Out) => void; no: (e: Error) => void }>();
  const seen = new Map<number, { ok: (o: Out) => void; no: (e: Error) => void }>(), far1 = new Set<number>(), kept = new Map<number, { ok: (o: ReturnType<Keep>) => void; no: (e: Error) => void }>(), stuck = new Set<(e: Error) => void>();
  const fail = (e: Error) => { if (bad) return; bad = e; for (const w of all) w.terminate(); for (const q of [...seen.values(), ...kept.values(), ...drawn.values()]) q.no(e); seen.clear(); kept.clear(); drawn.clear(); for (const no of stuck) no(e); stuck.clear(); };
  const open = (only: 'see' | 'mind', own: Partial<Files>) => new Promise<Worker>((ok, no) => {
    const w = new Worker(new URL('./half.worker.ts', import.meta.url), { type: 'module' }); all.push(w); const late = setTimeout(() => { const e = new Error('another part did not start'); fail(e); no(e); }, 60000);
    w.onerror = (e) => { e.preventDefault(); const x = new Error(e.message || 'another part stopped'); clearTimeout(late); fail(x); no(x); };
    w.onmessage = (e: MessageEvent<FromHalf>) => { if (e.data.type === 'bad') { const x = new Error(e.data.message); clearTimeout(late); fail(x); no(x); } else if (e.data.type === 'ready') { clearTimeout(late); ok(w); } };
    w.postMessage({ type: 'open', only, program: f.program, eyes: none, mind: none, size: f.size, ...own } satisfies ToHalf);
  });
  try {
    const [eye, ...rest] = await Promise.all([open('see', { eyes: f.eyes }), ...Array.from({ length: many }, () => open('mind', { mind: f.mind, keep: f.keep, draw: f.draw }))]); up = true;
    const listen = (w: Worker, on: (m: FromHalf) => void) => { w.onmessage = (e: MessageEvent<FromHalf>) => (e.data.type === 'bad' ? fail(new Error(e.data.message)) : on(e.data)); w.onerror = (e) => { e.preventDefault(); fail(new Error(e.message || 'another part stopped')); }; };
    listen(eye, (m) => { if (m.type === 'seen') { seen.get(m.n)?.ok(m.out); seen.delete(m.n); far1.delete(m.n); } });
    for (const w of rest) { const p: Part = { w, rows: [], wait: null }; parts.push(p); listen(w, (m) => { if (m.type === 'rows') { if (p.wait) { const g = p.wait; p.wait = null; g(m.x); } else p.rows.push(m.x); } else if (m.type === 'kept') { kept.get(m.n)?.ok(m); kept.delete(m.n); } else if (m.type === 'drawn') { drawn.get(m.n)?.ok(m.out as Out); drawn.delete(m.n); } }); }
    const rows = (p: Part) => new Promise<Float32Array>((ok, no) => { if (bad) { no(bad); return; } const r = p.rows.shift(); if (r) { ok(r); return; } stuck.add(no); p.wait = (x) => { stuck.delete(no); ok(x); }; });
    return {
      two: true, keep, draw, close: () => fail(new Error('cancelled')),
      see: (px) => new Promise((ok, no) => { if (bad) { no(bad); return; } const id = ++n, far = typeof px === 'number'; seen.set(id, { ok, no: (e) => { far1.delete(id); no(e); } }); if (far) far1.add(id); eye.postMessage({ type: 'see', n: id, px, after: 0 } satisfies ToHalf, far ? [] : [(px as Uint8ClampedArray).buffer as ArrayBuffer]); }),
      eyes: () => { const { port1, port2 } = new MessageChannel(); eye.postMessage({ type: 'eyes', from: port1 } satisfies ToHalf, [port1]); return { port: port2, lost: (e) => { eye.postMessage({ type: 'lost' } satisfies ToHalf); for (const id of [...far1]) { seen.get(id)?.no(e); seen.delete(id); } far1.clear(); } }; },
      keepBy: (feats, mask, byHand) => new Promise((ok, no) => { if (bad) { no(bad); return; } const id = ++n; kept.set(id, { ok, no }); parts[0].w.postMessage({ type: 'keep', n: id, feats, mask, byHand } satisfies ToHalf); }),
      nextBy: (k, s, { mem, pos, at }, ask) => new Promise((ok, no) => { if (bad) { no(bad); return; } const id = ++n, bare = (o: Out) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { data: v.data, dims: v.dims }])); drawn.set(id, { ok, no }); parts[k % many].w.postMessage({ type: 'next', n: id, seen: bare(s), mem, pos, at, ask: bare(ask) } satisfies ToHalf); }),
      recall: async (feats, mem, pos, at, busy = 0) => {
        if (bad) throw bad; const help = parts.slice(busy), cut = Array.from({ length: help.length + 2 }, (_, i) => (i > help.length ? N : Math.round((N * i) / (help.length + 1) / 6) * 6)); /* six places go through the program at a time */ help.forEach((p, i) => { p.rows = []; p.w.postMessage({ type: 'part', feats, mem, pos, at, from: cut[i + 1], to: cut[i + 2] } satisfies ToHalf); });
        mind.start(mem, pos, at); let x = mind.first(feats); const join = async (a: Float32Array) => { const y = new Float32Array(N * C); y.set(a); const r = await Promise.all(help.map(rows)); r.forEach((q, i) => y.set(q, cut[i + 1] * C)); return y; };
        x = await join(mind.round(0, x, 0, cut[1])); for (const p of help) p.w.postMessage({ type: 'rows', x } satisfies ToHalf); return mind.last(await join(mind.round(1, x, 0, cut[1])));
      },
    };
  } catch (e) { fail(e as Error); throw e; } finally { if (!up) for (const w of all) w.terminate(); }
};
