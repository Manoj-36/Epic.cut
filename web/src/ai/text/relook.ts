// A second look at the letters of texts whose words, times and places are already known. Each word is cut out of the sharpest pictures the video has,
// by itself, so that a word in another weight, font or colour than its neighbours keeps its own look.
import { alike, oneByOne, twins } from './twins.ts';
import { DEFAULT_TEXT, type TextStyle } from '../../core/model.ts';
import { type Look, type Yuv, lookOf } from './look.ts';
import { type Box, type Patch, cropOf, cut, dataOf, distance, hex, inkBox, median, yuvOf } from './pixels.ts';
import { type Hand, handOf } from './hand.ts';
import { canvas } from './render.ts';
import { type FontFit, fitsOf, inkOf, slantOf } from './style.ts';
import type { FoundText, Picture } from './types.ts';
import { settled } from './whole.ts';

const ROWS = 44, PAD = 24; // letters in a cut-out, and the room around them
const gap = (a: Yuv, b: Yuv) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * 1.5, (a[2] - b[2]) * 1.5);
export interface Probe { text: string; fit: number; sans: number; serif: number; own: string; r: number; rs: number; mine: number; w: number; lean: number; tint: string; fill: string; look: number; box: [number, number, number, number]; tall: number; font: FontFit; edge: boolean; letters?: Float32Array; hand?: Hand; from?: number; to?: number; hardIn?: boolean; hardOut?: boolean }
/** One word of a found text: where it stands, in shares of the picture's width. */
export interface Piece { text: string; cx: number; cy: number; w: number; h: number; a: number }

let pen: OffscreenCanvasRenderingContext2D | null = null;
/** Every line and word of a found text with its place. Heights are those of the whole line. */
export const wordsOf = (f: FoundText, PW: number, PH: number): Piece[][] => {
  const st: TextStyle = { ...DEFAULT_TEXT, ...f.style, text: f.text }, ink = inkOf(st, PW, PH), a = (f.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), lines = f.text.split('\n'), hh = (f.h * PH) / PW, ow = f.w;
  const X = f.x + (ink.dx * c - ink.dy * s) / PW, Y = (f.y * PH) / PW + (ink.dx * s + ink.dy * c) / PW, x = (pen ??= canvas(8, 8)); x.font = `${st.italic ? 'italic ' : ''}${st.weight} 100px "${st.font}", "Geist"`;
  const wide = (t: string) => { const m = x.measureText(t); return m.width + [...t].length * (st.spacing ?? 0) * 100; }, most = Math.max(...lines.map(wide)), pitch = lines.length > 1 ? hh / (lines.length - 0.28) : hh, lh = lines.length > 1 ? pitch * 0.72 : hh;
  return lines.map((l, i) => { const W = (wide(l) / most) * ow, x0 = st.align === 'left' ? -ow / 2 : st.align === 'right' ? ow / 2 - W : -W / 2, v = lines.length > 1 ? -hh / 2 + lh / 2 + i * pitch : 0; let at = 0; const all = wide(l) || 1;
    return l.split(' ').filter(Boolean).map((w) => { const k = l.indexOf(w, at), p = wide(l.slice(0, k)) / all, q = wide(l.slice(0, k + w.length)) / all; at = k + w.length; const u = x0 + ((p + q) / 2) * W; return { text: w, cx: X + u * c - v * s, cy: Y + u * s + v * c, w: (q - p) * W, h: lh, a }; }); });
};

