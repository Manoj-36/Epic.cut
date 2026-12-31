// The voice that reads a text aloud. Four small networks one after the other: what each word is like, what each sound of the
// line is like, then sound by sound how long, how high and how loud it is said, and at last the sound itself, 24000 samples a second.
// The networks are Mithi Tiny by Oomni (Apache 2.0); how they are run is written here.
type Ort = typeof import('onnxruntime-web/wasm');
type Session = Awaited<ReturnType<Ort['InferenceSession']['create']>>;
interface List { v: 1; langs: string[]; voices: Record<string, number[]>; order: string[]; chars: string; heads: [string, 'q' | 's' | 'f', number[], number][]; parts: Record<string, [number, number]> }
/** One sentence as the networks take it: its sounds as numbers, its words, and which word each sound belongs to (-1 for none). */
export interface Line { ids: number[]; words: string[]; of: number[] }
export interface Manner { voice: string; lang: string; speed?: number; seed?: number; lively?: number }
export const SAY_RATE = 24000;

const BREATH = 7, SPACE = 16, PAUSES = new Set([1, 2, 3, 4, 5, 6, 9, 10, SPACE]), HEADS = 13, D = 192, NONE = 81, FRAME = 0.025;
const erf = (x: number) => { const z = Math.abs(x), t = 1 / (1 + 0.3275911 * z), r = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z); return x < 0 ? -r : r; };
const chance = (seed: number) => { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), 1 | t); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** Numbers in rows, whole ones with a step for each row or plain ones. */
class Rows {
  rows = 1; cols = 0; q: Int8Array | null = null; s = new Float32Array(0); f = new Float32Array(0);
  times(x: Float32Array, plus: Rows) { const { rows, cols, q, s, f } = this, y = new Float32Array(rows); for (let r = 0, o = 0; r < rows; r++, o += cols) { let a = 0; if (q) { for (let c = 0; c < cols; c++) a += q[o + c] * x[c]; a *= s[r]; } else for (let c = 0; c < cols; c++) a += f[o + c] * x[c]; y[r] = a + plus.f[r]; } return y; }
  addTo(x: Float32Array, r: number) { const o = r * this.cols; for (let c = 0; c < this.cols; c++) x[c] += this.q ? this.q[o + c] * this.s[r] : this.f[o + c]; }
}
/** n places along a few values, straight from one to the next. */
const along = (v: number[], n: number, put: (i: number, v: number) => void) => { for (let i = 0; i < n; i++) { const p = Math.min(v.length - 1, Math.max(0, ((i + 0.5) * v.length) / n - 0.5)), j = Math.min(v.length - 2, Math.floor(p)); put(i, v[j] + (v[j + 1] - v[j]) * (p - j)); } };
const within = (x: number, top: number) => Math.min(top, Math.max(0, x));

export class Speaker {
  private ort: Ort; private list: List; private nets: Record<string, Session>; private heads: Record<string, Rows>[]; private chars: Map<string, number>;
  private constructor(ort: Ort, list: List, nets: Record<string, Session>, heads: Record<string, Rows>[], chars: Map<string, number>) { this.ort = ort; this.list = list; this.nets = nets; this.heads = heads; this.chars = chars; }
  static async open(ort: Ort, file: Uint8Array): Promise<Speaker> {
    if (new TextDecoder().decode(file.subarray(0, 4)) !== 'SAY1') throw new Error('This is not the file of the voice.');
    const n = new DataView(file.buffer, file.byteOffset).getUint32(4, true), list = JSON.parse(new TextDecoder().decode(file.subarray(8, 8 + n))) as List, part = (k: string) => { const [at, len] = list.parts[k]; return file.slice(8 + n + at, 8 + n + at + len); };
    const nets: Record<string, Session> = {}; for (const k of ['words', 'reader', 'memory', 'writer', 'sound']) nets[k] = await ort.InferenceSession.create(part(k), { executionProviders: ['wasm'], graphOptimizationLevel: 'basic' });
    const raw = part('heads').buffer, heads = Array.from({ length: HEADS }, (): Record<string, Rows> => ({}));
    for (const [name, kind, shape, at] of list.heads) { const [k, i] = name.split('_'), m = (heads[+i][k] ??= new Rows()); if (kind === 's') m.s = new Float32Array(raw, at, shape[0]); else { [m.rows, m.cols] = shape.length === 2 ? shape : [1, shape[0]]; if (kind === 'q') m.q = new Int8Array(raw, at, m.rows * m.cols); else m.f = new Float32Array(raw, at, m.rows * m.cols); } }
    const s = new Speaker(ort, list, nets, heads, new Map([...list.chars].map((c, i) => [c, i + 2]))); s.english = new TextDecoder().decode(part('english')); return s;
  }
  private floats(v: Float32Array, d: number[]) { return new this.ort.Tensor('float32', v, d); }
  private whole(v: ArrayLike<number>, d: number[]) { return new this.ort.Tensor('int64', BigInt64Array.from(Array.from(v), (x) => BigInt(x)), d); }

