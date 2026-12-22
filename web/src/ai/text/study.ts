// Finds every text on a video, reads it, and describes it in the terms of our own text clips.
// How: frames six times a second are kept small; a net marks lines of writing on some of them; the same line is followed from
// frame to frame; its letters are cut out over several moments, read, and matched with our fonts, colours and moves.
import { allFonts } from '../../engine/fonts.ts';
import { Detector, type Line } from './detect.ts';
import { FILES, fetchFile, runtimeOf } from './files.ts';
import { type Look, lookOf } from './look.ts';
import { type Clip, DEFAULT_TEXT, type TextStyle } from '../../core/model.ts';
import { MAP, Mover, type Seen as Shown, clipOf, seenIn } from './moves.ts';
import { type Box, type Frame, type Patch, cut, frameOf, hex, median } from './pixels.ts';
import { Reader, type Reading, inkBox } from './read.ts';
import { type FontFit, fontsOf, inkOf, slantOf, styleOf } from './style.ts';
import type { FoundText, Picture, TextOptions } from './types.ts';

const RATE = 6, KEEP = 150; // frames a second, frames kept
const ROWS = 56, PAD = 31; // letters in a cut-out, and the room around them

export interface Track { hits: { i: number; b: Line }[]; box: Box; from: number; to: number; ref: number }
/** One line of one text, understood. */
export interface Seen { track: Track; look: Look; read: Reading; font: FontFit; px: number; start: number; end: number; ink: { cx: number; cy: number; w: number; h: number }; base: number; early: number } // px: frame pixels for each mask pixel; ink in frame pixels along the line; base: baseline across the line; early: first sign of it

export class TextStudy {
  private frames: Frame[] = []; private gap = 1 / RATE; private next = 0; private ready: Promise<[Awaited<ReturnType<typeof runtimeOf>>, Detector, void]>;
  constructor(private o: TextOptions) {
    this.ready = (async () => { const ort = await runtimeOf(o.base); return [ort, await Detector.open(ort, await fetchFile(o.base, FILES.finder)), await allFonts(o.base)] as [never, Detector, void]; })();
    this.ready.catch(() => {});
  }
  /** Whether a frame at this moment is of use. */
  wants(t: number) { return t >= this.next - 1e-3; }
  push(frame: Picture, t: number) {
    if (!this.wants(t)) return;
    this.frames.push(frameOf(frame, t)); this.next = t + this.gap;
    // Long videos: every second frame goes, and new ones come half as often. Missing moments are asked for again later.
    if (this.frames.length > KEEP) { this.frames = this.frames.filter((_, i) => i % 2 === 0); this.gap *= 2; }
  }

  async finish(progress: (v: number) => void = () => {}, cancelled: () => boolean = () => false): Promise<FoundText[]> {
    const [ort, det] = await this.ready, F = this.frames, log = this.o.log ?? (() => {}), stop = () => { if (cancelled()) throw new Error('cancelled'); }, t0 = performance.now();
    if (!F.length) return [];
    const reader = new Reader(ort, this.o.base, this.o.languages ?? ['kn']);
    try {
      const every = Math.max(1, Math.round(0.34 / this.gap)), found = new Map<number, Line[]>();
      for (let i = 0; i < F.length; i += every) { stop(); found.set(i, await det.find(F[i])); progress((i / F.length) * 0.4); }
      log('found', { ms: performance.now() - t0, looks: found.size });
      const tracks = follow(F, found);
      log('tracks', tracks.map((t) => [F[t.from].t, F[t.to].t, t.hits.length, Math.round(t.box.cx), Math.round(t.box.cy), Math.round(t.box.w), Math.round(t.box.h)].map((x) => +x.toFixed(2)).join(' ')));
      const seen: Seen[] = [];
      for (const [k, t] of tracks.entries()) { stop(); const s = await this.understand(t, reader); if (s) seen.push(s); progress(0.4 + ((k + 1) / tracks.length) * 0.3); }
      log('lines', seen.map((s) => [s.read.text, s.read.conf.toFixed(2), s.font.font, s.font.weight, s.font.fit.toFixed(2), s.look.score.toFixed(2)].join(' | ')));
      const blocks = this.blocks(tidy(seen)), out: FoundText[] = [];
      for (const [k, b] of blocks.entries()) { stop(); out.push(await this.finishText(b, blocks)); progress(0.7 + ((k + 1) / blocks.length) * 0.3); }
      log('done', { ms: performance.now() - t0 });
      progress(1);
      return out.sort((a, b) => a.start - b.start || a.y - b.y);
    } finally { det.close(); await reader.close(); this.frames = []; }
  }

