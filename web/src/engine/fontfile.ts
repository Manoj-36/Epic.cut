// Says in plain words what is wrong with a font file, before or after the browser refuses it.
const BIG = 40e6;
/** What keeps this file from being a font we can use, or null when its beginning looks right. */
export const fontProblem = (b: Uint8Array): string | null => {
  const tag = String.fromCharCode(...b.subarray(0, 4)), n = b.length;
  if (!n) return 'This file is empty.';
  if (n > BIG) return 'This font is over 40 MB. That is too big to keep the app smooth.';
  if (tag === 'ttcf') return 'This file holds several fonts in one (TTC). Save the one you want as TTF or OTF and add that.';
  if (tag.startsWith('%!') || b[0] === 0x80) return 'This is an old PostScript font. Browsers cannot read those. TTF, OTF, WOFF and WOFF2 work.';
  if (tag.startsWith('PK')) return 'This is a ZIP file. Unpack it first, then add the font file inside.';
  if (!(tag === '\0\x01\0\0' || tag === 'OTTO' || tag === 'true' || tag === 'wOFF' || tag === 'wOF2')) return 'This is not a font file. TTF, OTF, WOFF and WOFF2 work.';
  // These two write their own length into the file, so a download that stopped half way is easy to tell.
  if (tag[0] === 'w' && n >= 12 && new DataView(b.buffer, b.byteOffset, n).getUint32(8) > n) return 'Part of this font file is missing. Download or copy it again.';
  if (tag[0] !== 'w' && n >= 12) { const v = new DataView(b.buffer, b.byteOffset, n), k = v.getUint16(4); for (let i = 0; i < k; i++) { const at = 12 + i * 16; if (at + 16 > n || v.getUint32(at + 8) + v.getUint32(at + 12) > n) return 'Part of this font file is missing. Download or copy it again.'; } }
  return null;
};

let x: CanvasRenderingContext2D | null = null; const known = new Map<string, boolean>();
const drawn = (c: string, font: string) => { x!.clearRect(0, 0, 48, 48); x!.font = `400 26px ${font}`; x!.fillText(c, 10, 33); return x!.getImageData(0, 0, 48, 48).data; };
/** Letters of a text that a loaded font does not have, so that another font draws them. Emoji and signs do not count. */
export const lacking = (font: string, text: string): string[] => {
  if (font === 'Geist') return [];
  x ??= Object.assign(document.createElement('canvas'), { width: 48, height: 48 }).getContext('2d', { willReadFrequently: true })!;
  const rest = '"Geist", "Noto Sans Kannada", "Noto Sans Tamil", "Noto Sans Telugu", "Noto Sans Malayalam", system-ui, sans-serif', out: string[] = [];
  for (const c of [...new Set(text.match(/\p{L}/gu) ?? [])].slice(0, 60)) {
    const key = font + c; let has = known.get(key);
    if (has === undefined) { const a = drawn(c, `"${font}", ${rest}`), b = drawn(c, rest); has = a.some((v, i) => v !== b[i]); known.set(key, has); }
    if (!has) out.push(c);
  }
  return out;
};
/** After another font has loaded, everything is looked at again. */
export const forgetLetters = () => known.clear();
