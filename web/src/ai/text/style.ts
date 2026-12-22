// Turns the clean letters of a line into settings of our own text engine: font, weight, slant, size, spacing, colours.
import { DEFAULT_TEXT, type TextStyle, newClip } from '../../core/model.ts';
import type { Look } from './look.ts';
import { hex } from './pixels.ts';
import { inkBox } from './read.ts';
import { TextPainter, canvas } from './render.ts';
import type { Script } from './script.ts';

export interface FontFit { font: string; weight: number; italic: boolean; spacing: number; em: number; base: number; fit: number } // em, base (from the top of the mask) in mask pixels
const W = (font: string, ...w: number[]) => w.map((weight): [string, number, boolean] => [font, weight, false]);
const LATIN: [string, number, boolean][] = [
  ...W('Geist', 300, 500, 700, 900), ...W('Poppins', 400, 600, 800), ...W('Montserrat', 500, 700, 900), ...W('Oswald', 400, 700), ...W('Lora', 400, 700), ['Lora', 400, true], ...W('JetBrains Mono', 500, 700),
  ...['Anton', 'Bebas Neue', 'Pacifico', 'Permanent Marker', 'Archivo Black', 'Unbounded', 'Lilita One', 'Bangers', 'DM Serif Display', 'Cinzel', 'Dancing Script', 'Great Vibes', 'Caveat'].flatMap((f) => W(f, 400)),
  ...W('Playfair Display', 700), ['Playfair Display', 700, true], ...W('Baloo Tamma 2', 800),
];
const OTHER: Record<Exclude<Script, 'latin'>, [string, number, boolean][]> = {
  kn: [...W('Noto Sans Kannada', 400, 600, 800), ...W('Baloo Tamma 2', 800)], hi: W('Poppins', 600, 800), ta: W('Noto Sans Tamil', 700), te: W('Noto Sans Telugu', 700), ml: W('Noto Sans Malayalam', 700),
};
const css = (f: string, w: number, i: boolean, px: number) => `${i ? 'italic ' : ''}${w} ${px}px "${f}", "Geist"`;

/** The mask squeezed or stretched to a common size, with a light blur so that a pixel more or less does not matter. */
const norm = (m: ArrayLike<number>, w: number, h: number, b: [number, number, number, number], nw: number, nh: number, step = 1, off = 0): Float32Array => {
  const o = new Float32Array(nw * nh), kx = (b[2] - b[0]) / nw, ky = (b[3] - b[1]) / nh; void h;
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    let s = 0; for (const [p, q] of [[0.17, 0.17], [0.5, 0.5], [0.83, 0.83], [0.17, 0.83], [0.83, 0.17]]) s += m[(Math.min(h - 1, (b[1] + (y + q) * ky) | 0) * w + Math.min(w - 1, (b[0] + (x + p) * kx) | 0)) * step + off];
    o[y * nw + x] = s / 5;
  }
  return o;
};
const overlap = (a: Float32Array, b: Float32Array) => { let lo = 0, hi = 0; for (let i = 0; i < a.length; i++) { const p = a[i], q = b[i]; if (p < q) { lo += p; hi += q; } else { lo += q; hi += p; } } return hi ? lo / hi : 0; };

let x: OffscreenCanvasRenderingContext2D | null = null;
/** Fonts from the closest to the least close. `text` as it is written, in capitals if it is. */
export const fontsOf = (text: string, look: Look, script: Script, slant = 0, only?: [string, number, boolean][]): FontFit[] => {
  // An outline drawn over the letters eats into them, so the inside is compared on its own.
  const m = look.letters, box = inkBox(m, look.w, look.h, 0.5);
  if (!box) return [];
  const bw = box[2] - box[0], bh = box[3] - box[1], nh = 32, nw = Math.max(8, Math.min(420, Math.round((bw / bh) * nh))), want = norm(m, look.w, look.h, box, nw, nh), n = [...text.replace(/\s/g, '')].length + (text.match(/\s/g)?.length ?? 0), out: FontFit[] = [];
  x ??= canvas(1600, 220, true);
  for (const [f, w, it] of only ?? (script === 'latin' ? LATIN : OTHER[script])) {
    for (const tilt of it || script !== 'latin' ? [it] : slant ? [false, true] : [false]) {
      const px = 64; x.setTransform(1, 0, 0, 1, 0, 0); x.font = css(f, w, tilt, px); (x as { letterSpacing?: string }).letterSpacing = '0px';
      const t = x.measureText(text), ih = t.actualBoundingBoxAscent + t.actualBoundingBoxDescent, iw = t.actualBoundingBoxLeft + t.actualBoundingBoxRight;
      if (!(ih > 2) || !(iw > 2)) continue;
      const k = bh / ih, space = n > 1 ? (bw / k - iw) / (n - 1) / px : 0, sp = script === 'latin' ? Math.max(-0.12, Math.min(0.9, space)) : 0;
      const cw = iw + sp * px * (n - 1), s = Math.min(1, 1590 / (cw + 8)), H = Math.ceil(ih * s) + 4, CW = Math.min(1600, Math.ceil(cw * s) + 6);
      if ('letterSpacing' in x) (x as { letterSpacing: string }).letterSpacing = `${sp * px}px`; else if (Math.abs(sp) > 0.01) { /* drawn without spacing; the stretch below makes up for it */ }
      x.clearRect(0, 0, CW, H); x.fillStyle = '#fff'; x.setTransform(s, 0, 0, s, 0, 0); x.fillText(text, t.actualBoundingBoxLeft + 2 / s, t.actualBoundingBoxAscent + 2 / s); x.setTransform(1, 0, 0, 1, 0, 0);
      const d = x.getImageData(0, 0, CW, H).data, a = new Float32Array(CW * H); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
      const b = inkBox(a, CW, H, 0.5); if (!b) continue;
      const stretch = Math.abs(Math.log((bw / k) / Math.max(1, cw))), fit = overlap(want, norm(a, CW, H, b, nw, nh)) - Math.min(0.12, Math.abs(sp) * 0.5) - Math.min(0.2, stretch);
      out.push({ font: f, weight: w, italic: tilt, spacing: Math.abs(sp) < 0.012 ? 0 : sp, em: px * k, base: box[1] + t.actualBoundingBoxAscent * k, fit });
    }
  }
  return out.sort((p, q) => q.fit - p.fit);
};

