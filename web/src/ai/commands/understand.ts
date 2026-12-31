// The rules that turn a typed sentence into a Plan. They run in well under a millisecond on a computer and need no model.
// How it goes: read.ts turns words into ideas, the sentence is parted at "and", "then" and commas, and each part is held
// against the rules below from the most special to the most general. A part that fits nothing is reported, never guessed.
import type { Adjust, Blend, Voice } from '../../core/model.ts';
import type { At, Choice, Clear, Facts, Kind, Mood, Op, Place, Plan, Side, Step, Stuck, Understander, Which } from './plan.ts';
import { type Tok, type When, amounts, colourOf, hasAny, read, when, which } from './read.ts';
import { type Name, type NameKind, findName, namesOf } from './names.ts';
import { FILLER, PHRASES } from './words.ts';
import { needOf } from '../../core/wear.ts';

interface Hit { ops: Op[]; sure?: number; ask?: Plan['ask'] }
const say = (...x: string[]): Choice[] => x.map((s) => ({ label: s[0].toUpperCase() + s.slice(1), say: s }));
const cannot = (why: string, ...near: string[]): Hit => ({ ops: [{ do: 'cannot', why, ...(near.length ? { near: say(...near) } : {}) }] });
const ask = (question: string, choices: Choice[], fill?: string): Hit => ({ ops: [], ask: { question, choices, ...(fill ? { fill } : {}) } });

const dull = (t: Tok) => FILLER.has(t.w) || hasAny(t, 'left', 'right', 'top', 'bottom', 'add', 'remove', 'make', 'here', 'it', 'this', 'all', 'sec', 'min', 'music', 'sound', 'text', 'cut', 'clip', 'video', 'photo', 'select', 'play', 'make') || (!!t.stop && !/\w/.test(t.w));
/** One part of the sentence with the questions the rules ask of it. */
class Part {
  has: (...c: string[]) => boolean;
  constructor(public ts: Tok[], public text: string, public f: Facts, public verbs: Set<string> = new Set()) { this.has = (...c) => c.some((x) => verbs.has(x) || ts.some((t) => t.c.has(x))); }
  /** The words of this part as typed, for the few rules that go by the order of words. */
  get raw() { const q = this.ts.filter((t) => t.b > t.a); return q.length ? this.text.slice(q[0].a, q.at(-1)!.b).toLowerCase() : ''; }
  /** A rule that has read the whole part itself says so. */
  known() { void this.when; for (const t of this.ts) { t.unknown = false; t.used = true; } }
  own(...c: string[]) { return c.some((x) => this.ts.some((t) => t.c.has(x))); }
  word(re: RegExp) { return this.ts.some((t) => re.test(t.w)); }
  private w: When | null = null;
  get when(): When { return (this.w ??= when(this.ts)); }
  /** Forgets the times read so far, after a rule that did not fit. */
  again() { this.w = null; }
  colourish() { return this.ts.some((t) => t.c.has('colour_') || t.hex); }
  name(kinds: NameKind[], least = 2): Name | null {
    const f = findName(this.ts.map((t) => t.w), kinds, least, this.ts.map(dull)); if (!f) return null;
    for (let i = f.from; i < f.to; i++) { this.ts[i].used = true; this.ts[i].unknown = false; }
    // "sad piano music": both words describe the same song.
    for (const t of this.ts) if (!t.used && t.w && namesOf(t.w).some((x) => x.k === f.hit.k)) t.used = true;
    return f.hit;
  }
  peek(kinds: NameKind[], least = 2): Name | null { return findName(this.ts.map((t) => t.w), kinds, least, this.ts.map(dull))?.hit ?? null; }
  /** A name of two words or more. */
  long(kinds: NameKind[]): Name | null { const f = findName(this.ts.map((t) => t.w), kinds, 2, this.ts.map(() => true)); return f?.hit ?? null; }
  colour(): string | undefined { for (const t of this.ts) { const c = t.c.has('colour_') || t.hex ? colourOf(t) : undefined; if (c) { t.used = true; return c; } } return undefined; }
  on(obj = true): Which { void this.when; return which(this.ts, obj); }
  /** 0.5 for "a bit", 1.75 for "a lot". */
  get much() { return this.has('bit') ? 0.5 : this.has('lot') && !this.word(/^(extra)$/) ? 1.75 : 1; }
  /** The first amount of a sort that no time took. */
  amount(...u: ('' | 'percent' | 'x' | 'deg')[]) { void this.when; const q = amounts(this.ts).find((x) => (u as string[]).includes(x.u)); if (q) for (let k = q.i; k <= q.j; k++) this.ts[k].used = true; return q; }
  place(): Place | undefined {
    const l = this.own('left'), r = this.own('right'), t = this.own('top') || (/\bon top\b(?! of)/.test(this.raw) && this.own('caption', 'text', 'sticker')), b = this.own('bottom');
    if (t && l) return 'topleft'; if (t && r) return 'topright'; if (b && l) return 'bottomleft'; if (b && r) return 'bottomright';
    return t ? 'top' : b ? 'bottom' : l ? 'left' : r ? 'right' : this.own('middle') ? 'middle' : undefined;
  }
  get off() { return this.has('remove', 'no') && !this.own('add'); }
}

const RATIO_WORDS: [string, string][] = [['vertical', '9:16'], ['wide', '16:9'], ['square', '1:1'], ['feed', '4:5'], ['classic', '4:3'], ['threefour', '3:4'], ['ultra', '21:9']];
const ratioOf = (p: Part) => p.ts.find((t) => t.ratio && !t.used)?.ratio ?? RATIO_WORDS.find(([c]) => p.own(c))?.[1];
const CLEARS: [string, Clear][] = [['caption', 'captions'], ['transition', 'transitions'], ['sticker', 'stickers'], ['effect', 'effects'], ['filter', 'filters'], ['animate', 'animations'], ['music', 'music'], ['text', 'text'], ['pip', 'overlays'], ['overlay_', 'overlays'], ['vofx', 'voice'], ['marker', 'markers'], ['fade', 'fades'], ['crop', 'crop'], ['curve', 'speed']];
const LOOKS: [string, keyof Adjust, number][] = [['bright', 'exposure', 1], ['dark', 'exposure', -1], ['contrast', 'contrast', 1], ['saturate', 'saturation', 1], ['desaturate', 'saturation', -1], ['warm', 'temp', 1], ['cool', 'temp', -1], ['tint', 'tint', 1], ['highlights', 'highlights', 1], ['shadows', 'shadows', 1], ['sharp', 'sharpen', 1], ['vignette', 'vignette', 1], ['grain', 'grain', 1], ['faded', 'fade', 1]];
const LANGS: Record<string, string> = { kannada: 'kn', hindi: 'hi', tamil: 'ta', telugu: 'te', malayalam: 'ml', english: 'en', ಕನ್ನಡ: 'kn', हिंदी: 'hi', हिन्दी: 'hi', தமிழ்: 'ta', తెలుగు: 'te', മലയാളം: 'ml', marathi: 'mr', bengali: 'bn', gujarati: 'gu', punjabi: 'pa', urdu: 'ur' };

// ---------- words on the picture ----------

/** A letter for what each word can be in a description of a text: p preposition, d article, c colour, l place, n number, u unit, s size, b weight, y style name, m noun, h filler, o other. */
const shapeOf = (t: Tok): string => (/^at the /.test(t.w) && hasAny(t, 'top', 'bottom', 'start_', 'end_') ? 'h' : t.n !== undefined && !t.c.has('clip') ? 'n' : t.quote !== undefined || t.emoji ? 'o' : /^(in|at|on|of|with|to|for|from|until|till|after|over|across|using|and)$/.test(t.w) ? 'p' : /^(the|a|an|my|very|whole)$/.test(t.w) ? 'd' : hasAny(t, 'top', 'bottom', 'left', 'right', 'middle', 'start_', 'end_', 'position') || t.w === 'side' ? 'l'
  : hasAny(t, 'bold', 'italic', 'upper', 'box') ? 'b' : /^(big|bigger|large|larger|small|smaller|huge|tiny|giant|medium|little)$/.test(t.w) ? 's' : colourOf(t) ? 'c' : hasAny(t, 'sec', 'min', 'ms') || t.w === 'second' ? 'u' : t.ord !== undefined ? 'f' : hasAny(t, 'here') || /^(please|pls|plz)$/.test(t.w) || (hasAny(t, 'add', 'make', 'write', 'please') && !PHRASES.get(t.w)?.langs.has('en')) ? 'h'
  : hasAny(t, 'animate', 'font', 'text', 'colour', 'effect', 'video') || /^(style|screen|corner|size|colour|color|letters|frame|entire|time|duration)$/.test(t.w) ? 'm' : findName([t.w], ['style', 'in', 'loop', 'font']) ? 'y' : 'o');
const TAILS = [/hl+m?$/, /pd*(?:l+m?|s?b?c+m?|f?n?u(?:pn?u?)?|nu?p?(?:nu?)?|[sb]+m?|y+m+|m)$/, /[sb]m?$/, /h$/, /pd*nu?pd*(?:nu?|l)$/];
const words = (p: Part): { text: string; mods: Tok[] } | null => {
  const { ts } = p, q = ts.findIndex((t) => t.quote !== undefined);
  if (q >= 0) return { text: ts[q].quote!, mods: ts.filter((_, i) => i !== q) };
  let s = -1; ts.forEach((t, i) => { if (t.c.has('write') && (s < 0 || !ts[s].c.has('write'))) s = i; });
  if (s < 0 || !ts.slice(s + 1).length) { const k = ts.findIndex((t) => t.c.has('text')); if (k >= 0) s = Math.max(s, k); }
  if (s < 0) return null;
  const tail0 = ts.slice(s + 1); let body = tail0.slice();
  // "write a title ..." and "a title that says ..."
  while (body.length && (body[0].stop || (hasAny(body[0], 'text', 'write') && body.length > 1) || (/^(as|that|it|which|the|a|an)$/.test(body[0].w) && body[1] && hasAny(body[1], 'text', 'write')))) body.shift();
  const start = body.slice(), code = body.map(shapeOf); let n = body.length;
  for (let again = true; again && n > 0;) { again = false; for (const re of TAILS) { const m = re.exec(code.slice(0, n).join('')); if (m && m[0].length && (m.index > 0 || re === TAILS[0] || code.slice(0, n).every((c) => c !== 'o'))) { n = m.index; again = true; break; } } }
  while (n > 0 && body[n - 1].stop && !/[!?.%]/.test(body[n - 1].stop!)) n--;
  body = body.slice(0, n);
  // "put Hello text on the screen": the words may stand before the noun.
  if (!body.length) { let a = 0, b = s; const own = (t: Tok) => t.unknown || (!t.c.size && !/^(the|a|an|some|my|in|on|at|this|with)$/.test(t.w)); while (a < b && !own(ts[a])) a++; while (b > a && !own(ts[b - 1])) b--; if (b > a) return { text: p.text.slice(ts[a].a, ts[b - 1].b), mods: [...ts.slice(0, a), ...ts.slice(b)] }; }
  const mods = [...ts.slice(0, s + 1), ...start.slice(n)];
  return { text: body.length ? p.text.slice(body[0].a, body.at(-1)!.b) : '', mods };
};
interface TextMods { color?: string; box?: string; big?: number; place?: Place; at?: At; dur?: number; until?: At; anim?: string; style?: string; font?: string; bold?: boolean; italic?: boolean; upper?: boolean }
const textMods = (p: Part, mods: Tok[]): TextMods => {
  const q = new Part(mods, p.text, p.f), o: TextMods = {}, w = q.when, box = mods.findIndex((t) => t.c.has('box') || t.c.has('background'));
  if (box >= 0) { const c = colourOf(mods[box - 1] ?? mods[0]) ?? colourOf(mods[box + 1] ?? mods[0]); o.box = c ?? '#111111'; for (const t of mods) if (colourOf(t) === c) { t.used = true; break; } mods = mods.filter((t) => !(c && colourOf(t) === c)); }
  const c = new Part(mods, p.text, p.f).colour(); if (c) o.color = c;
  const size = mods.find((t) => /^(big|bigger|large|larger|small|smaller|huge|tiny|giant)$/.test(t.w))?.w; if (size) o.big = /^(small|smaller|tiny)$/.test(size) ? (size === 'tiny' ? 0.45 : 0.65) : /^(huge|giant)$/.test(size) ? 2 : 1.45;
  const pl = q.place(); if (pl) o.place = pl;
  if (w.span) { o.at = w.span.from; o.until = w.span.to; } else { if (w.at !== undefined && w.at !== 'middle') o.at = w.at; if (w.dur !== undefined) o.dur = w.dur; }
  if (mods.some((t) => t.c.has('all'))) { o.at = 'start'; o.until = 'end'; }
  const font = q.name(['font']); if (font && mods.some((t) => t.c.has('font'))) o.font = font.id;
  const st = q.peek(['style']), an = q.peek(['in', 'loop']); if (an && mods.some((t) => t.c.has('animate')) ) o.anim = q.name(['in', 'loop'])!.id; else if (st) o.style = q.name(['style'])!.id; else if (an && mods.some((t) => t.w === 'with')) o.anim = q.name(['in', 'loop'])!.id;
  if (mods.some((t) => t.c.has('bold'))) o.bold = true; if (mods.some((t) => t.c.has('italic'))) o.italic = true; if (mods.some((t) => t.c.has('upper'))) o.upper = true;
  return o;
};
const addText = (p: Part): Hit => {
  const x = words(p); for (const t of p.ts) t.unknown = false;
  if (!x || !x.text.trim()) return ask('What should the text say?', [], 'add text "');
  const { font: _f, bold: _b, italic: _i, upper, box: _x, ...m } = textMods(p, x.mods);
  const ops: Op[] = [{ do: 'text', text: upper ? x.text.toUpperCase() : x.text, ...m }];
  if (_f || _b || _i || _x) ops.push({ do: 'textEdit', on: { who: 'nth', kind: 'text', n: [-1] }, ...(_f ? { font: _f } : {}), ...(_b ? { bold: true } : {}), ...(_i ? { italic: true } : {}), ...(_x ? { box: _x } : {}) });
  return { ops };
};

