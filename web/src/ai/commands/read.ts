// From letters to words with ideas: splits a sentence, mends typing mistakes, and reads numbers, times and which clip is meant.
import type { At, Kind, Span, Which } from './plan.ts';
import { BY_LENGTH, COLOURS, type Entry, FILLER, type Lang, LONGEST, NUMBERS, ORDINALS, PHRASES, STEMS, isKnown, norm } from './words.ts';
import { knowsName } from './names.ts';

export interface Tok {
  w: string; // as compared: lower case, mended
  a: number; b: number; // place in the sentence as typed
  c: Set<string>; // ideas
  n?: number; // a number; times are in seconds
  time?: boolean; // written as a clock time, 0:10
  ratio?: string; hex?: string; quote?: string; emoji?: string;
  p?: number; // 1080 in "1080p"
  ord?: number; // third = 3, last = -1
  stop?: string; // punctuation
  used?: boolean;
  fixed?: boolean; // a typing mistake was mended
  unknown?: boolean;
}
export interface Q { v: number; u: '' | 'sec' | 'percent' | 'x' | 'deg'; i: number; j: number }

// Quotes, clock times, ratios, numbers with their unit, emoji, words, marks.
const RATIO = /^(9|16|1|4|3|21)\s?[:x/]\s?(16|9|1|5|4|3)$/;
const PART = new RegExp([
  '"([^"]*)"|“([^”]*)”|«([^»]*)»|„([^“”]*)[“”]', "(?<=^|\\s)'([^']+(?:'[a-z]+[^']*)*)'(?=$|[\\s,.!?])",
  '(#[0-9a-f]{6}\\b)', '(\\d{1,2}:\\d{1,2}(?::\\d{2})?(?:\\.\\d+)?)', '(\\d+(?:[.,]\\d+)?)', '([\\p{Extended_Pictographic}\\p{Regional_Indicator}][\\p{Extended_Pictographic}\\p{Regional_Indicator}\\p{M}\\u200d\\ufe0f\\u{1f3fb}-\\u{1f3ff}]*)',
  "([\\p{L}\\p{M}\\u200c\\u200d][\\p{L}\\p{M}\\p{Nd}\\u200c\\u200d]*(?:['’&][\\p{L}\\p{M}]+)*)", '([,.;:!?%&+@/\\n]|-+>?|–|—|→|\\u0964)',
].join('|'), 'giu');
const DIGITS = /[\u0966-\u096f\u0ce6-\u0cef\u0be6-\u0bef\u0c66-\u0c6f\u0d66-\u0d6f]/g;
const latin = (s: string) => s.replace(DIGITS, (d) => String((d.charCodeAt(0) - 0x966) % 0x80 % 10));

const clock = (s: string) => s.split(':').reduce((t, x) => t * 60 + parseFloat(x), 0);

