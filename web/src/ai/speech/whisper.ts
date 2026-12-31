// Models of the Whisper family: an encoder that listens to 30 seconds, and a decoder that writes token by token.
// The rules around it (what may not be written, when to doubt the result and try again) follow OpenAI's own code.
import type { Tensor } from 'onnxruntime-web';
import type { Word } from '../../core/words.ts';
import type { Piece } from './cutter.ts';
import { RATE, logMel } from './dsp.ts';
import { type Graph, type Graphs, type Out, floats, logSoftmax, topK } from './graphs.ts';
import type { WhisperModel } from './manifest.ts';
import { type ByteText, estimate, loops, snap, stuck } from './text.ts';

export interface Heard { words: Word[]; cut?: boolean } // `cut`: ran out of room before the end of the piece
export interface Hearing { batch: number; hear(ps: Piece[], lang: string, o: { careful?: boolean; stop?: () => boolean }): Promise<Heard[]>; close?(): void }

const FULL = 30 * RATE, ROOM = 448, FRAME = 0.02; // the decoder has 448 places; one encoder step is 20 ms
type Past = Map<string, Tensor>;
interface Hyp { ids: number[]; lps: number[]; sum: number; past: Past; next: Float32Array | null }
interface Take { ids: number[]; lps: number[]; avg: number; cut: boolean; quiet: number }

/** Best path through a table of likenesses, one row per token: when each token is heard. */
export const timeWarp = (m: Float32Array[], frames: number): number[] => {
  const N = m.length, W = frames + 1, cost = new Float32Array((N + 1) * W).fill(Infinity), way = new Uint8Array((N + 1) * W);
  cost[0] = 0;
  for (let j = 1; j <= frames; j++) for (let i = 1; i <= N; i++) {
    const a = cost[(i - 1) * W + j - 1], b = cost[(i - 1) * W + j], c = cost[i * W + j - 1];
    const w = a < b && a < c ? 0 : b < a && b < c ? 1 : 2;
    cost[i * W + j] = (w === 0 ? a : w === 1 ? b : c) - m[i - 1][j - 1]; way[i * W + j] = w;
  }
  const first = new Array<number>(N).fill(0);
  let i = N, j = frames;
  while (i > 0 && j > 0) { first[i - 1] = j - 1; const w = way[i * W + j]; if (w === 0) { i--; j--; } else if (w === 1) i--; else j--; }
  return first;
};

/** Smooths each row with a running median of 7, then compares every moment across the tokens. Same steps as whisper/timing.py. */
export const tidy = (rows: Float32Array[], frames: number): Float32Array[] => {
  const w = new Float64Array(7);
  const s = rows.map((r) => Float32Array.from({ length: frames }, (_, t) => { for (let k = -3; k <= 3; k++) { let q = t + k; if (q < 0) q = -q; if (q >= frames) q = 2 * frames - 2 - q; w[k + 3] = r[Math.max(0, q)]; } return w.sort()[3]; }));
  for (let t = 0; t < frames; t++) {
    let a = 0, d = 0; for (const r of s) a += r[t]; a /= s.length;
    for (const r of s) d += (r[t] - a) ** 2; d = Math.sqrt(d / s.length) || 1;
    for (const r of s) r[t] = (r[t] - a) / d;
  }
  return s;
};

export class Whisper implements Hearing {
  readonly batch: number;
  private g: Graphs; private m: WhisperModel; private tok: ByteText;
  private seed = 1;
  constructor(g: Graphs, m: WhisperModel, tok: ByteText) { this.g = g; this.m = m; this.tok = tok; this.batch = g.tight ? 6 : 1; }

