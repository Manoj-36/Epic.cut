// Reads one line of letters. Latin letters go through PP-OCRv4's small line reader (Apache-2.0), Kannada, Hindi, Tamil,
// Telugu and Malayalam through Tesseract (Apache-2.0). Both run on the device, and each is loaded only when a video needs it.
import type { InferenceSession, Tensor } from 'onnxruntime-web';
import { FILES, LANGS, fetchFile } from './files.ts';
import type { Look } from './look.ts';
import type { Patch } from './pixels.ts';
import { type Script, scriptsOf } from './script.ts';

export interface Reading { text: string; conf: number; script: Script; at?: number[]; others?: string[]; shown?: string } // at: middle of each letter, 0..1 along the line; others: second opinions; shown: what the clean letters alone say
type Ort = { InferenceSession: typeof InferenceSession; Tensor: typeof Tensor };
const EXTRA = '’‘“”…•–—₹€£©°é';

/** Reads Latin letters, digits and signs. The net also knows Chinese; those outputs are left out, but count against the certainty. */
class LatinReader {
  private keep: number[] = [];
  private constructor(private ort: Ort, private net: InferenceSession, private keys: string[]) { keys.forEach((k, i) => { if ((k.length === 1 && k >= ' ' && k <= '~') || EXTRA.includes(k)) this.keep.push(i); }); }
  static async open(ort: Ort, base: string) {
    const [m, k] = await Promise.all([fetchFile(base, FILES.latin), fetchFile(base, FILES.signs)]);
    return new LatinReader(ort, await ort.InferenceSession.create(m, { graphOptimizationLevel: 'all' }), ['', ...new TextDecoder().decode(k).replace(/\r/g, '').replace(/\n$/, '').split('\n'), ' ']);
  }
  /** `rgb`: three planes, 48 rows, values from -1 to 1. */
  async read(rgb: Float32Array, w: number): Promise<{ text: string; conf: number; at: number[] }> {
    const r = await this.net.run({ [this.net.inputNames[0]]: new this.ort.Tensor('float32', rgb, [1, 3, 48, w]) }), o = r[this.net.outputNames[0]], p = o.data as Float32Array, [, T, C] = o.dims;
    let text = '', sum = 0, k = 0, last = 0; const at: number[] = [];
    for (let t = 0; t < T; t++) {
      let b = 0, v = p[t * C]; for (const i of this.keep) if (p[t * C + i] > v) { v = p[t * C + i]; b = i; }
      let other = 0; for (let i = 1; i < C; i++) if (p[t * C + i] > other) other = p[t * C + i];
      if (!b && other > 0.5) { sum += 0; k++; last = 0; continue; } // sure of a letter we cannot use
      if (b && b !== last) { text += this.keys[b]; at.push((t + 0.5) / T); sum += v; k++; }
      last = b;
    }
    o.dispose?.();
    return { text, conf: k ? sum / k : 0, at };
  }
}

interface Tess { FS: { writeFile(n: string, d: Uint8Array): void; unlink(n: string): void }; TessBaseAPI: new () => { Init(p: string | null, l: string, oem: number): number; SetVariable(a: string, b: string): void; SetPageSegMode(m: number): void; SetImageFile(exif?: number, angle?: number): number; Recognize(m: null): number; GetUTF8Text(): string; MeanTextConf(): number; End(): void } }
class TessReader {
  private lang = ''; private api: InstanceType<Tess['TessBaseAPI']> | null = null;
  private constructor(private m: Tess, private base: string) {}
  static async open(base: string) {
    const make = (await import('tesseract.js-core/tesseract-core-simd-lstm.js')).default as unknown as (o: object) => Promise<Tess>;
    return new TessReader(await make({ wasmBinary: await fetchFile(base, FILES.tess), print: () => {}, printErr: () => {} }), base);
  }
  async read(ink: Float32Array, w: number, h: number, script: Exclude<Script, 'latin'>): Promise<{ text: string; conf: number }> {
    const l = LANGS[script];
    if (this.lang !== l.code) {
      let d = await fetchFile(this.base, l.file);
      if (new Uint8Array(d, 0, 2)[0] === 0x1f) d = await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); // some servers unpack .gz by themselves
      this.m.FS.writeFile(`/${l.code}.traineddata`, new Uint8Array(d));
      this.api?.End(); this.api = new this.m.TessBaseAPI(); this.lang = l.code;
      if (this.api.Init('/', l.code, 1)) throw new Error(`The ${l.name} reader did not start.`);
      this.m.FS.unlink(`/${l.code}.traineddata`);
      this.api.SetPageSegMode(7);
    }
    const head = new TextEncoder().encode(`P5\n${w} ${h}\n255\n`), f = new Uint8Array(head.length + w * h); f.set(head);
    for (let i = 0; i < w * h; i++) f[head.length + i] = 255 - Math.max(0, Math.min(1, ink[i])) * 255;
    this.m.FS.writeFile('/input', f);
    this.api!.SetImageFile(1, 0); this.api!.Recognize(null);
    return { text: this.api!.GetUTF8Text().replace(/[\n\r]+/g, ' ').replace(/[|_~=<>\\^{}[\]]/g, '').replace(/\s+/g, ' ').trim(), conf: this.api!.MeanTextConf() / 100 };
  }
  close() { this.api?.End(); this.api = null; }
}