/** One letter added, missing, changed or swapped; two for long words. */
const apart = (a: string, b: string, most: number): number => {
  if (Math.abs(a.length - b.length) > most) return 9;
  let p2: number[] = [], p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const r = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      r.push(v); if (v < low) low = v;
    }
    if (low > most) return 9;
    p2 = p; p = r;
  }
  return p[b.length];
};
/** Slips too short for mending. */
const SLIPS: Record<string, string> = { ctu: 'cut', cutt: 'cut', cu: 'cut', teh: 'the', hte: 'the', adn: 'and', nad: 'and', andd: 'and', ad: 'add', addd: 'add', lst: 'last', las: 'last', fisrt: 'first', frist: 'first', clp: 'clip', cilp: 'clip', vdo: 'video', vido: 'video', sng: 'song', txt: 'text', mak: 'make', mke: 'make', evry: 'every', slw: 'slow', fst: 'fast', bg: 'background', scnd: 'second', secnd: 'second', u: 'you', ur: 'your', thsi: 'this', tihs: 'this', delet: 'delete', del: 'delete', rmv: 'remove', rmove: 'remove', undu: 'undo', wid: 'with', n: 'and', sond: 'sound', soun: 'sound', brite: 'bright', briter: 'brighter', vertcal: 'vertical', caps: 'caps' };
const mended = new Map<string, string>();
const mend = (w: string): string => {
  if (w.length < 4 || w.length > 16 || isKnown(w) || !/^[a-z]+$/.test(w)) return '';
  const had = mended.get(w); if (had !== undefined) return had;
  const most = w.length >= 8 ? 2 : 1; let best = '', d = 9;
  for (let l = w.length - most; l <= w.length + most; l++) for (const x of BY_LENGTH[l] ?? []) {
    if (x[0] !== w[0] && !(x[0] === w[1] && x[1] === w[0])) continue;
    // The same letters in another order are one slip, however many swaps it takes.
    const same = w.length === x.length && w[0] === x[0] && [...w].sort().join('') === [...x].sort().join(''), q = same ? 1 : apart(w, x, most); if (q > most) continue;
    // Short words are too easily something else: only a missing, doubled or swapped letter counts.
    if (w.length === 4 && x.length === 4 && !same) continue;
    if (w.length === 4 && x.length < 4) continue;
    const s = q + (x.length === w.length ? 0 : 0.1) + (x.at(-1) === w.at(-1) ? 0 : 0.2); if (s < d) { d = s; best = x; }
  }
  if (mended.size > 500) mended.clear();
  mended.set(w, best); return best;
};
/** clips, cutting, removed: the plain word, when that one is known. */
const plain = (w: string): string => {
  for (const [end, back] of [['ies', 'y'], ['es', ''], ['s', ''], ["'s", ''], ['ing', ''], ['ing', 'e'], ['ed', ''], ['ed', 'e'], ['ly', ''], ['er', '']] as const) if (w.endsWith(end) && w.length - end.length > 1) { const x = w.slice(0, -end.length) + back; if (PHRASES.has(x)) return x; if (/(.)\1$/.test(x) && PHRASES.has(x.slice(0, -1))) return x.slice(0, -1); }
  return '';
};
const stem = (w: string): Entry | null => { for (const x of STEMS.get(w.slice(0, 2)) ?? []) if (w.startsWith(x.stem)) return x.e; return null; };
const NUM = new Map(Object.entries(NUMBERS).map(([k, v]) => [norm(k), v])), COL = new Map(Object.entries(COLOURS).map(([k, v]) => [norm(k), v]));
// Number words of other languages that are also English words.
const DOUBTFUL = new Set(['teen', 'char', 'bees', 'dus', 'padi', 'panch']);
export const colourOf = (t: Tok): string | undefined => t.hex ?? (t.w === 'sky blue' || t.w === 'light blue' ? '#87c9f5' : t.w === 'dark blue' ? '#1d2f5f' : t.w === 'dark green' ? '#1f5b3a' : t.w === 'light green' ? '#a8f0a0' : t.w === 'dark red' ? '#8f1d22' : t.w === 'light pink' ? '#ffc4dd' : t.w === 'hot pink' ? '#ff2d9b' : COL.get(t.w));
const TWO = new Set(['sky blue', 'light blue', 'dark blue', 'dark green', 'light green', 'dark red', 'light pink', 'hot pink']);

