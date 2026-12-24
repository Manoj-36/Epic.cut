// Turns the clean letters of a line into settings of our own text engine: font, weight, slant, size, spacing, colours.
import { DEFAULT_TEXT, type TextStyle, newClip } from '../../core/model.ts';
import type { Look } from './look.ts';
import { hex, inkBox, median } from './pixels.ts';
import { TextPainter, canvas } from './render.ts';
import type { Script } from './script.ts';

export interface FontFit { font: string; weight: number; italic: boolean; spacing: number; em: number; base: number; fit: number; ink: number } // ink: how much of its area the drawn font covers, against the letters seen; em, base (from the top of the mask) in mask pixels
const W = (font: string, ...w: number[]) => w.map((weight): [string, number, boolean] => [font, weight, false]);
const LATIN: [string, number, boolean][] = [
  ...W('Geist', 200, 800), ...W('Poppins', 400, 600, 800), ...W('Montserrat', 500, 700, 900), ...W('Oswald', 400, 700), ...W('Lora', 400, 700), ['Lora', 400, true], ...W('JetBrains Mono', 500, 700),
  ...['Anton', 'Bebas Neue', 'Pacifico', 'Permanent Marker', 'Archivo Black', 'Unbounded', 'Lilita One', 'Bangers', 'DM Serif Display', 'Cinzel', 'Dancing Script', 'Great Vibes', 'Caveat'].flatMap((f) => W(f, 400)),
  ...W('Playfair Display', 700), ['Playfair Display', 700, true], ...W('Baloo Tamma 2', 800),
];
/** For letters that change their font every moment: there a rough match in character says more than a safe one. */
export const EVERY = [...W('Geist', 300, 500, 700), ...LATIN.filter((f) => f[0] !== 'Geist')];
const OTHER: Record<Exclude<Script, 'latin'>, [string, number, boolean][]> = {
  kn: [...W('Noto Sans Kannada', 400, 600, 800), ...W('Baloo Tamma 2', 800)], hi: W('Poppins', 600, 800), ta: W('Noto Sans Tamil', 700), te: W('Noto Sans Telugu', 700), ml: W('Noto Sans Malayalam', 700),
};
const css = (f: string, w: number, i: boolean, px: number) => `${i ? 'italic ' : ''}${w} ${px}px "${f}", "Geist"`;

/** The mask squeezed or stretched to a common size, with a light blur so that a pixel more or less does not matter. */
const norm = (m: ArrayLike<number>, w: number, h: number, b: [number, number, number, number], nw: number, nh: number): Float32Array => {
  const o = new Float32Array(nw * nh), kx = (b[2] - b[0]) / nw, ky = (b[3] - b[1]) / nh;
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    const at = (p: number, q: number) => m[Math.min(h - 1, (b[1] + (y + q) * ky) | 0) * w + Math.min(w - 1, (b[0] + (x + p) * kx) | 0)];
    o[y * nw + x] = (at(0.25, 0.25) + at(0.75, 0.75)) / 2;
  }
  return o;
};
const overlap = (a: Float32Array, b: Float32Array) => { let lo = 0, hi = 0; for (let i = 0; i < a.length; i++) { const p = a[i], q = b[i]; if (p < q) { lo += p; hi += q; } else { lo += q; hi += p; } } return hi ? lo / hi : 0; };

