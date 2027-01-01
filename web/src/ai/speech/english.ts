// English words in the middle of another language. People who speak Kannada say "color grading" or "download link" in every
// other sentence, and want to read those words in English letters. The model writes them so by itself most of the time. This puts
// right what is left: an English word in Kannada letters is written in its own, one that came out a letter off is mended, and an
// ending that belongs to the word stays with it: "videoದಲ್ಲಿ".
import type { Word } from '../../core/words.ts';

/** What the file "english.kn" holds: words by how common they are, how English words are written in the
 *  other script, endings, and words of the language itself that only look like an English one with an ending (ಬಾರಿಗೆ, ಕಾಲಿನ);
 *  "twice": short words whose last letter may be doubled before an ending (ಬಸ್ಸಿನ). Long ones always may, short ones are mostly Kannada (ಹಿಟ್ಟಿನ, of flour). */
export interface EnglishFile { v: 1; words: string[]; own: Record<string, string>; ends: string[]; loose: string[]; bent: [string, string][]; keep?: string[]; twice?: string[] }

export class English {
  private rank = new Map<string, number>(); private by = new Map<string, string[]>(); private own: Map<string, string>; private ends: string[]; private loose: Set<string>; private bent: [string, string][]; private keep: Set<string>; private twice: Set<string>;
  constructor(f: EnglishFile) {
    if (f?.v !== 1) throw new Error('Captions could not be loaded. Try again.');
    f.words.forEach((l, k) => { for (const w of l.split(' ')) if (w && !this.rank.has(w)) { this.rank.set(w, k); const s = `${w[0]}${w.length}`; (this.by.get(s) ?? this.by.set(s, []).get(s)!).push(w); } });
    this.own = new Map(Object.entries(f.own)); this.ends = [...f.ends].sort((a, b) => b.length - a.length); this.loose = new Set(f.loose); this.bent = f.bent; this.keep = new Set(f.keep); this.twice = new Set(f.twice);
  }

  /** An English word that came out a letter off, as the only common word it can be. Names and new words stay as they were heard. */
  mend(w: string): string {
    if (w.length < 4 || this.rank.has(w)) return w;
    let best = '', cost = 9, tie = false;
    for (let n = w.length - 1; n <= w.length + 1; n++) for (const x of this.by.get(w[0] + n) ?? []) {
      const d = apart(w, x, w.length > 7 ? 2 : 1); if (d > (w.length > 7 ? 2 : 1)) continue;
      const c = d + this.rank.get(x)! * 0.4; if (c < cost - 1e-6) { best = x; cost = c; tie = false; } else if (c < cost + 1e-6) tie = true;
    }
    return best && !tie ? best : w;
  }

  /** One word with its ending. */
  word(t: string): string {
    const m = /^([a-z]+)(.*)$/is.exec(t);
    if (m) { const low = m[1].toLowerCase(), x = m[1] === low || low.length > 7 ? this.mend(low) : low; // "Modi" is a name, not "mode" a letter off
      return (x === low ? m[1] : m[1][0] === low[0] ? x : x[0].toUpperCase() + x.slice(1)) + m[2]; }
    const whole = this.own.get(t); if (whole) return whole;
    if (this.keep.has(t)) return t;
    // "ಯ" under another letter is part of a word (ಕಾರ್ಯ, work), never an ending of "car".
    for (const e of this.ends) if (t.length - e.length >= 3 && t.endsWith(e) && !(e[0] === 'ಯ' && t[t.length - e.length - 1] === '್')) { const x = this.own.get(t.slice(0, -e.length)); if (x) return x + e; }
    for (const [e, as] of this.bent) if (t.length - e.length >= 3 && t.endsWith(e)) { const x = this.own.get(t.slice(0, -e.length) + '್'); if (x) return x + as; }
    for (const [e, as] of this.bent) if (t.endsWith(e)) {
      const m = /^(.*(.)್)\2$/su.exec(t.slice(0, -e.length)), x = m && (m[1].length >= 6 || this.twice.has(m[1])) && this.own.get(m[1]); if (x) return x + as;
    }
    return t;
  }

  /** The words of a caption. An ending that was written apart joins the English word before it. */
  tidy(ws: Word[]): Word[] {
    const out: Word[] = [];
    for (const w of ws) {
      const l = out[out.length - 1];
      if (l && this.loose.has(w.text) && /^[a-z]+$/i.test(l.text)) out[out.length - 1] = { ...l, text: l.text + w.text, end: w.end, p: Math.min(l.p ?? 1, w.p ?? 1) };
      else out.push({ ...w, text: this.word(w.text) });
    }
    return out;
  }
}

/** How many letters two words differ in, given up on past `most`. */
const apart = (a: string, b: string, most: number): number => {
  let v = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const w = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) { w[j] = Math.min(v[j]! + 1, w[j - 1]! + 1, v[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)); low = Math.min(low, w[j]!); }
    if (low > most) return most + 1; v = w;
  }
  return v[b.length];
};
