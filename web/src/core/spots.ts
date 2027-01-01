// Captions in changing places: a word or two at a time, each somewhere else on the picture and in letters of its own, as
// people lay them out by hand. What is random here comes from a number, so the same number gives the same picture. Nothing
// in this file draws or measures; who calls it says how wide a text is and where faces are.
import { type Clip, type Project, type TextStyle, DEFAULT_TEXT, clamp, clipEnd, newClip, newTrack } from './model.ts';
import { type Word, linesOf, shiftWords, spread, tokens, wordsOf } from './words.ts';

/** What was chosen: which letters, and which colours. */
export interface SpotLook { set: string; tones: string }
/** On a caption clip: the line it was taken from, so that the line can be put together again, and the look it was given. */
export interface Spot extends SpotLook { of: string; /** What it is in a ready style: the thin line, the heavy word and so on. */ part?: string }

/** Numbers from 0 to 1 that only look random. */
export const dice = (seed: number) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export type Dice = () => number;
export const pick = <T,>(r: Dice, l: readonly T[]) => l[Math.min(l.length - 1, Math.floor(r() * l.length))];

// ---------- letters ----------

/** font, weight, size beside the others, and what else: u capitals, i slanted. */
export type Face = [font: string, weight: number, size: number, more?: string];
type Kind = 'clean' | 'slant' | 'heavy' | 'poster' | 'hand' | 'serif';
/** Every kind in every writing. A font is only named where it has the letters, and it has Latin ones besides, so a line that mixes both stays one. */
const FACES: Record<string, Record<Kind, Face[]>> = {
  latin: {
    clean: [['Poppins', 600, 0.92], ['Inter', 700, 0.94], ['Montserrat', 700, 0.9]], slant: [['Montserrat', 900, 0.9, 'i'], ['Poppins', 800, 0.9, 'i']],
    heavy: [['Lilita One', 400, 1.14], ['Archivo Black', 400, 0.92, 'u'], ['Baloo Tamma 2', 800, 1.14]], poster: [['Unbounded', 700, 0.8, 'u'], ['Dela Gothic One', 400, 0.86, 'u'], ['Black Ops One', 400, 0.98, 'u'], ['Anton', 400, 1.16, 'u']],
    hand: [['Permanent Marker', 400, 1, 'u'], ['Caveat Brush', 400, 1.24], ['Rock Salt', 400, 0.8, 'u']], serif: [['Cinzel', 700, 1, 'u'], ['Playfair Display', 700, 1.08, 'i'], ['Abril Fatface', 400, 1.04]],
  },
  kannada: {
    clean: [['Noto Sans Kannada', 600, 0.86], ['Anek Kannada', 700, 0.98]], slant: [['Anek Kannada', 800, 1, 'i']], heavy: [['Baloo Tamma 2', 800, 1.14]], poster: [['Anek Kannada Wide', 800, 0.86]],
    hand: [['Akaya Kanadaka', 400, 1.14]], serif: [['Noto Serif Kannada', 700, 0.86], ['Tiro Kannada', 400, 1.06]],
  },
  hindi: { clean: [['Poppins', 600, 0.92]], slant: [['Poppins', 800, 0.92, 'i']], heavy: [['Baloo 2', 800, 1.1]], poster: [['Rozha One', 400, 1.1]], hand: [['Kalam', 700, 1.02]], serif: [['Tiro Devanagari Hindi', 400, 1.06]] },
  tamil: { clean: [['Noto Sans Tamil', 700, 0.78], ['Catamaran', 800, 0.92]], slant: [['Catamaran', 800, 0.9, 'i']], heavy: [['Baloo Thambi 2', 800, 0.98]], poster: [['Coiny', 400, 0.86]], hand: [['Kavivanar', 400, 0.98]], serif: [['Noto Serif Tamil', 700, 0.8]] },
  telugu: { clean: [['Noto Sans Telugu', 700, 0.86]], slant: [['Noto Sans Telugu', 700, 0.86, 'i']], heavy: [['Baloo Tammudu 2', 800, 1.02]], poster: [['Ramabhadra', 400, 0.94]], hand: [['Ravi Prakash', 400, 1.12]], serif: [['Noto Serif Telugu', 700, 0.86]] },
  malayalam: { clean: [['Noto Sans Malayalam', 700, 0.78]], slant: [['Noto Sans Malayalam', 700, 0.78, 'i']], heavy: [['Baloo Chettan 2', 800, 0.98]], poster: [['Gayathri', 700, 0.88]], hand: [['Chilanka', 400, 0.94]], serif: [['Noto Serif Malayalam', 700, 0.8]] },
};
const WRITING: [RegExp, string][] = [[/[\u0c80-\u0cff]/, 'kannada'], [/[\u0900-\u097f]/, 'hindi'], [/[\u0b80-\u0bff]/, 'tamil'], [/[\u0c00-\u0c7f]/, 'telugu'], [/[\u0d00-\u0d7f]/, 'malayalam']];
export const writingOf = (s: string) => WRITING.find(([r]) => r.test(s))?.[1] ?? 'latin';