const SANS: [string, number, boolean][] = [['Geist', 200, false], ['Geist', 400, false], ['Geist', 600, false], ['Geist', 800, false], ['Poppins', 600, false], ['Montserrat', 700, false], ['Archivo Black', 400, false]];
const SERIF: [string, number, boolean][] = [['Lora', 400, false], ['Lora', 700, false], ['Playfair Display', 700, false], ['DM Serif Display', 400, false]];
/** How much of each pixel is letter: where its colour lies between that of the letters and what is right around them. */
const share = (ps: Patch[], look: Look, reach: number): Float32Array => {
  const { w, h } = look, n = w * h, core = new Uint8Array(n), out = new Float32Array(n); for (let i = 0; i < n; i++) core[i] = look.letters[i] > 0.5 ? 1 : 0;
  const near = distance(core, w, h), F = look.fill;
  for (const p of ps) {
    // the ground of every place, from the pixels a little way out
    const S = 9, cols = Math.ceil(w / S), rows = Math.ceil(h / S), sum = new Float32Array(cols * rows * 4); for (let i = 0; i < n; i++) if (near[i] > reach && near[i] < reach + 14) { const j = (((((i / w) | 0) / S) | 0) * cols + (((i % w) / S) | 0)) * 4; sum[j] += p.d[i]; sum[j + 1] += p.d[n + i]; sum[j + 2] += p.d[2 * n + i]; sum[j + 3]++; }
    const G = new Float32Array(cols * rows * 3); for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const v = [0, 0, 0, 0]; for (let q = 1; q < 6 && v[3] < 25; q++) { v.fill(0); for (let y = Math.max(0, r - q); y <= Math.min(rows - 1, r + q); y++) for (let x = Math.max(0, c - q); x <= Math.min(cols - 1, c + q); x++) for (let e = 0; e < 4; e++) v[e] += sum[(y * cols + x) * 4 + e]; } for (let e = 0; e < 3; e++) G[(r * cols + c) * 3 + e] = v[3] ? v[e] / v[3] : F[e] > 128 ? 0 : 255; }
    for (let i = 0; i < n; i++) { if (near[i] > reach) continue; const j = (((((i / w) | 0) / S) | 0) * cols + (((i % w) / S) | 0)) * 3, a = F[0] - G[j], b = (F[1] - G[j + 1]) * 1.5, c = (F[2] - G[j + 2]) * 1.5, q = a * a + b * b + c * c; if (q < 400) { out[i] += look.letters[i] / ps.length; continue; } out[i] += Math.max(0, Math.min(1, ((p.d[i] - G[j]) * a + (p.d[n + i] - G[j + 1]) * 1.5 * b + (p.d[2 * n + i] - G[j + 2]) * 1.5 * c) / q)) / ps.length; }
  }
  return out;
};
/** Measures one word. `skip`: places of other words. `sharp`: cut-out pixels for each pixel of the video. */
export const probe = (text: string, ps: Patch[], skip: Uint8Array | undefined, sharp: number, known: Yuv, now: [string, number, boolean]): Probe | null => {
  let best: Probe | null = null, top = 0; const { w, h } = ps[0];
  // The next way of cutting the letters out is only tried where the one before did not do.
  for (const way of [() => lookOf(ps, PAD, undefined, skip), () => (ps.length > 1 ? lookOf([ps[ps.length - 1]], PAD, undefined, skip) : []), () => lookOf(ps, PAD, known, skip)]) for (const l of top > 0.75 ? [] : way()) {
    if (l.hollow || top > 0.75) continue; const reach = Math.max(2, Math.min(6, sharp * 1.3)), letters = share(ps, l, reach), look = { ...l, letters }, lean = slantOf(l), box = inkBox(letters, w, h, 0.5); if (!box || Math.abs((box[0] + box[2] - w) / 2) > (w - 2 * PAD) * 0.4 + 5) continue; /* that would be a neighbour */
    const s = fitsOf(text, look, lean, SANS), t = fitsOf(text, look, lean, SERIF), a = s[0], b = t[0]; if (!a) continue; const fit = Math.max(a.fit, b?.fit ?? 0);
    const by = (l: FontFit[], f: string, k: number) => l.find((q) => q.font === f && q.weight === k)?.ink ?? 1, g = [200, 400, 600, 800].map((k) => by(s, 'Geist', k)); let r = 800 + (200 * (1 - g[3])) / Math.max(0.05, g[3] - g[2]); for (let i = 0; i < 3; i++) if (1 < g[i + 1]) { r = 200 + 200 * i + (200 * (1 - g[i])) / Math.max(0.02, g[i + 1] - g[i]); break; }
    const p = by(t, 'Lora', 400), q = by(t, 'Lora', 700), rs = 400 + (300 * (1 - p)) / Math.max(0.03, q - p);
    const mine = fitsOf(text, look, lean, [now])[0]?.fit ?? 0; if (fit > top) { top = fit; best = { text, fit, sans: a.fit, serif: b?.fit ?? 0, own: `${(a.fit > (b?.fit ?? 0) ? a : b).font} ${(a.fit > (b?.fit ?? 0) ? a : b).weight}`, r: Math.round(r), rs: Math.round(rs), mine, w, lean, tint: hex(...l.tint), fill: hex(...l.fill), look: l.score, box: inkBox(letters, w, h, 0.36) ?? box, tall: h - 2 * PAD, font: a.fit > (b?.fit ?? 0) ? a : b, edge: !!l.edge, letters }; }
  }
  if (best?.letters) best.hand = handOf(best.letters, w, best.box);
  return best;
};

/** The letters of a word as they stand in the picture, whatever they say: enough to tell when they come and go. */
const outline = (ps: Patch[], skip: Uint8Array, sharp: number): Probe | null => {
  const { w, h } = ps[0], l = lookOf(ps, PAD, undefined, skip).filter((q) => !q.hollow).sort((a, b) => b.score - a.score)[0]; if (!l) return null; const letters = share(ps, l, Math.max(2, Math.min(6, sharp * 1.3))), box = inkBox(letters, w, h, 0.5); if (!box) return null;
  return { text: '', fit: 0.6, sans: 0, serif: 0, own: '', r: 0, rs: 0, mine: 0, w, lean: 0, tint: hex(...l.tint), fill: hex(...l.fill), look: Math.max(0.31, l.score), box, tall: h - 2 * PAD, font: { font: 'Geist', weight: 400 } as FontFit, edge: false, letters };
};

/** An upright piece of a picture, without touching the rest of it. */
const patchOf = (pic: Picture, b: Box, w: number, h: number): Patch => { const c = cropOf(pic, b, 1); return cut(c, { ...b, cx: b.cx - c.x0, cy: b.cy - c.y0 }, w, h); };

