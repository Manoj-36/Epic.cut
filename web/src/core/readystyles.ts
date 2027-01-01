// Ready styles for captions, each with letters, colours, moves and places that belong together: a thin written line over one
// heavy worn word; single words stepping across the picture; small wide lines as in a film, with a title. They are laid out by
// numbers like captions in random places (core/spots.ts) and are ordinary captions afterwards.
import { type Clip, type TextStyle, DEFAULT_TEXT, clamp } from './model.ts';
import { type Word, linesOf } from './words.ts';
import { type Box, type Dice, type Face, type Measure, type Phrase, type Piece, type Sheet, type SpotLook, STOP, area, dice, faceRoom, fit, hairOf, layOut, meet, pick, roomOf, writingOf } from './spots.ts';

export const READY: { id: string; name: string; tones: { id: string; name: string }[] }[] = [
  { id: 'stack', name: 'Handwritten and bold', tones: [{ id: 'red', name: 'Red' }, { id: 'yellow', name: 'Yellow' }, { id: 'blue', name: 'Blue' }, { id: 'plain', name: 'White' }] },
  { id: 'steps', name: 'Scattered', tones: [{ id: 'yellow', name: 'Yellow' }, { id: 'white', name: 'White' }, { id: 'red', name: 'Red' }, { id: 'green', name: 'Green' }] },
  { id: 'cinema', name: 'Cinema', tones: [{ id: 'amber', name: 'Amber' }, { id: 'white', name: 'White' }, { id: 'red', name: 'Red' }] },
];
export const isReady = (set: string) => READY.some((x) => x.id === set);

type Part = 'thin' | 'block' | 'hollow' | 'step' | 'stepb' | 'tiny' | 'word' | 'title' | 'last';
type Cut = 'thin' | 'block' | 'step' | 'stepb' | 'tiny' | 'title' | 'last';
const CUT: Record<Part, Cut> = { thin: 'thin', block: 'block', hollow: 'block', step: 'step', stepb: 'stepb', tiny: 'tiny', word: 'tiny', title: 'title', last: 'last' };
const FACES: Record<string, Record<Cut, Face[]>> = {
  latin: { thin: [['Caveat', 700, 1.3]], block: [['Archivo Black', 400, 0.88, 'u'], ['Anton', 400, 1.14, 'u']], step: [['Instrument Serif', 400, 1.24]], stepb: [['Abril Fatface', 400, 0.98]], tiny: [['Montserrat', 600, 0.92]], title: [['Dela Gothic One', 400, 0.9, 'u']], last: [['Caveat Brush', 400, 1.2]] },
  kannada: { thin: [['Akaya Kanadaka', 400, 1.08]], block: [['Anek Kannada Wide', 800, 0.92], ['Baloo Tamma 2', 800, 1.1]], step: [['Baloo Tamma 2', 600, 1]], stepb: [['Baloo Tamma 2', 700, 1]], tiny: [['Anek Kannada', 600, 1]], title: [['Anek Kannada Wide', 800, 0.96]], last: [['Akaya Kanadaka', 400, 1.12]] },
  hindi: { thin: [['Kalam', 700, 0.96]], block: [['Baloo 2', 800, 1.08], ['Rozha One', 400, 1.1]], step: [['Poppins', 600, 0.9]], stepb: [['Rozha One', 400, 1]], tiny: [['Poppins', 600, 0.9]], title: [['Rozha One', 400, 1.1]], last: [['Kalam', 700, 1]] },
  tamil: { thin: [['Kavivanar', 400, 0.94]], block: [['Coiny', 400, 0.86], ['Baloo Thambi 2', 800, 0.96]], step: [['Noto Sans Tamil', 600, 0.78]], stepb: [['Noto Serif Tamil', 700, 0.78]], tiny: [['Noto Sans Tamil', 600, 0.78]], title: [['Coiny', 400, 0.9]], last: [['Kavivanar', 400, 0.98]] },
  telugu: { thin: [['Tenali Ramakrishna', 400, 1.14]], block: [['Baloo Tammudu 2', 800, 1]], step: [['Noto Sans Telugu', 600, 0.86]], stepb: [['Noto Serif Telugu', 700, 0.86]], tiny: [['Noto Sans Telugu', 600, 0.84]], title: [['Baloo Tammudu 2', 800, 1.04]], last: [['Ravi Prakash', 400, 1.08]] },
  malayalam: { thin: [['Chilanka', 400, 0.9]], block: [['Baloo Chettan 2', 800, 0.96]], step: [['Noto Sans Malayalam', 600, 0.78]], stepb: [['Noto Serif Malayalam', 700, 0.78]], tiny: [['Noto Sans Malayalam', 600, 0.78]], title: [['Baloo Chettan 2', 800, 1]], last: [['Chilanka', 400, 1]] },
};
/** The colour that carries a style: on a light picture, on a dark one. */
const MAIN: Record<string, [string, string]> = { red: ['#b3121f', '#f0202e'], yellow: ['#ffdc00', '#ffdc00'], blue: ['#1546c8', '#3f8cff'], plain: ['#ffffff', '#ffffff'], white: ['#ffffff', '#ffffff'], green: ['#2fe04a', '#3dfc5a'], amber: ['#e0a01c', '#eeb02a'] };
const DARK = '#111111', PALE = '#ffffff';

