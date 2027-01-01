// Reads one line of letters. Latin letters go through PP-OCRv4's small line reader (Apache-2.0), Kannada, Hindi, Tamil,
// Telugu and Malayalam through Tesseract (Apache-2.0). Both run on the device, and each is loaded only when a video needs it.
import type { InferenceSession, Tensor } from 'onnxruntime-web';
import type { Nets, Read } from './nets.ts';
import { FILES, LANGS, fetchFile } from './files.ts';
import type { Look } from './look.ts';
import { type Patch, inkBox } from './pixels.ts';
import { type Script, scriptsOf } from './script.ts';
import type { Lexicon } from './lexicon.ts';
import { caps, plain, signsOf } from './words.ts';

export interface Reading { text: string; conf: number; script: Script; at?: number[]; others?: string[]; shown?: string; spaces?: number[]; known: number; sure?: boolean; maybe?: string } // at: middle of each letter, 0..1 along the line; others: second opinions; shown: what the clean letters alone say; spaces, known, sure: see lexicon.ts
type Ort = { InferenceSession: typeof InferenceSession; Tensor: typeof Tensor };
const EXTRA = '’‘“”…•–—₹€£©°é';

/** Reads Latin letters, digits and signs. The net also knows Chinese; those outputs are left out, but count against the certainty. */
export class LatinReader {
  private keep: number[] = [];
  private constructor(private ort: Ort, private net: InferenceSession, private keys: string[]) { keys.forEach((k, i) => { if ((k.length === 1 && k >= ' ' && k <= '~') || EXTRA.includes(k)) this.keep.push(i); }); }
  static async open(ort: Ort, base: string) {
    const [m, k] = await Promise.all([fetchFile(base, FILES.latin), fetchFile(base, FILES.signs)]);
    return new LatinReader(ort, await ort.InferenceSession.create(m, { graphOptimizationLevel: 'all' }), ['', ...new TextDecoder().decode(k).replace(/\r/g, '').replace(/\n$/, '').split('\n'), ' ']);
  }
  /** `rgb`: three planes, 48 rows, values from -1 to 1. */
  async read(rgb: Float32Array, w: number): Promise<{ text: string; conf: number; at: number[]; each: number[] }> {
    const r = await this.net.run({ [this.net.inputNames[0]]: new this.ort.Tensor('float32', rgb, [1, 3, 48, w]) }), o = r[this.net.outputNames[0]], p = o.data as Float32Array, [, T, C] = o.dims;
    let text = '', sum = 0, k = 0, last = 0; const at: number[] = [], each: number[] = [];
    for (let t = 0; t < T; t++) {
      let b = 0, v = p[t * C]; for (const i of this.keep) if (p[t * C + i] > v) { v = p[t * C + i]; b = i; }
      let other = 0; for (let i = 1; i < C; i++) if (p[t * C + i] > other) other = p[t * C + i];
      if (!b && other > 0.5) { sum += 0; k++; last = 0; continue; } // sure of a letter we cannot use
      if (b && b !== last) { text += this.keys[b]; at.push((t + 0.5) / T); each.push(v); sum += v; k++; }
      last = b;
    }
    o.dispose?.();
    return { text, conf: k ? sum / k : 0, at, each };
  }
  close() { void this.net.release(); }
}