/** Font styles to choose from. A kind that stands twice comes up twice as often. */
export const SPOT_SETS: { id: string; name: string; kinds: Kind[] }[] = [
  { id: 'mixed', name: 'Mixed', kinds: ['clean', 'clean', 'heavy', 'heavy', 'slant', 'poster', 'hand', 'serif'] },
  { id: 'bold', name: 'Bold', kinds: ['heavy', 'heavy', 'poster', 'slant'] },
  { id: 'clean', name: 'Clean', kinds: ['clean', 'clean', 'slant'] },
  { id: 'hand', name: 'Handwritten', kinds: ['hand'] },
  { id: 'serif', name: 'Elegant', kinds: ['serif'] },
];
/** Letters and the line round them. Each stands out on light and on dark. */
type Tone = [color: string, edge: string, wide: number];
const INK = '#141414', WHITE: Tone = ['#ffffff', INK, 0.055], SUN: Tone = ['#ffdb1f', INK, 0.055];
export const SPOT_TONES: { id: string; name: string; tones: Tone[] }[] = [
  { id: 'bright', name: 'Colourful', tones: [WHITE, WHITE, WHITE, SUN, SUN, SUN, ['#f0142d', '#ffffff', 0.06], ['#f0142d', '#ffffff', 0.06], ['#1fe03c', INK, 0.055], ['#d813d0', '#ffffff', 0.06], ['#ff8417', '#ffffff', 0.055]] },
  { id: 'soft', name: 'Soft', tones: [['#fff7ea', INK, 0.045], ['#ffc8dc', INK, 0.045], ['#c9e8ff', INK, 0.045], ['#fff0a8', INK, 0.045], ['#cdf5d2', INK, 0.045]] },
  { id: 'white', name: 'White', tones: [WHITE] },
];

const styleOf = (text: string, kind: Kind, tone: Tone, r: Dice, size: number): TextStyle => {
  const own = writingOf(text), [font, weight, k, more = ''] = pick(r, FACES[own][kind]), latin = own === 'latin';
  return { ...DEFAULT_TEXT, text, font, weight, size: size * k, upper: latin && more.includes('u'), italic: more.includes('i'), color: tone[0], strokeColor: tone[1], stroke: tone[2] * (kind === 'serif' || kind === 'hand' ? 0.72 : 1), shadow: 0.25, shadowColor: '#000000', lineHeight: latin ? 1.16 : 1.42, align: 'center' };
};

// ---------- what is shown together ----------

