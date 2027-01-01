// A template is the edit without the footage: slots with lengths, moves, looks and transitions, plus words and effects.
import type { FoundText } from '../ai/text/types.ts';
import { type Adjust, type Aim, type Asset, type Background, type Clip, type Mask, type Project, type TextStyle, DEFAULT_TEXT, clamp, clipEnd, mainTrack, newClip, newTrack, projectDuration, retime, softFor, stretch, uid, RATIOS, ZERO_ADJUST } from './model.ts';
import { SPEED_CURVES, TEXT_PRESETS } from './catalog.ts';
import { fitted } from './geometry.ts';
import { clipFromAsset, normalize, place } from './ops.ts';
import { type StrokeSlot, cleanStrokes, strokeSticker } from './strokes.ts';
import { type More, type Packed, cleanKeys, cleanMore, cleanTables, keysOf, moreOf, useFiles } from './carry.ts';
import { remark } from './groups.ts';

/** Middle and size as shares of the picture. */
export interface Box { x: number; y: number; w: number; h: number }
export interface Grading { filter: string; adjust: Partial<Adjust>; amount?: number }
/** What one picture of a studied video does while it is on screen. */
export interface StudyShot {
  dur: number; trans: string; transDur: number; zoom: number; dx: number; dy: number; shaky: boolean; still: boolean; flashes: number; flashAt?: number[]; ramp?: string; luma: number; contrast: number; sat: number; warm: number; tint: number;
  look?: Grading; solid?: string; freeze?: number; // solid: a plain colour and no picture; freeze: seconds the picture stands still at the end
  animIn?: string; animInDur?: number; animOut?: string; animOutDur?: number;
  effect?: string; effectAmount?: number; tones?: [string, string];
  path?: { t: number; s: number; x: number; y: number }[]; // how the camera went over the picture, when it was not an even push or pan
  id?: number; same?: number; // same: the id of an earlier shot or layer that shows the same picture
  read?: string; // the transition as it was seen, before any lesson was used
}
/** A picture on top of the main one: a panel of a split screen, or a picture in the picture. Keys count from its start. */
export interface StudyLayer extends StudyShot { start: number; box: Box; round: number; layer?: number; rot?: number; hole?: { w: number; h: number }; shows?: number; keys?: { t: number; box: Box; rot?: number }[] } // hole: the part of a plain colour that is cut out of it, a frame is left; shows: seconds until it shows fully, evenly
export interface Study {
  duration: number; full?: number; width: number; height: number; shots: StudyShot[]; bpm: number; beats: number[];
  bars?: { kind: 'none' | 'color' | 'blur'; top: number; left: number; box?: { x0: number; y0: number; x1: number; y1: number }; color?: string; dim?: number; spread?: number; zoom?: number };
  words?: { start: number; end: number; x: number; y: number; w: number; h: number }[];
  texts?: FoundText[]; // read words; they take the place of `words`
  learned?: string[]; // which of the person's own corrections were used (core/learned.ts)
  look?: Grading;
  layers?: StudyLayer[];
  spans?: FxSlot[]; // looks that come and go, over everything
  strokes?: StrokeSlot[]; // lines drawn by hand
  beatLock?: number; // share of the cuts that sit on beats, 0 when there is no beat
  notes?: string[]; // what had no match, in plain words
  runs?: { start: number; end: number; kind: 'zoom' | 'row' | 'pile'; pics: number }[]; // stretches that were read as a whole: a zoom through pictures, a row that scrolls, prints in a pile
}

export interface Slot {
  dur: number; trans: Clip['trans']; kf: Clip['kf']; effect: string; effectAmount: number; animLoop: string; flash: boolean;
  curve?: [number, number][] | null; animIn?: string; animOut?: string;
  gap?: number; more?: More; // empty time before it, and everything else about its look (core/carry.ts)
  // Added later. `pic` ties places together that show the same file.
  animInDur?: number; animOutDur?: number; look?: Grading; solid?: string; tones?: [string, string]; freeze?: number; pic?: number; read?: string;
}
/** A place above the main track. In `kf`, x and y are steps away from the box and scale is a factor on its size. */
export interface LayerSlot extends Slot { start: number; box: Box; layer?: number; round?: number; rot?: number; opacity?: number; mask?: Mask }
/** Words to fill in. x and y are the middle, as shares of the picture. */
export interface TextSlot { start: number; end: number; x: number; y: number; text: string; rot?: number; style?: Partial<TextStyle>; animIn?: string; animInDur?: number; animOut?: string; animOutDur?: number; animLoop?: string; kf?: Clip['kf']; read?: FoundText['read']; more?: More; layer?: number }
/** keys: strength over time, as shares of `amount`. */
export interface FxSlot { start: number; dur: number; effect: string; amount: number; keys?: { t: number; v: number }[]; tones?: [string, string]; kf?: Clip['kf']; more?: More; layer?: number }
/** The part of the screen that the main track fills, as a middle and a size, and what is round it. */
export interface Frame { box: Box; color?: string } // color: missing when the surroundings are the picture itself, blurred
export interface Template {
  v: 1; id: string; name: string; ratio: string; duration: number; bpm: number; filter: string; adjust: typeof ZERO_ADJUST; slots: Slot[]; clipCount: number;
  // Added later; templates saved before simply lack them.
  filterAmount?: number; texts?: TextSlot[]; fx?: FxSlot[]; bg?: Background; fit?: 'cover' | 'contain'; group?: string; about?: string; made?: number;
  from?: string; // the study it was made by, while its author still has it: corrections are told apart by it
  frame?: Frame; // the main pictures stand in a part of the screen, with a plain colour or their own blurred copy round them
  gaps?: boolean; tables?: Packed[]; levels?: Record<number, number>; // empty stretches allowed; colour tables that travel along; layers moved by hand
  strokes?: StrokeSlot[];
  layers?: LayerSlot[]; beats?: number[]; notes?: string[]; // beats: kept only when the cuts follow them
}

const near = (w: number, h: number) => [...RATIOS].sort((a, b) => Math.abs(Math.log(a.w / a.h / (w / h))) - Math.abs(Math.log(b.w / b.h / (w / h))))[0];
/** Our transitions ease in and out, so the part that is seen is shorter than the whole. */
/** Changes that throw the picture across the screen. When one is over in a third of a second, a camera would have blurred it. */
const FAST = /^(slide|cover|uncover|zoom|spin|whip|twist|flip|cube)/;
const EASED = /^(slide|cover|uncover|wipe|diag|iris|doors|fan|zoom|spin|whip|twist|heart|diamond|star|cube|flip|curl|fold)/;