export interface Read { text: string; toks: Tok[]; lang: Lang; mended: [string, string][] }
export const read = (sentence: string): Read => {
  const text = latin(sentence).slice(0, 600), raw: Tok[] = [];
  const mk = (w: string, a: number, b: number, o: Partial<Tok> = {}): Tok => ({ w, a, b, c: new Set(), ...o });
  for (const m of text.matchAll(PART)) {
    const a = m.index, b = a + m[0].length, q = m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5];
    if (q !== undefined) raw.push(mk('', a, b, { quote: q }));
    else if (m[6]) raw.push(mk(m[6].toLowerCase(), a, b, { hex: m[6].toLowerCase() }));
    else if (m[7]) raw.push(RATIO.test(m[7]) ? mk(m[7], a, b, { ratio: m[7], n: clock(m[7]), time: true }) : mk(m[7], a, b, { n: clock(m[7]), time: true }));
    else if (m[8]) raw.push(mk(m[8], a, b, { n: parseFloat(m[8].replace(',', '.')) }));
    else if (m[9]) raw.push(mk(m[9], a, b, { emoji: m[9] }));
    else if (m[10]) { const w = norm(m[10]), s = Object.hasOwn(SLIPS, w) ? SLIPS[w] : ''; raw.push(mk(s || w, a, b, s && s !== w ? { fixed: true } : {})); }
    else raw.push(mk(m[0], a, b, { stop: m[0] }));
  }
  // 1080p, 4k, 3rd, 2x, x2 and 1m20s stick to their number.
  for (let i = 0; i < raw.length; i++) {
    const t = raw[i], n = raw[i + 1], glued = n && n.a === t.b;
    if (t.n !== undefined && glued && !t.time) {
      if (/^p$/.test(n.w) && t.n >= 144) { t.p = t.n; t.b = n.b; raw.splice(i + 1, 1); }
      else if (n.w === 'k' && (t.n === 4 || t.n === 2)) { t.p = t.n === 4 ? 2160 : 1440; t.b = n.b; raw.splice(i + 1, 1); }
      else if (/^(st|nd|rd|th)$/.test(n.w)) { t.ord = t.n; t.w += n.w; t.n = undefined; t.b = n.b; raw.splice(i + 1, 1); }
    }
    // +20% and -20%: the sign is part of the wish, not a break in the sentence.
    if (t.stop && /^[+-]$/.test(t.stop) && n?.n !== undefined && glued && (!raw[i - 1] || raw[i - 1].b < t.a) && raw[i - 1]?.n === undefined) { n.c.add(t.stop === '+' ? 'up' : 'down'); raw.splice(i, 1); }
    if (t.n !== undefined && glued && n.w === 's' && /^[5-9]0$/.test(t.w) && /^(look|style|vibe|vibes|effect|filter|film|music|movie|video|theme|feel|tv|vhs|song)$/.test(raw[i + 2]?.w ?? '')) { t.w += 's'; t.n = undefined; t.b = n.b; raw.splice(i + 1, 1); }
    if (t.w === 'x' && glued && n.n !== undefined && !t.stop) { n.w = 'x'; n.a = t.a; raw.splice(i, 1); raw.splice(i + 1, 0, mk('x', n.b, n.b)); }
    if (t.n !== undefined && (t.w === '9' || t.w === '16' || t.w === '1' || t.w === '4' || t.w === '3' || t.w === '21')) {
      const s = raw[i + 1], u = raw[i + 2]; if (s && u?.n !== undefined && (s.w === 'by' || s.w === 'x' || s.w === '/' || s.w === ':') && RATIO.test(`${t.w}:${u.w}`)) raw.splice(i, 3, mk(`${t.w}:${u.w}`, t.a, u.b, { ratio: `${t.w}:${u.w}` }));
    }
  }
  // Which language: words that only one of them has.
  const votes: Partial<Record<Lang, number>> = {};
  for (const t of raw) { const e = PHRASES.get(t.w) ?? (t.w && !t.stop ? stem(t.w) : null); if (e?.c.size && !e.langs.has('en') && !FILLER.has(t.w)) for (const l of e.langs) votes[l] = (votes[l] ?? 0) + 1 / e.langs.size; }
  const [lang, count] = (Object.entries(votes) as [Lang, number][]).sort((a, b) => b[1] - a[1])[0] ?? ['en', 0];
  const has = (e: Entry | null | undefined) => !!e && (e.c.size > 0 || (count > 0 && e.langs.has(lang)));
  const ideas = (e: Entry) => new Set([...e.c, ...(count > 0 && e.langs.has(lang) ? e.weak : [])]);

  const toks: Tok[] = [], fixes: [string, string][] = [];
  for (let i = 0; i < raw.length;) {
    const t = raw[i];
    if (t.quote !== undefined || t.ratio || t.hex || t.emoji || t.time || t.p) { toks.push(t); i++; continue; }
    let n = 0, hit: Entry | undefined, key = '', w = '';
    for (let k = 1; k <= LONGEST && i + k <= raw.length; k++) {
      const x = raw[i + k - 1]; if (x.quote !== undefined || x.time || x.p || x.ord || (x.stop && !/^[&%@/-]$/.test(x.stop))) break;
      w += (k > 1 && x.w !== '/' && raw[i + k - 2].w !== '/' ? ' ' : '') + x.w; const y = w.replace(/ & /g, ' & ').replace(/ - /g, '-').replace(/-(?=\w)/g, '-');
      const e = PHRASES.get(y) ?? PHRASES.get(y.replace(/(\w)-(\w)/g, '$1 $2')); if (has(e)) { n = k; hit = e; key = y; }
      if (TWO.has(y)) { n = k; hit = undefined; key = y; }
    }
    if (n) {
      const m: Tok = { ...t, w: key, b: raw[i + n - 1].b, c: new Set([...(hit ? ideas(hit) : ['colour_']), ...t.c]) };
      if (n === 1) { if (NUM.has(key) && m.n === undefined && (count > 0 || !DOUBTFUL.has(key))) m.n = NUM.get(key); if (key in ORDINALS) m.ord = ORDINALS[key]; if (t.stop) m.stop = t.stop; }
      if (n > 1) { delete m.n; delete m.stop; }
      toks.push(m); i += n; continue;
    }
    if (t.stop) { toks.push(t); i++; continue; }
    if (t.n === undefined && NUM.has(t.w) && (count > 0 || !DOUBTFUL.has(t.w))) t.n = NUM.get(t.w);
    if (t.w in ORDINALS) t.ord = ORDINALS[t.w];
    if (t.n === undefined && t.ord === undefined && !FILLER.has(t.w) && !COL.has(t.w)) {
      const p = plain(t.w), e = p ? PHRASES.get(p) : stem(t.w);
      if (has(e)) { t.c = ideas(e!); if (p) t.w = p; }
      else if (!knowsName(t.w)) {
        const x = mend(t.w), y = x ? PHRASES.get(x) : undefined;
        if (x) { fixes.push([t.w, x]); t.fixed = true; t.w = x; if (has(y)) t.c = ideas(y!); else if (NUM.has(x)) t.n = NUM.get(x); else if (x in ORDINALS) t.ord = ORDINALS[x]; } else t.unknown = true;
      }
    }
    if (COL.has(t.w)) t.c.add('colour_');
    toks.push(t); i++;
  }
  // A mended word may complete a phrase ("blakc and white").
  if (fixes.length && !text.startsWith('\u0001')) for (let i = 0; i < toks.length; i++) if (toks[i].fixed) for (const [x, y] of [[i - 2, i + 1], [i - 1, i + 2], [i, i + 3], [i - 1, i + 1], [i, i + 2]]) {
    const part = toks.slice(Math.max(0, x), y); if (x < 0 || part.length !== y - x || part.some((q) => q.quote !== undefined || q.n !== undefined)) continue;
    const e = PHRASES.get(part.map((q) => q.w).join(' ')); if (e?.c.size) { toks.splice(x, part.length, { ...part[0], w: part.map((q) => q.w).join(' '), b: part.at(-1)!.b, c: ideas(e), fixed: true, unknown: false }); break; }
  }
  // "second" is a number before a clip, else a length of time.
  toks.forEach((t, i) => {
    if (t.w !== 'second') { if (t.c.has('second_')) t.ord = 2; if (t.c.has('third_')) t.ord = 3; if (t.w === 'first' || t.w === '1st' || (t.c.has('first') && t.ord === undefined)) t.ord = 1; if (t.c.has('last') && t.ord === undefined) t.ord = -1; return; }
    const p = toks[i - 1], n = toks[i + 1], thing = n && (hasAny(n, 'clip', 'video', 'photo', 'text', 'sticker', 'caption', 'half', 'last', 'overlay_') || (n.c.has('and') && toks[i + 2]?.ord !== undefined));
    if (p?.n === undefined && !p?.c.has('half') && !p?.c.has('first') && !p?.c.has('last') && thing) { t.ord = 2; t.c.delete('sec'); } else t.ord = undefined;
  });
  return { text, toks, lang: count > 0 ? lang : 'en', mended: fixes };
};
export const hasAny = (t: Tok, ...c: string[]) => c.some((x) => t.c.has(x));

