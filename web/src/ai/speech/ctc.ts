// Models with a CTC output: one guess per short moment, most of them "nothing". AI4Bharat's Indic Conformer and
// the wav2vec2 family are of this kind. They never invent sentences, and word times come straight from the frames.
import type { Tensor } from 'onnxruntime-web';
import type { Word } from '../../core/words.ts';
import { letters } from '../../core/script.ts';
import type { Piece } from './cutter.ts';
import { RATE, evenWave, logMel } from './dsp.ts';
import { type Graph, type Graphs, floats, logSoftmax, topK } from './graphs.ts';
import { writes } from './languages.ts';
import type { CtcModel } from './manifest.ts';
import { type Spelling, SPACE, type Weights } from './spelling.ts';
import { snap } from './text.ts';
import type { Heard, Hearing } from './whisper.ts';

const add = (a: number, b: number) => (a === -Infinity ? b : b === -Infinity ? a : a > b ? a + Math.log1p(Math.exp(b - a)) : b + Math.log1p(Math.exp(a - b)));

/** The most likely token at every moment, repeats and blanks removed. */
export const greedy = (rows: Float32Array[], blank: number): number[] => {
  const out: number[] = []; let last = blank;
  for (const r of rows) { let k = 0; for (let i = 1; i < r.length; i++) if (r[i] > r[k]) k = i; if (k !== blank && k !== last) out.push(k); last = k; }
  return out;
};

/** Judges texts by their spelling while they are searched for. `tokens`: what each column writes, null for what it does not know. */
export interface Guide { spelling: Spelling; tokens: (number[] | null)[]; weights: Weights }
interface Text { id: number; up: Text | null; next: Map<number, Text>; ctx: number[]; extra: number; b: number; n: number; nb: number; nn: number } // b, n: chance of ending in a blank, or in the last token
/** Adds up all the ways of saying the same text before choosing, which now and then beats the most likely single way. */
export const beamSearch = (rows: Float32Array[], blank: number, width: number, choices = 14, guide?: Guide): number[] => {
  const none = -Infinity, text = (id: number, up: Text | null, ctx: number[], extra: number): Text => ({ id, up, next: new Map(), ctx, extra, b: none, n: none, nb: none, nn: none });
  const longer = (x: Text, c: number) => { let y = x.next.get(c); if (!y) { const g = guide?.spelling.add(x.ctx, guide.tokens[c], guide.weights); y = text(c, x, g?.after ?? x.ctx, x.extra + (g?.score ?? 0)); x.next.set(c, y); } return y; };
  const space = (c: number) => { const t = guide?.tokens[c]; return !!t && t.length === 1 && t[0] === SPACE; }, worth = (x: Text) => add(x.b, x.n) + x.extra, root = text(-1, null, [SPACE], 0);
  root.b = 0;
  let beams = [root];
  for (const r of rows) {
    const top = topK(r, choices).filter(([, v], i) => i < 2 || v > -9), next = new Set<Text>();
    for (const x of beams) {
      const all = add(x.b, x.n);
      x.nb = add(x.nb, all + r[blank]); next.add(x);
      for (const [c, v] of top) {
        if (c === blank || (space(c) && (!x.up || space(x.id)))) continue; // never two spaces, nor one at the front
        if (c === x.id) x.nn = add(x.nn, x.n + v);
        const from = c === x.id ? x.b : all;
        if (from > none) { const y = longer(x, c); y.nn = add(y.nn, from + v); next.add(y); }
      }
    }
    beams = [...next];
    for (const x of beams) { x.b = x.nb; x.n = x.nn; x.nb = x.nn = none; }
    if (beams.length > width) { beams.sort((a, b) => worth(b) - worth(a)); for (const x of beams.splice(width)) x.b = x.n = none; }
  }
  const out: number[] = [];
  for (let x: Text | null = beams.reduce((a, b) => (worth(b) > worth(a) ? b : a)); x?.up; x = x.up) out.unshift(x.id);
  return out;
};

