// Kannada numbers. The model hears number words and writes them as said; captions are easier to read with figures:
// "ಎರಡು ಸಾವಿರದ ಐದರಲ್ಲಿ" becomes "2005ರಲ್ಲಿ". (A model taught to write figures itself makes 215 of it: a zero has no sound.)
import type { Word } from '../../core/words.ts';

const ONES = 'ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು ಹತ್ತು ಹನ್ನೊಂದು ಹನ್ನೆರಡು ಹದಿಮೂರು ಹದಿನಾಲ್ಕು ಹದಿನೈದು ಹದಿನಾರು ಹದಿನೇಳು ಹದಿನೆಂಟು ಹತ್ತೊಂಬತ್ತು'.split(' ');
const TENS = ['ಇಪ್ಪತ್ತ', 'ಮೂವತ್ತ', 'ನಲವತ್ತ|ನಲ್ವತ್ತ', 'ಐವತ್ತ', 'ಅರವತ್ತ|ಅರುವತ್ತ', 'ಎಪ್ಪತ್ತ', 'ಎಂಬತ್ತ|ಎಂಭತ್ತ', 'ತೊಂಬತ್ತ|ತೊಂಭತ್ತ'];
const JOINED = ['ೊಂದು', 'ೆರಡು', 'ಮೂರು', 'ನಾಲ್ಕು', 'ೈದು', 'ಾರು', 'ೇಳು', 'ೆಂಟು', 'ೊಂಬತ್ತು|ೊಂಭತ್ತು'];
const HUNDREDS = ['ನೂರ', 'ಇನ್ನೂರ', 'ಮುನ್ನೂರ', 'ನಾನೂರ|ನಾನ್ನೂರ|ನಾಲ್ಕುನೂರ', 'ಐನೂರ|ಐನ್ನೂರ|ಐದುನೂರ', 'ಆರುನೂರ|ಆರ್ನೂರ', 'ಏಳುನೂರ|ಏಳ್ನೂರ', 'ಎಂಟುನೂರ|ಎಂಟ್ನೂರ|ಎಂಟನೂರ', 'ಒಂಬೈನೂರ|ಒಂಭೈನೂರ|ಒಂಬತ್ತುನೂರ'];
/** How a vowel at the front of a word looks when the word grows onto the one before. */
const GROWN: Record<string, string> = { 'ಅ': '', 'ಆ': 'ಾ', 'ಇ': 'ಿ', 'ಎ': 'ೆ', 'ಏ': 'ೇ', 'ಐ': 'ೈ', 'ಒ': 'ೊ' };

interface Atom { n: number; kind: 'unit' | 'hundred' | 'times' }
/** Every known form without its last vowel sign (the `ು` that goes when an ending follows), and what it means. */
const ATOMS = new Map<string, Atom>(), below: [string, number][] = [];
{
  ONES.forEach((w, i) => below.push([w.slice(0, -1), i + 1]));
  TENS.forEach((t, i) => { for (const s of t.split('|')) { below.push([s, (i + 2) * 10]); JOINED.forEach((u, k) => { for (const v of u.split('|')) below.push([s + v.slice(0, -1), (i + 2) * 10 + k + 1]); }); } });
  for (const [w, n] of below) ATOMS.set(w, { n, kind: 'unit' });
  HUNDREDS.forEach((h, i) => { for (const s of h.split('|')) { ATOMS.set(s, { n: (i + 1) * 100, kind: 'hundred' }); for (const [w, n] of below) { const g = GROWN[w[0]]; ATOMS.set(s + (g === undefined ? w : g + w.slice(1)), { n: (i + 1) * 100 + n, kind: 'hundred' }); } } });
  ATOMS.delete('ನೂರಾರ'); // "ನೂರಾರು" is hundreds of something, not 106
  for (const [w, n] of [['ಸಾವಿರ', 1e3], ['ಲಕ್ಷ', 1e5], ['ಕೋಟಿ', 1e7]] as const) ATOMS.set(w, { n, kind: 'times' });
}
/** How the endings begin that a number takes in a sentence: in, of, on, from, until, about; "-th"; to, more than. */
const ENDING = /^(?:ರ|ನೇ|ನೆ|ಕ್ಕ)/, ZERO = /^ಸೊನ್ನೆ?$/;