/** Letters as dark ink on white, or a cut-out as it is, resized to `H` rows with a small margin. */
const resize = (src: Float32Array, w: number, h: number, box: [number, number, number, number], H: number, pad: number, empty: number): { d: Float32Array; w: number } => {
  const [x0, y0, x1, y1] = box, k = (H - 2 * pad) / (y1 - y0), W = Math.max(16, Math.round((x1 - x0) * k + 2 * pad)), d = new Float32Array(W * H).fill(empty), area = k < 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = area ? 3 : 1; let s = 0;
    for (let q = 0; q < n; q++) for (let p = 0; p < n; p++) {
      const u = x0 + (x + (p + 0.5) / n - pad) / k - 0.5, v = y0 + (y + (q + 0.5) / n - pad) / k - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
      const g = (X: number, Y: number) => (X < 0 || Y < 0 || X >= w || Y >= h ? empty : src[Y * w + X]);
      s += (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
    }
    d[y * W + x] = s / (n * n);
  }
  return { d, w: W };
};
export const inkBox = (m: ArrayLike<number>, w: number, h: number, on = 0.35): [number, number, number, number] | null => {
  let a = w, b = h, c = 0, d = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x] > on) { if (x < a) a = x; if (x >= c) c = x + 1; if (y < b) b = y; if (y >= d) d = y + 1; }
  return c > a ? [a, b, c, d] : null;
};

/** Puts spaces where the letters stand clearly further apart than their neighbours. */
export const spaced = (text: string, at: number[], m: ArrayLike<number>, w: number, h: number, box: [number, number, number, number]): string => {
  const H = box[3] - box[1], cols: { x: number; g: number }[] = []; let run = 0;
  for (let x = box[0]; x < box[2]; x++) { let on = 0; for (let y = box[1]; y < box[3]; y++) if (m[y * w + x] > 0.4) { on = 1; break; } if (!on) run++; else { if (run) cols.push({ x: x - run / 2, g: run }); run = 0; } }
  void h; if (!cols.length) return text;
  const gs = cols.map((c) => c.g).sort((a, b) => a - b), base = gs[Math.floor(gs.length * 0.4)], letters = [...text], out: string[] = [];
  letters.forEach((c, i) => {
    if (c === ' ') return;
    if (out.length) {
      let j = i - 1, said = false; while (letters[j] === ' ') { said = true; j--; }
      const a = at[j] * w, b = at[i] * w, g = Math.max(0, ...cols.filter((q) => q.x > a && q.x < b).map((q) => q.g));
      if (g > base + H * (said ? 0.07 : 0.2) || (said && g > base * 1.6) || (g > base * 2.3 && g > H * 0.1)) out.push(' ');
    }
    out.push(c);
  });
  return out.join('');
};