// ---------- amounts and times ----------

const unitOf = (t: Tok | undefined): [Q['u'], number] | null => !t ? null : t.c.has('sec') && t.ord === undefined ? ['sec', 1] : t.c.has('min') ? ['sec', 60] : t.c.has('ms') ? ['sec', 0.001] : t.c.has('hour') ? ['sec', 3600] : t.c.has('percent') ? ['percent', 1] : t.w === 'x' || t.w === 'times' ? ['x', 1] : /^(degree|degrees|deg|°)$/.test(t.w) ? ['deg', 1] : null;
/** All amounts among the words: "1 minute 20 seconds" is one of them, 80 seconds. */
export const amounts = (ts: Tok[]): Q[] => {
  const out: Q[] = [];
  for (let i = 0; i < ts.length; i++) {
    const t = ts[i]; if (t.used) continue;
    if (t.time && !t.ratio) { out.push({ v: t.n!, u: 'sec', i, j: i }); continue; }
    if (t.time && t.ratio) { out.push({ v: t.n!, u: 'sec', i, j: i }); continue; }
    if (t.c.has('double') && t.n === undefined) { out.push({ v: 2, u: 'x', i, j: i }); continue; }
    if (t.c.has('triple')) { out.push({ v: 3, u: 'x', i, j: i }); continue; }
    if (t.c.has('half') && t.n === undefined) { const k = /^(a|of a)$/.test(ts[i + 1]?.w ?? '') ? i + 2 : i + 1, u = unitOf(ts[k]); if (u?.[0] === 'sec') { out.push({ v: 0.5 * u[1], u: 'sec', i, j: k }); i = k; } continue; }
    if (t.n === undefined || t.c.has('clip')) { // "a second", "a minute"
      if ((t.w === 'a' || t.w === 'one') && unitOf(ts[i + 1])?.[0] === 'sec') { let v = unitOf(ts[i + 1])![1], j = i + 1; if (ts[j + 1]?.w === 'and' && ts[j + 2]?.w === 'a' && ts[j + 3]?.c.has('half')) { v *= 1.5; j += 3; } out.push({ v, u: 'sec', i, j }); i = j; }
      continue;
    }
    let v = t.n, j = i;
    if (ts[j + 1]?.n !== undefined && !ts[j + 1].time && v >= 20 && v < 100 && v % 10 === 0 && ts[j + 1].n! < 10 && !/^\d/.test(t.w)) v += ts[++j].n!;
    if (ts[j + 1]?.w === 'and' && ts[j + 2]?.w === 'a' && ts[j + 3]?.c.has('half')) { v += 0.5; j += 3; } else if (ts[j + 1]?.w === 'hundred') { v *= 100; j++; }
    if (ts[j + 1]?.stop === '-' && unitOf(ts[j + 2])) j++;
    if (ts[j + 1]?.w === 'more') { const u2 = unitOf(ts[j + 2]); if (u2) j++; }
    const u = unitOf(ts[j + 1]);
    if (!u) { out.push({ v, u: '', i, j }); i = j; continue; }
    j++; v *= u[1];
    const prev = out.at(-1), near = prev && prev.u === 'sec' && u[0] === 'sec' && prev.v >= 60 && u[1] < 60 && (prev.j === i - 1 || (prev.j === i - 2 && ts[i - 1].c.has('and')));
    if (near && !ts[prev.i].time) { prev.v += v; prev.j = j; } else out.push({ v, u: u[0], i, j });
    i = j;
  }
  return out;
};
const use = (ts: Tok[], i: number, j: number) => { for (let k = Math.max(0, i); k <= j; k++) ts[k].used = true; };

