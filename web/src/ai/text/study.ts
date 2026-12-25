// Finds every text on a video, reads it, and describes it in the terms of our own text clips.
// How: frames six times a second are kept small; a net marks lines of writing on some of them; the same line is followed from
// frame to frame; its letters are cut out over several moments, read, and matched with our fonts, colours and moves.
import { tidy as settle, unlike, stitch } from './tidy.ts';
import { allFonts } from '../../engine/fonts.ts';
import type { Line } from './detect.ts';
import { type Look, type Yuv, dimOf, inkIn, lookOf, plainLook, truest } from './look.ts';
import { layoutText } from '../../engine/text.ts';
import { type Clip, DEFAULT_TEXT, type TextStyle } from '../../core/model.ts';
import { type Ink, MAP, Mover, type Seen as Shown, clipOf, seenIn } from './moves.ts';
import { Lexicon } from './lexicon.ts';
import { Arrivals } from './arrive.ts';
import { type Nets, helpers, openNets } from './nets.ts';
import { type Box, type Crop, type Frame, type Patch, cropOf, cut, distance, frameOf, hex, inkBox, median, yuvOf } from './pixels.ts';
import { Reader, type Reading } from './read.ts';
import { type Seen as Seen1, type Spell, inPart, joinWords } from './join.ts';
import { type Glance, type Sight, type Still, glances, spot } from './glance.ts';
import { loneSigns, loneText } from './glyph.ts';
import { type Print, printSpans, readPrint, settlePrint } from './print.ts';
import { EVERY, type FontFit, fontsOf, heftOf, inkOf, matchOf, slantOf, styleOf } from './style.ts';
import { caps, kin, plain, signsOf } from './words.ts';
import type { FoundText, Picture, TextOptions } from './types.ts';

const RATE = 6, KEEP = 150, ROOM = 1e8; // frames a second; frames kept at least, and more while they fit in this many bytes
const ROWS = 56, PAD = 31; // letters in a cut-out, and the room around them

export interface Track { hits: { i: number; b: Line }[]; box: Box; from: number; to: number; ref: number }
/** One line of one text, understood. */
export interface Seen { track: Track; look: Look; read: Reading; font: FontFit; px: number; start: number; end: number; ink: { cx: number; cy: number; w: number; h: number }; base: number; early: number; twins: Look[]; clear: [number, number][]; votes: { text: string; v: number }[]; row?: number; fence?: [number, number] } // px: frame pixels for each mask pixel; ink in frame pixels along the line; base: baseline across the line; early: first sign of it; twins: other looks at the same line; clear: how plainly the letters stand out, by frame; votes: every reading of this line; row: the same for the pieces of a line that was set in several styles; fence: frames in which other words stand in this very place

/** Does the jobs in their order, but begins the next one while the one before it waits for the nets or for frames. */
const inTurn = async (jobs: (() => Promise<void>)[], told: (v: number) => void, many = 2) => {
  let n = 0, done = 0; const one = async () => { while (n < jobs.length) { await jobs[n++](); told(++done / jobs.length); } };
  await Promise.all(Array.from({ length: many }, one));
};

export class TextStudy {
  private frames: Frame[] = []; private gap: number; private next = 0; private ready: Promise<Nets>; private walk: ReturnType<typeof follow> | null = null; private slow = false; private closed = false; private at = 0;
  private lexicon: Promise<Lexicon>; private crops = new Map<string, Crop>(); private strip = new Map<number, Frame>();
  /** What had to be left out, in plain words. */
  notes: string[] = [];
  private ended = false; private wake: (() => void) | null = null;
  constructor(private o: TextOptions) {
    this.came = new Arrivals(o.log);
    // Words of a third of a second need every sixth of it. Only long videos are looked at less often.
    this.gap = Math.max(1 / RATE, o.duration / KEEP);
    this.ready = Promise.all([openNets(o.base), allFonts(o.base)]).then(([n]) => { if (this.closed) n.close(); return n; });
    this.lexicon = Lexicon.open(o.base).then((l) => l.add(o.own ?? [])); this.lexicon.catch(() => {});
    this.ready.catch(() => {});
  }
  /** The words of the language, with the person's own among them. */
  words() { return this.lexicon; }
  /** Whether a frame at this moment is of use. */
  wants(t: number) { return t >= this.next - 1e-3; }
  push(frame: Picture, t: number) {
    if (!this.wants(t)) return;
    this.frames.push(frameOf(frame, t)); if (this.frames.length === 1) this.gap = Math.max(1 / RATE, this.o.duration / Math.max(KEEP, Math.min(280, ROOM / (frame.width * frame.height * 1.5))));
    this.next = t + this.gap; this.wake?.();
    // The search follows the video while it is still being walked through, if it has a worker to itself.
    if (this.frames.length === 1) { const w = this.ready.then((n) => (n.beside ? this.search(n) : null)); w.catch(() => {}); this.early = w; }
  }
  private early: Promise<Awaited<ReturnType<typeof follow>> | null> | null = null;
  /** Lets go of everything, at any time. */
  close() { this.closed = this.ended = true; this.wake?.(); this.ready.then((n) => n.close(), () => {}); this.frames = []; this.crops.clear(); this.strip.clear(); }
  private search(nets: Nets) {
    const F = this.frames; let side = this.o.side ?? F[0].w, wholes = 0; // the first looks include the time the net needs to get going
    return (this.walk ??= follow(F, async (i) => { while (F.length <= i && !this.ended) await new Promise<void>((r) => { this.wake = r; }); if (this.closed) throw new Error('cancelled'); return F.length > i; }, async (f, y0, y1, whole, light) => {
      const { lines, ms } = await nets.find(f, Math.min(side, whole ? 9999 : f.w * (light ? 0.67 : this.slow ? 0.67 : 0.8)), y0, y1);
      // A slow device looks at smaller pictures: very small letters may be missed there, but it is done in a third of the time.
      if (whole && ++wholes > 2 && !this.o.side && !this.slow && ms > 800) { this.slow = true; side = Math.round(f.w * 0.8); } if (light) for (const l of lines) l.rough = true; return lines;
    }, () => this.slow, (i) => { this.at = i; this.told?.(); }));
  }
  private told: (() => void) | null = null;

  async finish(tell: (v: number) => void = () => {}, cancelled: () => boolean = () => false): Promise<FoundText[]> {
    const progress = (v: number) => tell(v * 0.62); // the second reading, picture by picture, has the rest
    const F = this.frames, log = this.o.log ?? (() => {}), stop = () => { if (cancelled()) throw new Error('cancelled'); }, t0 = performance.now();
    this.ended = true; this.wake?.(); if (!F.length) { this.close(); return []; }
    Mover.note = this.o.log ? (x) => log('edge', x) : null;
    const [nets, words] = await Promise.all([this.ready, this.lexicon]), pair = helpers(nets, this.o.base), reader = new Reader(pair, words, this.o.languages ?? ['kn']);
    this.dict = words;
    try {
      const from = this.at; this.told = () => { progress(((this.at - from) / Math.max(1, F.length - from)) * 0.3); if (cancelled()) this.close(); };
      const { tracks, looks, area } = (await this.early) ?? (await this.search(nets)), slow = this.slow; this.told = null; stop();
      log('found', { ms: Math.round(performance.now() - t0), frames: F.length, looks, area: +area.toFixed(1) });
      log('tracks', tracks.map((t) => [F[t.from].t, F[t.to].t, t.hits.length, Math.round(t.box.cx), Math.round(t.box.cy), Math.round(t.box.w), Math.round(t.box.h)].map((x) => +x.toFixed(2)).join(' ')));
      // Short glimpses right beside a longer line in the same place are that line on its way in or out: no need to read them.
      const long = (t: Track) => t.to - t.from, firsts = new Map<Track, number>(), worth = tracks.filter((t) => {
        if (t.box.h < F[0].w * 0.012 || (t.box.w < F[0].w * 0.03 && t.box.h < F[0].w * 0.04)) return false; // specks
        if (long(t) > 1) return true;
        const m = tracks.find((o) => long(o) > 3 && Math.max(o.from - t.to, t.from - o.to) < 3 && Math.max(o.from - t.to, t.from - o.to) >= -1 && Math.abs(o.box.cy - t.box.cy) < (o.box.h + t.box.h) * 0.5 && Math.abs(o.box.cx - t.box.cx) < (o.box.w + t.box.w) * 0.45);
        if (m && t.from < m.from) firsts.set(m, Math.min(firsts.get(m) ?? 1e9, F[t.from].t)); return !m;
      });
      // The longest lines first: a later or earlier sighting of the same letters in the same place needs no reading of its own.
      const got = new Map<Track, Seen>(), apart: { s: Seen; from: number; to: number; o: (Track & { bare?: boolean })[] }[] = [];
      const read: Seen[] = []; await this.gather(worth.map((t) => ({ t })), (v) => progress(0.3 + v * 0.08)); log('time', { gather: Math.round(performance.now() - t0) });
      // A block of tiny lines is small print. Its longest lines are tried first; when none of them can be read, the others cannot either.
      const small = Math.min(F[0].w, F[0].h) * 0.055, group = new Map<Track, { of: Track[]; seen: number; fine: number }>(); { const t2 = worth.filter((t) => t.box.h < small), next = (a: Track, b: Track) => a.to >= b.from && b.to >= a.from && Math.abs(a.box.cy - b.box.cy) < small * 1.6 && Math.abs(a.box.cx - b.box.cx) < (a.box.w + b.box.w) / 2 + small; for (const a of t2) if (!group.has(a)) { const g = { of: [a], seen: 0, fine: 0 }; group.set(a, g); for (let i = 0; i < g.of.length; i++) for (const b of t2) if (!group.has(b) && next(g.of[i], b)) { group.set(b, g); g.of.push(b); } if (g.of.length < 5) for (const b of g.of) group.delete(b); } }
      const lost = (t: Track) => { const g = group.get(t); return !!g && g.seen > 3 && g.fine < g.seen * 0.5; };
      const order = [...worth].sort((a, b) => b.hits.length - a.hits.length || long(b) - long(a) || b.box.h - a.box.h), begun = new Map<Track, Promise<Seen | null>>(), begin = (t: Track) => { let p = begun.get(t); if (!p) { begun.set(t, (p = this.understand(t, reader, worth))); p.catch(() => {}); } return p; };
      for (let k = 0; k < order.length; k++) {
        stop(); const t = order[k]; if (lost(t)) continue; let s = this.again(t, read);
        // While the nets and the decoder work on this line, the next one is begun. If it turns out to be known, that was for nothing.
        if (!s) { const p = begin(t), next = order.slice(k + 1, k + 4).filter((q) => !lost(q) && !this.again(q, read)); for (const q of next.slice(0, pair.many)) void begin(q); s = await p; }
        begun.delete(t); { const g = group.get(t); if (g) { g.seen++; if (s && s.read.known > 0.8 && s.font.fit > 0.4) g.fine++; } } if (s) { s.early = Math.min(s.early, firsts.get(t) ?? 1e9); read.push(s); got.set(t, s); const o = this.others(s); if (o.length) { apart.push({ s, from: t.from, to: t.to, o }); await this.gather(o.map((q) => ({ t: q })), () => {}, true); order.splice(k + 1, 0, ...o); } }
        progress(0.38 + ((k + 1) / order.length) * 0.27);
      }
      // What was cut off a line and turned out to be no other words was the line itself, half faded or in front of something bright.
      for (const { s, from, to, o } of apart) { let a = -1, z = 1e9; for (const q of o) { const r = got.get(q), other = r && r.read.conf > 0.8 && plain(r.read.text).length > 1 && kin(r.read.text, s.read.text) < 0.6; if (q.to < s.track.from) { if (other || q.bare) a = q.to; else { s.track = { ...s.track, from }; s.start = F[from].t; s.early = Math.min(s.early, s.start); } } else if (other || q.bare) z = q.from; else { s.track = { ...s.track, to }; s.end = F[to].t + this.gap / 2; } } if (a >= 0 || z < 1e9) s.fence = [a, z]; }
      log('time', { read: Math.round(performance.now() - t0), worth: worth.length }); log('all', read.map((s) => [s.start.toFixed(2), s.end.toFixed(2), s.read.text, s.read.conf.toFixed(2), s.font.font, s.font.weight, s.font.fit.toFixed(2), s.look.score.toFixed(2), Math.round(s.track.box.cx), Math.round(s.track.box.cy), Math.round(s.track.box.h)].join(' | ')));
      const was = new Map(read.map((s) => [s.look, s.track.to - s.track.from + 1])); this.harmony(read); this.hold(read); const seen = tidy(read.sort((a, b) => a.track.from - b.track.from), this.o.log ? (x) => log('gone', x) : undefined);
      // Doubtful lines get a second look, at the moments where their letters stood out best; and lines that turned out to stand much longer, at
      // moments spread over all of it, because a picture that rests behind them can pass for an outline or a shadow.
      const again = [...seen.entries()].flatMap(([k, s]) => {
        const plainly = s.clear.filter((c) => c[1] > 0.7), longer = s.track.to - s.track.from + 1 > was.get(s.look)! * 2 && plainly.length > 5 && s.read.conf > 0.85 && (!slow || !!s.look.edge); if ((s.read.conf > 0.9 && (s.read.known > 0.8 || s.font.fit > 0.6 || (s.read.conf > 0.93 && s.track.box.h < F[0].w * 0.045)) && !longer) || s.clear.length < 4 || s.read.conf * s.look.score < 0.15 || (s.read.script === 'latin' && s.read.known < 0.3 && s.read.conf < 0.8 && plain(s.read.text).length < 4)) return [];
        const best = [...s.clear].sort((a, b) => b[1] - a[1]), pick: number[] = longer ? [0.4, 0.05, 0.95, 0.7].map((q) => plainly[Math.round(q * (plainly.length - 1))][0]) : []; for (const [i] of best) if (pick.length < 4 && pick.every((q) => Math.abs(q - i) > 1)) pick.push(i);
        return [{ k, s, longer, t: { ...s.track, ref: pick[0] }, when: pick }];
      });
      await this.gather(again, () => {});
      await inTurn(again.map(({ k, s, longer, t: at, when }) => async () => {
        stop(); const t = await this.understand(at, reader, worth.filter((o) => o.ref !== s.track.ref || o.box !== s.track.box), when), v = (q: Seen) => q.read.conf + q.font.fit + q.read.known * 0.3; if (t && (longer && plain(t.read.text) === plain(s.read.text) ? t.font.fit > s.font.fit - 0.15 : v(t) > v(s) + 0.03)) seen[k] = { ...t, track: s.track, start: s.start, end: s.end, early: s.early, clear: s.clear, votes: [...t.votes, ...s.votes] };
        // What looked like an outline over one picture and is gone over several was the picture.
        else if (t && longer && s.look.edge && !s.look.hollow && !t.look.edge && t.look.score > 0.6 && plain(t.read.text) === plain(s.read.text)) s.look = { ...s.look, edge: t.look.edge, edgeW: t.look.edgeW, fill: t.look.fill, tint: t.look.tint };
      }), (v) => progress(0.65 + v * 0.05), pair.many + 1);
      log('time', { twice: Math.round(performance.now() - t0) }); log('lines', seen.map((s) => [s.read.text, s.read.conf.toFixed(2), s.font.font, s.font.weight, s.font.fit.toFixed(2), s.look.score.toFixed(2)].join(' | ')));
      const blocks = this.blocks(this.legible(seen, order.filter(lost)).flatMap((s) => this.runs(s))), out: FoundText[] = [], whole: { ls: Seen[]; f: FoundText }[] = [];
      const sure = blocks.filter((b) => !b.every((l) => l.read.conf < 0.62 && (l.read.script === 'latin' ? plain(l.read.text).length < 6 : false))); // a few doubtful signs are more likely part of the picture
      // The ends of all texts are looked at in one go through the video, a stretch at a time, because jumping about in it is what costs most.
      const jobs = sure.map((b, k) => ({ k, b, ...this.prepare(b, blocks) })).sort((p, q) => p.spans[0][0] - q.spans[0][0]), room = Math.max(120, 9e7 / (MAP * MAP * (F[0].h / F[0].w) * 1.5));
      log('time', { prepared: Math.round(performance.now() - t0), jobs: jobs.length });
      for (let i = 0; i < jobs.length;) {
        const want = new Set<number>(); let z = i; for (; z < jobs.length && (z === i || want.size < room); z++) for (const [p, q] of jobs[z].spans) for (let n = Math.ceil(p * 30 - 0.01); n <= q * 30 + 0.01; n++) want.add(n);
        for (const n of this.strip.keys()) if (!want.has(n)) this.strip.delete(n);
        if (this.o.more) await this.alone(async () => { for (const n of [...want].sort((p, q) => p - q)) if (!this.strip.has(n)) { stop(); const p = await this.o.more!(n / 30, MAP); if (p) this.strip.set(n, frameOf(p, n / 30)); } });
        for (; i < z; i++) { await new Promise((r) => setTimeout(r)); stop(); const j = jobs[i]; whole[j.k] = { ls: j.b, f: await j.run() }; progress(0.7 + ((i + 1) / jobs.length) * 0.2); }
      }
      this.strip.clear();
      log('time', { moves: Math.round(performance.now() - t0) });
      // A small line that was read but could not be followed belongs to the title it stands right above or below, and has its time.
      for (const { ls: [l, more], f } of whole) if (!more && l.track.hits.length < 4 && (!l.clear.length || f.end - f.start < 0.4)) {
        const near = whole.map((o) => o.f).filter((o) => o !== f && o.h > f.h && Math.abs(o.y - f.y) < (o.h + f.h) * 0.5 + f.h * 2.5 && Math.abs(o.x - f.x) < o.w / 2 && Math.min(o.end, f.end) > Math.max(o.start, f.start) && o.end - o.start > f.end - f.start).sort((p, q) => q.end - q.start - (p.end - p.start))[0];
        if (near) Object.assign(f, { start: near.start, end: near.end, animIn: '', animOut: '', animLoop: '', confidence: Math.min(f.confidence, 0.7), note: 'Its first and last moment are a guess.' });
      }
      for (const [k, { ls, f }] of whole.entries()) { stop(); out.push(...await this.changes(ls, f, blocks.flat())); progress(0.9 + ((k + 1) / whole.length) * 0.1); }
      await this.quick(out, tracks, nets, pair, reader, stop, log, (v) => tell(0.62 + v * 0.38)); log('time', { quick: Math.round(performance.now() - t0) });
      log('done', { ms: performance.now() - t0 });
      tell(1);
      this.kinship(out, whole.flatMap((o) => o.ls)); for (const q of out) { const x = words.polish(q.text); if (x !== q.text) { q.text = x; q.style = { ...q.style, ...('text' in q.style ? { text: x } : {}) }; } } const end = settle(stitch(out, (s) => words.known(s))); if (this.o.log) for (const q of out) if (!end.some((x) => x.text === q.text && Math.abs(x.start - q.start) < 0.3)) log('gone', `settled away: ${q.text}@${q.start}`);
      // Words that lie over each other, touch or are one letter long: each by itself, at the moment it came.
      const tm = performance.now(); const [PW, PH] = this.page(), whole2 = await this.came.mend(end.map((q) => Arrivals.part(q, words)), { find: nets.find, latin: pair.latin }, words, PW, PH, stop).catch((e: Error) => { if (cancelled()) throw e; log('time', String(e)); return end; }); log('time', { mended: Math.round(performance.now() - t0) }); (globalThis as any).TT = { ...((globalThis as any).TT ?? {}), mend: Math.round(performance.now() - tm) }; /*TIMES*/ return whole2;
    } finally { this.close(); pair.close(); this.big.clear(); }
  }