/** Words that stand together: one, two or three short ones, and how long they are spoken. */
export interface Phrase { of: string; start: number; end: number; words: Word[] }
export const STOP = /[.?!…।॥][”"')\]]*$/;
/** The words of the lines, a few at a time. Times are on the timeline. */
export const phrasesOf = (lines: { of: string; words: Word[] }[]): Phrase[] => lines.flatMap(({ of, words }) =>
  linesOf(words, { chars: 12, min: 0.35, max: 1.5, pause: 0.35 }).map((l) => ({ of, words: l.words!, start: l.words![0].start, end: l.words!.at(-1)!.end })));

/** Phrases that are on the picture at the same time, two as a rule, and when they all go. */
export interface Scene { parts: Phrase[]; end: number }
export const scenesOf = (ps: Phrase[], r: Dice): Scene[] => {
  const out: Scene[] = [], till = (j: number) => Math.min(ps[j + 1]?.start ?? Infinity, ps[j].end + 0.45);
  for (let i = 0; i < ps.length;) {
    const d = r(), want = d < 0.3 ? 1 : d < 0.9 ? 2 : 3; let n = 1, best = Infinity;
    // Nothing may flash by: a word that is followed at once by others shows together with them.
    for (let k = 1; k <= 3 && i + k <= ps.length; k++) {
      const a = ps[i].start, l = ps[i + k - 1], e = till(i + k - 1); if (k > 1 && (l.start - ps[i + k - 2].end > 0.6 || l.end - a > 3.2)) break;
      const cost = Math.abs(k - want) * 0.6 + Math.max(0, 0.75 - (e - a)) * 6 + Math.max(0, 0.45 - (e - l.start)) * 6 + (k > 1 && STOP.test(ps[i + k - 2].words.at(-1)!.text) ? 1.2 : 0);
      if (cost < best) { best = cost; n = k; }
    }
    const parts = ps.slice(i, i + n); i += n;
    // They stay for a breath after the last word, never into the next ones.
    const last = parts.at(-1)!, next = ps[i]?.start ?? Infinity; out.push({ parts, end: Math.max(last.start + 0.12, Math.min(next, Math.max(last.end + 0.45, parts[0].start + 0.8))) });
  }
  return out;
};

// ---------- where it stands ----------

/** Shares of the picture, from its upper left corner. */
export type Box = [x0: number, y0: number, x1: number, y1: number];
export const meet = (a: Box, b: Box) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
export const area = (b: Box) => (b[2] - b[0]) * (b[3] - b[1]);
/** Where words may stand. On a tall picture the apps it is shown in lay their own buttons and words over the foot. */
export const roomOf = (W: number, H: number, film?: Box | null): Box => {
  const r: Box = H > W * 1.2 ? [0.05, 0.075, 0.95, 0.84] : [0.05, 0.06, 0.95, 0.92]; if (!film) return r;
  // Bars round the film stay empty, as long as the film leaves enough to stand on.
  const w = film[2] - film[0], h = film[3] - film[1], q: Box = [Math.max(r[0], film[0] + w * 0.05), Math.max(r[1], film[1] + h * 0.06), Math.min(r[2], film[2] - w * 0.05), Math.min(Math.max(r[3], 0.9), film[3] - h * 0.07)]; return q[2] - q[0] > 0.45 && q[3] - q[1] > 0.2 ? q : r;
};
/** What words are laid out on. film: where the film lies, when it does not fill the picture. zoom: larger letters, for a small sample. */
export interface Sheet { width: number; height: number; film?: Box | null; zoom?: number }
/** A face with a little air. */
export const faceRoom = ([a, b, c, d]: Box): Box => { const w = c - a, h = d - b; return [a - w * 0.03, b - h * 0.03, c + w * 0.03, d + h * 0.03]; };
/** The hair above and beside it: better left free too, but words may lie on it when a face fills the picture. */
export const hairOf = ([a, b, c, d]: Box): Box => { const w = c - a, h = d - b; return [a - w * 0.1, b - h * 0.28, c + w * 0.1, d]; };

/** Width and height of each part, as shares of the picture, to the middle of each part. Among many throws the one that covers no face and least repeats the place before wins. */
export const placeScene = (sizes: [number, number][], faces: Box[], room: Box, before: [number, number] | null, r: Dice, busy?: (b: Box) => number): { at: [number, number][]; cost: number } => {
  let best: { at: [number, number][]; cost: number } = { at: sizes.map(() => [0.5, 0.5]), cost: Infinity }; const sum = sizes.reduce((n, s) => n + s[0], 0), wide = room[2] - room[0];
  for (let k = 0; k < 90; k++) {
    const boxes: Box[] = [], gap = 0.008 + r() * 0.014, side = r() < 0.72 ? 1 : -1, row = sizes.length === 2 && sum + 0.03 < wide && r() < 0.3, y = room[1] + r() * (room[3] - room[1]);
    let cx = room[0] + r() * wide, top = y, cost = 0;
    sizes.forEach(([w, h], i) => {
      // The next one stands lower and to the side, like a stair, or goes on in the same line.
      if (i) { const l = boxes[i - 1]; if (row) { cx = l[2] + 0.025 + w / 2; top = (l[1] + l[3]) / 2 - h / 2; } else { cx = (l[0] + l[2]) / 2 + side * (0.1 + r() * 0.22); top = l[3] + gap; } } else if (row) cx = room[0] + w / 2 + r() * Math.max(0, wide - sum - 0.025);
      const x = clamp(cx, room[0] + Math.min(w, wide) / 2, room[2] - Math.min(w, wide) / 2); cost += Math.abs(x - cx) * 1.5; boxes.push([x - w / 2, top, x + w / 2, top + h]);
    });
    // All of them together are pushed back inside, so that they keep their distance.
    const t = Math.min(...boxes.map((b) => b[1])), f = Math.max(...boxes.map((b) => b[3])), dy = t < room[1] ? room[1] - t : f > room[3] ? Math.max(room[1] - t, room[3] - f) : 0;
    for (const b of boxes) { b[1] += dy; b[3] += dy; cost += Math.max(0, b[3] - room[3]) * 20; for (const q of faces) cost += (meet(b, q) / Math.min(area(b), area(q))) * 14 + (meet(b, q) ? 1 : 0) + (meet(b, hairOf(q)) / area(b)) * 0.7; for (const q of boxes) if (q !== b) cost += (meet(b, q) / area(b)) * 6; }
    const mx = boxes.reduce((n, b) => n + (b[0] + b[2]) / 2, 0) / boxes.length, my = boxes.reduce((n, b) => n + (b[1] + b[3]) / 2, 0) / boxes.length;
    if (before) cost += Math.max(0, 0.52 - Math.hypot(mx - before[0], (my - before[1]) * 0.9)) * 3.6;
    const deep = (my - room[1]) / (room[3] - room[1]); if (deep > 0.4 && deep < 0.66) cost += 0.5; // the middle is where whatever is filmed mostly is
    if (busy && cost < best.cost) for (const b of boxes) cost += (busy(b) / boxes.length) * 1.6; // rather on a plain part of the film
    cost += r() * 0.35;
    if (cost < best.cost) best = { at: boxes.map((b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]), cost };
  }
  return best;
};

// ---------- on the timeline ----------

/** Width and height of a text on a picture of this width, in its pixels, and whether it stays in one line. */
export type Measure = (st: TextStyle, W: number) => { w: number; h: number; lines: number };
export interface Piece { phrase: Phrase; end: number; style: TextStyle; x: number; y: number; move: number; row: number; /** How it comes, when not typed; what it is in a ready style. */ come?: string; part?: string }

export const fit = (st: TextStyle, W: number, H: number, room: Box, measure: Measure): [number, number] => {
  const most = (room[2] - room[0]) * W; let m = measure(st, W);
  for (let i = 0; i < 4 && (m.w > most || m.lines > 1); i++) { st.size *= Math.min(0.9, (most / Math.max(1, m.w)) * 0.98); m = measure(st, W); }
  st.size = Math.round(st.size); return [m.w / W, m.h / H];
};
/** Lays everything out. `faces`: what is known of the picture between two moments. */
export const layOut = (lines: { of: string; words: Word[] }[], look: SpotLook, seed: number, p: Sheet, measure: Measure, faces: (a: number, b: number) => Box[] = () => [], busy?: (a: number, b: number, at: Box) => number): Piece[] => {
  const { width: W, height: H } = p, room = roomOf(W, H, p.film), base = (p.zoom ?? 1) * (Math.min(W, H) / 1080) * (H > W * 1.2 ? 106 : 92), kinds = (SPOT_SETS.find((s) => s.id === look.set) ?? SPOT_SETS[0]).kinds, tones = (SPOT_TONES.find((t) => t.id === look.tones) ?? SPOT_TONES[0]).tones, out: Piece[] = [];
  const r = dice(seed), at = dice(seed ^ 0x5bd1e995) /* places have their own, so that letters can be known before anything is measured */; let kind: Kind | null = null, tone: Tone | null = null, before: [number, number] | null = null;
  const other = <T,>(l: T[], not: T | null, same: (a: T, b: T) => boolean) => { const q = l.filter((x) => not === null || !same(x, not)); return pick(r, q.length ? q : l); };
  for (const s of scenesOf(phrasesOf(lines), r)) {
    const big = r() < 0.55 ? Math.floor(r() * s.parts.length) : -1, seen = faces(s.parts[0].start, s.end).map(faceRoom), plain = busy && ((b: Box) => busy(s.parts[0].start, s.end, b));
    const styles = s.parts.map((q, i) => { kind = other(kinds, kind, (a, b) => a === b); tone = other(tones, tone, (a, b) => a[0] === b[0]); return styleOf(q.words.map((w) => w.text).join(' '), kind, tone, r, base * (i === big ? 1.36 : 0.92 + r() * 0.2)); });
    let sizes = styles.map((st) => fit(st, W, H, room, measure)), got = placeScene(sizes, seen, room, before, at, plain);
    // A face that fills the picture leaves little room: smaller letters then find a place beside it.
    for (let i = 0; i < 2 && got.cost > 2 && seen.length; i++) { for (const st of styles) st.size = Math.round(st.size * 0.9); sizes = styles.map((st) => fit(st, W, H, room, measure)); const next = placeScene(sizes, seen, room, before, at, plain); if (next.cost < got.cost) got = next; }
    before = [got.at.reduce((n, a) => n + a[0], 0) / got.at.length, got.at.reduce((n, a) => n + a[1], 0) / got.at.length];
    s.parts.forEach((q, i) => out.push({ phrase: q, end: s.end, style: styles[i], x: got.at[i][0] - 0.5, y: got.at[i][1] - 0.5, move: clamp(q.words.at(-1)!.start + Math.min(0.3, q.words.at(-1)!.end - q.words.at(-1)!.start) - q.start, 0.15, Math.max(0.15, (s.end - q.start) * 0.6)), row: i }));
  }
  return out;
};

/** Other letters for pieces that stay where they are. None gets wider than it was, so none comes to lie on its neighbour. */
export const dressPieces = (cs: Clip[], look: SpotLook, seed: number, p: Pick<Project, 'width' | 'height'>, measure: Measure) => {
  const r = dice(seed), kinds = (SPOT_SETS.find((s) => s.id === look.set) ?? SPOT_SETS[0]).kinds, tones = (SPOT_TONES.find((t) => t.id === look.tones) ?? SPOT_TONES[0]).tones; let kind: Kind | null = null, tone: Tone | null = null;
  const other = <T,>(l: T[], not: T | null, same: (a: T, b: T) => boolean) => { const q = l.filter((x) => not === null || !same(x, not)); return pick(r, q.length ? q : l); };
  for (const c of cs) {
    kind = other(kinds, kind, (a, b) => a === b); tone = other(tones, tone, (a, b) => a[0] === b[0]);
    const old = measure(c.text!, p.width), st = styleOf(c.text!.text, kind, tone, r, c.text!.size), m = measure(st, p.width); st.size = Math.max(8, Math.round(st.size * Math.min((old.w / m.w) * 1.04, (old.h / m.h) * 1.15))); c.text = st; c.spot = { of: c.spot?.of ?? c.id, ...look };
  }
};

/** The words of a caption with their times on the timeline; shared out by length when nobody knows them. */
export const spokenIn = (c: Clip): Word[] => shiftWords(wordsOf(c) ?? spread(tokens(c.text!.text), 0, c.dur), c.start).map((w) => ({ ...w, start: clamp(w.start, c.start, clipEnd(c)), end: clamp(w.end, c.start, clipEnd(c)) }));

const textTrack = (p: Project, a: number, b: number, from: number) => {
  const free = (t: Project['tracks'][number]) => t.kind === 'text' && !t.locked && t.clips.every((c) => c.start >= b - 1e-4 || clipEnd(c) <= a + 1e-4), own = p.tracks.filter((t) => t.kind === 'text' && !t.locked && t.clips.some((c) => c.caption));
  const t = own.slice(from).find(free) ?? own.find(free); if (t) return t;
  const n = newTrack('text'); n.hidden = own[0]?.hidden ?? false; const i = own.length ? p.tracks.indexOf(own.at(-1)!) + 1 : p.tracks.length; p.tracks.splice(i, 0, n); return n;
};
/** Puts the pieces on the timeline in place of the captions `gone`. Returns the new ones. */
export const putPieces = (p: Project, pieces: Piece[], look: SpotLook, gone: Set<string>): string[] => {
  const was = p.tracks.filter((t) => t.clips.some((c) => gone.has(c.id))), behind = was.some((t) => t.clips.some((c) => gone.has(c.id) && c.behind)); for (const t of was) t.clips = t.clips.filter((c) => !gone.has(c.id));
  const first = was.find((t) => !t.locked); const ids: string[] = [];
  for (const q of pieces) {
    const a = q.phrase.start, c = newClip('text', { caption: true, x: q.x, y: q.y, text: structuredClone(q.style), spot: { of: q.phrase.of, ...look, ...(q.part ? { part: q.part } : {}) }, animIn: q.come ?? 'type', animInDur: q.move, animOut: 'fade', animOutDur: Math.min(0.2, (q.end - a) / 4) });
    c.start = a; c.dur = Math.max(0.1, q.end - a); c.words = shiftWords(q.phrase.words, -a); if (behind) c.behind = true;
    const t = first && !first.clips.length ? first : textTrack(p, a, a + c.dur, q.row); t.clips.push(c); t.clips.sort((x, y) => x.start - y.start); ids.push(c.id);
  }
  p.tracks = p.tracks.filter((t) => t.clips.length || t.kind !== 'text' || !was.includes(t)); return ids;
};

/** Lines that were taken apart, put together again: one clip a line, with all its words. Others are left as they are. */
export const gathered = (cs: Clip[]): Clip[] => {
  const by = new Map<string, Clip[]>(), out: Clip[] = [];
  for (const c of [...cs].sort((a, b) => a.start - b.start || a.y - b.y)) { if (!c.spot) { out.push(c); continue; } const l = by.get(c.spot.of); if (l) l.push(c); else by.set(c.spot.of, [c]); }
  for (const l of by.values()) {
    const c = structuredClone(l[0]), ws = l.flatMap(spokenIn); c.text!.text = l.map((q) => q.text!.text.trim()).filter(Boolean).join(' '); c.dur = Math.max(...l.map(clipEnd)) - c.start; c.words = shiftWords(ws, -c.start); c.id = l[0].id; out.push(c);
  }
  out.sort((a, b) => a.start - b.start);
  // The last piece of a line may stay while the next line begins.
  out.forEach((c, i) => { const n = out[i + 1]; if (c.spot && n && clipEnd(c) > n.start && n.start > c.start + 0.1) c.dur = n.start - c.start; });
  return out;
};