let x: OffscreenCanvasRenderingContext2D | null = null;
const ROUND = new Set(['Baloo Tamma 2', 'Lilita One', 'Unbounded', 'JetBrains Mono']); // near enough to a bold plain font to be mistaken for one
const PLAIN = new Set(['Geist', 'Poppins', 'Montserrat']);
/** A font with a character of its own has to earn its place: when it is hardly closer than a plain one, the plain one it is. A wrong plain font is hardly noticed, a wrong marker pen is. */
const calm = (all: FontFit[]): FontFit[] => {
  const top = all[0], g = all.find((f) => f.font === 'Geist'); if (!top || !g || top === g) return all;
  const by = top.fit - g.fit, near = PLAIN.has(top.font) || top.font === 'Archivo Black', out = top.fit > 0.8 || (near && top.fit > 0.6 && by > 0.04 && Math.abs((top.font === 'Archivo Black' ? 900 : top.weight) - g.weight) < 260) || (!near && top.fit > 0.6 && by > (ROUND.has(top.font) ? 0.15 : 0.08)) || (top.fit > 0.4 && by > 0.2) ? top : g; return out === top ? all : [out, ...all.filter((f) => f !== out)];
};
/** From how far the ink lies between the thinnest and the fat font to a weight. */
const weightOf = (r: number) => Math.round(Math.max(200, Math.min(900, 210 + 820 * r)) / 100) * 100;
/** How heavy letters are, told by how much of their area is ink, and how well a plain font of that weight lies over them. */
export const heftOf = (text: string, look: Look, slant = slantOf(look)): { weight: number; italic: boolean; fit: number } | null => {
  const b = inkBox(look.letters, look.w, look.h, 0.5); if (!b) return null; const box = trimmed(look.letters, look.w, b), some = fitAll(text, look, box, 'latin', slant, [['Geist', 200, false], ['Geist', 800, false]]), thin = some.find((f) => f.weight === 200), fat = some.find((f) => f.weight === 800); if (!thin || !fat || fat.ink <= thin.ink) return null;
  return { weight: weightOf((1 - thin.ink) / (fat.ink - thin.ink)), italic: slant > 0, fit: Math.max(thin.fit, fat.fit) };
};
/** The given fonts over the letters, best first, with specks at the rim left out. */
export const fitsOf = (text: string, look: Look, slant: number, fonts: [string, number, boolean][]): FontFit[] => { const b = inkBox(look.letters, look.w, look.h, 0.5); return b ? fitAll(text, look, trimmed(look.letters, look.w, b), 'latin', slant, fonts) : []; };
const mean = (a: Float32Array) => { let v = 0; for (const q of a) v += q; return v / a.length; };
/** Fonts from the closest to the least close. `text` as it is written, in capitals if it is. */
export const fontsOf = (text: string, look: Look, script: Script, slant = 0, only?: [string, number, boolean][]): FontFit[] => {
  // An outline drawn over the letters eats into them, so the inside is compared on its own.
  const m = look.letters, whole = inkBox(m, look.w, look.h, 0.5);
  if (!whole) return [];
  const top = (box: typeof whole) => {
    if (only || script !== 'latin') return fitAll(text, look, box, script, slant, only);
    // The plain fonts first. How heavy the letters are is told by how much of their area is ink: that holds for thin and blurred letters too, whose outlines no longer say much.
    const some = fitAll(text, look, box, script, slant, LATIN.filter((f) => PLAIN.has(f[0]) && (f[0] !== 'Geist' || f[1] === 200 || f[1] === 800))), thin = some.find((f) => f.weight === 200), fat = some.find((f) => f.font === 'Geist' && f.weight === 800); let quick = some;
    if (thin && fat && fat.ink > thin.ink) { const r = (1 - thin.ink) / (fat.ink - thin.ink), w = weightOf(r), own = fitAll(text, look, box, script, slant, [['Geist', w, false]]).filter((f) => !slant || f.italic); if (r < -0.12) for (const f of own) f.fit = Math.min(f.fit, 0.4); quick = [...own, ...some.filter((f) => f.font !== 'Geist')].sort((p, q) => q.fit - p.fit); } // less ink than the thinnest font: that is not the letters
    quick = calm(quick); return (quick[0]?.fit ?? 0) > 0.76 ? quick : calm([...quick, ...fitAll(text, look, box, script, slant, LATIN.filter((f) => !PLAIN.has(f[0])))].sort((p, q) => q.fit - p.fit));
  };
  const a = top(whole); if (!a.length || a[0].fit > 0.8) return a;
  // A speck or streak stuck to a letter makes the area too big. Leave out rows and columns that hold next to nothing.
  const t = trimmed(m, look.w, whole); if (t.every((v, i) => v === whole[i])) return a;
  const b = fitAll(text, look, t, script, slant, a.slice(0, script === 'latin' ? 1 : 5).map((f) => [f.font, f.weight, f.italic])); return (b[0]?.fit ?? 0) > a[0].fit + 0.03 ? b : a;
};
const trimmed = (m: Float32Array, w: number, b: [number, number, number, number]): [number, number, number, number] => {
  const row = (y: number) => { let s = 0; for (let x = b[0]; x < b[2]; x++) s += m[y * w + x]; return s; }, col = (x: number) => { let s = 0; for (let y = b[1]; y < b[3]; y++) s += m[y * w + x]; return s; };
  const rows = Array.from({ length: b[3] - b[1] }, (_, i) => row(b[1] + i)), few = median(rows) * 0.12, o: typeof b = [...b], most = (b[3] - b[1]) * 0.3;
  while (row(o[1]) < few && o[1] - b[1] < most) o[1]++; while (row(o[3] - 1) < few && b[3] - o[3] < most) o[3]--;
  while (col(o[0]) < 2.5 && o[0] - b[0] < most) o[0]++; while (col(o[2] - 1) < 2.5 && b[2] - o[2] < most) o[2]--;
  return o;
};
const fitAll = (text: string, look: Look, box: [number, number, number, number], script: Script, slant: number, only?: [string, number, boolean][]): FontFit[] => {
  const m = look.letters;
  const bw = box[2] - box[0], bh = box[3] - box[1], nh = 28, nw = Math.max(8, Math.min(340, Math.round((bw / bh) * nh))), want = norm(m, look.w, look.h, box, nw, nh), full = Math.max(1e-3, mean(want)), n = [...text.replace(/\s/g, '')].length + (text.match(/\s/g)?.length ?? 0), out: FontFit[] = [];
  x ??= canvas(1200, 160, true);
  for (const [f, w, it] of only ?? (script === 'latin' ? LATIN : OTHER[script])) {
    for (const tilt of it || script !== 'latin' ? [it] : slant ? (PLAIN.has(f) ? [true] : [false, true]) : [false]) {
      const px = 44; x.setTransform(1, 0, 0, 1, 0, 0); x.font = css(f, w, tilt, px); (x as { letterSpacing?: string }).letterSpacing = '0px';
      const t = x.measureText(text), ih = t.actualBoundingBoxAscent + t.actualBoundingBoxDescent, iw = t.actualBoundingBoxLeft + t.actualBoundingBoxRight;
      if (!(ih > 2) || !(iw > 2)) continue;
      const k = bh / ih, space = n > 1 ? (bw / k - iw) / (n - 1) / px : 0, sp = script === 'latin' ? Math.max(-0.12, Math.min(0.9, space)) : 0;
      const cw = iw + sp * px * (n - 1), s = Math.min(1, 1190 / (cw + 8)), H = Math.ceil(ih * s) + 4, CW = Math.min(1200, Math.ceil(cw * s) + 6);
      if ('letterSpacing' in x) (x as { letterSpacing: string }).letterSpacing = `${sp * px}px`; else if (Math.abs(sp) > 0.01) { /* drawn without spacing; the stretch below makes up for it */ }
      x.clearRect(0, 0, CW, H); x.fillStyle = '#fff'; x.setTransform(s, 0, 0, s, 0, 0); x.fillText(text, t.actualBoundingBoxLeft + 2 / s, t.actualBoundingBoxAscent + 2 / s); x.setTransform(1, 0, 0, 1, 0, 0);
      const d = x.getImageData(0, 0, CW, H).data, a = new Float32Array(CW * H); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
      const b = inkBox(a, CW, H, 0.5); if (!b) continue;
      const drawn = norm(a, CW, H, b, nw, nh), stretch = Math.abs(Math.log((bw / k) / Math.max(1, cw))), fit = overlap(want, drawn) - Math.min(0.12, Math.abs(sp) * 0.5) - Math.min(0.2, stretch);
      out.push({ font: f, weight: w, italic: tilt, spacing: Math.abs(sp) < 0.012 ? 0 : sp, em: px * k, base: box[1] + t.actualBoundingBoxAscent * k, fit, ink: mean(drawn) / full });
    }
  }
  return out.sort((p, q) => q.fit - p.fit);
};