/** `light`: how bright the picture is where it will stand, 0 to 1; unknown counts as dark. `k`: which of the fonts. */
const styleOf = (text: string, part: Part, tones: string, size: number, light: number | null, k: number): TextStyle => {
  const fs = (FACES[writingOf(text)] ?? FACES.latin)[CUT[part]], [font, weight, own, more = ''] = fs[k % fs.length], latin = writingOf(text) === 'latin', bright = (light ?? 0.3) > 0.56, main = (MAIN[tones] ?? MAIN.red)[bright ? 0 : 1];
  const st: TextStyle = { ...DEFAULT_TEXT, text, font, weight, size: size * own, upper: latin && more.includes('u'), italic: false, stroke: 0, strokeColor: DARK, shadow: 0, shadowColor: '#000000', lineHeight: latin ? 1.12 : 1.36, align: 'center', color: main };
  if (part === 'thin') { const white = !bright; st.color = white ? PALE : DARK; st.spacing = 0.02; if (white) st.shadow = 0.5; }
  else if (part === 'block') { st.worn = 0.5; st.shadow = 0.5; st.shadowColor = bright ? '#ffffff' : '#000000'; if (tones === 'plain') { st.color = bright ? DARK : PALE; } if (tones === 'yellow' && bright) { st.stroke = 0.03; } }
  else if (part === 'hollow') { st.color = '#ffffff00'; st.strokeColor = PALE; st.stroke = 0.055; st.line2 = { color: DARK, wide: 0.022 }; }
  else if (part === 'step' || part === 'stepb') { st.shadow = 0.35; }
  else { st.spacing = part === 'tiny' ? 0.07 : part === 'word' ? 0.05 : 0.02; if (part === 'tiny') { st.color = PALE; st.shadow = 0.75; } else if (part === 'word' || part === 'title') { if (tones === 'red') st.color = MAIN.red[1]; st.shadow = 0.4; } else {
    st.color = tones === 'white' ? PALE : MAIN.red[bright ? 0 : 1]; st.shadow = tones === 'white' ? 0.5 : bright ? 0 : 0.2; st.bgOn = true; st.bg = st.color; st.bgOpacity = 0; st.plate = { id: 'rails', line: st.color, wide: 0.04 };
  } }
  return st;
};

