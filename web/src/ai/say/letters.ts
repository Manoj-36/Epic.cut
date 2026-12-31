// How the letters of the five Indian scripts are said, as signs of the phonetic alphabet the voice was taught with. The scripts
// are laid out alike in Unicode, so one table serves all of them; what differs is a few rules for each language.
export type Indic = 'kn' | 'te' | 'ta' | 'ml' | 'hi';
const BASE: Record<Indic, number> = { hi: 0x900, ta: 0xb80, te: 0xc00, kn: 0xc80, ml: 0xd00 };
/** The language whose letters these are. */
export const scriptOf = (c: number): Indic | null => (Object.keys(BASE) as Indic[]).find((l) => c >= BASE[l] && c < BASE[l] + 0x80) ?? null;

const HARD: Record<number, string> = {
  0x15: 'k', 0x16: 'kʰ', 0x17: 'ɡ', 0x18: 'ɡʰ', 0x19: 'ŋ', 0x1a: 'ʧ', 0x1b: 'ʧʰ', 0x1c: 'ʤ', 0x1d: 'ʤʰ', 0x1e: 'ɲ', 0x1f: 'ʈ', 0x20: 'ʈʰ', 0x21: 'ɖ', 0x22: 'ɖʰ', 0x23: 'ɳ',
  0x24: 't', 0x25: 'tʰ', 0x26: 'd', 0x27: 'dʰ', 0x28: 'n', 0x29: 'n', 0x2a: 'p', 0x2b: 'pʰ', 0x2c: 'b', 0x2d: 'bʰ', 0x2e: 'm', 0x2f: 'j', 0x30: 'r', 0x31: 'r', 0x32: 'l', 0x33: 'ɭ', 0x34: 'ɻ', 0x35: 'ʋ', 0x36: 'ʃ', 0x37: 'ʂ', 0x38: 's', 0x39: 'h',
};
const VOWEL: Record<number, string> = { 0x05: 'a', 0x06: 'aː', 0x07: 'i', 0x08: 'iː', 0x09: 'u', 0x0a: 'uː', 0x0b: 'ru', 0x0d: 'æ', 0x0e: 'e', 0x0f: 'eː', 0x10: 'ai', 0x11: 'ɔ', 0x12: 'o', 0x13: 'oː', 0x14: 'au' };
const SIGN: Record<number, number> = { 0x3e: 0x06, 0x3f: 0x07, 0x40: 0x08, 0x41: 0x09, 0x42: 0x0a, 0x43: 0x0b, 0x45: 0x0d, 0x46: 0x0e, 0x47: 0x0f, 0x48: 0x10, 0x49: 0x11, 0x4a: 0x12, 0x4b: 0x13, 0x4c: 0x14, 0x57: 0x14 };
/** Letters of their own at the end of a syllable in Malayalam. */
const CHILLU: Record<number, string> = { 0x7a: 'ɳ', 0x7b: 'n', 0x7c: 'r', 0x7d: 'l', 0x7e: 'ɭ', 0x7f: 'k' };
/** With a dot below. */
const DOT: Record<string, string> = { ɖ: 'ɽ', 'ɖʰ': 'ɽʰ', ʤ: 'z', pʰ: 'f', k: 'k', kʰ: 'x', ɡ: 'ɣ', j: 'j' };
/** How each language says what the common table leaves open. */
export const WAY: Record<Indic, Record<string, string>> = {
  kn: { a: 'a', i: 'i', u: 'u', ai: 'aɪ', au: 'aʊ' }, te: { a: 'a', i: 'i', u: 'u', ai: 'aɪ', au: 'aʊ' }, ta: { a: 'a', i: 'i', u: 'u', ai: 'aɪ', au: 'aʊ' }, ml: { a: 'a', i: 'i', u: 'u', ai: 'aɪ', au: 'aʊ' },
  hi: { a: 'ə', i: 'ɪ', u: 'ʊ', e: 'e', 'eː': 'eː', 'oː': 'oː', ai: 'ɛː', au: 'ɔː', ru: 'rɪ' },
};
interface Bit { hard: string; soft: string; plain?: boolean; nose?: boolean } // consonant (or none) with its vowel (or none); plain: the vowel nobody wrote