/** A copy of `xs` with times moved by `f`. */
export const along = (from: number[], to: number[]) => (t: number) => {
  if (!from.length) return t;
  let i = from.findIndex((x) => x > t); if (i < 0) i = from.length;
  if (i === 0) return Math.max(0, t + to[0] - from[0]);
  if (i === from.length) return t + to[i - 1] - from[i - 1];
  return to[i - 1] + ((t - from[i - 1]) / Math.max(1e-6, from[i] - from[i - 1])) * (to[i] - to[i - 1]);
};
/** A text that travels: where it was, as keyframes. */
const pathKeys = (path: { t: number; x: number; y: number }[], start: number): Clip['kf'] => ({ x: path.map((p) => ({ t: Math.max(0, p.t - start), v: p.x - 0.5, e: 'linear' as const })), y: path.map((p) => ({ t: Math.max(0, p.t - start), v: p.y - 0.5, e: 'linear' as const })) });
const scaleKeys = (kf: Clip['kf'], k: number): Clip['kf'] => Object.fromEntries(Object.entries(kf).map(([p, v]) => [p, v?.map((q) => ({ ...q, t: q.t * k }))]));
/** The same template with every time moved by `f`, which must only ever go forward. */
export const moveTimes = (t: Template, f: (t: number) => number): Template => {
  let at = 0;
  let done = 0;
  const slots = t.slots.map((s) => { const lead = t.gaps ? s.gap ?? 0 : 0, a = f((at += lead)), gap = lead ? Math.max(0, a - done) : 0, b = f((at += s.dur)), dur = Math.max(1 / 30, b - a); done = a + dur; return { ...s, dur, ...(lead ? { gap } : {}), kf: scaleKeys(s.kf, dur / s.dur), ...(s.freeze ? { freeze: (s.freeze * dur) / s.dur } : {}) }; });
  const span = (s: number, d: number) => ({ start: f(s), dur: Math.max(1 / 30, f(s + d) - f(s)) });
  return {
    ...t, slots, duration: slots.reduce((a, s) => a + s.dur + (s.gap ?? 0), 0), ...(t.beats ? { beats: t.beats.map(f) } : {}),
    ...(t.layers ? { layers: t.layers.map((l) => { const n = span(l.start, l.dur); return { ...l, ...n, kf: scaleKeys(l.kf, n.dur / l.dur) }; }) } : {}),
    ...(t.fx ? { fx: t.fx.map((x) => { const n = span(x.start, x.dur); return { ...x, ...n, ...(x.kf ? { kf: scaleKeys(x.kf, n.dur / x.dur) } : {}), ...(x.keys ? { keys: x.keys.map((k) => ({ t: (k.t * n.dur) / x.dur, v: k.v })) } : {}) }; }) } : {}),
    ...(t.strokes ? { strokes: t.strokes.map((k) => { const n = span(k.start, k.end - k.start); return { ...k, start: n.start, end: n.start + n.dur, draw: (k.draw * n.dur) / Math.max(1e-6, k.end - k.start) }; }) } : {}),
    ...(t.texts ? { texts: t.texts.map((w) => { const a = f(w.start), b = f(w.end); return { ...w, start: a, end: b, ...(w.kf ? { kf: scaleKeys(w.kf, (b - a) / Math.max(1e-6, w.end - w.start)) } : {}) }; }) } : {}),
  };
};
/** Moves the cuts of a template that follows its music onto the beats of another song. */
export const refit = (t: Template, beats: number[], bpm = 0): Template => {
  const from = t.beats ?? [];
  if (from.length < 4 || beats.length < 4) return t;
  const gap = (b: number[]) => { const d = b.slice(1).map((x, i) => x - b[i]).sort((p, q) => p - q); return d[d.length >> 1]; };
  // A song counted twice as fast, or half as fast, keeps the edit closest to its own pace.
  let to = beats; const g = gap(from);
  if (gap(to) < g * 0.7) to = to.filter((_, i) => i % 2 === 0); else if (gap(to) > g * 1.42) to = to.flatMap((x, i) => (i + 1 < to.length ? [x, (x + to[i + 1]) / 2] : [x]));
  const k = gap(to); while (to.length < from.length) to = [...to, to[to.length - 1] + k];
  const lead = Math.max(0, to.findIndex((x) => x >= from[0] - k / 2)); // keep the time before the first beat about the same
  const goal = to.slice(lead, lead + from.length); while (goal.length < from.length) goal.push(goal[goal.length - 1] + k);
  return { ...moveTimes(t, along(from, goal)), bpm: bpm || Math.round(60 / k) };
};

type Order = { s: Slot; start: number; box?: Box };
/** Numbers the places to fill in the order they appear, top to bottom. Places with the same `pic` share a number. */
export const numberPlaces = (t: Template) => {
  const all: Order[] = []; let at = 0;
  for (const s of t.slots) { if (t.gaps) at += s.gap ?? 0; if (!s.solid) all.push({ s, start: at }); at += s.dur; }
  for (const l of t.layers ?? []) if (!l.solid) all.push({ s: l, start: l.start, box: l.box });
  all.sort((a, b) => (Math.abs(a.start - b.start) > 0.02 ? a.start - b.start : (a.box?.y ?? 0) - (b.box?.y ?? 0) || (a.box?.x ?? 0) - (b.box?.x ?? 0)));
  const of = new Map<Slot, number>(), pics = new Map<number, number>(); let n = 0;
  for (const { s } of all) { const had = s.pic === undefined ? undefined : pics.get(s.pic), k = had ?? ++n; if (s.pic !== undefined && !had) pics.set(s.pic, k); of.set(s, k); }
  return { of, count: n };
};