export interface Around { width: number; height: number; more: (t: number, width: number) => Promise<Picture | null>; fps?: number; duration: number; brief?: boolean; cancelled?: () => boolean; log?: (what: string, data?: unknown) => void }
export interface Seen2 { f: FoundText; words: { p: Piece; got: Probe | null }[] }
/** Looks at every word of the texts. */
const BACK = 0.5, ON = 0.4;
/** When each word is there, picture by picture round its first and its last moment: its own colour in the shape of its own letters, and not beside them. */
const edges = async (seen: Seen2[], o: Around, W: number) => {
  const step = 1 / Math.min(30, o.fps || 30), when = new Map<number, (() => void)[]>(); let pic: ImageData | null = null; const done: (() => void)[] = [];
  for (const { f, words } of seen) {
    const len = f.end - f.start; const foreign = !!words[0]?.got && !words[0].got.text; if (f.path || (f.animLoop && !foreign) || (f.animIn && f.animIn !== 'fade') || (f.animOut && f.animOut !== 'fade')) continue;
    for (const { p, got } of words) {
      if (!got?.letters || got.fit < 0.5 || got.look < 0.3) continue; const { w, letters } = got, h = got.tall + 2 * PAD, n = w * h, s = (p.h * W) / ROWS, b: Box = { cx: p.cx * W, cy: p.cy * W, w: w * s, h: h * s, a: p.a }, core: number[] = [], rim: number[] = [], near = distance(letters.map((v) => (v > 0.45 ? 1 : 0)), w, h);
      for (let y = PAD - 12; y < h - PAD + 12; y++) for (let x = PAD - 12; x < w - PAD + 12; x++) { const i = y * w + x; if (letters[i] > 0.75) core.push(i); else if (near[i] > 4 && near[i] < 12) rim.push(i); } if (core.length < 20 || rim.length < 20) continue;
      // A few hundred points are enough, straight from the picture.
      const some = (at: number[], most: number) => { const by = Math.max(1, at.length / most), out: [number, number][] = [], c = Math.cos(b.a), e = Math.sin(b.a); for (let q = 0; q < at.length; q += by) { const i = at[Math.floor(q)], u = ((i % w) + 0.5 - w / 2) * s, v = (((i / w) | 0) + 0.5 - h / 2) * s; out.push([(b.cx + u * c - v * e) / W, (b.cy + u * e + v * c) / W]); } return out; }, pc = some(core, 200), pr = some(rim, 160);
      // How far the letters' places are from what is beside them, on the way from there to the letters' colour. That grows evenly while a word fades in.
      const row = new Map<number, number>(), raw = new Map<number, Yuv>(), value = (): Yuv => { const { data: d, width: pw, height: ph } = pic!, mean = (at: [number, number][]) => { let n = 0; const o = [0, 0, 0]; for (const [u, v] of at) { const x = Math.floor(u * pw), y = Math.floor(v * pw); if (x < 0 || y < 0 || x >= pw || y >= ph) continue; n++; const i = (y * pw + x) * 4; for (let q = 0; q < 3; q++) o[q] += d[i + q]; } return o.map((v) => v / Math.max(1, n)); }, A = mean(pc), B = mean(pr); return [A[0] - B[0], A[1] - B[1], A[2] - B[2]]; };
      const ask = (t: number) => { const k = Math.round(t / step), T = k * step; if (row.has(k) || T < 0 || T > o.duration - step * 0.6) return; row.set(k, 0); raw.set(k, [0, 0, 0]); const l = when.get(k) ?? []; l.push(() => raw.set(k, value())); when.set(k, l); };
      const mid = (f.start + f.end) / 2; for (let t = f.start - BACK; t <= Math.min(mid, f.start + (words.length > 1 ? 1.5 : 0.5)); t += step) ask(t); for (let t = Math.max(mid, f.end - 0.5); t <= f.end + BACK; t += step) ask(t); for (const q of [0.35, 0.5, 0.65]) ask(f.start + len * q);
      done.push(() => {
        const D = [0, 1, 2].map((q) => median([0.35, 0.5, 0.65].map((u) => raw.get(Math.round((f.start + len * u) / step))?.[q] ?? 0))), DD = D.reduce((v, q) => v + q * q, 0); if (DD < 900) return; for (const [k, v] of raw) row.set(k, (v[0] * D[0] + v[1] * D[1] + v[2] * D[2]) / DD);
        const at = (t: number) => row.get(Math.round(t / step)) ?? -1, full = median([0.35, 0.5, 0.65].map((q) => at(f.start + len * q))); if (full < 0.25) return; const get = (k: number) => row.get(k) ?? -1, on = (k: number) => get(k) > full * ON, m = Math.round(mid / step);
        // Another word in the same place: this one is not there before the other has gone, or after it has come.
        const twin = seen.filter((q) => q.f !== f && Math.abs(q.f.x - f.x) < (q.f.w + f.w) * 0.35 && Math.abs(q.f.y - f.y) < (q.f.h + f.h) * 0.35), low = Math.max(0, ...twin.filter((q) => q.f.start < f.start - 0.03 && q.f.end < f.end - 0.03).map((q) => Math.min(f.start, q.f.end))), high = Math.min(1e9, ...twin.filter((q) => q.f.start > f.start + 0.03 && q.f.end > f.end + 0.03).map((q) => Math.max(f.end, q.f.start)));
        let a = Math.round((f.start + Math.min(0.12, len / 3)) / step); while (a < m && !on(a)) a++; while (row.has(a - 1) && (on(a - 1) || (row.has(a - 2) && on(a - 2)))) a--; let z = Math.round((f.end - Math.min(0.12, len / 3)) / step); while (z > m && !on(z)) z--; while (row.has(z + 1) && (on(z + 1) || (row.has(z + 2) && on(z + 2)))) z++;
        // Words that fade are there from the first trace of them.
        const trace = (k: number, by: number) => { const far = [5, 6, 7, 8].map((q) => get(k + by * q)).filter((v) => v > -1), base = far.length ? median(far) : 0; for (let q = 0; q < 6 && row.has(k + by) && get(k + by) > base + (full - base) * 0.1 && get(k + by) < get(k) - full * 0.04; q++) k += by; return k; };
        const quickly = (k: number, by: number) => [-1, 0, 1, 2].filter((q) => get(k + by * q) > full * 0.15 && get(k + by * q) < full * 0.75).length < 2; // all at once, not faded
        if (on(a) && row.has(a - 1)) got.hardIn = quickly(a, -1); if (on(z) && row.has(z + 1)) got.hardOut = quickly(z, 1);
        if (a < m && on(a) && row.has(a - 1)) got.from = Math.max(low, trace(a, -1) * step); else if (a === 0 && on(0)) got.from = 0; if (z > m && on(z) && row.has(z + 1)) got.to = Math.min(high, o.duration, (trace(z, 1) + 1) * step); else if (z > m && on(z) && (z + 1.7) * step > o.duration) got.to = o.duration;
      });
    }
  }
  for (const k of [...when.keys()].sort((a, b) => a - b)) { if (o.cancelled?.()) throw new Error('cancelled'); const got = await o.more(k * step + 0.002, W); pic = got && dataOf(got); if (pic) for (const f of when.get(k)!) f(); }
  for (const f of done) f();
};
export const lookAgain = async (texts: FoundText[], o: Around): Promise<Seen2[]> => {
  const k = 1080 / Math.min(o.width, o.height), PW = Math.round(o.width * k), PH = Math.round(o.height * k), W = Math.min(1080, o.width);
  const jobs = texts.map((f) => { const some = !f.animLoop && !f.path && !!f.style && !/[^\u0000-\u024f\u2000-\u20bf]/.test(f.text), foreign = /[^\u0000-\u024f\u2000-\u20bf]/.test(f.text) && !f.path && !!f.style && !f.text.includes('\n'), words = some ? wordsOf(f, PW, PH).flat() : foreign ? [{ text: f.text, cx: f.x, cy: (f.y * PH) / PW, w: f.w, h: (f.h * PH) / PW, a: (f.rot * Math.PI) / 180 }] : [], a = f.start + (f.animIn ? f.animInDur * 0.8 : 0), b = f.end - (f.animOut ? f.animOutDur * 0.8 : 0), n = b - a > 0.2 ? 2 : 1; return { f, foreign, words, at: words.length ? (n === 1 ? [0.5] : [0.3, 0.8]).map((q) => a + (b - a) * q) : [], ps: words.map((): Patch[] => []), skip: words.map((): Uint8Array[] => []) }; });
  const step = 1 / 15, when = new Map<number, typeof jobs>(); for (const j of jobs) for (const t of j.at) { const q = j.f.end - j.f.start > 0.5 ? Math.round(t / step) * step : t, l = when.get(q); if (l) l.push(j); else when.set(q, [j]); }
  for (const t of [...when.keys()].sort((a, b) => a - b)) {
    if (o.cancelled?.()) throw new Error('cancelled'); const pic = await o.more(t, W); if (!pic) continue; const F = { w: pic.width, h: pic.height };
    for (const j of when.get(t)!) for (const [i, p] of j.words.entries()) {
      const b: Box = { cx: p.cx * F.w, cy: p.cy * F.w, w: p.w * F.w, h: p.h * F.w, a: p.a }, s = b.h / ROWS, w = Math.min(900, Math.round(b.w / s) + 2 * PAD), h = ROWS + 2 * PAD; if (b.h < 7 || b.w < 3) continue;
      j.ps[i].push(patchOf(pic, { ...b, w: w * s, h: h * s }, w, h));
      const m = new Uint8Array(w * h); for (const q of jobs) if (q.f.start < t && q.f.end > t) for (const [e, r] of q.words.entries()) if (q !== j || e !== i) {
        const c = Math.cos(p.a), n = Math.sin(p.a), dx = (r.cx - p.cx) * F.w, dy = (r.cy - p.cy) * F.w, u = (dx * c + dy * n) / s + w / 2, v = (-dx * n + dy * c) / s + h / 2, hw = (r.w * F.w) / s / 2 + 2, hh = (r.h * F.w) / s / 2 + 2; if (Math.abs(r.a - p.a) > 0.12) continue;
        for (let y = Math.max(0, Math.floor(v - hh)); y < Math.min(h, v + hh); y++) for (let x = Math.max(0, Math.floor(u - hw)); x < Math.min(w, u + hw); x++) if (y < PAD - 3 || y >= h - PAD + 3 || x < PAD - 3 || x >= w - PAD + 3) m[y * w + x] = 1;
      }
      j.skip[i].push(m);
    }
  }
  const seen: Seen2[] = jobs.map((j) => ({ f: j.f, words: j.words.map((p, i) => { const ps = j.ps[i]; if (!ps.length) return { p, got: null }; const m = new Uint8Array(ps[0].w * ps[0].h); for (const s of j.skip[i]) for (let e = 0; e < m.length; e++) if (s[e]) m[e] = 1;
    if (j.foreign) return { p, got: outline(ps, m, ROWS / (p.h * W)) };
    return { p, got: probe(j.f.style.upper ? p.text.toUpperCase() : p.text, ps, m, ROWS / (p.h * W), yuvOf(/^#[0-9a-f]{6}/i.test(j.f.style.color ?? '') ? j.f.style.color! : '#fafafa'), [j.f.style.font ?? 'Geist', j.f.style.weight ?? 400, !!j.f.style.italic]) }; }) }));
  if (!o.brief) await edges(seen, o, Math.min(W, 480)); // when a word comes shows on small pictures just as well
  /* slow devices keep the times they had */ for (const { words } of seen) for (const { got } of words) delete got?.letters;
  // Of words in other scripts only the moments are taken: which font they are in cannot be told this way.
  jobs.forEach((j, i) => { if (!j.foreign) return; const g = seen[i].words[0]?.got, f = { ...j.f }; if (g?.from !== undefined && g.from < f.end - 0.05) f.start = +g.from.toFixed(3); if (g?.to !== undefined && g.to > f.start + 0.05) f.end = +g.to.toFixed(3); if (g?.hardIn && f.animIn === 'fade') f.animIn = ''; if (g?.hardOut && f.animOut === 'fade') f.animOut = ''; seen[i] = { f, words: [] }; }); return seen;
};

const PLAIN = new Set(['Geist', 'Poppins', 'Montserrat', 'Archivo Black', 'Oswald', 'Anton', 'Bebas Neue']), SERIFS = new Set(['Lora', 'Playfair Display', 'DM Serif Display', 'Cinzel']);
type Kind = 'sans' | 'serif' | 'other';
interface Say { p: Piece; got: Probe | null; sure: number; kind: Kind; heft: number; tint: Yuv; odds?: number[] }
/** From how much of their area is ink to a weight. Fonts differ: the bounds lie where thin, plain and bold ones of 28 other fonts part. */
const heftOf = (r: number, serif: boolean) => { const at: [number, number][] = serif ? [[300, 400], [520, 400], [560, 500], [585, 600], [640, 700], [2000, 700]] : [[150, 200], [280, 300], [305, 400], [450, 400], [470, 500], [490, 600], [700, 700], [800, 800], [950, 900], [3000, 900]]; let i = 1; for (const q of at) if (r > q[0] && i < at.length - 1 && r > at[i][0]) i++; const [a, u] = at[i - 1], [b, v] = at[i]; return Math.max(200, Math.min(900, Math.round((u + (v - u) * Math.max(0, Math.min(1, (r - a) / (b - a)))) / 100) * 100)); };
const kindOf = (font: string): Kind => (PLAIN.has(font) ? 'sans' : SERIFS.has(font) ? 'serif' : 'other');
/** What several words say together: the value with the most support. */
const most = <T>(ws: Say[], of: (w: Say) => T, like: (a: T, b: T) => boolean): T => { let top = -1, out = of(ws[0]); for (const a of ws) { const v = ws.reduce((s, b) => s + (like(of(a), of(b)) ? b.sure : 0), 0); if (v > top) { top = v; out = of(a); } } return out; };
const middle = (ws: Say[], of: (w: Say) => number) => { const l = [...ws].sort((a, b) => of(a) - of(b)), all = l.reduce((s, w) => s + w.sure, 0); let k = 0; for (const w of l) { k += w.sure; if (k >= all / 2) return of(w); } return of(l[l.length - 1]); };

/** The twelve kinds of letters a word can have: light, regular, bold, each without or with serifs, upright or leaning. */
const KINDS = [0, 1, 2].flatMap((heft) => [0, 1].flatMap((serif) => [0, 1].map((lean) => ({ heft, serif, lean }))));
/** How likely each kind is for each word: what the net says, with which family of fonts lies better over it as a second opinion. */
const kinds = (all: Say[]) => {
  for (const w of all) { const g = w.got; if (!g?.hand || (!w.sure && g.look < 0.5)) continue; const h = g.hand, feet = 1 / (1 + Math.exp(-(g.serif - g.sans) * 15));
    const p = KINDS.map((k) => Math.max(1e-4, h.heft[k.heft] * (k.serif ? h.serif * feet : (1 - h.serif) * (1 - feet)) * (k.lean ? h.lean : 1 - h.lean))), sum = p.reduce((a, b) => a + b, 0); w.odds = p.map((v) => v / sum); if (w.sure) w.kind = KINDS.reduce((a, k, j) => a + (k.serif ? w.odds![j] : 0), 0) > 0.5 ? 'serif' : 'sans'; }
};
/** A video is seldom set in three weights. Where thin and bold words are both plentiful and the plain ones are few or doubtful, those are thin or bold ones that were hard to tell: they go to the side they are nearer to. */
const twoWeights = (all: Say[]) => {
  const l = all.filter((w) => w.odds), of = (w: Say) => [0, 1, 2].map((h) => w.odds!.reduce((a, v, i) => a + (KINDS[i].heft === h ? v : 0), 0)), thick = (w: Say) => (w.kind === 'serif' ? w.got!.rs - 100 : w.got!.r), hefts = l.map(of);
  const thin = l.filter((w, i) => hefts[i][0] > 0.6 && thick(w) < 330).length, bold = l.filter((w, i) => hefts[i][2] > 0.6 && thick(w) > 480).length, firm = l.filter((w, i) => hefts[i][1] > 0.6 && thick(w) > 320 && thick(w) < 430 && w.got!.fit > 0.45).length;
  if (thin < 4 || bold < 4 || firm > Math.min(thin, bold) * 0.3) return;
  l.forEach((w, i) => { const [a, b, c] = hefts[i]; if (b < 0.5) return; const heavy = Math.log((c + 0.01) / (a + 0.01)) + (Math.min(900, Math.max(100, thick(w))) - 390) / 100 > 0, to = heavy ? 2 : 0; w.odds = w.odds!.map((_, k) => { const q = KINDS[k], mid = w.odds![KINDS.findIndex((v) => v.heft === 1 && v.serif === q.serif && v.lean === q.lean)]; return q.heft === 1 ? 1e-4 : w.odds![k] + (q.heft === to ? mid : 0); }); });
};
/** What several words are most likely written in, taken together. */
const kindOfAll = (ws: Say[]) => { const l = ws.filter((w) => w.odds); if (!l.length) return null; const sum = KINDS.map((_, i) => l.reduce((a, w) => a + Math.log(w.odds![i] + 1e-3) * Math.min(1, w.sure), 0)), part = (of: (k: (typeof KINDS)[number]) => number, n: number) => { const top = Math.max(...sum), v = Array(n).fill(0); KINDS.forEach((k, i) => (v[of(k)] += Math.exp(sum[i] - top))); return v.indexOf(Math.max(...v)); }; return { heft: part((k) => k.heft, 3), serif: part((k) => k.serif, 2) === 1, lean: part((k) => k.lean, 2) === 1 }; };

/** The same words in the same place again after a blink are one text that flickers, not two. */
const whole = (texts: FoundText[]): FoundText[] => {
  const out: FoundText[] = [];
  for (const f of [...texts].sort((a, b) => a.start - b.start)) {
    const was = out.findLast((q) => q.text === f.text && Math.abs(q.x - f.x) < 0.02 && Math.abs(q.y - f.y) < 0.02), gap = was ? f.start - was.end : 9; // only the one right before it: in between it may have stood in other letters
    if (was && gap < 0.36 && gap > -0.05 && Math.abs(was.w - f.w) < 0.15 * f.w && (gap > 0.05 || alike(was, f))) { was.end = f.end; was.animLoop ||= 'blink'; was.animOut = f.animOut; was.animOutDur = f.animOutDur; } else out.push({ ...f });
  }
  return texts.length === out.length ? texts : out;
};

/** The texts with the look their letters really have. A line whose words differ becomes several texts. */
export const decide = (seen: Seen2[], PW: number, PH: number): FoundText[] => {
  let rows = Math.max(0, ...seen.map((q) => q.f.row ?? 0));
  const says = seen.map(({ words }) => words.map(({ p, got }): Say => ({ p, got, sure: got && got.fit > ([...p.text].length < 3 ? 0.36 : 0.42) ? (got.fit - 0.3) * Math.min(4, [...p.text].length) * Math.max(0.15, Math.min(1, got.look * 1.5)) : 0, kind: got && got.serif - got.sans > (got.r > 480 ? -0.03 : 0.005) + Math.max(0, 0.6 - got.fit) * 0.25 ? 'serif' : 'sans', heft: got ? got.r : 0, tint: got ? yuvOf(got.tint) : [0, 128, 128] })));
  kinds(says.flat()); twoWeights(says.flat());
  return twins(whole(seen.flatMap(({ f }, n): FoundText[] => {
    const all = says[n];
    // Words that came one by one are texts of their own, each with its moment. Those that were also read alone are there already.
    if (!f.animIn && !f.animLoop && f.text.includes(' ') && !f.text.includes('\n')) { const ps = wordsOf(f, PW, PH).flat(), came = oneByOne(f, ps.map((p) => ({ text: p.text, x: p.cx, y: (p.cy * PW) / PH })), seen.map((q) => q.f)); if (came) { const line = f.row ?? ++rows; return ps.flatMap((p, i) => (came[i].alone ? [] : [{ ...styled({ ...f, path: undefined }, [{ p, got: null, sure: 0, kind: 'sans', heft: 0, tint: [0, 128, 128] }], true, line, PW, PH), start: came[i].at }])); } }
    if (!all.some((w) => w.sure > 0.1)) return all.some((w) => w.odds) && !f.text.includes('\n') ? [styled(f, all, false, f.row, PW, PH)] : [f];
    const one = !f.text.includes('\n'), firm = (w: Say) => w.sure > 0.35, runs: Say[][] = [];
    const apart = (a: Say, b: Say) => gap(a.tint, b.tint) > 75 || (a.kind !== b.kind && Math.min(Math.abs(a.got!.serif - a.got!.sans), Math.abs(b.got!.serif - b.got!.sans)) > 0.05 && Math.min(a.got!.fit, b.got!.fit) > 0.6) || (Math.abs(a.heft - b.heft) > 280 && Math.min(a.heft, b.heft) < 480 && Math.max(a.heft, b.heft) > 600 && Math.min(a.got!.fit, b.got!.fit) > 0.6);
    for (const w of all) { const l = runs[runs.length - 1], last = l?.filter(firm).pop(); if (l && (!one || f.path || f.animLoop || (f.animIn && f.animIn !== 'fade') || !firm(w) || !last || (!apart(last, w) && !(w.got!.from! - last.got!.from! > 0.09)))) l.push(w); else runs.push([w]); }
    const row = runs.length > 1 ? (f.row ?? ++rows) : f.row;
    return runs.map((ws) => styled(f, ws, runs.length > 1, row, PW, PH));
  })));
};
const styled = (f: FoundText, ws: Say[], part: boolean, row: number | undefined, PW: number, PH: number): FoundText => {
  // Most words of a line go together. They may come one by one: then the first one counts.
  const firsts = ws.flatMap((w) => w.got?.from ?? []), lasts = ws.flatMap((w) => w.got?.to ?? []), agreed = (l: number[]) => l.reduce((best, t) => { const n = l.filter((q) => Math.abs(q - t) < 0.05).length; return n > best.n ? { n, t } : best; }, { n: 0, t: 0 }).t; f = { ...f };
  if (ws[0].got?.from !== undefined || firsts.length * 2 >= ws.length) f.start = +(f.text.includes('\n') ? agreed(firsts) : Math.min(...firsts)).toFixed(3);
  if (lasts.length && lasts.length * 2 >= ws.length) { const e = +agreed(lasts).toFixed(3); if (e > f.start + 0.05) f.end = e; }
  if (f.animIn === 'fade' && ws.some((w) => w.got?.hardIn !== undefined) && ws.every((w) => w.got?.hardIn !== false)) f.animIn = ''; if (f.animOut === 'fade' && ws.some((w) => w.got?.hardOut !== undefined) && ws.every((w) => w.got?.hardOut !== false)) f.animOut = '';
  const good = ws.filter((w) => w.sure > 0.1), text = part ? ws.map((w) => w.p.text).join(' ') : f.text, st: Partial<TextStyle> = { ...f.style, text }, was = kindOf(st.font ?? 'Geist'); if (!good.length) {
    // No font lies well over them, but whether they are thin or bold shows all the same.
    const l = ws.filter((w) => w.odds && [...w.p.text].length > 1), part3 = (of: (k: (typeof KINDS)[number]) => boolean) => l.reduce((v, w) => v + w.odds!.reduce((q, p, i) => q + (of(KINDS[i]) ? p : 0), 0), 0) / Math.max(1, l.length), heft = [0, 1, 2].map((h) => part3((q) => q.heft === h)), k = heft.findIndex((v) => v > 0.7), now = /^(Archivo Black|Anton|Bebas Neue|DM Serif Display)$/.test(st.font ?? '') ? 700 : st.weight ?? 400, feet = part3((q) => q.serif === 1), turn = was === 'serif' && feet < 0.2;
    if (l.length && (turn || (k >= 0 && was === 'sans' && (now <= 300 ? 0 : now < 600 ? 1 : 2) !== k))) { const ink = inkOf({ ...f.style, text }, PW, PH); st.font = 'Geist'; st.weight = k >= 0 ? [300, 400, 700][k] : now; st.spacing = 0; const one = inkOf(st, PW, PH); if (one.w > 1 && !part) st.size = Math.max(8, Math.round((st.size ?? 60) * Math.max(0.6, Math.min(1.6, ink.w / one.w)))); }
    if (!part) return { ...f, style: st };
  }
  if (good.length) {
    const told = kindOfAll(good), kind = told ? (told.serif ? 'serif' : 'sans') : most(good, (w) => w.kind, (a, b) => a === b), same = good.filter((w) => w.kind === kind), mine = middle(good, (w) => w.got!.mine), fit = middle(good, (w) => w.got!.fit);
    if (!(was === 'other' && mine > fit - 0.02) && !(!told && fit < 0.55 && mine > fit - 0.08 && kind === was)) {
      const by = heftOf(middle(same.length ? same : good, (q) => (kind === 'serif' ? q.got!.rs : q.got!.r)), kind === 'serif'), step = (x: number) => (x <= 300 ? 0 : x < 600 ? 1 : 2), w = !told || step(by) === told.heft ? by : [300, 400, 700][told.heft], now = st.font === 'Archivo Black' ? 900 : st.font === 'DM Serif Display' ? 700 : st.weight ?? 400;
      if (kind === was && step(now) === step(w) && mine > fit - 0.08 && !/^(Archivo Black|DM Serif Display)$/.test(st.font ?? '')) { if (st.font === 'Geist') st.weight = w; } else { if (kind === 'serif') { st.font = most(same.length ? same : good, (q) => (q.got!.font.font === 'Playfair Display' && w >= 600 ? 'Playfair Display' : 'Lora'), (a, b) => a === b); st.weight = Math.min(700, w); } else { st.font = 'Geist'; st.weight = w; } st.spacing = 0; }
      const lean = good.filter((q) => q.got!.lean > 0).reduce((s, q) => s + q.sure, 0), sum = good.reduce((s, q) => s + q.sure, 0); st.italic = told ? told.lean : kind === 'sans' || lean < sum / 2 ? lean > sum / 2 : st.italic;
    }
    const clear = good.filter((q) => q.got!.look > 0.3); if (clear.length && !st.gradient && !st.bgOn && /^#[0-9a-f]{6}$/i.test(st.color ?? '')) { const c = most(clear, (q) => q.got!.tint, (a, b) => gap(yuvOf(a), yuvOf(b)) < 45); const n = yuvOf(c), own = middle(clear, (q) => q.got!.fit), grey = Math.hypot(n[1] - 128, n[2] - 128) < 22 && n[0] > 40 && n[0] < 225; if (gap(n, yuvOf(st.color!)) > 30 && !grey && own > 0.52) st.color = c; } // a grey is mostly white that mixed with what lies behind
  }
  // Where the letters themselves stand, if every word could be measured.
  const a = (f.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), one = !text.includes('\n'), k = 1 / PW, old = inkOf(f.style, PW, PH), sure = one && ws.every((w) => w.got && w.got.look > 0.3 && w.got.fit > ([...w.p.text].length < 3 ? 0.45 : 0.55));
  const put = ws.map((w) => { const g = w.got, q = w.p.h / ROWS, u = w.p.cx * c + w.p.cy * s, v = -w.p.cx * s + w.p.cy * c; if (!sure || !g) return [u - w.p.w / 2, v - w.p.h / 2, u + w.p.w / 2, v + w.p.h / 2]; const h = g.tall + 2 * PAD; return [u + (g.box[0] - g.w / 2) * q, v + (g.box[1] - h / 2) * q, u + (g.box[2] - g.w / 2) * q, v + (g.box[3] - h / 2) * q]; });
  const B = [Math.min(...put.map((q) => q[0])), Math.min(...put.map((q) => q[1])), Math.max(...put.map((q) => q[2])), Math.max(...put.map((q) => q[3]))], bw = B[2] - B[0], bh = B[3] - B[1], u = (B[0] + B[2]) / 2, v = (B[1] + B[3]) / 2, ow = part ? bw : f.w, oh = (f.h * PH) / PW;
  const wide = ws.every((q) => q.got && q.got.fit > 0.55) ? 2.3 : 1.7, fresh = sure && bw > ow * 0.6 && bw < ow * wide && bh > oh * 0.6 && bh < oh * 1.9;
  if (!fresh && !part && st.font === f.style.font && st.weight === f.style.weight && !!st.italic === !!f.style.italic) return { ...f, style: st, ...(row ? { row } : {}) };
  let X: number, Y: number, w: number, h: number; if (fresh || part) { X = u * c - v * s; Y = u * s + v * c; w = bw; h = fresh ? bh : oh; } else { X = f.x + (old.dx * c - old.dy * s) * k; Y = (f.y * PH) / PW + (old.dx * s + old.dy * c) * k; w = f.w; h = oh; }
  let ink = inkOf(st, PW, PH); const n = [...text].length; if (ink.w > 1 && ink.h > 1) {
    const size = st.size ?? 60, byH = (h * PW) / ink.h, byW = (w * PW) / ink.w, z = one && n > 1 && Math.abs(Math.log(byW / byH)) < 0.18 && fresh ? byH : n === 1 ? Math.sqrt(byW * byH) : byW; st.size = Math.max(8, Math.round(size * z));
    if (one && n > 1 && z !== byW) st.spacing = +Math.max(-0.08, Math.min(0.3, (st.spacing ?? 0) + (w * PW - ink.w * z) / (n - 1) / (size * z))).toFixed(3); ink = inkOf(st, PW, PH);
  }
  return { ...f, text, style: st, x: X - (ink.dx * c - ink.dy * s) * k, y: ((Y - (ink.dx * s + ink.dy * c) * k) * PW) / PH, w, h: (h * PW) / PH, ...(row ? { row } : {}) };
};
export const relook = async (texts: FoundText[], o: Around): Promise<FoundText[]> => { const k = 1080 / Math.min(o.width, o.height); return settled(decide(await lookAgain(twins(texts, true), o), Math.round(o.width * k), Math.round(o.height * k))); };