interface Part extends Atom { end: string; open: boolean; of?: boolean } // open: more of the number may follow; of: "ಸಾವಿರದ"
const parse = (word: string): Part | null => {
  const w = word.normalize('NFC').replace(/[\u200b-\u200d]/g, '');
  const whole = ATOMS.get(w); // ನೂರ, ಸಾವಿರ, and a tens word without its ending ("ಇಪ್ಪತ್ತ ಐದು")
  if (whole) return { ...whole, end: '', open: whole.kind !== 'unit' };
  if (/[ು್]$/.test(w)) { // "ಎರಡ್", "ಎಪ್ಪತ್ತ್": the last vowel swallowed
    const a = ATOMS.get(w.slice(0, -1)); if (a && a.kind !== 'times') return { ...a, end: '', open: a.kind === 'unit' }; }
  if (w.endsWith('ಾ')) { const a = ATOMS.get(w.slice(0, -1)); if (a?.kind === 'hundred' && a.n % 100 === 0) return { ...a, end: '', open: true }; }
  if (/^ಸಾವಿರ್ದಾ?$|^ಸಾವಿರದಾ$/.test(w)) return { ...ATOMS.get('ಸಾವಿರ')!, end: '', open: true, of: true };
  if (w === 'ಸಾವಿರದ' || w === 'ಲಕ್ಷದ' || w === 'ಕೋಟಿಯ') return { ...ATOMS.get(w.slice(0, -1))!, end: '', open: true, of: true };
  for (let k = w.length - 1; k > 1; k--) {
    const a = ATOMS.get(w.slice(0, k)); if (!a) continue;
    let end = w.slice(k);
    if (a.kind === 'times') { if (a.n === 1e7) return null; end = end.replace(/^ದ/, 'ರ'); }
    if (ENDING.test(end)) return { ...a, end, open: false };
  }
  return null;
};

const grouped = (n: number) => { const s = String(n); return n < 1e4 ? s : `${s.slice(0, -3).replace(/\B(?=(\d\d)+$)/g, ',')},${s.slice(-3)}`; };
/** How the number is written, or null where words read better: up to nine, ten, and a bare hundred, thousand, lakh or crore. */
const write = (n: number, words: number, end: string): string | null => {
  if (n <= 10 || (words === 1 && (n === 100 || n === 1e3 || n === 1e5 || n === 1e7))) return null;
  for (const [unit, name] of [[1e7, 'ಕೋಟಿ'], [1e5, 'ಲಕ್ಷ']] as const) if (n % unit === 0) return n / unit > 10 && !end && n / unit < 1e5 ? `${grouped(n / unit)} ${name}` : null;
  return grouped(n) + end;
};

/** Reads one number from `at`. Gives back its value, its ending, and the place after it. */
const number = (ps: (Part | null)[], at: number): { n: number; end: string; next: number } | null => {
  let sum = 0, now = 0, cap = Infinity, i = at, end = '', step: 'any' | 'unit' | 'none' = 'any';
  for (; i < ps.length; i++) {
    const p = ps[i]; if (!p) break;
    if (p.kind === 'times') {
      if (p.n >= cap || (now === 0 && i > at)) break;
      sum += (now || 1) * p.n; now = 0; cap = p.n; step = 'any';
    } else if (p.kind === 'hundred') {
      if (p.n === 100 && step === 'unit' && now >= 2 && now < 20) { now *= 100; step = 'none'; } // "ಹತ್ತೊಂಬತ್ತು ನೂರ", nineteen hundred
      else if (step === 'any' && now === 0) { now = p.n; step = 'none'; } else break;
      if (p.n % 100) step = 'unit';
    } else {
      if (step === 'unit' && !(p.n < 10 && now % 10 === 0 && now % 100 >= 20)) break; // "ಐವತ್ತು ಮೂರು" is 53
      if (step !== 'unit' && now % 100) break;
      now += p.n; step = 'unit';
    }
    if (!p.open) { end = p.end; i++; break; }
  }
  if (ps[i - 1]?.of && i > at) end = 'ರ'; // nothing followed: "ಎರಡು ಸಾವಿರದ ನೋಟು", a note of 2000
  return i > at ? { n: sum + now, end, next: i } : null;
};

/** Writes the numbers of a caption in figures. A number of several words becomes one word with the time of them all. */
export const figures = (lang: string, words: Word[]): Word[] => {
  if (lang !== 'kn') return words;
  const ps = words.map((w) => parse(w.text)), out: Word[] = [];
  for (let i = 0; i < words.length;) {
    // Said figure by figure: a year with "zero zero" in it, or a telephone number.
    let z = i, s = '', nought = false; for (; z < words.length; z++) { const p = ps[z]; if (ZERO.test(words[z].text)) { s += '0'; nought = true; } else if (p?.kind === 'unit' && p.n < 10) { s += p.n; if (p.end) { s += p.end; z++; break; } } else break; }
    if (z - i >= (nought ? 3 : 5) && s[0] !== '0') { out.push({ ...words[i], text: s, end: words[z - 1].end }); i = z; continue; }
    const r = ps[i] && number(ps, i); if (!r) { out.push(words[i++]); continue; }
    // Two numbers side by side ("ಹತ್ತು ಹದಿನೈದು", ten or fifteen) stay words, or they would read as one.
    let next = r.next; const beside = r.n < 100 && !r.end && ps[next] && ps[next - 1]?.kind === 'unit';
    if (beside) { while (ps[next]) { const q = number(ps, next); if (!q) break; next = q.next; if (q.end) break; } out.push(...words.slice(i, next)); i = next; continue; }
    const text = write(r.n, next - i, r.end), group = words.slice(i, next); i = next;
    if (text === null) { out.push(...group); continue; }
    const pieces = text.split(' ');
    out.push({ ...group[0], text: pieces[0], end: pieces.length > 1 ? group[group.length - 1].start : group[group.length - 1].end }, ...(pieces.length > 1 ? [{ ...group[group.length - 1], text: pieces[1] }] : []));
  }
  return out;
};
