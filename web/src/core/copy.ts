// "Copy an edit": from the recipe of a finished video and a person's own shots to the same edit on the timeline.
// planOf decides and says what will be done, buildCopy does exactly that. No browser in here. See docs/copy-an-edit.md.
import { EFFECTS, FILTERS, TRANSITIONS } from './catalog.ts';
import { type Asset, type Clip, type Project, ZERO_ADJUST, clamp, clipEnd, mainTrack, newTrack, projectDuration, stretch } from './model.ts';
import { clipFromAsset, normalize, split } from './ops.ts';
import { type Slot, type Study, type Template, along, applyTemplate, fillPlace, moveTimes, numberPlaces, refit } from './template.ts';

export const many = (n: number, one: string, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const list = (v: string[]) => (v.length > 1 ? `${v.slice(0, -1).join(', ')} and ${v[v.length - 1]}` : v[0] ?? '');
const some = (v: string[], n: number) => (v.length > n ? `${v.slice(0, n).join(', ')} and ${v.length - n} more` : list(v));
const tally = (v: string[]) => { const m = new Map<string, number>(); for (const x of v) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map(([x, n]) => (n > 1 ? `${x} × ${n}` : x)); };
const short = (v: number) => `${v < 0.95 ? v.toFixed(2).replace(/0$/, '') : v.toFixed(1).replace(/\.0$/, '')} s`;

// ---------- what is in the video ----------

export type PartId = 'cuts' | 'trans' | 'texts' | 'looks' | 'layers' | 'speed';
export interface Part { id: PartId; name: string; icon: string; lines: string[]; unsure: string[]; count: number }
export const PARTS: PartId[] = ['cuts', 'trans', 'texts', 'looks', 'layers', 'speed'];

const moves = (s: Slot) => Object.values(s.kf).some((k) => k && k.length > 1), graded = (a?: object) => Object.values(a ?? {}).some(Boolean);
/** The breakdown, in words a person who does not edit understands. */
export const partsOf = (t: Template, s?: Study): Part[] => {
  const name = (of: { id: string; name: string }[], id: string) => of.find((x) => x.id === id)?.name ?? id, real = t.slots.filter((q) => !q.solid), layers = t.layers ?? [], texts = t.texts ?? [], strokes = t.strokes ?? [], fx = t.fx ?? [];
  const lens = real.map((q) => q.dur).sort((a, b) => a - b), joins = t.slots.slice(1).filter((q) => q.trans?.id), rush = t.slots.filter((q) => q.animIn || q.animOut).length, notes = s?.notes ?? [], bars = fx.filter((f) => f.effect === 'bars').length;
  const looks = tally([...t.slots.map((q) => q.effect).filter((e) => e !== 'shake'), ...layers.map((q) => q.effect), ...fx.map((f) => f.effect).filter((e) => e !== 'bars')].filter(Boolean).map((e) => name(EFFECTS, e)));
  const colour = FILTERS.find((f) => f.id === t.filter), own = [...t.slots, ...layers].filter((q) => q.look).length;
  const curves = t.slots.filter((q) => q.curve).length, frozen = [...t.slots, ...layers].filter((q) => q.freeze).length, moved = t.slots.filter(moves).length, shaky = t.slots.filter((q) => q.effect === 'shake' || q.animLoop === 'shake').length;
  const about = (re: RegExp) => notes.filter((n) => re.test(n)), T = /transition|over a cut|over \d+ cuts/i, X = /small print|word|text|letter/i, L = /card|colour|look|pattern/i;
  const all: Part[] = [
    { id: 'cuts', name: 'Cuts', icon: 'split', count: t.slots.length, lines: [`${many(real.length, 'shot')} in ${short(t.duration)}`, ...(lens.length > 1 ? [`the shortest ${short(lens[0])}, the longest ${short(lens[lens.length - 1])}`] : [])], unsure: [...((s?.full ?? 0) > (s?.duration ?? 0) + 1 ? ['The video is long. Only the first 3 minutes were looked at.'] : []), ...notes.filter((n) => !T.test(n) && !X.test(n) && !L.test(n))] },
    { id: 'trans', name: 'Transitions', icon: 'transitions', count: joins.length + rush, lines: [...(joins.length ? [some(tally(joins.map((q) => name(TRANSITIONS, q.trans!.id))), 5)] : []), ...(rush ? [`${many(rush, 'shot')} moving or fading in or out`] : []), ...(joins.length + rush ? [] : ['Plain cuts only'])], unsure: about(T) },
    { id: 'texts', name: 'Texts', icon: 'text', count: texts.length, lines: texts.length ? [`${many(texts.length, 'text')} with place, look and movement`, some(texts.slice(0, 60).map((w) => `“${w.text.replace(/\s+/g, ' ').slice(0, 22)}”`), 4)] : ['No texts found'], unsure: [...(s?.texts ?? []).filter((x) => x.note || x.confidence < 0.9).slice(0, 12).map((x) => `“${x.text.replace(/\s+/g, ' ').slice(0, 24)}”: ${x.note ?? 'The words may be wrong.'}`), ...about(X).filter((n) => !T.test(n))] },
    { id: 'looks', name: 'Effects and colours', icon: 'effects', count: looks.length + own + bars + (t.filter || graded(t.adjust) ? 1 : 0) + (t.bg?.type === 'blur' ? 1 : 0), lines: [...(looks.length ? [some(looks, 5)] : []), ...(own ? [`${many(own, 'shot')} with a colour of its own`] : []), ...(bars ? ['bars along the edges'] : []), ...(t.bg?.type === 'blur' ? ['a blurred frame round the picture'] : []), colour ? `colours close to our filter ${colour.name}` : graded(t.adjust) ? 'a light colour change' : 'natural colours'], unsure: about(L).filter((n) => !T.test(n) && !X.test(n)) },
    { id: 'layers', name: 'Pictures and lines on top', icon: 'overlay', count: layers.length + strokes.length, lines: layers.length + strokes.length ? [...(layers.length ? [`${many(layers.length, 'picture')} on top or side by side`] : []), ...(strokes.length ? [`${many(strokes.length, 'drawn line')}`] : [])] : ['Nothing on top'], unsure: [] },
    { id: 'speed', name: 'Speed and movement', icon: 'speed', count: curves + frozen + moved + shaky, lines: curves + frozen + moved + shaky ? [list([...(curves ? [many(curves, 'speed change')] : []), ...(frozen ? [many(frozen, 'frozen picture')] : []), ...(moved ? [`${many(moved, 'shot')} with a zoom or pan`] : []), ...(shaky ? [many(shaky, 'shaky shot')] : [])])] : ['Everything at its normal speed'], unsure: [] },
  ];
  return all;
};
/** The recipe with only the parts that were chosen. Without `cuts` the lengths of the shots decide, see wholeShots. */
export const only = (t: Template, on: ReadonlySet<PartId>): Template => {
  const q = structuredClone(t), each = [...q.slots, ...(q.layers ?? [])];
  if (!on.has('trans')) for (const s of q.slots) { s.trans = null; delete s.animIn; delete s.animOut; }
  if (!on.has('texts')) delete q.texts;
  if (!on.has('looks')) { q.filter = ''; q.adjust = { ...ZERO_ADJUST }; q.fit = 'cover'; delete q.fx; delete q.bg; delete q.tables; for (const s of each) { if (s.effect !== 'shake') s.effect = ''; delete s.look; delete s.tones; if (s.more) { const { x, y, scale, rotation, opacity } = s.more; s.more = JSON.parse(JSON.stringify({ x, y, scale, rotation, opacity })); } } }
  if (!on.has('layers')) { delete q.layers; delete q.strokes; }
  if (!on.has('speed')) for (const s of each) { s.curve = null; delete s.freeze; s.animLoop = ''; if (s.effect === 'shake') s.effect = ''; if (!(q.layers as Slot[] | undefined)?.includes(s)) s.kf = {}; }
  q.clipCount = numberPlaces(q).count;
  return q;
};
/** Without the cuts of the video: every shot plays once, whole, and the looks and transitions are taken in turn. */
export const wholeShots = (t: Template, shots: Shot[]): Template => {
  const from = t.slots.filter((s) => !s.solid); if (!from.length || !shots.length) return t;
  const slots = shots.map((a, i): Slot => { const s = structuredClone(from[i % from.length]), dur = Math.max(0.5, a.dur || 3); delete s.pic; delete s.freeze; delete s.gap; s.curve = null; s.kf = Object.fromEntries(Object.entries(s.kf).map(([k, v]) => [k, v?.map((p) => ({ ...p, t: (p.t * dur) / s.dur }))])); return { ...s, dur, trans: i ? s.trans ?? null : null }; });
  const q: Template = { ...t, slots, duration: slots.reduce((a, s) => a + s.dur, 0) }; delete q.beats; delete q.gaps; q.clipCount = numberPlaces(q).count; return q;
};
/** Moves the cuts to the beats of the person's song. A recipe that sat on beats keeps its rhythm; otherwise each cut goes to the nearest beat. */
export const toBeats = (t: Template, beats: number[], bpm = 0): Template => {
  if (beats.length < 4) return t; if (t.beats && t.beats.length > 3) return refit(t, beats, bpm);
  const from = [0], to = [0]; let at = 0;
  for (const s of t.slots.slice(0, -1)) { at += (t.gaps ? s.gap ?? 0 : 0) + s.dur; const b = beats.filter((x) => x > to[to.length - 1] + 0.15).reduce((p, x) => (Math.abs(x - at) < Math.abs(p - at) ? x : p), 1e9); if (Math.abs(b - at) < 0.6 && at > from[from.length - 1] + 0.05) { from.push(at); to.push(b); } }
  return { ...moveTimes(t, along(from, to)), bpm };
};

// ---------- places ----------

/** What was noticed in the shot that stood in a place. */
export interface Seen { people: number }
export interface Need { n: number; start: number; dur: number; use: number; box: boolean; people: boolean; say: string[] }
/** The places to fill, in order, each with what kind of shot stood there. Only what was really seen is said. */
export const needsOf = (t: Template, s?: Study, seen?: (Seen | null)[]): Need[] => {
  const { of } = numberPlaces(t), out = new Map<number, Need>(); let at = 0;
  const take = (q: Slot, i: number, start: number, layer: boolean) => {
    const n = of.get(q); if (!n) return;
    const dur = q.dur - (q.freeze ?? 0), use = q.curve ? dur / stretch({ curve: q.curve } as Clip) : dur, had = out.get(n);
    if (had) { had.dur = Math.max(had.dur, dur); had.use = Math.max(had.use, use); had.start = Math.min(had.start, start); return; }
    const w = (layer ? s?.layers : s?.shots)?.[i], p = seen?.[layer ? (s?.shots.length ?? 0) + i : i], say: string[] = [];
    if (w && !layer) say.push(w.still ? 'A photo or a quiet shot' : w.shaky ? 'A shot filmed by hand' : 'A moving shot');
    if (layer) say.push('Shown small');
    if (p) say.push(p.people > 0.3 ? 'a person, close' : p.people > 0.03 ? 'a person, further away' : p.people < 0.004 ? 'no person in it' : ''); 
    out.set(n, { n, start, dur, use, box: layer, people: !!p && p.people > 0.03, say: say.filter(Boolean) });
  };
  t.slots.forEach((q, i) => { at += t.gaps ? q.gap ?? 0 : 0; take(q, i, at, false); at += q.dur; });
  t.layers?.forEach((q, i) => take(q, i, q.start, true));
  return [...out.values()].sort((a, b) => a.n - b.n);
};

// ---------- the plan ----------

/** Moments of a shot, about two a second: how sharp, how much moves, how light, how much of it is people. */
export interface Marks { t: number[]; sharp: number[]; motion: number[]; luma: number[]; people: number[] }
export interface Shot { id: string; name: string; dur: number; marks?: Marks }
/** One place filled. `use` is what is taken from the file, `hold` how long the last picture stands still at the end. */
export interface Fill { n: number; shot: string; from: number; use: number; speed: number; hold: number; again: number }
export interface Plan { fills: Fill[]; left: string[]; notes: string[] }
/** What the person decided: the shot of a place, and where in the shot it starts. */
export interface Choices { put?: Record<number, string>; from?: Record<number, number> }
export const SLOWEST = 0.8; // a shot is slowed down no further than this, the rest is held

const share = (a: number, b: number, c: number, d: number) => Math.max(0, Math.min(b, d) - Math.max(a, c));
/** Where a part of `use` seconds is best taken: sharp, light, not rushing, with people when they are wanted, and not seen before. */
export const bestPart = (a: Shot, use: number, taken: [number, number][] = [], people = false): number => {
  const room = a.dur - use; if (!(room > 0.02)) return 0;
  const lead = Math.min(0.4, room / 2), want = clamp(a.dur * 0.2, lead, Math.max(lead, room)), m = a.marks, top = (v: number[]) => Math.max(1e-6, [...v].sort((x, y) => x - y)[Math.floor(v.length * 0.9)] ?? 1);
  const S = m ? top(m.sharp) : 1, M = m ? top(m.motion) : 1, step = Math.max(0.1, room / 80); let best = want, high = -1e9;
  for (let at = lead; at <= room + 1e-6; at += step) {
    let v = 0, k = 0;
    if (m) for (let i = 0; i < m.t.length; i++) if (m.t[i] >= at - 0.25 && m.t[i] <= at + use + 0.25) { k++; v += 0.4 * Math.min(1, m.sharp[i] / S) + 0.25 * (1 - Math.min(1, m.motion[i] / M)) - (m.luma[i] < 0.1 || m.luma[i] > 0.95 ? 0.5 : 0) + (people ? 0.5 * Math.min(1, m.people[i] * 4) : 0); }
    const score = (k ? v / k : 0) - (1.5 * taken.reduce((s, [x, y]) => s + share(at, at + use, x, y), 0)) / use - 0.1 * Math.abs(at - want) / Math.max(1, a.dur);
    if (score > high + 1e-9) { high = score; best = at; }
  }
  return +best.toFixed(3);
};
export const planOf = (needs: Need[], shots: Shot[], o: Choices = {}): Plan => {
  if (!shots.length) return { fills: [], left: [], notes: [] };
  const by = new Map(shots.map((a) => [a.id, a])), put = new Map(Object.entries(o.put ?? {}).filter(([, id]) => by.has(id)).map(([n, id]) => [+n, id])), pinned = new Set(needs.map((q) => put.get(q.n)).filter(Boolean));
  const fresh = shots.filter((a) => !pinned.has(a.id)), who: string[] = []; let turn = 0;
  needs.forEach((q, i) => {
    let id = put.get(q.n) ?? fresh.shift()?.id;
    // Out of shots: they come round again, never the same one twice in a row when there is a choice.
    if (!id) { const next = put.get(needs[i + 1]?.n ?? -1); for (let k = 0; k < shots.length; k++) { id = shots[turn++ % shots.length].id; if (id !== who[i - 1] && id !== next) break; } }
    who.push(id!);
  });
  const taken = new Map<string, [number, number][]>(), fills: Fill[] = [];
  // Parts the person chose are kept free first, so that no other place takes the same ones.
  needs.forEach((q, i) => { const f = o.from?.[q.n]; if (f !== undefined) taken.set(who[i], [...(taken.get(who[i]) ?? []), [f, f + q.use]]); });
  needs.forEach((q, i) => {
    const a = by.get(who[i])!, again = who.slice(0, i).filter((x) => x === a.id).length, rate = q.dur / Math.max(1e-6, q.use); // seconds on the timeline for one of the file
    if (!a.dur) { fills.push({ n: q.n, shot: a.id, from: 0, use: 0, speed: 1, hold: 0, again }); return; }
    const mine = taken.get(a.id) ?? [], own = o.from?.[q.n], have = a.dur, speed = have + 1e-3 >= q.use ? 1 : Math.max(SLOWEST, have / q.use), use = Math.min(q.use * speed, have), hold = Math.max(0, q.dur - (use * rate) / speed);
    const from = clamp(own ?? bestPart(a, use, mine, q.people), 0, Math.max(0, have - use));
    if (own === undefined) taken.set(a.id, [...mine, [from, from + use]]);
    fills.push({ n: q.n, shot: a.id, from, use, speed, hold: hold > 0.034 ? hold : 0, again });
  });
  const used = new Set(who), left = shots.filter((a) => !used.has(a.id)), notes: string[] = [], names = (v: Fill[]) => `${v.length === 1 ? 'Place' : 'Places'} ${some(v.map((f) => String(f.n)), 6)}`;
  const twice = fills.filter((f) => f.again), slow = fills.filter((f) => f.speed < 0.995 && !f.hold), held = fills.filter((f) => f.hold);
  if (twice.length) notes.push(`There are ${needs.length} places and ${many(shots.length, 'shot')}, so some come again${twice.some((f) => by.get(f.shot)!.dur) ? ', where possible with another part' : ''}. Add more for a livelier edit.`);
  if (slow.length) notes.push(`${names(slow)}: the shot is a little short, so it runs slightly slower.`);
  if (held.length) notes.push(`${names(held)}: the shot is too short, so its last picture stands still at the end, up to ${short(Math.max(...held.map((f) => f.hold)))}.`);
  if (left.length) notes.push(`Left out for now: ${some(left.map((a) => a.name), 4)}. ${left.length === 1 ? 'It stays' : 'They stay'} in Media.`);
  return { fills, left: left.map((a) => a.id), notes };
};
/** Puts the shots of two places in each other's place. */
export const swap = (plan: Plan, o: Choices, a: number, b: number): Choices => {
  const of = (n: number) => plan.fills.find((f) => f.n === n)?.shot, x = of(a), y = of(b); if (!x || !y || a === b) return o;
  const from = { ...o.from }; delete from[a]; delete from[b]; // another length needs another part
  return { put: { ...Object.fromEntries(plan.fills.map((f) => [f.n, f.shot])), ...o.put, [a]: y, [b]: x }, from };
};

// ---------- building ----------

const seat = (p: Project, c: Clip, f: Fill) => {
  if (c.kind !== 'video' || c.still) return;
  const shape = c.place?.curve ?? null, end = p.assets.find((a) => a.id === c.assetId)!.duration, dur = c.dur;
  c.curve = shape && shape.map(([x, v]): [number, number] => [x, v * f.speed]); c.speed = shape ? 1 : f.speed;
  // Two showings of the same place may differ in length: each takes what it needs from the same moment on.
  const per = stretch(c), use = Math.min(dur / per, end - f.from), hold = dur - use * per;
  c.in = f.from; c.span = use;
  if (hold <= 0.034) return;
  c.still = true; const id = split(p, c.id, c.start + dur - hold); c.still = false; // cut like a picture, so the moves run on through both halves
  if (!id) return;
  for (const t of p.tracks) for (const b of t.clips) if (b.id === id) Object.assign(b, { still: true, in: Math.max(f.from, f.from + use - 0.04), span: 0, speed: 1, curve: null });
};
export interface Voices { sounds: Asset[]; keep: boolean } // keep: the sound of the person's own shots
/** Lays the edit out with the shots of the plan. Replaces what is on the timeline; the caller makes it one step to undo. */
export const buildCopy = (p: Project, t: Template, plan: Plan, o: Partial<Voices> & { tables?: Map<string, string> } = {}) => {
  p.tracks = p.tracks.filter((k) => k.kind !== 'audio');
  applyTemplate(p, t, [], { tables: o.tables });
  for (const f of plan.fills) {
    const a = p.assets.find((x) => x.id === f.shot); if (!a) continue;
    fillPlace(p, f.n, a);
    for (const c of p.tracks.flatMap((k) => k.clips.filter((x) => x.place?.n === f.n && x.assetId === a.id && !x.still))) { seat(p, c, f); if (o.keep && a.hasAudio) c.muted = false; }
    // A frozen end that belongs to the edit goes on from the last picture of its shot.
    for (const k of p.tracks) k.clips.forEach((c, i) => { const b = k.clips[i - 1]; if (c.still && c.place?.n === f.n && b?.place?.n === f.n && Math.abs(clipEnd(b) - c.start) < 0.03) c.in = b.still ? b.in : Math.max(0, b.in + b.span - 0.04); });
  }
  const end = projectDuration({ ...p, tracks: [mainTrack(p)] });
  for (const a of o.sounds ?? []) {
    const c = clipFromAsset(a), k = newTrack('audio'); c.start = 0; c.span = Math.min(c.span, end); c.dur = c.span;
    if (c.dur >= end - 0.02 && a.duration > end + 0.2) c.fadeOut = Math.min(0.8, end / 4);
    k.clips.push(c); p.tracks.push(k);
  }
  normalize(p); p.template = t;
};