export class Reader {
  private latin: Promise<LatinReader> | null = null; private tess: Promise<TessReader> | null = null;
  constructor(private ort: Ort, private base: string, private prefer: string[] = []) {}
  /** Best reading of one line out of its clean letters and, as a second opinion, the plain picture. */
  async line(look: Look | null, raw: Patch, pad: number): Promise<Reading> {
    const { w, h } = raw, box = look && inkBox(look.letters, w, h);
    const latin = await (this.latin ??= LatinReader.open(this.ort, this.base)), all: Reading[] = [];
    const run = async (planes: Float32Array[], W: number) => { const x = new Float32Array(W * 48 * 3); planes.forEach((p, i) => x.set(p, i * W * 48)); return latin.read(x, W); };
    if (look && box) {
      const m = resize(look.letters, w, h, box, 48, 5, 0), v = m.d.map((q) => 1 - 2 * Math.min(1, q)), r = await run([v, v, v], m.w), k = 38 / (box[3] - box[1]);
      const at = r.at.map((q) => (box[0] + (q * m.w - 5) / k) / w);
      all.push({ text: spaced(r.text, at, look.letters, w, h, box), conf: r.conf, script: 'latin', at });
    }
    const shown = all[0]?.conf > 0.5 ? all[0].text.trim() : undefined;
    if (!(all[0]?.conf > 0.94)) {
      const n = w * h, b: [number, number, number, number] = [pad * 0.5, pad * 0.6, w - pad * 0.5, h - pad * 0.6], [Y, U, V] = [0, 1, 2].map((q) => resize(raw.d.subarray(q * n, q * n + n), w, h, b, 48, 0, q ? 128 : 0)), z = (i: number, a: number, c: number) => (Y.d[i] + a * (U.d[i] - 128) + c * (V.d[i] - 128)) / 127.5 - 1;
      const r = await run([Y.d.map((_, i) => z(i, 1.772, 0)), Y.d.map((_, i) => z(i, -0.344, -0.714)), Y.d.map((_, i) => z(i, 0, 1.402))], Y.w), at = r.at.map((q) => (b[0] + q * (b[2] - b[0])) / w);
      all.push({ text: look && box ? spaced(r.text, at, look.letters, w, h, box) : r.text, conf: r.conf * 0.98, script: 'latin', at });
    }
    all.sort((a, b) => b.conf - a.conf);
    if (all.length > 1 && all[0].text.toLowerCase() === all[1].text.toLowerCase()) all[0].conf = Math.min(1, all[0].conf * 1.08);
    if (look && box && !(all[0]?.conf > 0.9 && all[0].text.length > 2)) {
      const rank = scriptsOf(look.letters, w, h), lat = rank.find((r) => r.s === 'latin')!.p;
      const tries = rank.filter((r) => r.s !== 'latin' && r.p > lat - 0.03).map((r) => ({ ...r, p: r.p + (this.prefer.includes(r.s) ? 0.01 : 0) })).sort((a, b) => b.p - a.p).slice(0, 2);
      if (tries.length) {
        const m = resize(look.letters, w, h, box, 64, 12, 0), tess = await (this.tess ??= TessReader.open(this.base));
        for (const [i, r] of tries.entries()) {
          if (i && (r.p < tries[0].p - 0.025 || all[0]?.conf > 0.8)) break;
          const q = await tess.read(m.d, m.w, 64, r.s as Exclude<Script, 'latin'>);
          if (q.text) all.push({ text: q.text, conf: q.conf * (i ? 0.95 : 1) + (rank[0].s === r.s ? 0.1 : 0), script: r.s });
          all.sort((a, b) => b.conf - a.conf);
        }
      }
    }
    const best = all[0] ?? { text: '', conf: 0, script: 'latin' as Script };
    // The reader mixes up small and capital letters of the same shape. A word mostly in capitals is all capitals.
    const caps = (t: string) => t.split(' ').map((q) => { const l = q.replace(/[^a-z]/gi, ''), up = l.replace(/[a-z]/g, '').length; return l.length > 2 && up / l.length > 0.55 ? q.toUpperCase() : q; }).join(' ');
    for (const q of all) if (q.script === 'latin') q.text = caps(q.text);
    const text = best.text.trim();
    return { ...best, text, conf: Math.min(1, best.conf), others: [...new Set(all.slice(1).filter((r) => r.script === best.script && r.conf > 0.55).map((r) => r.text.trim()))].filter((q) => q && q !== text), shown };
  }
  async close() { (await this.tess)?.close(); }
}
