// Puts the fonts of Hindi, Tamil, Telugu and Malayalam into two files, because the test page may only hold so many files.
//   node tools/fontpack.mjs FOLDER-WITH-@fontsource     writes src/fonts/packs/*.bin, src/engine/fontpacks.ts and each font's licence
import fs from 'node:fs'; import path from 'node:path';
const from = process.argv[2], U = {
  devanagari: 'U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+20F0,U+25CC,U+A830-A839,U+A8E0-A8FF', tamil: 'U+0964-0965,U+0B82-0BFA,U+200C-200D,U+20B9,U+25CC',
  telugu: 'U+0951-0952,U+0964-0965,U+0C00-0C7F,U+1CDA,U+1CF2,U+200C-200D,U+25CC', malayalam: 'U+0307,U+0323,U+0951-0952,U+0964-0965,U+0D00-0D7F,U+1CDA,U+1CF2,U+200C-200D,U+20B9,U+25CC,U+A830-A832',
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-200B,U+200E-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD' };
const PACKS = {
  north: [['Baloo 2', 'baloo-2', 800, 'devanagari'], ['Kalam', 'kalam', 700, 'devanagari'], ['Tiro Devanagari Hindi', 'tiro-devanagari-hindi', 400, 'devanagari'], ['Rozha One', 'rozha-one', 400, 'devanagari'],
    ['Baloo Thambi 2', 'baloo-thambi-2', 800, 'tamil'], ['Kavivanar', 'kavivanar', 400, 'tamil'], ['Noto Serif Tamil', 'noto-serif-tamil', 700, 'tamil'], ['Coiny', 'coiny', 400, 'tamil'], ['Catamaran', 'catamaran', 800, 'tamil']],
  south: [['Baloo Tammudu 2', 'baloo-tammudu-2', 800, 'telugu'], ['Ravi Prakash', 'ravi-prakash', 400, 'telugu'], ['Noto Serif Telugu', 'noto-serif-telugu', 700, 'telugu'], ['Ramabhadra', 'ramabhadra', 400, 'telugu'],
    ['Baloo Chettan 2', 'baloo-chettan-2', 800, 'malayalam'], ['Chilanka', 'chilanka', 400, 'malayalam'], ['Noto Serif Malayalam', 'noto-serif-malayalam', 700, 'malayalam'], ['Gayathri', 'gayathri', 700, 'malayalam'], ['Tenali Ramakrishna', 'tenali-ramakrishna', 400, 'telugu']],
};
fs.mkdirSync('src/fonts/packs', { recursive: true }); const list = [];
for (const [pack, fonts] of Object.entries(PACKS)) {
  const bits = []; let at = 0;
  for (const [name, dir, weight, script] of fonts) {
    const d = path.join(from, '@fontsource', dir), parts = [];
    for (const s of [script, 'latin']) { const b = fs.readFileSync(path.join(d, 'files', `${dir}-${s}-${weight}-normal.woff2`)); parts.push([s, at, b.length]); bits.push(b); at += b.length; }
    list.push([name, pack, parts]); fs.mkdirSync(`src/fonts/${dir}`, { recursive: true }); fs.copyFileSync(path.join(d, 'LICENSE'), `src/fonts/${dir}/LICENSE.txt`);
  }
  fs.writeFileSync(`src/fonts/packs/fonts-${pack}.bin`, Buffer.concat(bits)); console.log(pack, at);
}
fs.writeFileSync('src/engine/fontpacks.ts', `// Made by tools/fontpack.mjs: several fonts in one file, with the place of each. Letters, where its piece begins, how long it is.
export const PACK_LETTERS: Record<string, string> = ${JSON.stringify(U, null, 2).replace(/"(\w+)":/g, '$1:').replaceAll("'", "\\'").replace(/"/g, "'")};
export const PACKED: [name: string, pack: 'north' | 'south', parts: [letters: string, at: number, size: number][]][] = [
${list.map((x) => `  ${JSON.stringify(x).replace(/"/g, "'").replace(/,/g, ', ')},`).join('\n')}
];
`);