const NOSE = (next: string) => (/^[kɡŋ]/.test(next) ? 'ŋ' : /^[ʧʤɲ]/.test(next) ? 'ɲ' : /^[ʈɖɳ]/.test(next) ? 'ɳ' : /^[tdn]/.test(next) ? 'n' : 'm');
/** One word as sounds, with a mark before the vowel it leans on. */
export const wordOf = (word: string, lang: Indic): string => {
  const b = BASE[lang], w = WAY[lang], say = (v: string) => w[v] ?? v, l: Bit[] = [];
  const open = (): Bit | undefined => { const x = l.at(-1); return x?.plain ? x : undefined; };
  const parts = [...word.normalize('NFC').replace(/[\u200c\u200d]/g, '')]; // vowels that come in two parts are put together
  for (const c of parts) {
    const o = c.codePointAt(0)! - b; if (o < 0 || o >= 0x80) continue;
    if (HARD[o]) { l.push({ hard: HARD[o], soft: say('a'), plain: true }); if (lang === 'ta' && o === 0x31) l.at(-1)!.hard = 'R'; if (lang === 'ml' && o === 0x31) l.at(-1)!.hard = 'R'; }
    else if (lang === 'hi' && o >= 0x58 && o <= 0x5f) { const k = ['k', 'x', 'ɣ', 'z', 'ɽ', 'ɽʰ', 'f', 'j'][o - 0x58]; l.push({ hard: k, soft: say('a'), plain: true }); }
    else if (VOWEL[o]) l.push({ hard: '', soft: say(VOWEL[o]) });
    else if (SIGN[o] !== undefined) { const x = l.at(-1); if (x) { x.soft = say(VOWEL[SIGN[o]]); x.plain = false; } }
    else if (o === 0x4d) { const x = open(); if (x) { x.soft = ''; x.plain = false; } }
    else if (o === 0x3c) { const x = l.at(-1); if (x) x.hard = DOT[x.hard] ?? x.hard; }
    else if (o === 0x02) l.push({ hard: '~', soft: '' });
    else if (o === 0x01) l.push({ hard: '̃', soft: '' });
    else if (o === 0x03) l.push({ hard: lang === 'ta' ? '' : 'h', soft: lang === 'hi' || lang === 'ta' ? '' : l.at(-1)?.soft.replace('ː', '') ?? '' });
    else if (lang === 'ml' && CHILLU[o]) l.push({ hard: CHILLU[o], soft: '' });
  }
  if (lang === 'hi') quiet(l);
  if (lang === 'ta') tamil(l); if (lang === 'ml') malayalam(l, word);
  for (const [i, x] of l.entries()) if (x.hard === '~') { const n = l[i + 1]?.hard ?? ''; x.hard = lang === 'hi' ? (/^[kɡʧʤʈɖtdpb]/.test(n) ? NOSE(n) : '̃') : NOSE(n); }
  // It leans on the first vowel; in Hindi on the last long one before the end.
  const vs = l.map((x, i) => (x.soft ? i : -1)).filter((i) => i >= 0); let lean = vs[0] ?? -1; if (lang === 'hi' && vs.length > 1) { const heavy = (i: number) => /ː|[ɛɔæ]/.test(l[i].soft) || (!!l[i + 1] && !l[i + 1].soft && l[i + 1].hard !== '̃'); lean = vs.slice(0, -1).findLast(heavy) ?? (heavy(vs.at(-1)!) ? vs.at(-1)! : vs[0]); }
  return l.map((x, i) => x.hard + (i === lean ? 'ˈ' : '') + x.soft).join('');
};
/** Hindi does not say every vowel that is not written: not the last one, and not one between two open syllables. */
const quiet = (l: Bit[]) => {
  const says = (x?: Bit) => !!x?.soft, n = l.length; if (n < 2) return;
  const last = l[n - 1]; if (last.plain && l.slice(0, -1).some(says) && !(l[n - 2].soft === '' && last.hard === 'j')) { last.soft = ''; last.plain = false; }
  for (let i = n - 2; i > 0; i--) { const x = l[i]; if (x.plain && says(l[i - 1]) && says(l[i + 1]) && l[i + 1].hard && !/[~̃]/.test(l[i + 1].hard) && !/^[~̃]/.test(l[i].hard)) { x.soft = ''; x.plain = false; } }
};
/** Tamil writes one letter for two sounds: hard at the beginning and when doubled, soft after a vowel or a nasal. */
const tamil = (l: Bit[]) => {
  for (const [i, x] of l.entries()) {
    const p = l[i - 1], n = l[i + 1], same = (n && !x.soft && n.hard === x.hard) || (p && !p.soft && p.hard === x.hard), shut = !!p && !p.soft, nose = shut && /^[ŋɲɳnm~]/.test(p.hard);
    if (x.hard === 'R') { if (n && !x.soft && n.hard === 'R') x.hard = 't'; else if (p && !p.soft && p.hard === 't' && i > 1) x.hard = 'r'; else if (nose) x.hard = 'dr'; else x.hard = 'r'; continue; }
    if (same) continue;
    if (x.hard === 'ʧ') { x.hard = nose ? 'ʤ' : shut ? 'ʧ' : 's'; continue; }
    if (nose || (p && p.soft && x.soft)) x.hard = ({ k: 'ɡ', ʈ: 'ɖ', t: 'd', p: 'b' } as Record<string, string>)[x.hard] ?? x.hard; else if (shut && /^[rlɭɻj]/.test(p.hard) && x.soft) x.hard = ({ k: 'ɡ', ʈ: 'ɖ', t: 'd', p: 'b' } as Record<string, string>)[x.hard] ?? x.hard;
  }
};
const malayalam = (l: Bit[], word: string) => {
  for (const [i, x] of l.entries()) { if (x.hard !== 'R') continue; const n = l[i + 1], p = l[i - 1]; if (n && !x.soft && n.hard === 'R') { x.hard = 'ʈ'; n.hard = 'ʈ'; } else if (p && !p.soft && p.hard === 'n') x.hard = 'd'; else x.hard = 'r'; }
  // Between two vowels, and after a nasal, the hard ones turn soft; doubled they stay hard.
  for (const [i, x] of l.entries()) { const p = l[i - 1], n = l[i + 1], double = (n && !x.soft && n.hard === x.hard) || (p && !p.soft && p.hard === x.hard); if (!double && p && x.soft && (p.soft || /^[ŋɳnm~]$/.test(p.hard))) x.hard = ({ k: 'ɡ', ʈ: 'ɖ', t: 'd' } as Record<string, string>)[x.hard] ?? x.hard; }
  if (/\u0d4d$/.test(word) && l.length) l.at(-1)!.soft = 'ɨ'; // the half vowel at the end
};
