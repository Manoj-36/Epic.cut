// A runtime that lives in other workers. It looks like the real one to the cut-out model, so that nothing there has to
// know: the part that sees the pictures sits in one worker, all that follows from it in a second one.
import type { Ort } from '../speech/graphs.ts';

export interface Part { type: string; data: Float32Array | Int32Array; dims: readonly number[] }
export type Asked = { type: 'open'; id: number; base: string; bytes: Uint8Array; options: object } | { type: 'run'; id: number; session: number; feeds: Record<string, Part> };
export type Told = { id: number; session?: number; inputs?: string[]; out?: Record<string, Part>; error?: string };
type Side = Pick<Worker, 'postMessage' | 'terminate'> & { onmessage: ((e: MessageEvent<Told>) => void) | null; onerror: ((e: ErrorEvent) => void) | null };

class Numbers implements Part {
  constructor(public type: string, public data: Float32Array | Int32Array, public dims: readonly number[]) {}
  async getData() { return this.data; }
  dispose() {}
}
/** An error that is a helper's own, so that the work can be done again without helpers. */
const helper = (m: string) => Object.assign(new Error(m), { name: 'Helper' });
/** Questions to one worker. When it stops, everything still open fails, and all that is asked later. */
class Line {
  private n = 0; private open = new Map<number, { ok: (m: Told) => void; no: (e: Error) => void }>(); private gone: Error | null = null;
  constructor(private w: Side) {
    w.onmessage = (e) => { const q = this.open.get(e.data.id); this.open.delete(e.data.id); if (e.data.error !== undefined) q?.no(helper(e.data.error)); else q?.ok(e.data); };
    w.onerror = (e) => { e.preventDefault?.(); this.end(helper(`A helper stopped: ${e.message || 'unknown'}`)); };
  }
  ask(m: Asked extends infer A ? (A extends Asked ? Omit<A, 'id'> : never) : never, move: Transferable[] = []) { return new Promise<Told>((ok, no) => { if (this.gone) { no(this.gone); return; } const id = ++this.n; this.open.set(id, { ok, no }); this.w.postMessage({ ...m, id }, move); }); }
  end(e = helper('A helper was closed')) { this.gone ??= e; for (const q of this.open.values()) q.no(e); this.open.clear(); this.w.terminate(); }
}
/** `make` starts a worker. The part that sees the pictures is the only one opened with sizes of its own; it gets `eyes` workers, which take the pictures in turn. Everything else shares one more. */
export const farRuntime = (make: () => Side, base: string, eyes = 1): { ort: Ort; end: () => void } => {
  const see = Array.from({ length: eyes }, () => new Line(make())), rest = [new Line(make())], end = () => { for (const l of [...see, ...rest]) l.end(); };
  const InferenceSession = { create: async (bytes: Uint8Array, options: object) => {
    const lines = 'freeDimensionOverrides' in options ? see : rest, all = await Promise.all(lines.map((line) => line.ask({ type: 'open', base, bytes, options }))); let turn = 0;
    return { inputNames: all[0].inputs!, release: async () => end(), run: async (feeds: Record<string, Numbers>) => {
      const plain: Record<string, Part> = {}; for (const k in feeds) plain[k] = { type: feeds[k].type, data: feeds[k].data, dims: feeds[k].dims };
      /* The picture's own numbers (7 MB) are used once, so they are handed over and not copied. */ const k0 = turn++ % lines.length, r = await lines[k0].ask({ type: 'run', session: all[k0].session!, feeds: plain }, feeds.pixels ? [feeds.pixels.data.buffer as ArrayBuffer] : []), out: Record<string, Numbers> = {}; for (const k in r.out) out[k] = new Numbers(r.out[k].type, r.out[k].data, r.out[k].dims); return out;
    } };
  } };
  return { ort: { Tensor: Numbers, InferenceSession, apart: true } as unknown as Ort, end };
};