/** What is on the picture together: its boxes, from where it is thrown. The throw that covers least and lies farthest from the last one wins. */
const thrown = (make: (r: Dice) => { boxes: Box[]; cost: number }, faces: Box[], room: Box, before: [number, number] | null, r: Dice, busy?: (b: Box) => number, n = 90) => {
  let best: { at: [number, number][]; cost: number; boxes: Box[] } | null = null;
  for (let i = 0; i < n; i++) {
    const { boxes, cost: c0 } = make(r); let cost = c0 + r() * 0.3;
    const dx = Math.max(0, room[0] - Math.min(...boxes.map((b) => b[0]))) - Math.max(0, Math.max(...boxes.map((b) => b[2])) - room[2]), dy = Math.max(0, room[1] - Math.min(...boxes.map((b) => b[1]))) - Math.max(0, Math.max(...boxes.map((b) => b[3])) - room[3]);
    for (const b of boxes) { b[0] += dx; b[2] += dx; b[1] += dy; b[3] += dy; for (const f of faces) cost += (meet(b, f) / Math.min(area(b), area(f))) * 14 + (meet(b, f) ? 1 : 0) + (meet(b, hairOf(f)) / area(b)) * 0.5; cost += (Math.max(0, room[0] - b[0]) + Math.max(0, b[2] - room[2]) + Math.max(0, room[1] - b[1]) + Math.max(0, b[3] - room[3])) * 20; }
    const at = boxes.map((b): [number, number] => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]), mx = at.reduce((s, a) => s + a[0], 0) / at.length, my = at.reduce((s, a) => s + a[1], 0) / at.length;
    if (before) cost += Math.max(0, 0.3 - Math.hypot(mx - before[0], my - before[1])) * 1.6;
    if (busy && (!best || cost < best.cost)) for (const b of boxes) cost += (busy(b) / boxes.length) * 2.6; // rather on a plain part of the film
    if (!best || cost < best.cost) best = { at, cost, boxes };
  }
  return best!;
};
type Light = (a: number, b: number, at: Box) => number | null;
interface Room { W: number; H: number; room: Box; tall: boolean; unit: number; measure: Measure; faces: (a: number, b: number) => Box[]; light: Light; busy?: (a: number, b: number, at: Box) => number; r: Dice; /** Throws have their own, so that words, fonts and times can be known before anything is measured. */ at: Dice; tones: string }
type Lines = { of: string; words: Word[] }[];
const say = (ws: Word[]) => ws.map((w) => w.text).join(' '), len = (ws: Word[]) => [...say(ws)].length;
const phrase = (of: string, words: Word[]): Phrase => ({ of, words, start: words[0].start, end: words.at(-1)!.end });
/** When a group goes: with the next one, or a breath after its last word. */
const gone = (last: Word, next: Word | undefined, start: number, least = 0.9) => Math.max(last.start + 0.12, Math.min(next?.start ?? Infinity, Math.max(last.end + 0.6, start + least)));
/** Words in groups that end at a pause, at the end of a sentence, or when they are enough. A group may go on into the next caption line; `of` tells which line each word is from. */
const groups = (lines: Lines, o: { words: number; chars: number; secs: number; least: number }) => {
  const out: { words: Word[]; of: string[] }[] = []; let g: Word[] = [], of: string[] = []; const close = () => { if (g.length) out.push({ words: g, of }); g = []; of = []; };
  for (const l of lines) for (const w of l.words) {
    if (g.length) { const last = g.at(-1)!, rest = w.start - last.end, full = g.length >= o.words || len([...g, w]) > o.chars || w.end - g[0].start > o.secs; if (rest > 0.5 || ((STOP.test(last.text) || full) && w.start - g[0].start >= o.least)) close(); }
    g.push(w); of.push(l.of);
  }
  close(); return out;
};

// ---------- a thin written line, a heavy word ----------