interface Tess { FS: { writeFile(n: string, d: Uint8Array): void; unlink(n: string): void }; TessBaseAPI: new () => { Init(p: string | null, l: string, oem: number): number; SetVariable(a: string, b: string): void; SetPageSegMode(m: number): void; SetImageFile(exif?: number, angle?: number): number; Recognize(m: null): number; GetUTF8Text(): string; MeanTextConf(): number; End(): void } }
export class TessReader {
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
export class Reader {
  private pictures = new WeakMap<Patch, Record<number, Promise<Read>>>();
  private vain = 0; // how often another script was tried and Latin letters it was, less the times it was not
  constructor(private nets: Pick<Nets, 'latin' | 'indic'>, private words: Lexicon, private prefer: string[] = []) {}
  /** Best reading of one line out of its clean letters and, as a second opinion, the plain picture. */
  async line(look: Look | null, raw: Patch, pad: number): Promise<Reading> {
    const { w, h } = raw, box = look && inkBox(look.letters, w, h);
    const all: Reading[] = [];
    /** Latin letters with their spaces put right. `clear`: the gaps in the mask can be trusted. */
    const latin = (r: { text: string; at: number[]; each: number[] }, at: number[], conf: number, clear: boolean): Reading => { const q = this.words.spell(signsOf(r.text, at, r.each, clear && look && box ? { m: look.letters, w, h, box } : null)); return { text: q.text, conf, script: 'latin', at, spaces: q.spaces, known: q.known, sure: q.sure, maybe: q.maybe }; };
    const run = async (planes: Float32Array[], W: number) => { const x = new Float32Array(W * 48 * 3); planes.forEach((p, i) => x.set(p, i * W * 48)); return this.nets.latin(x, W); };
    /** The plain picture, read once for each width however many ways there are to cut the letters out of it. `wide`: pulled apart sideways, for very narrow letters. */
    const picture = (wide = 1) => {
      const had = this.pictures.get(raw) ?? {}; this.pictures.set(raw, had);
      return (had[wide] ??= (async () => {
        const n = w * h, b: [number, number, number, number] = [pad * 0.5, pad * 0.6, w - pad * 0.5, h - pad * 0.6], [Y, U, V] = [0, 1, 2].map((q) => { const p = resize(raw.d.subarray(q * n, q * n + n), w, h, b, 48, 0, q ? 128 : 0); if (wide === 1) return p; const W = Math.round(p.w * wide), d = new Float32Array(W * 48); for (let y = 0; y < 48; y++) for (let x = 0; x < W; x++) { const u = Math.max(0, Math.min(p.w - 1.001, (x + 0.5) / wide - 0.5)), i = u | 0; d[y * W + x] = p.d[y * p.w + i] * (1 - u + i) + p.d[y * p.w + i + 1] * (u - i); } return { d, w: W }; }), z = (i: number, a: number, c: number) => (Y.d[i] + a * (U.d[i] - 128) + c * (V.d[i] - 128)) / 127.5 - 1;
        const r = await run([Y.d.map((_, i) => z(i, 1.772, 0)), Y.d.map((_, i) => z(i, -0.344, -0.714)), Y.d.map((_, i) => z(i, 0, 1.402))], Y.w); return { ...r, at: r.at.map((q) => (b[0] + q * (b[2] - b[0])) / w) };
      })());
    };
    const p = await picture(), first = latin(p, p.at, p.conf * 0.98, !look || look.score > 0.5); let shown: string | undefined;
    // Common words, read surely: nothing to add. Else the clean letters are read too.
    if (p.conf > 0.95 && first.known > 0.95 && plain(p.text).length > 3) { all.push(first); shown = p.text.trim(); }
    else {
      if (look && box) {
        const m = resize(look.letters, w, h, box, 48, 5, 0), v = m.d.map((q) => 1 - 2 * Math.min(1, q)), r = await run([v, v, v], m.w), k = 38 / (box[3] - box[1]);
        all.push(latin(r, r.at.map((q) => (box[0] + (q * m.w - 5) / k) / w), r.conf, true));
      }
      shown = all[0]?.conf > 0.5 ? all[0].text.trim() : undefined;
      const whole = !shown || plain(shown).length >= plain(p.text).length * 0.9; // else some letters melt into the picture, and gaps say nothing
      all.push(whole ? first : latin(p, p.at, p.conf * 0.98, false));
      if (Math.max(...all.map((q) => q.conf)) < 0.88 && all.some((q) => q.conf > 0.3)) { const q = await picture(1.8); all.push(latin(q, q.at, q.conf * 0.97, false)); }
    }
    // Of two readings about equally sure, the one that makes words, and the one that left nothing out.
    const most = Math.max(1, ...all.filter((q) => q.conf > 0.85).map((q) => plain(q.text).length)), worth = (q: Reading) => q.conf + q.known * 0.12 + Math.min(1, plain(q.text).length / most) * 0.3;
    all.sort((a, b) => worth(b) - worth(a));
    if (all.length > 1 && all[0].text.toLowerCase() === all[1].text.toLowerCase()) all[0].conf = Math.min(1, all[0].conf * 1.08);
    if (look && box && look.score > 0.42 && !(all[0]?.conf > 0.9 && (all[0].text.length > 2 || all[0].known > 0.9)) && !(all[0]?.known > 0.8 && all[0].conf > 0.8 && all[0].text.length > 4)) {
      const rank = scriptsOf(look.letters, w, h), lat = rank.find((r) => r.s === 'latin')!.p;
      const tries = rank.filter((r) => r.s !== 'latin' && r.p > lat + (this.vain > 4 ? 0.02 : -0.03)).map((r) => ({ ...r, p: r.p + (this.prefer.includes(r.s) ? 0.01 : 0) })).sort((a, b) => b.p - a.p).slice(0, 2);
      if (tries.length) {
        for (const [i, r] of tries.entries()) {
          if (i && (r.p < tries[0].p - 0.025 || all[0]?.conf > 0.8)) break;
          for (const rows of [64, 46]) { const m = resize(look.letters, w, h, box, rows, Math.round(rows * 0.19), 0), q = await this.nets.indic(m.d, m.w, rows, r.s as Exclude<Script, 'latin'>); if (q.text) all.push({ text: q.text, conf: q.conf * (i ? 0.95 : 1) + (rank[0].s === r.s ? 0.1 : 0) - (rows < 60 ? 0.02 : 0), script: r.s, known: 0 }); }
          all.sort((a, b) => b.conf - a.conf);
        }
        this.vain += all[0]?.script === 'latin' || all[0]?.conf < 0.7 ? 1 : -2;
      }
    }
    const best = all[0] ?? { text: '', conf: 0, script: 'latin' as Script, known: 0 };
    for (const q of all) if (q.script === 'latin') q.text = caps(q.text);
    const text = best.text.trim();
    return { ...best, text, conf: Math.min(1, best.conf), others: [...new Set([...all.slice(1).filter((r) => r.script === best.script && r.conf > 0.55).flatMap((r) => [r.text.trim(), r.maybe ?? ''])])].filter((q) => q && q !== text), shown };
  }
}