export interface When { span?: Span; at?: At; cuts?: At[]; dur?: number; every?: number; to?: number; by?: number; head?: boolean }
/** Reads times and marks the words it used. */
export const when = (ts: Tok[]): When => {
  const out: When = {}, qs = amounts(ts);
  type P = { at: At; i: number; j: number; q?: Q };
  const named = (i: number): P | null => { const t = ts[i]; if (!t || t.used) return null; const art = /^(the|very)$/.test(t.w) ? 1 : 0, x = ts[i + art]; if (!x) return null; const at: At | null = x.c.has('here') ? 'head' : x.c.has('start_') ? 'start' : x.c.has('end_') ? 'end' : x.c.has('middle') ? 'middle' : null; return at === null ? null : { at, i, j: i + art }; };
  /** A time starting at word i; `loose` also takes a bare number. */
  const point = (i: number, loose: boolean): P | null => { while (ts[i] && /^(the|about|exactly|second|seconds|sec|minute|time)$/.test(ts[i].w) && ts[i + 1]?.n !== undefined) i++; const q = qs.find((x) => x.i === i); if (q && (q.u === 'sec' || (loose && q.u === ''))) return { at: q.v, i, j: q.j, q }; return named(i); };
  const bare = (p: P | null) => p?.q?.u === '';
  const lead = (i: number, ...w: string[]) => i >= 0 && !ts[i].used && ts[i].c.size > 0 && w.some((x) => ts[i].c.has(x));
  const dash = (t?: Tok) => !!t && (t.c.has('to') || /^(-+>?|–|—|→)$/.test(t.stop ?? ''));

  // the first 5 seconds, the last minute, first half
  for (let i = 0; i < ts.length && !out.span; i++) {
    const t = ts[i]; if ((t.ord !== 1 && t.ord !== -1 && t.ord !== 2) || (t.c.has('from_post') && ts[i - 1]?.n !== undefined)) continue;
    const q = qs.find((x) => x.i === i + 1) ?? (unitOf(ts[i + 1])?.[0] === 'sec' && t.ord !== 2 ? { v: unitOf(ts[i + 1])![1], u: 'sec' as const, i: i + 1, j: i + 1 } : null);
    if (q?.u === 'sec' && t.ord !== 2) { out.span = t.ord === 1 ? { from: 'start', to: q.v } : { from: { back: q.v }, to: 'end' }; use(ts, i, q.j); }
    else if (ts[i + 1]?.c.has('half') && !ts[i + 2]?.c.has('sec')) { out.span = t.ord === 1 ? { from: 'start', to: 'middle' } : { from: 'middle', to: 'end' }; use(ts, i, i + 1); }
  }
  // 5 seconds from the start; the last thing before a "to" pair
  const btw = ts.findIndex((t) => t.w === 'between' && !t.used);
  for (let i = 0; i < ts.length && !out.span; i++) {
    const from = lead(i, 'from') && !lead(i, 'from_post'), k = from ? i + 1 : i, clue = from || btw >= 0;
    let a = point(k, true); if (!a) continue;
    // 5 se 10 second tak: the small words come after.
    if (ts[a.j + 1]?.c.has('from_post')) { let m = a.j + 2; const b = point(m, true); if (b && !(bare(a) && bare(b) && !ts[b.j + 1]?.c.has('to_post'))) { let j = b.j; if (ts[j + 1]?.c.has('to_post')) j++; if (bare(a) && b.q && b.q.v >= 60 && b.q.u === 'sec' && !ts[b.q.i].time) a = { ...a, at: (a.at as number) * 60 }; out.span = { from: a.at, to: b.at }; use(ts, i, j); break; } m = a.j + 1; }
    const s = ts[a.j + 1]; if (!(dash(s) || (btw >= 0 && s?.c.has('and')))) continue;
    const b = point(a.j + 2, true); if (!b) continue;
    if (bare(a) && bare(b) && !clue) continue; // "clips 2 to 4" is not a time
    if (bare(a) && b.q?.u === 'sec' && !ts[b.i].time && ts[b.q.j].c.has('min')) a = { ...a, at: (a.at as number) * 60 };
    if (named(k) && !clue && typeof b.at !== 'number') continue;
    out.span = { from: a.at, to: b.at }; use(ts, btw >= 0 && btw < i ? btw : i, b.j);
  }
  for (let i = 0; i < ts.length && !out.span; i++) {
    if (ts[i].used || !ts[i].c.size) continue;
    const p = point(i + 1, true); if (!p) continue;
    const clip = ts[p.j + 1] && hasAny(ts[p.j + 1], 'clip'); if (clip) continue;
    if (lead(i, 'after') && !/^(following)$/.test(ts[i].w)) { out.span = { from: p.at, to: 'end' }; use(ts, i, p.j); }
    else if (lead(i, 'before')) { out.span = { from: 'start', to: p.at }; use(ts, i, p.j); }
    else if (lead(i, 'from') && !lead(i, 'from_post')) { const on = ts[p.j + 1]; if (p.at === 'head' || typeof p.at === 'number') { out.span = { from: p.at, to: 'end' }; use(ts, i, p.j + (on && /^(on|onwards|onward|forward)$/.test(on.w) ? 1 : 0)); } }
    else if (/^(until|till|up to|upto)$/.test(ts[i].w)) { out.span = { from: 'start', to: p.at }; use(ts, i, p.j); }
  }
  const left = amounts(ts);
  for (const q of left) {
    const b = ts[q.i - 1], bb = ts[q.i - 2];
    if (q.u !== 'sec' && !(q.u === '' && b && (b.c.has('at') || (b.w === 'second' && bb?.c.has('at'))))) continue;
    if (ts[q.i].ratio) continue;
    if (b?.c.has('at') || (b && bb?.c.has('at') && /^(the|about|second|exactly)$/.test(b.w))) { (out.cuts ??= []).push(q.v); out.at ??= q.v; use(ts, q.i - (b.c.has('at') ? 1 : 2), q.j); }
    else if (b?.c.has('per') || b?.w === 'every') { out.every = q.v; use(ts, q.i - 1, q.j); }
    else if (ts[q.i].time && out.at === undefined && !b?.c.has('to') && b?.w !== 'for') { (out.cuts ??= []).push(q.v); out.at = q.v; use(ts, q.i, q.j); }
    else if (out.cuts && (b?.c.has('and') || b?.stop === ',')) { out.cuts.push(q.v); use(ts, q.i - 1, q.j); }
    else if (b?.c.has('to')) { out.to = q.v; use(ts, q.i - 1, q.j); }
    else if (b?.w === 'by') { out.by = q.v; use(ts, q.i - 1, q.j); }
    else if (out.dur === undefined) { out.dur = q.v; use(ts, q.i, q.j); }
  }
  if (out.at === undefined) for (let i = 0; i < ts.length; i++) {
    const p = !ts[i].used ? named(i) : null; if (!p) continue;
    const b = ts[i - 1], near = b && (b.c.has('at') || b.c.has('to') || /^(in|from)$/.test(b.w));
    if (p.at === 'head') { out.at = 'head'; out.head = true; use(ts, near ? i - 1 : i, p.j); break; }
    if (p.at === 'middle' && !b?.c.has('at')) continue; // "in the middle" of the picture or of the video: the rule decides
    if (near && !b.c.has('move')) { out.at = p.at; use(ts, i - 1, p.j); break; }
  }
  return out;
};

