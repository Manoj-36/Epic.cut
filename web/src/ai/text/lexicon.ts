// Puts the spaces of a Latin line in the right place and mends a word that is almost certain. What the eye sees comes first: the
// gaps between the letters, measured against the other gaps of the same line, so tight setting does no harm. A list of about
// 40000 common English words (SCOWL, see english.LICENCE.txt) only tips the scale where a gap could be either, and says which of two
// look-alike letters it was. It never makes up a word: names and other languages stay as they were read.
import english from './english.txt?url';
import { fetchFile } from './files.ts';

/** One letter as it was read: how sure, and how wide the empty space before it is, as a share of the line's height. `said`: the reader saw a space there; `x`: where the space lies. */
export interface Sign { c: string; sure: number; gap: number; said: boolean; x: number }
export interface Spelt { text: string; spaces: number[]; known: number; sure: boolean } // spaces: `x` of each space; known: share of the letters that are in words of the list; sure: no gap was a close call

const TWIN: Record<string, string> = { I: 'l', l: 'i', i: 'lj', '1': 'li', '0': 'o', '5': 's', '|': 'li', '!': 'il', c: 'oe', o: 'ce', e: 'co', u: 'v', v: 'u', n: 'hr', h: 'nb', t: 'f', f: 't', a: 'o', g: 'q', q: 'g', r: 'n', j: 'i' };
const HARD = 'Il1|0!5';
const bare = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export class Lexicon {
  private list = new Map<string, number>();
  constructor(packed: string) { packed.split('\n\n').forEach((part, k) => { let p = ''; for (const l of part.split('\n')) if (l) { p = p.slice(0, parseInt(l[0], 36)) + l.slice(1); this.list.set(p, k); } }); }
  static async open(base: string) { return new Lexicon(new TextDecoder().decode(await fetchFile(base, english))); }

  has(w: string): boolean { return this.price(w) < 3; }
  /** What a word costs: a common one little, an unknown one more with every letter. */
  private price(word: string): number {
    const raw = word.replace(/['’](s|t|re|ve|ll|d|m)$/i, ''), w = bare(raw); if (!w) return 1.5;
    if (/^\d+$/.test(w) || /^\d+(st|nd|rd|th|k|x|am|pm|s)$/.test(w)) return 1.4;
    const t = this.list.get(w); if (t !== undefined) return 1.2 + t * 0.4 + (t && w.length < 3 ? 1 : 0) + (t === 2 && w.length < 4 ? 0.7 : 0);
    return 3 + 0.45 * w.length;
  }
  /** Share of the letters of a text that belong to words of the list. */
  known(text: string): number { let k = 0, n = 0; for (const w of text.split(/\s+/)) { const b = bare(w).length; n += b; if (this.has(w) && (b > 1 || /^[ai\d]$/i.test(bare(w)))) k += b; } return n ? k / n : 0; }

  /** A word of the list that differs only in letters which look alike and were not read surely. Null when there is none, or more than one. */
  private mend(s: Sign[]): string | null {
    const word = s.map((q) => q.c).join(''); if (word === 'l' || word === '|') return 'i'; if (s.length < 2 || this.has(word) || /^\W*[A-Z]?[a-z]*\d+\W*$/.test(word)) return null;
    const hard = s.filter((q) => HARD.includes(q.c)).length, found = new Set<string>(), upper = word === word.toUpperCase() && /[A-Z]{2}/.test(word);
    const go = (i: number, left: number, out: string) => {
      if (found.size > 1) return; if (i === s.length) { if (left < 3 && this.has(out)) found.add(out); return; }
      const q = s[i]; go(i + 1, left, out + q.c); if (!left) return;
      const easy = HARD.includes(q.c); if (!easy && (q.sure > 0.93 || s.length < 5)) return;
      for (const t of TWIN[q.c] ?? TWIN[q.c.toLowerCase()] ?? '') go(i + 1, left - 1, out + (upper ? t.toUpperCase() : t));
    };
    go(0, Math.min(2, Math.max(1, hard)), ''); if (found.size !== 1) return null; const w = [...found][0]; return bare(w).length < 2 ? null : w;
  }

  /** The most likely words in a row of letters. */
  spell(s: Sign[]): Spelt {
    const n = s.length; if (!n) return { text: '', spaces: [], known: 0, sure: true };
    const gs = s.slice(1).map((q) => Math.max(0, q.gap)).sort((a, b) => a - b), base = gs.length ? gs[Math.floor(gs.length * 0.4)] : 0, line = base * 1.25 + 0.12;
    // How strongly each gap speaks for a space: 0 is a coin toss.
    const says = s.map((q, i) => (i ? Math.max(-7, Math.min(7, (q.gap - line) / 0.032)) + (q.said ? 1.6 : -0.6) : 0));
    const best = new Float64Array(n + 1).fill(Infinity), from = new Int32Array(n + 1), word: string[] = []; best[0] = 0;
    for (let j = 1; j <= n; j++) for (let i = Math.max(0, j - 24); i < j; i++) {
      if (best[i] === Infinity) continue; const part = s.slice(i, j), raw = part.map((q) => q.c).join(''); let v = this.price(raw), w = raw;
      if (v >= 3 && part.length < 16) { const m = this.mend(part); if (m) { v = this.price(m) + 1.1; w = m; } }
      let gaps = i ? -says[i] / 2 : 0; for (let k = i + 1; k < j; k++) gaps += says[k] / 2;
      const all = best[i] + v + gaps; if (all < best[j]) { best[j] = all; from[j] = i; word[j] = w; }
    }
    const words: string[] = [], spaces: number[] = []; for (let j = n; j > 0; j = from[j]) { words.unshift(word[j]); if (from[j]) spaces.unshift(s[from[j]].x); }
    const text = words.join(' '); return { text, spaces, known: this.known(text), sure: says.every((v, i) => !i || Math.abs(v) > 1.8) };
  }
}