  private big = new Map<string, Frame>();
  private async frameAt(t: number, width: number): Promise<Frame | null> {
    const key = `${t.toFixed(3)}|${width}`, had = this.big.get(key); if (had) return had;
    const p = await this.o.more?.(t, width); if (!p) return null;
    const f = frameOf(p, t); this.big.set(key, f); if (this.big.size > 6) this.big.delete(this.big.keys().next().value!);
    return f;
  }

  /** Letters, words, font and colours of one tracked line. */
  private async understand(t: Track, reader: Reader): Promise<Seen | null> {
    const F = this.frames, W = F[0].w, wide = Math.max(...t.hits.map((h) => h.b.w)), full = t.hits.filter((h) => h.b.w > wide * 0.93), ref = full[full.length >> 1], box: Box = { ...ref.b };
    // Several moments spread over the time it stands, sharper frames when the letters are small.
    const at = [...new Set([0, 0.25, 0.5, 0.75, 1].map((k) => full[Math.round(k * (full.length - 1))].i))].slice(0, 5), need = box.h < 44 ? Math.min(1080, Math.ceil((W * 50) / box.h / 120) * 120) : W;
    const outer = 1 + (2 * PAD) / ROWS, h = ROWS + 2 * PAD, k = ROWS / box.h, w = Math.min(1100, Math.round(box.w * k) + 2 * PAD), b: Box = { ...box, w: w / k, h: box.h * outer }, ps: Patch[] = [];
    const base = cut(F[ref.i], b, w, h, false);
    for (const i of at) {
      if (i !== ref.i && likeness(base, cut(F[i], b, w, h, false)) < 0.6) continue;
      const f = need > W * 1.15 ? (await this.frameAt(F[i].t, need)) ?? F[i] : F[i], s = f.w / W, p = cut(f, { cx: b.cx * s, cy: b.cy * s, w: b.w * s, h: b.h * s, a: b.a }, w, h);
      if (i === ref.i) ps.unshift(p); else ps.push(p);
    }
    const looks = lookOf(ps, PAD); let best: { look: Look; read: Reading; font: FontFit; v: number } | null = null;
    for (const look of looks.slice(0, 2)) {
      const read = await reader.line(look, ps[0], PAD); if (!read.text) continue;
      const font = fontsOf(read.text, look, read.script, slantOf(look))[0]; if (!font) continue;
      const v = read.conf + font.fit + look.score * 0.3; if (!best || v > best.v) best = { look, read, font, v };
      if (read.conf > 0.93 && font.fit > 0.6) break;
    }
    if (!best) return null;
    const { look, read, font } = best, ib = inkBox(look.solid, look.w, look.h, 0.5) ?? [PAD, PAD, w - PAD, h - PAD], c = Math.cos(b.a), s = Math.sin(b.a), dx = ((ib[0] + ib[2]) / 2 - w / 2) / k, dy = ((ib[1] + ib[3]) / 2 - h / 2) / k;
    return { track: t, look, read, font, px: 1 / k, start: F[t.from].t, end: F[t.to].t + this.gap / 2, ink: { cx: b.cx + dx * c - dy * s, cy: b.cy + dx * s + dy * c, w: (ib[2] - ib[0]) / k, h: (ib[3] - ib[1]) / k }, base: (font.base - h / 2) / k, early: F[t.from].t };
  }