// ---------- the rules ----------

type Rule = (p: Part) => Hit | Op | null | false | undefined;
const TEXTY = new Set<Kind>(['text', 'caption']);
const nounKind = (p: Part): Kind | null => (p.own('caption') ? 'caption' : p.own('text') ? 'text' : p.own('sticker') ? 'sticker' : p.own('music') ? 'music' : p.own('photo') ? 'photo' : p.own('pip', 'overlay_') ? 'overlay' : null);
/** Is the clause about words: named, or "it" while a text is selected. */
const aboutText = (p: Part) => p.own('text', 'font') || (!nounKind(p) && !p.own('clip', 'video', 'all') && !!p.f.sel && TEXTY.has(p.f.sel));

/** Everyday words for a part of a person that something can stick to. */
const PARTS: [RegExp, Stuck][] = [[/\beyes?\b/, 'eyes'], [/\b(forehead|above (my|the|his|her) (head|face))\b/, 'forehead'], [/\b(mouth|lips)\b/, 'mouth'], [/\bleft hand\b/, 'left'], [/\b(right )?hand\b/, 'right'], [/\bhead\b/, 'forehead'], [/\bface\b/, 'face'], [/\b(body|person|me|him|her|man|woman|dancer)\b/, 'body']];
/** Where these stickers sit on a face, whatever part was named. */
const SITS: Record<string, Stuck> = { '🕶️': 'eyes', '👓': 'eyes', '👑': 'forehead', '🎩': 'forehead', '🎓': 'forehead', '🧢': 'forehead', '💋': 'mouth', '🥸': 'face', '😎': 'face' };
const WORN: [RegExp, string, string][] = [[/\b(sunglasses|shades|goggles)\b/, '🕶️', 'sunglasses'], [/\b(glasses|spectacles|specs)\b/, '👓', 'glasses'], [/\bhat\b/, '🎩', 'hat'], [/\bcap\b/, '🧢', 'cap'], [/\b(moustache|mustache|disguise)\b/, '🥸', 'disguise']];
const sideOf = (w: string): Side => (/^(top|up)$/.test(w) ? 'top' : /^(bottom|down)$/.test(w) ? 'bottom' : w as Side);
/** Orders that came with newer tools of the editor. They go by the words themselves, so they stand before the general rules. */
const NEWER: Rule[] = [
  // Effects that sit on somebody have names that say what else could be meant: a mirror twin, frozen clones, a face spotlight.
  (p) => p.own('add') && !p.off && (() => { const h = p.long(['effect']); const own = (id: string) => !!needOf(id) || id === 'whitebloom' || id === 'macrodash'; if (!h || !own(h.id)) return null; const n = p.name(['effect'], 2)!; return n && own(n.id) ? { ops: [{ do: 'effect', on: p.on(false), id: n.id }], sure: 0.92 } as Hit : null; })(),
  (p) => p.own('filler', 'repeats') && (p.has('cut', 'remove', 'trim', 'no', 'fix') || p.ts.length < 3) && { do: 'cutWords', what: p.own('filler') && p.own('repeats') ? 'both' : p.own('repeats') ? 'repeats' : 'fillers' },
  (p) => {
    // The word that was said is taken as typed. "the word X" needs a verb that looks for something.
    const m = /^(.*?)\b(?:(where|when|whenever|every ?time|each time|the moment)\s+(?:i|he|she|they|we|you|it|someone|somebody|the person)\s+(?:say|says|said|mention|mentions|mentioned|speak of|talk about|talks about|talked about)|(?:the |every |each |all the )?(?:spoken )?(?:word|phrase|sentence))\s+(?:the words?\s+|about\s+)?["“'']?(.+?)["”'']?[.!?]*$/iu.exec(p.raw); if (!m || !m[3].trim()) return null;
    const v = m[1], act = /\b(mute|bleep|beep|silence)\b/i.test(v) ? 'mute' : /\b(split)\b/i.test(v) ? 'split' : /\b(mark|marker|bookmark)\b/i.test(v) ? 'mark' : /\b(cut|remove|delete|take out|erase|trim|cut out|get rid)\b/i.test(v) ? (m[2] && /\b(part|bit|sentence|line|section|clip|scene)\b/i.test(v) ? 'line' : 'cut') : /\b(go|jump|find|search|seek|show|take me|play|skip)\b/i.test(v) ? 'go' : null;
    if (!act || (!m[2] && /^(bigger|smaller|bold|to|in|at|red|blue|white|yellow)\b/i.test(m[3]))) return null;
    p.known(); return { do: 'word', word: m[3].trim(), act } as Op;
  },
  (p) => p.own('ducking') && !p.own('cut', 'caption') && (p.own('music', 'soft', 'down', 'sound', 'ducking', 'mute')) && (() => {
    if (p.word(/^(stop|undo|disable|cancel|remove|no)/) && !p.own('down', 'soft')) return { do: 'duck', to: 1 } as Op;
    const q = p.amount('percent'); p.known(); return { do: 'duck', ...(q ? { to: /\bby\b/.test(p.raw) ? 1 - q.v / 100 : q.v / 100 } : p.own('half') ? { to: 0.5 } : p.own('mute') ? { to: 0 } : p.own('bit') ? { to: 0.5 } : p.own('lot') ? { to: 0.12 } : {}) } as Op;
  })(),
  // faces
  (p) => p.own('face_') && !/\bbehind (my|his|her|the|their)\b/.test(p.raw) && !p.own('background', 'zoom', 'sticker', 'genai', 'beauty') && (() => {
    const off = p.off && p.own('blur') || /\b(unblur|show (my|the|his|her) face|uncover)\b/.test(p.raw), pixel = /\b(pixel\w*|mosaic|censor\w*)\b/.test(p.raw);
    if (off) { p.known(); return { do: 'clear', what: 'patches', on: { who: 'all' } } as Op; }
    if (!p.own('blur') && !pixel && !/\b(hide|cover|anonymi[sz]e|mask)\b/.test(p.raw)) return null;
    const all = /\bfaces\b/.test(p.raw) || p.own('all'); p.known(); return { do: 'hideFace', how: pixel ? 'pixel' : 'blur', ...(all ? { all: true } : {}) } as Op;
  })(),
  (p) => /\bspot ?light\b/.test(p.raw) && (p.own('person', 'face_') || /\bon (him|her)\b/.test(p.raw)) && (p.known(), { do: 'spotlight' } as Op),
  (p) => {
    const part = PARTS.find(([re]) => re.test(p.raw))?.[1]; if (!part || p.own('background', 'blur', 'write', 'camera_')) return null;
    const thing: Kind | undefined = p.own('text') ? 'text' : p.own('sticker') ? 'sticker' : undefined;
    if (/\b(follow\w*|attach|stick|pin|glue|track|tie|lock|stay on|stays on|move with|moves with|fix)\b/.test(p.raw) && (thing || (p.f.sel && ['text', 'sticker'].includes(p.f.sel) && p.own('it', 'this')))) { p.known(); return { do: 'stick', on: thing ? { ...p.on(), kind: thing } : { who: 'this' }, part } as Op; }
    if (!p.has('add') || !/\b(on|over|onto|above|to)\b/.test(p.raw) || !/\b(my|his|her|the|their|a|person'?s?)\b/.test(p.raw)) return null;
    const e = p.ts.find((t) => t.emoji)?.emoji, worn = WORN.find(([re]) => re.test(p.raw)), n = e ? { id: e, name: e } : worn ? { id: worn[1], name: worn[2] } : p.name(['sticker'], 1); if (!n || thing === 'text') return null;
    p.known(); return { do: 'stick', on: { who: 'it' }, part: SITS[n.id] ?? part, sticker: n.id, name: n.name } as Op;
  },
  (p) => /\bmotion[- ]?blur\b/.test(p.raw) && (() => { const q = p.amount('percent'), o = p.on(false); p.known(); return { do: 'motionBlur', on: o, amount: p.off ? 0 : q ? Math.min(1, q.v / 100) : p.own('bit') ? 0.3 : p.own('lot') ? 0.9 : 0.6 } as Op; })(),
  // "stop the music at 0:20", "start the music at 0:05"
  (p) => p.own('music') && /^(please )?(stop|end|finish|start|begin)\b/.test(p.raw) && !p.own('fade', 'loud', 'soft') && (() => { const w = p.when, at = w.at ?? (w.span?.from !== 'start' ? w.span?.from : undefined); if (at === undefined) return null; p.known(); return (/^(please )?(start|begin)/.test(p.raw) ? { do: 'move', on: { who: 'it', kind: 'music' }, to: { at } } : { do: 'trim', on: { who: 'it', kind: 'music' }, edge: 'end', at }) as Op; })(),
  // "Chop it into 5 pieces" takes nothing away.
  (p) => /\b(in|into) (\d+|two|three|four|five|six|seven|eight|nine|ten|several|equal)( equal| same)? ?(parts?|pieces?|clips?|chunks?|sections?|bits)?\b/.test(p.raw) && p.has('cut', 'split', 'make', 'trim') && /\b(parts?|pieces?|clips?|chunks?|sections?|bits|halves)\b/.test(p.raw) && !p.own('sec', 'min') && (() => { const at = p.ts.findIndex((t) => /^(in|into)$/.test(t.w)), n = p.ts.slice(at + 1).find((t) => t.n !== undefined)?.n; if (!n || n < 2 || n > 100) return null; for (const t of p.ts.slice(at)) t.used = true; const o = p.on(); p.known(); return { do: 'split', on: o, parts: Math.round(n) } as Op; })(),
  (p) => /^(please )?silence (the|this|that|clip|it|my)\b/.test(p.raw) && !/\bparts?\b/.test(p.raw) && (() => { const s = p.when.span, o = p.on(); p.known(); return { do: 'mute', on: o.who === 'it' && p.own('all', 'video') ? { who: 'all' } : o, ...(s ? { span: s } : {}) } as Op; })(),
  // "too blue" asks for the other side of the colour, "dull" for more of it
  (p) => { const m = /\btoo (blue|cold|yellow|orange|red|green|pink|purple|magenta)\b/.exec(p.raw); if (!m || p.own('text', 'background')) return null; const o = p.on(); p.known(); const by: Partial<Adjust> = /blue|cold/.test(m[1]) ? { temp: 0.2 } : /yellow|orange|red/.test(m[1]) ? { temp: -0.2 } : m[1] === 'green' ? { tint: 0.2 } : { tint: -0.2 }; return { do: 'adjust', on: o, by } as Op; },
  (p) => /\b(look|looks|is|are|too|so|bit|very|seem|seems) (\w+ )?(dull|washed out|flat|lifeless|pale|boring colou?rs?)\b/.test(p.raw) && !p.own('sound', 'music') && !/\bmake it (look )?(dull|flat|pale|washed out)\b/.test(p.raw) && (() => { const o = p.on(); p.known(); return { do: 'adjust', on: o, by: { saturation: 0.2 } } as Op; })(),
  // "switch the first two clips"
  (p) => /^(please )?(switch|exchange|trade) (the )?((first|last) two|clips? \d+ (and|with)|\w+ and \w+) ?(clips?)?/.test(p.raw) && (() => { const o = p.on(); if (o.who !== 'nth' || o.n!.length !== 2) return null; const [a, b] = o.n![0] < 0 ? [...o.n!].reverse() : o.n!; p.known(); return { do: 'swap', a, b } as Op; })(),
  // layers, switching off, groups, gaps
  (p) => /\b(to|in|at) (the )?(very )?(front|back)\b(?! of the (video|movie|film|timeline))|\b(bring|send|move)\b.*\b(forwards?|backwards?)\b|\bbehind (everything|the (others?|other layers|text|sticker))\b|\bon top of (everything|the others?|all)\b|\b(one|a) layer (up|down|higher|lower)\b|\blayer (up|down)\b/.test(p.raw) && !p.own('background', 'blur', 'play', 'reverse', 'go') && !(p.own('clip', 'video') && !p.own('overlay_') && (!p.f.overlays || !/\b(bring|send)\b/.test(p.raw))) && (() => {
    const down = /\b(back|backwards?|behind|down|lower)\b/.test(p.raw), one = /\b(forwards?|backwards?|layer)\b/.test(p.raw), o = p.on(); p.known(); return { do: 'layer', on: o, to: down ? (one ? 'down' : 'bottom') : one ? 'up' : 'top' } as Op;
  })(),
  (p) => /\b(ungroup|un group|un-group)\b/.test(p.raw) && (p.known(), { do: 'group', off: true } as Op),
  (p) => /^(please )?(group|join|tie) (these|the|this|them|all|selected)?\b/.test(p.raw) && /\bgroup\b/.test(p.raw) && (p.known(), { do: 'group' } as Op),
  (p) => /\b(gaps?|empty (space|spaces|parts))\b/.test(p.raw) && (/\bclose\b/.test(p.raw) || /\bgaps? (between|on|in) (the )?(clips?|timeline|track)\b/.test(p.raw)) && (p.known(), { do: 'gaps' } as Op),
  (p) => /\bmark(ers?)?\b.*\bbeats?\b/.test(p.raw) && (p.known(), { do: 'markBeats' } as Op),
  (p) => /^(please )?(hide|switch off|turn off|disable|unhide|switch on|turn on|enable|show)\b/.test(p.raw) && (p.own('clip', 'caption', 'text', 'sticker', 'pip', 'overlay_') || (p.own('this', 'it', 'all') && p.ts.length < 6)) && !p.own('effect', 'filter', 'transition', 'background', 'bars', 'music', 'sound', 'mute', 'unmute', 'voice', 'noise', 'face_', 'marker') && (() => {
    const show = /^(please )?(unhide|switch on|turn on|enable|show)\b/.test(p.raw); if (show && /\bshow\b/.test(p.raw) && !/\bagain|back|hidden\b/.test(p.raw)) return null;
    const o = p.on(); p.known(); return { do: 'show', on: o.kind === 'caption' || o.kind === 'text' && o.who === 'it' && /\btexts|titles\b/.test(p.raw) ? { ...o, who: 'all' } : o, off: !show } as Op;
  })(),
  (p) => (/\b(this|same|that|the) (look|style|colou?rs?|filter|effect|grade|grading)\b.*\b(all|every|each|other|others|whole|everything)\b/.test(p.raw) || /\b(all|every|other)\b.*\b(look|looks) (like this|the same|like the (first|selected))\b/.test(p.raw)) && !p.own('text', 'caption') && !p.name(['filter', 'effect'], 2) && (p.known(), { do: 'lookAll' } as Op),
  // movement
  (p) => /\bscreen ?shot|\bsnap ?shot\b/.test(p.raw) && (p.known(), { do: 'export', what: 'picture' } as Op),
  (p) => (p.own('zoom') || /\b(closer|close|nearer) (to|on|in on)\b/.test(p.raw)) && !p.own('out_', 'transition', 'effect') && p.own('person', 'face_') && !p.own('background') && (p.known(), { do: 'reframe', zoom: p.own('bit') ? 1.2 : p.own('lot') ? 2 : 1.5 } as Op),
  (p) => { const m = /\bfrom (?:the )?(left|right|top|bottom)(?: side)? (?:to|till|towards) (?:the )?(left|right|top|bottom)\b/.exec(p.raw) ?? /\b(?:from )?(left|right|top|bottom) to (left|right|top|bottom)\b/.exec(p.raw); if (!m || m[1] === m[2] || p.own('flip', 'transition', 'wide')) return null; const o = p.on(); p.known(); return { do: 'travel', on: o, from: sideOf(m[1]), to: sideOf(m[2]) } as Op; },
  (p) => /\b(pan|slide|move) (it |the \w+ |this )?across\b/.test(p.raw) && (p.known(), { do: 'travel', on: p.on(), from: 'left', to: 'right' } as Op),
  (p) => /\bkey ?frames?\b/.test(p.raw) && (p.off ? { do: 'clear', what: 'keyframes', on: p.on() } : (() => { const o = p.on(false); p.known(); return { do: 'key', on: o } as Op; })()),
];

const HONEST: Rule[] = [
  (p) => p.own('tts') && cannot('Epic Cut cannot read text aloud. You can record your own voice instead.', 'record my voice'),
  (p) => p.own('genai') && cannot('Epic Cut does not make new pictures, faces or voices. It edits what you add.', 'remove the background', 'make a reel'),
  (p) => p.own('translate') && cannot('Epic Cut cannot translate or dub. Captions come out in the language that is spoken, and you can type over them.', 'add captions'),
  (p) => p.own('isolate_') && !p.off && { do: 'open', panel: 'isolate' },
  (p) => p.own('separate') && cannot('Epic Cut cannot pull a voice and music in the same recording apart.', 'cut the noisy parts', 'mute the sound'),
  (p) => p.own('stab') && !p.own('effect', 'add') && p.own('fix', 'make', 'remove', 'stab', 'down') && !p.peek(['effect'], 3) && !p.word(/^shaky$/) && cannot('Epic Cut cannot steady a shaky video. Slowing it down hides some of the shake.', 'make it half speed', 'cut the start by 1 second'),
  (p) => p.own('stab') && p.word(/^shaky$/) && (p.has('fix', 'remove', 'down', 'no') || p.own('too') || !p.own('add', 'make', 'effect')) && cannot('Epic Cut cannot steady a shaky video. Slowing it down hides some of the shake.', 'make it half speed'),
  (p) => p.own('watermark') && (p.has('remove', 'no', 'fix') || p.word(/^(remove|erase) /)) && cannot('Epic Cut cannot take things out of the picture. You can cut the edge off or cover the spot with a sticker.', 'crop the top by 10%', 'crop the bottom by 10%', 'add a square sticker'),
  (p) => p.own('beauty') && cannot('Epic Cut does not reshape or retouch faces. A soft look comes closest.', 'add the smooth skin effect', 'add the soft skin filter'),
  (p) => p.own('post') && !p.own('add') && cannot('Epic Cut has no account anywhere, so it cannot post for you. Export the video, then share it from your device.', 'export in 1080p'),
  (p) => p.own('download_') && (!p.own('export') || p.word(/^download$/)) && cannot('Epic Cut works on this device only and fetches nothing from the internet. Add a file from this device, or use the music and sounds it brings.', 'add happy music', 'open media'),
  (p) => p.word(/^(voice ?over|narration)$/) && p.own('add', 'make') && { do: 'open', panel: 'record' },
  (p) => p.own('camera_') && !(p.word(/^camera$/) && p.peek(['sfx', 'effect'], 2)) && (p.own('voice') || p.word(/voice/) ? { ops: [{ do: 'open', panel: 'record' }] } : cannot('Epic Cut does not use the camera or record the screen. Film with your camera app, then add the video.', 'open media')),
  (p) => p.own('where') && p.has('remove', 'cut', 'keep', 'trim', 'split', 'go') && !p.own('silence', 'noise') && cannot('Epic Cut cannot find a moment by what is seen in it. It can find words that are said. Or tell it the times, for example "cut from 0:10 to 0:15", or move the playhead there first.', 'split here', 'delete everything before the playhead', 'delete everything after the playhead'),
  (p) => p.own('upscale') && !p.own('export') && !p.word(/^(hd|full hd|make it 4k)$/) && cannot('Epic Cut cannot add detail that is not in the video. Sharpening makes edges look clearer, and you can choose a larger size when you export.', 'make it sharper', 'export in 4K'),
  (p) => p.own('boring') && ask('Epic Cut cannot judge what is boring, but it can do one of these.', say('cut the silent parts', 'remove the ums and repeated words', 'make a reel')),
  (p) => p.word(/^gif$/) && p.own('make', 'export') && !p.own('add') && cannot('Epic Cut does not write GIF files. A short MP4 plays everywhere a GIF does and looks better.', 'export in 480p'),
  (p) => p.own('mask') && { do: 'open', panel: 'mask' },
];

const WHOLE: Rule[] = [
  (p) => p.own('help') && p.ts.length < 7 && { do: 'help' },
  (p) => p.own('undo') && p.when.at === undefined && p.when.to === undefined && !p.when.span && !p.own('clip') && (p.own('all') ? { do: 'undo', times: 100 } : { do: 'undo', ...(p.ts.some((t) => t.n !== undefined) ? { times: Math.max(1, Math.min(100, Math.round(p.ts.find((t) => t.n !== undefined)!.n!))) } : p.own('double') ? { times: 2 } : {}) }),
  (p) => p.own('redo') && { do: 'redo' },
  (p) => p.own('template') && (p.own('add') && !p.own('make', 'export') ? { do: 'open', panel: 'templates' } : { do: 'template' }),
  (p) => p.own('rename') && (() => { const q = p.ts.find((t) => t.quote !== undefined)?.quote, i = p.ts.findIndex((t) => t.c.has('rename')); let rest = p.ts.slice(i + 1); while (rest[0] && (/^(to|as|the|project|video|it)$/.test(rest[0].w) || rest[0].stop)) rest = rest.slice(1); const name = q ?? (rest.length ? p.text.slice(rest[0].a, rest.at(-1)!.b) : ''); for (const t of p.ts) t.unknown = false; return name ? ({ do: 'name', name } as Op) : ask('What should the project be called?', [], 'rename the project to "'); })(),
  (p) => (p.own('export') || (p.ts.some((t) => t.p) && !p.own('add', 'text')) || (p.own('upscale') && !p.own('remove'))) && !p.own('keep', 'text') && (() => {
    const px = p.ts.find((t) => t.p)?.p ?? (p.word(/^(hd|full hd)$/) ? 1080 : p.word(/4k|ultra hd/) ? 2160 : undefined), n = p.amount('')?.v, h = px ?? (n && [480, 720, 1080, 1440, 2160].includes(n) ? n : undefined);
    return { do: 'export', ...(h ? { height: h } : {}), ...(p.own('photo', 'frame', 'freeze') ? { what: 'picture' } : p.own('sound', 'music') && !p.own('video') ? { what: 'sound' } : {}) } as Op;
  })(),
  (p) => (p.own('reel', 'best') || (p.word(/^reels?$/) && (p.when.dur !== undefined || p.word(/^(auto|automatic|automatically)$/)))) && !p.own('remove') && !(p.own('add') && p.word(/^effect$/)) && (() => {
    for (const t of p.ts) if (/^auto/.test(t.w)) t.unknown = false;
    if (p.word(/^a reel$/) && !p.own('best') && p.own('make') && p.ts.some((t) => /^(it|this|into|for|video)$/.test(t.w) || t.c.has('video'))) return ask('A reel can mean two things here.', [{ label: 'Tall shape, 9:16', say: 'make it 9:16' }, { label: 'Pick the best moments for me', say: 'make an automatic reel' }]);
    const w = p.when, s = w.dur ?? w.to; return { do: 'reel', ...(s ? { seconds: s } : {}), ...(p.own('no') || p.word(/^without/) ? { music: false } : {}) } as Op;
  })(),
  (p) => p.own('fps') && (() => { const n = p.ts.find((t) => t.n !== undefined && !t.time)?.n; return n && [24, 25, 30, 50, 60].includes(n) ? ({ do: 'fps', fps: n } as Op) : ask('Which frame rate?', say('set 24 fps', 'set 30 fps', 'set 60 fps')); })(),
  (p) => (p.own('go') || (p.word(/^go back$/) && p.when.to !== undefined)) && !p.own('zoom', 'move') && (() => { const w = p.when, at = w.at ?? w.to ?? w.dur ?? (p.own('end_') ? 'end' : p.own('start_') ? 'start' : p.own('middle') ? 'middle' : undefined); if (at !== undefined) return { do: 'goto', at } as Op; const o = p.on(); return o.who === 'nth' || o.who === 'next' || o.who === 'prev' || o.kind ? ({ do: 'select', on: o } as Op) : null; })(),
  (p) => p.own('marker') && !p.own('remove') && p.ts.length < 7 && (() => { const at = p.when.at; return { do: 'marker', ...(at !== undefined ? { at } : {}) } as Op; })(),
  (p) => p.own('open') && !p.own('add') && (() => { const k: [string, string][] = [['caption', 'captions'], ['music', 'audio'], ['sfx', 'audio'], ['sound', 'audio'], ['text', 'text'], ['sticker', 'stickers'], ['effect', 'effects'], ['transition', 'transitions'], ['filter', 'filters'], ['template', 'templates'], ['colour', 'adjust'], ['background', 'cutout'], ['shape', 'canvas']]; const h = k.find(([c]) => p.own(c)) ?? (p.word(/^(media|files|library)$/) ? ['', 'media'] : p.word(/^(audio)$/) ? ['', 'audio'] : null); for (const t of p.ts) if (/^(media|files|library|panel)$/.test(t.w)) t.unknown = false; return h ? ({ do: 'open', panel: h[1] } as Op) : null; })(),
];

const SOUND: Rule[] = [
  (p) => p.own('fix', 'sharp') && p.own('sound', 'voice') && ask('What is wrong with the sound?', say('reduce the background noise', 'make the sound louder', 'cut the silent parts')),
  (p) => p.own('silence') && !p.own('music', 'text', 'sticker') && (p.word(/^jump ?cuts?$/) || p.has('cut', 'remove', 'trim', 'no', 'make', 'down', 'split', 'add', 'fix')) && !(p.own('add', 'fix') && !p.has('cut', 'remove', 'trim', 'no') && !p.word(/jump/)) && (() => {
    const long = p.ts.some((t) => t.c.has('longer') || t.w === 'longer' || t.w === 'over'), w = p.when, n = w.dur ?? (w.span ? undefined : w.by);
    return { do: 'cutSilence', on: p.on(), ...(n && (long || n < 10) ? { longer: n } : {}) } as Op;
  })(),
  (p) => p.own('silence') && p.ts.filter((t) => t.c.size && !t.c.has('please')).length < 2 && { ops: [{ do: 'cutSilence', on: { who: 'it' } }], sure: 0.5, ask: { question: 'Shall the silent parts be cut out?', choices: say('cut the silent parts') } },
  (p) => p.own('noise') && !p.own('add', 'music') && (() => {
    const parts = p.own('clip') || p.word(/part|bit|section|loud noise/) || (p.own('cut', 'trim') && !p.word(/background noise|^reduce/)) || (p.own('silence')), less = p.has('down', 'remove', 'no', 'fix', 'mute', 'make') || p.own('noise');
    return parts ? ({ do: 'cutNoise', on: p.on() } as Op) : less ? ({ do: 'reduceNoise', on: p.on() } as Op) : null;
  })(),
  (p) => p.own('beat') && p.own('add') && !p.own('fade', 'cut', 'effect', 'transition', 'animate') && !p.peek(['effect'], 2) && ask('What should follow the beat?', [{ label: 'Move the cuts onto the beat', say: 'cut to the beat' }, { label: 'Add a song with a strong beat', say: 'add energetic music' }]),
  (p) => p.own('beat') && !p.own('effect', 'animate', 'zoom', 'fade') && !p.own('remove') && !p.peek(['effect'], 3)?.name.startsWith('Beat') && (() => { const n = p.ts.find((t) => t.n !== undefined && !t.time)?.n ?? (p.ts.find((t) => t.ord !== undefined && t.ord > 1)?.ord) ?? (p.ts.some((t) => t.c.has('other')) ? 2 : p.word(/^(every|each)$/) || p.own('per') ? 1 : undefined); return { do: 'beatCut', ...(n && n <= 8 ? { every: n } : {}) } as Op; })(),
  (p) => (p.own('vofx') || (p.own('voice', 'speak') || (p.own('sound') && p.word(/^sound(s| like)?$/) && !p.own('sfx', 'add')))) && !p.own('loud', 'soft', 'detach', 'mute', 'caption', 'fade') && (() => { const v = p.peek(['voice'], 3); if (v && !(p.own('up', 'down') && /^(high|higher|low|lower)$/.test(p.ts.find((t) => t.c.has('up') || t.c.has('down'))?.w ?? '') && !p.own('voice', 'vofx'))) { p.name(['voice'], 3); const x = p.on(false); return { do: 'voice', on: x, voice: v.id as Voice } as Op; } if (p.own('vofx') && p.off) return { do: 'voice', on: p.on(false), voice: 'none' } as Op; return p.own('vofx') ? ask('Which voice?', say('make the voice deep', 'make the voice high', 'make the voice robotic', 'make the voice echo', 'make the voice like an old radio')) : null; })(),
  (p) => p.own('detach') && p.own('sound', 'voice', 'music') && !p.own('split') && { do: 'detach', on: noKind(p.on()) },
  (p) => p.own('unmute') && { do: 'mute', off: true, on: soundOn(p) },
  (p) => (p.own('mute') || (p.off && p.own('sound') && !p.own('sfx', 'music'))) && !p.own('add') && (() => { const w = p.when; return { do: 'mute', on: soundOn(p), ...(w.span ? { span: w.span } : {}) } as Op; })(),
  (p) => p.own('fade') && !p.own('transition', 'text', 'sticker', 'caption', 'animate', 'filter', 'effect', 'clip', 'faded') && !p.off && !(p.f.sel && ['text', 'sticker', 'caption'].includes(p.f.sel) && !p.own('sound', 'music', 'video')) && (() => {
    const w = p.when, d = w.dur ?? w.by ?? 1, name = p.ts.map((t) => t.w).join(' '), inn = /fade[ -]?in|fade from|fade up|\bin\b/.test(name) || (w.at === 'start'), out = /fade[ -]?out|fade to|\bout\b|away/.test(name) || w.at === 'end', both = inn === out, snd = p.own('sound', 'music', 'voice') || (p.own('beat') && /\b(music|song)\b/.test(p.raw)), pic = /black/.test(name) || p.own('photo') || (p.own('video') && !snd);
    for (const t of p.ts) if (/^(in|out|away)$/.test(t.w)) t.unknown = false;
    const on = snd ? soundOn(p) : p.on();
    return { do: 'fade', on, what: snd ? 'sound' : pic ? 'picture' : 'both', ...(inn || both ? { in: d } : {}), ...(out || both ? { out: d } : {}) } as Op;
  })(),
  (p) => p.own('sfx') && !p.off && (() => { const n = p.name(['sfx'], 1), at = p.when.at; return n ? ({ do: 'sfx', id: n.id, ...(at !== undefined ? { at } : {}) } as Op) : ask('Which sound?', say('add a whoosh sound', 'add applause sound', 'add a ding sound')); })(),
  (p) => p.own('sound') && !p.own('music', 'loud', 'soft', 'down', 'video', 'clip', 'voice') && !(p.own('up') && !p.own('add')) && !p.off && !p.own('percent') && (() => { const n = p.peek(['sfx'], 1); if (!n || (p.own('make', 'too', 'fix') && !p.own('add'))) return null; p.name(['sfx'], 1); const at = p.when.at; return { do: 'sfx', id: n.id, ...(at !== undefined ? { at } : {}) } as Op; })(),
  (p) => volume(p),
  (p) => p.own('music') && !p.own('open', 'trim', 'split', 'detach', 'move', 'copy', 'speed', 'fast', 'slow') && (() => {
    if (p.has('remove', 'no') && !p.own('add')) return { do: 'clear', what: 'music', on: { who: 'all' } } as Op;
    if (p.own('cut')) return { do: 'clear', what: 'music', on: { who: 'all' } } as Op;
    if (p.word(/^(lyrics|lyric)$/)) return null;
    const w = p.when, n = p.name(['song'], 1), quiet = p.own('soft') && n?.id !== 'stillwater';
    const odd = p.ts.filter((t) => t.unknown || t.quote !== undefined || (!n && t.c.size && !hasAny(t, 'how', 'add', 'make', 'music', 'sound', 'background', 'all', 'here', 'bit', 'soft', 'it', 'this', 'video', 'clip', 'under', 'end_', 'start_', 'please', 'at', 'to', 'from', 'here', 'sec', 'min', 'fill', 'full', 'long', 'fit', 'no', 'write'))); // a song by its title
    if ((odd.length && !n) || p.word(/^(copyright|bollywood|kpop|spotify)$/)) return cannot('Epic Cut brings its own music and cannot fetch a song by name. Pick a mood, or add a song file from this device.', 'add happy music', 'add epic music', 'add indian music');
    return { do: 'music', ...(n ? (n.w === 3 ? { id: n.id } : { mood: n.name && n.id }) : {}), ...(w.at !== undefined && w.at !== 'middle' ? { at: w.at } : {}), ...(quiet ? { quiet: true } : {}), ...(p.own('swap') || p.word(/^(change|switch|another|different)$/) || /\breplace\b/.test(p.raw) ? { swap: true } : {}) } as Op;
  })(),
];
const noKind = (w: Which): Which => ({ who: w.who, ...(w.n ? { n: w.n } : {}) });
const soundOn = (p: Part): Which => { const o = p.on(false); return p.own('music') || (p.own('beat') && /\b(music|song)\b/.test(p.raw)) ? { who: 'all', kind: 'music' } : p.own('voice', 'speak') && o.who !== 'nth' && o.who !== 'this' ? { who: 'all', kind: 'sound' } : o.who === 'it' && !p.own('it') && p.own('sound', 'video') ? { who: 'all' } : o; };
const volume = (p: Part): Hit | Op | null => {
  const noun = p.own('sound', 'music', 'voice', 'loud', 'soft'); if (!noun || p.own('sfx')) return null;
  if (p.own('beat', 'fade', 'add') && !p.own('loud', 'soft')) return null;
  const pc = p.ts.some((t) => t.c.has('percent')) ? p.amount('percent') : null, mult = pc ? null : p.amount('x'), num = pc || mult ? null : p.word(/volume/) || p.own('sound', 'music') ? p.amount('') : null, to = p.ts.some((t) => /^(to|at)$/.test(t.w) || t.w === 'set'), half = p.own('half');
  const upw = p.own('loud') || p.has('up') , down = p.own('soft') || p.has('down'), flip = p.own('too') && !p.word(/^(too loud|too quiet|too soft)$/), bigger = flip ? down : upw && !down;
  if (!upw && !down && !pc && !num && !half && !p.own('full', 'normal')) return null;
  if (p.own('music') && !p.own('loud', 'soft', 'up', 'down', 'percent', 'half', 'full', 'normal') && !num) return null;
  const on = soundOn(p), out = (o: { times?: number; to?: number }): Op => ({ do: 'volume', on, ...o });
  if (p.own('normal')) return out({ to: 1 });
  if (p.own('full') && !upw && !down) return out({ to: 1 });
  if (mult) return out({ times: down && !upw ? 1 / mult.v : mult.v });
  const v = pc?.v ?? num?.v;
  if (v !== undefined) return to || (!p.has('up', 'down') && !p.own('loud', 'soft')) ? out({ to: v / 100 }) : out({ times: bigger ? 1 + v / 100 : Math.max(0, 1 - v / 100) });
  if (half) return out(p.has('up', 'loud') && !down ? { times: 1.5 } : { times: 0.5 });
  if (p.own('full')) return out({ to: 2 });
  const k = p.much; return out({ times: bigger ? 1 + 0.4 * k : 1 / (1 + 0.5 * k) });
};

const TOP: Rule[] = [
  (p) => p.own('caption') && p.off && !p.own('background') && { do: 'clear', what: 'captions', on: { who: 'all' } },
  (p) => p.own('caption') && (() => {
    const lang = Object.keys(LANGS).find((l) => p.ts.some((t) => t.w === l)), x = textMods(p, p.ts.filter((t) => !t.c.has('all'))), change = !!(x.color || x.place || x.big || p.own('up', 'down', 'move') || x.style || x.anim || x.upper);
    for (const t of p.ts) if (t.w in LANGS) t.unknown = false;
    if (lang && ['mr', 'bn', 'gu', 'pa', 'ur'].includes(LANGS[lang])) return { ops: [{ do: 'captions', language: LANGS[lang] }], sure: 0.7 };
    const st = p.peek(['style', 'loop', 'in']), style = st && ['karaoke', 'wordpop', 'words'].includes(st.id) ? `c-${st.id === 'wordpop' ? 'pop' : st.id}` : p.own('box') ? 'c-bar' : undefined; if (st) p.name(['style', 'loop', 'in']);
    const there = /\b(the|these|those|my|all) (captions?|subtitles?|subs)\b/.test(p.raw) && change && !lang || p.ts.some((t) => !t.w && t.c.has('caption'));
    if ((p.own('add', 'write') && !there) || (!change && !style) || (style && !p.f.captions && !there)) return { do: 'captions', ...(lang ? { language: LANGS[lang] } : {}), ...(style ? { style } : {}) } as Op;
    const big = x.big ?? (p.own('up') ? 1.25 : p.own('down') ? 0.8 : undefined);
    return { do: 'captionStyle', ...(style ? { style } : {}), ...(x.color ? { color: x.color } : {}), ...(x.upper ? { upper: true } : {}), ...(x.place ? { place: x.place } : big ? { big } : {}), ...(big && x.place && x.big ? { big } : {}) } as Op;
  })(),
  (p) => p.own('transition') && (p.has('remove', 'no') && !p.own('add') ? { do: 'clear', what: 'transitions', on: { who: 'all' } } : (() => {
    const w = p.when, n = p.name(['transition'], 2) ?? (p.word(/^(random|different|mixed|various|variety)$/) ? { id: 'mixed' } : p.word(/^(cool|fancy|nice|dynamic|modern|trendy)$/) ? { id: 'whipL' } : null), o = p.on(false);
    if (n) for (const t of p.ts) if (/^(random|different|mixed|various|variety|modern|trendy)$/.test(t.w)) t.unknown = false;
    if (!n && p.ts.some((t) => t.unknown)) return ask('Epic Cut has no transition by that name. Try one of these.', say('add smooth transitions everywhere', 'add zoom transitions everywhere', 'add whip transitions everywhere'));
    const two = /\bbetween (?:the )?(?:clips? )?(\d+|first) and (?:clip |the )?(\d+|second)\b/.exec(p.raw), gap = two ? Math.max(...two.slice(1).map((x) => (x === 'first' ? 1 : x === 'second' ? 2 : +x))) - 1 : 0;
    if (gap > 0) { p.known(); return { do: 'transition', id: n?.id ?? 'mix', ...(w.dur ? { dur: w.dur } : {}), at: [gap] } as Op; }
    return { do: 'transition', id: n?.id ?? 'mix', ...(w.dur ? { dur: w.dur } : {}), ...(o.who === 'nth' && o.n!.length === 1 ? { at: o.n!.map((x) => (x < 0 ? x : x)) } : o.who === 'nth' ? { at: [Math.max(...o.n!)] } : {}) } as Op;
  })()),
  // "put the text at the bottom" moves the one that is there
  (p) => p.own('text') && p.own('add', 'move', 'make') && !!p.place() && p.ts.some((t, i) => t.c.has('text') && /^(the|this|that|my|it)$/.test(p.ts[i - 1]?.w ?? '')) && !p.own('write') && !p.ts.some((t) => t.quote !== undefined || t.unknown) && !p.colourish() && !p.own('up', 'down', 'font', 'bold') && { do: 'place', on: { ...p.on(), kind: 'text' }, place: p.place()! },
  // change words that are there
  (p) => aboutText(p) && !p.off && (!p.own('add') || /\bgive (the|this|that|my|it)\b/.test(p.raw)) && !p.own('write', 'animate', 'zoom', 'split', 'trim', 'cut', 'copy', 'rotate', 'opacity', 'fade', 'bright', 'blur', 'fast', 'slow', 'move') && !(p.ts.some((t) => t.quote !== undefined) && !p.own('make')) && (() => {
    if (p.ts.some((t) => t.quote !== undefined) || (p.own('make') && p.word(/^to$/) && !p.colourish())) { const i = p.ts.findIndex((t) => t.w === 'to'), q = p.ts.find((t) => t.quote !== undefined)?.quote, rest = p.ts.slice(i + 1), text = q ?? (i >= 0 && rest.length ? p.text.slice(rest[0].a, rest.at(-1)!.b) : ''); if (text) { for (const t of p.ts) t.unknown = false; return { do: 'textEdit', on: { who: p.f.sel && TEXTY.has(p.f.sel) ? 'this' : 'it', kind: 'text' }, text } as Op; } }
    const x = textMods(p, p.ts), k = p.much, o = p.on(), on: Which = { ...o, kind: o.kind === 'caption' ? 'caption' : 'text' };
    const big = x.big ?? (p.own('up') ? 1 + 0.35 * k : p.own('down') ? 1 / (1 + 0.35 * k) : undefined), align = p.own('left') && p.word(/^align/) ? 'left' : p.own('right') && p.word(/^align/) ? 'right' : undefined;
    const e = { ...(x.color ? { color: x.color } : {}), ...(big ? { big } : {}), ...(x.font ? { font: x.font } : {}), ...(x.bold ? { bold: true } : {}), ...(x.italic ? { italic: true } : {}), ...(x.upper ? { upper: true } : {}), ...(x.box ? { box: x.box } : {}), ...(x.style ? { style: x.style } : {}), ...(align ? { align } : {}) };
    if (Object.keys(e).length) return { do: 'textEdit', on, ...e } as Op;
    if (x.place) return { do: 'place', on, place: x.place } as Op;
    if (p.own('font')) return ask('Which font?', say('change the font to Anton', 'change the font to Pacifico', 'change the font to Playfair'));
    return null;
  })(),
  (p) => (p.own('write') || (p.own('text') && p.has('add', 'make', 'write') && !p.off && !p.own('animate')) || (p.ts[0].c.has('text') && !p.off && (p.ts.length === 1 || !p.own('move', 'remove', 'cut', 'up', 'down', 'zoom', 'animate', 'fade', 'copy', 'split', 'trim', 'keep', 'rotate', 'opacity', 'make'))) || (p.ts.some((t) => t.quote !== undefined) && !p.off)) && !p.own('sticker') && addText(p),
  (p) => p.ts.some((t) => t.emoji) && !p.off && (() => { const e = p.ts.find((t) => t.emoji)!.emoji!, w = p.when; return sticker(p, e, e, w); })(),
  (p) => p.own('sticker') && !p.off && !p.own('up', 'down', 'move', 'rotate', 'zoom', 'animate', 'opacity', 'copy', 'fade') && (() => {
    const w = p.when, n = p.name(['sticker'], 1); if (n) return sticker(p, n.id, n.name, w);
    if (p.place() && !p.own('add')) return null;
    return ask(p.ts.some((t) => t.unknown) ? 'There is no sticker by that name. Try another word.' : 'Which sticker?', say('add a heart sticker', 'add a fire sticker', 'add an arrow sticker'));
  })(),
];
const sticker = (p: Part, id: string, name: string, w: When): Op => {
  const c = id.startsWith('shape:') ? p.colour() : undefined, big = p.ts.find((t) => /^(big|large|huge|small|tiny)$/.test(t.w))?.w, place = p.place();
  return { do: 'sticker', sticker: c ? id.replace(/#\w+$/, c) : id, name, ...(place ? { place } : {}), ...(w.at !== undefined && w.at !== 'middle' ? { at: w.at } : w.span ? { at: w.span.from } : {}), ...(w.dur ? { dur: w.dur } : {}), ...(big ? { big: /small|tiny/.test(big) ? 0.6 : 1.6 } : {}) };
};

const PICTURE: Rule[] = [
  (p) => p.own('greenscreen') && !p.own('add') && (p.off || p.has('make', 'fix', 'remove', 'cut') || p.ts.length < 5) && { do: 'chroma', on: p.on(), ...(p.word(/blue/) ? { color: 'blue' } : p.word(/green/) ? { color: 'green' } : {}) },
  (p) => p.own('background') && !p.own('music', 'noise', 'text') && (() => {
    const c = p.colour(), blur = p.own('blur'), white = c;
    if (blur && !p.off) { if ((p.own('video', 'photo') && p.word(/^behind$/)) || p.own('bars') || p.word(/^(canvas|frame|empty)$/)) return { do: 'canvas', type: 'blur' } as Op; if (p.f.bars && !/\bbehind (me|us|him|her|them|the (person|people|man|woman))\b/.test(p.raw)) return ask('Which background?', [{ label: 'The empty space around the picture', say: 'fill the black bars with blur' }, { label: 'What is behind the person', say: 'blur behind the person' }]); return { do: 'cutout', on: noKind(p.on(false)), behind: 'blur' } as Op; }
    if (p.word(/gradient/)) { for (const t of p.ts) if (t.w === 'gradient') t.unknown = false; return { do: 'canvas', type: 'gradient' } as Op; }
    if (white && (p.off || p.own('person') || p.word(/behind/))) return { do: 'cutout', on: noKind(p.on(false)), behind: c } as Op;
    if (white) return p.f.bars ? ({ do: 'canvas', type: 'color', color: c } as Op) : ask('Which background?', [{ label: 'Take out what is behind the person and use this color', say: `remove the background and put ${c} behind me` }, { label: 'Only the empty space around the picture', say: `fill the black bars with ${c}` }]);
    if (p.off || p.own('cut') || /\bget (rid of )?the background out\b|\bout of (the|my) background\b/.test(p.raw)) return { do: 'cutout', on: noKind(p.on(false)) } as Op;
    if (p.own('make', 'add', 'photo', 'swap')) return { ops: [{ do: 'open', panel: 'cutout' }], sure: 0.8 };
    return null;
  })(),
  (p) => p.own('blur') && p.own('person') && p.word(/behind/) && { do: 'cutout', on: noKind(p.on(false)), behind: 'blur' },
  (p) => p.own('bars') && !p.off && (p.own('blur') || p.own('colour_')) && (() => { const c = p.colour(); return p.own('blur') ? ({ do: 'canvas', type: 'blur' } as Op) : c && p.own('fill', 'make', 'colour', 'add') ? ({ do: 'canvas', type: 'color', color: c } as Op) : null; })(),
  (p) => p.own('pip') && p.own('make', 'add', 'move', 'pip') && !p.own('text') && !p.off && !p.own('sticker') && (() => { const pl = p.place(), o = p.on(false); return { do: 'pip', on: o, ...(pl && pl !== 'middle' ? { place: pl } : {}) } as Op; })(),
  (p) => p.own('follow') && (() => { const r = ratioOf(p); return { do: 'reframe', ...(r ? { ratio: r } : {}) } as Op; })(),
  (p) => p.own('fill') && !p.own('colour_') && !p.own('music', 'text') && { do: 'fill', on: p.on(false), fit: 'cover' },
  (p) => p.own('bars') && p.off && { do: 'fill', on: { who: 'all' }, fit: 'cover' },
  (p) => p.own('flip') && !p.own('effect', 'transition') && !p.own('animate') && !p.word(/mirrors/) && (() => { const w = p.on(); return { do: 'flip', on: w, axis: p.own('vert') ? 'v' : 'h' } as Op; })(),
  (p) => p.own('vert') && p.word(/upside down/) && { do: 'rotate', on: p.on(), by: 180 },
  (p) => p.own('rotate') && !p.own('transition', 'effect', 'animate') && !p.word(/tilt shift/) && (() => { const q = p.amount('deg', ''), left = p.own('left') || p.word(/^(anticlockwise|counterclockwise|anti)$/), o = p.on(); for (const t of p.ts) if (/clockwise|anti/.test(t.w)) t.unknown = false; const v = q?.v ?? (p.own('half') ? 180 : p.word(/tilt/) ? 8 : 90); return q && /\bto (about |exactly )?-?\d/.test(p.raw) ? ({ do: 'rotate', on: o, to: v } as Op) : ({ do: 'rotate', on: o, by: left ? -v : v } as Op); })(),
  (p) => { const r = ratioOf(p); if (!r || p.own('split', 'speed') || (p.own('reverse') && !p.own('vertical'))) return null; if (p.own('flip')) return null; const only = p.ts.find((t) => t.ratio); if (only && p.f.dur > 556 && p.ts.some((t) => t.c.has('at') || t.c.has('go'))) return null; return p.own('person') && p.own('follow') ? ({ do: 'reframe', ratio: r } as Op) : p.own('crop', 'fill') ? { ops: [{ do: 'shape', ratio: r }, { do: 'fill', on: { who: 'all' }, fit: 'cover' }] } : ({ do: 'shape', ratio: r } as Op); },
  (p) => p.own('shape') && p.own('make', 'shape') && !p.own('sticker', 'add') && ask('Which shape?', say('make it 9:16', 'make it 16:9', 'make it square')),
  (p) => p.own('fit') && p.when.to === undefined && p.when.dur === undefined && !p.own('music', 'text') && { do: 'fill', on: p.on(false), fit: 'contain' },
  (p) => p.own('crop') && (() => {
    if (p.off) return { do: 'clear', what: 'crop', on: p.on() } as Op;
    const q = p.amount('percent', ''), v = Math.min(80, q?.v ?? 10) / 100, o = p.on(), s = { t: p.own('top'), b: p.own('bottom'), l: p.own('left'), r: p.own('right') };
    if (p.own('bars') && !Object.values(s).some(Boolean)) return { do: 'crop', on: o, l: v, r: v } as Op;
    if (!Object.values(s).some(Boolean)) return q ? ({ do: 'crop', on: o, l: v, r: v, t: v, b: v } as Op) : { ops: [{ do: 'open', panel: 'crop' }], sure: 0.8 };
    return { do: 'crop', on: o, ...Object.fromEntries(Object.entries(s).filter(([, x]) => x).map(([k]) => [k, v])) } as Op;
  })(),
  (p) => p.own('blend') && (() => { const m = p.ts.map((t) => t.w).join(' '), id: Blend = /multiply/.test(m) ? 'multiply' : /screen|double/.test(m) ? 'screen' : /\badd\b/.test(m) && /mode/.test(m) ? 'add' : /lighten/.test(m) ? 'lighten' : /darken/.test(m) ? 'darken' : /normal/.test(m) ? 'normal' : 'screen'; return { do: 'blend', on: p.on(), mode: id } as Op; })(),
  (p) => p.own('opacity') && (() => { const q = p.amount('percent', ''), see = p.word(/transparent|see|translucent|transparency/), o = p.on(); if (p.word(/^opaque$/)) return { do: 'opacity', on: o, to: 1 } as Op; if (q) return { do: 'opacity', on: o, to: Math.min(1, see && !p.word(/^opacity$/) ? 1 - q.v / 100 : q.v / 100) } as Op; return { do: 'opacity', on: o, ...(p.own('half') || p.word(/half|semi/) ? { to: 0.5 } : p.own('up') && !see ? { times: 1.4 } : { times: p.own('bit') ? 0.8 : 0.6 }) } as Op; })(),
  (p) => p.own('animate') && !p.off && (() => { const w = p.when; void w; const out = p.word(/^(out|exit|leaving)$/) || p.own('out_'), loop = p.word(/^(loop|constantly|keep|always|forever)$/) || p.own('loop'), n = p.name(loop ? ['loop', 'in'] : ['in', 'loop'], 2), o = p.on(); for (const t of p.ts) if (/^(exit|entrance|entry|constantly|forever)$/.test(t.w)) t.unknown = false; return { do: 'anim', on: o, slot: n?.k === 'loop' ? 'loop' : out ? 'out' : 'in', id: n?.id ?? (p.own('text') ? 'up' : 'grow') } as Op; })(),
];

const TIME: Rule[] = [
  // "make it 1.25x": a multiple alone is a speed.
  (p) => p.has('make') && p.ts.length < 7 && !p.own('zoom', 'up', 'down', 'text', 'sticker', 'size', 'sound', 'music', 'loud', 'soft', 'speed', 'fast', 'slow', 'copy') && (() => { const q = p.amount('x'); return q && q.v !== 0 ? ({ do: 'speed', on: noKind(p.on(false)), to: q.v } as Op) : null; })(),
  (p) => p.own('curve') && !p.off && (() => { const n = p.name(['curve'], 2); return { do: 'speed', on: p.on(), curve: n?.id ?? 'hero' } as Op; })(),
  (p) => p.own('freeze') && !p.own('export') && (() => { const w = p.when, o = p.on(false); return { do: 'freeze', on: noKind(o), ...(w.at !== undefined ? { at: w.at } : {}), ...(w.dur ? { dur: w.dur } : {}) } as Op; })(),
  (p) => p.own('reverse') && (p.own('order_') ? { do: 'order', how: 'reverse' } : { do: 'reverse', on: p.on() }),
  (p) => p.own('shuffle') && !p.own('music') && { do: 'order', how: 'shuffle' },
  (p) => p.own('fast', 'slow', 'speed') && !p.own('zoom', 'transition', 'fade', 'music', 'animate') && !(p.own('slowly') && !p.own('make', 'speed', 'video', 'clip', 'it', 'this', 'all', 'too', 'lot', 'bit') && !p.word(/slow (down|mo|motion)|slowmo|slower|^slow$/)) && speed(p),
  (p) => p.own('fit') && (p.when.dur ?? p.when.to) !== undefined && !p.own('text', 'music') && { do: 'fit', seconds: (p.when.dur ?? p.when.to)! },
  (p) => p.own('zoom') && (() => {
    const out = p.own('out_') && !p.own('in_'), dir = out ? 'out' : 'in', w = p.when, q = p.amount('percent', 'x'), o = p.on();
    if (p.off) return { do: 'clear', what: 'keyframes', on: o } as Op;
    if (q) return { do: 'size', on: o, times: q.u === 'x' ? (out ? 1 / q.v : q.v) : out ? 1 / (1 + q.v / 100) : 1 + q.v / 100 } as Op;
    if (w.at !== undefined && w.at !== 'middle') return { do: 'zoom', on: o, dir, at: w.at } as Op;
    if (p.own('slowly', 'add') || p.word(/ken burns/) || (p.own('bit') && p.own('slowly')) || p.own('photo', 'all')) return { do: 'zoom', on: o, dir, ...(p.own('bit') ? { amount: 0.08 } : p.own('lot') ? { amount: 0.35 } : {}) } as Op;
    if (p.word(/closer|further|wider/)) return { do: 'size', on: o, times: out ? 1 / 1.25 : 1.25 } as Op;
    return ask(out ? 'How should it zoom out?' : 'How should it zoom in?', out ? [{ label: 'Slowly, over the whole clip', say: 'slowly zoom out' }, { label: 'Smaller, and stay there', say: 'zoom out 20%' }] : [{ label: 'Slowly, over the whole clip', say: 'slowly zoom in' }, { label: 'Closer, and stay there', say: 'zoom in 25%' }, { label: 'A quick push at the playhead', say: 'zoom in here' }]);
  })(),
];
const speed = (p: Part): Hit | Op | null => {
  if (p.own('fit') && (p.when.dur ?? p.when.to) !== undefined) return { do: 'fit', seconds: (p.when.dur ?? p.when.to)! };
  const q = p.amount('x', 'percent'), num = q ? null : p.own('speed') ? p.amount('') : null, slow = (p.own('slow') && !p.word(/too slow/)) || (p.own('fast') && p.own('down') && !p.own('slow')), fast = p.own('fast') && !p.word(/too fast/), o = p.own('music') ? p.on() : noKind(p.on(false)), k = p.much;
  const on: Which = o; if (p.own('normal')) return { do: 'speed', on, to: 1 };
  if (p.own('fast', 'slow') && p.own('text', 'sticker', 'caption')) return null;
  const abs = p.word(/^speed$|playback speed/) || p.own('to') ;
  if (q?.u === 'x') return slow ? { do: 'speed', on, times: 1 / q.v } : p.own('up', 'fast') && !p.own('to', 'at') ? { do: 'speed', on, times: q.v } : { do: 'speed', on, to: q.v };
  if (q?.u === 'percent') return abs && !fast && !slow && !p.has('up', 'down') ? { do: 'speed', on, to: q.v / 100 } : { do: 'speed', on, times: slow || p.has('down') ? Math.max(0.1, 1 - q.v / 100) : 1 + q.v / 100 };
  if (num) return num.v <= 16 ? { do: 'speed', on, to: num.v } : num.v <= 1600 ? { do: 'speed', on, to: num.v / 100 } : null;
  if (p.own('half')) return { do: 'speed', on, to: 0.5 };
  if (slow || (p.own('speed') && p.has('down'))) return { do: 'speed', on, times: p.word(/slow ?-?mo|slow motion/) ? (k > 1 ? 0.25 : 0.5) : k < 1 ? 0.8 : k > 1 ? 0.35 : 0.5 };
  if (fast || (p.own('speed') && p.has('up'))) return { do: 'speed', on, times: p.word(/lapse/) ? 8 : k < 1 ? 1.25 : k > 1 ? 3 : 1.5 };
  return p.own('speed') && !p.off ? ask('How fast?', say('make it 2x speed', 'make it 1.5x speed', 'make it half speed', 'speed ramp')) : null;
};

const COLOUR: Rule[] = [
  (p) => (p.own('mono') || (p.word(/^black$/) && p.word(/^white$/) && !p.own('text', 'background', 'bars'))) && (p.off && !p.word(/no colou?r|without|remove (the |all )?colou?r/) ? { do: 'clear', what: 'look', on: p.on() } : { do: 'mono', on: p.on() }),
  (p) => p.own('filter') && !p.off && (() => { const n = p.name(['filter', 'mood'], 2), q = p.amount('percent'), o = p.on(false); if (!n) { const e = p.name(['effect'], 2); return e ? ({ do: 'effect', on: o, id: e.id } as Op) : ask(p.ts.some((t) => t.unknown) ? 'There is no filter by that name. Try one of these.' : 'Which look?', say('make it cinematic', 'add the golden hour filter', 'add the noir filter', 'make it vivid')); } return n.k === 'mood' ? ({ do: 'mood', on: o, mood: n.id as Mood } as Op) : ({ do: 'filter', on: o, id: n.id, ...(q ? { amount: q.v / 100 } : {}) } as Op); })(),
  (p) => p.own('effect') && !p.off && (() => { const w = p.when, n = p.name(['effect', 'mood'], 2), q = p.amount('percent'); if (!n) return ask(p.ts.some((t) => t.unknown) ? 'There is no effect by that name. Try one of these.' : 'Which effect?', say('add the glitch effect', 'add the VHS effect', 'add the snow effect', 'add the shake effect')); const o = p.on(false); return n.k === 'mood' ? ({ do: 'mood', on: o, mood: n.id as Mood } as Op) : ({ do: 'effect', on: o, id: n.id, ...(q ? { amount: q.v / 100 } : p.own('bit') ? { amount: 0.3 } : p.own('lot') ? { amount: 0.95 } : {}), ...(w.span ? { span: w.span } : w.at !== undefined ? { span: { from: w.at, to: typeof w.at === 'number' ? w.at + (w.dur ?? 3) : 'end' } } : {}) } as Op); })(),
  (p) => p.own('fix') && !p.own('sound', 'music', 'noise', 'text') && (p.own('colour', 'video', 'it', 'photo', 'clip', 'bright', 'this', 'all') || p.ts.filter((t) => t.c.size).length < 3) && !p.own('dark') && !p.peek(['mood'], 2) && { do: 'fixColour', on: p.on(false) },
  // "add a light leak", "apply blue dusk": a name of two words beats what the words mean alone
  (p) => !p.off && !p.own('make', 'up', 'down') && (() => { const h = p.long(['effect', 'filter']); if (!h) return null; const n = p.name([h.k], 2)!, w = p.when; return { ops: [h.k === 'filter' ? { do: 'filter', on: p.on(false), id: n.id } : { do: 'effect', on: p.on(false), id: n.id, ...(w.span ? { span: w.span } : w.at !== undefined && typeof w.at === 'number' ? { span: { from: w.at, to: w.at + (w.dur ?? 3) } } : {}) }], sure: 0.92 } as Hit; })(),
  (p) => looks(p),
  (p) => p.own('blur') && !p.own('text') && !p.off && (() => { const w = p.when, q = p.amount('percent'); return { do: 'effect', on: p.on(), id: 'blur', amount: q ? q.v / 100 : p.own('bit') ? 0.25 : p.own('lot') ? 0.95 : 0.6, ...(w.span ? { span: w.span } : {}) } as Op; })(),
];
const looks = (p: Part): Hit | Op | null => {
  const found = LOOKS.filter(([c]) => p.own(c)); if (!found.length || p.own('sticker', 'transition', 'sfx')) return null;
  if (p.own('saturate') && found.length > 1) found.splice(0, found.length, LOOKS[3]);
  const soSo = p.ts.some((t, i) => /^(not|don't)$/.test(t.w) && /^(so|too|that|very)$/.test(p.ts[i + 1]?.w ?? ''));
  if (p.off && !p.own('up', 'down') && !soSo) { const o = p.on(); return { do: 'adjust', on: o, to: Object.fromEntries(found.map(([, k]) => [k, 0])) }; }
  const q = p.amount('percent', ''), set = q && (p.word(/^(to|at|set)$/) || !(p.has('up', 'down') || p.ts.some((t) => /er$|en$/.test(t.w) && LOOKS.some(([c]) => t.c.has(c))))), v = q ? Math.min(1, q.v / 100) : 0.2 * p.much, o = p.on();
  const down = (p.ts.some((t) => t.c.has('down')) || p.verbs.has('down')) !== (p.own('too') && !p.word(/^not enough$/)) || soSo;
  const by: Partial<Adjust> = {}; for (const [, key, s] of found) { const w = s * (down ? -1 : 1) * v; by[key] = Math.round(((by[key] ?? 0) + w) * 100) / 100; }
  const slowly = p.own('slowly') ? { slowly: true } : {};
  if (set) return { do: 'adjust', on: o, to: Object.fromEntries(Object.entries(by).map(([k, x]) => [k, Math.abs(x!)])) };
  return { do: 'adjust', on: o, by, ...slowly };
};

const CUT: Rule[] = [
  // "remove the effects": the thing itself goes
  (p) => p.off && !p.when.span && (() => { const c = CLEARS.find(([k]) => p.own(k)); if (!c) { if (p.own('speed')) return { do: 'speed', on: p.on(), to: 1 } as Op; if (p.own('zoom')) return { do: 'clear', what: 'keyframes', on: p.on() } as Op; if (p.own('blur') && !p.own('clip')) return { do: 'clear', what: 'effects', on: p.on() } as Op; if (p.own('colour') && !p.own('clip')) return { do: 'clear', what: 'colours', on: p.on() } as Op; return null; } const o = p.on(), nth = o.who === 'nth' && ['caption', 'text', 'sticker', 'overlay_', 'pip'].includes(c[0]); if (nth) return { do: 'delete', on: o } as Op; if (c[0] === 'text' && o.who === 'it' && !p.ts.some((t) => t.w === 'texts' || t.w === 'titles')) return { do: 'delete', on: o } as Op; if (c[0] === 'sticker' && o.who === 'it' && !p.word(/stickers|emojis/)) return { do: 'delete', on: o } as Op; const k: NameKind | null = c[0] === 'effect' ? 'effect' : c[0] === 'filter' ? 'filter' : c[0] === 'transition' ? 'transition' : c[0] === 'sticker' ? 'sticker' : null, id = k && p.name([k], 2)?.id; return { do: 'clear', what: c[1], on: noKind(o), ...(id ? { id } : {}) } as Op; })(),
  (p) => /^(start|begin|end|finish)$/.test(p.ts[0]?.w) && p.ts.length < 7 && (() => { const s = /^(start|begin)/.test(p.ts[0].w), w = p.when, t = w.span ? (s ? w.span.from : w.span.to) : w.at; return t === undefined || typeof t === 'string' ? null : ({ do: 'keep', span: s ? { from: t, to: 'end' } : { from: 'start', to: t }, on: { who: 'all' } } as Op); })(),
  (p) => p.own('reset') && !p.own('undo') && { do: 'clear', what: 'look', on: p.on() },
  (p) => p.own('swap') && (() => { const o = p.on(false); if (o.who === 'nth' && o.n!.length === 2) return { do: 'swap', a: o.n![0], b: o.n![1] } as Op; return p.f.clips === 2 && (p.own('clip', 'it', 'video')) ? ({ do: 'swap', a: 0, b: 1 } as Op) : ask('Which two clips?', say('swap clip 1 and 2', 'swap the first and last clips')); })(),
  (p) => p.own('loop') && !p.own('music') && (() => { const n = p.ts.find((t) => t.n !== undefined && !t.time)?.n ?? p.amount('x')?.v ?? 2; for (const t of p.ts) if (t.n !== undefined) t.used = true; return { do: 'duplicate', on: p.on(), times: Math.max(1, Math.min(50, Math.round(n) - 1)) } as Op; })(),
  (p) => p.own('copy') && (() => { const k = p.ts.findIndex((t) => /^cop(y|ies)$/.test(t.w)), few = k > 0 && !p.ts[k - 1].c.has('clip') ? p.ts[k - 1] : undefined; if (few?.n && few.n < 51) few.used = true; const q = few?.n ? { v: few.n } : p.amount('x'), o = p.on(); return { do: 'duplicate', on: o, ...(q && q.v > 1 ? { times: Math.min(50, Math.round(q.v)) } : {}) } as Op; })(),
  (p) => moveIt(p),
  (p) => p.own('split') && (() => {
    const w = p.when; if (p.own('scenecut')) return { do: 'split', on: noKind(p.on(false)), scenes: true } as Op;
    const o0 = p.ts.find((t, i) => t.n !== undefined && !t.used && !t.time && !(p.ts[i - 1] && hasAny(p.ts[i - 1], 'clip'))), parts = p.own('clip', 'equal') && o0?.n ? o0.n : p.own('half', 'middle') || p.word(/in (half|two|2)/) || p.word(/^(do tukde|do hisse|do bhaag|दो|ಎರಡು|இரண்டாக|రెండు|രണ്ടായി|eradu|irandaaga|rendaaga|rendu|randaayi|randayi)/) ? 2 : undefined;
    if (o0 && parts) o0.used = true; const o = p.on();
    if (w.every) return { do: 'split', on: o, every: w.every } as Op; if (parts && parts > 1) return { do: 'split', on: o, parts: Math.min(100, Math.round(parts)) } as Op;
    const at = w.cuts ?? (w.at !== undefined ? [w.at] : w.span ? [w.span.from, w.span.to].filter((x) => x !== 'start' && x !== 'end') : w.dur ? [w.dur] : undefined); return { do: 'split', on: o, ...(at ? { at } : {}) } as Op;
  })(),
  (p) => p.off && p.word(/^(echo|robot|radio|chipmunk|reverb)$/) && (() => { for (const t of p.ts) t.unknown = false; p.name(['voice'], 3); return { do: 'voice', on: p.on(false), voice: 'none' } as Op; })(),
  (p) => p.has('keep') && !p.own('music', 'text') && (() => { const w = p.when, o = p.on(); if (w.span) return { do: 'keep', span: w.span, on: scope(o) } as Op; return o.who === 'nth' || o.who === 'this' || (o.who === 'it' && p.own('only', 'it', 'clip')) ? ({ do: 'keep', on: o.who === 'it' ? { who: 'this' } : o } as Op) : null; })(),
  (p) => p.own('only') && !p.has('remove', 'cut') && !!p.when.span && { do: 'keep', span: p.when.span!, on: scope(p.on()) },
  // cut, trim, delete: times first, then clips
  (p) => (p.has('remove', 'cut', 'trim', 'no') || (p.own('make') && p.own('long') && p.when.to !== undefined)) && cutting(p),
  (p) => (p.own('long', 'make', 'per', 'all') || (p.own('video') && /\b(to be|should|must|needs? to be)\b/.test(p.raw))) && (p.when.dur !== undefined || p.when.to !== undefined) && !p.own('music', 'text', 'sticker') && (() => { const s = p.when.dur ?? p.when.to!, o = p.on(); if ((o.who === 'all' && (p.own('clip', 'photo', 'per') || p.word(/^(each|every)/))) || o.kind === 'photo') return { do: 'length', on: o, seconds: s } as Op; if (o.who === 'nth' || o.who === 'this') return { do: 'length', on: o, seconds: s } as Op; return s < p.f.dur ? howLong(s) : { do: 'fit', seconds: s } as Op; })(),
  (p) => ((p.own('long') && p.own('too')) || (p.word(/^shorter$/) && !p.own('text', 'music'))) && ask('How should it get shorter?', say('cut the silent parts', 'make it 1.5x speed', 'make a 30 second reel')),
];
const howLong = (s: number): Hit => ask(`How should it become ${s} seconds?`, [{ label: 'Pick the best moments', say: `make a ${s} second reel` }, { label: `Keep the first ${s} s`, say: `keep the first ${s} seconds` }, { label: 'Play it faster', say: `speed it up to fit ${s} seconds` }]);
const scope = (o: Which): Which => (o.who === 'nth' || o.who === 'this' || o.kind ? o : { who: 'all' });
const moveIt = (p: Part): Hit | Op | null => {
  if (!p.has('move') && !(p.own('add', 'make') && p.own('clip', 'video', 'photo') && (p.ts.some((t) => t.ord !== undefined) || /\bclip \d/.test(p.raw)) && p.own('start_', 'end_', 'first', 'last', 'before', 'after'))) return null;
  if (p.own('music', 'sound') && !p.own('move')) return null;
  const pl = p.place();
  if (p.own('overlay_') && p.own('main')) return { do: 'toMain', on: p.on() };
  if (p.word(/^main$/)) { for (const t of p.ts) if (/^(main|track)$/.test(t.w)) t.unknown = false; return { do: 'toMain', on: p.on(false) }; }
  // "to the start", "before the first clip", "after clip 3": the end of the sentence is the goal
  const cut = p.ts.findIndex((t, i) => i > 0 && (hasAny(t, 'before', 'after') || (t.c.has('to') && p.ts.slice(i + 1).some((x) => hasAny(x, 'start_', 'end_', 'first', 'last', 'here') || x.ord !== undefined || x.time || x.n !== undefined)) || (t.c.has('at') && p.ts.slice(i + 1).some((x) => hasAny(x, 'start_', 'end_'))) || (hasAny(t, 'first', 'last') && i === p.ts.length - 1)));
  const media = !nounKind(p) || p.own('photo') ? !(p.f.sel && !['clip', 'video', 'photo'].includes(p.f.sel) && !p.own('clip', 'video')) : false;
  if (cut > 0 && (media || p.own('text', 'sticker', 'music', 'overlay_'))) {
    const goal = p.ts.slice(cut), who = which(p.ts.slice(0, cut), !media), lead = goal[0], bef = lead.c.has('before'), aft = lead.c.has('after'), rest = bef || aft || lead.c.has('to') || lead.c.has('at') ? goal.slice(1) : goal, end = rest.some((t) => hasAny(t, 'end_') || (t.c.has('last') && !bef)), start = rest.some((t) => hasAny(t, 'start_') || (t.ord === 1 && !aft));
    const gw = when(rest), target = which(rest, false); for (const t of p.ts) if (t.w === 'position' || t.w === 'place') t.used = true;
    const on = who.who === 'all' ? { who: 'it' as const } : who;
    if (!media) return { do: 'move', on, to: { at: gw.at ?? gw.to ?? gw.dur ?? (end ? 'end' : start ? 'start' : 'head') } };
    if ((bef || aft) && target.who === 'nth') return { do: 'move', on, to: bef ? { before: target.n![0] } : { after: target.n![0] } };
    if (start || end) return { do: 'move', on, to: start ? 'start' : 'end' };
    if (target.who === 'nth') return { do: 'move', on, to: { before: target.n![0] } };
    if (rest[0]?.n) return { do: 'move', on, to: { before: rest.find((t) => t.n !== undefined)!.n! - 1 } };
  }
  if (p.word(/^(earlier|sooner|forward|forwards)$/)) return { do: 'move', on: p.on(), to: 'earlier' };
  if (p.word(/^later$/)) return { do: 'move', on: p.on(), to: 'later' };
  if (pl) { const o = p.on(), k = p.own('bit'), nudge = pl === 'top' || p.own('up'); void nudge; return k ? { do: 'place', on: o, ...(pl === 'left' ? { dx: -0.08 } : pl === 'right' ? { dx: 0.08 } : { dy: pl === 'top' ? -0.08 : 0.08 }) } : { do: 'place', on: o, place: pl }; }
  if (p.own('up', 'down')) return { do: 'place', on: p.on(), dy: p.own('up') ? -0.12 : 0.12 };
  return null;
};
const cutting = (p: Part): Hit | Op | null => {
  const w = p.when, trim = p.own('trim') || p.word(/^shorten/), o = p.on();
  if (p.own('except')) { if (w.span) return { do: 'keep', span: w.span, on: scope(o.who === 'all' ? { who: 'all' } : o) }; const i = p.ts.findIndex((t) => t.c.has('except')), k = which(p.ts.slice(i + 1).map((t) => ({ ...t, used: false }))); for (const t of p.ts.slice(i)) if (t.ord !== undefined) t.used = true; if (k.who === 'nth' || k.who === 'this') return { do: 'keep', on: k }; return cannot('Epic Cut could not tell what to keep. Name a clip or give the times.', 'keep only this clip', 'keep the first 10 seconds'); }
  if (w.span) return { do: 'delete', span: w.span, on: scope(o) };
  // "Shorten it to 20 seconds" does not say how; "cut it to 20 seconds" does.
  if (w.to !== undefined && o.who !== 'nth' && o.who !== 'this' && p.word(/^shorten/)) return howLong(w.to);
  if (w.to !== undefined && (trim || p.own('cut', 'down', 'make'))) return o.who === 'nth' || o.who === 'this' ? { do: 'length', on: o, seconds: w.to } : { do: 'keep', span: { from: 'start', to: w.to }, on: { who: 'all' } };
  const edge = p.own('start_') || w.at === 'start' ? 'start' : p.own('end_') || w.at === 'end' ? 'end' : null, n = w.dur ?? w.by;
  if (n !== undefined && edge) return { do: 'trim', edge, by: n, on: o };
  if (edge && !p.own('clip') && (trim || p.has('cut', 'remove')) && !p.ts.some((t) => t.unknown)) return ask(`How much off the ${edge}?`, say(`cut the ${edge === 'start' ? 'first' : 'last'} 1 second`, `cut the ${edge === 'start' ? 'first' : 'last'} 3 seconds`, edge === 'start' ? 'delete everything before the playhead' : 'delete everything after the playhead'));
  const its = /\b((?:the )?(?:\w+ clip|clip \d+|this one))\b/.exec(p.raw)?.[1], of = its && o.who !== 'it' ? ` of ${its}` : '';
  if (n !== undefined && trim) return ask(`Where should ${n} s come off?`, say(`trim ${n} seconds from the start${of}`, `trim ${n} seconds from the end${of}`));
  if (n !== undefined && !p.own('clip')) return ask('Which part?', say(`cut the first ${n} seconds`, `cut the last ${n} seconds`));
  if (w.at !== undefined && !p.has('remove')) return { do: 'split', at: w.cuts ?? [w.at], on: o };
  if (p.own('half') && p.own('cut')) return { do: 'split', parts: 2, on: o };
  if (w.at === 'head' && p.has('remove')) return ask('Which part?', say('delete everything before the playhead', 'delete everything after the playhead', 'delete this clip'));
  if (w.at === 'middle' && p.has('remove', 'cut')) return null;
  // "The middle clip" is not the chosen one.
  if (p.own('middle') && p.own('clip') && o.who === 'it') return p.f.clips > 2 && p.f.clips % 2 ? { do: 'delete', on: { who: 'nth', n: [(p.f.clips - 1) / 2] } } : ask('Which clip? Name it by number.', say('delete the second clip', 'delete this clip'));
  if (w.every && !p.has('remove')) return { do: 'split', every: w.every, on: noKind(o) };
  if (o.who === 'nth' || o.who === 'this' || o.who === 'next' || o.who === 'prev') return { do: 'delete', on: o };
  if (o.who === 'all' && /^(please )?(add|put|use|apply)\b/.test(p.raw)) return ask('Which transition should go between the clips?', say('add a hard flash between all clips', 'add an inverted flash between all clips')); // “add a flash cut to all cuts” must never delete
  if (o.who === 'all') return p.own('all') && (o.kind || p.own('clip', 'video', 'photo', 'all')) ? { do: 'delete', on: o } : { do: 'delete', on: { who: 'it' } };
  if (o.kind) return { do: 'delete', on: o };
  if (p.own('cut', 'trim') && !p.own('remove') && !p.own('clip')) return p.own('it') || p.ts.filter((t) => t.c.size).length < 3 ? ask('Cut what?', say('split here', 'cut the silent parts', 'delete this clip')) : null;
  return p.own('it', 'clip', 'video') || p.ts.length < 3 ? { do: 'delete', on: { who: 'it' } } : null;
};

const NAMES: Rule[] = [
  // size and place of the selected thing
  (p) => p.own('up', 'down') && (p.word(/bigger|larger|smaller|enlarge|shrink/)) && !p.own('sound', 'music') && { do: 'size', on: p.on(), times: p.own('up') ? 1 + 0.25 * p.much : 1 / (1 + 0.25 * p.much) },
  (p) => p.own('middle') && p.own('make', 'add', 'middle') && p.own('it', 'text', 'sticker', 'clip', 'this') && { do: 'place', on: p.on(), place: 'middle' },
  (p) => p.ts.length === 1 && p.own('nextc', 'prevc') && { do: 'select', on: p.on() },
  (p) => !!p.place() && p.own('it', 'sticker', 'this', 'photo', 'clip') && p.has('make', 'add', 'move') && !p.peek(['sticker', 'effect'], 2) && { do: 'place', on: p.on(), place: p.place()! },
  (p) => p.own('play') && !!p.peek(['sfx'], 3) && (() => { const at = p.when.at; return { do: 'sfx', id: p.name(['sfx'], 3)!.id, ...(at !== undefined ? { at } : {}) } as Op; })(),
  (p) => p.own('play') && p.ts.length < 9 && (() => { const w = p.when, from = w.at ?? w.span?.from; return { do: 'play', ...(from !== undefined ? { from } : {}) } as Op; })(),
  (p) => p.own('pause') && p.ts.length < 5 && { do: 'pause' },
  // a mood or a name on its own: "make it cinematic", "old film look", "add snow"
  (p) => (() => {
    const kinds: NameKind[] = p.own('add') && !p.own('make') ? ['effect', 'sticker', 'filter', 'mood', 'sfx', 'song', 'transition'] : ['mood', 'effect', 'filter', 'sticker', 'transition'];
    const h = p.peek(kinds, 2); if (!h || p.off) return null;
    if (!/\bon (the|this|clip|all|every|it|my)\b/.test(p.raw) && p.peek(['effect'], 3) && p.peek(['sfx'], 3)?.name.toLowerCase() === p.peek(['effect'], 3)!.name.toLowerCase() && p.own('add')) { const x = p.peek(['effect'], 3)!.name.toLowerCase(); if (['rain', 'glitch', 'sparkle', 'bubbles'].includes(x)) return ask('Seen or heard?', [{ label: `${x[0].toUpperCase() + x.slice(1)} on the picture`, say: `add the ${x} effect` }, { label: `The sound of ${x === 'glitch' ? 'a glitch' : x}`, say: `add ${x} sound effect` }]); }
    const n = p.name(kinds, 2)!, w = p.when, o = p.on(false);
    switch (n.k) {
      case 'mood': return { ops: [{ do: 'mood', on: o, mood: n.id as Mood }], sure: 0.9 };
      case 'effect': return { ops: [{ do: 'effect', on: o, id: n.id, ...(w.span ? { span: w.span } : typeof w.at === 'number' ? { span: { from: w.at, to: w.at + (w.dur ?? 3) } } : {}) }], sure: 0.88 };
      case 'filter': return { ops: [{ do: 'filter', on: o, id: n.id }], sure: 0.88 };
      case 'transition': return { ops: [{ do: 'transition', id: n.id }], sure: 0.8 };
      case 'song': return { ops: [{ do: 'music', id: n.id }], sure: 0.85 };
      case 'sfx': return { ops: [{ do: 'sfx', id: n.id, ...(w.at !== undefined ? { at: w.at } : {}) }], sure: 0.85 };
      default: if (!p.own('add', 'make')) return null; return p.own('photo') ? ask('Epic Cut has stickers, not stock pictures.', [{ label: `Add the ${n.name} sticker`, say: `add a ${n.name} sticker` }, { label: 'Choose a picture from this device', say: 'open media' }]) : p.own('add') ? { ops: [sticker(p, n.id, n.name, w)], sure: 0.85 } : p.ts.some((t) => t.unknown) ? null : ask(`Add the ${n.name} sticker?`, say(`add a ${n.name} sticker`));
    }
  })(),
  (p) => p.own('select') && (() => { const o = p.on(); return o.who === 'it' && !o.kind ? null : ({ do: 'select', on: o } as Op); })(),
  // "music", "captions", "vertical": a noun alone
  (p) => p.ts.length === 1 && p.when.at !== undefined && { ops: [{ do: 'goto', at: p.when.at! }], sure: 0.75 },
  // "insert a video", "add my logo": files come from the person
  (p) => p.own('add') && (p.own('photo', 'video', 'watermark') || p.word(/^(clip|clips|files?)$/)) && !p.off && p.when.dur === undefined && { do: 'open', panel: 'media' },
  (p) => p.own('overlay_') && p.own('make', 'move', 'add') && { do: 'pip', on: p.on(false) },
];
const RULES: Rule[] = [...NEWER, ...HONEST, ...WHOLE, ...SOUND, ...TOP, ...PICTURE, ...TIME, ...COLOUR, ...CUT, ...NAMES];

// ---------- whole sentences ----------

/** Things a slip would hurt: one word that makes no sense is enough to ask first. */
const HEAVY = new Set<Op['do']>(['delete', 'keep', 'trim', 'length', 'fit', 'order', 'reel', 'clear']);
/** Things that can be done to a stretch of a clip as well as to all of it. */
const PARTLY = new Set<Op['do']>(['speed', 'reverse', 'volume', 'voice', 'mono', 'adjust', 'mood', 'filter', 'fixColour', 'cutout', 'zoom', 'size', 'rotate', 'flip', 'opacity', 'fill', 'crop', 'cutSilence', 'cutNoise']);
const VERBS = ['add', 'remove', 'up', 'down', 'make', 'cut', 'trim', 'split', 'keep', 'move', 'mute', 'undo', 'redo', 'export', 'go', 'write', 'play', 'open', 'reverse', 'freeze', 'swap', 'copy', 'fade', 'rotate', 'flip', 'crop', 'zoom', 'reel', 'fix'];
const CARRIED = ['add', 'remove', 'up', 'down', 'make'], CARRIED_TIMES = ['cut', 'remove', 'trim', 'keep', 'split', 'mute'];
/** Text, names and refusals take any words. */
const KNOWS_ALL = new Set<Op['do'] | undefined>(['text', 'textEdit', 'name', 'cannot', 'reel', 'captions', 'template', 'help']);
const run = (p: Part): { hit: Hit; sure: number } | null => {
  const marks = p.ts.map((t) => [t.used, t.unknown] as const);
  for (const r of RULES) {
    const x = r(p);
    if (!x) { p.ts.forEach((t, i) => { [t.used, t.unknown] = marks[i]; }); p.again(); continue; }
    const hit: Hit = 'ops' in x ? x : { ops: [x as Op] };
    const strange = p.ts.filter((t) => t.unknown || (!t.used && !t.c.size && t.w && !FILLER.has(t.w) && !t.stop && t.n === undefined && t.ord === undefined && t.quote === undefined && !t.emoji && !t.ratio && !t.p && !t.hex && !KNOWS_ALL.has(hit.ops[0]?.do))).length, mended = p.ts.filter((t) => t.fixed).length;
    let sure = (hit.sure ?? 0.95) * [1, 0.82, 0.6, 0.45][Math.min(3, strange)] * 0.97 ** mended;
    if (strange && hit.ops.some((o) => HEAVY.has(o.do))) sure *= 0.6;
    if (hit.ops[0]?.do === 'cannot') sure = 0.9;
    return { hit, sure };
  }
  return null;
};

const isBreak = (ts: Tok[], i: number) => {
  const t = ts[i]; if (i === ts.length - 1 && !t.stop && t.w === 'next') return false; if (!(t.c.has('and') || (t.stop && /^[,;.\n।&+!?]$/.test(t.stop)))) return false;
  const a = ts[i - 1], b = ts[i + 1]; if (!a || !b) return true;
  const num = (x: Tok) => x.n !== undefined || x.ord !== undefined || !!x.time, nn = b.w === 'the' ? ts[i + 2] ?? b : b;
  if (num(a) && num(nn) && !(b.time && ts[i + 2] && !ts[i + 2].c.has('and'))) return false;
  // "when he says next", "where I say salt and pepper": the words said may be any words, until another order begins.
  if (!t.stop && /\b(where|when|whenever|time|moment) \S+ (say|says|said|mentions?|mentioned)\b/.test(ts.slice(0, i).map((x) => x.w).join(' ')) && !VERBS.some((v) => b.c.has(v))) return false;
  if (/^(aur|और)$/.test(t.w) && a.c.has('bit')) return false; // thoda aur: a little more
  if (t.c.has('and') && namesOf(`${a.w} ${t.w} ${b.w}`).length) return false; // teal and orange
  if ((hasAny(a, 'clip') || unit(a)) && num(nn) && (ts.slice(0, i).some((x) => x.w === 'between') || (t.c.has('and') && ts.slice(0, i).some((x) => hasAny(x, 'swap', 'split')) && (nn.ord !== undefined || nn.n !== undefined)))) return false;
  if (ts.slice(0, i).some((x) => x.w === 'between') && !ts.slice(0, i).some((x) => x.c.has('and')) && hasAny(nn, 'end_', 'here', 'middle')) return false;
  if (unit(a) && b.w === 'a' && ts[i + 2]?.c.has('half')) return false;
  if (unit(a) && b.n !== undefined && unit(ts[i + 2] ?? b)) return false; // 1 minute and 20 seconds
  if (/^(in|out|out_)$/.test(b.w) && ts.slice(0, i).some((x) => x.c.has('fade'))) return false;
  if (ts.slice(0, i).some((x) => x.c.has('swap')) && num(nn)) return false;
  if (t.stop === '.' && b.a === t.b) return false;
  return true;
};
const unit = (t: Tok) => hasAny(t, 'sec', 'min', 'hour', 'ms');
const CUTS_OUT = /^(don't|dont|do not|never)$/;

export const understand = (sentence: string, facts: Facts): Plan => {
  const r = read(sentence), parts: Tok[][] = [[]];
  // A sentence inside quotes after "write" is one token already, so parting is safe.
  for (let i = 0; i < r.toks.length; i++) { if (isBreak(r.toks, i)) { if (parts.at(-1)!.length) parts.push([]); } else parts.at(-1)!.push(r.toks[i]); }
  const steps: Step[] = [], left: string[] = []; let asked: Plan['ask'], carry = new Set<string>(), again: string[] = [], lastText: { step: Step; end: number } | null = null;
  if (r.toks.length && r.toks.every((t) => FILLER.has(t.w) || t.c.has('please') || t.stop) && !r.toks.some((t) => t.n !== undefined || t.quote !== undefined)) return { steps: [{ op: { do: 'help' }, sure: 0.7, said: sentence.trim() }], left: [] };
  const asks = r.toks.some((t) => /^(how do i|how can i|how to|how do you|how could i|where do i|is it possible to|is there a way to)$/.test(t.w));
  for (const ts of parts) {
    const idle = (t: Tok) => t.c.has('please') && t.c.size === 1 && t.n === undefined, core = ts.slice(); while (core.length && idle(core[0])) core.shift(); while (core.length && idle(core.at(-1)!) && /^(please|pls|plz|now|can|just)$/.test(core.at(-1)!.w)) core.pop();
    if (!core.length) continue;
    const a = ts[0].a, b = ts.at(-1)!.b, said = r.text.slice(a, b).trim();
    if (core.some((t) => CUTS_OUT.test(t.w)) || /\b(don'?t|do not) (want|need) (you )?to\b/.test(said.toLowerCase())) { asked ??= { question: 'You said not to, so nothing was changed.', choices: [] }; continue; }
    // "Drop a heart in the corner" puts one there; "drop the last clip" takes it away.
    core.forEach((t, i) => { if (t.w === 'drop' && /^(a|an|some|in)$/.test(core[i + 1]?.w ?? '')) t.c = new Set(['add']); });
    const own = new Set(core.flatMap((t) => [...t.c])), verbal = VERBS.some((v) => own.has(v)), times = core.every((t) => t.n !== undefined || t.ord !== undefined || hasAny(t, 'from', 'to', 'at', 'after', 'before', 'sec', 'min', 'clip', 'end_', 'start_', 'here') || FILLER.has(t.w) || !!t.stop);
    // "... and from 2:00 to 2:10": only times, so the verb is the one before.
    if (!verbal && times) for (const v of again) core.unshift({ w: '', a, b: a, c: new Set([v]) });
    // "make the title bigger and move it to the top": the second half still speaks of the title.
    const before = steps.at(-1)?.op, words = before && ('kind' in ((before as { on?: Which }).on ?? {}) ? (before as { on: Which }).on.kind : before.do === 'text' ? 'text' : before.do === 'captions' || before.do === 'captionStyle' ? 'caption' : before.do === 'sticker' ? 'sticker' : undefined);
    if (words && ['text', 'caption', 'sticker'].includes(words) && !['text', 'caption', 'sticker', 'music', 'clip', 'video', 'photo', 'sound', 'transition', 'effect', 'filter', 'background', 'shape', 'silence', 'noise', 'vertical', 'square', 'wide', 'speed', 'fast', 'slow'].some((c) => own.has(c)) && ['it', 'colour_', 'bold', 'italic', 'upper', 'up', 'down', 'font', 'move', 'box', 'animate', 'rotate', 'opacity'].some((c) => own.has(c))) core.push({ w: '', a: b, b, c: new Set([words]) });
    // "Black and white except the first clip": everything but that one. Cutting has rules of its own for this.
    const but = own.has('cut') || own.has('remove') || own.has('keep') || own.has('trim') ? -1 : core.findIndex((t) => t.c.has('except')), left0 = but > 0 ? which(core.slice(but + 1)) : null;
    if (but > 0) core.splice(but);
    // "There is wind noise, fix it": that was said already.
    if (steps.length && own.has('fix') && core.every((t) => FILLER.has(t.w) || t.stop || hasAny(t, 'fix', 'it', 'please'))) continue;
    const p = new Part(core, r.text, facts, verbal ? new Set() : carry);
    if (verbal) { carry = new Set(CARRIED.filter((v) => own.has(v))); again = CARRIED_TIMES.filter((v) => own.has(v)); }
    // "add text salt and pepper": more words of the same text, unless they ask for something themselves.
    if (lastText && !verbal && core.every((t) => t.unknown || t.fixed || !t.c.size)) { const o = lastText.step.op as { text: string }; o.text += r.text.slice(lastText.end, b); lastText.end = b; lastText.step.said += r.text.slice(lastText.end, b); continue; }
    // "vertical video with captions and music": the shape and the rest are two wishes.
    const tall = core.filter((t) => t.ratio || (hasAny(t, 'vertical', 'wide', 'square', 'feed') && !/^reels?$/.test(t.w)));
    let got = tall.length && ratioOf(p) && core.some((t) => hasAny(t, 'caption', 'music', 'transition', 'silence', 'reel') || (/^reels?$/.test(t.w) && !tall.includes(t))) && !core.some((t) => t.quote !== undefined) ? run(new Part(core.filter((t) => !tall.includes(t)), r.text, facts, p.verbs)) : null;
    if (got?.hit.ops.length) got.hit.ops.unshift({ do: 'shape', ratio: ratioOf(p)! }); else got = run(p);
    lastText = null;
    // "The colours look dull, make them stronger": the second half only says the first one again.
    if (!got && before && 'by' in before && core.every((t) => FILLER.has(t.w) || t.stop || hasAny(t, 'make', 'it', 'up', 'down', 'fix', 'please'))) continue;
    if (!got) { left.push(said); continue; }
    if (left0) { const ok = left0.who === 'nth' || left0.who === 'this'; if (!ok || got.hit.ops.some((o) => !('on' in o))) { asked ??= { question: 'Which clips should stay as they are? Name them by number, for example "except clip 1".', choices: [] }; steps.length = 0; continue; } for (const o of got.hit.ops) if ('on' in o && o.on) o.on = { who: 'all', ...(o.on.kind ? { kind: o.on.kind } : {}), but: left0.who === 'this' ? 'this' : left0.n }; }
    if (got.hit.ask && !got.hit.ops.length) { asked ??= got.hit.ask; continue; }
    if (got.hit.ask) asked ??= got.hit.ask;
    const some = PARTLY.has(got.hit.ops[0]?.do), span = some ? p.when.span ?? null : null;
    if (some && !span && !('span' in got.hit.ops[0]) && (own.has('start_') || own.has('end_'))) { const e = own.has('start_') ? 'first' : 'last', s = said.replace(/\s*\b(at|in|for)?\s*(the )?(very )?(start|beginning|intro|end|ending|outro)( of (the|my) (video|clip))?\b/i, '').replace(/^make (?!it\b)/i, 'make it ').replace(/  +/g, ' '); asked ??= { question: `How much of the ${e === 'first' ? 'start' : 'end'}?`, choices: [2, 5, 10].map((n) => ({ label: `The ${e} ${n} seconds`, say: `${s} for the ${e} ${n} seconds` })) }; continue; }
    // "make the second clip slower and black and white": still the second clip.
    const last = steps.at(-1)?.op, same = last && 'on' in last && last.on && ['nth', 'this', 'next', 'prev'].includes(last.on.who) && !last.on.kind && last.do !== 'delete' && last.do !== 'keep' ? last.on : null;
    if (same) for (const op of got.hit.ops) if ('on' in op && op.on?.who === 'it' && !op.on.kind && PARTLY.has(op.do)) op.on = same;
    for (const op of got.hit.ops) steps.push({ op, sure: Math.round(got.sure * (asks ? 0.9 : 1) * 100) / 100, said, ...(span && PARTLY.has(op.do) ? { part: span } : {}) });
    const t = steps.find((s) => s.op.do === 'text' && s.said === said); if (t && !core.some((x) => x.quote !== undefined)) lastText = { step: t, end: b };
  }
  // "Follow the person and make it vertical" is one thing, not two.
  const follow = steps.find((s) => s.op.do === 'reframe'), shape = steps.find((s) => s.op.do === 'shape');
  if (follow?.op.do === 'reframe' && shape?.op.do === 'shape') { follow.op.ratio ??= shape.op.ratio; steps.splice(steps.indexOf(shape), 1); }
  // A part with a question stops the whole sentence, so the order stays what was typed.
  if (asked && !asked.choices.length && !asked.fill && steps.length) asked = undefined;
  return { steps: asked ? [] : steps, left, ...(asked ? { ask: asked } : {}) };
};
export const rules: Understander = { name: 'rules', understand };