  /**
   * Stretches in which words fly by are read once more, picture by picture. That finds words of a tenth of a second and
   * tells to the picture when each comes and goes. Words that stand calmly are described better by the way above and stay as they are.
   */
  private async quick(out: FoundText[], tracks: Track[], nets: Nets, pair: Pick<Nets, 'latin'>, reader: Reader, stop: () => void, log: (w: string, d?: unknown) => void, tell: (v: number) => void) {
    const F = this.frames, more = this.o.more; if (!more || !F.length) return;
    // Where two or more lines within a second were seen only for a moment.
    const brief = tracks.filter((t) => F[t.to].t - F[t.from].t < 1 && t.box.h > F[0].w * 0.03).map((t) => F[t.from].t).sort((a, b) => a - b), zones: [number, number][] = [];
    for (let i = 1; i < brief.length; i++) if (brief[i] - brief[i - 1] < 1.5) { const a = Math.max(0, brief[i - 1] - 0.6), z = Math.min(this.o.duration, brief[i] + 0.9), l = zones[zones.length - 1]; if (l && a - l[1] < 0.8) l[1] = Math.max(l[1], z); else zones.push([a, z]); }
    // Or where lines come one after the other, at three or more different moments within a second and a half, however long they stay.
    const comes = tracks.filter((t) => t.box.h > F[0].w * 0.03 && t.hits.length > 1).map((t) => F[t.from].t).sort((a, b) => a - b).filter((t, i, l) => !i || t - l[i - 1] > 0.07), busy: [number, number][] = zones.filter((z) => brief.filter((t) => t >= z[0] && t <= z[1]).length > 3);
    for (let i = 2; i < comes.length; i++) if (comes[i] - comes[i - 2] < 1.5) busy.push([Math.max(0, comes[i - 2] - 0.5), Math.min(this.o.duration, comes[i] + 0.5)]);
    const wide: [number, number][] = []; for (const [a, z] of busy.sort((p, q) => p[0] - q[0])) { const l = wide[wide.length - 1]; if (l && a - l[1] < 0.4) l[1] = Math.max(l[1], z); else wide.push([a, z]); }
    // Everywhere else a few looks a second are enough to check the words.
    const calm: [number, number][] = []; for (const t of [...tracks].filter((t) => t.box.h > F[0].w * 0.02 && t.hits.length > 1).sort((a, b) => a.from - b.from)) { const a = F[t.from].t, z = F[t.to].t, l = calm[calm.length - 1]; if (l && a < l[1] + 0.3) l[1] = Math.max(l[1], z); else calm.push([a, z]); }
    const rest = calm.flatMap(([a, z]) => { const o: [number, number][] = []; let from = a; for (const [p, q] of wide) if (q > from && p < z) { if (p - from > 0.3) o.push([from, p]); from = Math.max(from, q); } if (z - from > 0.3) o.push([from, z]); return o; });
    if (!wide.length && !rest.length) return;
    /** One line as it is in the picture, `wide` times as wide as it is, read. */
    const seen = (f: Frame, l: Line, wide: number, most: number) => {
      const h = 48, w = Math.min(most, Math.max(24, Math.round((l.w / l.h) * h * wide))), c = cut(f, l, w, h), k = w * h, x = new Float32Array(k * 3), v = (q: number) => Math.max(-1, Math.min(1, q / 127.5 - 1));
      for (let i = 0; i < k; i++) { const Y = c.d[i], U = c.d[k + i] - 128, V = c.d[2 * k + i] - 128; x[i] = v(Y + 1.772 * U); x[k + i] = v(Y - 0.344 * U - 0.714 * V); x[2 * k + i] = v(Y + 1.402 * V); }
      return pair.latin(x, w);
    };
    const W = Math.round(Math.min(960, Math.sqrt(300000 / (F[0].h / F[0].w))) / 2) * 2, fine = this.slow ? 1 / 8 : 1 / 10, sights: Seen1[] = [], stills: Still[] = [], times: number[] = []; let last: Frame | null = null, was: Seen1[] = [], kept: { l: Line; c: Patch; s: Seen1 }[] = [], print: { t: number; s: Seen1[] } = { t: -1, s: [] }, lone: { s: Seen1; pic: Still; seen: Seen1[] }[] = [];
    const plan = [...wide.map((q) => [...q, fine]), ...rest.map(([a, z]) => [Math.max(0, a - 0.3), Math.min(this.o.duration, z + 0.3), 0.2])].sort((p, q) => p[0] - q[0]).sort((p, q) => p[0] - q[0]).flatMap(([a, z, step]) => { const o: { t: number; step: number }[] = []; for (let n = Math.ceil(a / step); n * step < z; n++) o.push({ t: n * step, step }); return o; }).sort((p, q) => p.t - q.t).filter((q, i, l) => !i || q.t - l[i - 1].t > 0.045 || q.step < l[i - 1].step - 0.01).filter((q, i, l) => i === l.length - 1 || l[i + 1].t - q.t > 0.045);
    const D = this.dict!, cost = new Map<string, number>();
    // The next picture is fetched while this one is being read.
    const fetch = (k: number) => (k < plan.length ? this.alone(async () => { const p = await more(plan[k].t + 0.002, W); return p && frameOf(p, plan[k].t); }) : Promise.resolve(null)); let ahead = fetch(0);
    for (const [k, { t, step }] of plan.entries()) {
      stop(); tell((t / this.o.duration) * 0.9); const f = await ahead; ahead = fetch(k + 1); ahead.catch(() => {}); if (!f) continue; times.push(t); stills.push(half(f)); { const tm = performance.now(); this.came.push(f); const g = globalThis as any; g.TT = { ...(g.TT ?? {}), push: (g.TT?.push ?? 0) + performance.now() - tm }; }
      let d = 0; if (last && last.w === f.w) for (let i = 0; i < f.y.length; i += 37) d += Math.abs(f.y[i] - last.y[i]) > 9 ? 1 : 0; // nothing moved: what was read a moment ago still holds
      if (last && d < f.y.length / 37 * 0.0015) { for (const q of was) sights.push({ ...q, t }); continue; } last = f;
      // The older finder keeps the ends of lines and their words together; the newer one, at a small size, adds single letters and very large words that the older one passes over.
      const over = (p: Line, q: Line) => Math.max(0, Math.min(p.cx + p.w / 2, q.cx + q.w / 2) - Math.max(p.cx - p.w / 2, q.cx - q.w / 2)) * Math.max(0, Math.min(p.cy + p.h / 2, q.cy + q.h / 2) - Math.max(p.cy - p.h / 2, q.cy - q.h / 2));
      const far = (await nets.find(f, f.w * 0.62, 0, f.h, true)).lines.map((l) => ({ ...l, w: l.w + l.h * 0.2 })), tiny = (l: Line) => l.h < f.w * 0.05;
      // Much small print does not change from one moment to the next: then every third picture is enough, and in between it is taken as still there.
      const much = far.filter(tiny).length > 5, still = much && t - print.t < 0.29 && t > print.t ? print.s : null, near = (await nets.find(f, this.slow || still ? f.w * 0.75 : f.w, 0, f.h)).lines.filter((l) => !still || !tiny(l));
      // Where the two do not find the same line, both are read, and the reading with more sure letters in known words is kept.
      const share = (p: Line, q: Line) => over(p, q) / Math.min(p.w * p.h, q.w * q.h), extra = far.filter((q) => !(still && tiny(q)) && !near.some((p) => share(p, q) > 0.75 && Math.min(p.w * p.h, q.w * q.h) > Math.max(p.w * p.h, q.w * q.h) * 0.72)), lines: (Line & { of?: number })[] = near.map((l) => ({ ...l }));
      for (const q of extra) lines.push({ ...q, of: 1 }); was = [];
      const now: typeof kept = [], second = new Set<Seen1>();
      await Promise.all(lines.filter((l) => l.h > f.w * 0.014).map(async (l) => {
        // The same letters in the same place as a moment ago need no second reading.
        const old = kept.find(({ l: o }) => Math.hypot(o.cx - l.cx, o.cy - l.cy) < o.h * 0.12 && Math.abs(o.w - l.w) < o.h * 0.3 && Math.abs(o.h - l.h) < o.h * 0.15), at = { t, x: l.cx / f.w, y: l.cy / f.w, w: (l.w - (l.of ? l.h * 0.2 : 0)) / f.w, h: l.h / f.w, a: l.a };
        if (old) { const c = cut(f, old.l, old.c.w, old.c.h, false), n = c.w * c.h; let e = 0; for (let i = 0; i < n; i += 3) e += Math.abs(c.d[i] - old.c.d[i]); if ((e * 3) / n < 5) { now.push(old); const s = { ...old.s, ...at }; was.push(s); if (l.of) second.add(s); return; } }
        const q = await seen(f, l, l.h < f.w * 0.05 ? 1.3 : 1, 1200); if (!q.text) return; const s = { ...at, text: q.text, conf: q.conf, at: q.at, each: q.each }; was.push(s); if (l.of) second.add(s); if (q.conf > 0.9) now.push({ l, c: cut(f, l, Math.min(300, Math.max(24, Math.round((l.w / l.h) * 24))), 24, false), s });
      }));
      if (second.size) { const worth = (q: Seen1) => { let k = cost.get(q.text); if (k === undefined) cost.set(q.text, (k = plain(q.text).length * (0.4 + 0.6 * D.spell(signsOf(q.text, q.at, q.each, null)).known))); return k * q.conf ** 2; }, box = (q: Seen1) => ({ cx: q.x, cy: q.y, w: q.w, h: q.h }) as Line, left = new Set(was);
        for (const q of second) { if (!left.has(q)) continue; const mine = [q], theirs: Seen1[] = []; for (let more = true; more;) { more = false; for (const o of left) { if (mine.includes(o) || theirs.includes(o)) continue; if ((second.has(o) ? theirs : mine).some((m) => share(box(m), box(o)) > 0.3)) { (second.has(o) ? mine : theirs).push(o); more = true; } } } if (!theirs.length) continue; const sum = (l: Seen1[]) => l.reduce((n, o) => n + worth(o), 0); for (const o of sum(mine) > sum(theirs) * 1.05 ? theirs : mine) left.delete(o); }
        was = was.filter((q) => left.has(q)); }
      // A lone letter or digit, which neither finder sees: it counts once it has stood for three pictures.
      const small = stills[stills.length - 1], before = stills[stills.length - 2], free = (q: Sight) => !was.some((o) => o.conf > 0.6 && Math.abs(o.x - q.x) < (o.w + q.w) * 0.4 && Math.abs(o.y - q.y) < (o.h + q.h) * 0.4);
      lone = lone.flatMap((l) => { const o = spot(l.pic, l.s, small, l.seen[l.seen.length - 1], 0.72); if (!o || !free(o)) return []; const s = { ...l.s, ...o, text: l.s.text, conf: l.s.conf }; l.seen.push(s); if (l.seen.length === 3) sights.push(...l.seen.slice(0, 2)); if (l.seen.length > 2) sights.push(s); return [l]; });
      if (before && small.t - before.t < 0.15) for (const q of loneSigns(before, small, was.filter((o) => o.conf > 0.6).map((o) => ({ cx: o.x, cy: o.y, w: o.w, h: o.h, a: o.a })))) { const said = await seen(f, { cx: q.cx * f.w, cy: q.cy * f.w, w: q.w * f.w, h: q.h * f.w, a: 0, score: 1 }, 1, 200), text = said.conf > 0.75 ? loneText(said.text, q.parts) : ''; if (text) { const s: Seen1 = { t, x: q.cx, y: q.cy, w: q.w, h: q.h, a: 0, text, conf: Math.max(0.9, said.conf), at: [0.5], each: [said.conf] }; lone.push({ s, pic: small, seen: [s] }); } this.o.log?.('lone', [t, q.cx, q.cy, q.h, said.text, said.conf, text]); }
      if (still) was.push(...still.map((q) => ({ ...q, t }))); else print = { t, s: was.filter((q) => q.h < 0.055) }; kept = now; sights.push(...was);
    }
    log('time', { looked: Math.round(performance.now()) });
    const memo = new Map<string, string>(), spell = (s: string) => { let q = memo.get(s); if (q === undefined && s.split(' ').every((w) => w.length < 12 && (w.length < 5 || D.has(w) || /[^a-z.,]/i.test(w)))) memo.set(s, (q = caps(D.polish(s)))); if (q === undefined) { const l = [...s.replace(/(\p{Ll}{2,})[.,](\p{Ll}{2,})/gu, (q, a: string, b: string) => (D.known(a) > 0.99 && D.known(b) > 0.99 ? `${a} ${b}` : q))]; memo.set(s, (q = caps(D.polish(D.spell(signsOf(l.join(''), l.map((_, i) => (i + 0.5) / l.length), l.map(() => 0.9), null)).text)))); } return q; };
    const inside = (t: number) => wide.some(([p, z]) => t >= p && t < z), looks: Print[] = [], sharp = Math.round(Math.min(this.o.width ?? W, Math.sqrt(1.4e6 / (F[0].h / F[0].w))) / 2) * 2;
    // Rows of tiny letters: found and read again in the sharpest picture.
    for (const span of printSpans(sights, fine)) looks.push(...await readPrint(span, fine, async (t) => {
      stop(); const p = await this.alone(() => more(t + 0.002, sharp)); if (!p) return []; const f = frameOf(p, t), { lines } = await nets.find(f, f.w, 0, f.h);
      return Promise.all(lines.filter((l) => l.h > f.w * 0.01 && l.h < f.w * 0.055 && l.w > l.h * 2).map(async (l) => { const said = await Promise.all([1.25, 1.6].map((k) => seen(f, l, k, 2600))); return { at: { t, x: l.cx / f.w, y: l.cy / f.w, w: l.w / f.w, h: l.h / f.w, a: l.a, text: said[1].text, conf: said[1].conf }, said }; }));
    }, (q) => spell(q), (q) => D.known(q), (q) => D.prose(q)));
    const prints = settlePrint(looks);
    // A paragraph is there as long as tiny letters stand in its place, also while they are too faint or too covered to be read.
    for (const p of prints) for (const dir of [-1, 1]) for (let edge = dir < 0 ? p.from : p.to; ;) { const t = edge + dir * (fine * 1.01), here = sights.filter((q) => Math.abs(q.t - t) < fine * 0.75 && q.h < p.pitch * 1.4 && Math.abs(q.x - p.x) < p.w / 2 && Math.abs(q.y - p.y) < p.h / 2); if (here.length < Math.max(2, p.lines.length * 0.4) || t < 0 || t > this.o.duration) break; edge = t; if (dir < 0) p.from = t; else p.to = t; }
    for (let i = prints.length - 1; i >= 0; i--) { const p = prints[i]; if (prints.some((o) => o !== p && Math.min(o.to, p.to) - Math.max(o.from, p.from) > (p.to - p.from) * 0.5 && Math.abs(o.x - p.x) < Math.max(o.w, p.w) * 0.4 && Math.abs(o.y - p.y) < Math.max(o.h, p.h) * 0.5 && kin(o.text, p.text) > 0.45 && D.known(o.text) >= D.known(p.text))) prints.splice(i, 1); } log('time', { sights: sights.length, printed: Math.round(performance.now()) }); log('print', prints.map((p) => `[${p.x.toFixed(2)},${p.y.toFixed(2)} ${p.w.toFixed(2)}x${p.h.toFixed(2)} pitch ${p.pitch.toFixed(3)} n${p.lines.length}] ${p.from.toFixed(2)}-${p.to.toFixed(2)} ${p.text}`));
    const within = (p: Print, t: number, z: number, x: number, y: number, h: number) => Math.min(p.to, z) - Math.max(p.from, t) >= 0 && Math.abs(x - p.x) < p.w / 2 && Math.abs(y - p.y) < p.h / 2 && h < p.pitch * 1.6;
    this.notes = this.notes.filter((q) => { const m = /^Small print at (\d+):(\d+)/.exec(q), t = m ? +m[1] * 60 + +m[2] : -9; return !prints.some((p) => t > p.from - 1.2 && t < p.to); });
    if (prints.length) { for (let i = sights.length - 1; i >= 0; i--) { const q = sights[i]; if (prints.some((p) => within(p, q.t, q.t, q.x, q.y, q.h))) sights.splice(i, 1); } for (let i = out.length - 1; i >= 0; i--) { const a = out[i], n = a.text.split('\n').length, r = F[0].h / F[0].w; if (prints.some((p) => within(p, a.start, a.end, a.x, a.y * r, (a.h * r) / n))) out.splice(i, 1); } }
    const split = new Map<string, Spell>(), cuts = (q: Seen1) => { const key = `${q.text}|${q.at.map((v) => v.toFixed(2)).join()}`; let r = split.get(key); if (!r) { const o = D.spell(signsOf(q.text, q.at, q.each, null)); split.set(key, (r = { text: caps(D.polish(o.text)), spaces: o.spaces })); } return r; };
    log('sights', { sights, times, stills });
    const found = joinWords(sights, times, cuts, (s) => D.known(s), stills, (s, left) => D.whole(s, left)).filter((g) => !prints.some((p) => Math.min(p.to, g.to) - Math.max(p.from, g.from) > (g.to - g.from) * 0.4 && g.best[0].h < p.pitch * 2.4 && Math.abs(g.best[0].x - p.x) < p.w / 2 && Math.abs(g.best[0].y - p.y) < p.h / 2)).filter((g) => !prints.some((p) => p.from < g.to + 0.3 && p.to > g.from - 0.3 && plain(g.text).length > 10 && p.lines.some((l) => kin(l.text, g.text) > 0.75))), high = F[0].h / F[0].w, lap = (a: FoundText, g: Glance) => Math.min(a.end, g.to) - Math.max(a.start, g.from);
    // Where the pictures were a fifth of a second apart, the moment a word comes or goes is looked for in between.
    const shots = new Map<number, Still | null>(stills.map((q) => [q.t, q])), stillAt = async (t: number) => { if (!shots.has(t)) { const p = await this.alone(() => more(t + 0.002, W)); shots.set(t, p ? half(frameOf(p, t)) : null); } return shots.get(t)!; };
    for (const g of found) for (const dir of [-1, 1]) {
      stop(); const e = dir < 0 ? g.sights[0] : g.sights[g.sights.length - 1], i = times.indexOf(e.t), next = times[i + dir], own = shots.get(e.t); if (dir > 0 && next === undefined && this.o.duration - e.t < 0.3) g.to = this.o.duration; if (i < 0 || next === undefined || !own || Math.abs(next - e.t) < 0.15 || Math.abs(next - e.t) > 0.25) continue;
      let here = e.t, gone = next; for (let k = 0; k < 3 && Math.abs(here - gone) > 0.05; k++) { const t = Math.round(((here + gone) / 2) * 30) / 30; if (t === here || t === gone) break; const q = await stillAt(t); if (q && spot(own, e, q, e, 0.8)) here = t; else gone = t; }
      if (dir < 0) g.from = (here + gone) / 2; else g.to = (here + gone) / 2;
    }
    log('glances', found.map((g) => `${g.from.toFixed(2)}-${g.to.toFixed(2)} ${g.text} ${g.conf.toFixed(2)} ${g.sights.length}`));
    const close = (a: FoundText, g: Glance) => { const q = g.best[0], at = a.path?.length ? a.path : [{ t: 0, x: a.x, y: a.y }]; return at.some((p) => Math.abs(p.y * high - q.y) < Math.max(a.h * high, q.h) * 0.9 && Math.abs(p.x - q.x) < (a.w + q.w) / 2); };
    // What the calm way found is kept where the words agree; its first and last moment come from here when it stood alone and does not fly in or out.
    const mates = new Map<FoundText, Glance[]>(), fresh = found.filter((g) => { const l = out.filter((a) => lap(a, g) > Math.min(a.end - a.start, g.to - g.from) * 0.3 && close(a, g) && a.text.split('\n').some((q) => (kin(q, g.text) > 0.62 && (Math.min(plain(q).length, plain(g.text).length) > Math.max(plain(q).length, plain(g.text).length) * 0.55 || inPart(...((plain(q).length < plain(g.text).length ? [q, g.text] : [g.text, q]) as [string, string])) < 0.21)) || /* `than` is not in `everything`, though its letters nearly are */ (plain(q).length > 3 && plain(q).includes(plain(g.text))))); for (const a of l) mates.set(a, [...(mates.get(a) ?? []), g]); return !l.length; });
    // The better reading of each line, whichever way it came.
    const surer = (line: string, l: Glance[]) => { // Of a longer reading only the words that this line holds: a line set in two styles is two texts.
      const n = line.split(' ').length, g = l.flatMap(({ text, conf }) => { const ws = text.split(' '), o = [text]; for (let a = 0; a < ws.length; a++) for (let k = Math.max(1, n - 1); k <= n + 1 && a + k <= ws.length; k++) o.push(ws.slice(a, a + k).join(' ')); return o.map((text) => ({ g: { text, conf }, v: 1 - unlike(line, text) })); }).filter((q) => q.v > 0.72 && q.g.conf > 0.93).sort((p, q) => q.v - p.v || q.g.conf - p.g.conf)[0]?.g; if (!g || g.text === line) return line; const a = D.known(line), b = D.known(g.text), dated = /^\d{1,4}([/.:-]\d{1,4}){1,2}$/.test(g.text); if (plain(g.text) === plain(line)) return dated || D.known(g.text) > D.known(line) + 0.1 ? g.text : line; return b > a + 0.02 || (b > a - 0.02 && g.conf > 0.95 && plain(g.text).length >= plain(line).length) ? g.text : line; };
    const put = (a: FoundText, text: string) => { if (text !== a.text) { a.text = text; a.style = { ...a.style, text } as typeof a.style; } };
    for (const [a, l] of mates) put(a, a.text.split('\n').map((q) => surer(q, l)).join('\n'));
    // A poor reading right where a good one was made: the same words.
    for (const a of out) if (!mates.has(a) && !a.text.includes('\n') && D.known(a.text) < 0.6) { const k = fresh.findIndex((g) => g.conf > 0.95 && lap(a, g) > (a.end - a.start) * 0.7 && lap(a, g) > (g.to - g.from) * 0.7 && close(a, g) && Math.abs(Math.log((g.best[0].h * 0.75) / (a.h * high))) < 0.5 && unlike(a.text, g.text) < 0.6 && Math.abs(a.y * high - g.best[0].y) < g.best[0].h * 0.5); if (k >= 0) { const g = fresh.splice(k, 1)[0]; put(a, g.text); mates.set(a, [g]); } }
    for (const [a, l] of mates) if (l.length === 1 && [...mates.values()].filter((q) => q[0] === l[0]).length === 1 && !a.text.includes('\n') && !a.path && inside(l[0].from) && inside(l[0].to - 0.05) && a.end - a.start < 2.5 && Math.abs(a.start - l[0].from) < 1) { const g = l[0]; if (Math.abs(a.start - g.from) > 0.05) { a.start = g.from; a.animIn = ''; } if (Math.abs(a.end - g.to) > 0.05) { a.end = g.to; a.animOut = ''; } }
    log('mates', [...mates].map(([a, l]) => `${a.start.toFixed(2)}-${a.end.toFixed(2)} "${a.text}"${a.animIn ? ' in' : ''}${a.path ? ' path' : ''} <= ${l.map((g) => `${g.from.toFixed(2)}-${g.to.toFixed(2)} ${g.text}`).join(' | ')}`));
    // Where nothing is quick, a word that only the single pictures saw must be plain to see.
    for (let i = fresh.length - 1; i >= 0; i--) { const g = fresh[i], h = g.best[0].h, n = plain(g.text).length; if ((n < 3 && g.to - g.from < 0.15 && g.conf < 0.97) || (h < 0.045 && /^[^\s\d]{9,}$/.test(g.text) && D.known(g.text) < 0.5) || (h < 0.035 && (n < 4 || D.known(g.text) < 0.8 || g.to - g.from < 0.45)) || (!inside(g.from + 0.05) && ((n < 3 && g.to - g.from < 0.25) || g.conf < 0.85))) fresh.splice(i, 1); }
    // The same letters: the way above measured the gaps between them and knows better where a word ends.
    for (const [a, l] of mates) for (const g of l) for (const q of a.text.split('\n')) { const w = q.split(' '); for (let i = 0; i < w.length; i++) for (let k = i + 1; k <= w.length; k++) { const part = w.slice(i, k).join(' '); if (part !== g.text && plain(part) === plain(g.text) && D.known(part) > D.known(g.text) + 0.1) g.text = part; } }
    // Among quick words the pictures read one by one lead: words, place and times are theirs, and only the kind of letters comes from the way above.
    const led = new Map<Glance, FoundText>(), quickOne = (g: Glance) => inside(g.from + 0.05) && inside(g.to - 0.05), said = (a: FoundText, g: Glance) => Math.max(...a.text.split('\n').map((q) => 1 - unlike(q, g.text)));
    // The same words set anew several times in one place, each time in another kind of letters, are one word to the quick reading. The way above tells them apart.
    const inTurns = (g: Glance) => { const l = [...mates].filter(([a, q]) => q.includes(g) && said(a, g) > 0.7).map(([a]) => a).sort((p, q) => p.start - q.start); return l.some((a, i) => i > 0 && a.start > l[i - 1].end - 0.05); };
    // Everywhere: where the two ways do not say the same words at the same time, the words followed one by one are right.
    const span = (l: Glance[]) => [Math.min(...l.map((g) => g.from)), Math.max(...l.map((g) => g.to))], letters = (q: string) => plain(q).split('').sort().join(''), one = (a: FoundText, l: Glance[]) => { const [from, to] = span(l); return letters(l.map((g) => g.text).join('')) === letters(a.text) && l.every((g) => Math.abs(g.from - from) < 0.15 && Math.abs(g.to - to) < 0.15); };
    // The same letters all along: the way above knows the spaces and the kind of letters better, the pictures know the times.
    for (const [a, l] of mates) if (!a.path && one(a, l) && [...mates.values()].every((q) => q === l || !q.some((g) => l.includes(g)))) { const [from, to] = span(l); if (Math.abs(a.start - from) > (a.animIn ? 0.45 : 0.06)) { a.start = +from.toFixed(3); a.animIn = ''; } if (Math.abs(a.end - to) > (a.animOut ? 0.45 : 0.06)) { a.end = +to.toFixed(3); a.animOut = ''; } }
    const agree = (a: FoundText, l: Glance[]) => { const same = one(a, l), [from, to] = span(l); const little = a.h * high / a.text.split('\n').length < 0.035 && unlike(l.filter((g) => g.to - g.from > (a.end - a.start) * 0.4).sort((p, q) => p.best[0].x - q.best[0].x).map((g) => g.text).join(''), a.text) < 0.5; if (little && a.end - a.start > 0.6) return true; return same && Math.abs(a.start - from) < (a.animIn ? 0.45 : 0.15) && Math.abs(a.end - to) < (a.animOut ? 0.45 : 0.15); };
    for (const g of found) if (!fresh.includes(g) && !inTurns(g)) { const l = [...mates].filter(([, q]) => q.includes(g)).map(([a]) => ({ a, v: said(a, g) + Math.max(0, lap(a, g)) / (Math.max(a.end, g.to) - Math.min(a.start, g.from)) })).sort((p, q) => q.v - p.v), a = l[0]?.a; if (!a || a.path || (!(quickOne(g) && g.to - g.from < 1.6 && !(mates.get(a)!.length === 1 && a.end - a.start > 2.5)) && agree(a, mates.get(a)!)) || /[^\x00-\u024f\u2000-\u20ff]/.test(a.text)) continue; led.set(g, a); }
    for (const [a, l] of mates) if (l.length && l.every((g) => led.has(g)) && l.reduce((v, g) => v + plain(g.text).length, 0) > plain(a.text).length * 0.6) { const k = out.indexOf(a); if (k >= 0) out.splice(k, 1); } else for (const g of l) led.delete(g);
    fresh.push(...led.keys());
    const inZone = (a: FoundText) => wide.some(([p, z]) => a.start > p + 0.1 && a.end < z - 0.1);
    for (let i = out.length - 1; i >= 0; i--) { const a = out[i]; if (!mates.has(a) && inZone(a) && a.end - a.start < 1.5 && !/[^\x00-\u024f\u2000-\u20ff]/.test(a.text) && (a.confidence < 0.9 || D.known(a.text) < 0.7 || a.end - a.start < 0.3)) { log('gone', `never seen in a single picture: ${a.text}@${a.start}`); out.splice(i, 1); } }
    const small = new Map<Glance, Print>(); for (const p of prints) { const best = [...p.lines].sort((a, b) => b.conf - a.conf), g = { text: best[0].text, conf: 0.95, from: p.from, to: p.to, sights: best.slice(0, 1), best: best.slice(0, 1) }; small.set(g, p); fresh.push(g); }
    if (!fresh.length) return;
    log('time', { fresh: fresh.length, at: Math.round(performance.now()) });
    // Their letters are cut out, measured and matched like any others, at the moments where they were read best.
    const pick = fresh.map((g) => { const l: Sight[] = []; for (const q of g.best) if (l.length < 3 && l.every((o) => Math.abs(o.t - q.t) > fine * 1.5)) l.push(q); return l; }), when = [...new Set(pick.flat().map((q) => q.t))].sort((a, b) => a - b), G: Frame[] = [];
    for (const t of when) { stop(); const p = await this.alone(() => more(t + 0.002, W)); if (p) G.push(frameOf(p, t)); }
    // Words of one line in different colours are texts of their own.
    for (let k = fresh.length - 1; k >= 0; k--) {
      const g = fresh[k], f = pick[k][0] && G.find((q) => Math.abs(q.t - pick[k][0].t) < 1e-6); if (!g.parts || small.has(g) || !f) continue; const W0 = G[0].w, at = (p: Glance, t: number) => p.sights.find((o) => Math.abs(o.t - t) < 1e-6);
      const own = g.parts.map((p) => { const o = at(p, f.t); return o ? inkIn(around(f, { cx: o.x * W0, cy: o.y * W0, w: o.w * W0, h: o.h * W0, a: o.a }), PAD) : null; }), runs: number[][] = []; if (own.some((c) => !c || c.gap < 90)) continue;
      for (const i of own.keys()) { const l = runs[runs.length - 1]; if (l && gapOf(own[l[0]]!.ink, own[i]!.ink) < 75) l.push(i); else runs.push([i]); } if (runs.length < 2) continue;
      const some = runs.map((l): Glance => { const ps = l.map((i) => g.parts![i]), sights = g.sights.flatMap((s) => { const os = ps.map((p) => at(p, s.t)); if (os.some((o) => !o)) return []; const a = os[0]!, z = os[os.length - 1]!, c = Math.cos(a.a), n = Math.sin(a.a), x0 = a.x - (a.w / 2) * c, y0 = a.y - (a.w / 2) * n, x1 = z.x + (z.w / 2) * c, y1 = z.y + (z.w / 2) * n; return [{ ...a, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.hypot(x1 - x0, y1 - y0), conf: s.conf }]; }); return { text: ps.map((p) => p.text).join(' '), conf: g.conf, from: g.from, to: g.to, sights, best: sights.filter((s) => pick[k].some((o) => Math.abs(o.t - s.t) < 1e-6)) }; });
      if (some.some((q) => !q.best.length)) continue; fresh.splice(k, 1, ...some); pick.splice(k, 1, ...some.map((q) => q.best)); led.delete(g);
    }
    const mine = this.frames, [PW, PH] = this.page(); this.frames = G; this.crops.clear();
    try { for (const [k, g] of fresh.entries()) {
      stop(); const at = pick[k].map((q) => G.findIndex((f) => Math.abs(f.t - q.t) < 1e-6)).filter((i) => i >= 0); if (!at.length) continue;
      const block = small.get(g), q = g.best.find((o) => Math.abs(o.t - G[at[0]].t) < 1e-6)!, w = G[0].w, b = { cx: q.x * w, cy: q.y * w, w: (block ? Math.min(q.w, q.h * 8) : q.w) * w, h: q.h * w, a: q.a }, // of a long row a piece is enough to tell its letters
        t: Track = { hits: [{ i: at[0], b: { ...b, score: 1 } }], box: b, from: at[0], to: at[0], ref: at[0] };
      const mate = led.get(g), s = mate ? null : await this.understand(t, reader, [], at.slice(0, 1)).catch(() => null), x = g.best[0], good = !!s && (block ? s.read.conf > 0.5 : kin(s.read.text, g.text) > 0.6), up = PW / w;
      let text = g.text; if (good && !block && (plain(s.read.text) === plain(text) ? D.known(s.read.text) >= D.known(text) : s.read.conf > g.conf && D.known(s.read.text) > D.known(text))) text = s.read.text;
      const big = text.replace(/[^\p{L}]/gu, ''), upper = big.length > 1 && big === big.toUpperCase(); let style: Partial<TextStyle>;
      if (good) { style = { ...DEFAULT_TEXT, ...styleOf(s.look, s.font, s.px * up, upper), text }; if (s.look.edge && gapOf(s.look.edge, this.ground(s)) < 60) { style.stroke = 0; } if (g.to - g.from < 1.5) style.shadow = 0; }
      else if (mate) { style = { ...mate.style, text, size: Math.round(x.h * PW * 0.72) }; const look = style.font === 'Geist' && !block ? plainLook(around(G[at[0]], b), PAD) : null, heft = look && heftOf(text, look, 0); if (heft && heft.fit > 0.35) style.weight = heft.weight; }
      else {
        // The words are known, only their letters could not be told from what is behind them cleanly: colour and weight from what stands out most.
        const look = plainLook(around(G[at[0]], b), PAD), heft = look && heftOf(text, look); this.o.log?.('plain', [text, g.from, look && hex(...look.tint), heft]);
        style = { ...DEFAULT_TEXT, font: 'Geist', weight: heft?.weight ?? 500, italic: heft?.italic ?? false, size: Math.round(x.h * PW * 0.72), text, stroke: 0, shadow: 0, bgOn: false, ...(look ? { color: hex(...look.tint) } : {}) };
      }
      if (!block && !style.gradient && !style.bgOn && /^#[0-9a-f]{6}$/i.test(style.color ?? '')) { const seen = pick[k].flatMap((o) => { const f = G.find((q) => Math.abs(q.t - o.t) < 1e-6), c = f && inkIn(around(f, { cx: o.x * w, cy: o.y * w, w: o.w * w, h: o.h * w, a: o.a }), PAD); return c ? [c] : []; }), c = truest(yuvOf(style.color!), seen); this.o.log?.('tint', [text, g.from, style.color, hex(...c), seen.map((q) => [hex(...q.ink), hex(...q.ground)].join('/'))]); style.color = hex(...c); }
      const ink = inkOf(style, PW, PH), px = good ? s.ink.cx / w : x.x, py = good ? s.ink.cy / w : x.y; if (!good && ink.w > 0) { const f = Math.max(0.5, Math.min(2, (x.w - x.h * 0.35) * PW / ink.w)); style.size = Math.max(8, Math.round(style.size! * f)); }
      if (block) {
        style = { ...style, text: block.text, align: 'left', stroke: 0, lineHeight: 1.15 }; const one = inkOf({ ...style, text }, PW, PH), k = one.w > 0 ? Math.max(0.5, Math.min(2, ((x.w - x.h * 0.35) * PW) / one.w)) : 1; style.size = Math.max(6, Math.round(style.size! * k)); style.lineHeight = +Math.max(0.6, Math.min(2.5, (block.pitch * PW) / style.size)).toFixed(2); const all = inkOf(style, PW, PH);
        out.push({ text: block.text, start: +g.from.toFixed(3), end: +g.to.toFixed(3), x: block.x - all.dx / PW, y: (block.y * PW - all.dy) / PH, w: block.w - block.pitch * 0.3, h: (block.h - block.pitch * 0.2) / high, rot: 0, style, animIn: '', animInDur: 0.5, animOut: '', animOutDur: 0.5, animLoop: '', confidence: 0.85 }); continue;
      }
      const place = (o: Sight) => ({ x: px + (o.x - q.x) - ink.dx / PW, y: ((py + (o.y - q.y)) * PW - ink.dy) / PH }), span = g.sights.filter((o) => Math.abs(Math.log(o.w / q.w)) < 0.25 && o.conf > 0.6), far = Math.max(0, ...span.map((o) => Math.hypot(o.x - q.x, o.y - q.y)));
      const path = far > q.h * 0.5 && span.length > 3 ? Array.from({ length: Math.min(8, span.length) }, (_, i) => span[Math.round((i * (span.length - 1)) / Math.max(1, Math.min(8, span.length) - 1))]).map((o) => ({ t: +o.t.toFixed(3), ...place(o) })) : undefined;
      out.push({ text, start: +g.from.toFixed(3), end: +g.to.toFixed(3), ...place(q), w: good ? s.ink.w / w : q.w - q.h * 0.35, h: (good ? s.ink.h / w : q.h * 0.75) / high, rot: +((q.a * 180) / Math.PI).toFixed(1), style, animIn: '', animInDur: 0.5, animOut: '', animOutDur: 0.5, animLoop: '', confidence: +Math.min(0.95, g.conf).toFixed(2), ...(path ? { path } : {}) });
    } } finally { this.frames = mine; this.crops.clear(); }
    log('quick', { zones: wide, rest, seen: found.length, added: fresh.length });
  }

  /** A line whose letters could not be told from what is behind them (their shape fits no font at all) looks like the one that stood in its place shortly before or after. */
  private kinship(out: FoundText[], ls: Seen[]) {
    const fit = (x: FoundText) => Math.max(-1, ...ls.filter((l) => l.read.text === x.text && l.start < x.end + 0.2 && l.end > x.start - 0.2).map((l) => l.font.fit));
    const all = out.map((x) => ({ x, v: fit(x) })); for (const { x, v } of all) if (v < 0.1 && v > -1) {
      const near = all.filter((o) => o.x !== x && o.v > 0.4 && Math.abs(o.x.y - x.y) < x.h * 0.7 && Math.abs(o.x.x - x.x) < (o.x.w + x.w) / 2 && Math.abs(Math.log((o.x.h || 1) / (x.h || 1))) < 0.5 && Math.max(o.x.start - x.end, x.start - o.x.end) < 1.2).sort((p, q) => Math.max(p.x.start - x.end, x.start - p.x.end) - Math.max(q.x.start - x.end, x.start - q.x.end))[0]?.x;
      if (near) x.style = { ...x.style, font: near.style.font, weight: near.style.weight, italic: near.style.italic, size: near.style.size, spacing: near.style.spacing, stroke: near.style.stroke, color: near.style.color };
    }
  }

  /** Size of the project these texts are for. */
  private page(): [number, number] { const w = this.o.width ?? this.frames[0].w, h = this.o.height ?? this.frames[0].h, k = 1080 / Math.min(w, h); return [Math.round(w * k), Math.round(h * k)]; }
  private big = new Map<string, Frame>(); 
  private dict: Lexicon | null = null;
  private came: Arrivals;
  private held: Promise<unknown> = Promise.resolve();
  /** One reader of single frames at a time: two of them would send the decoder back and forth. */
  private alone<T>(f: () => Promise<T>): Promise<T> { const p = this.held.then(f); this.held = p.catch(() => {}); return p; }
  private async frameAt(t: number, width: number): Promise<Frame | null> {
    const key = `${t.toFixed(3)}|${width}`, had = this.big.get(key); if (had) return had;
    const p = await this.o.more?.(t, width); if (!p) return null;
    const f = frameOf(p, t); this.big.set(key, f);
    // Texts that come together ask for the same moments: small frames are kept for a while, sharp ones only for a moment.
    const few = width > this.frames[0].w ? 8 : 60, own = [...this.big].filter(([, q]) => q.w === f.w); if (own.length > few) this.big.delete(own[0][0]);
    return f;
  }

  /** Where and when a line is to be cut out: its box with room around it, the frames, and how wide a frame has to be for its letters. */
  private aim(t: Track, when?: number[]) {
    const F = this.frames, W = F[0].w, wide = Math.max(...t.hits.map((h) => h.b.w)), sharp0 = t.hits.filter((h) => !h.b.rough && h.b.w > wide * 0.85), full = sharp0.length ? sharp0 : t.hits.filter((h) => h.b.w > wide * 0.93), ref = when ? { i: when[0], b: { ...t.box, score: 1 } } : full.length > 8 ? full[full.length >> 1] : full.reduce((a, b) => (vivid(F[b.i], b.b) > vivid(F[a.i], a.b) * 1.05 ? b : a), full[full.length >> 1]), box: Box = { ...ref.b };
    // Several moments spread over the time it stands, sharper frames when the letters are small.
    const need = box.h < 40 ? Math.min(box.h < 20 ? 1080 : 720, Math.ceil((W * 50) / box.h / 120) * 120) : W, sharp = need > W * 1.15 && !!this.o.more;
    const a0 = full[0] === t.hits[0] ? t.from : full[0].i, z0 = full[full.length - 1] === t.hits[t.hits.length - 1] ? t.to : full[full.length - 1].i, span = z0 - a0, at = when?.slice(0, sharp ? 3 : 4) ?? [...new Set([ref.i, ...(sharp ? [0.12, 0.88] : [0.08, 0.3, 0.7, 0.92]).map((k) => Math.round(a0 + k * span))])];
    const h = ROWS + 2 * PAD, k = ROWS / box.h, w = Math.min(1100, Math.round(box.w * k) + 2 * PAD), b: Box = { ...box, w: w / k, h: box.h * (1 + (2 * PAD) / ROWS) };
    return { ref, box, need, sharp, at, h, k, w, b, id: `${Math.round(b.cx)},${Math.round(b.cy)},${Math.round(b.w)},${Math.round(b.h)}` };
  }
  /** Fetches the sharp pieces of frames that these lines need, all in one go from the beginning of the video to its end. */
  private async gather(all: { t: Track; when?: number[] }[], told: (v: number) => void, more = false) {
    const F = this.frames, W = F[0].w, at = new Map<number, { b: Box; need: number; id: string }[]>(); if (!more) this.crops.clear(); if (!this.o.more) return;
    for (const { t, when } of all) { const q = this.aim(t, when); if (q.sharp) for (const i of q.at) at.set(i, [...(at.get(i) ?? []), q]); }
    let room = 9e7, n = 0; const is = [...at.keys()].sort((a, b) => a - b);
    await this.alone(async () => { for (const i of is) {
      if (this.closed) throw new Error('cancelled');
      const qs = at.get(i)!, p = room > 0 ? await this.o.more!(F[i].t, Math.max(...qs.map((q) => q.need))) : null; told(++n / is.length); if (!p) continue;
      for (const { b, id } of qs) { const c = cropOf(p, b, p.width / W); this.crops.set(`${i}|${id}`, c); room -= c.y.length * 1.5; }
    } });
  }

  /** Letters, words, font and colours of one tracked line. */
  private async understand(t: Track, reader: Reader, all: Track[], when?: number[]): Promise<Seen | null> {
    const F = this.frames, W = F[0].w, { ref, box, at, h, k, w, b, id } = this.aim(t, when), ps: Patch[] = [], base = cut(F[ref.i], b, w, h, false);
    const strong = vivid(F[ref.i], b);
    for (const i of at) {
      if (i !== ref.i && vivid(F[i], b) < strong * 0.8) continue; // still coming, or going
      if (i !== ref.i && likeness(base, cut(F[i], b, w, h, false)) < 0.6) continue;
      const c = this.crops.get(`${i}|${id}`), p = c ? cut(c, { cx: b.cx * c.k - c.x0, cy: b.cy * c.k - c.y0, w: b.w * c.k, h: b.h * c.k, a: b.a }, w, h) : cut(F[i], b, w, h);
      if (i === ref.i) ps.unshift(p); else ps.push(p);
    }
    // Lines above and below reach into the cut-out; their places are left out.
    const skip = new Uint8Array(w * h), ca = Math.cos(b.a), sa = Math.sin(b.a);
    for (const o of all) if (o !== t && ref.i >= o.from && ref.i <= o.to && o.box.w > box.h) {
      const dx = o.box.cx - b.cx, dy = o.box.cy - b.cy, v = -dx * sa + dy * ca, u = dx * ca + dy * sa; if (Math.abs(v) < (box.h + o.box.h) * 0.3 || Math.abs(v) > (b.h + o.box.h) / 2 || Math.abs(u) > (b.w + o.box.w) / 2) continue;
      const cy = v * k + h / 2, half = o.box.h * k * 0.52, cx = u * k + w / 2, wide2 = o.box.w * k * 0.52;
      for (let y = Math.max(0, Math.floor(cy - half)); y < Math.min(h, cy + half); y++) if (v < 0 ? y < PAD + 4 : y > h - PAD - 4) for (let x = Math.max(0, Math.floor(cx - wide2)); x < Math.min(w, cx + wide2); x++) skip[y * w + x] = 1;
    }
    const looks = lookOf(ps, PAD, undefined, skip); let poor = 0, best: { look: Look; read: Reading; font: FontFit; v: number; part: boolean } | null = null;
    for (const [k, look] of looks.slice(0, 3).entries()) {
      if (look.score < 0.3 && (k || (t.to - t.from < 6 && box.w < W * 0.25))) continue; // hardly letters
      const read = await reader.line(look, ps[0], PAD); if (!read.text) continue; if (read.script === 'latin') { const x = this.dict!.polish(read.text); if (x !== read.text) { if (x.split(' ').length !== read.text.split(' ').length) read.spaces = undefined; read.text = x; } } if (read.conf < 0.4) { if (++poor > 1) break; continue; } // no writing
      // Where part of the letters melts into the picture, the font is judged by the part that shows.
      const ib = inkBox(look.letters, w, h, 0.5), part = !!read.shown && !!ib && ib[2] - ib[0] < (w - 2 * PAD) * 0.8 && read.shown.length < read.text.length, hit = part ? matchOf(read.shown!, [], look, read.script) : matchOf(read.text, read.known > 0.99 ? [] : read.others ?? [], look, read.script, read.script === 'latin' && (!!read.sure || read.known > 0.7), read.maybe); if (!hit) continue;
      const font = hit.font; if (!part) read.text = hit.text; read.known = read.script === 'latin' ? this.dict!.known(read.text) : 0;
      const v = read.conf + read.known * 0.3 + font.fit + look.score * 0.3 + (ib ? Math.min(1, (ib[2] - ib[0]) / (w - 2 * PAD) / 0.9) : 0); if (!best || v > best.v) best = { look, read, font, v, part };
      if (read.conf > 0.93 && (font.fit > 0.6 || (read.known > 0.95 && plain(read.text).length > 3 && look.score > 0.7)) && ib && ib[2] - ib[0] > (w - 2 * PAD) * 0.78) break;
    }
    if (best && !best.look.box) {
      // Shadow: compared with the same place just before the text came, or just after it went.
      const dims: number[] = [], fr = (i: number) => cut(F[i], b, w, h, false);
      for (const [i, j] of [[t.from - 2, t.from + 2], [t.to + 2, t.to - 2]]) if (i >= 0 && i < F.length && j >= t.from && j <= t.to) { const d = dimOf(best.look, fr(j), fr(i), PAD); if (!Number.isNaN(d)) dims.push(d); }
      if (dims.length && best.look.shadow < 1) { const d = median(dims); best.look = { ...best.look, shadow: d > 0.05 ? Math.min(0.9, 0.12 + d * 2.6) : 0 }; }
    }
    this.o.log?.('cut', { ps, look: best?.look ?? looks[0], read: best && `${best.read.text} ${best.font.font} ${best.font.weight} ${best.font.fit.toFixed(2)}` });
    if (!best) return null;
    const { look, read, font } = best, ib = inkBox(look.solid, look.w, look.h, 0.5) ?? [PAD, PAD, w - PAD, h - PAD]; if (best.part) { ib[0] = Math.min(ib[0], PAD + 6); ib[2] = Math.max(ib[2], w - PAD - 6); }
    const c = Math.cos(b.a), s = Math.sin(b.a), dx = ((ib[0] + ib[2]) / 2 - w / 2) / k, dy = ((ib[1] + ib[3]) / 2 - h / 2) / k;
    return { track: t, look, read, font, px: 1 / k, start: F[t.from].t, end: F[t.to].t + this.gap / 2, ink: { cx: b.cx + dx * c - dy * s, cy: b.cy + dx * s + dy * c, w: (ib[2] - ib[0]) / k, h: (ib[3] - ib[1]) / k }, base: (font.base - h / 2) / k, early: F[t.from].t, twins: [], clear: [], votes: [{ text: read.text, v: read.conf * read.conf * Math.max(0.1, font.fit) }] };
  }

  /** Tells for any frame how much the places of a line's letters, and those right around them, have the letters' colour. */
  private watch(s: Seen) {
    const F = this.frames;
    const { fill, fill2, edge, hollow, accent } = s.look, q0 = s.look.w * s.look.h > 14000 ? 2 : 1, w = Math.floor(s.look.w / q0), h = Math.floor(s.look.h / q0), full = distance(s.look.letters.map((v) => (v > 0.6 ? 1 : 0)), s.look.w, s.look.h), near = new Float32Array(w * h).map((_, i) => full[Math.floor(i / w) * q0 * s.look.w + (i % w) * q0]), own: number[] = [], ring: number[] = [], far = s.look.edgeW + 2.5, k = s.px * q0, box = { ...s.track.box, w: w * k, h: h * k }, F0 = hollow && edge ? edge : fill, step = Math.max(1, Math.round((w * h) / 9000));
    for (let i = 0; i < near.length; i += step) { if (near[i] === 0) own.push(i); else if (near[i] > far && near[i] < far + 4) ring.push(i); }
    if (own.length < 12 || ring.length < 12) return null;
    const by = (i: number) => {
      const p = cut(F[i], box, w, h), n = w * h, like = (j: number) => { const a = p.d[j], b = p.d[n + j], c = p.d[2 * n + j], g = Math.min(gapOf([a, b, c], F0), accent ? gapOf([a, b, c], accent) : 1e9, fill2 ? Math.min(gapOf([a, b, c], fill2), gapOf([a, b, c], mix(fill, fill2))) : 1e9); return Math.max(0, 1 - g / 70); };
      let x = 0, y = 0; for (const j of own) x += like(j); for (const j of ring) y += like(j); return [x / own.length, y / ring.length];
    }, plainly = (i: number) => { const [x, y] = by(i); return x - y; };
    return { by, plainly };
  }

  /** One word after the other in the same place, on a picture that stands still, is followed as one line. The times at which these letters are not there belong to other words. */
  private others(s: Seen): (Track & { bare?: boolean })[] {
    const t = s.track, eye = t.to - t.from > 1 && s.look.score > 0.4 && s.read.conf > 0.85 ? this.watch(s) : null; if (!eye) return [];
    const v = Array.from({ length: t.to - t.from + 1 }, (_, k) => eye.plainly(t.from + k)), usual = Math.max(eye.plainly(t.ref), median(v)); if (usual < 0.35) return [];
    let a = t.ref, z = t.ref; while (a > t.from && v[a - 1 - t.from] > usual * 0.55) a--; while (z < t.to && v[z + 1 - t.from] > usual * 0.55) z++;
    const out: (Track & { bare?: boolean })[] = []; for (const [from, to] of [[t.from, a - 1], [z + 1, t.to]]) { const hits = t.hits.filter((h) => h.i >= from && h.i <= to), gone = v.slice(from - t.from, to - t.from + 1).filter((q) => q < usual * 0.45).length; if (to >= from && hits.length && gone * 2 > to - from) { const h = hits[hits.length >> 1]; const vs = v.slice(from - t.from, to - t.from + 1); out.push({ hits, box: h.b, ref: h.i, from, to, bare: vs.length > 1 && median(vs) < usual * 0.25 }); } }
    if (a > t.from || z < t.to) { s.track = { ...t, from: a, to: z, hits: t.hits.filter((h) => h.i >= a && h.i <= z) }; if (!s.track.hits.length) s.track.hits = [{ i: t.ref, b: { ...t.box, score: 1 } }]; s.start = this.frames[a].t; s.end = this.frames[z].t + this.gap / 2; s.early = Math.max(s.early, s.start); }
    return out;
  }

  /** The same line again, if one that was read already shows at the place and time of `t`. */
  private again(t: Track, read: Seen[]): Seen | null {
    const i = t.hits[t.hits.length >> 1].i;
    for (const s of read) {
      const b = s.track.box; if (s.read.conf < 0.9 || (s.font.fit < 0.38 && s.read.known < 0.9) || s.look.score < 0.6 || Math.abs(b.cy - t.box.cy) > b.h * 0.3 || Math.abs(b.cx - t.box.cx) > b.h * 0.6 || Math.abs(b.w - t.box.w) > b.w * 0.1 + b.h * 0.15 || Math.abs(b.a - t.box.a) > 0.05) continue;
      if (Math.abs(b.w - t.box.w) > b.w * 0.12 && same(this.frames[s.track.ref], this.frames[i], b) < 0.7) continue;
      const eye = this.watch(s), usual = eye ? median(s.track.hits.map((q) => eye.plainly(q.i))) : 0;
      if (eye && usual > 0.35 && eye.plainly(i) > usual * 0.78) return { ...s, track: { ...t, box: b }, start: this.frames[t.from].t, end: this.frames[t.to].t + this.gap / 2, early: this.frames[t.from].t, twins: [], clear: [], votes: [] };
    }
    return null;
  }

  /** Lines of one title share their colour. Where one line seems to have a blend of that colour and of what lies behind it, thin letters let the picture through. */
  private harmony(ls: Seen[]) {
    for (const s of ls) for (const o of ls) {
      if (o === s || o.read.conf < 0.9 || o.look.hollow || s.look.hollow || s.look.box || o.look.box || Math.min(o.end, s.end) <= Math.max(o.start, s.start) || Math.abs(o.ink.cy - s.ink.cy) > (o.ink.h + s.ink.h) * 1.3 || Math.abs(o.ink.cx - s.ink.cx) > (o.ink.w + s.ink.w) / 2 || o.ink.h < s.ink.h * 0.6) continue;
      const A = s.look.fill, B = o.look.fill, [au, av, bu, bv] = [A[1] - 128, A[2] - 128, B[1] - 128, B[2] - 128], sa = Math.hypot(au, av), sb = Math.hypot(bu, bv);
      if (sb > 40 && sb > sa + 8 && sa > 12 && (au * bu + av * bv) / (sa * sb) > 0.86 && gapOf(A, B) < 85) { s.look = { ...s.look, fill: B, tint: B }; break; }
    }
  }

  /** The moments between which a line is plainly there: the first and the last at which its letters show. */
  private shown(s: Seen, a: number, b: number): [number, number] | null {
    const eye = this.watch(s); if (!eye) return null; const F = this.frames, usual = median(s.track.hits.map((q) => eye.plainly(q.i))); if (usual < 0.4) return null;
    // Letters may change their look for a while and come back, so the first and the last moment count and not what is between.
    let i = s.track.ref, j = i; const on = (k: number) => eye.plainly(k) > usual * 0.4;
    for (let k = i - 1; k >= 0 && F[k].t >= a - 0.1; k--) if (on(k)) i = k;
    for (let k = j + 1; k < F.length && F[k].t <= b + 0.1; k++) if (on(k)) j = k;
    return [F[Math.max(0, i - 1)].t, j + 1 < F.length ? F[j + 1].t : this.o.duration];
  }

  /** Follows each line by the colour of its letters against what is right beside them. Unlike its edges, that survives cuts behind it. */
  private hold(ls: Seen[]) {
    const F = this.frames, spans = new Map(ls.map((s) => [s, [s.track.from, s.track.to]]));
    for (const s of ls) {
      const eye = this.watch(s); if (!eye) continue; const { by, plainly } = eye;
      const usual = median(s.track.hits.map((q) => plainly(q.i))), usualIn = median(s.track.hits.map((q) => by(q.i)[0])), t = s.track; if (usual < 0.25) continue;
      // Where the picture itself has the letters' colour nobody can tell: NaN.
      const v = new Map<number, number>(), val = (i: number) => { let q = v.get(i); if (q === undefined) { const [x, y] = by(i); v.set(i, (q = x > usualIn * 0.8 && y > x * 0.45 ? NaN : x - y)); } return q; };
      // Other words that were seen in this place have their own time.
      const taken = ls.filter((o) => o !== s && o.read.conf > 0.85 && (o.font.fit > 0.4 || (o.read.conf > 0.93 && plain(o.read.text).length > 2)) && kin(o.read.text, s.read.text) < 0.7 && Math.abs(o.ink.cy - s.ink.cy) < (o.ink.h + s.ink.h) * 0.35 && Math.abs(o.ink.cx - s.ink.cx) < (o.ink.w + s.ink.w) * 0.4).map((o) => spans.get(o)!), busy = (i: number) => (s.fence && (i <= s.fence[0] || i >= s.fence[1])) || taken.some(([a, b]) => i >= a && i <= b);
      // Goes on over a short time without the line only if it comes back.
      const go = (d: 1 | -1) => { let i = d < 0 ? t.from : t.to, miss = 0, last = i; while (i + d >= 0 && i + d < F.length && miss < 5 && !busy(i + d)) { i += d; const q = val(i); if (q > usual * (miss > 2 ? 0.75 : 0.58)) { last = i; miss = 0; } else if (!Number.isNaN(q)) miss++; } return last; };
      s.track = { ...t, from: go(-1), to: go(1) }; s.start = F[s.track.from].t; s.end = F[s.track.to].t + this.gap / 2; s.early = Math.min(s.early, s.start);
      for (let i = s.track.from; i <= s.track.to; i++) if (!Number.isNaN(val(i))) s.clear.push([i, val(i) / usual]);
    }
  }

  /** The colour that lies around the letters, a little way off. */
  private ground(s: Seen): Yuv {
    const k = s.look, p = cut(this.frames[s.track.ref], { ...s.track.box, w: k.w * s.px, h: k.h * s.px }, k.w, k.h), n = k.w * k.h, far = distance(k.solid.map((v) => (v > 0.4 ? 1 : 0)), k.w, k.h), H = k.h - 2 * PAD, ring: number[] = [];
    for (let i = 0; i < n; i++) if (far[i] > H * 0.3 && far[i] < H * 0.55) ring.push(i); return [0, 1, 2].map((q) => median(ring.map((i) => p.d[q * n + i]))) as Yuv;
  }

  /** Lines too small to be read are left out, and that is said once for each place: a wrong word is worse than none. */
  private legible(ls: Seen[], skipped: Track[]): Seen[] {
    ls = ls.filter((s) => (s.read.conf > 0.93 && s.read.known > 0.9 && plain(s.read.text).length > 7) || s.look.hollow || s.look.edge || s.look.box || gapOf(s.look.fill, this.ground(s)) > 50); // a pattern in the ground, hardly another colour than the ground itself
    const F = this.frames, tiny = Math.min(F[0].w, F[0].h) * 0.042, bad = new Set(ls.filter((s) => s.track.box.h < tiny * 1.5 && s.read.script === 'latin' && s.read.known < 0.6 && (s.font.fit < 0.45 || s.track.box.h < tiny))), near = (a: Seen, b: Seen) => a !== b && Math.min(a.end, b.end) > Math.max(a.start, b.start) && Math.abs(a.ink.cy - b.ink.cy) < tiny * 3 && Math.abs(a.ink.cx - b.ink.cx) < (a.ink.w + b.ink.w) / 2 + tiny * 3;
    // A single odd word is most likely a name. Several unreadable lines close together are small print, and take what lies between them along.
    const print = new Set([...bad].filter((s) => [...bad].filter((o) => near(s, o)).length >= 1 || s.font.fit < 0.3 || skipped.some((t) => F[t.to].t > s.start && F[t.from].t < s.end && Math.abs(t.box.cy - s.ink.cy) < tiny * 3))); for (let go = true; go;) { go = false; for (const s of ls) if (!print.has(s) && s.track.box.h < tiny * 1.5 && s.read.script === 'latin' && [...print].filter((o) => near(s, o)).length > (s.read.known > 0.8 && s.font.fit > 0.45 ? 1 : 0)) { print.add(s); go = true; } }
    let told = -9; for (const s of [...print].sort((a, b) => a.start - b.start)) if (s.start > told + 1.5) { told = s.start; const t = Math.floor(s.start); this.notes.push(`Small print at ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} was too small to read. It was left out.`); }
    return ls.filter((s) => !print.has(s));
  }

  /** A line set in several styles, thin beside bold or white beside red, becomes one piece for each style. */
  private runs(s: Seen): Seen[] {
    const ws = s.read.text.split(' '), { w, h, letters } = s.look, cuts = s.read.spaces, ib = inkBox(letters, w, h, 0.5); if (s.read.script !== 'latin' || !ib || !cuts || ws.length < 2 || cuts.length !== ws.length - 1 || s.look.hollow || s.look.box || s.look.edge || s.look.fill2) return [s];
    const F = this.frames, { from, to, ref, box } = s.track, B: Box = { ...box, w: w * s.px, h: h * s.px }, n = w * h, ends = [ib[0], ...cuts.map(Math.round), ib[2]], part = (a: number, z: number) => { const m = new Float32Array(n); for (let y = 0; y < h; y++) for (let x = Math.max(0, a); x < Math.min(w, z); x++) m[y * w + x] = letters[y * w + x]; return m; };
    const tone = (m: Float32Array, i: number): Yuv => { const p = cut(F[i], B, w, h), on: number[] = []; for (let j = 0; j < n; j++) if (m[j] > 0.8) on.push(j); return [0, 1, 2].map((q) => median(on.map((j) => p.d[q * n + j]))) as Yuv; };
    const each = ws.map((_, k) => { const m = part(ends[k], ends[k + 1]); let area = 0, rim = 0; for (let i = w; i < n - w; i++) if (m[i] > 0.5) { area++; if (m[i + 1] <= 0.5) rim++; if (m[i - 1] <= 0.5) rim++; if (m[i + w] <= 0.5) rim++; if (m[i - w] <= 0.5) rim++; } return { thick: area / Math.max(1, rim), lean: area > 150 && slantOf({ ...s.look, letters: m }) > 0.12, cs: s.look.accent || ws.length < 9 ? [tone(m, Math.max(from, Math.min(to, from + 1))), tone(m, ref), tone(m, Math.max(from, to - 1))] : null }; });
    // Two weights show as two groups of stroke widths with a clear gap between them.
    const th = each.map((q) => q.thick).sort((a, b) => a - b); let step = 1.32, line = 0; for (let k = 1; k < th.length; k++) if (th[k] / th[k - 1] > step) { step = th[k] / th[k - 1]; line = Math.sqrt(th[k] * th[k - 1]); }
    // Colours that change while the line stands belong to a karaoke move, not to a style.
    const still = each.every((q) => !q.cs || (gapOf(q.cs[0], q.cs[1]) < 60 && gapOf(q.cs[2], q.cs[1]) < 60)), other = (a: number, b: number) => each[a].thick > line !== each[b].thick > line || (still && !!each[a].cs && gapOf(each[a].cs![1], each[b].cs![1]) > 70);
    const groups: number[][] = [[0]]; for (let k = 1; k < ws.length; k++) if (other(k - 1, k)) groups.push([k]); else groups[groups.length - 1].push(k);
    if (groups.length < 2) return [s];
    const c = Math.cos(box.a), sn = Math.sin(box.a), row = ++this.rows, out = groups.flatMap((g): Seen[] => {
      const a = ends[g[0]], z = ends[g[g.length - 1] + 1], m = part(a, z), on = inkBox(m, w, h, 0.5); if (!on) return [];
      const x0 = on[0] - PAD, W2 = on[2] - on[0] + 2 * PAD, take = (d: Float32Array) => { const o = new Float32Array(W2 * h); for (let y = 0; y < h; y++) for (let x = Math.max(a, x0); x < Math.min(z, x0 + W2); x++) if (x >= 0 && x < w) o[y * W2 + x - x0] = d[y * w + x]; return o; };
      const text = g.map((k) => ws[k]).join(' '), look: Look = { ...s.look, w: W2, letters: take(letters), solid: take(s.look.solid), fill: each[g[0]].cs?.[1] ?? s.look.fill, tint: each[g[0]].cs?.[1] ?? s.look.tint, accent: still ? null : s.look.accent }, font = fontsOf(text, look, 'latin', slantOf(look))[0]; if (!font) return [];
      const move = (x: number, y: number) => ({ cx: box.cx + (x * c - y * sn) * s.px, cy: box.cy + (x * sn + y * c) * s.px }), mid = (on[0] + on[2]) / 2 - w / 2, sub: Box = { ...box, ...move(mid, 0), w: (on[2] - on[0]) * s.px };
      return [{ ...s, look, font, row, twins: [], track: { ...s.track, box: sub }, read: { ...s.read, text, spaces: undefined }, ink: { ...move(mid, (on[1] + on[3]) / 2 - h / 2), w: (on[2] - on[0]) * s.px, h: (on[3] - on[1]) * s.px }, base: (font.base - h / 2) * s.px }];
    });
    if (out.length < 2) return [s];
    // One line has one size of letters: that of its longest pieces.
    const lead = [...out].sort((p, q) => q.font.fit * q.read.text.length - p.font.fit * p.read.text.length)[0], em = lead.font.em;
    for (const q of out) { const f = q.font, k = [...q.read.text].length - 1; if (q !== lead && Math.abs(Math.log(f.em / em)) < 0.3 && k > 0) { const wide = q.ink.w / s.px; q.font = { ...f, em, spacing: Math.max(-0.12, Math.min(0.9, (wide / em - wide / f.em) / k + f.spacing)), base: lead.font.base }; q.base = lead.base; } }
    return out;
  }
  private rows = 0;

  /** Lines that stand under each other in the same look, for the same time, are one text. */
  private blocks(ls: Seen[]): Seen[][] {
    const out: Seen[][] = [], left = new Set([...ls].sort((a, b) => a.ink.cy - b.ink.cy)), near = (a: Seen, b: Seen) => {
      if (a.row || b.row) return false; // pieces of a line are placed one by one
      // Two lines of one text may have been matched with two similar fonts: does the other's font do as well?
      if (a.font.font !== b.font.font && a.read.script === b.read.script) {
        const [good, poor] = a.font.fit * a.read.text.length > b.font.fit * b.read.text.length ? [a, b] : [b, a], f = fontsOf(poor.read.text, poor.look, poor.read.script, 0, [[good.font.font, good.font.weight, good.font.italic]])[0];
        if (f && f.fit > poor.font.fit - 0.12 && f.fit > 0.4) poor.font = f;
      }
      const ea = a.font.em * a.px, eb = b.font.em * b.px, down = across(b) - across(a);
      const typed = b.start > a.start && b.start - a.start < 1.2 && Math.abs(a.end - b.end) < 0.2; // the next line of something typed starts later
      if ((Math.abs(a.start - b.start) > 0.36 && !typed) || Math.abs(a.end - b.end) > 0.36 || Math.abs(a.track.box.a - b.track.box.a) > 0.05 || Math.abs(Math.log(ea / eb)) > 0.13 || down < ea * 0.75 || down > ea * 2.1) return false;
      if (gapOf(a.look.fill, b.look.fill) > 45 || (!!a.look.edge !== !!b.look.edge && a.font.font !== b.font.font) || !!a.look.box !== !!b.look.box || a.font.font !== b.font.font || a.read.script !== b.read.script) return false;
      const A = side(a), B = side(b), tol = ea * 0.35; return Math.abs(A[0] - B[0]) < tol || Math.abs(A[1] - B[1]) < tol || Math.abs(A[0] + A[1] - B[0] - B[1]) < tol * 2;
    };
    while (left.size) { const g = [left.values().next().value!]; left.delete(g[0]); for (let go = true; go;) { go = false; for (const s of left) if (near(g[g.length - 1], s)) { g.push(s); left.delete(s); go = true; break; } } out.push(g); }
    return out;
  }

  /** One text clip out of the lines of a block: first the stretches of video that are needed to tell its first and last moment and its moves, then, with those at hand, the rest. */
  private prepare(ls: Seen[], all: Seen[][]): { spans: [number, number][]; run: () => Promise<FoundText> } {
    const F = this.frames, f0 = F[0], [PW, PH] = this.page(), up = PW / f0.w, a = ls.reduce((p, q) => (q.font.fit * q.read.text.length > p.font.fit * p.read.text.length ? q : p)), text = ls.map((l) => l.read.text).join('\n');
    if (ls.length > 1 && !a.look.edge) { const e = ls.filter((l) => l.look.edge); if (e.length * 2 >= ls.length) a.look = { ...a.look, edge: e[0].look.edge, edgeW: (e[0].look.edgeW * a.look.h) / e[0].look.h }; }
    // An outline or a shadow about as dark as what lies around cannot be told from it, and would show on another picture. Then the letters are plain.
    if (!a.look.hollow && (a.look.edge || a.look.shadow)) { const k = a.look, C = this.ground(a), dark = a.end - a.start < 1.5 && (C[0] < 60 || k.shadow < 0.6); a.look = { ...k, edge: k.edge && gapOf(k.edge, C) < 60 ? null : k.edge, shadow: dark ? 0 : k.shadow }; }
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
    const base0: Clip = clipOf(style, { start: a.start, dur: Math.max(0.1, a.end - a.start), x: cx / PW - 0.5, y: cy / PH - 0.5, rotation: +((ang * 180) / Math.PI).toFixed(1), animInDur: 0.5, animOutDur: 0.5 });
    const { spans, run } = this.moves(base0, ls, all, PW, PH);
    return { spans, run: async () => {
    const base = await run();
    // Nothing is there longer than its letters show; only what is still half faded gets a little more.
    if (!base.animLoop) { const r = ls.map((l) => this.shown(l, base.start, base.start + base.dur)); if (r.every((q) => q)) {
      const from = Math.min(...r.map((q) => q![0])) - (base.animIn ? base.animInDur * 0.5 : 0), to = Math.max(...r.map((q) => q![1])) + (base.animOut ? base.animOutDur * 0.5 : 0), end = base.start + base.dur;
      if (from > base.start + 0.02 && from < end) { base.start = from; if (from - base.start > 0.3) base.animIn = ''; } if (to < end - 0.02 && to > base.start) { if (end - to > 0.3) base.animOut = ''; base.dur = to - base.start; } else base.dur = end - base.start;
    } }
    if (Math.abs(base.scale - 1) > 0.005) { base.text = { ...style, size: Math.max(8, Math.round(style.size * base.scale)) }; }
    const conf = ls.reduce((q, l) => q + l.read.conf * l.read.text.length, 0) / Math.max(1, ls.reduce((q, l) => q + l.read.text.length, 0)), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    return { text, start: +base.start.toFixed(3), end: +(base.start + base.dur).toFixed(3), x: base.x + 0.5, y: base.y + 0.5, w: (w * up) / PW, h: (h * up) / PH, rot: base.rotation, style: base.text!, animIn: base.animIn, animInDur: base.animInDur, animOut: base.animOut, animOutDur: base.animOutDur, animLoop: base.animLoop, confidence: +conf.toFixed(2), ...(conf < 0.8 ? { note: 'Some letters are a guess. Check the words.' } : {}), ...(a.row ? { row: a.row } : {}) };
    } };
  }

  /** A line whose letters change their look for a while and come back, or disappear in between, is cut into texts that follow each other. */
  private async changes(ls: Seen[], f: FoundText, all: Seen[]): Promise<FoundText[]> {
    const F = this.frames, s = ls[0], runs: [number, number][] = [];
    if (ls.length > 1 || f.animLoop || s.look.hollow || !this.o.more) return [f];
    const inside = s.clear.filter(([i]) => F[i].t > f.start + (f.animIn ? f.animInDur : 0) && F[i].t < f.end - (f.animOut ? f.animOutDur : 0));
    for (const [i, v] of inside) if (v < 0.5) { const l = runs[runs.length - 1]; if (l && i - l[1] <= 2) l[1] = i; else runs.push([i, i]); }
    this.o.log?.('steady', { text: f.text, runs, v: inside.map(([i, v]) => `${F[i].t.toFixed(2)}:${v.toFixed(2)}`).join(' ') });
    if (!runs.length || inside.length < 4) return [f];
    // Room for wider and taller letters, but not for the lines above and below.
    const W = F[0].w, tall = s.ink.h * 1.3, b: Box = { ...s.track.box, w: s.ink.w * 1.45 + tall * 0.5, h: tall * (1 + (2 * PAD) / ROWS) }, h = ROWS + 2 * PAD, w = Math.min(900, Math.round((b.w / b.h) * h)), n = w * h, parts: { a: number; z: number; m: Float32Array; k: number; ps: Patch[] }[] = [];
    b.cx = s.ink.cx; b.cy = s.ink.cy;
    const near = new Uint8Array(n); // rows of the lines above and below
    for (const o of all) if (o !== s && Math.abs(o.track.box.a - b.a) < 0.05 && Math.min(o.end, s.end) > Math.max(o.start, s.start) && kin(o.read.text, s.read.text) < 0.7) { const v = ((-(o.ink.cx - b.cx) * Math.sin(b.a) + (o.ink.cy - b.cy) * Math.cos(b.a)) / b.h) * h + h / 2, half = ((o.ink.h / b.h) * h) / 2 + 2; if (Math.abs(v - h / 2) > half + ((s.ink.h / b.h) * h) * 0.3) for (let y = Math.max(0, Math.floor(v - half)); y < Math.min(h, v + half); y++) near.fill(1, y * w, (y + 1) * w); }
    const like = (p: Patch) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) if (!near[i]) o[i] = Math.max(0, 1 - gapOf([p.d[i], p.d[n + i], p.d[2 * n + i]], s.look.fill) / 60); return o; }, agree = (p: Float32Array, q: Float32Array) => { let x = 0, y = 0, z = 0; for (let i = 0; i < n; i++) { x += p[i] * q[i]; y += p[i] * p[i]; z += q[i] * q[i]; } return x / Math.sqrt(y * z + 1e-6); };
    const usual = like(cut(F[s.track.ref], b, w, h)), full = usual.reduce((x, y) => x + y, 0), out: FoundText[] = []; let from = f.start, first = true;
    const piece = (a: number, z: number, o: Partial<FoundText> = {}) => { if (z - a > 0.03) { out.push({ ...f, start: +a.toFixed(3), end: +z.toFixed(3), animIn: first ? f.animIn : '', animOut: '', ...o }); first = false; } };
    for (const [i0, i1] of runs) {
      parts.length = 0;
      for (let t = F[Math.max(0, i0 - 1)].t; t <= F[Math.min(F.length - 1, i1 + 1)].t + 1e-3; t += 1 / 30) {
        const fr = await this.frameAt(t, W); if (!fr) continue; const q = cut(fr, b, w, h), m = like(q), l = parts[parts.length - 1];
        if (l && agree(m, l.m) > 0.86) { for (let i = 0; i < n; i++) l.m[i] = (l.m[i] * l.k + m[i]) / (l.k + 1); l.k++; l.z = t; if (l.ps.length < 3) l.ps.push(q); } else parts.push({ a: t, z: t, m, k: 1, ps: [q] });
      }
      for (const [k, p] of parts.entries()) {
        const mass = p.m.reduce((x, y) => x + y, 0) / full, z = k + 1 < parts.length ? parts[k + 1].a : p.z + 1 / 30;
        if (agree(p.m, usual) > 0.84 || (p.k < 2 && mass > 0.3)) continue; // as always, or a single passing frame
        if (mass < 0.25) { if (z - p.a > 0.1) { piece(from, p.a); from = z; } continue; } // gone for a moment
        const look = lookOf(p.ps, PAD, s.look.fill, near)[0], font = look && fontsOf(f.text, look, s.read.script, slantOf(look), s.read.script === 'latin' ? EVERY : undefined)[0], hit = font && { font }; this.o.log?.('part', { a: +p.a.toFixed(2), z: +z.toFixed(2), mass: +mass.toFixed(2), font: hit?.font }); if (this.o.log && look) this.o.log('cut', { ps: p.ps, look });
        if (!hit || hit.font.fit < (parts.length > 3 || (p.k > 2 && agree(p.m, usual) < 0.6) ? 0.12 : 0.35)) continue; // letters that are plainly other ones, or many looks in a row are a flicker of fonts, and a rough match is better than none
        const o = s.font, g = hit.font; if (g.font === o.font && g.weight === o.weight && g.italic === o.italic && Math.abs(Math.log((g.em * (b.h / h)) / (o.em * s.px))) < 0.12) continue; // the same after all
        const [PW, PH] = this.page(), up = PW / W, st: TextStyle = { ...DEFAULT_TEXT, ...f.style, ...styleOf(look, hit.font, (b.h / h) * up, !!f.style.upper), text: f.text, color: f.style.color!, shadow: f.style.shadow!, shadowColor: f.style.shadowColor! }, ib = inkBox(look.letters, w, h, 0.5)!, ink = inkOf(st, PW, PH);
        piece(from, p.a); const cx = b.cx + (((ib[0] + ib[2]) / 2 - w / 2) * b.w) / w, cy = b.cy + (((ib[1] + ib[3]) / 2 - h / 2) * b.h) / h;
        piece(p.a, z, { style: st, x: (cx * up - ink.dx) / PW, y: (cy * up - ink.dy) / PH, w: ((ib[2] - ib[0]) * b.w * up) / w / PW, h: ((ib[3] - ib[1]) * b.h * up) / h / PH }); from = z;
      }
    }
    if (!out.length) return [f];
    piece(from, f.end); const last = out[out.length - 1]; last.animOut = f.animOut; return out;
  }

  /** The moment between two frames where the first words show up, or the last ones are gone. */
  private async turn(ls: Seen[], a: number, b: number, end: boolean): Promise<number> {
    const l = ls[0], { w, h, letters, fill, accent } = l.look, box = { ...l.track.box, w: w * l.px, h: h * l.px }, own: number[] = []; letters.forEach((v, i) => { if (v > 0.9) own.push(i); });
    const count = (f: Frame) => { const q = f.w / this.frames[0].w, p = cut(f, { cx: box.cx * q, cy: box.cy * q, w: box.w * q, h: box.h * q, a: box.a }, w, h), n = w * h; let k = 0; for (const j of own) { const v = [p.d[j], p.d[n + j], p.d[2 * n + j]]; if (Math.min(gapOf(v, fill), accent ? gapOf(v, accent) : 1e9) < 50) k++; } return k; };
    const get = async (t: number) => this.strip.get(Math.round(t * 30)) ?? this.frameAt(t, this.frames[0].w), A = await get(a), B = await get(b); if (!A || !B) return (a + b) / 2;
    const p = count(A), q = count(B); for (let t = a + 1 / 30; t < b; t += 1 / 30) { const f = await get(t); if (f && (end ? count(f) < (p + q) / 2 : count(f) > (p + q) / 2)) return t; }
    return b;
  }

  /** Words in two colours: whether they light up one after the other, by looking at every word at every moment. */
  private sung(ls: Seen[], c: Clip): { id: string; plain: Yuv; lit: Yuv } | null {
    const l0 = ls.find((l) => l.look.accent)!, A = l0.look.fill, B = l0.look.accent!, F = this.frames, state: { t: number; w: number; s: number }[] = []; let words = 0;
    for (const l of ls) {
      const { w, h, letters } = l.look, ib = inkBox(letters, w, h, 0.5), ws = l.read.text.split(/\s+/), box = { ...l.track.box, w: w * l.px, h: h * l.px }; if (!ib) return null;
      const L = layoutText({ ...DEFAULT_TEXT, ...c.text!, text: l.read.text, size: 40, bgOn: false }, 1e5), x0 = L.pieces[0]?.x ?? 0, x1 = Math.max(...L.pieces.map((p) => p.x + p.w)), own: number[][] = ws.map(() => []), k = (ib[2] - ib[0]) / Math.max(1, x1 - x0);
      for (let y = 0; y < h; y++) for (let x = ib[0]; x < ib[2]; x++) { const i = y * w + x; if (letters[i] < 0.9) continue; const u = (x + 0.5 - ib[0]) / k + x0, q = L.pieces.find((p) => u >= p.x && u < p.x + p.w); if (q && own[q.word]) own[q.word].push(i); }
      for (let i = l.track.from; i <= l.track.to; i++) {
        if (F[i].t < c.start || F[i].t > c.start + c.dur) continue; const p = cut(F[i], box, w, h), n = w * h;
        own.forEach((o, q) => { let a = 0, b = 0; for (const j of o) { const v: Yuv = [p.d[j], p.d[n + j], p.d[2 * n + j]], d = gapOf(v, A), e = gapOf(v, B); if (d < e && d < 70) a++; else if (e < 70) b++; } if (o.length > 6) state.push({ t: F[i].t, w: words + q, s: a + b < o.length * 0.45 ? 2 : b > a ? 1 : 0 }); });
      }
      words += ws.length;
    }
    if (words < 2 || state.length < words * 3) return null;
    const at = (t: number) => Math.min(words - 1, Math.floor(((t - c.start) / c.dur) * words)), ways: [string, (w: number, k: number) => number][] = [['karaoke', (w, k) => (w === k ? 1 : 0)], ['sing', (w, k) => (w <= k ? 1 : 0)], ['wordpop', (w, k) => (w < k ? 0 : w === k ? 1 : 2)]];
    let best = { id: '', v: 0, swap: false }; for (const [id, f] of ways) for (const swap of [false, true]) { let ok = 0; for (const q of state) { const s = swap && q.s < 2 ? 1 - q.s : q.s; if (s === f(q.w, at(q.t))) ok++; } if (ok / state.length > best.v) best = { id, v: ok / state.length, swap }; }
    let calm = 0; for (let w = 0; w < words; w++) { const m = state.filter((q) => q.w === w), n = [0, 1, 2].map((v) => m.filter((q) => q.s === v).length); calm += Math.max(...n); }
    this.o.log?.('sung', { ...best, calm: calm / state.length });
    return best.v > 0.72 && best.v > calm / state.length + 0.08 ? { id: best.id, plain: best.swap ? B : A, lit: best.swap ? A : B } : null;
  }

  /** Watches the text closely around its first and last moment, and loosely in between. */
  private moves(base: Clip, ls: Seen[], all: Seen[][], PW: number, PH: number): { spans: [number, number][]; run: () => Promise<Clip> } {
    const F = this.frames, W = F[0].w, a = ls[0], look = a.look, H = Math.round((MAP * F[0].h) / W), m = new Mover(PW, PH, H), ink: Ink = { colours: look.hollow ? [look.edge!] : look.fill2 ? [look.fill, look.fill2, mix(look.fill, look.fill2)] : look.accent ? [look.fill, look.accent] : [look.fill], tall: Math.min(0.2, a.track.box.h / W) };
    const bs = ls.map((l) => ({ y: l.ink.cy, r: (Math.abs(Math.sin(l.track.box.a)) * l.ink.w) / 2 + l.ink.h / 2 })), reach = (k: number): [number, number] => [(Math.min(...bs.map((b) => b.y - b.r)) - a.ink.h * k) / F[0].h, (Math.max(...bs.map((b) => b.y + b.r)) + a.ink.h * k) / F[0].h];
    const memo = new Map<number, Shown>(), map = (i: number) => { let q = memo.get(i); if (!q) memo.set(i, (q = seenIn(F[i], ink, MAP, reach(2.5)))); return q; };
    let from = Math.min(...ls.map((l) => l.track.from)), to = Math.max(...ls.map((l) => l.track.to)); const ref = a.track.ref, last = F.length - 1;
    const mids = [...new Set(Array.from({ length: 7 }, (_, k) => Math.round(from + ((to - from) * (k + 1)) / 8)))].filter((i) => i >= from && i <= to), fill = m.rest(base, mids.map(map)); let rest = fill;
    if (look.edge && !look.hollow) { m.body = true; ink.edge = look.edge; memo.clear(); rest = m.rest(base, mids.map(map)); if (rest > fill) { m.body = false; ink.edge = null; memo.clear(); rest = fill; } }
    // Other words in the same place before and after: their time is not ours.
    const others = all.filter((b) => b !== ls).flat().filter((l) => Math.abs(l.ink.cy - a.ink.cy) < (l.ink.h + a.ink.h) * 0.45 && Math.abs(l.ink.cx - a.ink.cx) < (l.ink.w + a.ink.w) / 2);
    const fences = ls.flatMap((l) => (l.fence ? [l.fence] : []));
    const floor = Math.max(0, ...fences.map((f) => f[0]), ...others.filter((l) => l.track.to <= from).map((l) => l.track.to)), ceil = Math.min(last, ...fences.map((f) => f[1]), ...others.filter((l) => l.track.from >= to).map((l) => l.track.from));
    const off = (i: number) => m.rest(base, [map(i)]), early = Math.min(...ls.map((l) => l.early));
    // Where the maps are clear they know better than the edges when nothing is there.
    if (rest < 0.3) { while (from < ref && off(from) > rest + 0.33) from++; while (to > ref && off(to) > rest + 0.33) to--; }
    // Small letters are often found for a moment only. They stand as long as the maps look the same, if there is an end to that.
    if (rest < 0.35 && a.ink.h < W * 0.06) { let i = from; while (i > floor && off(i - 1) < rest + 0.06) i--; if (i > floor && i < from && off(i - 1) > rest + 0.12) from = i; i = to; while (i < ceil && off(i + 1) < rest + 0.06) i++; if (i < ceil && i > to && off(i + 1) > rest + 0.12) to = i; }
    let i1 = from; while (i1 < Math.min(ref, from + 8) && (off(i1) > rest + 0.12 || (i1 < ref && off(i1 + 1) > rest + 0.12))) i1++;
    let i0 = Math.max(floor, from - 1); while (i0 > floor && i0 > i1 - 10 && (F[i0].t > early - 0.2 || off(i0) < off(i0 - 1) - 0.06)) i0--;
    i0 = Math.max(floor, Math.min(i0, from - Math.round(0.5 / this.gap)));
    let j1 = to; while (j1 > Math.max(ref, to - 8) && (off(j1) > rest + 0.12 || (j1 > ref && off(j1 - 1) > rest + 0.12))) j1--;
    let j0 = Math.min(ceil, to + 1); while (j0 < ceil && j0 < j1 + 10 && off(j0) < off(j0 + 1) - 0.06) j0++;
    j0 = Math.min(ceil, Math.max(j0, to + Math.round(0.5 / this.gap)));
    // A quick word does no more than pop up where it stands; only around there is looked at.
    const short = F[to].t - F[from].t < 0.75, rows: [number, number] = short ? reach(1.5) : [0, 1];
    const dense = ([t0, t1]: [number, number]) => { const o: Shown[] = []; for (let n = Math.ceil(t0 * 30 - 0.01); n <= t1 * 30 + 0.01; n++) { const f = this.strip.get(n); if (f) o.push(seenIn(f, ink, MAP, rows)); } return o; };
    const spans: [number, number][] = [[F[i0].t, F[Math.min(last, i1 + 2)].t], [F[Math.max(0, j1 - 2)].t, F[j0].t]];
    return { spans, run: async () => {
    const end = this.o.duration || F[last].t, A = this.o.more ? dense(spans[0]) : Array.from({ length: i1 + 2 - i0 }, (_, k) => map(Math.min(last, i0 + k)));
    this.o.log?.('ends', { text: ls[0].read.text, from: F[from].t, to: F[to].t, rest: +rest.toFixed(2), in: [i0, i1].map((i) => F[i].t), out: [j1, j0].map((i) => F[i].t), off: Array.from({ length: i1 - i0 + 1 }, (_, k) => +off(i0 + k).toFixed(2)) });
    const clip: Clip = { ...base }, brief = short; let stop = clip.start + clip.dur;
    // Words that light up in turn are told first: words that come one by one would otherwise look like a way in.
    const g = this.gap / 2, sung = ls.some((l) => l.look.accent) ? this.sung(ls, { ...base, start: from ? F[from].t - g : 0, dur: F[to].t + g - (from ? F[from].t - g : 0) }) : null;
    if (sung) {
      Object.assign(clip, { animLoop: sung.id, text: { ...clip.text!, color: hex(...sung.plain), highlight: hex(...sung.lit) } });
      if (sung.id === 'wordpop') { clip.start = from ? await this.turn(ls, F[from - 1].t, F[from].t, false) : 0; stop = to >= last ? this.o.duration || F[last].t : await this.turn(ls, F[to].t, F[to + 1].t, true); clip.dur = Math.max(0.1, stop - clip.start); return clip; }
    }
    if (from === 0) clip.start = 0; else { const e = m.edge(base, A, false, rest, brief); clip.start = Number.isNaN(e.edge) ? await this.turn(ls, F[from - 1].t, F[from].t, false) : Math.max(0, e.edge); clip.animIn = e.id; clip.animInDur = e.dur; }
    if (to >= last) stop = end; else {
      const B = this.o.more ? dense(spans[1]) : Array.from({ length: j0 - j1 + 2 }, (_, k) => map(Math.max(0, j1 - 1 + k)));
      const e = m.edge(base, B, true, rest, brief); stop = Number.isNaN(e.edge) ? await this.turn(ls, F[to].t, F[to + 1].t, true) : Math.min(end, e.edge); clip.animOut = e.id; clip.animOutDur = e.dur;
    }
    // Other words stood here before, or do after: that much is certain.
    if (floor > 0) clip.start = Math.min(Math.max(clip.start, F[floor].t), F[from].t); if (ceil < last) stop = Math.max(Math.min(stop, F[ceil].t), F[to].t);
    clip.dur = Math.max(0.05, stop - clip.start); clip.animInDur = Math.min(clip.animInDur, clip.dur); clip.animOutDur = Math.min(clip.animOutDur, clip.dur);
    // The time in between, away from both ends. Letters that look quite different now and then blink, or change their font: they do not float or sway.
    const odd = ls[0].clear.filter((c) => c[1] < 0.5 && F[c[0]].t > clip.start + 0.1 && F[c[0]].t < stop - 0.1).length > 1;
    const t0 = clip.start + (clip.animIn ? clip.animInDur : 0), t1 = stop - (clip.animOut ? clip.animOutDur : 0), mid = F.map((f, i) => ({ i, t: f.t })).filter((q) => q.t > t0 + 0.02 && q.t < t1 - 0.02);
    if (mid.length > 3) { const use = Array.from({ length: Math.min(14, mid.length) }, (_, k) => mid[Math.round((k * (mid.length - 1)) / Math.max(1, Math.min(14, mid.length) - 1))].i), still = { ...clip, animIn: '', animOut: '' };
      if (sung) return clip;
      const r = m.loop(still, use.map(map), F[ref].t, rest); if (r.id && (!odd || ['blink', 'flicker', 'glitch', 'breathe'].includes(r.id))) Object.assign(clip, { animLoop: r.id, scale: r.clip.scale, x: r.clip.x, y: r.clip.y, rotation: r.clip.rotation }); }
    return clip;
    } };
  }
}