const stack = (lines: Lines, q: Room): Piece[] => {
  const gs = groups(lines, { words: 6, chars: 36, secs: 3.6, least: 1.5 }), out: Piece[] = [], { W, H, r, unit } = q; let hollow = true, quiet = false, before: [number, number] | null = null;
  gs.forEach((g, gi) => {
    const ws = g.words, n = ws.length, from = (w: Word) => g.of[ws.indexOf(w)], rows: { part: Part; words: Word[] }[] = [], add = (part: Part, l: Word[]) => { if (l.length) rows.push({ part, words: l }); };
    // Thin lines never get longer than can be read at a glance.
    const thin = (l: Word[]) => { let row: Word[] = []; const want = len(l) > 20 ? Math.max(9, len(l) / Math.ceil(len(l) / 18)) : 99; for (const w of l) { if (row.length && (from(w) !== from(row[0]) || Math.abs(len([...row, w]) - want) > Math.abs(len(row) - want))) { add('thin', row); row = []; } row.push(w); } add('thin', row); };
    const heavy: Part = !hollow && r() < 0.3 ? 'hollow' : 'block';
    if (n === 1) add(r() < 0.4 ? heavy : 'thin', ws); else if (n <= 4 && !quiet && r() < 0.5) { thin(ws); }
    else {
      // The heavy one is a word with weight, or two, rather at the end; never the very first when something else can be.
      let at = n - 1, many = 1, top = -1; const say1 = ws.map((w) => [...w.text.replace(/\p{M}|\p{P}/gu, '')].length);
      for (let i = 1; i < n; i++) for (const m of [1, 2]) { if (i + m > n || (m === 2 && (len(ws.slice(i, i + 2)) > 12 || g.of[i] !== g.of[i + 1]))) continue; const s = Math.min(6, Math.min(...say1.slice(i, i + m))) + (i + m === n ? 1.6 : 0) + (m === 2 ? 0.6 : 0) + r() * 1.6; if (s > top) { top = s; at = i; many = m; } }
      thin(ws.slice(0, at)); add(heavy, ws.slice(at, at + many)); thin(ws.slice(at + many));
    }
    quiet = rows.every((x) => x.part === 'thin'); if (!quiet) hollow = rows.some((x) => x.part === 'hollow');
    const a = ws[0].start, end = gone(ws.at(-1)!, gs[gi + 1]?.words[0], a, 1.8), faces = q.faces(a, end).map(faceRoom), k = Math.floor(r() * 2), wide = (q.room[2] - q.room[0]);
    let scale = 1, got: ReturnType<typeof thrown> | null = null, styles: TextStyle[] = [];
    for (let t = 0; t < 3; t++) {
      styles = rows.map((x) => styleOf(say(x.words), x.part, q.tones, unit * (x.part === 'thin' ? 78 : 150) * scale, null, k));
      const sizes = styles.map((st) => fit(st, W, H, q.room, q.measure)), thinW = Math.max(...sizes.filter((_, i) => rows[i].part === 'thin').map((s) => s[0]), 0);
      // The heavy word is about as wide as the line above it, within reason.
      styles.forEach((st, i) => { if (rows[i].part === 'thin') return; const want = clamp(Math.max(thinW * 1.3, 0.44) / sizes[i][0], 0.8, 1.6); st.size = Math.round(Math.min(st.size * want, unit * 165 * scale)); sizes[i] = fit(st, W, H, q.room, q.measure); });
      const bw = Math.max(...sizes.map((s) => s[0])), tight = 0.8, bh = sizes.reduce((s, x) => s + x[1] * tight, 0), lean = r();
      const make = (d: Dice) => { const x = q.room[0] + d() * Math.max(0, wide - bw), y = q.room[1] + d() * (q.room[3] - q.room[1]); let top = y; const boxes = sizes.map(([w, h]): Box => { const l = lean < 0.5 ? x + (bw - w) / 2 : lean < 0.75 ? x : x + bw - w, b: Box = [l, top + (h * tight - h) / 2, l + w, top + (h * tight + h) / 2]; top += h * tight; return b; }); const my = y + bh / 2; return { boxes, cost: Math.abs((my - q.room[1]) / (q.room[3] - q.room[1]) - 0.27) * 1.8 }; };
      const next = thrown(make, faces, q.room, before, q.at, q.busy && ((b) => q.busy!(a, end, b))); if (!got || next.cost < got.cost) got = next; else break; if (got.cost < 1.6) break; scale *= 0.88;
    }
    const all = got!.boxes, lit = q.light(a, end, [Math.min(...all.map((b) => b[0])), Math.min(...all.map((b) => b[1])), Math.max(...all.map((b) => b[2])), Math.max(...all.map((b) => b[3]))]);
    before = [got!.at.reduce((s, x) => s + x[0], 0) / all.length, got!.at.reduce((s, x) => s + x[1], 0) / all.length];
    rows.forEach((x, i) => { const st = styleOf(say(x.words), x.part, q.tones, 100, lit, k); st.size = styles[i].size; const p = phrase(from(x.words[0]), x.words), solo = x.words.length === 1; out.push({ phrase: p, end, style: st, x: got!.at[i][0] - 0.5, y: got!.at[i][1] - 0.5, part: x.part, row: i, come: x.part === 'thin' && !solo ? 'words' : 'fade', move: clamp(x.part === 'thin' && !solo ? x.words.at(-1)!.start + 0.15 - p.start : 0.2, 0.12, Math.max(0.12, (end - p.start) * 0.6)) }); });
  });
  return out;
};