  async hear(ps: Piece[], lang: string, o: { careful?: boolean; stop?: () => boolean }): Promise<Heard[]> {
    const enc = await this.g.get('encoder'), out: { t: Float32Array; dims: readonly number[] }[] = [], inp = [...enc.inputs.keys()][0];
    for (const p of ps) {
      if (o.stop?.()) return ps.map(() => ({ words: [] }));
      const { data, frames } = logMel(p.x.length > FULL ? p.x.subarray(0, FULL) : p.x, this.m.mel, FULL);
      const r = await enc.run({ [inp]: enc.tensor(inp, data, [1, this.m.mel.mels, frames]) }), t = r[enc.outputs[0]];
      out.push({ t: await floats(t), dims: t.dims }); for (const x of Object.values(r)) x.dispose();
    }
    const dec = await this.g.get('decoder', () => true), all: Heard[] = [];
    for (const [i, p] of ps.entries()) { all.push(o.stop?.() ? { words: [] } : await this.write(dec, out[i], p, lang, !!o.careful, o.stop)); out[i].t = new Float32Array(0); }
    return all;
  }

  private async write(dec: Graph, enc: { t: Float32Array; dims: readonly number[] }, p: Piece, lang: string, careful: boolean, stop?: () => boolean): Promise<Heard> {
    const w = this.m.whisper ?? {}, tok = this.tok, name = w.languageToken?.[lang] ?? lang;
    const sot = tok.id('<|startoftranscript|>'), l = w.plain ? undefined : tok.id(`<|${name}|>`), task = tok.id('<|transcribe|>'), no = tok.id('<|notimestamps|>');
    if (sot === undefined || no === undefined) { console.error('speech: the vocabulary is not of the Whisper family'); throw new Error('Captions do not work here. Try again after an update.'); };
    // English-only models have neither languages nor tasks.
    const prompt = [sot, ...(l !== undefined ? [l] : []), ...(l !== undefined && task !== undefined ? [task] : []), no], e = dec.tensor('encoder_hidden_states', enc.t, [...enc.dims]);
    const beam = careful ? Math.max(5, w.beam ?? 5) : w.beam ?? (this.g.tight ? 1 : 3);
    let best: (Take & { rep: boolean }) | null = null;
    // Doubtful results are tried again with a little chance in the choice of words, as Whisper does.
    for (const heat of [0, 0.4, 0.8]) {
      const t = await this.decode(dec, e, prompt, heat ? 1 : beam, heat, stop);
      if (stop?.()) break;
      const said = tok.read(t.ids), rep = loops(said) > 2.4 || stuck(t.ids) >= 0;
      if (t.quiet > 0.6 && t.avg < -1) { best = null; break; } // nobody speaks here
      if (t.cut && !rep) return { words: [], cut: true };
      if (!best || (best.rep && !rep) || (best.rep === rep && t.avg > best.avg)) best = { ...t, rep };
      if (!rep && t.avg > -1) break;
    }
    e.dispose();
    if (!best) return { words: [] };
    const from = stuck(best.ids); if (from >= 0) { best.ids = best.ids.slice(0, from); best.lps = best.lps.slice(0, from); }
    const ws = tok.words(best.ids), sure = (a: number, b: number) => Math.exp(best!.lps.slice(a, b).reduce((n, v) => n + v, 0) / Math.max(1, b - a));
    if (!ws.length) return { words: [] };
    const at = await this.times(dec, enc, prompt, best.ids, p.x.length / RATE);
    if (!at) return { words: estimate(ws.map((q) => q.text), p.runs).map((q, i) => ({ ...q, p: sure(ws[i].from, ws[i].to) })) };
    return { words: snap(ws.map((q) => ({ text: q.text, start: at[q.from], end: Math.max(at[q.to], at[q.from] + 0.02), p: sure(q.from, q.to) })), p.runs) };
  }