const moveKeys = (q: StudyShot, dur: number): Clip['kf'] => {
  const kf: Clip['kf'] = {};
  if (q.path) {
    const key = (k: 's' | 'x' | 'y') => q.path!.filter((p) => p.t <= dur + 0.02).map((p) => ({ t: Math.max(0, p.t), v: p[k], e: 'linear' as const })), far = (k: 'x' | 'y') => q.path!.some((p) => Math.abs(p[k]) > 0.004);
    return { scale: key('s'), ...(far('x') ? { x: key('x') } : {}), ...(far('y') ? { y: key('y') } : {}) };
  }
  // Footage usually moves by itself, so only a clear push, pull or pan over the shot is recreated.
  const z = clamp(q.zoom, 0.6, 1.6), slow = q.ramp ? 9 : 1;
  if (Math.abs(z - 1) > 0.055 * slow) kf.scale = z > 1 ? [{ t: 0, v: 1, e: 'linear' }, { t: dur, v: z, e: 'linear' }] : [{ t: 0, v: 1 / z, e: 'linear' }, { t: dur, v: 1, e: 'linear' }];
  const pan = clamp(q.dx, -0.22, 0.22), tilt = clamp(q.dy, -0.22, 0.22), m = Math.max(Math.abs(pan), Math.abs(tilt));
  if (!kf.scale && !q.shaky && m > 0.06 * slow) {
    kf.scale = [{ t: 0, v: 1 + m, e: 'linear' }];
    if (Math.abs(pan) > 0.04) kf.x = [{ t: 0, v: -pan / 2, e: 'linear' }, { t: dur, v: pan / 2, e: 'linear' }];
    if (Math.abs(tilt) > 0.04) kf.y = [{ t: 0, v: -tilt / 2, e: 'linear' }, { t: dur, v: tilt / 2, e: 'linear' }];
  }
  return kf;
};
const slotFrom = (q: StudyShot, dur: number, moves: boolean): Slot => {
  const curve = SPEED_CURVES.find((c) => c.id === q.ramp)?.pts;
  return {
    dur, trans: q.trans ? { id: q.trans, dur: clamp(q.transDur * (EASED.test(q.trans) ? 1.4 : 1.05), 0.1, 1.5), ...(FAST.test(q.trans) && q.transDur < 0.34 ? { blur: 0.6 } : {}) } : null, kf: moves && !q.solid ? moveKeys(q, dur) : {},
    effect: q.effect || (q.shaky ? 'shake' : ''), effectAmount: q.effect ? q.effectAmount ?? 0.7 : 0.4, animLoop: q.shaky && q.effect ? 'shake' : '', flash: false, ...(q.read !== undefined ? { read: q.read } : {}),
    ...(curve ? { curve } : {}), ...(q.animIn ? { animIn: q.animIn, animInDur: q.animInDur } : {}), ...(q.animOut ? { animOut: q.animOut, animOutDur: q.animOutDur } : {}),
    ...(q.look ? { look: q.look } : {}), ...(q.solid ? { solid: q.solid } : {}), ...(q.tones ? { tones: q.tones } : {}), ...(q.freeze ? { freeze: Math.min(q.freeze, dur * 0.9) } : {}),
  };
};

/** Share of the cuts that sit on a beat. Too few cuts say nothing. */
export const beatShare = (s: Pick<Study, 'shots' | 'beats'>) => {
  let at = 0, on = 0; const cuts = s.shots.slice(0, -1).map((q) => (at += q.dur));
  if (cuts.length < 2 || s.beats.length < 4) return 0;
  for (const c of cuts) if (s.beats.some((b) => Math.abs(b - c) < 0.07)) on++;
  return on / cuts.length;
};

const frameIn = (s: Study): Frame | null => {
  const b = s.bars; if (!b || b.kind === 'none') return null;
  const r = b.box ?? { x0: b.left, y0: b.top, x1: 1 - b.left, y1: 1 - b.top }, black = !b.color || b.color === '#000000', even = Math.abs(r.y0 - (1 - r.y1)) < 0.012 && r.x0 < 0.01 && r.x1 > 0.99;
  if (b.kind === 'color' && black && even && r.y0 <= 0.17) return null;
  return { box: { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2, w: r.x1 - r.x0, h: r.y1 - r.y0 }, ...(b.kind === 'color' ? { color: b.color ?? '#000000' } : {}) };
};

/** Turns what the study saw into something that can be filled with new clips. */
export const templateFrom = (s: Study, name: string, id: string): Template => {
  const ratio = near(s.width, s.height), fx: FxSlot[] = [], locked = (s.beatLock ?? beatShare(s)) >= 0.6;
  let at = 0;
  const slots = s.shots.map((q): Slot => {
    const start = at, dur = Math.max(0.05, q.dur); at += dur;
    for (const f of (q.flashAt ?? []).slice(0, 6)) fx.push({ start: start + Math.min(f, dur - 0.1), dur: Math.min(0.42, dur), effect: 'beatflash', amount: 0.75 });
    return slotFrom(q, dur, true);
  });
  const layers = (s.layers ?? []).map((l): LayerSlot => {
    const dur = Math.max(0.05, l.dur), o: LayerSlot = { ...slotFrom({ ...l, trans: '' }, dur, false), start: l.start, box: l.box, ...(l.layer ? { layer: l.layer } : {}), ...(l.rot ? { rot: l.rot } : {}), ...(l.round > 0.02 ? { round: l.round } : {}) };
    if (l.keys && l.keys.length > 1) {
      const key = (f: (b: Box) => number) => l.keys!.map((k) => ({ t: k.t, v: f(k.box), e: 'linear' as const })), moved = (ks: { v: number }[], d: number) => Math.max(...ks.map((k) => k.v)) - Math.min(...ks.map((k) => k.v)) > d;
      const x = key((b) => b.x - l.box.x), y = key((b) => b.y - l.box.y), z = key((b) => Math.sqrt((b.w * b.h) / (l.box.w * l.box.h)));
      const r = l.keys.map((k) => ({ t: k.t, v: k.rot ?? l.rot ?? 0, e: 'linear' as const }));
      o.kf = { ...(moved(r, 1) ? { rotation: r } : {}), ...(moved(x, 0.01) ? { x } : {}), ...(moved(y, 0.01) ? { y } : {}), ...(moved(z, 0.03) ? { scale: z } : {}) };
    }
    if (l.shows) o.kf = { ...o.kf, opacity: [{ t: 0, v: 0, e: 'linear' }, { t: Math.min(l.shows, dur), v: 1, e: 'linear' }] };
    if (l.hole) o.mask = { shape: 'rect', x: 0, y: 0, ...l.hole, rotation: 0, feather: 0, invert: true };
    return o;
  });
  // The same picture seen twice is one place to fill.
  const list: [StudyShot, Slot][] = [...s.shots.map((q, i): [StudyShot, Slot] => [q, slots[i]]), ...(s.layers ?? []).map((q, i): [StudyShot, Slot] => [q, layers[i]])];
  for (const [q, o] of list) if (q.same !== undefined) { const f = list.find(([p]) => p.id === q.same); if (f && !f[1].solid) { f[1].pic ??= q.same; o.pic = f[1].pic; } }
  const duration = at, bars = s.bars, frame = frameIn(s);
  // Slim black bars are laid over the footage. Anything wider, brighter or on all sides is a window the footage stands in.
  if (bars?.kind === 'color' && !frame && bars.top > 0.02) fx.push({ start: 0, dur: duration, effect: 'bars', amount: clamp(bars.top / 0.17, 0.05, 1) });
  fx.push(...(s.spans ?? []));
  const texts = s.texts ? s.texts.slice(0, 200).map((w): TextSlot => ({ ...(w.path ? { kf: pathKeys(w.path, w.start) } : {}), start: w.start, end: Math.min(duration, w.end), x: w.x, y: w.y, text: w.text, rot: w.rot, style: w.style, animIn: w.animIn, animInDur: w.animInDur, animOut: w.animOut, animOutDur: w.animOutDur, animLoop: w.animLoop, ...(w.read ? { read: w.read } : {}) }))
    : (s.words ?? []).slice(0, 24).map((w): TextSlot => ({
      start: w.start, end: Math.min(duration, w.end), x: clamp(w.x, 0.1, 0.9), y: clamp(w.y, 0.05, 0.95), text: 'Your words', animIn: w.start > 0.1 ? 'pop' : '',
      style: { font: 'Poppins', weight: 800, stroke: 0.06, size: Math.round(clamp(w.h * ratio.h * 0.62, 44, 190)) },
    }));
  let t: Template = {
    v: 1, id, name, ...(s.shots.some((q) => q.read !== undefined) || s.texts?.some((x) => x.read) ? { from: uid('s') } : {}), ratio: ratio.id, duration, bpm: s.bpm, filter: s.look?.filter ?? '', adjust: { ...ZERO_ADJUST, ...s.look?.adjust }, slots, clipCount: 0, filterAmount: s.look?.amount ?? 0.85,
    ...(layers.length ? { layers } : {}), ...(texts.length ? { texts } : {}), ...(s.strokes?.length ? { strokes: s.strokes.map((k) => ({ ...k, end: Math.min(duration, k.end) })).filter((k) => k.end > k.start + 0.05) } : {}), ...(fx.length ? { fx } : {}), ...(frame ? { frame, bg: { type: frame.color ? 'color' : 'blur', color: frame.color ?? '#000000', color2: '#30343c', ...(frame.color || !bars?.dim || bars.dim === 0.72 ? {} : { dim: bars.dim }), ...(frame.color || !bars?.spread ? {} : { soft: softFor(bars.spread) }), ...(frame.color || !bars?.zoom || bars.zoom === 1.1 ? {} : { zoom: bars.zoom }) } as Background } : {}),
    ...(locked ? { beats: s.beats.filter((b) => b < duration + 1) } : {}), ...(s.notes?.length ? { notes: s.notes } : {}), made: Date.now(),
  };
  t.clipCount = numberPlaces(t).count;
  if (locked) {
    // Cuts already close to a beat land on it; everything else moves along, so nothing changes order.
    const from: number[] = [0], to: number[] = [0]; let c = 0;
    for (const q of slots.slice(0, -1)) { c += q.dur; const b = s.beats.reduce((p, x) => (Math.abs(x - c) < Math.abs(p - c) ? x : p), 1e9); if (Math.abs(b - c) < 0.07 && b > to[to.length - 1] + 0.25 && c > from[from.length - 1] + 0.25) { from.push(c); to.push(b); } }
    from.push(duration); to.push(duration);
    const beats = t.beats; t = { ...moveTimes(t, along(from, to)), beats };
  }
  return t;
};