// ---------- which clip ----------

const KINDS: [string, Kind][] = [['caption', 'caption'], ['sticker', 'sticker'], ['music', 'music'], ['text', 'text'], ['photo', 'photo'], ['pip', 'overlay'], ['overlay_', 'overlay'], ['voice', 'sound']];
/** Which clips a clause speaks of. `obj` names the kinds that are the thing being worked on, not the thing being added. */
export const which = (ts: Tok[], obj = true): Which => {
  let kind: Kind | undefined; if (obj) for (const [c, k] of KINDS) if (ts.some((t) => t.c.has(c) && !t.used)) { kind = k; break; }
  const wk = (o: Which): Which => (kind ? { ...o, kind } : o);
  const nouny = (t?: Tok) => !!t && hasAny(t, 'clip', 'video', 'photo', 'text', 'caption', 'sticker', 'overlay_', 'music');
  const n: number[] = [];
  for (let i = 0; i < ts.length; i++) {
    const t = ts[i]; if (t.used) continue;
    if (t.c.has('nextc')) { t.used = true; return { who: 'next' }; }
    if (t.c.has('prevc')) { t.used = true; return { who: 'prev' }; }
    if (t.ord !== undefined) { // third clip, first two clips, second and third clips, second last clip
      const nx = ts[i + 1];
      if (nx?.n !== undefined && nouny(ts[i + 2]) && (t.ord === 1 || t.ord === -1)) { for (let k = 0; k < Math.min(50, nx.n); k++) n.push(t.ord === 1 ? k : -1 - k); use(ts, i, i + 1); i++; continue; }
      if (t.ord > 1 && nx?.ord === -1) { n.push(-t.ord); use(ts, i, i + 1); i++; continue; }
      n.push(t.ord > 0 ? t.ord - 1 : t.ord); t.used = true; continue;
    }
    if (t.n !== undefined && !t.time && !t.ratio && !t.p && Number.isInteger(t.n) && t.n > 0 && !t.c.has('clip')) { // clip 2, clips 2 and 3, clips 2 to 4
      const b = ts[i - 1]; if (!b || !(nouny(b) || (b.w === 'number' && nouny(ts[i - 2])))) continue;
      n.push(t.n - 1); t.used = true; let j = i + 1;
      while (ts[j] && ts[j + 1]?.n !== undefined && (ts[j].c.has('and') || ts[j].stop === ',' || ts[j].c.has('to') || ts[j].stop === '-') && !ts[j + 1].time) { const v = ts[j + 1].n! - 1; if (ts[j].c.has('to') || ts[j].stop === '-') for (let k = n.at(-1)! + 1; k < v; k++) n.push(k); n.push(v); use(ts, j, j + 1); j += 2; }
      i = j - 1;
    }
  }
  if (n.length) return wk({ who: 'nth', n: [...new Set(n)] });
  if (ts.some((t) => t.c.has('all') || (kind && !t.used && /^(photos|pictures|images|pics|photographs|texts|titles|stickers|emojis|overlays|slides)$/.test(t.w)))) return wk({ who: 'all' });
  if (ts.some((t) => t.c.has('this') && !t.used)) return wk({ who: 'this' });
  if (!kind && ts.some((t) => hasAny(t, 'video') || /^clips$/.test(t.w))) return { who: 'all' };
  return wk({ who: 'it' });
};