  /** One step: feeds the tokens the graph has not seen yet and returns the scores for the next one. */
  private async step(dec: Graph, enc: Tensor, ids: number[], past: Past | null): Promise<{ last: Float32Array; first: Float32Array | null; past: Past }> {
    const names = [...dec.inputs.keys()].filter((n) => n.startsWith('past_key_values.')), fresh = past && names.length ? ids.slice(-1) : ids, at = ids.length - fresh.length;
    const feeds: Record<string, Tensor> = {}, mine: Tensor[] = [];
    const put = (n: string, d: ArrayLike<number>, dims: number[]) => { feeds[n] = dec.tensor(n, d, dims); mine.push(feeds[n]); };
    for (const n of dec.inputs.keys()) {
      if (n === 'input_ids' || n === 'decoder_input_ids') put(n, fresh, [1, fresh.length]);
      else if (n === 'encoder_hidden_states') feeds[n] = enc;
      else if (n === 'use_cache_branch') put(n, [past ? 1 : 0], [1]);
      else if (n === 'cache_position') put(n, fresh.map((_, i) => at + i), [fresh.length]);
      else if (n === 'position_ids') put(n, fresh.map((_, i) => at + i), [1, fresh.length]);
      else if (n.startsWith('past_key_values.')) {
        const had = past?.get(n); if (had) { feeds[n] = had; continue; }
        const s = dec.inputs.get(n)!.shape; put(n, [], [1, Number(s[1]), 0, Number(s[3])]);
      } else { console.error('speech: unknown input', n); throw new Error('Captions do not work here. Try again after an update.'); };
    }
    const out = await dec.run(feeds, dec.outputs.filter((n) => !n.startsWith('cross_attentions')));
    for (const t of mine) t.dispose();
    const lg = out.logits, V = lg.dims[2], L = lg.dims[1], d = await floats(lg), now: Past = new Map();
    for (const n of names) {
      const p = out[n.replace('past_key_values', 'present')], old = past?.get(n);
      // What was heard does not change, and merged graphs return an empty stand-in for it after the first step.
      if (old && n.includes('.encoder.')) { now.set(n, old); if (p !== old) p?.dispose(); } else if (p) now.set(n, p);
    }
    return { last: d.slice((L - 1) * V, L * V), first: past ? null : d.slice(0, V), past: now };
  }

