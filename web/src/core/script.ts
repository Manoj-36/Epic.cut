// Cutting text where a reader would. Browsers split "ಕ್ಷ" into two pieces, because the Unicode rule for joined
// consonants leaves Kannada out. An akshara, the unit people read and write, must stay whole.
const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const clusters = (s: string) => (seg ? [...seg.segment(s)].map((x) => x.segment) : s.match(/\P{M}[\p{M}\u200c\u200d]*/gu) ?? []);

/** A vowel killer at the end, with nothing that asks for a visible gap (U+200C). */
const JOINS = /[\u094d\u09cd\u0a4d\u0acd\u0b4d\u0c4d\u0ccd\u0d4d]\u200d?$/;
/** Tamil shows the dot and starts anew, except in these two. */
const TAMIL = /(?:க்ஷ|ஸ்ர)$/;
const INDIC = /[\u0900-\u0d7f]/;

/** Letters as a reader sees them: whole aksharas, whole emoji, letters with their accents. */
export const letters = (s: string): string[] => {
  const cs = clusters(s);
  if (!INDIC.test(s)) return cs;
  const out: string[] = [];
  for (const c of cs) {
    const last = out[out.length - 1];
    if (last && ((JOINS.test(last) && /^\p{L}/u.test(c)) || (last.endsWith('்') && TAMIL.test(last + c[0])))) out[out.length - 1] = last + c;
    else out.push(c);
  }
  return out;
};
