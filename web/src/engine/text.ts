// Text and sticker drawing. Runs in the worker for rendering and on the page for measuring.
import type { Clip, TextStyle } from '../core/model.ts';
import { clamp, ease } from '../core/model.ts';
import type { Pose } from '../core/geometry.ts';
import { letters } from '../core/script.ts';
import { spokenAt, wordsOf } from '../core/words.ts';

type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
interface Piece { s: string; x: number; w: number; line: number; word: number; tok: number; i: number }
export interface TextLayout { w: number; h: number; pad: number; lines: { s: string; x: number; w: number; y: number }[]; pieces: Piece[]; words: number; em: number; asc: number }

let measure: Ctx | null = null;
const mctx = () => (measure ??= typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(8, 8).getContext('2d')! : document.createElement('canvas').getContext('2d')!);

const fontOf = (s: TextStyle, px: number) => `${s.italic ? 'italic ' : ''}${s.weight} ${px}px "${s.font}", "Geist", "Noto Sans Kannada", "Noto Sans Tamil", "Noto Sans Telugu", "Noto Sans Malayalam", "Noto Sans", system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
const complex = /[\u0600-\u06ff\u0900-\u0dff\u0e00-\u0eff\u1000-\u109f]/;

const cutter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;
/** Pieces a line may break between: words, and parts of anything too long to fit on a line by itself. */
const words = (s: string, fits: (s: string) => boolean): string[] => s.split(/(?<=\s)/).flatMap((w) => {
  if (fits(w)) return [w];
  const parts = cutter ? [...cutter.segment(w)].map((x) => x.segment) : [w];
  return parts.flatMap((q) => (fits(q) ? [q] : letters(q)));
});

/** Lays the text out in canvas pixels. `k` is the render scale (1 at project size). */
export const layoutText = (st: TextStyle, W: number, k = 1): TextLayout => {
  const c = mctx();
  const em = st.size * k;
  c.font = fontOf(st, em);
  const sp = st.spacing * em;
  if ('letterSpacing' in c) (c as { letterSpacing: string }).letterSpacing = `${sp}px`;
  const bp = st.bgOn ? em * 0.32 : em * 0.08;
  const maxW = Math.max(em, W * k * 0.92 - (st.bgOn ? bp * 2 : 0));
  const raw = (st.upper ? st.text.toLocaleUpperCase() : st.text) || ' ';
  const out: string[] = [], first: number[] = []; // `first`: which word of the text each line begins with
  let tok = -1;
  for (const para of raw.split('\n')) {
    let line = '', open = false, f = -1;
    const push = () => { out.push(line.trimEnd()); first.push(f); f = -1; };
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
  const lines = out.map((s, i) => ({ s, w: ws[i], x: st.align === 'left' ? bp : st.align === 'right' ? w - bp - ws[i] : (w - ws[i]) / 2, y: h / 2 - (lh * out.length) / 2 + lh * (i + 0.5) }));
  const pieces: Piece[] = [];
  let word = -1, i = 0;
  lines.forEach((l, li) => {
    let at = 0, tok = first[li] - 1;
    for (const wd of l.s.split(/(?<=\s)/)) {
      word++; if (wd.trim()) tok++;
      const units = complex.test(wd) ? [wd] : letters(wd);
      let pre = '';
      for (const u of units) {
        const x0 = c.measureText(l.s.slice(0, at) + pre).width;
        pre += u;
        const x1 = c.measureText(l.s.slice(0, at) + pre).width;
        if (u.trim()) pieces.push({ s: u, x: l.x + x0, w: x1 - x0, line: li, word, tok, i: i++ });
      }
      at += wd.length;
    }
  });
  const m = c.measureText('Hg');
  return { w, h, pad: Math.ceil(em * (0.45 + st.stroke + st.shadow * 0.5)), lines, pieces, words: word + 1, em, asc: (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 };
};

const rr = (c: Ctx, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); };

export const needsFrames = (c: Clip, p: Pose) => !!p.letters || ['wave', 'karaoke', 'sing', 'wordpop', 'jitter', 'rainbow'].includes(c.animLoop);

export const drawText = (ctx: Ctx, L: TextLayout, st: TextStyle, clip: Clip, p: Pose, local: number, at: [number, number] = [L.pad, L.pad]) => {
  const { em } = L;
  const cw = ctx.canvas.width, ch = ctx.canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.translate(...at);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  if (st.bgOn) {
    ctx.fillStyle = st.bg;
    ctx.globalAlpha = p.letters ? clamp(p.letters.k * 3, 0, 1) : 1;
    rr(ctx, 0, 0, L.w, L.h, st.bgRadius * em * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.font = fontOf(st, em);
  if ('letterSpacing' in ctx) (ctx as { letterSpacing: string }).letterSpacing = `${st.spacing * em}px`;
  let fill: string | CanvasGradient = st.color;
  if (st.gradient) { const g = ctx.createLinearGradient(0, L.h * 0.15, 0, L.h * 0.85); g.addColorStop(0, st.color); g.addColorStop(1, st.gradient); fill = g; }
  const clear = /^#[0-9a-f]{6}00$/i.test(st.color);
  const put = (s: string, x: number, y: number, color: string | CanvasGradient, pass: 0 | 1) => {
    if (pass === 0) {
      if (!st.stroke && !st.shadow) return;
      if (st.shadow) { ctx.shadowColor = st.shadowColor; ctx.shadowBlur = em * st.shadow * 0.45; ctx.shadowOffsetY = st.shadow >= 1 ? 0 : em * 0.05 * st.shadow; }
      if (st.stroke) { ctx.strokeStyle = st.strokeColor; ctx.lineWidth = em * st.stroke * (clear ? 1 : 2); ctx.strokeText(s, x, y); } else { ctx.fillStyle = color; ctx.fillText(s, x, y); if (st.shadow >= 1) ctx.fillText(s, x, y); }
      ctx.shadowColor = 'transparent';
    } else if (!clear) { ctx.fillStyle = color; ctx.fillText(s, x, y); }
  };
  if (!needsFrames(clip, p)) {
    for (const pass of [0, 1] as const) for (const l of L.lines) put(l.s, l.x, l.y + L.asc, fill, pass);
    return;
  }
  const n = L.pieces.length || 1;
  const loop = clip.animLoop;
  // Captions made from speech know when each word is said. Other text spreads its words evenly.
  const timed = loop === 'karaoke' || loop === 'sing' || loop === 'wordpop' ? wordsOf(clip) : null;
  const wordAt = timed ? spokenAt(timed, local) : Math.min(L.words - 1, Math.floor((local / clip.dur) * L.words));
  const since = timed ? (local - (timed[wordAt]?.start ?? 0)) * 6 : ((local / clip.dur) * L.words - wordAt) * 2.5;
  for (const pass of [0, 1] as const) for (const q of L.pieces) {
    let dx = 0, dy = 0, s = 1, r = 0, a = 1;
    let color = fill;
    if (p.letters) {
      const { mode, k } = p.letters;
      const byWord = mode === 'words' || mode === 'wfade' || mode === 'wrise';
      const at = mode === 'rows' ? q.line / L.lines.length : byWord ? q.word / Math.max(1, L.words) : q.i / n;
      const kk = clamp((k - at * 0.65) / 0.35, 0, 1), e = 1 - Math.pow(1 - kk, 3);
      if (mode === 'type') a = k >= at ? 1 : 0;
      else if (mode === 'wrise' || mode === 'rows') { dy = (1 - e) * em * 0.5; a = kk; }
      else if (mode === 'wfade') a = ease(kk);
      else if (mode === 'lrise') { dy = (1 - e) * em * 0.7; a = kk; }
      else if (mode === 'ldrop') { dy = -(1 - e) * em * 0.9; a = kk; }
      else if (mode === 'lpop' || byWord) { s = kk ? Math.max(0, 1 + 2.7 * Math.pow(kk - 1, 3) + 1.7 * Math.pow(kk - 1, 2)) : 0; a = kk ? 1 : 0; }
      else if (mode === 'lfade') a = ease(kk);
      else if (mode === 'lspin') { r = (1 - e) * -Math.PI; s = e; a = kk; }
    }
    if (loop === 'wave') dy += Math.sin(local * 6 - q.i * 0.55) * em * 0.12;
    else if (loop === 'jitter') { const z = Math.floor(local * 12) + q.i * 7.3; dx += Math.sin(z * 12.9) * em * 0.03; dy += Math.sin(z * 78.2) * em * 0.03; r += Math.sin(z * 3.7) * 0.05; }
    else if (loop === 'karaoke') { if ((timed ? q.tok : q.word) === wordAt) color = st.highlight; }
    else if (loop === 'sing') { if ((timed ? q.tok : q.word) <= wordAt) color = st.highlight; }
    else if (loop === 'wordpop') { const w = timed ? q.tok : q.word; if (w === wordAt) { color = st.highlight; s *= 1 + 0.14 * Math.sin(Math.min(1, since) * Math.PI); } else if (w > wordAt) a = 0; }
    else if (loop === 'rainbow') color = `hsl(${(local * 140 + q.i * 26) % 360} 95% 66%)`;
    if (a <= 0 || s <= 0) continue;
    // Words scale around their own middle, letters around theirs.
    let ox = q.x + q.w / 2;
    if (loop === 'wordpop' || p.letters?.mode === 'words') { const ws = L.pieces.filter((x) => x.word === q.word); ox = (ws[0].x + ws[ws.length - 1].x + ws[ws.length - 1].w) / 2; }
    const oy = L.lines[q.line].y;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(ox + dx, oy + dy); ctx.rotate(r); ctx.scale(s, s);
    put(q.s, q.x - ox, L.asc, color, pass);
    ctx.restore();
  }
};

export const STICKER_PX = 320;
export const drawSticker = (ctx: Ctx, id: string, S: number) => {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, S, S);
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