const across = (l: Seen) => -l.ink.cx * Math.sin(l.track.box.a) + l.track.box.cy * Math.cos(l.track.box.a) + (l.ink.cx - l.track.box.cx) * Math.sin(l.track.box.a) + l.base;
/** Left and right end of the ink along the writing. */
const side = (l: Seen): [number, number] => { const u = l.ink.cx * Math.cos(l.track.box.a) + l.ink.cy * Math.sin(l.track.box.a); return [u - l.ink.w / 2, u + l.ink.w / 2]; };
const gapOf = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * 1.5, (a[2] - b[2]) * 1.5);
const mix = (a: [number, number, number], b: [number, number, number]): [number, number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
/** Throws out what is not writing, and joins half-finished sightings of a line (while it flies in or is typed) with the finished one. */
const tidy = (ls: Seen[], why?: (x: string) => void): Seen[] => {
  const firm = (s: Seen) => s.read.script === 'latin' && s.read.known > 0.8 && s.read.conf > 0.88 && plain(s.read.text).length > 2 && s.look.score > 0.3;
  const worth = (s: Seen) => (s.track.hits.length < 2 ? 0.75 : 1) * s.read.conf * Math.max(s.font.fit, s.read.conf > 0.85 && ((plain(s.read.text).length > 3 && s.ink.w > s.ink.h * 4) || (s.read.known > 0.9 && s.read.conf > 0.93)) ? 0.4 : 0) * Math.min(1, s.look.score * 1.5) * (s.read.script !== 'latin' && [...plain(s.read.text)].length < 4 && s.font.fit < 0.68 ? 0.4 : 1) * (s.read.known > 0.9 && s.read.conf > 0.93 ? 1 : Math.min(1, 0.5 + (s.track.to - s.track.from) * 0.2)), gone = new Set<Seen>(), by = [...ls].sort((a, b) => worth(b) * plain(b.read.text).length - worth(a) * plain(a.read.text).length);
  for (const [k, s] of by.entries()) {
    if (gone.has(s)) continue;
    for (const o of by.slice(k + 1)) {
      if (gone.has(o)) continue;
      const before = s.start - o.end, after = o.start - s.end, close = Math.max(before, after) < 0.4, close2 = Math.hypot(o.ink.cx - s.ink.cx, o.ink.cy - s.ink.cy) < s.ink.h * 1.5 + Math.abs(s.ink.w - o.ink.w) * 0.6, inRow = Math.abs(o.ink.cy - s.ink.cy) < Math.max(s.ink.h, o.ink.h) * 0.8 && Math.abs(o.ink.cx - s.ink.cx) < (s.ink.w + o.ink.w) / 2;
      if (!close && !(Math.max(before, after) < 0.8 && inRow && s.read.text === o.read.text && Math.hypot(o.ink.cx - s.ink.cx, o.ink.cy - s.ink.cy) < s.ink.h * 0.2)) continue;
      if (inRow && firm(s) && firm(o) && kin(o.read.text, s.read.text) < 0.6) continue; // fast words may lie over each other for a moment
      const over = Math.min(s.end, o.end) - Math.max(s.start, o.start); // the same place cannot hold two lines at once
      if (inRow && over > (o.end - o.start) * 0.5 && Math.abs(o.ink.cy - s.ink.cy) < Math.max(s.ink.h, o.ink.h) * 0.5 && Math.min(s.ink.cx + s.ink.w / 2, o.ink.cx + o.ink.w / 2) - Math.max(s.ink.cx - s.ink.w / 2, o.ink.cx - o.ink.w / 2) > o.ink.w * 0.5) { if (kin(o.read.text, s.read.text) >= 0.6) s.votes.push(...o.votes); why?.(`${o.read.text}@${o.start.toFixed(1)} is ${s.read.text}@${s.start.toFixed(1)}-${s.end.toFixed(1)}`); gone.add(o); continue; }
      const k2 = kin(o.read.text, s.read.text), short = o.track.to - o.track.from <= 4, whole = plain(o.read.text) === plain(s.read.text), sizes = Math.abs(Math.log((o.font.em * o.px) / (s.font.em * s.px)));
      if (whole && inRow && sizes < 0.06 && gapOf(o.look.fill, s.look.fill) < 40 && (o.font.font === s.font.font || Math.abs(o.font.fit - s.font.fit) < 0.12)) { s.track = { ...s.track, from: Math.min(s.track.from, o.track.from), to: Math.max(s.track.to, o.track.to), hits: [...s.track.hits, ...o.track.hits] }; s.start = Math.min(s.start, o.start); s.end = Math.max(s.end, o.end); s.twins.push(o.look); s.votes.push(...o.votes); gone.add(o); continue; }
      // Part of the same words, or a poor reading of something in the same place just before or after.
      const lap = Math.min(s.end, o.end) - Math.max(s.start, o.start) > 0.2;
      // The same word a little further on: it moves, or the camera does.
      if (whole && Math.max(before, after) < 0.35 && sizes < 0.4 && Math.hypot(o.ink.cx - s.ink.cx, o.ink.cy - s.ink.cy) < s.ink.h * 3 + s.ink.w * 0.6 && gapOf(o.look.fill, s.look.fill) < 60) { s.track = { ...s.track, from: Math.min(s.track.from, o.track.from), to: Math.max(s.track.to, o.track.to) }; s.start = Math.min(s.start, o.start); s.end = Math.max(s.end, o.end); s.votes.push(...o.votes); gone.add(o); continue; }
      if (!lap && short && (k2 > 0.75 && plain(o.read.text).length < plain(s.read.text).length + 2 && (inRow || close2) || (inRow && Math.abs(o.ink.cy - s.ink.cy) < Math.max(s.ink.h, o.ink.h) * 0.5 && !(o.read.known > 0.8 && o.read.conf > 0.9) && sizes < 0.5 && worth(o) < 0.3))) { if (before > -0.35) s.early = Math.min(s.early, o.start); if (before > -0.05 && s.read.text.startsWith(`${o.read.text} `)) { s.track = { ...s.track, from: Math.min(s.track.from, o.track.from) }; s.start = Math.min(s.start, o.start); } why?.(`${o.read.text}@${o.start.toFixed(1)} part of ${s.read.text}@${s.start.toFixed(1)}-${s.end.toFixed(1)}`); gone.add(o); }
    }
  }
  // Several readings of the same length: every letter is put to the vote.
  for (const s of ls) {
    const a = [...s.read.text], all = s.votes.filter((o) => [...o.text].length === a.length); if (gone.has(s) || all.length < 3 || s.read.known > 0.95) continue;
    s.read.text = a.map((_, i) => { const n = new Map<string, number>(); for (const o of all) { const c = [...o.text][i]; n.set(c, (n.get(c) ?? 0) + o.v); } return [...n].sort((x, y) => y[1] - x[1])[0][0]; }).join('');
  }
  // An outline that several looks at the same line agree on is there, even if the best one missed it.
  for (const s of ls) { const e = s.twins.filter((l) => l.edge); if (!s.look.edge && e.length >= (s.twins.length + 1) * 0.35) { const l = e[0]; s.look = { ...s.look, edge: l.edge, edgeW: (l.edgeW * s.look.h) / l.h }; } }
  return ls.filter((s) => !gone.has(s) && (worth(s) > 0.3 || firm(s) || (worth(s) > 0.16 && s.track.to - s.track.from > 3 && s.read.text.length > 2)) && plain(s.read.text).length > 0);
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
/** How strong the edges under a box are: blurred and half faded letters have weak ones. */
const vivid = (f: Frame, b: Box): number => { const h = 28, w = Math.max(12, Math.min(260, Math.round((b.w / b.h) * h))), p = cut(f, b, w, h, false).d; let s = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, u = p[i + 1] - p[i - 1], v = p[i + w] - p[i - w]; s += u * u + v * v; } return Math.sqrt(s / (w * h)); };
/** The grey part of a frame at half its size. */
const half = (f: Frame): Still => { const w = f.w >> 1, h = f.h >> 1, y = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * 2 * f.w + i * 2; y[j * w + i] = (f.y[k] + f.y[k + 1] + f.y[k + f.w] + f.y[k + f.w + 1]) >> 2; }
  const W = w >> 1, H = h >> 1, N = W * H, c = new Uint8Array(N * 2); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * 2 * f.uw + i * 2; c[j * W + i] = (f.u[k] + f.u[k + 1] + f.u[k + f.uw] + f.u[k + f.uw + 1]) >> 2; c[N + j * W + i] = (f.v[k] + f.v[k + 1] + f.v[k + f.uw] + f.v[k + f.uw + 1]) >> 2; }
  return { t: f.t, w, h, y, c }; };
