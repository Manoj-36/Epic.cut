// Fonts of a strong character and more Kannada ones. None is fetched before someone picks it, or sees its name in the list; from then on the
// service worker keeps it (LATER in vite.config.ts). The files and each font's licence lie in src/fonts; docs/fonts.md says where they are from.
import { PACKED, PACK_LETTERS } from './fontpacks.ts';
import { arrivedAt, comes } from './standins.ts';
import north from '../fonts/packs/fonts-north.bin?url';
import south from '../fonts/packs/fonts-south.bin?url';

const files = import.meta.glob<string>('../fonts/*/*.woff2', { query: '?url', import: 'default', eager: true });
const at = (dir: string, part: string) => files[`../fonts/${dir}/more-${dir}-${part}.woff2`];
const KN = 'U+0951-0952,U+0964-0965,U+0C80-0CF3,U+1CD0,U+1CD2-1CD3,U+1CDA,U+1CF2,U+1CF4,U+200C-200D,U+20B9,U+25CC,U+A830-A835';
const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-200B,U+200E-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
/** Name, folder, and the weights a file has in itself. Kannada fonts have a second file for their Latin letters. */
const LATINS: [string, string, string?][] = [
  ['Absans', 'absans'], ['Hanken Grotesk', 'hanken-grotesk', '100 900'], ['Junicode', 'junicode', '300 700'], ['League Gothic', 'league-gothic'], ['Big Shoulders Display', 'big-shoulders-display', '100 900'],
  ['Syne', 'syne', '400 800'], ['Bricolage Grotesque', 'bricolage-grotesque', '200 800'], ['Dela Gothic One', 'dela-gothic-one'], ['Michroma', 'michroma'], ['Gloock', 'gloock'], ['Bodoni Moda', 'bodoni-moda', '400 900'],
  ['Fraunces', 'fraunces', '100 900'], ['Caprasimo', 'caprasimo'], ['Shrikhand', 'shrikhand'], ['Monoton', 'monoton'], ['Bungee', 'bungee'], ['Silkscreen', 'silkscreen'], ['Pixelify Sans', 'pixelify-sans', '400 700'],
  ['Press Start 2P', 'press-start-2p'], ['Special Elite', 'special-elite'], ['UnifrakturCook', 'unifrakturcook'], ['Mr Dafoe', 'mr-dafoe'], ['Sacramento', 'sacramento'], ['Rock Salt', 'rock-salt'], ['Rubik Glitch', 'rubik-glitch'],
  ['Inter', 'inter', '100 900'], ['Space Grotesk', 'space-grotesk', '300 700'], ['Kosugi Maru', 'kosugi-maru'], ['Hammersmith One', 'hammersmith-one'], ['Staatliches', 'staatliches'], ['Secular One', 'secular-one'], ['Londrina Solid', 'londrina-solid'], ['Black Ops One', 'black-ops-one'], ['Germania One', 'germania-one'],
  ['Lobster', 'lobster'], ['Caveat Brush', 'caveat-brush'], ['Satisfy', 'satisfy'], ['Shadows Into Light Two', 'shadows-into-light-two'], ['Abril Fatface', 'abril-fatface'], ['Atomic Age', 'atomic-age'],
  ['Rubik Scribble', 'rubik-scribble'], ['Emilys Candy', 'emilys-candy'], ['Creepster', 'creepster'], ['Frijole', 'frijole'], ['Mystery Quest', 'mystery-quest'], ['Bungee Hairline', 'bungee-hairline'], ['Zen Tokyo Zoo', 'zen-tokyo-zoo'],
];
const KANNADA: [string, string, string?][] = [
  ['Anek Kannada', 'anek-kannada', '100 800'], ['Anek Kannada Wide', 'anek-kannada-wide', '100 800'], ['Akaya Kanadaka', 'akaya-kanadaka'], ['Padyakke Expanded One', 'padyakke-expanded-one'],
  ['Hubballi', 'hubballi'], ['Benne', 'benne'], ['Tiro Kannada', 'tiro-kannada'], ['Noto Serif Kannada', 'noto-serif-kannada', '100 900'],
];
type Face = [string, FontFaceDescriptors];
const FACES = new Map<string, Face[]>([
  ...LATINS.map(([n, d, weight]): [string, Face[]] => [n, [[at(d, 'latin'), weight ? { weight } : {}]]]),
  ['Instrument Serif', [[at('instrument-serif', 'latin'), {}], [at('instrument-serif', 'latin-400i'), { style: 'italic' }]]],
  ['Space Mono', [[at('space-mono', 'latin'), { weight: '100 500' }], [at('space-mono', 'latin-700'), { weight: '600 900' }]]],
  ...KANNADA.map(([n, d, weight]): [string, Face[]] => [n, [[at(d, 'kannada'), { ...(weight ? { weight } : {}), unicodeRange: KN }], [at(d, 'latin'), { ...(weight ? { weight } : {}), unicodeRange: LATIN }]]]),
]);
/** Fonts of other Indian letters lie several in one file: name to its pieces. */
const packed = new Map(PACKED.map(([n, pack, parts]) => [n, { url: { north, south }[pack], parts }])), packs = new Map<string, Promise<ArrayBuffer>>();
const packOf = (url: URL) => { let p = packs.get(url.href); if (!p) { p = fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }); p.catch(() => packs.delete(url.href)); packs.set(url.href, p); } return p; };
/** Names of the fonts that are fetched when wanted. */
export const LAZY = [...FACES.keys(), ...packed.keys()];

const here = new Map<string, number>(); // when it was asked for; Infinity: on its way or here
/** Asks for a font by name. Fonts that are not of this list cost nothing. */
export const wantFont = (name: string) => {
  const faces = FACES.get(name), pack = packed.get(name); if ((!faces && !pack) || Date.now() - (here.get(name) ?? 0) < 20000 || here.get(name) === Infinity) return;
  here.set(name, Infinity);
  comes(async (base) => {
    try {
      const all = await Promise.all(pack ? pack.parts.map(async ([letters, a, n]) => new FontFace(name, (await packOf(new URL(pack.url, base))).slice(a, a + n), { unicodeRange: PACK_LETTERS[letters] }).load()) : faces!.map(async ([url, d]) => { const r = await fetch(new URL(url, base)); if (!r.ok) throw new Error(String(r.status)); return new FontFace(name, await r.arrayBuffer(), d).load(); }));
      const to = typeof document !== 'undefined' ? document.fonts : (self as unknown as { fonts: FontFaceSet }).fonts; for (const f of all) to.add(f); arrivedAt();
    } catch { here.set(name, Date.now()); } // another font stands in; asked again after a while
  });
};
/** Fonts that could not be had may be asked for again at once. */
export const askAgain = () => { for (const [n, t] of here) if (t !== Infinity) here.delete(n); };
