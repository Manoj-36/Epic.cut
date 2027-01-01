// TinyASR, Telegram's small speech models (github.com/dkaraush/tinyasr, Apache 2.0): one WebAssembly engine and one
// file per family of languages, about 40 MB for Kannada, Tamil, Telugu and Malayalam together. The engine finds the
// speech, hears it and writes it with punctuation and word times; this only moves sound in and words out.
// It is handed pieces of up to 20 s by listen.ts: the engine's own long-file pass can skip a stretch in the middle of
// a long recording, short pieces never do.
import type { Word } from '../../core/words.ts';
import type { Piece } from './cutter.ts';
import { RATE } from './dsp.ts';
import type { English } from './english.ts';
import type { Fetcher } from './graphs.ts';
import type { TinyModel } from './manifest.ts';
import type { Heard, Hearing } from './whisper.ts';

interface Engine {
  memory: WebAssembly.Memory;
  tinyasr_alloc(n: number): number; tinyasr_dealloc(p: number, n: number): void;
  tinyasr_load(a: number, an: number, v: number, vn: number, err: number, en: number): number; tinyasr_free(m: number): void;
  tinyasr_lang_count(m: number): number; tinyasr_lang(m: number, i: number): number;
  tinyasr_file_new(m: number, lang: number, beam: number, err: number, en: number): number;
  tinyasr_file_push(f: number, pcm: number, n: number): void; tinyasr_file_finish(f: number): void;
  tinyasr_file_next(f: number): number; tinyasr_file_free(f: number): void;
}
interface Said { text: string; start: number; end: number }

/** A little module that uses relaxed SIMD: browsers that can't run it get the plain SIMD engine. */
const RELAXED = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 15, 1, 13, 0, 65, 1, 253, 15, 65, 2, 253, 15, 253, 128, 2, 11]);
export const relaxed = () => { try { return WebAssembly.validate(RELAXED); } catch { return false; } };

const unzip = async (b: Uint8Array): Promise<Uint8Array> =>
  b[0] === 0x1f && b[1] === 0x8b ? new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : b;

