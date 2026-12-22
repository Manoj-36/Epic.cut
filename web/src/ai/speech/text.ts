// Model tokens into text and words.
import { letters } from '../../core/script.ts';
import type { Word } from '../../core/words.ts';

/** GPT-2's way of writing any byte as a visible character. */
const BYTES = (() => {
  const m = new Map<string, number>(); let n = 0;
  for (let b = 0; b < 256; b++) m.set(String.fromCodePoint((b >= 33 && b <= 126) || (b >= 161 && b <= 172) || b >= 174 ? b : 256 + n++), b);
  return m;
})();

/** Reads tokenizer.json, vocab.json, a plain list, or one list per language. */
export const readVocab = (text: string, lang = ''): Map<number, string> => {
  let j: unknown;
  try { j = JSON.parse(text); } catch { return new Map(text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map((l, i) => { const m = l.match(/^(.*\S)\s+(\d+)$/); return m ? [+m[2], m[1]] : [i, l]; })); }
  const from = (v: unknown): [number, string][] => (Array.isArray(v) ? v.map((x, i) => [i, String(Array.isArray(x) ? x[0] : x)]) : Object.entries(v as Record<string, number>).map(([k, i]) => [i, k]));
  const o = j as { model?: { vocab: unknown }; added_tokens?: { id: number; content: string }[] } & Record<string, unknown>;
  if (o.model?.vocab) return new Map([...from(o.model.vocab), ...(o.added_tokens ?? []).map((t): [number, string] => [t.id, t.content])]);
  return new Map(from(!Array.isArray(j) && lang && o[lang] && typeof o[lang] === 'object' ? o[lang] : j));
};

const text = new TextDecoder();
/** Whisper's vocabulary: pieces of bytes, not of letters. A Kannada letter is often two or three tokens. */
export class ByteText {
  private bytes = new Map<number, Uint8Array>();
  private named = new Map<string, number>();
  /** First token that is not text. */
  end: number;
  size: number;
  constructor(vocab: Map<number, string>) {
    let end = Infinity, size = 0;
    for (const [id, s] of vocab) { size = Math.max(size, id + 1); if (/^<\|.*\|>$/.test(s)) { this.named.set(s, id); end = Math.min(end, id); } }
    for (const [id, s] of vocab) if (id < end) this.bytes.set(id, Uint8Array.from([...s].flatMap((c) => { const b = BYTES.get(c); return b === undefined ? [...new TextEncoder().encode(c)] : [b]; })));
    this.end = end; this.size = size;
  }
  id(...names: string[]): number | undefined { for (const n of names) { const i = this.named.get(n); if (i !== undefined) return i; } return undefined; }
  /** The token that is nothing but a space. */
  get blank() { return [...this.bytes].filter(([, b]) => b.length === 1 && b[0] === 32).map(([i]) => i); }
  bytesOf(id: number) { return this.bytes.get(id) ?? new Uint8Array(0); }
  read(ids: number[]) { const bs = ids.map((i) => this.bytesOf(i)), all = new Uint8Array(bs.reduce((n, b) => n + b.length, 0)); let o = 0; for (const b of bs) { all.set(b, o); o += b.length; } return text.decode(all); }
  /** Groups tokens into words at spaces. Returns for each word its text and which tokens it took: [first, after the last). */
  words(ids: number[]): { text: string; from: number; to: number }[] {
    const out: { from: number; to: number; ids: number[] }[] = [];
    ids.forEach((id, i) => { const b = this.bytesOf(id); if (!b.length) return; const w = out[out.length - 1]; if (!w || b[0] === 32) out.push({ from: i, to: i + 1, ids: [id] }); else { w.ids.push(id); w.to = i + 1; } });
    const ws: { text: string; from: number; to: number }[] = [];
    for (const w of out) {
      const t = this.read(w.ids).replace(/\ufffd/g, '').trim(), last = ws[ws.length - 1];
      if (!t) { if (last) last.to = w.to; continue; }
      if (last && !/[\p{L}\p{N}]/u.test(t)) { last.text += /^[-–—]/.test(t) ? ` ${t}` : t; last.to = w.to; continue; } // a mark by itself belongs to the word before
      // A token may hold a space in its middle.
      const parts = t.split(/\s+/); for (const p of parts) ws.push({ text: p, from: w.from, to: w.to });
    }
    return ws;
  }
}

