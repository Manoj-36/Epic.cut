/// <reference lib="webworker" />
// Runs parts of the cut-out model apart from the worker that reads the pictures, so that the next picture is prepared
// while this one is worked out. It knows nothing of pictures or outlines: numbers in, numbers out.
import cpuFile from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import type { Ort } from '../speech/graphs.ts';
import { Shelf } from '../speech/shelf.ts';
import type { Asked, Part, Told } from './far.ts';
declare const self: DedicatedWorkerGlobalScope;

let runtime: Promise<Ort> | null = null;
const engine = (base: string) => (runtime ??= (async () => {
  const bytes = await new Shelf(base).file(cpuFile, () => {}), ort = (await import('onnxruntime-web/wasm')) as unknown as Ort;
  ort.env.logLevel = 'error'; ort.env.wasm.wasmBinary = bytes.buffer as ArrayBuffer; ort.env.wasm.numThreads = 1; return ort;
})());
interface Session { inputNames: string[]; run: (feeds: Record<string, unknown>) => Promise<Record<string, { type: string; dims: readonly number[]; data: Float32Array; dispose?: () => void }>> }
const open: Session[] = [];
let line: Promise<unknown> = Promise.resolve(); // one after the other: the runtime does not take two at once
const answer = async (m: Asked): Promise<[Told, Transferable[]]> => {
  if (m.type === 'open') { const ort = await engine(m.base), s = (await (ort as unknown as { InferenceSession: { create: (b: Uint8Array, o: object) => Promise<Session> } }).InferenceSession.create(m.bytes, m.options)); open.push(s); return [{ id: m.id, session: open.length - 1, inputs: s.inputNames }, []]; }
  const T = ((await engine('')) as unknown as { Tensor: new (type: string, data: unknown, dims: readonly number[]) => unknown }).Tensor, feeds: Record<string, unknown> = {}; for (const k in m.feeds) feeds[k] = new T(m.feeds[k].type, m.feeds[k].data, m.feeds[k].dims);
  const r = await open[m.session].run(feeds), out: Record<string, Part> = {}, move: Transferable[] = []; for (const k in r) { const data = r[k].data.slice(); out[k] = { type: r[k].type, data, dims: [...r[k].dims] }; move.push(data.buffer); r[k].dispose?.(); }
  return [{ id: m.id, out }, move];
};
self.onmessage = (e: MessageEvent<Asked>) => { const m = e.data; line = line.then(async () => { try { const [r, move] = await answer(m); self.postMessage(r, move); } catch (x) { self.postMessage({ id: m.id, error: String((x as Error)?.message ?? x) } satisfies Told); } }); };