/** A line cut out with room around it. */
const around = (f: Frame, b: Box): Patch => cut(f, { ...b, w: b.w + (2 * PAD * b.h) / ROWS, h: b.h * (1 + (2 * PAD) / ROWS) }, Math.min(1100, Math.round((b.w * ROWS) / b.h) + 2 * PAD), ROWS + 2 * PAD);
/** The two frames' content under one box, small enough to compare quickly. */
const same = (a: Frame, b: Frame, x: Box, y: Box = x) => { const h = 20, w = Math.max(12, Math.min(200, Math.round((x.w / x.h) * h))); return likeness(cut(a, x, w, h, false), cut(b, { ...x, cx: y.cx, cy: y.cy }, w, h, false)); };

/** Edges of a frame on a coarse map, to notice cheaply when something new has come to stay. */
const edgesOf = (f: Frame) => {
  const w = f.w >> 1, h = f.h >> 1, d = new Int16Array(w * h * 2);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = (y * f.w + x) * 2, j = (y * w + x) * 2; d[j] = f.y[i + 2] - f.y[i - 2]; d[j + 1] = f.y[i + 2 * f.w] - f.y[i - 2 * f.w]; }
  return { w, h, d };
};
type Edges = ReturnType<typeof edgesOf>;
const CELL = 16;
/** Small areas that hold many strong edges which stay from `a` to `b` and were not there at `old`, as the row each begins at: letters do that, moving pictures hardly ever. */
const fresh = (a: Edges, b: Edges, old: Edges): number[] => {
  const A = a.d, B = b.d, O = old.d, C = CELL, cw = Math.ceil(a.w / C), cell = new Uint16Array(cw * Math.ceil(a.h / C)), out: number[] = [];
  for (let i = 0; i < A.length; i += 2) {
    const p = A[i], q = A[i + 1], s = p * p + q * q; if (s < 3600) continue;
    const r = B[i] - p, t = B[i + 1] - q; if (r * r + t * t > s * 0.05) continue;
    const u = O[i] - p, v = O[i + 1] - q; if (u * u + v * v > s * 0.6) { const k = i >> 1, j = ((((k / a.w) | 0) / C) | 0) * cw + (((k % a.w) / C) | 0); if (++cell[j] === 23) out.push(((j / cw) | 0) * C * 2); }
  }
  return out;
};