/** When a known row of tokens was said: the best path through the moments. Returns [first, last] frame of each, and how sure. */
export const align = (rows: Float32Array[], ids: number[], blank: number): { from: number; to: number; lp: number }[] => {
  const T = rows.length, S = ids.length * 2 + 1, at = (s: number) => (s & 1 ? ids[s >> 1] : blank), way = new Uint8Array(T * S);
  let v = new Float64Array(S).fill(-Infinity), w = new Float64Array(S);
  if (!T || !ids.length) return [];
  v[0] = rows[0][blank]; v[1] = rows[0][ids[0]];
  for (let t = 1; t < T; t++) {
    w.fill(-Infinity);
    for (let s = Math.max(0, S - 2 * (T - t)); s < Math.min(S, 2 * t + 2); s++) {
      let b = v[s], k = 0;
      if (s > 0 && v[s - 1] > b) { b = v[s - 1]; k = 1; }
      if (s > 1 && s & 1 && at(s) !== at(s - 2) && v[s - 2] > b) { b = v[s - 2]; k = 2; }
      w[s] = b + rows[t][at(s)]; way[t * S + s] = k;
    }
    [v, w] = [w, v];
  }
  const out = ids.map(() => ({ from: -1, to: -1, lp: -Infinity }));
  let s = v[S - 1] > v[S - 2] ? S - 1 : S - 2;
  for (let t = T - 1; t >= 0; t--) { if (s & 1) { const o = out[s >> 1]; o.from = t; if (o.to < 0) o.to = t; o.lp = Math.max(o.lp, rows[t][at(s)]); } s -= way[t * S + s]; }
  return out;
};

export class Ctc implements Hearing {
  batch: number;
  private g: Graphs; private m: CtcModel; private vocab: Map<number, string>; private guide?: Guide;
  /** Columns a language may not use, when all languages share one alphabet. */
  private never: number[] = [];
  constructor(g: Graphs, m: CtcModel, vocab: Map<number, string>, lang: string, spelling?: Spelling) {
    this.g = g; this.m = m; this.vocab = vocab; const { ctc } = m;
    if (ctc.own) this.never = [...vocab].filter(([i, s]) => i !== ctc.blank && s !== ctc.space && !writes(lang, s.split(ctc.space).join(''))).map(([i]) => i);
    if (spelling) this.guide = { spelling, tokens: Array.from({ length: Math.max(...vocab.keys()) + 1 }, (_, i) => spelling.symbols((vocab.get(i) ?? '').split(ctc.space).join(' '))), weights: ctc.spelling ?? { weight: 0.2, bonus: 0.4 } };
    this.batch = g.tight && m.files.head ? 6 : 1;
  }

  private feeds(g: Graph, p: Piece): Record<string, Tensor> {
    const { mel, ctc } = this.m, names = [...g.inputs.keys()], length = names.find((n) => /length|_len/.test(n)), mask = names.find((n) => /mask/.test(n)), main = names.find((n) => n !== length && n !== mask)!;
    const f: Record<string, Tensor> = {};
    if (mel) { const { data, frames } = logMel(p.x, mel); f[main] = g.tensor(main, data, [1, mel.mels, frames]); if (length) f[length] = g.tensor(length, [frames], [1]); } else {
      const x = ctc.even === false ? p.x : evenWave(p.x); f[main] = g.tensor(main, x, [1, x.length]);
      if (length) f[length] = g.tensor(length, [x.length], [1]); if (mask) f[mask] = g.tensor(mask, new Uint8Array(x.length).fill(1), [1, x.length]);
    }
    return f;
  }