  /** Lines that stand under each other in the same look, for the same time, are one text. */
  private blocks(ls: Seen[]): Seen[][] {
    const out: Seen[][] = [], left = new Set([...ls].sort((a, b) => a.ink.cy - b.ink.cy)), near = (a: Seen, b: Seen) => {
      const ea = a.font.em * a.px, eb = b.font.em * b.px, down = across(b) - across(a);
      if (Math.abs(a.start - b.start) > 0.36 || Math.abs(a.end - b.end) > 0.36 || Math.abs(a.track.box.a - b.track.box.a) > 0.05 || Math.abs(Math.log(ea / eb)) > 0.13 || down < ea * 0.75 || down > ea * 2.1) return false;
      if (gapOf(a.look.fill, b.look.fill) > 45 || !!a.look.edge !== !!b.look.edge || !!a.look.box !== !!b.look.box || (a.font.font !== b.font.font && Math.max(...[a, b].map((q) => q.font.fit)) > 0.86 && Math.min(...[a, b].map((q) => q.font.fit)) > 0.75) || a.read.script !== b.read.script) return false;
      const A = side(a), B = side(b), tol = ea * 0.35; return Math.abs(A[0] - B[0]) < tol || Math.abs(A[1] - B[1]) < tol || Math.abs(A[0] + A[1] - B[0] - B[1]) < tol * 2;
    };
    while (left.size) { const g = [left.values().next().value!]; left.delete(g[0]); for (let go = true; go;) { go = false; for (const s of left) if (near(g[g.length - 1], s)) { g.push(s); left.delete(s); go = true; break; } } out.push(g); }
    return out;
  }

  /** One text clip out of the lines of a block, with its first and last moment and its moves. */
  private async finishText(ls: Seen[], all: Seen[][]): Promise<FoundText> {
    const F = this.frames, f0 = F[0], PW = this.o.width ?? 1080, PH = this.o.height ?? Math.round((PW * f0.h) / f0.w), up = PW / f0.w, a = ls.reduce((p, q) => (q.font.fit * q.read.text.length > p.font.fit * p.read.text.length ? q : p)), text = ls.map((l) => l.read.text).join('\n');
    const letters = text.replace(/[^\p{L}]/gu, ''), upper = a.read.script === 'latin' && letters.length > 1 && letters === letters.toUpperCase(), style: TextStyle = { ...DEFAULT_TEXT, ...styleOf(a.look, a.font, 1, upper), text };
    const em = median(ls.map((l) => l.font.em * l.px)) * up; style.size = Math.max(8, Math.round(em)); style.spacing = +median(ls.map((l) => l.font.spacing)).toFixed(3);
    if (ls.length > 1) {
      style.lineHeight = +Math.max(0.7, Math.min(2.6, ((across(ls[ls.length - 1]) - across(ls[0])) * up) / (ls.length - 1) / em)).toFixed(2);
      const e = [0, 1].map((i) => { const v = ls.map((l) => side(l)[i]); return Math.max(...v) - Math.min(...v); }), m = ls.map((l) => side(l)[0] + side(l)[1]), mid = (Math.max(...m) - Math.min(...m)) / 2, best = Math.min(mid, e[0], e[1]);
      style.align = best === mid ? 'center' : best === e[0] ? 'left' : 'right';
    } else if (a.read.script !== 'latin' && !a.look.box) style.lineHeight = 1.35;
    // Middle of all ink along and across the writing, then back to the middle of the clip.
    const ang = a.track.box.a, c = Math.cos(ang), s = Math.sin(ang), xs = ls.flatMap((l) => side(l)), ys = ls.flatMap((l) => { const v = -l.ink.cx * s + l.ink.cy * c; return [v - l.ink.h / 2, v + l.ink.h / 2]; }), u = (Math.min(...xs) + Math.max(...xs)) / 2, v = (Math.min(...ys) + Math.max(...ys)) / 2, ink = inkOf(style, PW, PH);
    const cx = (u * c - v * s) * up - (ink.dx * c - ink.dy * s), cy = (u * s + v * c) * up - (ink.dx * s + ink.dy * c);
    let base: Clip = clipOf(style, { start: a.start, dur: Math.max(0.1, a.end - a.start), x: cx / PW - 0.5, y: cy / PH - 0.5, rotation: +((ang * 180) / Math.PI).toFixed(1), animInDur: 0.5, animOutDur: 0.5 });
    const got = await this.moves(base, ls, all, PW, PH); base = got.clip;
    if (Math.abs(base.scale - 1) > 0.005) { base.text = { ...style, size: Math.max(8, Math.round(style.size * base.scale)) }; }
    const conf = ls.reduce((q, l) => q + l.read.conf * l.read.text.length, 0) / Math.max(1, ls.reduce((q, l) => q + l.read.text.length, 0)), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    return { text, start: +base.start.toFixed(3), end: +(base.start + base.dur).toFixed(3), x: base.x + 0.5, y: base.y + 0.5, w: (w * up) / PW, h: (h * up) / PH, rot: base.rotation, style: base.text!, animIn: base.animIn, animInDur: base.animInDur, animOut: base.animOut, animOutDur: base.animOutDur, animLoop: base.animLoop, confidence: +conf.toFixed(2), ...(conf < 0.8 ? { note: 'Some letters are a guess. Check the words.' } : {}) };
  }