/**
 * Walks through the frames, looks for writing where something new stays in place, and follows each line for as long as it is there.
 * `has` waits for a frame and says whether there is one: the end of the video may still be on its way.
 */
const follow = async (F: Frame[], has: (i: number) => Promise<boolean>, find: (f: Frame, y0: number, y1: number, whole: boolean, light: boolean) => Promise<Line[]>, slow: () => boolean, told: (i: number) => void): Promise<{ tracks: Track[]; looks: number; area: number }> => {
  interface Live { hits: { i: number; b: Line }[]; from: number; to: number; gone: number }
  const all: Live[] = [], alive = new Set<Live>(); let last = -1, whole0 = 0, words = -99, light0 = -9, looks = 0, area = 0, lost: { i: number; y0: number; y1: number }[] = [], here = edgesOf(F[0]); const past: Edges[] = [];
  for (let i = 0; i < F.length; i++) {
    const more = await has(i + 1), next = more ? edgesOf(F[i + 1]) : here, H = F[i].h;
    for (const t of [...alive]) { const b = t.hits[t.hits.length - 1].b, h = t.hits[t.hits.length - 1]; if (same(F[h.i], F[i], h.b) > 0.5) { t.to = i; t.gone = 0; } else { const r = (Math.abs(Math.sin(b.a)) * b.w + b.h) / 2; lost.push({ i, y0: b.cy - r, y1: b.cy + r }); if (++t.gone > 1) alive.delete(t); } }
    lost = lost.filter((l) => i - l.i < (slow() ? 1 : 2));
    const whole = last < 0 || F[i].t - F[whole0].t > 1.1 || !more, news = whole ? [] : fresh(here, next, past[0]);
    // Where there have been words a moment ago more may come, thin or half faded, which the test above is blind to: such frames are looked at small, but whole.
    const F1 = Math.round(1.6 / Math.max(0.05, F[i].t - (F[i - 1]?.t ?? -1))), known = lost.length || news.length > (slow() ? 1.6 : 1), rows = [...lost.map((l) => l.y1 - l.y0)].reduce((a, b) => a + b, 0) + news.length * CELL * 2, light = !whole && i - words < F1 && i - light0 >= (slow() ? 3 : 1) && !(known && rows < H * 0.25 && light0 === i - 1);
    if (whole || light || known) {
      // Between two looks at the whole frame, only the rows where something changed are searched.
      let y0 = 0, y1 = H; if (light) light0 = i; else if (!whole) { const m = Math.round(H * 0.07); y0 = Math.max(0, Math.floor(Math.min(...lost.map((l) => l.y0), ...news) - m)); y1 = Math.min(H, Math.ceil(Math.max(...lost.map((l) => l.y1), ...news.map((y) => y + CELL * 2)) + m)); if (y1 - y0 > H * 0.8) { y0 = 0; y1 = H; } }
      if (whole) whole0 = i;
      const lines = await find(F[i], y0, y1, whole, light), pairs: { t: Live; b: Line; v: number }[] = []; looks++; area += ((y1 - y0) / H) * (whole ? 1 : light ? 0.36 : 0.64);
      for (const b of lines) for (const t of alive) {
        const l = t.hits[t.hits.length - 1], q = l.b;
        if (Math.abs(q.a - b.a) > 0.14 || Math.abs(q.cy - b.cy) > Math.min(q.h, b.h) * 0.36 || Math.max(q.h, b.h) > Math.min(q.h, b.h) * 1.7) continue;
        const lap = Math.min(q.cx + q.w / 2, b.cx + b.w / 2) - Math.max(q.cx - q.w / 2, b.cx - b.w / 2); if (lap < Math.min(q.w, b.w) * 0.6) continue;
        const thin = q.w < b.w ? q : b, v = Math.abs(q.w - b.w) < Math.min(q.w, b.w) * 0.25 ? Math.max(same(F[l.i], F[i], q, b), same(F[l.i], F[i], thin)) : same(F[l.i], F[i], thin);
        if (v > 0.45) pairs.push({ t, b, v });
      }
      if (lines.length) words = i; const used = new Set<unknown>();
      for (const p of pairs.sort((x, y) => y.v - x.v)) if (!used.has(p.t) && !used.has(p.b)) { used.add(p.t); used.add(p.b); p.t.hits.push({ i, b: p.b }); p.t.to = i; p.t.gone = 0; }
      for (const b of lines) if (!used.has(b)) { let from = i; while (from > 0 && same(F[i], F[from - 1], b) > 0.5) from--; const t = { hits: [{ i, b }], from, to: i, gone: 0 }; all.push(t); alive.add(t); }
      last = i;
    }
    past.push(here); if (past.length > 2) past.shift(); here = next; told(i);
  }
  return { looks, area, tracks: all.map(({ hits, from, to }) => { const wide = Math.max(...hits.map((h) => h.b.w)), full = hits.filter((h) => h.b.w > wide * 0.93), ref = full[full.length >> 1]; return { hits, box: ref.b, ref: ref.i, from, to }; }) };
};