// ---------- words stepping across ----------

const steps = (lines: Lines, q: Room): Piece[] => {
  // One word a step, or two that are short.
  const units = lines.flatMap(({ of, words }) => { const o: { of: string; words: Word[] }[] = []; for (const w of words) { const l = o.at(-1); if (l && len([...l.words, w]) <= 8 && w.start - l.words.at(-1)!.end < 0.3 && !STOP.test(l.words.at(-1)!.text)) l.words.push(w); else o.push({ of, words: [w] }); } return o; });
  const out: Piece[] = [], { W, H, r, unit } = q; let before: [number, number] | null = null;
  for (let i = 0; i < units.length;) {
    const want = r() < 0.9 ? 4 : 3, a = units[i].words[0].start; let n = 1;
    while (n < want && i + n < units.length) { const l = units[i + n - 1].words.at(-1)!, w = units[i + n].words; if (w[0].start - l.end > 0.9 || w.at(-1)!.end - a > 4.6 || (STOP.test(l.text) && n > 1)) break; n++; }
    // A last one that would be on for a moment only begins the next group.
    while (n > 2 && i + n < units.length && units[i + n].words[0].start - units[i + n - 1].words[0].start < 0.4) n--;
    const us = units.slice(i, i + n); i += n; const end = gone(us.at(-1)!.words.at(-1)!, units[i]?.words[0], a), faces = q.faces(a, end).map(faceRoom), part: Part = r() < 0.55 ? 'step' : 'stepb', styles = us.map((u) => styleOf(say(u.words), part, q.tones, unit * 66, null, 0));
    let sizes = styles.map((st) => fit(st, W, H, q.room, q.measure)), got: ReturnType<typeof thrown> | null = null;
    for (let t = 0; t < 3; t++) {
      const high = Math.max(...sizes.map((s) => s[1])), wide = q.room[2] - q.room[0];
      const make = (d: Dice) => {
        const up = d() < 0.4, dy = high * (q.tall ? 0.72 + d() * 1.3 : 0.7 + d() * 0.7), y = q.room[1] + d() * (q.room[3] - q.room[1]), first = sizes[0][0] / 2, last = sizes.at(-1)![0] / 2, run = Math.max(0, wide - first - last) * (0.5 + d() * 0.45), x0 = q.room[0] + first + d() * Math.max(0, wide - first - last - run); let cost = 0;
        const boxes = sizes.map(([w, h], k): Box => { const f = n > 1 ? k / (n - 1) : 0, x = clamp(x0 + run * f + (d() - 0.5) * 0.05, q.room[0] + w / 2, q.room[2] - w / 2), m = y + (up ? -1 : 1) * dy * k * (0.85 + d() * 0.3); return [x - w / 2, m - h / 2, x + w / 2, m + h / 2]; });
        for (let k = 1; k < boxes.length; k++) cost += (meet(boxes[k], boxes[k - 1]) / area(boxes[k])) * 9; return { boxes, cost };
      };
      const next = thrown(make, faces, q.room, before, q.at, q.busy && ((b) => q.busy!(a, end, b))); if (!got || next.cost < got.cost) got = next; if (got.cost < 1.4) break; for (const st of styles) st.size = Math.round(st.size * 0.88); sizes = styles.map((st) => fit(st, W, H, q.room, q.measure));
    }
    before = [got!.at.reduce((s, x) => s + x[0], 0) / n, got!.at.reduce((s, x) => s + x[1], 0) / n];
    us.forEach((u, k) => { const p = phrase(u.of, u.words), typed = n === 1 || (k > 0 && u.words.length > 1); out.push({ phrase: p, end, style: { ...styles[k], color: styleOf(styles[k].text, part, q.tones, 1, q.light(a, end, got!.boxes[k]), 0).color }, x: got!.at[k][0] - 0.5, y: got!.at[k][1] - 0.5, part, row: k, come: typed ? 'type' : '', move: clamp(u.words.at(-1)!.start + 0.25 - p.start, 0.12, Math.max(0.12, (end - p.start) * 0.6)) }); });
  }
  return out;
};

