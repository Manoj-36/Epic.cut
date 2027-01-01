// Text and sticker drawing. Runs in the worker for rendering and on the page for measuring.
import { type Stroke, strokeOf } from '../core/strokes.ts';
import type { Clip, TextStyle } from '../core/model.ts';
import { clamp, ease } from '../core/model.ts';
import type { Pose } from '../core/geometry.ts';
import { type By, type Look, OLD_LETTERS, along, entering, isPieceMove, partOf, reachOf, setOf, standing, turns } from '../core/pieces.ts';
import { fromRight, hasRight, joined, letters, levels, shapes, visual } from '../core/script.ts';
import { spokenAt, wordsOf } from '../core/words.ts';
import { wantFont } from './morefonts.ts';
import { STAND_INS, arrived, wantFonts } from './standins.ts';
import { plateOf } from './plates.ts';

type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
/** A letter, word or line to be drawn by itself: what to draw, where it starts, and which line, word and spoken word it belongs to. */
interface Piece { s: string; raw: string; x: number; w: number; line: number; word: number; tok: number; i: number; rtl: boolean }
/** Pieces that move as one, with their middle and the line under their letters. */
interface Unit { x: number; y: number; foot: number; l: number; r: number; turn: number; i: number }
/** A line of the text: where it stands, and the size, spacing and look of its paragraph. */
export interface Line { s: string; x: number; w: number; y: number; rtl: boolean; em: number; sp: number; asc: number; st: TextStyle }
/** `mid`: the middle of the lines. `put`: where a letter goes that does not stay on its straight line, from there to its place. */
export interface TextLayout { w: number; h: number; pad: number; mid: number; put: ((x: number, line: number, i: number) => Way) | null; lines: Line[]; readonly pieces: Piece[]; readonly words: number; em: number; asc: number; tall: number; cut(by: By): Piece[]; units(by: By, order: string): { of: number[]; all: Unit[]; last: number } }

/** Widths in proportion to the size. Without this, Windows and Linux round each letter to whole pixels, and a small preview breaks lines differently from the file. */
const exact = (c: Ctx) => { if ('textRendering' in c) (c as { textRendering: string }).textRendering = 'geometricPrecision'; };
let measure: Ctx | null = null;
const mctx = () => (measure ??= typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(8, 8).getContext('2d')! : document.createElement('canvas').getContext('2d')!);

// The last name is of no font. A canvas remembers what it found for a list of names, also when one of them has arrived since; a new list makes it look again.
const fontOf = (s: TextStyle, px: number) => `${s.italic ? 'italic ' : ''}${s.weight} ${px}px "${s.font}", "Geist", "Noto Sans Kannada", "Noto Sans Tamil", "Noto Sans Telugu", "Noto Sans Malayalam", ${STAND_INS}, "Noto Sans", system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif, "as of ${arrived.n}"`;
/** Writing without gaps between words. */
const NOSPACE = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]/;
const cutter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;
/** Letters that some fonts draw as one shape. */
const LIGA = /^(?:f+[fijlt]|Th|tt)$/;
/** Words of writing without gaps. A stack of consonants stays whole. */
const wordsIn = (s: string) => { const o: string[] = []; for (const { segment: w } of cutter!.segment(s)) { if (o.length && (/[\u17d2\u1039]$/.test(o[o.length - 1]) || /^\p{M}/u.test(w))) o[o.length - 1] += w; else o.push(w); } return o; };
/** Pieces a line may break between: words, and parts of anything too long to fit on a line by itself. */
const words = (s: string, fits: (s: string) => boolean): string[] => s.split(/(?<=\s)/).flatMap((w) => {
  if (fits(w)) return [w];
  const parts = cutter ? [...cutter.segment(w)].map((x) => x.segment) : [w];
  return parts.flatMap((q) => (fits(q) ? [q] : letters(q)));
});

