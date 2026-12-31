// From a text to the lines the voice reads: numbers and signs in words, every word in its sounds, one line for each sentence.
import type { Line } from './net.ts';
import { type Indic, scriptOf, wordOf } from './letters.ts';
import { inWords } from './numbers.ts';
import type { Sounds } from './latin.ts';

export type SayLang = Indic | 'en';
const SIGNS = new Map([...';:,.!?'].map((c, i): [string, number] => [c, i + 1]));
[['—', 9], ['…', 10], ['"', 11], ['(', 12], [')', 13], ['“', 14], ['”', 15], [' ', 16], ['̃', 17], ['A', 24], ['I', 25], ['O', 31], ['T', 36], ['W', 39], ['Y', 41], ['ɑ', 69], ['ɐ', 70], ['æ', 72], ['ɔ', 76], ['ɖ', 80], ['ð', 81], ['ʤ', 82], ['ə', 83], ['ɛ', 86], ['ɜ', 87], ['ɡ', 92], ['ɨ', 101], ['ɪ', 102], ['ŋ', 112], ['ɳ', 113], ['ɲ', 114], ['θ', 119], ['ɹ', 123], ['ɾ', 125], ['ɻ', 126], ['ɽ', 129], ['ʂ', 130], ['ʃ', 131], ['ʈ', 132], ['ʧ', 133], ['ʊ', 135], ['ʋ', 136], ['ʌ', 138], ['ɣ', 139], ['ʒ', 147], ['ˈ', 156], ['ˌ', 157], ['ː', 158], ['ʰ', 162]].forEach(([c, n]) => SIGNS.set(c as string, n as number));
[...'abcdefhijklmnopqrstuvwxyz'].forEach((c, i) => SIGNS.set(c, i < 6 ? 43 + i : 44 + i)); // g is written ɡ
SIGNS.set('ɭ', 54); // the voice knows no l with the tongue bent back
/** The number of each sound. What the voice has no number for is left out. */
export const idsOf = (sounds: string) => [...sounds].flatMap((c) => SIGNS.get(c) ?? []);
const PUNCT = /[,.!?;:—…"“”()]/;

export const kindOf = (text: string, fallback: SayLang = 'en'): SayLang => { const n = new Map<SayLang, number>(); for (const c of text) { const l = scriptOf(c.codePointAt(0)!) ?? (/[a-z]/i.test(c) ? 'en' : null); if (l) n.set(l, (n.get(l) ?? 0) + (l === 'en' ? 0.34 : 1)); } return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? fallback; };

/** One piece of text as a line. */
export const lineOf = (text: string, lang: SayLang, latin: Sounds): Line => {
  const ids = [0], of = [-1], words: string[] = []; let gap = false;
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const said: string[] = []; let shown = '';
    for (const p of w.split(/([,.!?;:—…"“”()])/).filter(Boolean)) {
      if (PUNCT.test(p)) { said.push(p); shown += p; continue; }
      const runs = p.match(/[A-Za-z']+|[\u0900-\u0d7f\u200c\u200d]+/g) ?? []; for (const r of runs) { const l = scriptOf(r.codePointAt(0)!); said.push(l ? wordOf(r, l) : latin.word(r)); } shown += runs.join('');
    }
    const sound = idsOf(said.join('')); if (!sound.length) continue; const only = said.every((x) => PUNCT.test(x));
    if (only) { if (!words.length) continue; for (const s of sound) { ids.push(s); of.push(words.length - 1); } words[words.length - 1] += shown; continue; }
    if (gap) { ids.push(16); of.push(-1); } for (const s of sound) { ids.push(s); of.push(words.length); } words.push(shown); gap = true;
  }
  ids.push(0); of.push(-1); void lang; return { ids, words, of };
};
const MOST = 180;
export interface Spoken { text: string; line: Line; lang: SayLang; shown: string[] } // shown: each word as it was written, '' where one written word is said in several
/** The sentences of a text, long ones cut at a comma, else between two words. */
export const linesOf = (text: string, lang: SayLang, latin: Sounds): Spoken[] => {
  const out: Spoken[] = []; for (const s of text.replace(/[।॥]/g, '.').replace(/(?<=\p{L})[-–]+(?=\p{L})/gu, ' ').split(/(?<=[.!?…])\s+|\n+/)) {
    const plain = s.replace(/\s+/g, ' ').trim(), t = inWords(plain, lang); if (!t) continue; let left = t.split(/(?<=[,;:])\s+/), now = ''; const l: string[] = [];
    left = left.flatMap((x) => { if (x.length <= MOST) return [x]; const o: string[] = []; let k = ''; for (const w of x.split(' ')) { if (k && k.length + w.length > MOST) { o.push(k); k = ''; } k = k ? `${k} ${w}` : w; } return [...o, k]; });
    for (const x of left) { if (now && now.length + x.length > MOST) { l.push(now); now = ''; } now = now ? `${now} ${x}` : x; } if (now) l.push(now);
    const lines = l.map((x) => ({ text: x, line: lineOf(/[.!?,…;:]$/.test(x) ? x : `${x}.`, lang, latin), lang })).filter((x) => x.line.words.length), all = lines.flatMap((x) => x.line.words);
    // "25" is said in one word or five: as long as every written word can be found again, that is what is shown.
    const each = plain.split(' ').map((w) => [w, lineOf(inWords(w, lang), lang, latin).words.length] as const), fits = each.reduce((n, [, k]) => n + k, 0) === all.length, shown = fits ? each.flatMap(([w, k]) => Array.from({ length: k }, (_, i) => (i ? '' : w))) : all; let at = 0;
    for (const x of lines) out.push({ ...x, shown: shown.slice(at, (at += x.line.words.length)) });
  }
  return out;
};
