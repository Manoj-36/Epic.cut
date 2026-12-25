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

type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
/** A letter, word or line to be drawn by itself: what to draw, where it starts, and which line, word and spoken word it belongs to. */
interface Piece { s: string; raw: string; x: number; w: number; line: number; word: number; tok: number; i: number; rtl: boolean }
/** Pieces that move as one, with their middle and the line under their letters. */
interface Unit { x: number; y: number; foot: number; l: number; r: number; turn: number; i: number }
export interface TextLayout { w: number; h: number; pad: number; lines: { s: string; x: number; w: number; y: number; rtl: boolean }[]; readonly pieces: Piece[]; readonly words: number; em: number; asc: number; tall: number; cut(by: By): Piece[]; units(by: By, order: string): { of: number[]; all: Unit[]; last: number } }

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
  const em = st.size * k;
  exact(c); c.font = fontOf(st, em);
  const raw = (st.upper ? st.text.toLocaleUpperCase() : st.text) || ' ', sp = joined(raw) ? 0 : st.spacing * em; // joined writing is never pulled apart
  wantFonts(raw); wantFont(st.font);
  if ('letterSpacing' in c) (c as { letterSpacing: string }).letterSpacing = `${sp}px`;
  const bp = st.bgOn ? em * 0.32 : em * 0.08;
  const maxW = Math.max(em, Math.min(most, W * k * 0.92 - (st.bgOn ? bp * 2 : 0)));
  const out: string[] = [], first: number[] = [], right: boolean[] = []; // `first`: which word of the text each line begins with
  let tok = -1;
  for (const para of raw.split('\n')) {
    let line = '', open = false, f = -1; const rtl = fromRight(para);
    const push = () => { out.push(line.trimEnd()); first.push(f); right.push(rtl); f = -1; };
    for (const word of words(para, (s) => c.measureText(s.trimEnd()).width <= maxW)) {
      if (word.trim() && !open) tok++;
      if (line && c.measureText((line + word).trimEnd()).width > maxW) { push(); line = word; } else line += word;
      if (word.trim()) { if (f < 0) f = tok; open = !/\s$/.test(word); } else open = false;
    }
    push();
  }
  const lh = em * st.lineHeight;
  const ws = out.map((l) => c.measureText(l).width);
  const inner = Math.max(em * 0.5, ...ws);
  const w = inner + bp * 2, h = lh * out.length + bp * (st.bgOn ? 1.2 : 1);
  const lines = out.map((s, i) => ({ s, w: ws[i], x: st.align === 'left' ? bp : st.align === 'right' ? w - bp - ws[i] : (w - ws[i]) / 2, y: h / 2 - (lh * out.length) / 2 + lh * (i + 0.5), rtl: right[i] }));
  // Cut into pieces only when something moves by itself.
  let pieces: Piece[] | null = null, count = 0; const cuts = new Map<By, Piece[]>(), sets = new Map<string, ReturnType<TextLayout['units']>>(), font = fontOf(st, em);
  const cutUp = (): Piece[] => {
    if (pieces) return pieces;
    pieces = []; exact(c); c.font = font; if ('letterSpacing' in c) (c as { letterSpacing: string }).letterSpacing = `${sp}px`;
    let word = -1, i = 0; const all = pieces, wide = (q: string, rtl = false) => { c.direction = rtl ? 'rtl' : 'ltr'; return c.measureText(q).width; };
    lines.forEach((l, li) => {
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
  c.direction = 'ltr'; const m = c.measureText('Hg');
  return { w, h, pad: Math.ceil(em * (0.45 + st.stroke + st.shadow * 0.5)), lines, get pieces() { return cutUp(); }, get words() { cutUp(); return count; }, cut, units, em, tall: lh, asc: (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 };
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
export const drawText = (ctx: Ctx, L: TextLayout, st: TextStyle, clip: Clip, p: Pose, local: number, at: [number, number] | Way = [L.pad, L.pad], tiles?: Crop[]) => {
  const { em } = L;
  const cw = ctx.canvas.width, ch = ctx.canvas.height, way: Way = at.length === 6 ? at : [1, 0, 0, 1, ...at], big = Math.sqrt(Math.abs(way[0] * way[3] - way[1] * way[2])); // shadows do not follow the way by themselves
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.setTransform(...way);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  if (tiles) tiles.length = 0;
  if (st.bgOn && !(st.bgFull && tiles)) {
    ctx.fillStyle = st.bg;
    ctx.globalAlpha = p.letters ? clamp(p.letters.k * 3, 0, 1) : 1;
    rr(ctx, 0, 0, L.w, L.h, st.bgRadius * em * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  exact(ctx); ctx.font = fontOf(st, em);
  if ('letterSpacing' in ctx) (ctx as { letterSpacing: string }).letterSpacing = `${joined(st.text) ? 0 : st.spacing * em}px`;
  let fill: string | CanvasGradient = st.color;
  if (st.gradient) { const g = ctx.createLinearGradient(0, L.h * 0.15, 0, L.h * 0.85); g.addColorStop(0, st.color); g.addColorStop(1, st.gradient); fill = g; }
  const clear = /^#[0-9a-f]{6}00$/i.test(st.color);
  const put = (s: string, x: number, y: number, color: string | CanvasGradient, pass: 0 | 1) => {
    if (pass === 0) {
      if (!st.stroke && !st.shadow) return;
      if (st.shadow) { ctx.shadowColor = st.shadowColor; ctx.shadowBlur = em * st.shadow * 0.45 * big; const o = st.shadow >= 1 ? 0 : em * 0.05 * st.shadow; ctx.shadowOffsetX = way[2] * o; ctx.shadowOffsetY = way[3] * o; }
      if (st.stroke) { ctx.strokeStyle = st.strokeColor; ctx.lineWidth = em * st.stroke * (clear ? 1 : 2); ctx.strokeText(s, x, y); } else { ctx.fillStyle = color; ctx.fillText(s, x, y); if (st.shadow >= 1) ctx.fillText(s, x, y); }
      ctx.shadowColor = 'transparent';
    } else if (!clear) { ctx.fillStyle = color; ctx.fillText(s, x, y); }
  };
  if (!needsFrames(clip, p)) {
    for (const pass of [0, 1] as const) for (const l of L.lines) { ctx.direction = l.rtl ? 'rtl' : 'ltr'; put(l.s, l.x, l.y + L.asc, fill, pass); }
    return;
  }
  const loop = clip.animLoop, move = p.letters, own = move?.out ? clip.pieces?.out : clip.pieces?.in, old = !!move && !own && OLD_LETTERS.has(move.mode), how = move && setOf(move.mode, own), swing = isPieceMove(loop) ? setOf(loop, clip.pieces?.loop) : null;
  // Drawn in the largest pieces that all moves allow: whole lines and words keep every join and overlap.
  const sizes: By[] = [...(how ? [how.by] : []), ...(swing ? [swing.by] : []), ...(['wave', 'jitter', 'rainbow'].includes(loop) ? ['letter' as const] : ['karaoke', 'sing', 'wordpop'].includes(loop) ? ['word' as const] : [])], fine: By = (['letter', 'word', 'line'] as const).find((q) => sizes.includes(q)) ?? 'line';
  const pieces = L.cut(fine), n = L.pieces.length || 1, sample = (q: Piece) => { if (fine !== 'line') return q.i; return L.pieces.findIndex((x) => x.line === q.line); }, index = (q: Piece) => (fine === 'letter' ? q.i : fine === 'word' ? L.pieces.findIndex((x) => x.word === q.word) : sample(q));
  const A = how && L.units(how.by, how.order), B = swing && L.units(swing.by, swing.order), mid = L.w / 2, words = L.words;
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
    if (swing && uB) b = standing(loop, local, uB.turn * swing.delay, uB.i, swing.strength, (uB.x - mid) / em, mid / em);
    return { q, uA, uB, a, b, going };
  });
  // The writing hand stands behind the last letter that has come.
  const hand = parts.reduce<(typeof parts)[number] | null>((x, y) => (y.a?.caret && (!x || y.uA!.turn >= x.uA!.turn) ? y : x), null) ?? (move?.mode === 'p-cursor' ? parts[0] : null);
  const enter = (u: Unit, m: Look, line: number) => {
    const oy = m.foot ? L.lines[line].y + L.asc : u.y;
    ctx.translate(u.x + m.dx * em, oy + m.dy * em); if (m.rot) ctx.rotate(m.rot); if (m.skew) ctx.transform(1, 0, m.skew, 1, 0, 0); ctx.scale(m.sx, m.sy); ctx.translate(-u.x, -oy);
  };
  /** From the highest to the lowest point of all the letters together. */
  let high = 0; const blockTall = () => { if (!high) { let top = 1e9, foot = -1e9; for (const l of L.lines) { const b = ctx.measureText(l.s); top = Math.min(top, l.y - b.actualBoundingBoxAscent); foot = Math.max(foot, l.y + b.actualBoundingBoxDescent); } high = Math.max(em * 0.5, foot - top); } return high; };
  for (const pass of [0, 1] as const) for (const { q, uA, uB, a: m1, b: m2, going } of parts) {
    let dx = 0, dy = 0, s = 1, r = 0, a = (m1?.a ?? 1) * (m2?.a ?? 1), color = fill;
    if (loop === 'wave') dy += Math.sin(local * 6 - q.i * 0.55) * em * 0.12;
    else if (loop === 'jitter') { const z = Math.floor(local * 12) + q.i * 7.3; dx += Math.sin(z * 12.9) * em * 0.03; dy += Math.sin(z * 78.2) * em * 0.03; r += Math.sin(z * 3.7) * 0.05; }
    else if (loop === 'karaoke') { if ((timed ? q.tok : q.word) === wordAt) color = st.highlight; }
    else if (loop === 'sing') { if ((timed ? q.tok : q.word) <= wordAt) color = st.highlight; }
    else if (loop === 'wordpop') { const w = timed ? q.tok : q.word; if (w === wordAt) { color = st.highlight; s = 1 + 0.14 * Math.sin(Math.min(1, since) * Math.PI); } else if (w > wordAt) a = 0; }
    else if (loop === 'rainbow') color = `hsl(${(local * 140 + q.i * 26) % 360} 95% 66%)`;
    if (m1?.tile && uA) {
      if (pass && a > 0.004 && pieces.findIndex((x) => A!.of[index(x)] === uA.i) === pieces.indexOf(q)) frameOf(ctx, { x: uA.x + m1.dx * em, y: L.lines[q.line].y + m1.dy * em, side: Math.max(m1.tile * em, (uA.r - uA.l) * 1.02), n: uA.i, a }, em, tiles, st);
      continue;
    }
    if (a <= 0.004 || m1?.sx === 0 || m1?.sy === 0) continue;
    const line = L.lines[q.line], y = line.y + L.asc;
    ctx.save(); ctx.direction = q.rtl ? 'rtl' : 'ltr';
    if (m1?.mask && going < 1) { const half = Math.max(L.tall / 2, em * 0.72); ctx.beginPath(); ctx.rect(-1e4, line.y - half, 2e4, half * 2); ctx.clip(); }
    if (dx || dy || r || s !== 1) {
      // Words scale around their own middle, letters around theirs.
      let ox = q.x + q.w / 2; if (loop === 'wordpop' && fine === 'letter') { const ws = pieces.filter((x) => x.word === q.word); ox = (Math.min(...ws.map((x) => x.x)) + Math.max(...ws.map((x) => x.x + x.w))) / 2; }
      ctx.translate(ox + dx, line.y + dy); ctx.rotate(r); ctx.scale(s, s); ctx.translate(-ox, -line.y);
    }
    if (m2 && uB) enter(uB, m2, q.line);
    if (m1 && uA) enter(uA, m1, q.line);
    if (m1 && m1.open < 1 && uA) { const w = uA.r - uA.l + em * 0.3, x = uA.l - em * 0.15; ctx.beginPath(); ctx.rect(q.rtl !== !!move?.out ? x + w * (1 - m1.open) : x, -1e4, w * m1.open, 2e4); ctx.clip(); }
    const other = m1 && m1.swap >= 0 && fine !== 'line' ? pieces[(q.i + m1.swap) % pieces.length] : null, text = other?.s ?? q.s, x = other ? q.x + (q.w - other.w) / 2 : q.x;
    if (other) ctx.direction = other.rtl ? 'rtl' : 'ltr';
    const show = (alpha: number, ex = 0, ey = 0) => {
      const f = m1 && m1.fill < 1 ? m1.fill : m2 ? m2.fill : 1;
      ctx.globalAlpha = alpha;
      if (f === 1 || clear) { put(text, x + ex, y + ey, color, pass); if (clear) return; } else if (pass) {
        // Lines first, then colour: rising from the foot, or fading in.
        ctx.globalAlpha = alpha * (f < 0 ? Math.min(1, 1.6 + 1.6 * f) : 1); ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, em * 0.022); ctx.strokeText(text, x + ex, y + ey);
        if (f < 0) { ctx.globalAlpha = alpha * -f; ctx.fillStyle = color; ctx.fillText(text, x + ex, y + ey); } else if (f > 0) { const h2 = Math.max(L.tall, em * 1.5); ctx.save(); ctx.beginPath(); ctx.rect(-1e4, line.y + h2 / 2 - h2 * f, 2e4, h2); ctx.clip(); ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fillText(text, x, y); ctx.restore(); }
      }
      const tint = Math.max(m1?.tint ?? 0, m2?.tint ?? 0), light = Math.max(m1?.light ?? 0, m2?.light ?? 0);
      if (pass && tint > 0.01) { ctx.globalAlpha = alpha * tint; ctx.fillStyle = st.highlight; ctx.fillText(text, x + ex, y + ey); }
      if (pass && light > 0.01) { ctx.globalAlpha = alpha * light; ctx.fillStyle = '#ffffff'; ctx.fillText(text, x + ex, y + ey); }
    };
    const cast = m2?.cast;
    if (cast && (cast[0] || cast[1]) && !pass) { ctx.fillStyle = st.shadowColor; for (let j = 30; j > 0; j--) { ctx.globalAlpha = a * (0.012 + 0.15 * (1 - j / 31) ** 1.4); ctx.fillText(text, x + (cast[0] * em * j) / 30, y + (cast[1] * em * j) / 30); } }
    const stack = m1?.stack ? m1 : m2?.stack ? m2 : null;
    if (stack && !pass) {
      // Rows of a way in fly through each other on purpose. Those that stay (`apart`) are counted from where one block of words ends and the next one begins.
      let rows = L.lines.length > 2 ? 1 : 4 - L.lines.length, step = stack.stack * em * L.lines.length; if (stack.apart) { rows = L.lines.length > 1 ? 1 : 3; step = (stack.stack + st.stroke) * em + blockTall(); }
      ctx.strokeStyle = clear ? st.strokeColor : color; ctx.lineWidth = Math.max(1, em * 0.02); for (let j = rows; j > 0; j--) for (const d of [-1, 1]) { ctx.globalAlpha = a * stack.faint * (0.95 - j * 0.24); ctx.strokeText(text, x, y + d * j * step); }
    }
    if (m1 && m1.split > 0.01) for (const [d, tone] of [[-1, '#ff2d55'], [1, '#12d6ff']] as const) if (pass) { ctx.globalAlpha = a * 0.85; ctx.fillStyle = tone; ctx.fillText(text, x + d * m1.split * em, y); }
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
      for (let j = 1; j <= N; j++) { const off = m1.reel - j; if (Math.abs(off) < 1.05) { const o = pieces[(q.i + j * 5 + 1) % pieces.length]; if (o.raw && fine !== 'line') { ctx.globalAlpha = a; put(o.s, q.x + (q.w - o.w) / 2, y + off * em * 1.45, color, pass); } } }
    } else {
      if (m1 && Math.abs(m1.ghost) > 0.02) for (const [d, w] of [[2, 0.14], [1, 0.3]]) show(a * w, m1.ghost * em * d, 0);
      if (m1 && m1.fat > 0.004) { ctx.globalAlpha = a; ctx.strokeStyle = pass || !st.stroke ? (clear ? st.strokeColor : color) : st.strokeColor; ctx.lineWidth = em * m1.fat * 2 + (pass ? 0 : em * st.stroke * 2); ctx.strokeText(text, x, y); }
      show(m1 && m1.split > 0.01 && pass ? a * clamp(1.1 - m1.split * 1.5, 0, 1) : a);
    }
    ctx.restore();
  }
  // Bars and lines lie over their whole word or line, so each is drawn once.
  if (move && move.k < 1) for (const [i, { q, uA, a }] of parts.entries()) if (a && uA && (a.bar[1] > 0 || a.rule > 0) && parts.findIndex((x) => x.uA === uA) === i) {
    const l = L.lines[q.line], x = uA.l - em * 0.12, w = uA.r - uA.l + em * 0.24; ctx.globalAlpha = 1; ctx.fillStyle = st.highlight;
    if (a.bar[1] > 0) { const [from, to] = q.rtl !== !!move.out ? [1 - a.bar[1], 1 - a.bar[0]] : a.bar; if (to > from) ctx.fillRect(x + w * from, l.y - em * 0.62, w * (to - from), em * 1.24); }
    else { const h = Math.max(2, em * 0.06), n = w * a.rule; ctx.fillStyle = clear ? st.strokeColor : fill; ctx.fillRect(x + (w - n) / 2, l.y + Math.max(L.tall / 2, em * 0.72) - h, n, h); }
  }
  if (move && hand && move.k < 1) {
    const { q, a } = hand, l = L.lines[q.line], w = Math.max(1.5, em * 0.055), x = a?.caret ? (q.rtl ? q.x - w * 1.8 : q.x + q.w + w * 0.8) : q.rtl ? q.x + q.w - w : q.x;
    ctx.globalAlpha = 1; ctx.fillStyle = clear ? st.strokeColor : fill; ctx.fillRect(x, l.y - em * 0.46, w, em * 0.92);
  }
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
export const drawSticker = (ctx: Ctx, id: string, S: number, part: [number, number] = [0, 1]) => {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, S, S);
  const line = strokeOf(id); if (line) { drawStroke(ctx, line, S, ...part); return; }
  if (id.startsWith('draw:')) return;
  if (!id.startsWith('shape:')) {
    ctx.font = `${S * 0.78}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    const m = ctx.measureText(id);
    ctx.fillText(id, S / 2, S / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    return;
  }
  const [, name, color = '#ffffff'] = id.split(':');
  ctx.translate(S / 2, S / 2); ctx.scale(S / 200, S / 200);
  ctx.fillStyle = ctx.strokeStyle = color; ctx.lineWidth = 14; ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  const star = (n: number, a: number, b: number) => { for (let i = 0; i < n * 2; i++) { const r = i % 2 ? b : a, th = (i * Math.PI) / n - Math.PI / 2; ctx.lineTo(Math.cos(th) * r, Math.sin(th) * r); } ctx.closePath(); };
  switch (name) {
    case 'arrow': ctx.moveTo(-78, 40); ctx.quadraticCurveTo(-20, -50, 68, -22); ctx.moveTo(34, -58); ctx.lineTo(72, -21); ctx.lineTo(30, 16); ctx.stroke(); break;
    case 'circle': ctx.arc(0, 0, 80, 0, 7); ctx.fill(); break;
    case 'ring': ctx.ellipse(0, 0, 84, 62, -0.12, 0.2, 6.6); ctx.stroke(); break;
    case 'square': ctx.roundRect(-78, -78, 156, 156, 14); ctx.fill(); break;
    case 'heart': ctx.moveTo(0, 74); ctx.bezierCurveTo(-120, -10, -70, -96, 0, -40); ctx.bezierCurveTo(70, -96, 120, -10, 0, 74); ctx.fill(); break;
    case 'star': star(5, 88, 38); ctx.fill(); break;
    case 'burst': star(14, 90, 66); ctx.fill(); break;
    case 'line': ctx.moveTo(-84, 0); ctx.lineTo(84, 0); ctx.stroke(); break;
    case 'bubble': ctx.roundRect(-86, -70, 172, 112, 34); ctx.fill(); ctx.beginPath(); ctx.moveTo(-40, 34); ctx.lineTo(-56, 82); ctx.lineTo(0, 36); ctx.fill(); break;
    case 'straight': ctx.moveTo(-82, 0); ctx.lineTo(80, 0); ctx.moveTo(38, -42); ctx.lineTo(82, 0); ctx.lineTo(38, 42); ctx.stroke(); break;
    case 'frame': ctx.roundRect(-80, -80, 160, 160, 10); ctx.stroke(); break;
    case 'corners': for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.moveTo(x * 82, y * 40); ctx.lineTo(x * 82, y * 82); ctx.lineTo(x * 40, y * 82); } ctx.stroke(); break;
    case 'pill': ctx.roundRect(-90, -26, 180, 52, 26); ctx.fill(); break;
    case 'triangle': ctx.moveTo(-58, -76); ctx.lineTo(78, 0); ctx.lineTo(-58, 76); ctx.closePath(); ctx.fill(); break;
    case 'hexagon': for (let i = 0; i < 6; i++) ctx.lineTo(Math.cos((i * Math.PI) / 3) * 88, Math.sin((i * Math.PI) / 3) * 88); ctx.closePath(); ctx.fill(); break;
    case 'spark': ctx.moveTo(0, -90); for (const [x, y] of [[90, 0], [0, 90], [-90, 0], [0, -90]]) ctx.quadraticCurveTo(x * 0.1 + (y ? 0 : Math.sign(x) * 4), y * 0.1, x, y); ctx.fill(); break;
    case 'tick': ctx.lineWidth = 24; ctx.moveTo(-68, 6); ctx.lineTo(-20, 54); ctx.lineTo(70, -50); ctx.stroke(); break;
    case 'cross': ctx.lineWidth = 24; ctx.moveTo(-56, -56); ctx.lineTo(56, 56); ctx.moveTo(56, -56); ctx.lineTo(-56, 56); ctx.stroke(); break;
    case 'plus': ctx.lineWidth = 24; ctx.moveTo(-68, 0); ctx.lineTo(68, 0); ctx.moveTo(0, -68); ctx.lineTo(0, 68); ctx.stroke(); break;
    case 'rays': for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, r = i % 2 ? 78 : 88; ctx.moveTo(Math.cos(a) * 48, Math.sin(a) * 48); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.lineWidth = 12; ctx.stroke(); break;
    case 'bolt': ctx.moveTo(18, -90); ctx.lineTo(-54, 14); ctx.lineTo(-6, 14); ctx.lineTo(-18, 90); ctx.lineTo(56, -20); ctx.lineTo(6, -20); ctx.closePath(); ctx.fill(); break;
    case 'drop': ctx.moveTo(0, -88); ctx.bezierCurveTo(20, -40, 62, -8, 62, 30); ctx.arc(0, 30, 62, 0, Math.PI); ctx.bezierCurveTo(-62, -8, -20, -40, 0, -88); ctx.fill(); break;
    case 'kolam': ctx.lineWidth = 7; for (const r of [0, Math.PI / 4]) { ctx.save(); ctx.rotate(r); ctx.beginPath(); for (let i = 0; i <= 160; i++) { const a = (i / 160) * Math.PI * 2; ctx.lineTo((Math.cos(a) * 50 + Math.cos(3 * a) * 32) * (r ? 0.72 : 1), (Math.sin(a) * 50 - Math.sin(3 * a) * 32) * (r ? 0.72 : 1)); } ctx.closePath(); ctx.stroke(); ctx.restore(); } for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(i ? Math.cos((i * Math.PI) / 2) * 64 : 0, i ? Math.sin((i * Math.PI) / 2) * 64 : 0, 6, 0, 7); ctx.fill(); } break;
    default: ctx.lineWidth = 10; ctx.moveTo(-86, 18); for (let i = 0; i < 9; i++) ctx.quadraticCurveTo(-76 + i * 19, i % 2 ? 40 : -40, -66 + i * 19, i % 2 ? -10 : 14); ctx.stroke();
  }
};