// ---------- small wide lines, and a title ----------

const cinema = (lines: Lines, q: Room): Piece[] => {
  const { W, H, r, unit, room } = q, out: Piece[] = [], all = lines.flatMap((l) => l.words.map((w) => ({ of: l.of, w }))); if (!all.length) return out;
  // The very first words are the title and the last ones the end, where they are short enough to be one.
  const short = (ws: { of: string; w: Word }[], most: number) => ws.every((x) => x.of === ws[0].of) && len(ws.map((x) => x.w)) <= most, head = all.length > 5 ? [2, 1].find((n) => short(all.slice(0, n), 13)) ?? 0 : 0, tail = all.length > 9 ? [4, 3, 2].find((n) => short(all.slice(-n), q.tall ? 20 : 28)) ?? 0 : 0;
  const parts: { of: string; words: Word[]; part: Part }[] = []; if (head) parts.push({ of: all[0].of, words: all.slice(0, head).map((x) => x.w), part: 'title' });
  const rest = new Map<string, Word[]>(); for (const x of all.slice(head, all.length - tail)) rest.set(x.of, [...(rest.get(x.of) ?? []), x.w]);
  for (const [of, ws] of rest) for (const l of linesOf(ws, { chars: q.tall ? 24 : 38, min: 0.6, max: 5.5, pause: 0.9 })) {
    // Now and then the last word of a line comes by itself, in the style's colour.
    const ws = l.words!, w = ws.at(-1)!, own = ws.length > 2 && [...w.text].length <= 12 && w.end - w.start > 0.35 && r() < 0.34, first = own ? ws.slice(0, -1) : ws;
    parts.push({ of, words: first, part: first.length === 1 && len(first) <= 12 ? 'word' : 'tiny' }); if (own) parts.push({ of, words: [w], part: 'word' });
  }
  if (tail) parts.push({ of: all.at(-1)!.of, words: all.slice(-tail).map((x) => x.w), part: 'last' });
  const size: Record<string, number> = { title: 110, word: 54, tiny: q.tall ? 42 : 36, last: 68 }; let was = 'low';
  parts.forEach((x, i) => {
    const a = x.words[0].start, end = gone(x.words.at(-1)!, parts[i + 1]?.words[0], a, 1.2), faces = q.faces(a, end).map(faceRoom), st = styleOf(say(x.words), x.part, q.tones, unit * size[x.part], null, 0), [w, h] = fit(st, W, H, room, q.measure);
    // Heights are shares of the film, which may be lower than the picture.
  const low = q.tall ? 0.8 : 0.865, spots: [number, number, string][] = x.part === 'tiny' ? [[0.5, low, 'low'], [0.5, q.tall ? 0.15 : 0.16, 'high'], [0.5, low - 0.07, 'low'], [0.5, 0.1, 'high']] : x.part === 'word' ? [[0.56, 0.56, 'mid'], [0.5, 0.48, 'mid'], [0.5, low, 'low'], [0.5, 0.15, 'high']] : [[0.5, 0.47, 'mid'], [0.5, 0.7, 'mid'], [0.5, 0.2, 'high'], [0.5, low, 'low']];
    const turn = x.part === 'tiny' && was === 'low' && r() < 0.22 ? 'high' : x.part === 'tiny' ? 'low' : ''; let best = spots[0], least = Infinity, box: Box = [0, 0, 0, 0];
    const inner = roomOf(W, H), same = inner.every((v, i) => v === room[i]); if (!same) for (const p of spots) p[1] = room[1] + clamp(((p[1] - inner[1]) / (inner[3] - inner[1])), h / (room[3] - room[1]) / 2, 1 - h / (room[3] - room[1]) / 2) * (room[3] - room[1]);
    spots.forEach((p, k) => { const b: Box = [p[0] - w / 2, p[1] - h / 2, p[0] + w / 2, p[1] + h / 2], cost = k * 0.1 + (turn && p[2] !== turn ? 0.6 : 0) + faces.reduce((s, f) => s + (meet(b, f) / area(b)) * 5, 0) + Math.max(0, b[3] - room[3] - 0.03) * 20; if (cost < least) { least = cost; best = p; box = b; } });
    if (x.part === 'tiny') was = best[2]; const done = styleOf(st.text, x.part, q.tones, 100, q.light(a, end, box), 0); done.size = st.size; const p = phrase(x.of, x.words), typed = x.part === 'tiny';
    out.push({ phrase: p, end, style: done, x: best[0] - 0.5, y: best[1] - 0.5, part: x.part, row: 0, come: typed ? 'type' : 'fade', move: clamp(typed ? p.end - p.start : 0.3, 0.12, Math.max(0.12, (end - p.start) * 0.85)) });
  });
  return out;
};

