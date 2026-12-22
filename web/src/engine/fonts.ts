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
import osw4 from '@fontsource/oswald/files/oswald-latin-400-normal.woff2?url';
import osw7 from '@fontsource/oswald/files/oswald-latin-700-normal.woff2?url';
import archivo from '@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff2?url';
import mon5 from '@fontsource/montserrat/files/montserrat-latin-500-normal.woff2?url';
import mon7 from '@fontsource/montserrat/files/montserrat-latin-700-normal.woff2?url';
import mon9 from '@fontsource/montserrat/files/montserrat-latin-900-normal.woff2?url';
import lora4 from '@fontsource/lora/files/lora-latin-400-normal.woff2?url';
import lora7 from '@fontsource/lora/files/lora-latin-700-normal.woff2?url';
import lorai from '@fontsource/lora/files/lora-latin-400-italic.woff2?url';
import dms from '@fontsource/dm-serif-display/files/dm-serif-display-latin-400-normal.woff2?url';
import dance from '@fontsource/dancing-script/files/dancing-script-latin-700-normal.woff2?url';
import vibes from '@fontsource/great-vibes/files/great-vibes-latin-400-normal.woff2?url';
import jet5 from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2?url';
import jet7 from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2?url';
import lilita from '@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2?url';
import bang from '@fontsource/bangers/files/bangers-latin-400-normal.woff2?url';
import unb from '@fontsource/unbounded/files/unbounded-latin-700-normal.woff2?url';
import caveat from '@fontsource/caveat/files/caveat-latin-700-normal.woff2?url';
import cinzel from '@fontsource/cinzel/files/cinzel-latin-700-normal.woff2?url';
import notoTa from '@fontsource/noto-sans-tamil/files/noto-sans-tamil-tamil-700-normal.woff2?url';
import notoTe from '@fontsource/noto-sans-telugu/files/noto-sans-telugu-telugu-700-normal.woff2?url';
import notoMl from '@fontsource/noto-sans-malayalam/files/noto-sans-malayalam-malayalam-700-normal.woff2?url';

import { fontProblem } from './fontfile.ts';
import { arrived, standInsFrom } from './standins.ts';

const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const KN = 'U+0951-0952,U+0964-0965,U+0C80-0CF3,U+1CD0,U+1CD2-1CD3,U+1CDA,U+1CF2,U+1CF4,U+200C-200D,U+20B9,U+25CC,U+A830-A835';
const DEVA = 'U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+20F0,U+25CC,U+A830-A839,U+A8E0-A8FF';
const TAMIL = 'U+0964-0965,U+0B82-0BFA,U+200C-200D,U+20B9,U+25CC';
const TELUGU = 'U+0951-0952,U+0964-0965,U+0C00-0C7F,U+1CDA,U+1CF2,U+200C-200D,U+25CC';
const MALAY = 'U+0307,U+0323,U+0951-0952,U+0964-0965,U+0D00-0D7F,U+1CDA,U+1CF2,U+200C-200D,U+20B9,U+25CC,U+A830-A832';
type Face = [string, string, FontFaceDescriptors];
const FACES: Face[] = [
  ['Geist', geist, { weight: '100 900' }],
  ['Poppins', p4, { weight: '100 500' }], ['Poppins', p6, { weight: '600 700' }], ['Poppins', p8, { weight: '800 900' }],
  ['Poppins', p6d, { weight: '100 700', unicodeRange: DEVA }], ['Poppins', p8d, { weight: '800 900', unicodeRange: DEVA }],
  ['Anton', anton, {}], ['Bebas Neue', bebas, {}], ['Playfair Display', play, { weight: '400 900' }], ['Playfair Display', playi, { weight: '400 900', style: 'italic' }],
  ['Pacifico', pac, {}], ['Permanent Marker', mark, {}],
  ['Baloo Tamma 2', balooK, { weight: '400 900', unicodeRange: KN }], ['Baloo Tamma 2', balooL, { weight: '400 900', unicodeRange: LATIN }],
  ['Noto Sans Kannada', notoK, { weight: '100 900', unicodeRange: KN }],
];
/** Loaded after the ones above, so the first picture does not wait for them. */
const MORE: Face[] = [
  ['Oswald', osw4, { weight: '100 500' }], ['Oswald', osw7, { weight: '600 900' }], ['Archivo Black', archivo, {}],
  ['Montserrat', mon5, { weight: '100 500' }], ['Montserrat', mon7, { weight: '600 700' }], ['Montserrat', mon9, { weight: '800 900' }],
  ['Lora', lora4, { weight: '100 500' }], ['Lora', lora7, { weight: '600 900' }], ['Lora', lorai, { weight: '100 900', style: 'italic' }], ['DM Serif Display', dms, {}],
  ['Dancing Script', dance, {}], ['Great Vibes', vibes, {}], ['Caveat', caveat, {}], ['JetBrains Mono', jet5, { weight: '100 500' }], ['JetBrains Mono', jet7, { weight: '600 900' }],
  ['Lilita One', lilita, {}], ['Bangers', bang, {}], ['Unbounded', unb, {}], ['Cinzel', cinzel, {}],
  ['Noto Sans Tamil', notoTa, { unicodeRange: TAMIL }], ['Noto Sans Telugu', notoTe, { unicodeRange: TELUGU }], ['Noto Sans Malayalam', notoMl, { unicodeRange: MALAY }],
];
const load = (base: string, faces: Face[]) => Promise.all(faces.map(async ([name, url, d]) => {
  try {
    const f = new FontFace(name, await (await fetch(new URL(url, base))).arrayBuffer(), d);
    await f.load();
    (self as unknown as { fonts: FontFaceSet }).fonts?.add(f);
    if (typeof document !== 'undefined') document.fonts.add(f);
  } catch (e) { console.warn('font', name, e); }
})).then(() => {});
const heard = new Set<() => void>(), tell = () => { arrived.n++; for (const f of heard) f(); };
/** Calls back whenever another font can be used here, so that text is measured and drawn again. */
export const onFonts = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
let all: Promise<void> | null = null, more: Promise<void> | null = null;
/** Loads the fonts most projects use into this context (page or worker). */
export const loadFonts = (base: string) => { if (!all) { standInsFrom(base, tell); all = load(base, FACES).then(tell); } return all; };
/** Every bundled font. */
export const allFonts = (base: string) => (more ??= loadFonts(base).then(() => load(base, MORE)).then(tell));

// ---------- fonts from the device ----------
/** The name under which a font from a file is known in a text style. */
export const ownFont = (id: string | undefined, otherwise = '') => (id ? `own-${id}` : otherwise);
/** The file behind a font name, for fonts that came from the device. */
export const fontId = (name: string) => (name.startsWith('own-') ? name.slice(4) : undefined);
const mine = new Set<string>();
/** Loads a font file into this context (page or worker). Fails when the browser cannot read it. */
export const loadOwnFont = async (id: string, file: Blob) => {
  if (mine.has(id)) return;
  const data = await file.arrayBuffer(), bad = fontProblem(new Uint8Array(data)); if (bad) throw new Error(bad);
  const f = new FontFace(ownFont(id), data, { weight: '100 900' });
  try { await f.load(); } catch { throw new Error('This font file is damaged, or this browser cannot read it.'); }
  (typeof document !== 'undefined' ? document.fonts : (self as unknown as { fonts: FontFaceSet }).fonts).add(f);
  mine.add(id); tell();
};