  /** The list of English words that came with the voice. */
  english = '';
  /** What each sound of the line is like, seen with its word and the whole line. */
  private async read({ ids, words, of }: Line, lang: number, voice: number) {
    const n = ids.length, like = new Float32Array(n * D), has = new Uint8Array(n);
    if (words.length) {
      const l = words.map((w) => { const c = [...w.normalize('NFC')].slice(0, 24).map((x) => this.chars.get(x) ?? 1); return c.length ? c : [1]; }), wide = Math.max(...l.map((c) => c.length)), flat = new Int32Array(l.length * wide); l.forEach((c, i) => flat.set(c, i * wide));
      const v = (await this.nets.words.run({ chars: this.whole(flat, [1, l.length, wide]), word_mask: new this.ort.Tensor('bool', new Uint8Array(l.length).fill(1), [1, l.length]), lang: this.whole([lang], [1]) })).vec.data as Float32Array;
      for (let i = 0; i < n; i++) { const w = Math.max(0, of[i]); has[i] = of[i] >= 0 ? 1 : 0; like.set(v.subarray(w * D, w * D + D), i * D); }
    }
    return (await this.nets.reader.run({ enc_ids: this.whole(ids, [1, n]), word_vec: this.floats(like, [1, n, D]), has_word: new this.ort.Tensor('bool', has, [1, n]), spk: this.whole([voice], [1]), lang: this.whole([lang], [1]) })).H.data as Float32Array;
  }
  private head(k: number, x: Float32Array) { const h = this.heads[k], a = h.w1.times(x, h.b1); for (let i = 0; i < a.length; i++) a[i] *= 0.5 * (1 + erf(a[i] * Math.SQRT1_2)); return h.w2.times(a, h.b2); }

