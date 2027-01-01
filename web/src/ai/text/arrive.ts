// Words by the moment they come. Where words lie over each other, touch, or are one letter long, a picture does not show where one ends and
// the next begins. But they rarely come at the same moment: what is new from one picture to the next, stays, and has one even colour, is one
// word by itself, clean of its neighbours and of the picture behind it. It is read from that, and put in the place of what was misread.
import { DEFAULT_TEXT } from '../../core/model.ts';
import { loneText } from './glyph.ts';
import type { Lexicon } from './lexicon.ts';
import type { Yuv } from './look.ts';
import type { Nets, Read } from './nets.ts';
import { type Box, type Frame, type Shape, cut, hex, median, shapesOf, yuvOf } from './pixels.ts';
import { type Piece, wordsOf } from './relook.ts';
import { inkOf } from './style.ts';
import type { FoundText } from './types.ts';
import { caps, kin, plain, signsOf } from './words.ts';

/** The marks of one colour that came at one moment. `clean`: only they, white on black, a piece of the picture from `x0`, `y0`; `core`: points that are plainly theirs, in the whole picture. */
export interface Batch { t: number; to: number; tint: Yuv; shapes: Shape[]; clean: Frame; x0: number; y0: number; W: number; core: Int32Array; rim: Int32Array; each: number[]; miss: number }
/** One word as it came. Places are shares of the picture's width; the box is that of the ink. */
export interface Came { from: number; to: number; x: number; y: number; w: number; h: number; a: number; text: string; conf: number; known: number; tint: Yuv; lone: boolean }

const SHORT = new Set('a i is it to of in we my on at as he or by do so if me up go no us am an be'.split(' '));
const SAME = 24, NEW = 42;
const gap = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * 1.5, (a[2] - b[2]) * 1.5);

/** Set anew in other letters: another font, weight or slant, and it stood only a moment or is wider or narrower now. */
const anew = (a: FoundText, b: FoundText) => (a.style.font !== b.style.font || !!a.style.italic !== !!b.style.italic || Math.abs((a.style.weight ?? 400) - (b.style.weight ?? 400)) >= 250) && (a.end - a.start < 0.6 || Math.abs(Math.log(a.w / b.w)) > 0.04);
/** One word found twice in one place, one right after the other or both at a time, is one. */
export const once = (l: FoundText[]): FoundText[] => {
  const out = l.map((f) => f); for (let i = 0; i < out.length; i++) for (let j = 0; j < out.length; j++) {
    const a = out[i], b = out[j]; if (i === j || a.path || b.path || a.text.includes('\n') || plain(a.text) !== plain(b.text) || !plain(a.text) || a.start > b.start || b.start - a.end > 0.2 || b.end - b.start < 0.05 || Math.abs(a.x - b.x) > Math.max(a.w, b.w) * 0.3 || Math.abs(a.y - b.y) > Math.max(a.h, b.h) * 0.45 || Math.abs(Math.log(a.h / b.h)) > 0.45) continue;
    if (b.start > a.end - 0.05 && (anew(a, b) || out.some((c) => c !== a && c !== b && plain(c.text) === plain(a.text) && c.start > a.start && c.start < b.start && Math.abs(c.x - a.x) < a.w * 0.3 && Math.abs(c.y - a.y) < a.h * 0.45))) continue; const lead = b.end - b.start > (a.end - a.start) * 1.5 ? b : a; out[i] = { ...lead, start: a.start, end: Math.max(a.end, b.end), animIn: a.animIn, animInDur: a.animInDur, animOut: a.end > b.end ? a.animOut : b.animOut, animOutDur: a.end > b.end ? a.animOutDur : b.animOutDur }; out.splice(j, 1); i = -1; break;
  } return out;
};

export class Arrivals {
  readonly all: Batch[] = [];
  private times: number[] = []; private ring: Frame[] = []; private live: Batch[] = [];
  constructor(private log?: (what: string, data?: unknown) => void) {}