/** Saves the current edit's structure as a template. `tables` holds the colour tables it uses. */
export const templateOf = (p: Project, name: string, id: string, tables: Packed[] = []): Template => {
  const cs = mainTrack(p).clips, first = cs[0], duration = cs.length ? clipEnd(cs[cs.length - 1]) : 0;
  const base = { filter: first?.filter ?? '', filterAmount: first?.filterAmount ?? 1, adjust: { ...(first?.adjust ?? ZERO_ADJUST) } };
  const all = p.tracks.flatMap((t, layer) => (t.hidden ? [] : t.clips.filter((c) => c.start < duration && !c.off).map((c) => ({ c, layer })))), levels = Object.fromEntries(p.tracks.flatMap((t, i) => (t.level === undefined ? [] : [[i, t.level]])));
  const pics = [...new Set(all.map(({ c }) => c.assetId).filter(Boolean))], shared = (c: Clip) => c.kind === 'image' && all.filter((q) => q.c.assetId && q.c.assetId === c.assetId).length > 1;
  const extra = (c: Clip, like?: Partial<Clip>, skip?: (keyof More)[]) => { const more = moreOf(c, like, skip); return more ? { more } : {}; }, moving = (c: Clip) => { const kf = keysOf(c); return Object.keys(kf).length ? { kf } : {}; };
  const slot = (c: Clip, skip?: (keyof More)[]): Slot => ({
    dur: c.dur, trans: c.trans && { ...c.trans }, kf: keysOf(c), effect: c.effect, effectAmount: c.effectAmount, animLoop: c.animLoop, flash: false, curve: c.curve && structuredClone(c.curve), animIn: c.animIn, animOut: c.animOut,
    ...(c.solid ? { solid: c.solid } : {}), ...(c.tones ? { tones: c.tones } : {}), ...(shared(c) ? { pic: pics.indexOf(c.assetId) } : {}), ...extra(c, base, skip),
  });
  const layers = all.filter(({ c }) => (c.kind === 'video' || c.kind === 'image') && !cs.includes(c)).map(({ c, layer }): LayerSlot => {
    const a = p.assets.find((x) => x.id === c.assetId), [w, h] = fitted(c, a?.width || (c.place?.aspect ?? 1) * 100, a?.height || 100, p.width, p.height), s = slot(c, ['x', 'y', 'scale', 'rotation', 'opacity', 'mask']), z = c.scale || 1;
    const by = (k: 'scale' | 'x' | 'y', f: (v: number) => number) => (s.kf[k] ? { [k]: s.kf[k].map((q) => ({ ...q, v: f(q.v) })) } : {});
    return {
      ...s, kf: { ...s.kf, ...by('scale', (v) => v / z), ...by('x', (v) => v - c.x), ...by('y', (v) => v - c.y) }, start: c.start, dur: Math.min(c.dur, duration - c.start), layer,
      box: { x: 0.5 + c.x, y: 0.5 + c.y, w: (w * c.scale) / p.width, h: (h * c.scale) / p.height }, ...(c.rotation ? { rot: c.rotation } : {}), ...(c.opacity < 1 ? { opacity: c.opacity } : {}), ...(c.mask.shape !== 'none' ? { mask: { ...c.mask } } : {}),
    };
  });
  const t: Template = {
    v: 1, id, name, ratio: near(p.width, p.height).id, duration, bpm: 0, ...base, clipCount: cs.length, ...(layers.length ? { layers } : {}),
    slots: cs.map((c, i) => { const gap = c.start - (i ? clipEnd(cs[i - 1]) : 0); return { ...slot(c), ...(p.gaps && gap > 1e-3 ? { gap } : {}) }; }),
    texts: all.filter(({ c }) => c.kind === 'text').map(({ c, layer }) => ({ start: c.start, end: Math.min(duration, clipEnd(c)), x: 0.5 + c.x, y: 0.5 + c.y, text: c.text!.text, style: { ...c.text }, animIn: c.animIn, animOut: c.animOut, animLoop: c.animLoop, layer, ...moving(c), ...extra(c, {}, ['x', 'y']) })),
    fx: all.filter(({ c }) => c.kind === 'fx' && (c.effect || c.filter || c.grade)).map(({ c, layer }) => ({ start: c.start, dur: Math.min(c.dur, duration - c.start), effect: c.effect, amount: c.effectAmount, layer, ...(c.tones ? { tones: c.tones } : {}), ...moving(c), ...extra(c) })),
    bg: p.bg.type === 'image' ? { type: 'color', color: p.bg.color, color2: p.bg.color2 } : { ...p.bg }, fit: first?.fit ?? 'cover', made: Date.now(),
    ...(p.gaps ? { gaps: true } : {}), ...(tables.length ? { tables } : {}), ...(Object.keys(levels).length ? { levels } : {}),
  };
  t.clipCount = numberPlaces(t).count;
  return t;
};

