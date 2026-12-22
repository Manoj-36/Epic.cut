// Thin layer over ONNX Runtime: opens the graphs of a model and hides number formats.
import type { InferenceSession, Tensor } from 'onnxruntime-web';
import type { SpeechModel } from './manifest.ts';

export type Ort = typeof import('onnxruntime-web/wasm');
export type Out = Record<string, Tensor>;

const f16 = new Uint16Array(1);
const toHalf = (v: number) => {
  const a = Math.abs(v), s = v < 0 || Object.is(v, -0) ? 0x8000 : 0;
  if (Number.isNaN(v)) return 0x7e00;
  if (a >= 65520) return s | 0x7c00;
  if (a < 2 ** -14) return s | Math.round(a * 2 ** 24);
  const e = Math.min(15, Math.floor(Math.log2(a))), m = Math.round((a / 2 ** e - 1) * 1024);
  return s | (((e + 15) << 10) + m);
};
const fromHalf = (h: number) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e === 0 ? s * m * 2 ** -24 : e === 31 ? (m ? NaN : s * Infinity) : s * (1 + m / 1024) * 2 ** (e - 15); };
type Halves = { Float16Array?: new (b: ArrayBufferLike) => ArrayLike<number> };
/** Half-precision numbers in whatever form this browser has for them. */
export const halves = (x: ArrayLike<number>) => { const u = new Uint16Array(x.length); for (let i = 0; i < x.length; i++) u[i] = toHalf(x[i]); const F = (globalThis as Halves).Float16Array; return F ? new F(u.buffer) : u; };
/** Any number format of an output as plain floats. */
export const floats = async (t: Tensor): Promise<Float32Array> => {
  const d = (t.location === 'cpu' ? t.data : await t.getData()) as ArrayLike<number> | BigInt64Array;
  if (d instanceof Float32Array) return d;
  if (d instanceof f16.constructor && t.type === 'float16') return Float32Array.from(d as ArrayLike<number>, fromHalf);
  return Float32Array.from(d as ArrayLike<number>, Number);
};

export class Graph {
  inputs = new Map<string, { type: string; shape: readonly (number | string)[] }>();
  outputs: string[];
  private ort: Ort; private s: InferenceSession;
  constructor(ort: Ort, s: InferenceSession) {
    this.ort = ort; this.s = s; this.outputs = [...s.outputNames];
    for (const m of s.inputMetadata) this.inputs.set(m.name, m.isTensor ? { type: m.type, shape: m.shape } : { type: 'float32', shape: [] });
  }
  /** A tensor in the format this input wants. */
  tensor(input: string, data: ArrayLike<number>, dims: number[]): Tensor {
    const type = this.inputs.get(input)?.type ?? 'float32', T = this.ort.Tensor;
    if (type === 'int64') return new T('int64', BigInt64Array.from(data as number[], (v) => BigInt(v)), dims);
    if (type === 'int32') return new T('int32', Int32Array.from(data), dims);
    if (type === 'bool') return new T('bool', Uint8Array.from(data), dims);
    if (type === 'float16') return new T('float16', halves(data) as never, dims);
    return new T('float32', data instanceof Float32Array ? data : Float32Array.from(data), dims);
  }
  run(feeds: Record<string, Tensor>, want?: string[]): Promise<Out> { return (want ? this.s.run(feeds, want) : this.s.run(feeds)) as Promise<Out>; }
  close() { return this.s.release(); }
}

/** Where the files of a model come from: private storage in the app, the disk in the measuring script. */
export type Fetcher = (file: string) => Promise<Uint8Array>;

/** Opens graphs when they are first needed. With `tight` memory only one is ever open. */
export class Graphs {
  private open = new Map<string, Graph>();
  gpu: boolean;
  readonly tight: boolean;
  private ort: Ort; private m: SpeechModel; private read: Fetcher;
  constructor(ort: Ort, m: SpeechModel, read: Fetcher, gpu: boolean, tight: boolean) { this.ort = ort; this.m = m; this.read = read; this.gpu = gpu && m.webgpu !== 'no'; this.tight = tight; }
  /** `keep`: outputs that stay on the graphics chip because they only feed the next step. */
  async get(name: string, keep?: (output: string) => boolean): Promise<Graph> {
    const have = this.open.get(name);
    if (have) return have;
    if (this.tight) await this.close();
    // Files named "encoder.something" hold the weights of the graph "encoder".
    const outside = Object.entries(this.m.files).filter(([k, f]) => k.startsWith(`${name}.`) && f.external);
    const make = async (gpu: boolean) => {
      const externalData = await Promise.all(outside.map(async ([k, f]) => ({ path: f.external!, data: await this.read(k) })));
      const o: InferenceSession.SessionOptions = { executionProviders: gpu ? ['webgpu', 'wasm'] : ['wasm'], ...(externalData.length ? { externalData } : {}), ...(this.tight ? { enableCpuMemArena: false, enableMemPattern: false } : {}) };
      if (gpu && keep) {
        // Output names are only known once the graph is open, so the names it will have are worked out from the usual ones.
        const names = Array.from({ length: 48 }, (_, i) => ['decoder', 'encoder'].flatMap((w) => ['key', 'value'].map((v) => `present.${i}.${w}.${v}`))).flat().filter(keep);
        o.preferredOutputLocation = Object.fromEntries(names.map((n) => [n, 'gpu-buffer' as const]));
      }
      return this.ort.InferenceSession.create(await this.read(name), o);
    };
    let s: InferenceSession;
    try { s = await make(this.gpu); } catch (e) {
      if (!this.gpu || this.m.webgpu === 'needed') throw e;
      console.warn('speech: the graphics chip refused this model, using the processor', e);
      this.gpu = false; s = await make(false);
    }
    const g = new Graph(this.ort, s);
    this.open.set(name, g);
    return g;
  }
  async close() { for (const g of this.open.values()) await g.close(); this.open.clear(); }
}

export const logSoftmax = (x: Float32Array, from = 0, n = x.length): Float32Array => {
  let top = -Infinity; for (let i = from; i < from + n; i++) if (x[i] > top) top = x[i];
  let s = 0; for (let i = from; i < from + n; i++) s += Math.exp(x[i] - top);
  const l = Math.log(s) + top, o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = x[from + i] - l;
  return o;
};
/** The k largest values, best first, as [index, value]. */
export const topK = (x: Float32Array, k: number): [number, number][] => {
  const o: [number, number][] = [];
  for (let i = 0; i < x.length; i++) if (x[i] > -Infinity && (o.length < k || x[i] > o[o.length - 1][1])) { let j = o.length; while (j > 0 && o[j - 1][1] < x[i]) j--; o.splice(j, 0, [i, x[i]]); if (o.length > k) o.pop(); }
  return o;
};