  /** Watches the text closely around its first and last moment, and loosely in between. */
  private async moves(base: Clip, ls: Seen[], all: Seen[][], PW: number, PH: number): Promise<{ clip: Clip }> {
    const F = this.frames, W = F[0].w, a = ls[0], look = a.look, H = Math.round((MAP * F[0].h) / W), m = new Mover(PW, PH, H), ink = { colours: look.hollow ? [look.edge!] : look.fill2 ? [look.fill, look.fill2, mix(look.fill, look.fill2)] : [look.fill], tall: Math.min(0.2, a.track.box.h / W) };
    const memo = new Map<number, Shown>(), map = (i: number) => { let q = memo.get(i); if (!q) memo.set(i, (q = seenIn(F[i], ink))); return q; };
    const from = Math.min(...ls.map((l) => l.track.from)), to = Math.max(...ls.map((l) => l.track.to)), ref = a.track.ref, last = F.length - 1;
    const mids = [...new Set(Array.from({ length: 7 }, (_, k) => Math.round(from + ((to - from) * (k + 1)) / 8)))].filter((i) => i >= from && i <= to), rest = m.rest(base, mids.map(map));
    // Other words in the same place before and after: their time is not ours.
    const others = all.filter((b) => b !== ls).flat().filter((l) => Math.abs(l.ink.cy - a.ink.cy) < (l.ink.h + a.ink.h) * 0.45 && Math.abs(l.ink.cx - a.ink.cx) < (l.ink.w + a.ink.w) / 2);
    const floor = Math.max(0, ...others.filter((l) => l.track.to <= from).map((l) => l.track.to)), ceil = Math.min(last, ...others.filter((l) => l.track.from >= to).map((l) => l.track.from));
    const off = (i: number) => m.rest(base, [map(i)]), early = Math.min(...ls.map((l) => l.early));
    let i1 = from; while (i1 < Math.min(ref, from + 8) && off(i1) > rest + 0.12) i1++;
    let i0 = Math.max(floor, from - 1); while (i0 > floor && i0 > i1 - 10 && (F[i0].t > early - 0.2 || off(i0) < off(i0 - 1) - 0.06)) i0--;
    let j1 = to; while (j1 > Math.max(ref, to - 8) && off(j1) > rest + 0.12) j1--;
    let j0 = Math.min(ceil, to + 1); while (j0 < ceil && j0 < j1 + 10 && off(j0) < off(j0 + 1) - 0.06) j0++;
    const dense = async (t0: number, t1: number) => { const o: Shown[] = []; for (let t = Math.max(0, t0); t <= t1 + 1e-3; t += 1 / 30) { const f = await this.frameAt(t, W); if (f) o.push(seenIn(f, ink)); } return o; };
    const end = this.o.duration || F[last].t, A = this.o.more ? await dense(F[i0].t, F[Math.min(last, i1 + 1)].t) : Array.from({ length: i1 + 2 - i0 }, (_, k) => map(Math.min(last, i0 + k)));
    const clip: Clip = { ...base }; let stop = clip.start + clip.dur;
    if (i0 === 0 && off(0) < rest + 0.15) clip.start = 0; else { const e = m.edge(base, A, false, rest); clip.start = Math.max(0, e.edge); clip.animIn = e.id; clip.animInDur = e.dur; }
    if (j1 >= last || (j0 === last && off(last) < rest + 0.15)) stop = end; else {
      const B = this.o.more ? await dense(F[Math.max(0, j1 - 1)].t, F[j0].t) : Array.from({ length: j0 - j1 + 2 }, (_, k) => map(Math.max(0, j1 - 1 + k)));
      const e = m.edge(base, B, true, rest); stop = Math.min(end, e.edge); clip.animOut = e.id; clip.animOutDur = e.dur;
    }
    clip.dur = Math.max(0.05, stop - clip.start); clip.animInDur = Math.min(clip.animInDur, clip.dur); clip.animOutDur = Math.min(clip.animOutDur, clip.dur);
    // The time in between, away from both ends.
    const t0 = clip.start + (clip.animIn ? clip.animInDur : 0), t1 = stop - (clip.animOut ? clip.animOutDur : 0), mid = F.map((f, i) => ({ i, t: f.t })).filter((q) => q.t > t0 + 0.02 && q.t < t1 - 0.02);
    if (mid.length > 3) { const use = Array.from({ length: Math.min(14, mid.length) }, (_, k) => mid[Math.round((k * (mid.length - 1)) / Math.max(1, Math.min(14, mid.length) - 1))].i), r = m.loop({ ...clip, animIn: '', animOut: '' }, use.map(map), F[ref].t); if (r.id) Object.assign(clip, { animLoop: r.id, scale: r.clip.scale, x: r.clip.x, y: r.clip.y, rotation: r.clip.rotation }); }
    void hex; return { clip };
  }
}