// ---------- filling places ----------

export interface PlaceRow { n: number; dur: number; start: number; ids: string[]; assetId?: string; box: boolean }
/** The places of the template in this project, by number, filled or not. */
export const placesOf = (p: Project): PlaceRow[] => {
  const m = new Map<number, PlaceRow>();
  for (const t of p.tracks) for (const c of t.clips) if (c.place) {
    const r = m.get(c.place.n);
    if (r) { r.ids.push(c.id); r.dur = Math.max(r.dur, c.dur); r.start = Math.min(r.start, c.start); r.assetId ??= c.assetId; } else m.set(c.place.n, { n: c.place.n, dur: c.dur, start: c.start, ids: [c.id], assetId: c.assetId, box: !!c.place.aspect });
  }
  return [...m.values()].sort((a, b) => a.n - b.n);
};
/** Cuts the sides, or top and bottom, off a file so that it has the shape of its place. */
const cropTo = (p: Project, c: Clip, a: Asset) => {
  const aim = c.place?.aim, want = c.place?.aspect ?? (aim ? p.width / p.height : 0); if (!want || !a.width || !a.height) return;
  const has = a.width / a.height, z = aim?.z ?? 1, w = Math.min(1, want / has) / z, h = Math.min(1, has / want) / z, l = (1 - w) * (aim?.x ?? 0.5), t = (1 - h) * (aim?.y ?? 0.5);
  c.crop = { l, r: Math.max(0, 1 - w - l), t, b: Math.max(0, 1 - h - t) };
};
export interface Fit { aim: Aim; wide: boolean; tall: boolean; from: number; last: number; sound: boolean | null }
/** What can still be chosen about the file in a place. wide, tall: there is more of it to the sides, or above and below. from, last: where it starts now and could start at the latest. sound: null when the file has none. */
export const fitOf = (p: Project, n: number): Fit | null => {
  const cs = p.tracks.flatMap((t) => t.clips).filter((c) => c.place?.n === n && c.assetId).sort((a, b) => a.start - b.start), c = cs[0], a = p.assets.find((x) => x.id === c?.assetId); if (!c || !a) return null;
  const aim = c.place!.aim ?? { x: 0.5, y: 0.5, z: 1 }, want = c.place!.aspect ?? p.width / p.height, has = a.width / Math.max(1, a.height), run = cs.filter((q) => q.kind === 'video' && !q.still), end = Math.max(0, ...run.map((q) => q.in + q.span));
  return { aim, wide: has > want * 1.01 || aim.z > 1.01, tall: has < want * 0.99 || aim.z > 1.01, from: run[0]?.in ?? 0, last: run.length ? Math.max(0, (run[0].in + a.duration) - end) : 0, sound: a.kind === 'video' && a.hasAudio ? !c.muted : null };
};
/** Chooses which part of the file is seen in a place, from which moment on, and whether it is heard. The place keeps its length, shape and moves. */
export const adjustPlace = (p: Project, n: number, o: { aim?: Aim; from?: number; sound?: boolean }) => {
  const now = fitOf(p, n); if (!now) return; const by = o.from === undefined ? 0 : clamp(o.from, 0, now.last) - now.from;
  for (const t of p.tracks) for (const c of t.clips) if (c.place?.n === n && c.assetId) {
    if (o.aim) { c.place = { ...c.place, aim: { x: clamp(o.aim.x, 0, 1), y: clamp(o.aim.y, 0, 1), z: clamp(o.aim.z, 1, 4) } }; const a = p.assets.find((x) => x.id === c.assetId); if (a) cropTo(p, c, a); }
    if (by && c.kind === 'video') c.in = Math.max(0, c.in + by);
    if (o.sound !== undefined) c.muted = !o.sound;
  }
};
/** Puts a file into a clip and keeps everything else about the clip: its time, place, look and moves. */
const putFile = (p: Project, c: Clip, a: Asset) => {
  const dur = c.dur, own = clipFromAsset(a);
  // A file used more than once goes on where it was left, so the same moment is not seen twice.
  let from = Math.min(0.2, a.duration / 20);
  for (const t of p.tracks) for (const q of t.clips) if (q !== c && q.assetId === a.id && q.start <= c.start + 1e-6 && !q.still && q.place?.n !== c.place?.n) from = Math.max(from, q.in + q.span);
  Object.assign(c, { kind: own.kind, assetId: a.id, in: 0, span: own.span, speed: 1, curve: null, reverse: false });
  delete c.solid;
  if (c.place?.aim) { c.place = { ...c.place }; delete c.place.aim; c.crop = { l: 0, t: 0, r: 0, b: 0 }; } // another file is looked at afresh
  cropTo(p, c, a);
  if (a.kind !== 'video' || c.still) { if (c.still) { const mate = p.tracks.flatMap((t) => t.clips).find((q) => q !== c && q.place?.n === c.place?.n && q.assetId === a.id && Math.abs(clipEnd(q) - c.start) < 0.02); c.in = mate ? Math.max(0, mate.in + mate.span - 0.04) : 0; c.span = 0; } c.dur = dur; return; }
  if (c.place?.curve) c.curve = structuredClone(c.place.curve);
  let need = dur / stretch(c); // source seconds this place uses
  if (need > a.duration && c.curve) { c.curve = null; need = dur; }
  c.in = from + need <= a.duration + 1e-3 ? from : Math.max(0, Math.min(0.2, (a.duration - need) / 4));
  c.span = Math.min(need, a.duration);
  if (c.span < need) c.speed = clamp(c.span / dur, 0.1, 1);
  retime(c); c.dur = dur;
};
export const fillPlace = (p: Project, n: number, a: Asset) => {
  if (a.kind === 'audio') return;
  const cs = p.tracks.flatMap((t) => t.clips).filter((c) => c.place?.n === n).sort((x, y) => x.start - y.start);
  for (const c of cs) putFile(p, c, a);
};
/** Puts files into the open places in order. Returns how many were used. */
export const fillPlaces = (p: Project, as: Asset[], repeat = false) => {
  const use = as.filter((a) => a.kind !== 'audio'), open = placesOf(p).filter((r) => !r.assetId);
  if (!use.length) return 0;
  open.slice(0, repeat ? undefined : use.length).forEach((r, i) => fillPlace(p, r.n, use[i % use.length]));
  return Math.min(use.length, open.length);
};
export const emptyPlace = (p: Project, n: number) => { for (const t of p.tracks) for (const c of t.clips) if (c.place?.n === n) { const { dur, still } = c; Object.assign(c, { kind: 'image', in: 0, span: 0, speed: 1, curve: null, reverse: false, crop: { l: 0, t: 0, r: 0, b: 0 }, dur, still }); delete c.assetId; } };