/** Any way of placing words: a ready style, or random places. */
export const layAll = (lines: Lines, look: SpotLook, seed: number, p: Sheet, measure: Measure, faces: (a: number, b: number) => Box[] = () => [], light: Light = () => null, busy?: (a: number, b: number, at: Box) => number): Piece[] => {
  const way = { stack, steps, cinema }[look.set]; if (!way) return layOut(lines, look, seed, p, measure, faces, busy);
  const { width: W, height: H } = p; return way(lines.filter((l) => l.words.length), { W, H, room: roomOf(W, H, p.film), tall: H > W * 1.05, unit: (Math.min(W, H) / 1080) * (p.zoom ?? 1), measure, faces, light, busy, r: dice(seed), at: dice(seed ^ 0x5bd1e995), tones: look.tones });
};
/** Another colour for pieces of a ready style; everything else stays. */
export const tintPieces = (cs: Clip[], look: SpotLook, light: (c: Clip) => number | null) => {
  for (const c of cs) { if (!c.spot?.part) continue; const st = styleOf(c.text!.text, c.spot.part as Part, look.tones, 100, light(c), 0), was = c.text!; for (const k of ['color', 'stroke', 'strokeColor', 'shadow', 'shadowColor', 'line2', 'plate', 'bg', 'bgOn', 'bgOpacity', 'worn'] as const) { if (st[k] === undefined) delete was[k]; else Object.assign(was, { [k]: st[k] }); } c.spot = { ...c.spot, ...look }; }
};