/** How far the letters lean, as the shear that makes their upright strokes stand up best. */
export const slantOf = (look: Look): number => {
  const b = inkBox(look.letters, look.w, look.h, 0.5); if (!b) return 0;
  let best = 0, top = 0, zero = 0; const hh = (b[3] - b[1]) / 2, my = (b[1] + b[3]) / 2;
  for (let s = -0.1; s <= 0.45; s += 0.05) {
    const col = new Float32Array(look.w * 2); for (let y = b[1]; y < b[3]; y++) for (let q = b[0]; q < b[2]; q++) { const v = look.letters[y * look.w + q]; if (v > 0.3) col[Math.max(0, Math.round(q + (y - my) * s + hh))] += v; }
    let e = 0; for (const v of col) e += v * v; if (Math.abs(s) < 0.01) zero = e; if (e > top) { top = e; best = s; }
  }
  return top > zero * 1.08 && best > 0.08 ? best : 0;
};

const shade = (c: [number, number, number]) => hex(...c);
/** Everything but the words, for one line. `px`: project pixels for each mask pixel. */
export const styleOf = (look: Look, f: FontFit, px: number, upper: boolean): Partial<TextStyle> => {
  const s: Partial<TextStyle> = {
    font: f.font, weight: f.weight, italic: f.italic, size: Math.round(f.em * px), spacing: +f.spacing.toFixed(3), upper, color: shade(look.fill), gradient: look.fill2 ? shade(look.fill2) : '',
    strokeColor: look.edge ? shade(look.edge) : '#000000', stroke: look.edge ? +Math.min(0.3, look.edgeW / f.em).toFixed(3) : 0, shadow: +look.shadow.toFixed(2), shadowColor: look.shadow ? shade(look.shadowColour) : '#000000', bgOn: !!look.box, lineHeight: DEFAULT_TEXT.lineHeight,
  };
  if (look.hollow) s.color = '#00000000';
  if (look.box) { s.bg = shade(look.box.colour); s.bgRadius = +Math.min(0.5, look.box.round / f.em / 2).toFixed(2); s.lineHeight = +Math.max(0.9, Math.min(2, (look.box.y1 - look.box.y0) / f.em - 0.384)).toFixed(2); }
  return s;
};

/** Ink of a finished style inside its own layout: offset of its middle from the layout's middle, and size, in project pixels. */
export const inkOf = (style: Partial<TextStyle>, PW: number, PH: number) => {
  const text = { ...DEFAULT_TEXT, ...style, shadow: 0, bgOn: false }, k = 0.5, p = new TextPainter(newClip('text', { text, start: 0, dur: 9 }), PW, PH, k), W2 = Math.ceil(p.L.w + p.L.pad * 2), H2 = Math.ceil(p.L.h + p.L.pad * 2), c = canvas(W2, H2, true);
  p.draw(c, 1, W2 / 2 - (PW * k) / 2, H2 / 2 - (PH * k) / 2);
  const d = c.getImageData(0, 0, W2, H2).data, a = new Float32Array(W2 * H2); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
  const b = inkBox(a, W2, H2, 0.4) ?? [0, 0, W2, H2];
  return { dx: ((b[0] + b[2]) / 2 - W2 / 2) / k, dy: ((b[1] + b[3]) / 2 - H2 / 2) / k, w: (b[2] - b[0]) / k, h: (b[3] - b[1]) / k, lines: p.L.lines.length };
};