/** Lays a template out in the project. Places without a file stay open and show their number. */
export const applyTemplate = (p: Project, was: Template, assets: Asset[], o: { music?: Asset | null; beats?: number[]; bpm?: number; repeat?: boolean; tables?: Map<string, string> } = {}) => {
  if (!was.slots.length) return;
  const t = o.music && o.beats && was.beats ? refit(was, o.beats, o.bpm) : was;
  const r = RATIOS.find((x) => x.id === t.ratio);
  if (r) { p.width = r.w; p.height = r.h; }
  if (t.bg) p.bg = { ...t.bg };
  p.gaps = !!t.gaps;
  for (const a of [...assets, ...(o.music ? [o.music] : [])]) if (!p.assets.some((x) => x.id === a.id)) p.assets.push(a);
  const { of } = numberPlaces(t), W = p.width, H = p.height;
  const clip = (s: Slot, dur: number): Clip => {
    const g = s.look, c = newClip('image', {
      dur, fit: t.fit ?? 'cover', kf: structuredClone(s.kf), trans: s.trans && { ...s.trans }, effect: s.effect, effectAmount: s.effectAmount, animLoop: s.animLoop, animIn: s.animIn ?? '', animOut: s.animOut ?? '', animInDur: s.animInDur ?? 0.5, animOutDur: s.animOutDur ?? 0.5,
      filter: g ? g.filter : t.filter, filterAmount: g ? g.amount ?? 1 : t.filterAmount ?? 1, adjust: g ? { ...ZERO_ADJUST, ...g.adjust } : { ...t.adjust }, muted: true,
      ...(s.tones ? { tones: s.tones } : {}), ...(s.solid ? { solid: s.solid, filter: '', adjust: { ...ZERO_ADJUST } } : { place: { n: of.get(s)!, dur: s.dur, ...(s.curve ? { curve: s.curve } : {}) } }), ...structuredClone(s.more ?? {}),
    });
    for (const k of Object.keys(c.kf) as (keyof Clip['kf'])[]) if (!c.kf[k]?.length) delete c.kf[k];
    if (t.from && s.read !== undefined) c.read = { of: t.from, id: c.id, trans: s.read };
    return c;
  };
  const main = mainTrack(p), F = t.frame;
  /** Puts a clip into its part of the screen. Its moves are steps from there. */
  const seat = (c: Clip, box: Box) => {
    const aspect = (box.w * W) / (box.h * H), s = (box.w * W) / Math.max(W, H * aspect), x = box.x - 0.5, y = box.y - 0.5;
    Object.assign(c, { fit: 'cover', x, y, scale: s }); if (c.place) c.place.aspect = aspect;
    if (c.solid) c.crop = aspect < 1 ? { l: (1 - aspect) / 2, r: (1 - aspect) / 2, t: 0, b: 0 } : { l: 0, r: 0, t: (1 - 1 / aspect) / 2, b: (1 - 1 / aspect) / 2 }; // a plain colour is a square
    if (c.kf.scale) c.kf.scale = c.kf.scale.map((k) => ({ ...k, v: k.v * s }));
    if (c.kf.x) c.kf.x = c.kf.x.map((k) => ({ ...k, v: k.v + x }));
    if (c.kf.y) c.kf.y = c.kf.y.map((k) => ({ ...k, v: k.v + y }));
  };
  let at = 0;
  main.clips = t.slots.flatMap((s0) => {
    // In a window the moves are shares of the window. Round a blurred copy nothing can hide what reaches past the window, so there the picture stands still.
    const s: Slot = F && !s0.solid ? { ...s0, kf: F.color ? { ...s0.kf, ...(s0.kf.x ? { x: s0.kf.x.map((k) => ({ ...k, v: k.v * F.box.w })) } : {}), ...(s0.kf.y ? { y: s0.kf.y.map((k) => ({ ...k, v: k.v * F.box.h })) } : {}) } : {} } : s0; if (s !== s0) of.set(s, of.get(s0)!);
    at += t.gaps ? s.gap ?? 0 : 0;
    if (!s.freeze || s.solid) { const c = clip(s, s.dur); if (F && !s.solid) seat(c, F.box); c.start = at; at += c.dur; return [c]; }
    const a = clip(s, s.dur - s.freeze), b = clip({ ...s, trans: null, kf: {}, animIn: '', read: undefined }, s.freeze); b.still = true; a.animOut = ''; b.place = a.place; if (F) { seat(a, F.box); seat(b, F.box); }
    a.start = at; b.start = at + a.dur; at = clipEnd(b);
    return [a, b];
  });
  p.tracks = p.tracks.filter((k) => k.kind === 'main' || k.kind === 'audio');
  normalize(p);
  const end = projectDuration({ ...p, tracks: [main] });
  // Words and effects that were on layers of their own go back to the same layers.
  const kept = new Map<number, Project['tracks'][number]>();
  const put = (c: Clip, layer?: number) => {
    const k = layer === undefined ? undefined : kept.get(layer), free = !!k && k.kind === (c.kind === 'image' ? 'overlay' : c.kind) && k.clips.every((x) => c.start >= clipEnd(x) - 1e-3 || clipEnd(c) <= x.start + 1e-3);
    if (layer === undefined || (k && !free)) { if (c.kind === 'image') over(p, c); else place(p, c); return; }
    if (k) k.clips.push(c); else { const n = newTrack(c.kind === 'image' ? 'overlay' : c.kind === 'fx' ? 'fx' : 'text'); if (t.levels?.[layer] !== undefined) n.level = t.levels[layer]; n.clips.push(c); p.tracks.push(n); kept.set(layer, n); }
  };
  for (const l of [...(t.layers ?? [])].sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0) || a.start - b.start)) if (l.start < end - 0.02) {
    const c = clip(l, Math.max(1 / 30, Math.min(l.dur, end - l.start)));
    seat(c, l.box); Object.assign(c, { start: l.start, trans: null, rotation: l.rot ?? 0, opacity: l.opacity ?? 1 });
    if (l.mask) c.mask = { ...l.mask }; else if (l.round) c.mask = { ...c.mask, shape: 'rect', x: 0, y: 0, w: 1, h: 1, feather: 0, round: l.round };
    put(c, l.layer);
  }
  // A plain colour is a square as wide as the longer side of the screen, and the hole is measured on that square.
  const side = Math.max(W, H);
  // What moves in the window may reach past it. A plain cover with a hole of the window's size lies over everything but the words.
  if (F?.color && spills(t, F.box)) put(newClip('image', { solid: F.color, start: 0, dur: end, fit: 'cover', mask: { shape: 'rect', x: ((F.box.x - 0.5) * W) / side, y: ((F.box.y - 0.5) * H) / side, w: (F.box.w * W) / side, h: (F.box.h * H) / side, rotation: 0, feather: 0, invert: true } }));
  const old = main.clips.filter((_, i) => t.slots[i]?.flash).map((c): FxSlot => ({ start: c.start, dur: Math.min(0.42, c.dur), effect: 'beatflash', amount: 0.7 })); // templates saved by the first version
  for (const f of [...(t.fx ?? []), ...old]) if (f.start < end - 0.05) put(newClip('fx', { start: f.start, dur: Math.max(1 / 30, Math.min(f.dur, end - f.start)), effect: f.effect, effectAmount: f.amount, kf: { ...structuredClone(f.kf ?? {}), ...(f.keys?.length ? { opacity: f.keys.map((k) => ({ t: k.t, v: k.v, e: 'linear' as const })) } : {}) }, ...(f.tones ? { tones: f.tones } : {}), ...structuredClone(f.more ?? {}) }), f.layer);
  for (const w of t.texts ?? []) if (w.start < end - 0.05) { const c = newClip('text', { start: w.start, dur: Math.max(1 / 15, Math.min(w.end, end) - w.start), x: w.x - 0.5, y: w.y - 0.5, rotation: w.rot ?? 0, text: { ...DEFAULT_TEXT, keep: w.text, ...w.style, text: w.text }, animIn: w.animIn ?? '', animInDur: w.animInDur || 0.5, animOut: w.animOut ?? '', animOutDur: w.animOutDur || 0.5, animLoop: w.animLoop ?? '', kf: structuredClone(w.kf ?? {}), ...structuredClone(w.more ?? {}) }); if (t.from && w.read) c.read = { of: t.from, id: c.id, ...w.read }; put(c, w.layer); }
  for (const k of t.strokes ?? []) if (k.start < end - 0.05) {
    const { sticker, side } = strokeSticker(k, W, H), dur = Math.max(1 / 15, Math.min(k.end, end) - k.start);
    put(newClip('sticker', { sticker, start: k.start, dur, x: k.box.x - 0.5, y: k.box.y - 0.5, scale: side / (Math.min(W, H) * 0.3), animIn: 'draw', animInDur: Math.min(k.draw, dur) }));
  }
  if (o.music) {
    p.tracks = p.tracks.filter((k) => k.kind !== 'audio');
    const m = clipFromAsset(o.music); m.kind = 'audio';
    m.span = Math.min(m.span, end); m.fadeOut = Math.min(0.8, end / 6); retime(m);
    const tr = newTrack('audio'); tr.clips.push(m); p.tracks.push(tr);
  }
  remark(p.tracks.flatMap((k) => (k.kind === 'audio' ? [] : k.clips))); useFiles(p, o.tables ?? new Map());
  normalize(p);
  if (assets.length) fillPlaces(p, assets, o.repeat ?? true);
};
const spills = (t: Template, b: Box) => {
  const side = (x: number, w: number, X: number, W: number) => x - w / 2 < X - W / 2 - 0.01 || x + w / 2 > X + W / 2 + 0.01;
  return t.slots.some((s) => !s.solid && (s.trans || s.animIn || s.animOut || s.animLoop || Object.values(s.kf).some((k) => k?.length)))
    || (t.layers ?? []).some((l) => l.animIn || l.animOut || side(l.box.x, l.box.w, b.x, b.w) || side(l.box.y, l.box.h, b.y, b.h) || Object.values(l.kf).some((k) => k?.length));
};
/** Later layers go above every layer they meet, so a picture that came last is seen. */
const over = (p: Project, c: Clip) => {
  const ts = p.tracks.filter((k) => k.kind === 'overlay' && !k.locked), meets = (k: { clips: Clip[] }) => k.clips.some((q) => q.start < clipEnd(c) - 1e-4 && clipEnd(q) > c.start + 1e-4);
  let i = ts.length; while (i > 0 && !meets(ts[i - 1])) i--;
  if (i < ts.length) ts[i].clips.push(c); else { const n = newTrack('overlay'); n.clips.push(c); p.tracks.push(n); }
};