  private async decode(dec: Graph, enc: Tensor, prompt: number[], beam: number, heat: number, stop?: () => boolean): Promise<Take> {
    const w = this.m.whisper ?? {}, tok = this.tok, eot = tok.id('<|endoftext|>') ?? tok.end, never = new Set([...(w.suppress ?? [])]), atStart = new Set(w.beginSuppress ?? [eot, ...tok.blank]);
    const live = new Set<Tensor>(), keep = (h: Hyp[]) => { const used = new Set(h.flatMap((x) => [...x.past.values()])); for (const t of live) if (!used.has(t)) { t.dispose(); live.delete(t); } };
    const s0 = await this.step(dec, enc, prompt, null);
    for (const t of s0.past.values()) live.add(t);
    const silent = tok.id('<|nospeech|>', '<|nocaptions|>'), quiet = silent !== undefined && s0.first ? Math.exp(logSoftmax(s0.first)[silent]) : 0;
    let hyps: Hyp[] = [{ ids: [], lps: [], sum: 0, past: s0.past, next: s0.last }];
    const done: { ids: number[]; lps: number[]; score: number }[] = [], limit = ROOM - prompt.length - 1;
    const score = (h: { sum: number }, n: number) => h.sum / Math.max(1, n);
    // Whisper stops at the first few endings, however unlikely. Here a sentence that is still doing better than all of them may go on.
    const settled = () => done.length >= beam && Math.max(...done.map((d) => d.score)) >= Math.max(...hyps.map((h) => score(h, h.ids.length)), -Infinity);
    while (hyps.length && !settled() && hyps[0].ids.length < limit && !stop?.()) {
      const all: { h: Hyp; id: number; lp: number; sum: number }[] = [];
      for (const h of hyps) {
        const x = h.next!; h.next = null;
        for (let i = tok.end; i < x.length; i++) if (i !== eot) x[i] = -Infinity;
        for (const i of never) x[i] = -Infinity;
        if (!h.ids.length) for (const i of atStart) x[i] = -Infinity;
        const lp = logSoftmax(x);
        if (heat) { const q = logSoftmax(x.map((v) => v / heat)); let r = this.chance(), k = 0; for (let i = 0; i < q.length; i++) if (q[i] > -Infinity) { k = i; r -= Math.exp(q[i]); if (r <= 0) break; } all.push({ h, id: k, lp: lp[k], sum: h.sum + lp[k] }); } else for (const [id, v] of topK(lp, beam + 1)) all.push({ h, id, lp: v, sum: h.sum + v });
      }
      all.sort((a, b) => b.sum - a.sum);
      const grow: Hyp[] = [];
      for (const c of all) {
        if (grow.length >= beam) break;
        if (c.id === eot) { done.push({ ids: c.h.ids, lps: c.h.lps, score: score(c, c.h.ids.length + 1) }); } else grow.push({ ids: [...c.h.ids, c.id], lps: [...c.h.lps, c.lp], sum: c.sum, past: c.h.past, next: null });
      }
      // A loop never ends by itself: stop writing it.
      hyps = grow.filter((h) => { if (h.ids.length < 8 || stuck(h.ids) < 0) return true; done.push({ ids: h.ids, lps: h.lps, score: score(h, h.ids.length) - 5 }); return false; });
      if (!hyps.length || settled()) break;
      for (const h of hyps) { const s = await this.step(dec, enc, [...prompt, ...h.ids], h.past); for (const t of s.past.values()) live.add(t); h.past = s.past; h.next = s.last; }
      keep(hyps);
    }
    const cut = !done.length && !!hyps[0] && hyps[0].ids.length >= limit;
    keep([]);
    if (!done.length) for (const h of hyps) done.push({ ids: h.ids, lps: h.lps, score: score(h, h.ids.length) });
    done.sort((a, b) => b.score - a.score);
    const b = done[0] ?? { ids: [], lps: [], score: -9 };
    return { ids: b.ids, lps: b.lps, avg: b.lps.length ? b.lps.reduce((n, v) => n + v, 0) / (b.lps.length + 1) : -9, cut, quiet };
  }
  private chance() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  /** When each token is heard, from where the decoder looked while writing it. One value more than tokens: the end. Null when the graph does not show it. */
  private async times(dec: Graph, enc: { t: Float32Array; dims: readonly number[] }, prompt: number[], ids: number[], secs: number): Promise<number[] | null> {
    const names = dec.outputs.filter((n) => /^cross_attentions\.\d+$/.test(n)), layer = (n: string) => +n.split('.')[1];
    if (!names.length || !ids.length) return null;
    const heads = this.m.whisper?.alignmentHeads, use = heads ? names.filter((n) => heads.some(([l]) => l === layer(n))) : names.slice(Math.floor(names.length / 2));
    const all = [...prompt, ...ids], feeds: Record<string, Tensor> = {};
    for (const [n, i] of dec.inputs) {
      if (n === 'input_ids' || n === 'decoder_input_ids') feeds[n] = dec.tensor(n, all, [1, all.length]);
      else if (n === 'encoder_hidden_states') feeds[n] = dec.tensor(n, enc.t, [...enc.dims]);
      else if (n === 'use_cache_branch') feeds[n] = dec.tensor(n, [0], [1]);
      else if (n === 'cache_position') feeds[n] = dec.tensor(n, all.map((_, k) => k), [all.length]);
      else if (n === 'position_ids') feeds[n] = dec.tensor(n, all.map((_, k) => k), [1, all.length]);
      else feeds[n] = dec.tensor(n, [], [1, Number(i.shape[1]), 0, Number(i.shape[3])]);
    }
    const out: Out = await dec.run(feeds, use), L = all.length, frames = Math.max(1, Math.min(enc.dims[1], Math.ceil(secs / FRAME)));
    for (const t of Object.values(feeds)) t.dispose();
    const mean = Array.from({ length: L }, () => new Float32Array(frames)); let n = 0;
    for (const name of use) {
      const t = out[name], d = await floats(t), [, H, , S] = t.dims;
      for (let h = 0; h < H; h++) {
        if (heads && !heads.some(([l, k]) => l === layer(name) && k === h)) continue;
        const r = tidy(Array.from({ length: L }, (_, i) => { const o = (h * L + i) * S; return d.subarray(o, o + S); }), frames);
        for (let i = 0; i < L; i++) for (let q = 0; q < frames; q++) mean[i][q] += r[i][q];
        n++;
      }
      t.dispose();
    }
    if (!n) return null;
    // Each row shows where the token after it was heard, so the rows start at the last token of the prompt.
    return timeWarp(mean.slice(prompt.length - 1), frames).map((f) => f * FRAME);
  }
}