  /** How each sound is said: how long, whether it hums and from where to where, five heights, three strengths, and whether a breath follows. */
  private async write(ids: number[], like: Float32Array, lively: number, seed: number, on: () => boolean) {
    const luck = chance(seed), n = ids.length, H = this.floats(like, [1, n, D]), m = await this.nets.memory.run({ H }), none = () => this.floats(new Float32Array(0), [2, 1, 4, 0, 48]);
    const pick = (v: Float32Array, t: number) => { let b = 0; for (let i = 1; i < v.length; i++) if (v[i] > v[b]) b = i; if (t <= 0) return b; let z = 0; const p = v.map((x) => { const e = Math.exp((x - v[b]) / t); z += e; return e; }); let u = luck() * z; for (let i = 0; i < p.length; i++) if ((u -= p[i]) <= 0) return i; return b; };
    const queue = ids.map((id, i): [number, number] => [id, i]), out: number[] = [], rows: number[][] = []; let k = none(), v = none(), high = 20, loud = 24;
    for (let q = queue.shift(); q; q = queue.shift()) {
      const [id, i] = q, r = await this.nets.writer.run({ hrow: this.floats(like.slice(i * D, i * D + D), [1, 1, D]), dec_id: this.whole([id], [1, 1]), prev: this.whole(rows.at(-1) ?? new Array(HEADS).fill(0), [1, HEADS]), first: this.floats(Float32Array.of(rows.length ? 0 : 1), [1]), past_k: k, past_v: v, mem_k: m.mem_k as typeof k, mem_v: m.mem_v as typeof k });
      k = r.present_k as typeof k; v = r.present_v as typeof k; const x = Float32Array.from(r.h.data as Float32Array), row: number[] = [];
      for (let h = 0; h < HEADS; h++) {
        let a: number; if (h >= 2 && h <= 8 && !row[1]) a = h >= 4 ? NONE : 0;
        else { a = pick(this.head(h, x), h >= 1 && h <= 3 ? 0 : lively); if (h === 4) a = within(high + a - 80, 80); else if (h >= 5 && h <= 8) a = within(row[h - 1] + a - 80, 80); else if (h === 9) a = within(loud + a - 64, 64); else if (h === 10 || h === 11) a = within(row[h - 1] + a - 64, 64); }
        if (h === 12 && !(PAUSES.has(id) && queue.length)) a = 0; row.push(a); this.heads[h].emb.addTo(x, a);
      }
      out.push(id); rows.push(row); if (row[1]) high = row[8]; loud = row[11]; if (row[12]) queue.unshift([BREATH, i]); if (!on()) return null;
    }
    return { out, rows };
  }

  /** The sound of one line, and when each of its words begins, in seconds. Null when it was called off. */
  async say(line: Line, how: Manner, on = () => true): Promise<{ sound: Float32Array<ArrayBuffer>; words: number[] } | null> {
    const { list } = this, lang = list.langs.indexOf(how.lang), voice = list.order.indexOf(how.voice); if (lang < 0 || voice < 0) throw new Error(`No voice ${how.voice} for ${how.lang}.`);
    const w = await this.write(line.ids, await this.read(line, lang, voice), how.lively ?? 0.7, how.seed ?? 1, on); if (!w) return null; const { out, rows } = w, n = out.length, long = rows.map((r) => r[0]); long[0] = Math.min(2, long[0]); long[n - 1] = Math.min(2, long[n - 1]);
    if (how.speed && how.speed !== 1) { let left = 0; for (let i = 0; i < n; i++) { const x = long[i] / how.speed + left; long[i] = Math.max(0, Math.round(x)); left = x - long[i]; } }
    const T = long.reduce((a, b) => a + b, 0), at = new Float32Array(n * T), high = new Float32Array(2 * T), loud = new Float32Array(2 * T), begins: number[] = []; let s = 0, src = -1;
    for (let i = 0; i < n; i++) {
      if (out[i] !== BREATH || src < 0) src++; const word = line.of[src] ?? -1; if (word >= 0 && word === begins.length) begins.push(s * FRAME);
      const d = long[i], r = rows[i]; if (!d) continue; at.fill(1, i * T + s, i * T + s + d); along(r.slice(9, 12), 2 * d, (j, v) => { loud[2 * s + j] = v / 4 - 6; });
      if (r[1]) { const a = 2 * s + Math.min(r[2], 2 * d), b = 2 * (s + d) - Math.min(r[3], 2 * d); if (b > a) along(r.slice(4, 9), b - a, (j, v) => { high[a + j] = 100 * 2 ** ((v / 2 - 10 + 0.6) / 12); }); } s += d;
    }
    const a = (await this.nets.sound.run({ ids: this.whole(out, [1, n]), aln: this.floats(at, [1, n, T]), f0: this.floats(high, [1, 2 * T]), en: this.floats(loud, [1, 2 * T]), style: this.floats(Float32Array.from(list.voices[how.voice]), [1, 128]) })).audio.data as Float32Array, sound = new Float32Array(a.length); for (let i = 0; i < a.length; i++) sound[i] = Math.max(-1, Math.min(1, a[i]));
    while (begins.length < line.words.length) begins.push(sound.length / SAY_RATE); return { sound, words: begins };
  }
  async close() { for (const n of Object.values(this.nets)) await n.release(); }
}