/** How often the text repeats itself, on the scale of Whisper's compression ratio (above 2.4 is a loop). Whisper's
 *  own measure counts bytes, and every Indic letter is three bytes with the same beginning, so honest Kannada
 *  looks like a loop to it. Counting letters treats all scripts alike. */
export const loops = (s: string): number => {
  const cs = [...s]; if (cs.length < 24) return 1;
  // How many letters are covered by copies of something at least 6 long said before.
  let i = 0, cost = 0;
  const last = new Map<string, number>();
  while (i < cs.length) {
    const key = cs.slice(i, i + 6).join(''), p = last.get(key);
    let n = 0;
    if (p !== undefined && i + 6 <= cs.length) { while (i + n < cs.length && cs[p + n] === cs[i + n]) n++; }
    const step = n >= 6 ? n : 1;
    cost += n >= 6 ? 3 : 0.62;
    for (let q = 0; q < step; q++) if (i + q + 6 <= cs.length) last.set(cs.slice(i + q, i + q + 6).join(''), i + q);
    i += step;
  }
  return cs.length / cost;
};

/** The same few tokens over and over at the end: from where, or -1. */
export const stuck = (ids: number[]): number => {
  const n = ids.length;
  for (let len = 1; len <= 24; len++) {
    const times = len < 3 ? 8 : len < 8 ? 5 : 3;
    if (n < len * times) break;
    let k = 0; while (k < len * (times - 1) && ids[n - 1 - k] === ids[n - 1 - k - len]) k++;
    if (k === len * (times - 1)) { let s = n - len; while (s - len >= 0 && ids.slice(s - len, s).every((v, i) => v === ids[s + i])) s -= len; return s + len; }
  }
  return -1;
};

/** Places words that have no times of their own: shared over the stretches in which somebody speaks, by length. A
 *  pause always falls between two words. Right to within a word or so in short pieces, and no better: real times need
 *  a model that shows where it listened. */
export const estimate = (ws: string[], runs: [number, number][]): Word[] => {
  const rs = runs.filter(([a, b]) => b > a);
  if (!rs.length || !ws.length) return [];
  const w = ws.map((t) => letters(t).length * (/[\u0900-\u0d7f]/.test(t) ? 1.7 : 1) + 0.7), sum = w.reduce((n, v) => n + v, 0), all = rs.reduce((n, [a, b]) => n + b - a, 0), out: Word[] = [];
  let i = 0, at = 0, time = 0;
  rs.forEach(([a, b], r) => {
    time += (b - a) / all;
    // Take words until the share of text matches the share of time, stopping at the nearer end of a word.
    const from = i; let part = 0;
    while (i < ws.length && (r === rs.length - 1 || (at + w[i] / 2) / sum < time)) { at += w[i]; part += w[i]; i++; }
    let t = a; for (let k = from; k < i; k++) { const e = t + ((b - a) * w[k]) / part; out.push({ text: ws[k], start: t, end: e }); t = e; }
  });
  return out;
};

/** Pulls word edges out of silence: a word begins when somebody speaks and ends before a long pause. */
export const snap = (ws: Word[], runs: [number, number][]): Word[] => {
  let after = 0;
  return ws.map((w) => {
    let { start, end } = w;
    const r = runs.find(([, b]) => b > start + 0.02);
    if (r && start < r[0] && end > r[0]) start = r[0];
    const q = runs.filter(([a]) => a < end - 0.02).at(-1);
    if (q && end > q[1] + 0.1 && q[1] > start + 0.04) end = q[1] + 0.1;
    // Across a pause: keep the side where most of the word is.
    const two = runs.findIndex(([, b], i) => i + 1 < runs.length && start < b && end > runs[i + 1][0]);
    if (two >= 0) { const x = runs[two][1] - start, y = end - runs[two + 1][0]; if (x >= y) end = runs[two][1]; else start = runs[two + 1][0]; }
    start = Math.max(after, start); end = Math.max(start + 0.02, end); after = start;
    return { ...w, start, end };
  }).map((w, i, all) => (all[i + 1] && w.end > all[i + 1].start ? { ...w, end: Math.max(w.start, all[i + 1].start) } : w));
};