const cleanFrame = (f?: Frame): { frame?: Frame } => (f?.box && num(f.box.x, 0, 1) && num(f.box.y, 0, 1) && num(f.box.w, 0.05, 1) && num(f.box.h, 0.05, 1) ? { frame: { box: { x: f.box.x, y: f.box.y, w: f.box.w, h: f.box.h }, ...(/^#[0-9a-f]{6}$/i.test(f.color ?? '') ? { color: f.color } : {}) } } : {});
/** Reads a template from a file someone shared. Unknown or broken parts are refused rather than guessed. */
export const readTemplate = (s: string): Template => {
  let t: Template;
  try { t = JSON.parse(s); } catch { throw new Error('This is not a template file.'); }
  if (!t || t.v !== 1 || !Array.isArray(t.slots) || !t.slots.length || t.slots.length > 400 || !t.slots.every((q) => q && num(q.dur, 0.001, 600))) throw new Error('This file does not hold an Epic Cut template.');
  const r: Template = {
    v: 1, id: '', name: String(t.name ?? 'Template').slice(0, 60), ratio: RATIOS.some((r) => r.id === t.ratio) ? t.ratio : '9:16', duration: t.slots.reduce((a, q) => a + q.dur + (t.gaps === true && num(q.gap, 0, 3600) ? q.gap : 0), 0), bpm: num(t.bpm, 0, 400) ? t.bpm : 0,
    filter: String(t.filter ?? ''), filterAmount: num(t.filterAmount, 0, 1) ? t.filterAmount : 1, adjust: { ...ZERO_ADJUST, ...Object.fromEntries(Object.entries(t.adjust ?? {}).filter(([k, v]) => k in ZERO_ADJUST && num(v, -1, 1))) }, clipCount: 0,
    slots: t.slots.map((q) => ({ ...cleanSlot(q), ...(t.gaps === true && num(q.gap, 0, 3600) ? { gap: q.gap } : {}) })),
    ...(cleanFrame(t.frame)),
    ...(cleanStrokes(t.strokes).length ? { strokes: cleanStrokes(t.strokes) } : {}),
    ...(Array.isArray(t.layers) && t.layers.length ? { layers: t.layers.slice(0, 400).filter((l) => l && num(l.dur, 0.01, 600) && num(l.start, 0, 7200) && l.box && num(l.box.x, -2, 3) && num(l.box.y, -2, 3) && num(l.box.w, 0.01, 6) && num(l.box.h, 0.01, 6)).map((l): LayerSlot => ({ ...cleanSlot(l), start: l.start, box: { x: l.box.x, y: l.box.y, w: l.box.w, h: l.box.h }, ...(num(l.layer, 0, 400) ? { layer: l.layer } : {}), ...(num(l.round, 0, 1) ? { round: l.round } : {}), ...(num(l.rot, -360, 360) ? { rot: l.rot } : {}), ...(num(l.opacity, 0, 1) ? { opacity: l.opacity } : {}), ...(l.mask && Object.entries(l.mask).every(([k, v]) => (k === 'shape' ? typeof v === 'string' : k === 'invert' ? typeof v === 'boolean' : Number.isFinite(v))) ? { mask: l.mask } : {}) })) } : {}),
    ...(Array.isArray(t.beats) && t.beats.length < 5000 && t.beats.every((b) => num(b, 0, 7200)) ? { beats: t.beats } : {}),
    texts: (Array.isArray(t.texts) ? t.texts : []).slice(0, 200).filter((w) => w && num(w.start, 0, 7200) && num(w.end, 0, 7200) && num(w.x, -1, 2) && num(w.y, -1, 2)).map((w) => ({ ...w, text: String(w.text ?? '').slice(0, 400), kf: cleanKeys(w.kf), more: cleanMore(w.more), layer: num(w.layer, 0, 400) ? w.layer : undefined })),
    fx: (Array.isArray(t.fx) ? t.fx : []).slice(0, 400).filter((f) => f && num(f.start, 0, 7200) && num(f.dur, 0, 7200) && num(f.amount, 0, 1) && typeof f.effect === 'string' && (!f.keys || (Array.isArray(f.keys) && f.keys.every((k) => k && num(k.t, 0, 7200) && num(k.v, 0, 1)))) && (!f.tones || colours(f.tones))).map((f) => ({ start: f.start, dur: f.dur, effect: f.effect, amount: f.amount, ...(f.keys ? { keys: f.keys } : {}), ...(f.tones ? { tones: f.tones } : {}), kf: cleanKeys(f.kf), more: cleanMore(f.more), layer: num(f.layer, 0, 400) ? f.layer : undefined })),
    ...(t.bg && /^(color|blur|gradient)$/.test(t.bg.type) ? { bg: t.bg } : {}), ...(t.gaps === true ? { gaps: true } : {}), ...(cleanTables(t.tables).length ? { tables: cleanTables(t.tables) } : {}),
    ...(t.levels && typeof t.levels === 'object' ? { levels: Object.fromEntries(Object.entries(t.levels).filter(([k, v]) => /^\d{1,3}$/.test(k) && num(v, 0, 10))) } : {}), fit: t.fit === 'contain' ? 'contain' : 'cover', made: Date.now(),
  };
  r.clipCount = numberPlaces(r).count;
  return r;
};
const num = (v: unknown, a: number, b: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;
const colours = (v: unknown): v is [string, string] => Array.isArray(v) && v.length === 2 && v.every((c) => /^#[0-9a-f]{6}$/i.test(c));
const cleanLook = (g: Grading | undefined): Grading | undefined => (g && typeof g.filter === 'string' ? { filter: g.filter, amount: num(g.amount, 0, 1) ? g.amount : 1, adjust: Object.fromEntries(Object.entries(g.adjust ?? {}).filter(([k, v]) => k in ZERO_ADJUST && num(v, -1, 1))) } : undefined);
const cleanSlot = (q: Slot): Slot => {
  const look = cleanLook(q.look), more = cleanMore(q.more);
  return {
    dur: q.dur, trans: q.trans && typeof q.trans.id === 'string' && num(q.trans.dur, 0.05, 5) ? { id: q.trans.id, dur: q.trans.dur, ...(num(q.trans.blur, 0, 1) ? { blur: q.trans.blur } : {}), ...(num(q.trans.amount, 0, 1) ? { amount: q.trans.amount } : {}), ...(num(q.trans.size, 0.1, 10) ? { size: q.trans.size } : {}), ...(num(q.trans.way, 0, 9) ? { way: q.trans.way } : {}), ...(colours(q.trans.tones) ? { tones: q.trans.tones } : {}) } : null, kf: cleanKeys(q.kf), effect: String(q.effect ?? ''), effectAmount: num(q.effectAmount, 0, 1) ? q.effectAmount : 0.6, animLoop: String(q.animLoop ?? ''), animIn: String(q.animIn ?? ''), animOut: String(q.animOut ?? ''), flash: !!q.flash,
    curve: Array.isArray(q.curve) && q.curve.length > 1 && q.curve.length < 60 && q.curve.every((c) => Array.isArray(c) && num(c[0], 0, 1) && num(c[1], 0.05, 16)) ? q.curve : null,
    ...(num(q.animInDur, 0, 30) ? { animInDur: q.animInDur } : {}), ...(num(q.animOutDur, 0, 30) ? { animOutDur: q.animOutDur } : {}), ...(look ? { look } : {}), ...(more ? { more } : {}), ...(/^#[0-9a-f]{6}$/i.test(q.solid ?? '') ? { solid: q.solid } : {}), ...(colours(q.tones) ? { tones: q.tones } : {}), ...(num(q.freeze, 0, 600) ? { freeze: q.freeze } : {}), ...(num(q.pic, 0, 1e6) ? { pic: q.pic } : {}),
  };
};

/** The style of a named text preset, for the built-in templates. */
export const preset = (id: string): Partial<TextStyle> => TEXT_PRESETS.find((x) => x.id === id)?.style ?? {};