  /** The next picture. They have to come in the order of time. */
  push(f: Frame) {
    this.times.push(f.t);
    const r = this.ring; if (r.length && (r[r.length - 1].w !== f.w || f.t - r[r.length - 1].t > 0.26)) r.length = 0;
    r.push(f); this.follow(f); if (r.length > 3) r.shift(); if (r.length === 3) this.look(r[0], r[1], r[2]);
  }
  /** Is what came before still there? */
  private follow(f: Frame) {
    this.live = this.live.filter((l) => {
      if (l.W !== f.w) return false; const share = (at: Int32Array) => { let n = 0; for (const i of at) { const x = i % f.w, y = (i / f.w) | 0, j = (y >> 1) * f.uw + (x >> 1); if (gap([f.y[i], f.u[j], f.v[j]], l.tint) < 60) n++; } return n / Math.max(1, at.length); }, n = share(l.core);
      // Where as much of its colour lies beside the letters as on them, other words or a bright picture took their place.
      if (n > 0.35 && (l.rim.length < 20 || n > share(l.rim) + 0.25)) { l.to = f.t; l.miss = 0; } else l.miss++; return l.miss < 2;
    });
  }
  private look(p: Frame, q: Frame, n: Frame) {
    const { w, h, uw } = q, N = w * h, m = new Uint8Array(N); let all = 0;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const j = (y >> 1) * uw + (x >> 1), d = Math.abs(q.y[i] - p.y[i]) + (Math.abs(q.u[j] - p.u[j]) + Math.abs(q.v[j] - p.v[j])) * 1.2; if (d < NEW) continue;
      // Calm afterwards, or on its last bit of the same way: it fades in.
      const e = Math.abs(n.y[i] - q.y[i]) + (Math.abs(n.u[j] - q.u[j]) + Math.abs(n.v[j] - q.v[j])) * 1.2; if (e > SAME && (e > d * 0.65 || Math.abs(n.y[i] - p.y[i]) + (Math.abs(n.u[j] - p.u[j]) + Math.abs(n.v[j] - p.v[j])) * 1.2 < d + e * 0.7)) continue; m[i] = 1; all++;
    }
    if (all < w * 0.1 || all > N * 0.25) return; // nothing, or another picture
    // Even patches of one colour that stands out from what is around them.
    const { shapes, label } = shapesOf(m, w, h), good: { s: Shape; c: Yuv }[] = [];
    for (const s of shapes) {
      const H = s.y1 - s.y0, W = s.x1 - s.x0; if (s.n < 4 || H < 2 || H > w * 0.4 || W * H > s.n * 14) continue; const Y: number[] = [], U: number[] = [], V: number[] = [];
      for (let y = s.y0; y < s.y1; y++) for (let x = s.x0; x < s.x1; x++) { const i = y * w + x; if (label[i] !== s.id) continue; const j = (y >> 1) * uw + (x >> 1); Y.push(n.y[i]); U.push(n.u[j]); V.push(n.v[j]); }
      const c0: Yuv = [median(Y), median(U), median(V)], round: [number[], number[], number[]] = [[], [], []], pad = 3; for (let y = Math.max(0, s.y0 - pad); y < Math.min(h, s.y1 + pad); y += 2) for (let x = Math.max(0, s.x0 - pad); x < Math.min(w, s.x1 + pad); x += 2) { const i = y * w + x, j = (y >> 1) * uw + (x >> 1); if (!m[i]) { round[0].push(n.y[i]); round[1].push(n.u[j]); round[2].push(n.v[j]); } }
      const g: Yuv = [median(round[0]), median(round[1]), median(round[2])], way = (v: number[], k: 0 | 1 | 2) => median(v, c0[k] > g[k] ? 0.7 : 0.3), c: Yuv = [way(Y, 0), way(U, 1), way(V, 2)]; // the plainer half: the rims are mixed with what is behind
      if (gap(c, g) < 50) continue; let even = 0; for (let i = 0; i < Y.length; i++) if (gap([Y[i], U[i], V[i]], c) < 55) even++; if (even < Y.length * 0.5) continue; good.push({ s, c });
    }
    const sets: { c: Yuv; l: Shape[]; n: number }[] = []; for (const g of good.sort((a, b) => b.s.n - a.s.n)) { const o = sets.find((o) => gap(o.c, g.c) < 48); if (o) { o.l.push(g.s); o.n += g.s.n; } else sets.push({ c: g.c, l: [g.s], n: g.s.n }); }
    for (const { c, l } of sets) {
      // Small marks only as dots: right over something larger.
      const large = l.filter((s) => s.n >= Math.max(8, w * 0.02) && s.y1 - s.y0 >= w * 0.012), all = l.filter((s) => large.includes(s) || large.some((b) => s.y1 <= b.y0 + 1 && b.y0 - s.y1 < (b.y1 - b.y0) * 0.5 && s.x1 > b.x0 - 2 && s.x0 < b.x1 + 2 && s.x1 - s.x0 < (b.x1 - b.x0) * 2 + 2));
      if (large.length && Math.max(...large.map((s) => s.y1 - s.y0)) >= w * 0.035) this.keep(n, q.t, m, label, c, all);
    }
  }
  /** The new marks of one colour, drawn by themselves. */
  private keep(q: Frame, t: number, m: Uint8Array, label: Int32Array, c: Yuv, l: Shape[]) {
    const { w, h, uw } = q, pad = 16, X0 = Math.max(0, Math.min(...l.map((s) => s.x0)) - pad) & ~1, X1 = Math.min(w, Math.max(...l.map((s) => s.x1)) + pad), Y0 = Math.max(0, Math.min(...l.map((s) => s.y0)) - pad) & ~1, Y1 = Math.min(h, Math.max(...l.map((s) => s.y1)) + pad), W = X1 - X0, H = Y1 - Y0, cw = (W + 1) >> 1, ch = (H + 1) >> 1;
    const clean: Frame = { t: q.t, w: W, h: H, uw: cw, y: new Uint8Array(W * H), u: new Uint8Array(cw * ch).fill(128), v: new Uint8Array(cw * ch).fill(128) }, ids = new Set(l.map((s) => s.id)), core: number[] = [], own = new Map<number, number>();
    for (const s of l) for (let y = Math.max(0, s.y0 - 1); y < Math.min(h, s.y1 + 1); y++) for (let x = Math.max(0, s.x0 - 1); x < Math.min(w, s.x1 + 1); x++) {
      const i = y * w + x, z = (y - Y0) * W + x - X0; if (clean.y[z]) continue; let on = 0; for (let a = -1; a < 2 && !on; a++) for (let b = -1; b < 2; b++) { const X = x + b, Y = y + a; if (X >= 0 && Y >= 0 && X < w && Y < h && ids.has(label[Y * w + X])) { on = label[Y * w + X]; break; } } if (!on) continue;
      const j = (y >> 1) * uw + (x >> 1), v = 255 * (m[i] ? 1 : 0.8) * Math.max(0, Math.min(1, 1.35 - Math.hypot(q.y[i] - c[0], (q.u[j] - c[1]) * 0.9, (q.v[j] - c[2]) * 0.9) / 90)); clean.y[z] = Math.round(v); if (v > 200) core.push(i); if (v > 110) own.set(on, (own.get(on) ?? 0) + 1);
    }
    if (core.length < 8) return; const by = Math.max(1, core.length / 240), some = new Int32Array(Math.min(core.length, 240)); for (let i = 0; i < some.length; i++) some[i] = core[Math.floor(i * by)];
    const rim: number[] = []; for (let y = 1; y < H - 1; y += 2) for (let x = 1; x < W - 1; x += 2) { const i = (y + Y0) * w + x + X0, j = ((y + Y0) >> 1) * uw + ((x + X0) >> 1); if (clean.y[y * W + x] || !l.some((s) => x + X0 >= s.x0 - 3 && x + X0 < s.x1 + 3 && y + Y0 >= s.y0 - 3 && y + Y0 < s.y1 + 3) || gap([q.y[i], q.u[j], q.v[j]], c) < 75) continue; rim.push(i); } const skip = Math.max(1, rim.length / 240);
    const b: Batch = { t, to: q.t, tint: c, rim: Int32Array.from({ length: Math.min(rim.length, 240) }, (_, i) => rim[Math.floor(i * skip)]), shapes: l.map((s) => ({ ...s, x0: s.x0 - X0, x1: s.x1 - X0, y0: s.y0 - Y0, y1: s.y1 - Y0 })), clean, x0: X0, y0: Y0, W: w, core: some, each: l.map((s) => own.get(s.id) ?? 0), miss: 0 }; this.all.push(b); this.live.push(b);
  }

  /** What one batch says, word by word. */
  async read(b: Batch, nets: Pick<Nets, 'find' | 'latin'>, words: Lexicon): Promise<Came[]> {
    const { clean, shapes: l, W: w } = b, used = new Set<Shape>(), got: Came[] = [], { lines } = await nets.find(clean, Math.max(64, clean.w), 0, clean.h, true);
    const boxed = (q: Box): Shape[] => { const C = Math.cos(q.a), S = Math.sin(q.a); return l.filter((s) => { const dx = (s.x0 + s.x1) / 2 - q.cx, dy = (s.y0 + s.y1) / 2 - q.cy; return Math.abs(dx * C + dy * S) < q.w / 2 + 2 && Math.abs(-dx * S + dy * C) < q.h / 2 + 2; }); };
    const said = async (q: Box): Promise<Read> => { const H = 48, W = Math.min(700, Math.max(24, Math.round((q.w / q.h) * H))), k = cut(clean, q, W, H, false), x = new Float32Array(W * H * 3); for (let i = 0; i < W * H; i++) x[i] = x[W * H + i] = x[2 * W * H + i] = k.d[i] / 127.5 - 1; return nets.latin(x, W); };
    const put = (text: string, conf: number, ss: Shape[], a: number, lone: boolean) => {
      const C = Math.cos(a), S = Math.sin(a); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const s of ss) for (let y = s.y0; y < s.y1; y++) for (let x = s.x0; x < s.x1; x++) { if (clean.y[y * clean.w + x] < 110) continue; const u = (x + 0.5) * C + (y + 0.5) * S, v = -(x + 0.5) * S + (y + 0.5) * C; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
      if (u1 < u0) return; const u = (u0 + u1) / 2, v = (v0 + v1) / 2; got.push({ from: b.t, to: b.to, x: (u * C - v * S + b.x0) / w, y: (u * S + v * C + b.y0) / w, w: (u1 - u0 + 1) / w, h: (v1 - v0 + 1) / w, a, text, conf, known: words.known(text), tint: b.tint, lone }); for (const s of ss) used.add(s);
    };
    for (const q of lines.sort((a, b) => b.w * b.h - a.w * a.h)) {
      if (q.h < w * 0.03) continue; const ss = boxed(q).filter((s) => !used.has(s)); if (!ss.length) continue; let r = await said({ ...q, w: q.w + q.h * 0.1 }); if (r.conf < 0.93) for (const k of [0.4, -0.12]) { const e = await said({ ...q, w: q.w + q.h * k, h: q.h * (1 + k * 0.4) }); if (e.conf > r.conf) r = e; } const o = words.spell(signsOf(r.text, r.at, r.each, null)), text = caps(words.polish(o.text)); if (r.conf > 0.7 && plain(text).length > 1) put(text, r.conf, ss, q.a, false);
    }
    // Single signs: a stem with its dot, a digit.
    for (const s of l) {
      const H = s.y1 - s.y0; if (used.has(s) || H < w * 0.045) continue; const up = l.filter((d) => !used.has(d) && d !== s && d.n < s.n * 0.6 && d.y1 <= s.y0 + 1 && s.y0 - d.y1 < H * 0.4 && Math.abs(d.x0 + d.x1 - s.x0 - s.x1) < Math.max(s.x1 - s.x0, 4) * 0.9), ss = [s, ...up], x0 = Math.min(...ss.map((k) => k.x0)), x1 = Math.max(...ss.map((k) => k.x1)), t = Math.min(...ss.map((k) => k.y0)), T = s.y1 - t, W = x1 - x0; if (W > T * 1.1) continue;
      if (l.some((d) => !ss.includes(d) && d.n > s.n * 0.25 && d.x0 < x1 + T * 0.5 && d.x1 > x0 - T * 0.5 && d.y0 < s.y1 && d.y1 > t)) continue; // more of the same kind came right beside it
      const r = await said({ cx: (x0 + x1) / 2, cy: (t + s.y1) / 2, w: W + T * 0.35, h: T * 1.35, a: 0 }), text = r.conf > 0.7 || up.length ? loneText(r.text, ss.length) : ''; if (text) put(text, Math.max(r.conf, up.length ? 0.9 : 0), ss, 0, true);
    }
    return got;
  }

  /** Words that ran together in tight or tiny letters are parted where every part is a word: the fewest parts, short ones only if they are everywhere. */
  static part(f: FoundText, words: Lexicon): FoundText {
    const lines = f.text.split('\n').map((l) => {
      if (words.known(l) > 0.9 || !/^[a-z0-9 ]+$/i.test(l) || /[A-Z]/.test(l.slice(1))) return l; const s = l.replace(/ /g, ''), n = s.length; if (n < 6 || n > 60 || (/^[A-Z]/.test(l) && !l.includes(' ') && n < 12)) return l; const best = new Float64Array(n + 1).fill(Infinity), from = new Int32Array(n + 1); best[0] = 0;
      for (let i = 0; i < n; i++) if (best[i] < Infinity) for (let j = i + 1; j <= Math.min(n, i + 14); j++) { const w = s.slice(i, j).toLowerCase(), k = /^\d+$/.test(w) ? (/\d/.test(s[j] ?? '') ? 9 : 1) : w.length < 3 ? (SHORT.has(w) ? 1.15 : 9) : words.known(w) > 0.99 ? 1 + 1 / w.length : 9; if (k < 9 && best[i] + k < best[j]) { best[j] = best[i] + k; from[j] = i; } }
      if (best[n] > n / 1.8) return l; const out: string[] = []; for (let j = n; j > 0; j = from[j]) out.unshift(s.slice(from[j], j)); return out.length === 2 && out.every((w) => w.length > 3) ? l : out.join(' ');
    }), text = lines.join('\n');
    return text === f.text ? f : { ...f, text, style: { ...f.style, text } };
  }
  /** The texts with what came put in the place of what was misread or missed. `PW`, `PH`: the project's size. */
  async mend(texts: FoundText[], nets: Pick<Nets, 'find' | 'latin'>, words: Lexicon, PW: number, PH: number, stop: () => void = () => {}): Promise<FoundText[]> {
    interface One { f: FoundText; p: Piece; k: number }
    const latin = (f: FoundText) => !f.path && !/[^\u0000-\u024f\u2000-\u20bf]/.test(f.text), ones: One[] = texts.filter(latin).flatMap((f) => wordsOf(f, PW, PH).flat().map((p, k) => ({ f, p, k }))), tints = texts.filter((f) => /^#[0-9a-f]{6}/i.test(f.style.color ?? '')).map((f) => ({ f, c: yuvOf(f.style.color!.slice(0, 7)) }));
    // Reading costs time. Marks scattered over the whole picture are no word; and where a known word begins just now, in just this place and size, there is nothing to put right.
    const known = (b: Batch) => { const x0 = Math.min(...b.shapes.map((s) => s.x0)) + b.x0, x1 = Math.max(...b.shapes.map((s) => s.x1)) + b.x0, y0 = Math.min(...b.shapes.map((s) => s.y0)) + b.y0, y1 = Math.max(...b.shapes.map((s) => s.y1)) + b.y0, w = (x1 - x0) / b.W, h = (y1 - y0) / b.W; return ones.some(({ f, p }) => !f.text.includes('\n') && Math.abs(f.start - b.t) < 0.2 && f.end < b.to + 0.4 && f.confidence > 0.9 && words.known(f.text) > 0.99 && Math.abs(p.a) < 0.03 && Math.abs(Math.log(w / f.w)) < 0.09 && Math.abs(Math.log(h / p.h)) < 0.14 && Math.abs((y0 + y1) / 2 / b.W - p.cy) < h * 0.15); };
    const ink = (b: Batch) => b.each.reduce((n, q) => n + q, 0), dense = (b: Batch) => ink(b) > (Math.max(...b.shapes.map((s) => s.x1)) - Math.min(...b.shapes.map((s) => s.x0))) * (Math.max(...b.shapes.map((s) => s.y1)) - Math.min(...b.shapes.map((s) => s.y0))) * 0.03, span = this.times.length ? this.times[this.times.length - 1] - this.times[0] : 0;
    const worth = new Set(this.all.filter((b) => b.to - b.t > 0.05 && b.shapes.length < 80 && dense(b) && !known(b)).sort((a, b) => Math.min(1, b.to - b.t) * Math.sqrt(ink(b)) - Math.min(1, a.to - a.t) * Math.sqrt(ink(a))).slice(0, Math.round(20 + span * 3)));
    const came: Came[] = []; let asked = 0;
    for (const b of this.all) {
      if (!worth.has(b)) continue;
      this.log?.('batch', `${b.t.toFixed(2)}-${b.to.toFixed(2)} ${hex(...b.tint)} ${b.shapes.length} ${b.shapes.slice(0, 6).map((s) => `${s.x0 + b.x0},${s.y0 + b.y0},${s.x1 + b.x0},${s.y1 + b.y0}`).join(' ')}`); if (b.to - b.t < 0.05) continue; const thin = b.shapes.some((s) => s.n >= 12 && s.n < (s.y1 - s.y0) * 4.5), mine = tints.filter(({ f, c }) => gap(c, b.tint) < (thin ? 100 : 55) && f.start < b.t + 5 && f.end > b.t - 5); if (!mine.length) continue;
      stop(); asked++; const got = await this.read(b, nets, words); this.log?.('raw', `${b.t.toFixed(2)}-${b.to.toFixed(2)} ${hex(...b.tint)} ${b.shapes.length} ${b.clean.w}x${b.clean.h}+${b.x0}+${b.y0}: ${got.map((g) => `${g.text} ${g.conf.toFixed(2)}${g.lone ? ' lone' : ''}`).join(', ')}`);
      came.push(...got.filter((g) => g.lone ? g.conf > 0.88 : (g.known > 0.99 && g.conf > (plain(g.text).length < 3 ? 0.93 : 0.88)) || (g.conf > 0.985 && plain(g.text).length > 3)));
    }
    this.log?.('came', came.map((g) => `${g.from.toFixed(2)}-${g.to.toFixed(2)} ${g.text} ${g.conf.toFixed(2)} @${g.x.toFixed(2)},${g.y.toFixed(2)} ${g.w.toFixed(3)}x${g.h.toFixed(3)} ${((g.a * 180) / Math.PI).toFixed(0)}° ${hex(...g.tint)}`)); this.log?.('asked', `${asked} of ${this.all.length}`);
    // The same word seen coming twice, because it faded in: the last time counts for its letters, the first for its moment.
    for (let i = came.length - 1; i > 0; i--) { const g = came[i], o = came.slice(0, i).find((o) => plain(o.text) === plain(g.text) && g.from - o.from < 0.35 && Math.hypot(o.x - g.x, o.y - g.y) < g.h * 0.4); if (o) { Object.assign(o, { ...g, from: o.from }); came.splice(i, 1); } }
    const over = (g: Came, p: Piece) => { const C = Math.cos(g.a), S = Math.sin(g.a), dx = p.cx - g.x, dy = p.cy - g.y, u = Math.abs(dx * C + dy * S), v = Math.abs(-dx * S + dy * C), a = Math.min(g.w, p.w, Math.max(0, (g.w + p.w) / 2 - u)), b = Math.min(g.h, p.h, Math.max(0, (g.h + p.h) / 2 - v)); return (a * b) / Math.min(g.w * g.h, p.w * p.h); };
    const hits = came.map((g) => ones.filter((o) => o.f.start < g.to && o.f.end > g.from && over(g, o.p) > 0.3)), gone = new Set<FoundText>(), fresh: Came[] = [], say = (o: string) => this.log?.('mend', o);
    const right = (g: Came, k: number) => {
      if (hits[k].some((o) => plain(o.p.text) === plain(g.text) || plain(o.f.text) === plain(g.text) || (g.text.includes(' ') && Math.abs(o.f.start - g.from) < 0.3 && ` ${o.f.text.toLowerCase()} `.includes(` ${g.text.toLowerCase()} `)))) return true; const own = g.text.split(' ').map((t) => hits[k].filter((o) => plain(o.p.text) === plain(t)).sort((a, b) => Math.abs(a.f.start - g.from) - Math.abs(b.f.start - g.from))[0]); if (own.length < 2 || own.some((o) => !o)) return false;
      // All of its words are there. One text for them only if they came as one and just do not end as one.
      const a = own.map((o) => o.f.start), z = own.map((o) => o.f.end); return Math.max(...a) - Math.min(...a) > 0.15 || Math.max(...z) - Math.min(...z) < 0.25;
    };
    for (const [k, g] of came.entries()) {
      if (right(g, k)) continue; const brief = g.to - g.from < 0.35, same = hits[k].filter((o) => Math.abs(o.f.start - g.from) < 0.22 && !(brief && words.known(o.p.text) > 0.9 && o.f.confidence > 0.8 && !plain(o.p.text).includes(plain(g.text)) && !plain(g.text).includes(plain(o.p.text))));
      if (g.lone && ((g.conf < 0.95 && g.text !== 'i') || !ones.some((o) => Math.abs(o.p.cy - g.y) < Math.max(o.p.h, g.h) * 0.8 && Math.abs(o.p.cx - g.x) < Math.max(o.p.h, g.h) * 4 + o.p.w / 2 && Math.abs(Math.log(o.p.h / g.h)) < 0.7 && o.f.start < g.from + 1.2 && o.f.end > g.from - 0.6))) continue; // a sign all by itself, far from any writing
      if (hits[k].some((o) => (words.known(o.f.text) > g.known || (words.known(o.f.text) === g.known && plain(o.f.text).length >= plain(g.text).length)) && plain(g.text).length > 3 && kin(o.f.text, g.text) > 0.75 && Math.abs(o.f.start - g.from) < 0.3)) continue; // the same words, read no better
      // A piece of a word that was read whole and well: only if the rest of that word came at another moment.
      const more = (o: One) => came.some((r) => r !== g && (Math.abs(r.from - g.from) > 0.05 || gap(r.tint, g.tint) > 50) && over(r, o.p) > 0.25 && Math.hypot(r.x - g.x, r.y - g.y) > Math.min(r.w, g.w) * 0.3);
      if (same.some((o) => words.known(o.p.text) > 0.99 && o.f.confidence > 0.8 && plain(o.p.text).length > plain(g.text).length && plain(o.p.text).includes(plain(g.text)) && !more(o) && g.w < o.p.w * (1 - 0.5 / plain(o.p.text).length))) continue; // as wide as the longer word: then that had a letter too many
      if (hits[k].some((o) => !same.includes(o) && o.f.end - o.f.start > 0.3 && Math.abs(Math.log(o.p.h / g.h)) < 0.3 && plain(o.p.text).includes(plain(g.text)) && o.f.start < g.from)) continue; // it was there before
      for (const o of same) if (over(g, o.p) > 0.45) gone.add(o.f); fresh.push(g); say(`${g.from.toFixed(2)} ${g.text} for ${same.map((o) => o.f.text).join(' & ') || 'nothing'}`);
    }
    // The first letters of a word that came later were taken for the end of the one before it: `is old` was `i sold`.
    for (const g of fresh) for (const o of ones) {
      const t = plain(o.p.text), k = plain(g.text); if (gone.has(o.f) || o.f.text.includes(' ') || o.f.text.includes('\n') || t.length < 2 || o.f.start > g.from - 0.1 || o.f.end < g.from || Math.abs(o.p.cy - g.y) > g.h * 0.5) continue; let n = 0; for (let q = 1; q < t.length; q++) if (k.startsWith(t.slice(-q))) n = q;
      const l = o.p.cx - o.p.w / 2, z = g.x - g.w / 2, w = z - l - g.h * 0.12; if (!n || w <= 0 || o.p.cx + o.p.w / 2 < z + g.h * 0.08 || o.p.cx > g.x) continue; const rest = o.p.text.slice(0, -n); if (words.known(rest) < 0.99) continue;
      gone.add(o.f); say(`${rest} for ${o.p.text}`); texts = [...texts, { ...o.f, text: rest, x: l + w / 2, w, style: { ...o.f.style, text: rest } }];
    }
    // Words that were read well: their size and place come from here, where nothing else is in the way.
    const put = (f: FoundText, g: Came): FoundText => { const style = { ...DEFAULT_TEXT, ...f.style, text: f.text }, one = inkOf(style, PW, PH), size = Math.max(8, Math.round(style.size * Math.max(0.3, Math.min(3, one.w > 0 ? (f.text.length < 2 ? (g.h * PW) / one.h : (g.w * PW) / one.w) : 1)))); style.size = size; const ink = inkOf(style, PW, PH), C = Math.cos(g.a), S = Math.sin(g.a); return { ...f, x: g.x - (ink.dx * C - ink.dy * S) / PW, y: (g.y * PW - (ink.dx * S + ink.dy * C)) / PH, w: g.w, h: (g.h * PW) / PH, rot: +((g.a * 180) / Math.PI).toFixed(1), style: { ...f.style, size } }; };
    texts = texts.map((f) => {
      if (gone.has(f) || f.path || f.text.includes('\n') || !latin(f)) return f; const g = came.filter((g, k) => !fresh.includes(g) && hits[k].some((o) => o.f === f) && plain(g.text) === plain(f.text) && Math.abs(g.from - f.start) < 0.4).sort((a, b) => b.conf - a.conf)[0]; if (!g) return f;
      const w = (g.w / f.w), h = (g.h * PW) / PH / f.h; const late = g.from - f.start > 0.25, long = f.end - g.to > 0.4 && g.to - g.from > 0.15 && g.to < this.times[this.times.length - 1] - 0.25 && !this.all.some((b) => b.t > g.to && b.t < f.end && gap(b.tint, g.tint) < 60 && b.shapes.some((s) => Math.abs((s.x0 + s.x1) / 2 + b.x0 - g.x * b.W) < (g.w * b.W) / 2 && Math.abs((s.y0 + s.y1) / 2 + b.y0 - g.y * b.W) < (g.h * b.W) / 2)) /* it only flickers */; const short = g.to - f.end > 0.3 && !texts.some((o) => o !== f && o.start > f.end - 0.15 && o.start < g.to && Math.abs(o.x - g.x) < (o.w + g.w) * 0.35 && Math.abs((o.y * PH) / PW - g.y) < ((o.h * PH) / PW + g.h) * 0.35);
      if (late || long || short) { f = { ...f, ...(late ? { start: +(g.from - 0.03).toFixed(3), animIn: '' } : {}), ...(long || short ? { end: +(g.to + 0.05).toFixed(3), animOut: '' } : {}) }; say(`${f.text} is there ${f.start}-${f.end}`); }
      if (w > 0.9 && w < 1.11 && h > 0.88 && h < 1.14) return f; say(`${f.start.toFixed(2)} ${f.text}: ${w.toFixed(2)} times as wide, ${h.toFixed(2)} as high`); return put(f, g);
    });
    // A doubtful word for which nothing came is none.
    const cuts = this.all; texts = texts.filter((f) => { if (f.confidence > 0.8 || !latin(f) || f.text.includes('\n') || f.h * PH < PW * 0.045 || [-0.15, 0.1, 0.25].some((d) => !this.times.some((t) => Math.abs(t - f.start - d) < 0.11))) return true; const x = f.x, y = (f.y * PH) / PW; const some = cuts.some((b) => Math.abs(b.t - f.start) < 0.4 && b.shapes.some((s) => Math.abs((s.x0 + s.x1) / 2 + b.x0 - x * b.W) < (f.w * b.W) / 2 && Math.abs((s.y0 + s.y1) / 2 + b.y0 - y * b.W) < (f.h * b.W * PH) / PW / 2)); if (!some) say(`${f.text} never came`); return some; });
    if (!fresh.length) return once(texts);
    // Of a text that goes, the words that nothing new stands for remain.
    const left = texts.flatMap((f): FoundText[] => { if (!gone.has(f)) return [f]; const own = ones.filter((o) => o.f === f), keep = own.filter((o) => !came.some((g) => over(g, o.p) > 0.4 && Math.abs(g.from - f.start) < 1.5)); if (!keep.length || f.text.includes('\n')) return keep.length > own.length / 2 ? [f] : []; return keep.filter((o) => words.known(o.p.text) > 0.9 && plain(o.p.text).length > 1).map((o) => ({ ...f, text: o.p.text, x: o.p.cx, y: (o.p.cy * PW) / PH, w: o.p.w, style: { ...f.style, text: o.p.text } })); });
    for (const g of [...came].filter((g, k) => fresh.includes(g) || (right(g, k) && hits[k].filter((o) => plain(o.p.text) === plain(g.text) || plain(o.f.text) === plain(g.text)).every((o) => gone.has(o.f))))) {
      const style = { ...DEFAULT_TEXT, font: 'Geist', weight: 500, italic: false, text: g.text, stroke: 0, shadow: 0, bgOn: false, color: hex(...g.tint), size: 100 }, one = inkOf(style, PW, PH); style.size = Math.max(8, Math.round(100 * Math.min(4, one.w > 0 ? (g.w * PW) / one.w : 1))); const ink = inkOf(style, PW, PH), C = Math.cos(g.a), S = Math.sin(g.a);
      left.push({ text: g.text, start: +Math.max(0, g.from - 0.03).toFixed(3), end: +(g.to + 0.05).toFixed(3), x: g.x - (ink.dx * C - ink.dy * S) / PW, y: (g.y * PW - (ink.dx * S + ink.dy * C)) / PH, w: g.w, h: (g.h * PW) / PH, rot: +((g.a * 180) / Math.PI).toFixed(1), style, animIn: '', animInDur: 0.5, animOut: '', animOutDur: 0.5, animLoop: '', confidence: +Math.min(0.95, g.conf).toFixed(2) });
    }
    return once(left).sort((a, b) => a.start - b.start || a.y - b.y);
  }
}
