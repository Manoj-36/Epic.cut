// Cutting text where a reader would. Browsers split "ಕ್ಷ" into two pieces, because the Unicode rule for joined
// consonants leaves Kannada out. An akshara, the unit people read and write, must stay whole.
const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const clusters = (s: string) => (seg ? [...seg.segment(s)].map((x) => x.segment) : s.match(/\P{M}[\p{M}\u200c\u200d]*/gu) ?? []);

/** A vowel killer at the end, with nothing that asks for a visible gap (U+200C). */
const JOINS = /[\u094d\u09cd\u0a4d\u0acd\u0b4d\u0c4d\u0ccd\u0d4d]\u200d?$|\u0dca\u200d$|[\u17d2\u1039]$/;
/** Tamil shows the dot and starts anew, except in these two. */
const TAMIL = /(?:க்ஷ|ஸ்ர)$/;
const INDIC = /[\u0900-\u0dff\u1000-\u109f\u1780-\u17ff]/;

/** Letters as a reader sees them: whole aksharas, whole emoji, letters with their accents. */
export const letters = (s: string): string[] => {
  const cs = clusters(s);
  if (!INDIC.test(s)) return cs;
  // A sign that belongs to the letter before it is never cut off, also where the Unicode rule allows it (Burmese).
  const out: string[] = [];
  for (const c of cs) {
    const last = out[out.length - 1];
    if (last && (/^\p{M}/u.test(c) || (JOINS.test(last) && /^\p{L}/u.test(c)) || (last.endsWith('்') && TAMIL.test(last + c[0])))) out[out.length - 1] = last + c;
    else out.push(c);
  }
  return out;
};

// ---------- Arabic joins and mixed directions ----------
const ARAB = /[\u0620-\u064a\u066e-\u06d3\u06d5\u06ee-\u06ff\u0750-\u077f\u08a0-\u08c7]/, MARKS = /[\p{M}\u200c-\u200f]/gu;
/** Letters that never hold hands with the one after them, and one that holds no hand at all. */
const LAST = /[\u0622-\u0625\u0627\u0629\u062f-\u0632\u0648\u0671-\u0673\u0675-\u0677\u0688-\u0699\u06c0\u06c3-\u06cb\u06cd\u06cf\u06d2\u06d3\u06d5\u06ee\u06ef\u0759-\u075b\u076b\u076c\u0771\u0773\u0774\u0778\u0779]/, ALONE = /[\u0621\u0674]/;
const joins = (a: string, b: string) => { const p = a.replace(MARKS, '').slice(-1), q = b.replace(MARKS, '')[0] ?? ''; return !a.endsWith('\u200c') && ARAB.test(p) && !LAST.test(p) && !ALONE.test(p) && ARAB.test(q) && !ALONE.test(q); };
/** Text whose letters are written in one stroke. */
export const joined = (s: string) => ARAB.test(s);
/** Cuts joined writing into letters that keep the shape they have inside the word: an invisible joiner holds each hand. Lam and alef are one shape. */
const arabic = (cs: string[]): { s: string; raw: string }[] => {
  const one: string[] = []; for (const c of cs) { const l = one[one.length - 1]; if (l && /^\u0644/.test(l) && l.replace(MARKS, '') === '\u0644' && /^[\u0622\u0623\u0625\u0627]/.test(c)) one[one.length - 1] = l + c; else one.push(c); }
  return one.map((raw, i) => ({ raw, s: `${i && joins(one[i - 1], raw) ? '\u200d' : ''}${raw}${i + 1 < one.length && joins(raw, one[i + 1]) ? '\u200d' : ''}` }));
};
/** Letters with the text to draw for each (`s`) and the text they stand for (`raw`). */
export const shapes = (s: string): { s: string; raw: string }[] => { const cs = letters(s); return ARAB.test(s) ? arabic(cs) : cs.map((raw) => ({ s: raw, raw })); };

const RIGHT = /[\u0590-\u05ff\u0600-\u065f\u066d-\u06ef\u06fa-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/, DIGIT = /[0-9\u0660-\u0669\u06f0-\u06f9]/, SIGN = /\p{L}|\p{N}/u;
/** Whether a paragraph starts at the right: its first letter decides, as in every text field. */
export const fromRight = (s: string) => { for (const c of s) { if (RIGHT.test(c)) return true; if (/\p{L}/u.test(c)) return false; } return false; };
export const hasRight = (s: string) => RIGHT.test(s);
/** How deep each piece of a line is nested in the other direction: even runs to the right, odd to the left. A short form of the Unicode rules, without marks for forced directions. */
export const levels = (ps: string[], right: boolean): number[] => {
  const base = right ? 1 : 0; let strong = right ? 'R' : 'L', arab = false; // numbers after Arabic letters behave differently from those after Hebrew ones
  const kind = ps.map((p) => { const c = p.replace(/^[\p{M}\u200c-\u200f]+/u, '')[0] ?? ' '; if (DIGIT.test(c)) return (strong === 'R' && arab) || /[\u0660-\u0669]/.test(c) ? 'A' : strong === 'R' ? 'N' : 'L'; if (RIGHT.test(c)) { arab = /[\u0600-\u08ff\ufb50-\ufefc]/.test(c); return (strong = 'R'); } if (SIGN.test(c)) return (strong = 'L'); return ''; });
  // A single separator between two numbers belongs to the number.
  kind.forEach((k, i) => { const p = kind[i - 1]; if (!k && (p === 'N' || p === 'A') && kind[i + 1] === p && /^[.,:/]$/.test(ps[i])) kind[i] = p; });
  ps.forEach((p, i) => { if (!kind[i] && /^[%$€£₹#]$/.test(p) && (kind[i - 1] === 'N' || kind[i + 1] === 'N')) kind[i] = 'N'; });
  const side = (k: string) => (k === 'L' ? 'L' : 'R');
  return kind.map((k, i) => {
    if (k === 'L') return right ? 2 : 0; if (k === 'R') return 1; if (k === 'N' || k === 'A') return 2;
    let a = i - 1, b = i + 1; while (a >= 0 && !kind[a]) a--; while (b < kind.length && !kind[b]) b++;
    const l = a < 0 ? (right ? 'R' : 'L') : side(kind[a]), r = b >= kind.length ? (right ? 'R' : 'L') : side(kind[b]);
    return l === r ? (l === 'R' ? 1 : right ? 2 : 0) : base;
  });
};
/** The runs of a line as they stand on the screen from left to right: [first piece, one past the last, level]. */
export const visual = (lv: number[]): [number, number, number][] => {
  const runs: [number, number, number][] = []; lv.forEach((l, i) => { const r = runs[runs.length - 1]; if (r && r[2] === l) r[1] = i + 1; else runs.push([i, i + 1, l]); });
  for (let l = Math.max(0, ...lv); l > 0; l--) for (let i = 0; i < runs.length; i++) if (runs[i][2] >= l) { let j = i; while (j + 1 < runs.length && runs[j + 1][2] >= l) j++; runs.splice(i, j - i + 1, ...runs.slice(i, j + 1).reverse()); i = j; }
  return runs;
};