/** Letters a second below which a piece may have lost words (people say 9 to 15). */
const FEW = 8;
/** How loud a voice usually is (root mean square); one recorded more quietly is turned up to it, louder ones stay as they are. */
const LEVEL = 0.06;
const louder = (p: Piece): Float32Array => {
  let e = 0, n = 0, top = 0; for (const [a, b] of p.runs) for (let i = Math.round(a * RATE); i < Math.min(p.x.length, Math.round(b * RATE)); i++) { e += p.x[i] * p.x[i]; n++; }
  for (const v of p.x) top = Math.max(top, Math.abs(v));
  const g = Math.min(LEVEL / Math.sqrt(e / Math.max(1, n) + 1e-12), 0.95 / (top + 1e-6)); return g > 1.3 ? p.x.map((v) => v * g) : p.x;
};
const TAIL = /^(.*?)([.,!?;:…"'”’)]*)$/su;

export class TinyAsr implements Hearing {
  readonly batch = 1;
  private x: Engine; private id: string; private models: number; private lang: string; private beam: number; private english?: English;
  private constructor(x: Engine, id: string, models: number, lang: string, beam: number, english?: English) { this.x = x; this.id = id; this.models = models; this.lang = lang; this.beam = beam; this.english = english; }

  /** Opens the engine and the language file of a model. */
  static async open(m: TinyModel, read: Fetcher, lang: string, english?: English): Promise<TinyAsr> {
    const engine = relaxed() && m.files.engine ? 'engine' : 'engine.simd';
    if (!m.files[engine]) throw new Error('Captions could not be loaded on this browser.');
    const [asr, vad] = await Promise.all([read('model').then(unzip), read('vad').then(unzip)]), id = m.files[engine].parts.map((p) => p.sha256).join(), had = TinyAsr.spare?.id === id ? TinyAsr.spare.x : null; TinyAsr.spare = null;
    const x = had ?? ((await WebAssembly.instantiate(await read(engine), { env: { now: () => performance.now() / 1000 } })).instance.exports as unknown as Engine);
    const a = put(x, asr), v = put(x, vad), err = x.tinyasr_alloc(512);
    new Uint8Array(x.memory.buffer)[err] = 0;
    const models = x.tinyasr_load(a[0], a[1], v[0], v[1], err, 512);
    x.tinyasr_dealloc(a[0], a[1]); x.tinyasr_dealloc(v[0], v[1]);
    const why = text(x, err); x.tinyasr_dealloc(err, 512);
    if (!models) throw new Error(`Captions could not be loaded: ${why || 'the language file is damaged'}. Try again.`);
    const code = m.tiny?.codes?.[lang] ?? lang, has = Array.from({ length: x.tinyasr_lang_count(models) }, (_, i) => text(x, x.tinyasr_lang(models, i)).toLowerCase());
    if (!has.includes(code.toLowerCase())) { x.tinyasr_free(models); throw new Error('Captions for this language are not in this version of Epic Cut.'); }
    return new TinyAsr(x, id, models, code, m.tiny?.beam ?? 1, english);
  }

  async hear(ps: Piece[], _lang: string, o: { stop?: () => boolean }): Promise<Heard[]> {
    const out: Heard[] = [];
    for (const p of ps) { if (o.stop?.()) { out.push({ words: [] }); continue; } out.push({ words: this.tidy(this.best(p)) }); }
    return out;
  }

  /** Looking further ahead hears clear speech better, but in hurried talk it likes to leave words out. So a piece that came
   *  out with few letters for its length is heard once more the plain way, and that one counts when it holds clearly more. */
  private best(p: Piece): Said[] {
    const x = louder(p), far = this.one(x, this.beam), size = (w: Said[]) => w.reduce((n, v) => n + v.text.trim().length, 0);
    if (this.beam < 2 || size(far) >= FEW * p.x.length / RATE) return far;
    const plain = this.one(x, 1); return size(far) >= 0.9 * size(plain) ? far : plain;
  }

  /** The words of one piece of sound, timed from its start. */
  private one(pcm: Float32Array, beam: number): Said[] {
    const x = this.x, l = put(x, new TextEncoder().encode(`${this.lang}\0`)), err = x.tinyasr_alloc(512);
    new Uint8Array(x.memory.buffer)[err] = 0;
    const f = x.tinyasr_file_new(this.models, l[0], beam, err, 512), why = text(x, err);
    x.tinyasr_dealloc(l[0], l[1]); x.tinyasr_dealloc(err, 512);
    if (!f) throw new Error(`Captions could not start: ${why}`);
    const words: Said[] = [], drain = () => { for (let r; (r = x.tinyasr_file_next(f));) words.push(...(JSON.parse(text(x, r)) as Said[])); };
    try {
      for (let at = 0; at < pcm.length; at += 80000) {
        const c = pcm.subarray(at, Math.min(pcm.length, at + 80000)), p = x.tinyasr_alloc(c.length * 4);
        new Float32Array(x.memory.buffer, p, c.length).set(c); x.tinyasr_file_push(f, p, c.length); x.tinyasr_dealloc(p, c.length * 4); drain();
      }
      x.tinyasr_file_finish(f); drain();
    } finally { x.tinyasr_file_free(f); }
    return words.filter((w) => w.text && w.text.trim());
  }

  /** English words of the language in English letters, with the punctuation the engine wrote kept where it was. */
  private tidy(said: Said[]): Word[] {
    const ws = said.map((w) => { const [, bare, mark] = TAIL.exec(w.text.trim())!; return { text: bare || w.text.trim(), start: w.start, end: w.end, p: 1, mark: bare ? mark.replace(/["'”’]+$/u, '') : '' }; });
    if (!this.english) return ws.map(({ mark, ...w }) => ({ ...w, text: w.text + mark }));
    const marks = new Map(ws.map((w) => [w.end, w.mark]));
    return this.english.tidy(ws.map(({ mark: _, ...w }) => w)).map((w) => ({ ...w, text: w.text + (marks.get(w.end) ?? '') }));
  }

  /** An engine without its language: the next language moves in, so that two never take memory side by side. */
  private static spare: { x: Engine; id: string } | null = null;
  close() { this.x.tinyasr_free(this.models); TinyAsr.spare = { x: this.x, id: this.id }; }
}

const put = (x: Engine, b: Uint8Array): [number, number] => { const p = x.tinyasr_alloc(b.length); new Uint8Array(x.memory.buffer).set(b, p); return [p, b.length]; };
const text = (x: Engine, p: number): string => {
  if (!p) return '';
  const m = new Uint8Array(x.memory.buffer); let e = p; while (m[e]) e++;
  return new TextDecoder().decode(m.subarray(p, e));
};