const across = (l: Seen) => -l.ink.cx * Math.sin(l.track.box.a) + l.track.box.cy * Math.cos(l.track.box.a) + (l.ink.cx - l.track.box.cx) * Math.sin(l.track.box.a) + l.base;
/** Left and right end of the ink along the writing. */
const side = (l: Seen): [number, number] => { const u = l.ink.cx * Math.cos(l.track.box.a) + l.ink.cy * Math.sin(l.track.box.a); return [u - l.ink.w / 2, u + l.ink.w / 2]; };
const gapOf = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * 1.5, (a[2] - b[2]) * 1.5);
const mix = (a: [number, number, number], b: [number, number, number]): [number, number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
/** Share of the shorter word's letters that appear in the same order in the other one. */
const kin = (a: string, b: string) => { const p = plain(a), q = plain(b); if (!p || !q) return 0; let r = new Uint16Array(q.length + 1); for (const x of p) { const n = new Uint16Array(q.length + 1); for (let j = 0; j < q.length; j++) n[j + 1] = x === q[j] ? r[j] + 1 : Math.max(r[j + 1], n[j]); r = n; } return r[q.length] / Math.min(p.length, q.length); };

/** Throws out what is not writing, and joins half-finished sightings of a line (while it flies in or is typed) with the finished one. */
const tidy = (ls: Seen[]): Seen[] => {
  const worth = (s: Seen) => s.read.conf * s.font.fit * Math.min(1, s.look.score * 1.5) * Math.min(1, 0.4 + s.track.hits.length * 0.3), gone = new Set<Seen>(), by = [...ls].sort((a, b) => worth(b) * plain(b.read.text).length - worth(a) * plain(a.read.text).length);
  for (const [k, s] of by.entries()) {
    if (gone.has(s)) continue;
    for (const o of by.slice(k + 1)) {
      if (gone.has(o)) continue;
      const before = s.start - o.end, after = o.start - s.end, close = Math.max(before, after) < 0.4, inRow = Math.abs(o.ink.cy - s.ink.cy) < Math.max(s.ink.h, o.ink.h) * 0.8 && Math.abs(o.ink.cx - s.ink.cx) < (s.ink.w + o.ink.w) / 2;
      if (!close) continue;
      const k2 = kin(o.read.text, s.read.text), short = o.track.hits.length <= 2, whole = plain(o.read.text) === plain(s.read.text), sizes = Math.abs(Math.log((o.font.em * o.px) / (s.font.em * s.px)));
      if (whole && inRow && sizes < 0.06 && gapOf(o.look.fill, s.look.fill) < 40 && (o.font.font === s.font.font || Math.abs(o.font.fit - s.font.fit) < 0.12)) { s.track = { ...s.track, from: Math.min(s.track.from, o.track.from), to: Math.max(s.track.to, o.track.to), hits: [...s.track.hits, ...o.track.hits] }; s.start = Math.min(s.start, o.start); s.end = Math.max(s.end, o.end); gone.add(o); continue; }
      // Part of the same words, or a poor reading of something in the same place just before or after.
      const lap = Math.min(s.end, o.end) - Math.max(s.start, o.start) > 0.2;
      if (!lap && short && (k2 > 0.75 && plain(o.read.text).length < plain(s.read.text).length + 2 && (inRow || !whole || short) || (inRow && worth(o) < 0.3))) { if (before > -0.35) s.early = Math.min(s.early, o.start); gone.add(o); }
    }
  }
  return ls.filter((s) => !gone.has(s) && (worth(s) > 0.3 || (worth(s) > 0.16 && s.track.hits.length > 2 && s.read.text.length > 2)) && plain(s.read.text).length > 0);
};

/** How alike the edges of two cut-outs are, from -1 to 1, whatever colour lies behind the letters. Tries small shifts. */
export const likeness = (a: Patch, b: Patch, reach = 2, from = 0, to = 1): number => {
  const { w, h } = a, A = a.d, B = b.d; let best = -1;
  for (let sy = -reach; sy <= reach; sy++) for (let sx = -reach; sx <= reach; sx++) {
    let ab = 0, aa = 0, bb = 0; const x0 = Math.max(1, 1 - sx, Math.floor(from * w)), x1 = Math.min(w - 1, w - 1 - sx, Math.ceil(to * w)), y0 = Math.max(1, 1 - sy), y1 = Math.min(h - 1, h - 1 - sy);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * w + x, j = (y + sy) * w + x + sx, p = A[i + 1] - A[i - 1], q = A[i + w] - A[i - w], r = B[j + 1] - B[j - 1], s = B[j + w] - B[j - w];
      ab += p * r + q * s; aa += p * p + q * q; bb += r * r + s * s;
    }
    const v = ab / Math.sqrt(aa * bb + 1e-6); if (v > best) best = v;
  }
  return best;
};
/** The two frames' content under one box, small enough to compare quickly. */
const same = (a: Frame, b: Frame, x: Box, y: Box = x) => { const h = 20, w = Math.max(12, Math.min(200, Math.round((x.w / x.h) * h))); return likeness(cut(a, x, w, h, false), cut(b, { ...x, cx: y.cx, cy: y.cy }, w, h, false)); };

