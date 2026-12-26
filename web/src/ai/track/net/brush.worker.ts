/// <reference lib="webworker" />
// Reads a stretch of a video and draws what the cut-out asks for, beside the cut-out itself. What the second part (half.worker.ts)
// will look at goes straight there, so that it need not wait until the first one has a moment to pass it on.
import { Media } from '../../../engine/media.ts';
import type { Asset } from '../../../core/model.ts';
import type { Grey } from '../flow.ts';
import { Close, type Moved, type View } from '../reader.ts';
declare const self: DedicatedWorkerGlobalScope;
type R = readonly number[];
export type ToBrush = { type: 'open'; file: Blob; info: Asset; id: string; t: number[]; eyes: MessagePort }
  | { type: 'walk'; w: number; a: number; b: number; back: boolean } | { type: 'where'; q: number; r: R } | { type: 'over'; w: number }
  /** On to picture `goal`. Those before it are kept as `rect`, and called `id` + 1 and so on; `thin`: only every second one, counted from there. The goal itself stays open whole, as `id`. */
  | { type: 'on'; q: number; w: number; goal: number | null; thin: number | null; rect: R; n: number; id: number }
  | { type: 'keep'; from: number; id: number; rect: R; n: number } | { type: 'free'; id: number }
  | { type: 'px' | 'grey'; q: number; id: number; rect: R; n: number } | { type: 'moved'; q: number; id: number; rect: R; n: number; to: Grey[][]; where: Uint8Array } | { type: 'eyes'; ticket: number; id: number; rect: R; n: number; to: number } | { type: 'link'; to: number; port: MessagePort }; // to: 0 is the second part, the others are those that see the shape of a person
export type FromBrush = { type: 'ready' } | { type: 'bad'; message: string } | { type: 'where'; q: number; w: number; n: number }
  | { type: 'on'; q: number; kept: number[]; left: number[]; last: number | null } | { type: 'px'; q: number; px: Uint8ClampedArray } | { type: 'grey'; q: number; grey: Grey[] } | { type: 'moved'; q: number; r: Moved };

const say = (m: FromBrush, move: ArrayBufferLike[] = []) => self.postMessage(m, move as ArrayBuffer[]);
const open = new Map<number, View>(), walks = new Map<number, AsyncGenerator<View>>(), asked = new Map<number, (r: R) => void>(); const ports = new Map<number, MessagePort>(); let src: Close | null = null, asks = 0;
const get = (id: number) => { const v = open.get(id); if (!v) throw new Error('This picture is not open any more.'); return v; };
/** One after the other, so that nothing is asked of a stretch before the picture before is there. */
let line: Promise<unknown> = Promise.resolve();
const walk = async (m: ToBrush): Promise<void> => {
  if (m.type === 'open') { const v = await Media.open(m.file, m.info.name, m.id, m.info); if (!v.packets) throw new Error('Only a video can be followed.'); src = new Close(v, m.t); ports.set(0, m.eyes); say({ type: 'ready' }); return; }
  if (m.type === 'walk') { const { w, a, b } = m; walks.set(w, m.back ? src!.backward(a, b, (n) => new Promise<R>((ok) => { asked.set(++asks, ok); say({ type: 'where', q: asks, w, n }); })) : src!.forward(a, b)); return; }
  if (m.type === 'over') { const it = walks.get(m.w); walks.delete(m.w); await it?.return(undefined); return; }
  if (m.type !== 'on') return;
  const it = walks.get(m.w), kept: number[] = [], left: number[] = []; let last: number | null = null, id = m.id, way = 0; if (it) for (;;) {
    const { value: v, done } = await it.next(); if (done) break; way ||= m.goal === null ? 0 : Math.sign(m.goal - v.i);
    if (m.goal !== null && (m.goal - v.i) * way > 0) { if (m.thin !== null && Math.abs(v.i - m.thin) % 2) left.push(v.i); else { open.set(++id, v.keep(m.rect, m.n)); kept.push(v.i); } continue; }
    last = v.i; open.set(m.id, v.hold!()); break;
  }
  say({ type: 'on', q: m.q, kept, left, last });
};
self.onmessage = (ev: MessageEvent<ToBrush>) => {
  const m = ev.data, bad = (e: unknown) => say({ type: 'bad', message: String((e as Error)?.message ?? e) });
  try {
    if (m.type === 'where') { asked.get(m.q)?.(m.r); asked.delete(m.q); }
    else if (m.type === 'free') { open.get(m.id)?.free(); open.delete(m.id); }
    else if (m.type === 'keep') open.set(m.id, get(m.from).keep(m.rect, m.n));
    else if (m.type === 'px') { const px = get(m.id).grab(m.rect, m.n); say({ type: 'px', q: m.q, px }, [px.buffer]); }
    else if (m.type === 'eyes') { const px = get(m.id).grab(m.rect, m.n); ports.get(m.to)?.postMessage({ ticket: m.ticket, px }, [px.buffer]); }
    else if (m.type === 'link') ports.set(m.to, m.port);
    else if (m.type === 'grey') void get(m.id).grey(m.rect, m.n).then((grey) => say({ type: 'grey', q: m.q, grey }, grey.map((g) => g.v.buffer))).catch(bad);
    else if (m.type === 'moved') void get(m.id).moved(m.rect, m.n, m.to, m.where).then((r) => say({ type: 'moved', q: m.q, r }, [...r.grey.map((g) => g.v.buffer), ...r.ways.flatMap((f) => [f.x.buffer, f.y.buffer, f.off.buffer])])).catch(bad);
    else line = line.then(() => walk(m)).catch(bad);
  } catch (e) { bad(e); }
};