const TWINS: Record<string, string> = { '&': 'ES', '0': 'O', O: '0C', C: 'O', '1': 'Il', l: 'I', I: 'l', '5': 'S', S: '5E', '8': 'B', '|': 'Il', '6': 'G', '€': 'E', $: 'S', '£': 'E', '@': 'a' };
/** The reading and font that together look most like the letters. Tries other readings, signs that are easily mixed up (`maybe`: a word that is likely by itself), and, unless they are `settled`, spaces. */
export const matchOf = (text: string, others: string[], look: Look, script: Script, settled = false, maybe = ''): { text: string; font: FontFit } | null => {
  const lean = slantOf(look); let all = fontsOf(text, look, script, lean), best = all[0], out = text; if (!best) return null;
  if (maybe) { const f = fontsOf(maybe, look, script, lean); if (f[0] && f[0].fit > best.fit - 0.06) { best = f[0]; all = f; out = maybe; } }
  for (const o of others) { if (!fontsOf(o, look, script, 0, [[best.font, best.weight, best.italic]]).some((f) => f.fit > best.fit - 0.05)) continue; const f = fontsOf(o, look, script, lean); if (f[0] && f[0].fit > best.fit + 0.03) { best = f[0]; all = f; out = o; } }
  if (script !== 'latin') return { text: out, font: best };
  const attempt = (q: string, more: number) => { const f = fontsOf(q, look, script, 0, [[best.font, best.weight, best.italic]])[0]; if (!f || f.fit <= best.fit + more) return false; best = f; out = q; return true; };
  // Spaces: a missing or extra one pushes all letters after it out of place, and may even favour the wrong font. The change that helps most goes first.
  // A letter standing alone is rarely a word.
  const alone = (t: string) => t.split(' ').filter((q) => /^[b-hj-z]$/i.test(q)).length, lone = (a: string, b: string) => (alone(b) - alone(a)) * 0.05;
  const start = out, fix = (f0: FontFit, nth: number): { q: string; f: FontFit } => {
    let q0 = out, f1 = f0; const one = (q: string) => fontsOf(q, look, script, 0, [[f0.font, f0.weight, f0.italic]])[0];
    for (let round = 0; round < 5; round++) {
      let top: { q: string; f: FontFit; v: number } | null = null;
      for (let i = 1; i < q0.length; i++) {
        const cut = q0[i] === ' ', q = cut ? q0.slice(0, i) + q0.slice(i + 1) : `${q0.slice(0, i)} ${q0.slice(i)}`; if (!cut && q0[i - 1] === ' ') continue;
        const f = one(q), v = f ? f.fit - f1.fit - (cut ? 0.004 : 0.006) - lone(q0, q) : -1; if (v > 0 && v > (top?.v ?? 0)) top = { q, f, v };
      }
      if (!top && !nth && f1.fit < 0.75 && q0.length < 26) {
        // Two wrong at once can hide each other.
        const flip = (t: string, i: number) => (t[i] === ' ' ? t.slice(0, i) + t.slice(i + 1) : `${t.slice(0, i)} ${t.slice(i)}`);
        for (let j = 2; j < q0.length; j++) { const u = flip(q0, j); for (let i = 1; i < j; i++) { const q = flip(u, i); if (/ {2}| $|^ /.test(q)) continue; const f = one(q), v = f ? f.fit - f1.fit - 0.03 - lone(q0, q) : -1; if (v > 0 && v > (top?.v ?? 0)) top = { q, f, v }; } }
      }
      if (!top) break; f1 = top.f; q0 = top.q;
    }
    return { q: q0, f: f1 };
  };
  if (!settled) { const doubt = all.filter((f, i) => all.findIndex((o) => o.font === f.font) === i).slice(0, best.fit > 0.75 || out.length < 6 ? 1 : 3).map(fix).sort((a, b) => b.f.fit - a.f.fit)[0]; best = doubt.f; out = doubt.q; }
  for (const q of [out.replace(/[\s.,'"`*•-]+$/, ''), out.replace(/^[\s.,'"`*•-]+/, '')]) if (q !== out && q.length > 1) attempt(q, 0);
  if (out !== start) { const f = fontsOf(out, look, script, lean)[0]; if (f.fit > best.fit) best = f; }
  if (best.fit < 0.97 && best.fit > 0.33 && !(settled && out === text)) for (let i = 0; i < out.length; i++) {
    const c = out[i], p = out[i - 1] ?? ' ', n = out[i + 1] ?? ' ', low = /[a-z]/.test(p) || /[a-z]/.test(n), num = /\d/.test(p) || /\d/.test(n), word = /[a-z]/i.test(p) || /[a-z]/i.test(n), letter = /[a-z]/i.test(c);
    for (const t of TWINS[c] ?? '') { if (/\d/.test(t) ? !num : t === 'l' ? !low || (p === ' ' && !low) : !word) continue; if (attempt(out.slice(0, i) + t + out.slice(i + 1), letter ? 0.012 : /\d/.test(c) ? 0 : -0.03)) break; }
  }
  return { text: out, font: best };
};

/** How far the letters lean, as the shear that makes their upright strokes stand up best. */
export const slantOf = (look: Look): number => {
  const b = inkBox(look.letters, look.w, look.h, 0.5); if (!b) return 0;
  let best = 0, top = 0, zero = 0; const hh = (b[3] - b[1]) / 2, my = (b[1] + b[3]) / 2;
  for (let s = -0.1; s <= 0.45; s += 0.05) {
    const col = new Float32Array(look.w * 2); for (let y = b[1]; y < b[3]; y++) for (let q = b[0]; q < b[2]; q++) { const v = look.letters[y * look.w + q]; if (v > 0.3) col[Math.max(0, Math.round(q + (y - my) * s + hh))] += v; }
    let e = 0; for (const v of col) e += v * v; if (Math.abs(s) < 0.01) zero = e; if (e > top) { top = e; best = s; }
  }
  return top > zero * 1.05 && best > 0.08 ? best : 0;
};

const shade = (c: [number, number, number]) => hex(...c);
/** Everything but the words, for one line. `px`: project pixels for each mask pixel. */
export const styleOf = (look: Look, f: FontFit, px: number, upper: boolean): Partial<TextStyle> => {
  const s: Partial<TextStyle> = {
    font: f.font, weight: f.weight, italic: f.italic, size: Math.round(f.em * px), spacing: +f.spacing.toFixed(3), upper, color: shade(look.tint), gradient: look.fill2 ? shade(look.fill2) : '',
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
