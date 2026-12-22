import geist from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url';
import p4 from '@fontsource/poppins/files/poppins-latin-400-normal.woff2?url';
import p6 from '@fontsource/poppins/files/poppins-latin-600-normal.woff2?url';
import p8 from '@fontsource/poppins/files/poppins-latin-800-normal.woff2?url';
import p6d from '@fontsource/poppins/files/poppins-devanagari-600-normal.woff2?url';
import p8d from '@fontsource/poppins/files/poppins-devanagari-800-normal.woff2?url';
import anton from '@fontsource/anton/files/anton-latin-400-normal.woff2?url';
import bebas from '@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2?url';
import play from '@fontsource/playfair-display/files/playfair-display-latin-700-normal.woff2?url';
import playi from '@fontsource/playfair-display/files/playfair-display-latin-700-italic.woff2?url';
import pac from '@fontsource/pacifico/files/pacifico-latin-400-normal.woff2?url';
import mark from '@fontsource/permanent-marker/files/permanent-marker-latin-400-normal.woff2?url';
import balooK from '@fontsource/baloo-tamma-2/files/baloo-tamma-2-kannada-800-normal.woff2?url';
import balooL from '@fontsource/baloo-tamma-2/files/baloo-tamma-2-latin-800-normal.woff2?url';
import notoK from '@fontsource-variable/noto-sans-kannada/files/noto-sans-kannada-kannada-wght-normal.woff2?url';

const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const KN = 'U+0951-0952,U+0964-0965,U+0C80-0CF3,U+1CD0,U+1CD2-1CD3,U+1CDA,U+1CF2,U+1CF4,U+200C-200D,U+20B9,U+25CC,U+A830-A835';
const DEVA = 'U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+20F0,U+25CC,U+A830-A839,U+A8E0-A8FF';
const FACES: [string, string, FontFaceDescriptors][] = [
  ['Geist', geist, { weight: '100 900' }],
  ['Poppins', p4, { weight: '100 500' }], ['Poppins', p6, { weight: '600 700' }], ['Poppins', p8, { weight: '800 900' }],
  ['Poppins', p6d, { weight: '100 700', unicodeRange: DEVA }], ['Poppins', p8d, { weight: '800 900', unicodeRange: DEVA }],
  ['Anton', anton, {}], ['Bebas Neue', bebas, {}], ['Playfair Display', play, { weight: '400 900' }], ['Playfair Display', playi, { weight: '400 900', style: 'italic' }],
  ['Pacifico', pac, {}], ['Permanent Marker', mark, {}],
  ['Baloo Tamma 2', balooK, { weight: '400 900', unicodeRange: KN }], ['Baloo Tamma 2', balooL, { weight: '400 900', unicodeRange: LATIN }],
  ['Noto Sans Kannada', notoK, { weight: '100 900', unicodeRange: KN }],
];
let all: Promise<void> | null = null;
/** Loads every bundled font into this context (page or worker). */
export const loadFonts = (base: string) => (all ??= Promise.all(FACES.map(async ([name, url, d]) => {
  try {
    const f = new FontFace(name, await (await fetch(new URL(url, base))).arrayBuffer(), d);
    await f.load();
    (self as unknown as { fonts: FontFaceSet }).fonts?.add(f);
    if (typeof document !== 'undefined') document.fonts.add(f);
  } catch (e) { console.warn('font', name, e); }
})).then(() => {}));

// ---------- fonts from the device ----------
/** The name under which a font from a file is known in a text style. */
export const ownFont = (id: string | undefined, otherwise = '') => (id ? `own-${id}` : otherwise);
/** The file behind a font name, for fonts that came from the device. */
export const fontId = (name: string) => (name.startsWith('own-') ? name.slice(4) : undefined);
const mine = new Set<string>();
/** Loads a font file into this context (page or worker). Fails when the browser cannot read it. */
export const loadOwnFont = async (id: string, file: Blob) => {
  if (mine.has(id)) return;
  const f = new FontFace(ownFont(id), await file.arrayBuffer(), { weight: '100 900' });
  await f.load();
  (typeof document !== 'undefined' ? document.fonts : (self as unknown as { fonts: FontFaceSet }).fonts).add(f);
  mine.add(id);
};
