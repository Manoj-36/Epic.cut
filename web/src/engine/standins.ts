// A stand-in font for every script that the app's own fonts do not have. Each is fetched the first time a text needs it, and the
// service worker keeps it from then on (see LATER in vite.config.ts), so it also works without a network later.
import arabic from '@fontsource-variable/noto-sans-arabic/files/noto-sans-arabic-arabic-wght-normal.woff2?url';
import hebrew from '@fontsource-variable/noto-sans-hebrew/files/noto-sans-hebrew-hebrew-wght-normal.woff2?url';
import bengali from '@fontsource-variable/noto-sans-bengali/files/noto-sans-bengali-bengali-wght-normal.woff2?url';
import gurmukhi from '@fontsource-variable/noto-sans-gurmukhi/files/noto-sans-gurmukhi-gurmukhi-wght-normal.woff2?url';
import gujarati from '@fontsource-variable/noto-sans-gujarati/files/noto-sans-gujarati-gujarati-wght-normal.woff2?url';
import oriya from '@fontsource-variable/noto-sans-oriya/files/noto-sans-oriya-oriya-wght-normal.woff2?url';
import sinhala from '@fontsource-variable/noto-sans-sinhala/files/noto-sans-sinhala-sinhala-wght-normal.woff2?url';
import thai from '@fontsource-variable/noto-sans-thai/files/noto-sans-thai-thai-wght-normal.woff2?url';
import lao from '@fontsource-variable/noto-sans-lao/files/noto-sans-lao-lao-wght-normal.woff2?url';
import khmer from '@fontsource-variable/noto-sans-khmer/files/noto-sans-khmer-khmer-wght-normal.woff2?url';
import myanmar from '@fontsource-variable/noto-sans-myanmar/files/noto-sans-myanmar-myanmar-wght-normal.woff2?url';
import cyrillic from '@fontsource-variable/noto-sans/files/noto-sans-cyrillic-wght-normal.woff2?url';
import greek from '@fontsource-variable/noto-sans/files/noto-sans-greek-wght-normal.woff2?url';
import vietnamese from '@fontsource-variable/noto-sans/files/noto-sans-vietnamese-wght-normal.woff2?url';
import latinExt from '@fontsource-variable/noto-sans/files/noto-sans-latin-ext-wght-normal.woff2?url';

/** Name of the font, its file, and the letters it is asked for. */
const LIST: [string, string, string][] = [
  ['Noto Sans Arabic', arabic, '0600-06FF 0750-077F 0870-08FF 200C-200E FB50-FDFF FE70-FEFC'],
  ['Noto Sans Hebrew', hebrew, '0590-05FF 200C-2010 20AA FB1D-FB4F'],
  ['Noto Sans Bengali', bengali, '0951-0952 0964-0965 0980-09FE 200C-200D 20B9 25CC'],
  ['Noto Sans Gurmukhi', gurmukhi, '0951-0952 0964-0965 0A01-0A76 200C-200D 20B9 25CC'],
  ['Noto Sans Gujarati', gujarati, '0951-0952 0964-0965 0A80-0AFF 200C-200D 20B9 25CC'],
  ['Noto Sans Oriya', oriya, '0951-0952 0964-0965 0B01-0B77 200C-200D 20B9 25CC'],
  ['Noto Sans Sinhala', sinhala, '0964-0965 0D81-0DF4 200C-200D 25CC'],
  ['Noto Sans Thai', thai, '0E01-0E5B 200C-200D 25CC'],
  ['Noto Sans Lao', lao, '0E81-0EDF 200C-200D 25CC'],
  ['Noto Sans Khmer', khmer, '1780-17FF 19E0-19FF 200C-200D 25CC'],
  ['Noto Sans Myanmar', myanmar, '1000-109F 200C-200D 25CC A9E0-A9FE AA60-AA7F'],
  ['Epic Cyrillic', cyrillic, '0301 0400-045F 0490-0491 04B0-04B1 2116'],
  ['Epic Greek', greek, '0370-03FF'],
  ['Epic Vietnamese', vietnamese, '0102-0103 0110-0111 0128-0129 0168-0169 01A0-01A1 01AF-01B0 0300-0301 0303-0304 0308-0309 0323 0329 1EA0-1EF9 20AB'],
  ['Epic Latin', latinExt, '0100-0101 0104-010F 0112-0127 012A-0130 0132-0151 0154-0167 016A-019F 01A2-01AE 01B1-02BA 02BD-02C5 02C7-02CC 1E00-1E9F 20A0-20AA 20AD-20C0'],
];
export const STAND_INS = `${LIST.map(([f]) => `"${f}"`).join(', ')}, "Poppins"`; // Poppins has the letters of Hindi and Marathi
const has = LIST.map(([, , u]) => { const shared = /^(?:200C|25CC|0951|0964|20B9)/; return new RegExp(`[${u.split(' ').filter((r) => !shared.test(r)).map((r) => r.split('-').map((h) => `\\u${h}`).join('-')).join('')}]`); });
const PLAIN = /^[\u0000-\u00ff\u2000-\u206f\u0c80-\u0cff]*$/;

/** Goes up with every font that arrives. */
export const arrived = { n: 0 };
let base = '', told: () => void = () => {}, busy: Promise<void> = Promise.resolve(); const state: (undefined | 'on its way' | 'here')[] = [], missed = new Map<number, number>(), waiting = new Set<number>();
const fetchFont = async (i: number) => {
  const [name, url, u] = LIST[i]; state[i] = 'on its way';
  try {
    const r = await fetch(new URL(url, base)); if (!r.ok) throw new Error(String(r.status));
    const f = new FontFace(name, await r.arrayBuffer(), { weight: '100 900', unicodeRange: u.split(' ').map((x) => `U+${x}`).join(',') }); await f.load();
    (typeof document !== 'undefined' ? document.fonts : (self as unknown as { fonts: FontFaceSet }).fonts).add(f); state[i] = 'here'; told();
  } catch { state[i] = undefined; missed.set(i, Date.now()); } // the system's font stands in; asked again after a while
};
/** Says where the app's files are and who wants to know when a font has come. */
export const standInsFrom = (b: string, then: () => void) => { base = b; told = then; for (const i of waiting) want(i); waiting.clear(); for (const f of later.splice(0)) comes(f); };
const later: ((base: string) => Promise<void>)[] = [];
/** Fetches another font once it is known where the app's files are, and counts it among those an export waits for. */
export const comes = (f: (base: string) => Promise<void>) => { if (!base) { later.push(f); return; } busy = Promise.all([busy, f(base)]).then(() => {}); };
/** Tells everybody that a font has come. */
export const arrivedAt = () => told();
const want = (i: number) => { if (state[i] || Date.now() - (missed.get(i) ?? 0) < 20000) return; const p = fetchFont(i); busy = Promise.all([busy, p]).then(() => {}); };
/** Asks for the fonts a text needs. Costs next to nothing for text that needs none. */
export const wantFonts = (text: string) => { if (PLAIN.test(text)) return; has.forEach((r, i) => { if (!state[i] && r.test(text)) { if (base) want(i); else waiting.add(i); } }); };
/** Waits until every font these texts need is here, or cannot be had. For the export. */
export const standInsFor = async (texts: string[]) => { missed.clear(); for (const t of texts) wantFonts(t); await busy; };