/** Joins the boxes of single frames into lines that stay. */
const follow = (F: Frame[], found: Map<number, Line[]>): Track[] => {
  const tracks: { hits: { i: number; b: Line }[] }[] = [], order = [...found.keys()].sort((a, b) => a - b), step = order.length > 1 ? order[1] - order[0] : 1;
  for (const i of order) {
    const pairs: { t: (typeof tracks)[number]; b: Line; v: number }[] = [];
    for (const b of found.get(i)!) for (const t of tracks) {
      const l = t.hits[t.hits.length - 1], q = l.b;
      if (l.i === i || i - l.i > step * 2 || Math.abs(q.a - b.a) > 0.14 || Math.abs(q.cy - b.cy) > Math.min(q.h, b.h) * 0.7 || Math.max(q.h, b.h) > Math.min(q.h, b.h) * 1.7) continue;
      const lap = Math.min(q.cx + q.w / 2, b.cx + b.w / 2) - Math.max(q.cx - q.w / 2, b.cx - b.w / 2); if (lap < Math.min(q.w, b.w) * 0.6) continue;
      const thin = q.w < b.w ? q : b, alike = Math.abs(q.w - b.w) < Math.min(q.w, b.w) * 0.25 ? Math.max(same(F[l.i], F[i], q, b), same(F[l.i], F[i], thin)) : same(F[l.i], F[i], thin);
      if (alike > 0.45) pairs.push({ t, b, v: alike });
    }
    const used = new Set<unknown>();
    for (const p of pairs.sort((a, b) => b.v - a.v)) if (!used.has(p.t) && !used.has(p.b)) { used.add(p.t); used.add(p.b); p.t.hits.push({ i, b: p.b }); }
    for (const b of found.get(i)!) if (!used.has(b)) tracks.push({ hits: [{ i, b }] });
  }
  return tracks.map(({ hits }) => {
    const wide = Math.max(...hits.map((h) => h.b.w)), full = hits.filter((h) => h.b.w > wide * 0.93), ref = full[full.length >> 1]; let from = hits[0].i, to = hits[hits.length - 1].i;
    while (from > 0 && same(F[full[0].i], F[from - 1], full[0].b) > 0.5) from--;
    while (to < F.length - 1 && same(F[full[full.length - 1].i], F[to + 1], full[full.length - 1].b) > 0.5) to++;
    return { hits, box: ref.b, ref: ref.i, from, to };
  });
};
