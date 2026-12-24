// Judges whole sentences. Letters and spelling leave several readings of the same sound that are nearly as good as
// each other: a word in one piece or two, a long or a short vowel, a wrong word that is spelled well. A small language
// model, which has read a great deal of one language, says which of them people would write.
//
// Graph "sense.kn": ids [texts, tokens] and mask of the same size in, "chance" [texts] out: the logarithm of the chance
// of each text. "sense.kn.words" is the tokenizer.json that belongs to it, of the unigram kind (SentencePiece).
import type { Graphs } from './graphs.ts';

const LEAD = '▁';

/** Cuts a text into the pieces of a unigram vocabulary whose chances multiply to the most. */
export class Pieces {
  private id = new Map<string, number>(); private worth: number[] = []; private long = 1;
  private none: number; first: number; last: number;
  constructor(json: string) {
    const j = JSON.parse(json) as { model: { unk_id: number; vocab: [string, number][] }; added_tokens: { id: number; content: string }[] };
    j.model.vocab.forEach(([s, w], i) => { this.id.set(s, i); this.worth.push(w); this.long = Math.max(this.long, s.length); });
    this.none = j.model.unk_id;
    const named = (s: string) => { const t = j.added_tokens.find((x) => x.content === s); if (!t) throw new Error(`The language file has no ${s}.`); return t.id; };
    this.first = named('[CLS]'); this.last = named('[SEP]');
  }
  cut(text: string): number[] {
    const s = LEAD + text.replace(/[\u200b-\u200d]/g, '').trim().replace(/\s+/g, LEAD), n = s.length, best = new Float64Array(n + 1).fill(-Infinity), from = new Int32Array(n + 1), by = new Int32Array(n + 1), low = -30;
    best[0] = 0;
    for (let i = 0; i < n; i++) {
      if (best[i] === -Infinity) continue;
      for (let k = 1; k <= this.long && i + k <= n; k++) {
        const id = this.id.get(s.slice(i, i + k)), w = id !== undefined && id !== this.none ? this.worth[id] : k === 1 ? low : undefined;
        if (w !== undefined && best[i] + w > best[i + k]) { best[i + k] = best[i] + w; from[i + k] = i; by[i + k] = id ?? this.none; }
      }
    }
    const out: number[] = [];
    for (let i = n; i > 0; i = from[i]) if (by[i] !== this.none || out[0] !== this.none) out.unshift(by[i]); // unknown letters in a row are one piece
    return out;
  }
}

export class Sense {
  private g: Graphs; private file: string; private pieces: Pieces;
  constructor(g: Graphs, file: string, pieces: Pieces) { this.g = g; this.file = file; this.pieces = pieces; }
  /** The logarithm of the chance of each text. */
  async chance(texts: string[], together = 4): Promise<number[]> {
    const g = await this.g.get(this.file), rows = texts.map((t, i) => ({ i, ids: [this.pieces.first, ...this.pieces.cut(t).slice(0, 500), this.pieces.last] })).sort((a, b) => a.ids.length - b.ids.length), out = new Array<number>(texts.length).fill(0);
    for (let k = 0; k < rows.length; k += together) {
      const some = rows.slice(k, k + together), n = some[some.length - 1].ids.length, ids = new Array<number>(some.length * n).fill(0), mask = new Array<number>(some.length * n).fill(0);
      some.forEach((r, y) => r.ids.forEach((v, x) => { ids[y * n + x] = v; mask[y * n + x] = 1; }));
      const f = { ids: g.tensor('ids', ids, [some.length, n]), mask: g.tensor('mask', mask, [some.length, n]) }, r = await g.run(f), v = r.chance.data as Float32Array;
      some.forEach((x, y) => { out[x.i] = v[y]; });
      for (const t of [f.ids, f.mask, ...Object.values(r)]) t.dispose();
    }
    return out;
  }
}