/** Lays the text out in canvas pixels. `k` is the render scale (1 at project size). A text that keeps its place gets the size at which its words fit where the old ones stood. */
export const layoutText = (st: TextStyle, W: number, k = 1): TextLayout => {
  if (!st.keep || st.keep === st.text) return lay(st, W, k);
  const old = lay({ ...st, text: st.keep }, W, k), wide = Math.max(old.em * 1.2, ...old.lines.map((l) => l.w)) * 1.01, at = (f: number) => lay({ ...st, size: st.size * f }, W, k, wide);
  const ok = (L: TextLayout) => L.lines.length <= old.lines.length && L.lines.every((l) => l.w <= wide);
  let best = at(1); if (ok(best)) return best;
  let a = 0.2, b = 1; best = at(a); for (let i = 0; i < 7; i++) { const m = (a + b) / 2, L = at(m); if (ok(L)) { a = m; best = L; } else b = m; }
  return best;
};
const lay = (st: TextStyle, W: number, k: number, most = 1e9): TextLayout => {
  const c = mctx();
  const em = st.size * k, plate = st.bgOn && !st.bgFull ? plateOf(st.plate?.id) : null;
  exact(c);
  const paras = st.text.split('\n'), other = paras.length > 1 && st.small ? smallOf(st) : null, styles = paras.map((_, i) => (other && (st.small!.first ? i === 0 : i > 0) ? other : st));
  const said = paras.map((q, i) => cased(q, styles[i])), raw = said.join('\n') || ' '; if (raw === ' ') said[0] = raw;
  wantFonts(raw); wantFont(st.font); if (other) wantFont(other.font);
  const spOf = (q: TextStyle) => (joined(raw) ? 0 : q.spacing * q.size * k); // joined writing is never pulled apart
  const use = (q: TextStyle) => { c.font = fontOf(q, q.size * k); if ('letterSpacing' in c) (c as { letterSpacing: string }).letterSpacing = `${spOf(q)}px`; };
  const bp = st.bgOn ? em * (st.bgW ?? 0.32) : em * 0.08;
  const maxW = Math.max(em, Math.min(most, plate ? W * k * 0.92 * (plate.fit ?? 0.9) - plate.room(0, 0, em)[0] * (plate.fit ? 0 : 1) : (W * k * 0.92 - (st.bgOn ? bp * 2 : 0)) * (st.bend ? 1 + Math.abs(st.bend) * 1.7 : 1))); // an arc is narrower than its line is long
  const out: string[] = [], first: number[] = [], right: boolean[] = [], look: TextStyle[] = []; // `first`: which word of the text each line begins with
  let tok = -1;
  for (const [pi, para] of said.entries()) {
    let line = '', open = false, f = -1; const rtl = fromRight(para); use(styles[pi]);
    const push = () => { out.push(line.trimEnd()); first.push(f); right.push(rtl); look.push(styles[pi]); f = -1; };
    for (const word of words(para, (s) => c.measureText(s.trimEnd()).width <= maxW)) {
      if (word.trim() && !open) tok++;
      if (line && c.measureText((line + word).trimEnd()).width > maxW) { push(); line = word; } else line += word;
      if (word.trim()) { if (f < 0) f = tok; open = !/\s$/.test(word); } else open = false;
    }
    push();
  }
  const lh = em * st.lineHeight, each = look.map((q) => q.size * k * st.lineHeight), tall = other ? each.reduce((x, y) => x + y, 0) + em * 0.06 * new Set(look).size : lh * out.length;
  const ws = out.map((l, i) => { use(look[i]); return c.measureText(l).width; });
  const inner = Math.max(em * 0.5, ...ws), bh = st.bgOn ? (st.bgH ?? 0.192) * em * 2 : bp;
  const round = !plate && st.bgW === undefined && st.bgH === undefined, room = plate ? plate.room(inner, tall, em) : [bp, bh / 2, bp, bh / 2];
  let w = inner + room[0] + room[2], h = round ? tall + bp * (st.bgOn ? 1.2 : 1) : tall + room[1] + room[3];
  const caps = !!plate && /^[^\p{Ll}\p{Lo}]*$/u.test(raw); // capitals alone stand in the middle of their plate
  const rise = new Map<TextStyle, number>(), ascOf = (q: TextStyle) => { let v = rise.get(q); if (v === undefined) { use(q); c.direction = 'ltr'; const m = c.measureText(caps ? 'H' : 'Hg'); rise.set(q, (v = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2)); } return v; };
  let down = room[1]; const mid = room[0] + inner / 2;
  const lines: Line[] = out.map((s, i) => {
    const q = look[i], y = plate || other || !round ? down + each[i] / 2 : h / 2 - (lh * out.length) / 2 + lh * (i + 0.5); down += each[i] + (other && look[i + 1] && look[i + 1] !== q ? em * 0.06 : 0);
    return { s, w: ws[i], x: plate ? (st.align === 'left' ? room[0] : st.align === 'right' ? room[0] + inner - ws[i] : mid - ws[i] / 2) : st.align === 'left' ? bp : st.align === 'right' ? w - bp - ws[i] : (w - ws[i]) / 2, y, rtl: right[i], em: q.size * k, sp: spOf(q), asc: ascOf(q), st: q };
  });
  // Cut into pieces only when something moves by itself.
  let pieces: Piece[] | null = null, count = 0; const cuts = new Map<By, Piece[]>(), sets = new Map<string, ReturnType<TextLayout['units']>>(), asc = ascOf(st);
  const cutUp = (): Piece[] => {
    if (pieces) return pieces;
    pieces = []; exact(c);
    let word = -1, i = 0; const all = pieces, wide = (q: string, rtl = false) => { c.direction = rtl ? 'rtl' : 'ltr'; return c.measureText(q).width; };
    lines.forEach((l, li) => {
      const em = l.em; use(l.st);
      let tok = first[li] - 1; const ps: { s: string; raw: string; word: number; tok: number }[] = [];
      for (const chunk of l.s.split(/(?<=\s)/)) { if (chunk.trim()) tok++; for (const wd of NOSPACE.test(chunk) && cutter ? wordsIn(chunk) : [chunk]) { word++; for (const q of shapes(wd)) { const l = ps[ps.length - 1]; if (l && l.word === word && LIGA.test(l.raw + q.raw) && Math.abs(wide(l.raw + q.raw) - wide(l.raw) - wide(q.raw)) > em * 0.015) { l.raw += q.raw; l.s = l.raw; } else ps.push({ ...q, word, tok }); } } }
      const put = (q: (typeof ps)[number], x: number, w: number, rtl: boolean) => { if (q.raw.trim()) all.push({ ...q, x: l.x + x, w, line: li, i: 0, rtl }); };
      if (!hasRight(l.s)) { let pre = ''; for (const q of ps) { pre += q.raw; const w = wide(q.s); put(q, wide(pre) - w, w, false); } } else {
        // Mixed directions: runs as they stand on the screen, and inside each run the letters from its own side.
        let x = 0; const start = all.length; const at = new Map<Piece, number>();
        for (const [a, b, level] of visual(levels(ps.map((q) => q.raw), l.rtl))) {
          const rtl = level % 2 === 1, W = wide(ps.slice(a, b).map((q) => q.raw).join(''), rtl); let pre = '';
          for (let k = a; k < b; k++) { pre += ps[k].raw; const x1 = k + 1 === b ? W : wide(pre + (ps[k].s.endsWith('\u200d') ? '\u200d' : ''), rtl), w = wide(ps[k].s, rtl), n = all.length; put(ps[k], x + (rtl ? W - x1 : x1 - w), w, rtl); if (all.length > n) at.set(all[n], k); }
          x += W;
        }
        all.push(...all.splice(start).sort((p, q) => at.get(p)! - at.get(q)!));
      }
    });
    for (const q of all) q.i = i++;
    count = word + 1; return all;
  };
  const cut = (by: By): Piece[] => {
    let o = cuts.get(by); if (o) return o;
    const ps = cutUp();
    if (by === 'letter') o = ps;
    else if (by === 'word') {
      // A word is drawn in one go, so its letters join and overlap as they do at rest. A word in two directions is drawn in parts.
      o = []; const src = new Map<Piece, number>(); let last: Piece | null = null;
      for (const p of ps) { const l = o[o.length - 1]; if (l && last && l.word === p.word && l.line === p.line && l.rtl === p.rtl && last.i + 1 === p.i) { l.raw += p.raw; l.s = l.raw; const x = Math.min(l.x, p.x); l.w = Math.max(l.x + l.w, p.x + p.w) - x; l.x = x; } else { const q = { ...p, s: p.raw, i: o.length }; src.set(q, p.i); o.push(q); } last = p; }
    } else o = lines.map((l, i) => ({ s: l.s, raw: l.s, x: l.x, w: l.w, line: i, word: i, tok: i, i, rtl: l.rtl })).filter((l) => l.s.trim());
    cuts.set(by, o); return o;
  };
  const units: TextLayout['units'] = (by, order) => {
    const key = `${by}${order}`, had = sets.get(key); if (had) return had;
    const ps = cut('letter'), ids = new Map<number, number>(), of = ps.map((p) => { const k = by === 'block' ? 0 : by === 'line' ? p.line : by === 'word' ? p.word : p.i; if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k)!; }), all = [...ids.values()].map((i): Unit => ({ x: 0, y: 0, foot: 0, l: 1e9, r: -1e9, turn: 0, i })), t = turns(all.length, order as 'forward'), top = all.map(() => 1e9), low = all.map(() => -1e9);
    ps.forEach((p, k) => { const u = all[of[k]], y = lines[p.line].y; u.l = Math.min(u.l, p.x); u.r = Math.max(u.r, p.x + p.w); top[u.i] = Math.min(top[u.i], y); low[u.i] = Math.max(low[u.i], y); });
    for (const u of all) { u.x = (u.l + u.r) / 2; u.y = (top[u.i] + low[u.i]) / 2; u.foot = low[u.i]; u.turn = t[u.i]; }
    const o = { of, all, last: Math.max(0, ...t) }; sets.set(key, o); return o;
  };
  c.direction = 'ltr';
  // Letters off their straight line: on an arc, or under each other. The room is measured from where they land.
  let put: TextLayout['put'] = null;
  if (out.join('').trim() && (Math.abs(st.bend ?? 0) > 0.004 || (st.upright && !hasRight(raw)))) {
    const at = st.upright && !hasRight(raw) ? stacked(cutUp(), lines, em, st) : arc(lines, mid, st.bend!), box = [1e9, 1e9, -1e9, -1e9];
    const see = (x: number, y: number, m: Way) => { const X = m[0] * x + m[2] * y + m[4], Y = m[1] * x + m[3] * y + m[5]; box[0] = Math.min(box[0], X); box[1] = Math.min(box[1], Y); box[2] = Math.max(box[2], X); box[3] = Math.max(box[3], Y); };
    lines.forEach((l, li) => { const half = Math.max(l.em * st.lineHeight, l.em * 1.2) / 2; for (const q of st.upright ? cutUp().filter((z) => z.line === li) : Array.from({ length: 25 }, (_, i) => ({ x: l.x + (l.w * i) / 24, w: 0, i: 0 }))) { const m = at(q.x + q.w / 2, li, q.i); for (const x of [q.x, q.x + q.w]) for (const y of [l.y - half, l.y + half]) see(x, y, m); } });
    const iw = box[2] - box[0], ih = box[3] - box[1], [l, t, r, b] = plate ? plate.room(iw, ih, em) : [bp, bh / 2, bp, bh / 2]; w = iw + l + r; h = ih + t + b;
    put = (x, line, i) => { const m = at(x, line, i); return [m[0], m[1], m[2], m[3], m[4] + l - box[0], m[5] + t - box[1]]; };
  }
  return { w, h, pad: Math.ceil(em * (0.45 + st.stroke + st.shadow * 0.5 + over(st))), mid, put, lines, get pieces() { return cutUp(); }, get words() { cutUp(); return count; }, cut, units, em, tall: lh, asc };
};
/** Upper, lower or title letters. */
const cased = (s: string, st: TextStyle) => (st.upper ? s.toLocaleUpperCase() : st.letters === 'lower' ? s.toLocaleLowerCase() : st.letters === 'title' ? s.toLocaleLowerCase().replace(/(^|[\s(\[\u201c"\u2018-])(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase()) : s);
const smallOf = (st: TextStyle): TextStyle => { const { size, first: _, ...o } = st.small!; return { ...st, ...(o.color ? { gradient: '', fill: undefined } : {}), ...o, size: st.size * size }; };
/** Room that the light, second line, shadow and side of the letters need beyond the usual, as a share of the size. */
const over = (st: TextStyle) => (st.line2?.wide ?? 0) + (st.glow ? st.glow.range * 1.2 : 0) + (st.cast ? st.cast.far * FAR + st.cast.blur * SOFT : 0) + (st.depth ? st.depth.far * DEEP : 0);
const FAR = 0.4, SOFT = 0.6, DEEP = 0.35;

/** Lines on circles with one middle. The widest takes `bend` of a circle; the innermost never gets so tight that its letters fall over each other. */
const arc = (lines: Line[], mid: number, bend: number): NonNullable<TextLayout['put']> => {
  const up = bend > 0, full = Math.min(1, Math.abs(bend)) * Math.PI * 1.86, foot = lines.map((l) => l.y + l.asc), edge = up ? Math.max(...foot) : Math.min(...foot), off = foot.map((y) => (up ? edge - y : y - edge));
  const R = Math.max(...lines.map((l, i) => Math.max(l.w, l.em * 2.8) / full - off[i]), ...lines.map((l, i) => l.em * (up ? 0.45 : 1.3) - off[i])), Y = up ? edge + R : edge - R;
  return (x, i) => { const r = R + off[i], a = (x - mid) / r, t = up ? a : -a, co = Math.cos(t), si = Math.sin(t), px = mid + r * Math.sin(a), py = up ? Y - r * Math.cos(a) : Y + r * Math.cos(a); return [co, si, -si, co, px - co * x + si * foot[i], py - si * x - co * foot[i]]; };
};
/** One letter under the other, each line a column of its own. */
const stacked = (ps: Piece[], lines: Line[], em: number, st: TextStyle): NonNullable<TextLayout['put']> => {
  const step = (l: Line) => l.em * (1.02 + Math.max(-0.2, st.spacing)), at = new Map<number, number>(), long: number[] = lines.map(() => 0); let last: Piece | null = null, y = 0;
  for (const p of ps) { const l = lines[p.line]; if (last?.line !== p.line) y = 0; else if (last.word !== p.word && p.x - last.x - last.w > l.em * 0.12) y += step(l) * 0.5; at.set(p.i, y); y += step(l); long[p.line] = y; last = p; }
  const most = Math.max(...long), wide = Math.max(em * st.lineHeight, ...ps.map((p) => p.w * 1.12));
  return (x, li, i) => [1, 0, 0, 1, li * wide - x, (at.get(i) ?? 0) + (st.align === 'left' ? 0 : (most - long[li]) / (st.align === 'right' ? 1 : 2)) - lines[li].y];
};

const rr = (c: Ctx, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); };

export const needsFrames = (c: Clip, p: Pose) => !!p.letters || isPieceMove(c.animLoop) || ['wave', 'karaoke', 'sing', 'wordpop', 'jitter', 'rainbow'].includes(c.animLoop);
/** Extra room around a text, in canvas pixels, for pieces that fly outside its block. */
export const roomOf = (c: Clip, L: TextLayout): [number, number] => {
  const o: [number, number] = [0, 0], wide = L.w / L.em;
  for (const [id, own] of [[c.animIn, c.pieces?.in], [c.animOut, c.pieces?.out], [c.animLoop, c.pieces?.loop]] as const) if (id) { const [x, y] = reachOf(id, own?.strength ?? 1, wide); o[0] = Math.max(o[0], x * L.em); o[1] = Math.max(o[1], y * L.em); }
  return o;
};

/** The frame of one detail: a thin line, a handle on every corner and its number above. */
const frameOf = (ctx: Ctx, c: Crop, em: number, tiles: Crop[] | undefined, st: TextStyle) => {
  const h = c.side / 2, x = c.x - h, y = c.y - h, d = em * 0.075; ctx.save(); ctx.globalAlpha = c.a;
  if (tiles) tiles.push(c); else { ctx.fillStyle = c.n % 2 ? st.highlight : '#1b1d22'; ctx.fillRect(x, y, c.side, c.side); }
  ctx.strokeStyle = ctx.fillStyle = '#ffffff'; ctx.lineWidth = Math.max(1, em * 0.012); ctx.strokeRect(x, y, c.side, c.side);
  for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) ctx.fillRect(x + i * c.side - d / 2, y + j * c.side - d / 2, d, d);
  ctx.fillStyle = '#141414'; ctx.beginPath(); ctx.arc(x, y + c.side, d * 0.2, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffffffcc'; ctx.font = `500 ${(em * 0.12).toFixed(1)}px "Space Mono", monospace`; if ('letterSpacing' in ctx) (ctx as { letterSpacing: string }).letterSpacing = '0px'; ctx.fillText(String(c.n + 1).padStart(2, '0'), x, y - em * 0.07);
  ctx.restore();
};

/** From layout pixels to canvas pixels: `[a, b, c, d, e, f]` as a canvas takes it, turning and stretching included. */
export type Way = [number, number, number, number, number, number];
/** A framed detail that stands where a letter will come: its middle and side in layout pixels, and which detail of the picture it shows. */
export interface Crop { x: number; y: number; side: number; n: number; a: number }
/** Draws a laid-out text. `tiles` collects the details, whose pictures the compositor lays under the frames; without it they are plain. `at` is where its corner goes, or the whole way onto the canvas, so that letters are painted at exactly the size, turn and place they are shown at. */
export const drawText = (main: Ctx, L: TextLayout, st: TextStyle, clip: Clip, p: Pose, local: number, at: [number, number] | Way = [L.pad, L.pad], tiles?: Crop[]) => {
  const { em } = L; let ctx = main;
  const cw = ctx.canvas.width, ch = ctx.canvas.height, way: Way = at.length === 6 ? at : [1, 0, 0, 1, ...at], big = Math.sqrt(Math.abs(way[0] * way[3] - way[1] * way[2])); // shadows do not follow the way by themselves
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.setTransform(...way);
  const ready = () => { ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.lineJoin = 'round'; exact(ctx); };
  ready();
  if (tiles) tiles.length = 0;
  const seeing = clamp(st.opacity ?? 1, 0, 1), plate = st.bgFull ? null : plateOf(st.plate?.id);
  const back = () => {
    if (!st.bgOn || (st.bgFull && tiles)) return;
    ctx.fillStyle = st.bg;
    ctx.globalAlpha = (p.letters ? clamp(p.letters.k * 3, 0, 1) : 1) * (plate || st.bgFull ? 1 : st.bgOpacity ?? 1);
    if (plate) drawPlate(ctx, L, st, ctx.globalAlpha, way);
    else { rr(ctx, 0, 0, L.w, L.h, st.bgRadius * em * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
  };
  if (seeing === 1) back();
  /** Font and spacing of a line. */
  let now: Line | null = null; const use = (l: Line) => { if (now && now.st === l.st) return; now = l; ctx.font = fontOf(l.st, l.em); if ('letterSpacing' in ctx) (ctx as { letterSpacing: string }).letterSpacing = `${l.sp}px`; };
  let whole: string | CanvasGradient = st.color;
  if (st.gradient) { const [a, b] = L.put ? [L.lines[0].y - em * 0.4, L.lines[L.lines.length - 1].y + em * 0.4] : [L.h * 0.15, L.h * 0.85], g = ctx.createLinearGradient(0, a, 0, b); g.addColorStop(0, st.color); g.addColorStop(1, st.gradient); whole = g; }
  const fills = new Map<Line, string | CanvasGradient>(), fillOf = (l: Line) => {
    let f = fills.get(l); if (f) return f; const q = l.st; f = q === st ? whole : q.color;
    if (q.fill?.length) { use(l); const m = ctx.measureText(l.s), y = l.y + l.asc, g = ctx.createLinearGradient(0, y - m.actualBoundingBoxAscent, 0, y + Math.min(m.actualBoundingBoxDescent, l.em * 0.32)); for (const [a, tone] of q.fill) g.addColorStop(clamp(a, 0, 1), tone); f = g; }
    fills.set(l, f); return f;
  };
  const clear = /^#[0-9a-f]{6}00$/i.test(st.color);
  // From back to front: light, shadow, solid side, second outline, then the outline (0) and the letters (1) as ever.
  const before = [...(st.glow ? [-4] : []), ...(st.cast ? [-3] : []), ...(st.depth ? [-2] : []), ...(st.line2 ? [-1] : [])], PASSES = [...before, 0, 1], edge = st.stroke * (clear ? 1 : 2), outer = edge + (st.line2 ? st.line2.wide * 2 : 0);
  const moves = needsFrames(clip, p);
  /** The letters with all their lines, in one colour. */
  const solid = (s: string, x: number, y: number, l: Line, w: number, color: string) => {
    ctx.fillStyle = ctx.strokeStyle = color; ctx.lineWidth = l.em * outer; if (outer) ctx.strokeText(s, x, y); if (!clear) ctx.fillText(s, x, y);
    if (st.underline) { if (outer) ctx.strokeRect(x, y + l.em * 0.13, w, l.em * 0.07); if (!clear) ctx.fillRect(x, y + l.em * 0.13, w, l.em * 0.07); }
  };
  /** Does it a little to the side on the finished picture, or leaves only its soft shadow there. */
  const beside = (dx: number, dy: number, blur: number, color: string, f: () => void) => {
    const m = ctx.getTransform(), X = way[0] * dx + way[2] * dy, Y = way[1] * dx + way[3] * dy, far = blur > 0 ? cw * 2 + 4000 : 0;
    if (far) { ctx.shadowColor = color; ctx.shadowBlur = blur * big; ctx.shadowOffsetX = X + far; ctx.shadowOffsetY = Y; ctx.setTransform(m.a, m.b, m.c, m.d, m.e - far, m.f); } else ctx.setTransform(m.a, m.b, m.c, m.d, m.e + X, m.f + Y);
    f(); ctx.setTransform(m); ctx.shadowColor = 'transparent'; ctx.shadowBlur = ctx.shadowOffsetX = ctx.shadowOffsetY = 0;
  };
  const put = (s: string, x: number, y: number, color: string | CanvasGradient, pass: number, l: Line, w: number) => {
    const em = l.em;
    if (pass === 0) {
      if (!st.stroke && !st.shadow) return;
      if (st.shadow) { ctx.shadowColor = st.shadowColor; ctx.shadowBlur = em * st.shadow * 0.45 * big; const o = st.shadow >= 1 ? 0 : em * 0.05 * st.shadow; ctx.shadowOffsetX = way[2] * o; ctx.shadowOffsetY = way[3] * o; }
      if (st.stroke) { ctx.strokeStyle = st.strokeColor; ctx.lineWidth = em * st.stroke * (clear ? 1 : 2); ctx.strokeText(s, x, y); if (st.underline) ctx.strokeRect(x, y + em * 0.13, w, em * 0.07); } else { ctx.fillStyle = color; ctx.fillText(s, x, y); if (st.shadow >= 1) ctx.fillText(s, x, y); }
      ctx.shadowColor = 'transparent';
    } else if (pass === 1) {
      if (clear) return; const e = Math.max(em * 0.014, 0.6 / big);
      if (st.bevel) { ctx.fillStyle = st.bevel[1]; ctx.fillText(s, x + e, y + e); ctx.fillStyle = st.bevel[0]; ctx.fillText(s, x - e, y - e); }
      ctx.fillStyle = color; ctx.fillText(s, x, y); if (st.underline) ctx.fillRect(x, y + em * 0.13, w, em * 0.07);
    } else if (pass === -1) solid(s, x, y, l, w, st.line2!.color);
    else if (pass === -2) {
      const d = st.depth!, a = (d.angle * Math.PI) / 180, long = d.far * DEEP * em, n = Math.max(1, Math.min(moves ? 12 : 48, Math.ceil((long * big) / 1.1)));
      for (let i = n; i > 0; i--) beside(Math.cos(a) * long * (i / n), Math.sin(a) * long * (i / n), 0, '', () => solid(s, x, y, l, w, d.color));
    } else if (pass === -3) {
      const d = st.cast!, a = (d.angle * Math.PI) / 180; beside(Math.cos(a) * d.far * FAR * em, Math.sin(a) * d.far * FAR * em, d.blur * SOFT * em, d.color, () => solid(s, x, y, l, w, d.color));
    } else {
      const g = st.glow!, was = ctx.globalAlpha, lit = (k: number, q: number) => { ctx.globalAlpha = was * clamp(q, 0, 1); if (q > 0.01) beside(0, 0, Math.max(0.02, g.range * k) * em, g.color, () => solid(s, x, y, l, w, g.color)); };
      lit(1.1, g.power * 1.3); lit(0.6, g.power); lit(0.22, g.power * 0.9); if (g.power > 0.6) lit(1.1, (g.power - 0.6) * 2.2); ctx.globalAlpha = was;
    }
  };
  /** Shadows that let the picture through are drawn whole on a sheet of their own, so that lines and letters do not add up. */
  const layered = (pass: number, f: () => void) => {
    const thin = pass === -3 && st.cast!.opacity < 1; if (thin) { ctx = sheet(cw, ch); ctx.setTransform(...way); ready(); now = null; }
    f(); if (!thin) return; const from = ctx; ctx = main; now = null; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = st.cast!.opacity; ctx.drawImage(from.canvas, 0, 0, cw, ch, 0, 0, cw, ch); ctx.restore();
  };
  const done = () => {
    if (st.worn) rub(ctx, L, em, st.worn, way);
    if (seeing < 1) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = `rgba(0,0,0,${seeing})`; ctx.fillRect(0, 0, cw, ch); ctx.restore(); if (st.bgOn) under(ctx, cw, ch, way, () => back(), (c) => { ctx = c; }); }
  };
  if (!moves && !L.put) {
    for (const pass of PASSES) layered(pass, () => { for (const l of L.lines) { use(l); ctx.direction = l.rtl ? 'rtl' : 'ltr'; put(l.s, l.x, l.y + l.asc, fillOf(l), pass, l, l.w - (l.sp > 0 ? l.sp : 0)); } });
    done(); return;
  }
  const loop = clip.animLoop, move = p.letters, own = move?.out ? clip.pieces?.out : clip.pieces?.in, old = !!move && !own && OLD_LETTERS.has(move.mode), how = move && setOf(move.mode, own), swing = isPieceMove(loop) ? setOf(loop, clip.pieces?.loop) : null;
  // Drawn in the largest pieces that all moves allow: whole lines and words keep every join and overlap.
  const sizes: By[] = [...(how ? [how.by] : []), ...(swing ? [swing.by] : []), ...(['wave', 'jitter', 'rainbow'].includes(loop) || L.put ? ['letter' as const] : ['karaoke', 'sing', 'wordpop'].includes(loop) ? ['word' as const] : [])], fine: By = (['letter', 'word', 'line'] as const).find((q) => sizes.includes(q)) ?? 'line';
  const pieces = L.cut(fine), n = L.pieces.length || 1, sample = (q: Piece) => { if (fine !== 'line') return q.i; return L.pieces.findIndex((x) => x.line === q.line); }, index = (q: Piece) => (fine === 'letter' ? q.i : fine === 'word' ? L.pieces.findIndex((x) => x.word === q.word) : sample(q));
  const A = how && L.units(how.by, how.order), B = swing && L.units(swing.by, swing.order), mid = L.mid, words = L.words, beat = local * (clip.loopSpeed ?? 1);
  // Captions made from speech know when each word is said. Other text spreads its words evenly.
  const timed = loop === 'karaoke' || loop === 'sing' || loop === 'wordpop' ? wordsOf(clip) : null;
  const wordAt = timed ? spokenAt(timed, local) : Math.min(words - 1, Math.floor((local / clip.dur) * words));
  const since = timed ? (local - (timed[wordAt]?.start ?? 0)) * 6 : ((local / clip.dur) * words - wordAt) * 2.5;
  const parts = pieces.map((q) => {
    const k = index(q), uA = A?.all[A.of[k]], uB = B?.all[B.of[k]]; let a: Look | null = null, b: Look | null = null, going = 1;
    if (move && how && uA) {
      const at = old ? (how.by === 'line' ? q.line / L.lines.length : how.by === 'word' ? q.word / Math.max(1, words) : q.i / n) : 0;
      going = old ? clamp((move.k - at * 0.65) / 0.35, 0, 1) : along(move.k, uA.turn, A!.last, how.delay, move.out);
      a = entering(move.mode, going, uA.i, (uA.x - mid) / em, how.strength, move.out, mid / em);
      if (move.mode === 'type') a.a = (old ? move.k >= at : going > 0) ? 1 : 0;
    }
    if (swing && uB) b = standing(loop, beat, uB.turn * swing.delay, uB.i, swing.strength, (uB.x - mid) / em, mid / em);
    return { q, uA, uB, a, b, going };
  });
  // The writing hand stands behind the last letter that has come.
  const hand = parts.reduce<(typeof parts)[number] | null>((x, y) => (y.a?.caret && (!x || y.uA!.turn >= x.uA!.turn) ? y : x), null) ?? (move?.mode === 'p-cursor' ? parts[0] : null);
  const enter = (u: Unit, m: Look, line: number) => {
    const oy = m.foot ? L.lines[line].y + L.asc : u.y;
    ctx.translate(u.x + m.dx * em, oy + m.dy * em); if (m.rot) ctx.rotate(m.rot); if (m.skew) ctx.transform(1, 0, m.skew, 1, 0, 0); ctx.scale(m.sx, m.sy); ctx.translate(-u.x, -oy);
  };
  // On an arc a move happens round the place its piece has there: `off` is done in the piece's own upright measure.
  const at_ = (x: number, line: number, i: number, f: () => void) => { const m = L.put?.(x, line, i); if (!m) { f(); return; } ctx.transform(...m); f(); ctx.transform(...undo(m)); };
  /** How far the line under a letter reaches: to the next letter, over the gap between words. */
  const reach = (q: Piece) => { if (!st.underline) return 0; const n = pieces.find((x) => x.i === q.i + 1 && x.line === q.line); return n && !q.rtl && n.x > q.x ? n.x - q.x + (L.put ? em * 0.012 : 0) : q.w; };
  for (const pass of PASSES) layered(pass, () => { for (const { q, uA, uB, a: m1, b: m2, going } of parts) {
    const l = L.lines[q.line], em = l.em; use(l);
    let dx = 0, dy = 0, s = 1, r = 0, a = (m1?.a ?? 1) * (m2?.a ?? 1), color = fillOf(l);
    if (loop === 'wave') dy += Math.sin(beat * 6 - q.i * 0.55) * em * 0.12;
    else if (loop === 'jitter') { const z = Math.floor(beat * 12) + q.i * 7.3; dx += Math.sin(z * 12.9) * em * 0.03; dy += Math.sin(z * 78.2) * em * 0.03; r += Math.sin(z * 3.7) * 0.05; }
    else if (loop === 'karaoke') { if ((timed ? q.tok : q.word) === wordAt) color = st.highlight; }
    else if (loop === 'sing') { if ((timed ? q.tok : q.word) <= wordAt) color = st.highlight; }
    else if (loop === 'wordpop') { const w = timed ? q.tok : q.word; if (w === wordAt) { color = st.highlight; s = 1 + 0.14 * Math.sin(Math.min(1, since) * Math.PI); } else if (w > wordAt) a = 0; }
    else if (loop === 'rainbow') color = `hsl(${(beat * 140 + q.i * 26) % 360} 95% 66%)`;
    if (m1?.tile && uA) {
      if (pass === 1 && a > 0.004 && pieces.findIndex((x) => A!.of[index(x)] === uA.i) === pieces.indexOf(q)) frameOf(ctx, { x: uA.x + m1.dx * em, y: L.lines[q.line].y + m1.dy * em, side: Math.max(m1.tile * em, (uA.r - uA.l) * 1.02), n: uA.i, a }, em, tiles, st);
      continue;
    }
    if (a <= 0.004 || m1?.sx === 0 || m1?.sy === 0) continue;
    const line = l, y = line.y + l.asc, w = reach(q), qx = q.x + q.w / 2, i0 = q.i;
    ctx.save(); ctx.direction = q.rtl ? 'rtl' : 'ltr';
    if (m1?.mask && going < 1) { const half = Math.max(L.tall / 2, em * 0.72); at_(qx, q.line, i0, () => { ctx.beginPath(); ctx.rect(-1e4, line.y - half, 2e4, half * 2); ctx.clip(); }); }
    if (dx || dy || r || s !== 1) {
      // Words scale around their own middle, letters around theirs.
      let ox = q.x + q.w / 2; if (loop === 'wordpop' && fine === 'letter') { const ws = pieces.filter((x) => x.word === q.word); ox = (Math.min(...ws.map((x) => x.x)) + Math.max(...ws.map((x) => x.x + x.w))) / 2; }
      at_(qx, q.line, i0, () => { ctx.translate(ox + dx, line.y + dy); ctx.rotate(r); ctx.scale(s, s); ctx.translate(-ox, -line.y); });
    }
    if (m2 && uB) at_(uB.x, q.line, i0, () => enter(uB, m2, q.line));
    if (m1 && uA) at_(uA.x, q.line, i0, () => enter(uA, m1, q.line));
    if (m1 && m1.open < 1 && uA) { const w = uA.r - uA.l + em * 0.3, x = uA.l - em * 0.15; at_(uA.x, q.line, i0, () => { ctx.beginPath(); ctx.rect(q.rtl !== !!move?.out ? x + w * (1 - m1.open) : x, -1e4, w * m1.open, 2e4); ctx.clip(); }); }
    // Writing that hangs from one line is bent in narrow strips, so that the line stays whole; all other letters are set down as they are.
    const strips = L.put && !st.upright && HANGS.test(q.raw) ? Math.max(1, Math.ceil(q.w / (em * 0.09))) : 0; if (L.put && !strips) ctx.transform(...L.put(qx, q.line, i0));
    const ink = (n: number) => {
    const other = m1 && m1.swap >= 0 && fine !== 'line' ? pieces[(q.i + m1.swap) % pieces.length] : null, text = other?.s ?? q.s, x = other ? q.x + (q.w - other.w) / 2 : q.x;
    if (other) ctx.direction = other.rtl ? 'rtl' : 'ltr';
    const show = (alpha: number, ex = 0, ey = 0) => {
      const f = m1 && m1.fill < 1 ? m1.fill : m2 ? m2.fill : 1;
      ctx.globalAlpha = alpha;
      if (f === 1 || clear) { put(text, x + ex, y + ey, color, pass, l, w); if (clear) return; } else if (pass < 0) { ctx.globalAlpha = alpha * Math.abs(f); put(text, x + ex, y + ey, color, pass, l, w); } else if (pass) {
        // Lines first, then colour: rising from the foot, or fading in.
        ctx.globalAlpha = alpha * (f < 0 ? Math.min(1, 1.6 + 1.6 * f) : 1); ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, em * 0.022); ctx.strokeText(text, x + ex, y + ey);
        if (f < 0) { ctx.globalAlpha = alpha * -f; ctx.fillStyle = color; ctx.fillText(text, x + ex, y + ey); } else if (f > 0) { const h2 = Math.max(L.tall, em * 1.5); ctx.save(); ctx.beginPath(); ctx.rect(-1e4, line.y + h2 / 2 - h2 * f, 2e4, h2); ctx.clip(); ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fillText(text, x, y); ctx.restore(); }
      }
      const tint = Math.max(m1?.tint ?? 0, m2?.tint ?? 0), light = Math.max(m1?.light ?? 0, m2?.light ?? 0);
      if (pass === 1 && tint > 0.01) { ctx.globalAlpha = alpha * tint; ctx.fillStyle = st.highlight; ctx.fillText(text, x + ex, y + ey); }
      if (pass === 1 && light > 0.01) { ctx.globalAlpha = alpha * light; ctx.fillStyle = '#ffffff'; ctx.fillText(text, x + ex, y + ey); }
    };
    const cast = m2?.cast;
    if (cast && (cast[0] || cast[1]) && pass === 0) { ctx.fillStyle = st.shadowColor; for (let j = 30; j > 0; j--) { ctx.globalAlpha = a * (0.012 + 0.15 * (1 - j / 31) ** 1.4); ctx.fillText(text, x + (cast[0] * em * j) / 30, y + (cast[1] * em * j) / 30); } }
    const stack = m1?.stack ? m1 : m2?.stack ? m2 : null;
    if (stack && pass === 0) for (let j = L.lines.length > 2 ? 1 : 4 - L.lines.length; j > 0; j--) for (const d of [-1, 1]) { ctx.globalAlpha = a * stack.faint * (0.95 - j * 0.24); ctx.strokeStyle = clear ? st.strokeColor : color; ctx.lineWidth = Math.max(1, em * 0.02); ctx.strokeText(text, x, y + d * j * stack.stack * em * L.lines.length); }
    if (m1 && m1.split > 0.01) for (const [d, tone] of [[-1, '#ff2d55'], [1, '#12d6ff']] as const) if (pass === 1) { ctx.globalAlpha = a * 0.85; ctx.fillStyle = tone; ctx.fillText(text, x + d * m1.split * em, y); }
    const cut = m1?.cut.length ? m1.cut : m2?.cut.length ? m2.cut : null;
    if (cut) {
      // Level slices, each a little to the side.
      const tall = Math.max(L.tall, em * 1.3), top = line.y - tall / 2, h = tall / cut.length;
      cut.forEach((d, j) => { ctx.save(); ctx.beginPath(); ctx.rect(-1e4, j ? top + j * h : -1e4, 2e4, (j ? 0 : top + 1e4) + (j === cut.length - 1 ? 1e4 : h + em * 0.006)); ctx.clip(); show(a, d * em, 0); ctx.restore(); });
    } else if (m1 && m1.haze > 0.012) {
      // Soft edges from faint copies all around: canvas filters are missing in some browsers.
      const at: [number, number, number][] = [[0, 0, 0.22]]; for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2, d = i % 2 ? 1 : 0.55; at.push([Math.cos(t) * d, Math.sin(t) * d, 0.13]); }
      for (const [ex, ey, w] of at) show(a * w, ex * m1.haze * em, ey * m1.haze * em);
    } else if (m1 && m1.reel > 0.003) {
      const N = Math.ceil(m1.reel);
      show(a, 0, m1.reel * em * 1.45);
      for (let j = 1; j <= N; j++) { const off = m1.reel - j; if (Math.abs(off) < 1.05) { const o = pieces[(q.i + j * 5 + 1) % pieces.length]; if (o.raw && fine !== 'line') { ctx.globalAlpha = a; put(o.s, q.x + (q.w - o.w) / 2, y + off * em * 1.45, color, pass, l, w); } } }
    } else {
      if (m1 && Math.abs(m1.ghost) > 0.02) for (const [d, w] of [[2, 0.14], [1, 0.3]]) show(a * w, m1.ghost * em * d, 0);
      if (m1 && m1.fat > 0.004 && pass >= 0) { ctx.globalAlpha = a; ctx.strokeStyle = pass || !st.stroke ? (clear ? st.strokeColor : color) : st.strokeColor; ctx.lineWidth = em * m1.fat * 2 + (pass ? 0 : em * st.stroke * 2); ctx.strokeText(text, x, y); }
      show(m1 && m1.split > 0.01 && pass === 1 ? a * clamp(1.1 - m1.split * 1.5, 0, 1) : a);
    }
    }; if (!strips) ink(0); else for (let j = 0; j < strips; j++) {
      const step = q.w / strips, x = q.x + step * j, e = 0.7 / big, wide = pass < 1 ? em * (outer + 1) : 0; ctx.save(); ctx.transform(...L.put!(x + step / 2, q.line, i0)); ctx.beginPath(); ctx.rect(x - (j ? e : em * 0.12 + wide), -1e4, step + (j ? e : em * 0.12 + wide) + (j === strips - 1 ? em * 0.12 + wide : e), 2e4); ctx.clip(); ink(j); ctx.restore();
    }
    ctx.restore();
  } });
  use(L.lines[0]);
  // Bars and lines lie over their whole word or line, so each is drawn once.
  if (move && move.k < 1) for (const [i, { q, uA, a }] of parts.entries()) if (a && uA && (a.bar[1] > 0 || a.rule > 0) && parts.findIndex((x) => x.uA === uA) === i) {
    const l = L.lines[q.line], x = uA.l - em * 0.12, w = uA.r - uA.l + em * 0.24; ctx.save(); if (L.put) ctx.transform(...L.put(uA.x, q.line, q.i)); ctx.globalAlpha = 1; ctx.fillStyle = st.highlight;
    if (a.bar[1] > 0) { const [from, to] = q.rtl !== !!move.out ? [1 - a.bar[1], 1 - a.bar[0]] : a.bar; if (to > from) ctx.fillRect(x + w * from, l.y - em * 0.62, w * (to - from), em * 1.24); }
    else { const h = Math.max(2, em * 0.06), n = w * a.rule; ctx.fillStyle = clear ? st.strokeColor : fillOf(l); ctx.fillRect(x + (w - n) / 2, l.y + Math.max(L.tall / 2, em * 0.72) - h, n, h); }
    ctx.restore();
  }
  if (move && hand && move.k < 1) {
    const { q, a } = hand, l = L.lines[q.line], w = Math.max(1.5, em * 0.055), x = a?.caret ? (q.rtl ? q.x - w * 1.8 : q.x + q.w + w * 0.8) : q.rtl ? q.x + q.w - w : q.x;
    ctx.save(); if (L.put) ctx.transform(...L.put(q.x + q.w / 2, q.line, q.i)); ctx.globalAlpha = 1; ctx.fillStyle = clear ? st.strokeColor : fillOf(l); ctx.fillRect(x, l.y - em * 0.46, w, em * 0.92); ctx.restore();
  }
  done();
};

/** Writing whose letters hang from, or stand on, one line through the whole word. */
const HANGS = /[\u0600-\u06ff\u0900-\u0a7f]/;
const undo = ([a, b, c, d, e, f]: Way): Way => { const q = a * d - b * c || 1; return [d / q, -b / q, -c / q, a / q, (c * f - d * e) / q, (b * e - a * f) / q]; };
let spare: OffscreenCanvas | null = null;
/** An empty sheet at least this large, kept for the next time. */
const sheet = (w: number, h: number): Ctx => { if (!spare || spare.width < w || spare.height < h || spare.width * spare.height > w * h * 6) spare = new OffscreenCanvas(w, h); const c = spare.getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, spare.width, spare.height); return c as unknown as Ctx; };
/** Lays something behind what is there. */
const under = (main: Ctx, w: number, h: number, way: Way, f: () => void, on: (c: Ctx) => void) => {
  const c = sheet(w, h); c.setTransform(...way); on(c); f(); on(main); main.save(); main.setTransform(1, 0, 0, 1, 0, 0); main.globalAlpha = 1; main.globalCompositeOperation = 'destination-over'; main.drawImage(c.canvas, 0, 0, w, h, 0, 0, w, h); main.restore();
};
let drawn: { key: string; c: OffscreenCanvasRenderingContext2D } | null = null;
/** What an old print has lost: specks, blots and a few scratches, drawn once. What is black here is taken out of the letters. */
let print: { side: number; c: Ctx['canvas'] } | null = null;
const printed = () => {
  if (print) return print; const side = 512, c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(side, side) : Object.assign(document.createElement('canvas'), { width: side, height: side }), x = c.getContext('2d')! as Ctx; let n = 7; const r = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  // Everything near an edge is drawn once more on the other side, so that the sheet goes on without a seam.
  const all = (X: number, Y: number, f: () => void) => { for (const dx of [-side, 0, side]) for (const dy of [-side, 0, side]) { if (X + dx < -60 || X + dx > side + 60 || Y + dy < -60 || Y + dy > side + 60) continue; x.save(); x.translate(X + dx, Y + dy); f(); x.restore(); } };
  for (let i = 0; i < 1500; i++) { const X = r() * side, Y = r() * side, q = 0.4 + r() ** 3 * 3.4, a = 0.35 + r() * 0.65, t = r() * 3; all(X, Y, () => { x.globalAlpha = a; x.beginPath(); x.ellipse(0, 0, q, q * 0.6, t, 0, 7); x.fill(); }); }
  for (let i = 0; i < 26; i++) { const X = r() * side, Y = r() * side, pts = Array.from({ length: 9 }, (_, k) => [Math.cos(k * 0.7) * (3 + r() * 7), Math.sin(k * 0.7) * (2 + r() * 5)]); all(X, Y, () => { x.globalAlpha = 0.8; x.beginPath(); for (const [u, v] of pts) x.lineTo(u, v); x.closePath(); x.fill(); }); }
  for (let i = 0; i < 34; i++) { const X = r() * side, Y = r() * side, t = -0.5 + r(), l = 14 + r() * 60, b = (r() - 0.5) * 14, w = 0.5 + r() * 1.3; all(X, Y, () => { x.globalAlpha = 0.75; x.rotate(t); x.lineWidth = w; x.beginPath(); x.moveTo(-l / 2, 0); x.quadraticCurveTo(0, b, l / 2, 0); x.stroke(); }); }
  return (print = { side, c });
};
/** Rubs spots off what was drawn. The same spot always goes, however large the text is drawn and wherever it is. */
const rub = (ctx: Ctx, L: TextLayout, em: number, much: number, way: Way) => {
  const { side, c } = printed(), k = (em * 3.4) / side, s = side * k; ctx.save(); ctx.setTransform(...way); ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = clamp(much * 1.6, 0, 1); ctx.imageSmoothingQuality = 'high';
  for (let y = -L.pad; y < L.h + L.pad; y += s) for (let x = -L.pad; x < L.w + L.pad; x += s) ctx.drawImage(c, x, y, s, s);
  ctx.restore();
};
/** The shape behind the words. It cuts holes in itself, so it always has a sheet of its own. */
const drawPlate = (to: Ctx, L: TextLayout, st: TextStyle, alpha: number, way: Way) => {
  const w = to.canvas.width, h = to.canvas.height, see = st.bgOpacity ?? 1, key = `${way}|${w}x${h}|${L.w}x${L.h}|${L.em}|${JSON.stringify(st.plate)}${st.bg}${see > 0}`;
  if (drawn?.key !== key) {
    const c = (drawn?.c.canvas.width === w && drawn.c.canvas.height === h ? drawn.c : new OffscreenCanvas(w, h).getContext('2d')!); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); c.setTransform(...way);
    plateOf(st.plate!.id)!.draw(c, { w: L.w, h: L.h, em: L.em, fill: see > 0 ? st.bg : null, line: st.plate!.line ?? null, wide: (st.plate!.wide ?? 0.05) * L.em }); drawn = { key, c };
  }
  to.save(); to.setTransform(1, 0, 0, 1, 0, 0); to.globalAlpha = alpha * (see > 0 ? see : 1); to.drawImage(drawn.c.canvas, 0, 0); to.restore();
};


export const STICKER_PX = 320;
/** Draws a line from one share of its length to another, the corners rounded. */
const drawStroke = (ctx: Ctx, k: Stroke, S: number, from: number, to: number) => {
  // Points close together along a soft curve through the given ones.
  const p = k.pts, at: [number, number][] = [p[0]];
  for (let i = 0; i + 1 < p.length; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]; for (let q = 1; q <= 8; q++) { const t = q / 8, f = (n: 0 | 1) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t); at.push([f(0), f(1)]); } }
  const len = [0]; for (let i = 1; i < at.length; i++) len.push(len[i - 1] + Math.hypot(at[i][0] - at[i - 1][0], at[i][1] - at[i - 1][1]));
  const all = len[len.length - 1], a = from * all, b = to * all; if (b - a < 1e-3) return;
  ctx.strokeStyle = k.color; ctx.lineWidth = (k.width * S) / 1000; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); let open = false;
  for (let i = 1; i < at.length; i++) {
    if (len[i] < a || len[i - 1] > b) continue; const d = len[i] - len[i - 1] || 1, on = (v: number): [number, number] => { const q = Math.max(0, Math.min(1, (v - len[i - 1]) / d)); return [((at[i - 1][0] + (at[i][0] - at[i - 1][0]) * q) * S) / 1000, ((at[i - 1][1] + (at[i][1] - at[i - 1][1]) * q) * S) / 1000]; };
    if (!open) { ctx.moveTo(...on(a)); open = true; } ctx.lineTo(...on(b));
  }
  ctx.stroke();
};
/** How much of a drawn line shows at a moment, as shares of its length. */
export const drawnPart = (c: Clip, t: number): [number, number] => {
  const soft = (v: number) => { const x = Math.max(0, Math.min(1, v)); return x * x * (3 - 2 * x) * 0.5 + x * 0.5; };
  return [c.animOut === 'draw' ? soft(1 - (c.start + c.dur - t) / Math.max(0.01, c.animOutDur)) : 0, c.animIn === 'draw' ? soft((t - c.start) / Math.max(0.01, c.animInDur)) : 1];
};
/** A word on a badge: "label:<form>:<colour>:<word>". */
const drawLabel = (ctx: Ctx, id: string, S: number) => {
  const [, form, color = '#ff3b30', word = 'NEW'] = id.split(':'), n = parseInt(color.slice(1), 16), light = ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 165, ink = light ? '#141414' : '#ffffff';
  ctx.translate(S / 2, S / 2); ctx.scale(S / 200, S / 200); ctx.fillStyle = color; ctx.lineJoin = 'round'; ctx.beginPath(); let room = 150, tall = 58, turn = 0;
  const spikes = (k: number, a: number, b: number) => { for (let i = 0; i < k * 2; i++) { const r = i % 2 ? b : a, th = (i * Math.PI) / k; ctx.lineTo(Math.cos(th) * r, Math.sin(th) * r); } ctx.closePath(); };
  if (form === 'burst') { spikes(16, 96, 78); ctx.fill(); room = 124; tall = 54; turn = -0.14; }
  else if (form === 'tag') { ctx.rotate(-0.12); ctx.moveTo(-92, 0); ctx.lineTo(-62, -38); ctx.lineTo(84, -38); ctx.arcTo(94, -38, 94, -28, 10); ctx.lineTo(94, 28); ctx.arcTo(94, 38, 84, 38, 10); ctx.lineTo(-62, 38); ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(-66, 0, 8, 0, 7); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; ctx.translate(16, 0); room = 128; tall = 46; }
  else if (form === 'pill') { ctx.roundRect(-96, -32, 192, 64, 32); ctx.fill(); room = 158; tall = 38; }
  else if (form === 'ribbon') { ctx.moveTo(-98, -30); ctx.lineTo(98, -30); ctx.lineTo(78, 0); ctx.lineTo(98, 30); ctx.lineTo(-98, 30); ctx.lineTo(-78, 0); ctx.closePath(); ctx.fill(); room = 138; tall = 36; }
  else { ctx.arc(0, 0, 88, 0, 7); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 76, 0, 7); ctx.stroke(); room = 124; tall = 52; }
  ctx.rotate(turn); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = ink; const font = (v: number) => { ctx.font = `900 ${v}px "Arial Black","Roboto","Helvetica Neue",Arial,sans-serif`; };
  font(tall); font(Math.min(tall, (tall * room) / Math.max(1, ctx.measureText(word).width))); const m = ctx.measureText(word); ctx.fillText(word, 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
};
export const drawSticker = (ctx: Ctx, id: string, S: number, part: [number, number] = [0, 1]) => {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, S, S);
  const line = strokeOf(id); if (line) { drawStroke(ctx, line, S, ...part); return; }
  if (id.startsWith('draw:')) return;
  if (!id.startsWith('shape:') && !id.startsWith('label:')) {
    ctx.font = `${S * 0.78}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    const m = ctx.measureText(id);
    ctx.fillText(id, S / 2, S / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    return;
  }
  if (id.startsWith('label:')) { drawLabel(ctx, id, S); return; }
  const [, name, color = '#ffffff', wide = ''] = id.split(':'), fill = () => { if (wide) { ctx.lineWidth = Math.max(2, +wide * 0.3); ctx.stroke(); } else ctx.fill(); }; // a fourth part: only the outline, as thick as that
  ctx.translate(S / 2, S / 2); ctx.scale(S / 200, S / 200);
  ctx.fillStyle = ctx.strokeStyle = color; ctx.lineWidth = 14; ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  const star = (n: number, a: number, b: number) => { for (let i = 0; i < n * 2; i++) { const r = i % 2 ? b : a, th = (i * Math.PI) / n - Math.PI / 2; ctx.lineTo(Math.cos(th) * r, Math.sin(th) * r); } ctx.closePath(); };
  switch (name) {
    case 'arrow': ctx.moveTo(-78, 40); ctx.quadraticCurveTo(-20, -50, 68, -22); ctx.moveTo(34, -58); ctx.lineTo(72, -21); ctx.lineTo(30, 16); ctx.stroke(); break;
    case 'circle': ctx.arc(0, 0, 80, 0, 7); fill(); break;
    case 'ring': ctx.ellipse(0, 0, 84, 62, -0.12, 0.2, 6.6); ctx.stroke(); break;
    case 'square': ctx.roundRect(-78, -78, 156, 156, 14); fill(); break;
    case 'heart': ctx.moveTo(0, 74); ctx.bezierCurveTo(-120, -10, -70, -96, 0, -40); ctx.bezierCurveTo(70, -96, 120, -10, 0, 74); fill(); break;
    case 'star': star(5, 88, 38); fill(); break;
    case 'burst': star(14, 90, 66); fill(); break;
    case 'line': ctx.moveTo(-84, 0); ctx.lineTo(84, 0); ctx.stroke(); break;
    case 'bubble': ctx.roundRect(-86, -70, 172, 112, 34); fill(); if (wide) break; ctx.beginPath(); ctx.moveTo(-40, 34); ctx.lineTo(-56, 82); ctx.lineTo(0, 36); fill(); break;
    case 'straight': ctx.moveTo(-82, 0); ctx.lineTo(80, 0); ctx.moveTo(38, -42); ctx.lineTo(82, 0); ctx.lineTo(38, 42); ctx.stroke(); break;
    case 'frame': ctx.roundRect(-80, -80, 160, 160, 10); ctx.stroke(); break;
    case 'corners': for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.moveTo(x * 82, y * 40); ctx.lineTo(x * 82, y * 82); ctx.lineTo(x * 40, y * 82); } ctx.stroke(); break;
    case 'pill': ctx.roundRect(-90, -26, 180, 52, 26); fill(); break;
    case 'diamond': ctx.moveTo(0, -86); ctx.lineTo(74, 0); ctx.lineTo(0, 86); ctx.lineTo(-74, 0); ctx.closePath(); fill(); break;
    case 'triangle': ctx.moveTo(-58, -76); ctx.lineTo(78, 0); ctx.lineTo(-58, 76); ctx.closePath(); fill(); break;
    case 'hexagon': for (let i = 0; i < 6; i++) ctx.lineTo(Math.cos((i * Math.PI) / 3) * 88, Math.sin((i * Math.PI) / 3) * 88); ctx.closePath(); fill(); break;
    case 'spark': ctx.moveTo(0, -90); for (const [x, y] of [[90, 0], [0, 90], [-90, 0], [0, -90]]) ctx.quadraticCurveTo(x * 0.1 + (y ? 0 : Math.sign(x) * 4), y * 0.1, x, y); fill(); break;
    case 'tick': ctx.lineWidth = 24; ctx.moveTo(-68, 6); ctx.lineTo(-20, 54); ctx.lineTo(70, -50); ctx.stroke(); break;
    case 'cross': ctx.lineWidth = 24; ctx.moveTo(-56, -56); ctx.lineTo(56, 56); ctx.moveTo(56, -56); ctx.lineTo(-56, 56); ctx.stroke(); break;
    case 'plus': ctx.lineWidth = 24; ctx.moveTo(-68, 0); ctx.lineTo(68, 0); ctx.moveTo(0, -68); ctx.lineTo(0, 68); ctx.stroke(); break;
    case 'rays': for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, r = i % 2 ? 78 : 88; ctx.moveTo(Math.cos(a) * 48, Math.sin(a) * 48); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.lineWidth = 12; ctx.stroke(); break;
    case 'bolt': ctx.moveTo(18, -90); ctx.lineTo(-54, 14); ctx.lineTo(-6, 14); ctx.lineTo(-18, 90); ctx.lineTo(56, -20); ctx.lineTo(6, -20); ctx.closePath(); fill(); break;
    case 'drop': ctx.moveTo(0, -88); ctx.bezierCurveTo(20, -40, 62, -8, 62, 30); ctx.arc(0, 30, 62, 0, Math.PI); ctx.bezierCurveTo(-62, -8, -20, -40, 0, -88); fill(); break;
    case 'kolam': ctx.lineWidth = 7; for (const r of [0, Math.PI / 4]) { ctx.save(); ctx.rotate(r); ctx.beginPath(); for (let i = 0; i <= 160; i++) { const a = (i / 160) * Math.PI * 2; ctx.lineTo((Math.cos(a) * 50 + Math.cos(3 * a) * 32) * (r ? 0.72 : 1), (Math.sin(a) * 50 - Math.sin(3 * a) * 32) * (r ? 0.72 : 1)); } ctx.closePath(); ctx.stroke(); ctx.restore(); } for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(i ? Math.cos((i * Math.PI) / 2) * 64 : 0, i ? Math.sin((i * Math.PI) / 2) * 64 : 0, 6, 0, 7); ctx.fill(); } break;
    default: ctx.lineWidth = 10; ctx.moveTo(-86, 18); for (let i = 0; i < 9; i++) ctx.quadraticCurveTo(-76 + i * 19, i % 2 ? 40 : -40, -66 + i * 19, i % 2 ? -10 : 14); ctx.stroke();
  }
};