  async hear(ps: Piece[], lang: string, o: { careful?: boolean; stop?: () => boolean }): Promise<Heard[]> {
    const first = this.m.files.head ? 'encoder' : 'model', mid: { t: Float32Array; dims: readonly number[] }[] = [];
    const g = await this.g.get(first);
    for (const p of ps) {
      if (o.stop?.()) return ps.map(() => ({ words: [] }));
      const f = this.feeds(g, p), r = await g.run(f), name = g.outputs.find((n) => !/len/.test(n))!, t = r[name];
      mid.push({ t: await floats(t), dims: t.dims }); for (const x of [...Object.values(f), ...Object.values(r)]) x.dispose();
    }
    if (this.m.files.head) {
      const h = await this.g.get('head'), inp = [...h.inputs.keys()][0];
      for (const x of mid) { const f = h.tensor(inp, x.t, [...x.dims]), r = await h.run({ [inp]: f }), t = r[h.outputs[0]]; x.t = await floats(t); x.dims = t.dims; f.dispose(); t.dispose(); }
    }
    return ps.map((p, i) => ({ words: this.read(mid[i].t, mid[i].dims, p, lang, !!o.careful) }));
  }

  /** From the table of guesses to timed words. */
  read(t: Float32Array, dims: readonly number[], p: Piece, lang: string, careful: boolean): Word[] {
    const { ctc } = this.m, V = dims[dims.length - 1], T = Math.min(dims[dims.length - 2], Math.ceil(p.x.length / RATE / ctc.frame) + 1), only = ctc.columns?.[lang]?.flatMap((c) => (Array.isArray(c) ? Array.from({ length: c[1] - c[0] }, (_, i) => c[0] + i) : [c]));
    const rows = Array.from({ length: T }, (_, i) => { const r = only ? Float32Array.from(only, (c) => t[i * V + c]) : t.slice(i * V, (i + 1) * V); for (const c of this.never) r[c] = -Infinity; return logSoftmax(r); });
    const width = careful ? 32 : ctc.beam ?? (this.guide ? 16 : 8), ids = width > 1 || this.guide ? beamSearch(rows, ctc.blank, width, 14, this.guide) : greedy(rows, ctc.blank), when = align(rows, ids, ctc.blank);
    const ws: { text: string; from: number; to: number; lp: number; n: number }[] = [], drop = new Set(ctc.drop ?? ['<unk>', '[UNK]', '<s>', '</s>', '<pad>', '[PAD]']);
    let fresh = true;
    ids.forEach((id, i) => {
      let s = this.vocab.get(id) ?? '';
      if (drop.has(s)) return;
      const lead = s.startsWith(ctc.space), tail = s.length > ctc.space.length && s.endsWith(ctc.space);
      s = s.split(ctc.space).join(' ').trim();
      if (lead) fresh = true;
      if (s) for (const [k, part] of s.split(' ').entries()) {
        const w = ws[ws.length - 1];
        if (fresh || k || !w) ws.push({ text: part, from: when[i].from, to: when[i].to + 1, lp: when[i].lp, n: 1 }); else { w.text += part; w.to = when[i].to + 1; w.lp += when[i].lp; w.n++; }
        fresh = false;
      }
      if (tail) fresh = true;
    });
    // Marks alone are no words. A full stop belongs to the word before; an apostrophe out of nowhere, as sound without speech brings, to none.
    for (let i = ws.length - 1; i >= 0; i--) if (!/[\p{L}\p{N}]/u.test(ws[i].text)) { if (i && /^[.,?!।]+$/.test(ws[i].text)) ws[i - 1].text += ws[i].text; ws.splice(i, 1); }
    // CTC marks the moment a letter is certain, not how long it lasts, so a word is given time by its length, up to the next.
    const out = ws.map((w): Word => ({ text: w.text.normalize('NFC'), start: w.from * ctc.frame, end: Math.max(w.to * ctc.frame, w.from * ctc.frame + 0.07 * letters(w.text).length), p: Math.exp(w.lp / w.n) }));
    return snap(out.map((w, i) => ({ ...w, end: Math.min(w.end, out[i + 1]?.start ?? p.x.length / RATE) })), p.runs);
  }
}
