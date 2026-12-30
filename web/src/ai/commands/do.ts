// Carries out one order on a project. Plain changes only, so it runs in tests without a browser. What needs the engine,
// a model or the screen (captions, music, following, export) is in ui/type/run.ts.
// Every case returns what was done in plain words, or throws `No` with the reason and what to try instead.
import { voiceOf } from '../../core/voices.ts';
import { type Adjust, type Clip, type Key, type KfProp, type Project, RATIOS, ZERO_ADJUST, assetOf, baseOf, clamp, clipEnd, findClip, isTimed, mainTrack, newClip, retime, DEFAULT_TEXT, bareLook } from '../../core/model.ts';
import { ANIM_IN, ANIM_LOOP, EFFECTS, FILTERS, HAS_KANNADA, SPEED_CURVES, TEXT_PRESETS, TRANSITIONS, TRANS_SETS } from '../../core/catalog.ts';
import { fitted } from '../../core/geometry.ts';
import { duck, speech, voices } from '../../core/duck.ts';
import { pasteLook } from '../../core/look.ts';
import { setKey } from '../../core/keys.ts';
import * as groups from '../../core/groups.ts';
import * as ops from '../../core/ops.ts';
import { quietLevel, quiet } from './listen.ts';
import { across, cutOut } from './cuts.ts';
import { type Env, No, audible, count, isMusic, length, moment, ofKind, pick, say, span, where } from './pick.ts';
import type { Kind, Mood, Op, Place, Side, Span, Which } from './plan.ts';
import { LIKES_CUT, needOf } from '../../core/wear.ts';

export interface Done { say: string; sel?: string[] }
const pic = (c: Clip) => c.kind === 'video' || c.kind === 'image', seen = (c: Clip) => c.kind !== 'audio';
const nameIn = (l: { id: string; name: string }[], id: string) => l.find((x) => x.id === id)?.name ?? id, low = (s: string) => s[0].toLowerCase() + s.slice(1), pc = (v: number) => `${Math.round(v * 100)}%`;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** What a finished look is made of. Strength works on all of it. */
const MOODS: Record<Mood, { filter?: string; amount?: number; adjust?: Partial<Adjust>; effect?: [string, number] }> = {
  cinematic: { filter: 'tealfire', amount: 0.65, adjust: { contrast: 0.08, vignette: 0.15 } }, vintage: { filter: 'film90', amount: 0.9, adjust: { grain: 0.25, vignette: 0.25 } }, oldfilm: { effect: ['oldfilm', 0.7], adjust: { saturation: -1 } },
  vhs: { filter: 'cassette', amount: 0.6, effect: ['tape', 0.6] }, horror: { filter: 'thriller', amount: 0.9, adjust: { exposure: -0.2, saturation: -0.25, vignette: 0.5 } }, romantic: { filter: 'rosewater', amount: 0.8, effect: ['glow', 0.3] },
  dreamy: { filter: 'powder', amount: 0.5, effect: ['dream', 0.5] }, sunset: { filter: 'golden', amount: 1, adjust: { temp: 0.1 } }, noir: { filter: 'noir', amount: 1, adjust: { vignette: 0.3 } }, moody: { filter: 'slate', amount: 0.8, adjust: { exposure: -0.12, contrast: 0.12 } },
  clean: { filter: 'clean', amount: 1 }, cold: { filter: 'ice', amount: 0.8, adjust: { temp: -0.12 } }, neon: { filter: 'neonrain', amount: 1, adjust: { saturation: 0.1 } }, vivid: { adjust: { saturation: 0.3, contrast: 0.12 } }, summer: { filter: 'mango', amount: 0.8, adjust: { exposure: 0.06 } },
  soft: { filter: 'linen', amount: 0.8, adjust: { fade: 0.1 } }, sad: { filter: 'overcast', amount: 0.9, adjust: { saturation: -0.2 } }, glitchy: { effect: ['glitch', 0.5] }, night: { filter: 'nightdrive', amount: 0.5, adjust: { exposure: -0.35, temp: -0.3, vignette: 0.2 } },
};
const RANGE = { fade: [0, 1], vignette: [0, 1], sharpen: [0, 1], grain: [0, 1] } as Partial<Record<keyof Adjust, [number, number]>>;
const WORD: Record<keyof Adjust, [string, string]> = { bright: ['brighter', 'darker'], whites: ['brighter whites', 'softer whites'], blacks: ['softer blacks', 'deeper blacks'], brilliance: ['more brilliance', 'less brilliance'], clarity: ['more clarity', 'less clarity'], exposure: ['brighter', 'darker'], contrast: ['more contrast', 'less contrast'], saturation: ['stronger colours', 'weaker colours'], temp: ['warmer', 'cooler'], tint: ['more pink', 'greener'], highlights: ['brighter highlights', 'darker highlights'], shadows: ['brighter shadows', 'darker shadows'], fade: ['more faded', 'less faded'], vignette: ['darker edges', 'lighter edges'], sharpen: ['sharper', 'softer'], grain: ['more grain', 'less grain'] };

/** Middle of a place on the canvas for something of a size, both as parts of the canvas. */
const spot = (pl: Place, w: number, h: number): [number, number] => {
  const x = Math.max(0, 0.5 - w / 2 - 0.05), y = Math.max(0, 0.5 - h / 2 - 0.07), l = /left/.test(pl), r = /right/.test(pl), t = /top/.test(pl), b = /bottom/.test(pl);
  return [r3(l ? -x : r ? x : 0), r3(t ? -y : b ? y : 0)];
};
/** Rough size on the canvas. Texts are measured by their letters: only the place depends on it. */
const sizeOf = (p: Project, c: Clip): [number, number] => {
  if (c.kind === 'sticker') { const s = Math.min(p.width, p.height) * 0.3 * c.scale; return [s / p.width, s / p.height]; }
  if (c.kind === 'text') { const ls = c.text!.text.split('\n'), w = Math.min(0.9, (Math.max(...ls.map((l) => [...l].length)) * c.text!.size * 0.55 * c.scale) / p.width), rows = Math.max(ls.length, Math.ceil((Math.max(...ls.map((l) => [...l].length)) * c.text!.size * 0.55 * c.scale) / (p.width * 0.9))); return [w, (rows * c.text!.size * c.text!.lineHeight * c.scale) / p.height]; }
  const a = assetOf(p, c); if (!a) return [1, 1]; const [w, h] = fitted(c, a.width || 16, a.height || 9, p.width, p.height); return [(w * c.scale) / p.width, (h * c.scale) / p.height];
};
const put = (p: Project, c: Clip, pl: Place) => { const [w, h] = sizeOf(p, c); [c.x, c.y] = spot(pl, w, h); delete c.kf.x; delete c.kf.y; };
/** A value that may have keys: all of them change together. */
const scaleProp = (c: Clip, k: KfProp, f: (v: number) => number) => { if (c.kf[k]?.length) for (const q of c.kf[k]!) q.v = f(q.v); (c as unknown as Record<string, number>)[k] = f(baseOf(c, k)); };
const setEffect = (c: Clip, id: string, amount: number) => { if (c.effect !== id) { delete c.effectSpeed; delete c.effectSize; delete c.effectWay; delete c.effectLabel; delete c.tones; } c.effect = id; c.effectAmount = clamp(amount, 0, 1); delete c.kf.effectAmount; };
/** Splits main clips at the ends of a stretch, so that only the pieces inside are changed. */
const pieces = (p: Project, cs: Clip[], a: number, b: number): Clip[] => {
  const out: Clip[] = [];
  for (const c of cs) { if (clipEnd(c) <= a + 0.03 || c.start >= b - 0.03) continue; let id = c.id; if (b < clipEnd(c) - 0.03) ops.split(p, id, b); if (a > c.start + 0.03) id = ops.split(p, id, a) ?? id; const f = findClip(p, id); if (f) out.push(f.clip); }
  if (!out.length) throw new No('There is no clip in that stretch.');
  return out;
};
/** A short sound or song that ran to the end of the video still ends with it. */
export const endTogether = (p: Project, was: number) => {
  const now = length(p); if (now > was - 0.05 || !mainTrack(p).clips.length) return;
  for (const t of p.tracks) if (t.kind === 'audio' && !t.locked) t.clips = t.clips.filter((c) => {
    if (!isMusic(p, c) || clipEnd(c) > was + 0.3 || clipEnd(c) <= now + 0.05) return true;
    if (c.start >= now - 0.3) return false;
    if (!c.curve) { c.span *= (now - c.start) / c.dur; retime(c); } c.fadeOut = Math.max(c.fadeOut, Math.min(0.6, c.dur / 2)); return true;
  });
};
const from: Record<Side, ['x' | 'y', number]> = { left: ['x', -1], right: ['x', 1], top: ['y', -1], bottom: ['y', 1] };
const keysOver = (c: Clip, k: KfProp, a: number, b: number, e: Key['e'] = 'ease') => { c.kf[k] = [{ t: 0, v: r3(a), e }, { t: c.dur, v: r3(b), e }]; };
const only = (cs: Clip[], what: string, near: string[] = []): Clip[] => { if (!cs.length) throw new No(what, near); return cs; };

type Handler = { [K in Op['do']]?: (p: Project, o: Extract<Op, { do: K }>, e: Env, part?: Span) => Done | string };
const targets = (p: Project, on: Which, e: Env, part: Span | undefined, fits: (c: Clip) => boolean, it: 'one' | 'all' = 'all'): Clip[] => {
  const cs = pick(p, on, e, part ? 'all' : it, fits); if (!part) return cs;
  const [a, b] = span(p, part, e); return pieces(p, cs, a, b);
};
const during = (p: Project, part: Span | undefined, e: Env) => { if (!part) return ''; const [a, b] = span(p, part, e); return ` from ${say(a)} to ${say(b)}`; };
const NOPIC = 'Choose a video or a photo for this.', NOSOUND = 'This clip has no sound.', NOTIME = 'Only video and sound can change speed.';

export const HANDLERS: Handler = {
  // ---------- cutting ----------
  reduceNoise: (p, o, e) => {
    let n = 0; const fits = (c: Clip) => isTimed(c) && audible(p, c) && !c.muted && !isMusic(p, c), cs = only(pick(p, o.on, e, 'all', fits), NOSOUND);
    for (const c of cs) {
      const v = e.peaks(c.assetId!); if (!v?.length) throw new No('Still listening to the sound. Try again in a moment.');
      const gaps = quiet(v, c.in, c.in + c.span, quietLevel(v, c.in, c.in + c.span), 0.3).map(([a, b]): [number, number] => { const k = c.dur / c.span, x = c.start + (c.reverse ? c.in + c.span - b : a - c.in) * k; return [x + 0.12, x + (b - a) * k - 0.12]; }).filter(([a, b]) => b - a > 0.1);
      if (gaps.length && !c.curve && !c.kf.volume?.length) n += duck(p, c.id, gaps, 0.08);
    }
    if (!n) throw new No('No pauses with noise in them were found here.', ['cut the noisy parts', 'cut the silent parts']);
    return `Turned the noise down in ${count(n, 'pause')}. Noise under the voice itself stays`;
  },
  split: (p, o, e) => {
    const cs = pick(p, o.on, e, 'one'); let n = 0; const one = cs[0]; if (!one) throw new No('Add a video first.', ['open media']);
    const cut = (t: number, pool: Clip[]) => { const id = pool.find((c) => { const q = findClip(p, c.id)?.clip; return q && t > q.start + 0.03 && t < clipEnd(q) - 0.03; })?.id; if (id && ops.split(p, id, t)) { n++; return true; } return false; };
    if (o.every) { for (const c of o.on.who === 'it' || o.on.who === 'all' ? [...mainTrack(p).clips] : cs) { const at: number[] = []; for (let t = c.start + o.every; t < clipEnd(c) - 0.05 && at.length < 400; t += o.every) at.push(t); n += ops.splitAt(p, c.id, at); } }
    else if (o.parts) for (const c of cs) n += ops.splitAt(p, c.id, Array.from({ length: o.parts - 1 }, (_, i) => c.start + (c.dur * (i + 1)) / o.parts!));
    else {
      const own = o.on.who === 'nth' || (o.on.who === 'this' && cs.length === 1);
      for (const a of [...(o.at ?? ['head' as const])].map((x) => { const t = moment(p, x, e); return own && typeof x === 'number' && (t <= one.start || t >= clipEnd(one)) && x < one.dur ? one.start + x : x === 'middle' && own ? one.start + one.dur / 2 : t; }).sort((x, y) => y - x)) if (!cut(a, own || o.on.kind ? cs : e.sel.length && cs.some((c) => a > c.start && a < clipEnd(c)) ? cs : mainTrack(p).clips)) cut(a, mainTrack(p).clips);
    }
    if (!n) throw new No('There is nothing to split at that place. Move the playhead over a clip, or name a time inside the video.', ['split into 2 equal parts']);
    return n === 1 ? 'Split in two' : `Made ${count(n, 'cut')}`;
  },
  delete: (p, o, e) => {
    const was = length(p);
    if (o.span) {
      const [a, b] = span(p, o.span, e), kinds = o.on.kind && o.on.kind !== 'clip' && o.on.kind !== 'video' ? pick(p, o.on, e, 'all') : o.on.who === 'nth' || (o.on.who === 'this' && e.sel.length) ? pick(p, o.on, e) : mainTrack(p).clips;
      const own = kinds.length === 1 && o.on.who !== 'all' && (b <= kinds[0].start || a >= clipEnd(kinds[0]) || o.on.who === 'nth'), s = own ? kinds[0].start : 0, back = typeof o.span.from === 'object' && own ? [clipEnd(kinds[0]) - o.span.from.back, clipEnd(kinds[0])] : null;
      const n = cutOut(p, back ? across(p, back[0], back[1], kinds) : across(p, a + s, b + s, kinds)); if (n < 0.03) throw new No('There is nothing there to cut.'); endTogether(p, was);
      return mainTrack(p).clips.length ? `Cut ${say(n)}. The video is now ${say(length(p))} long` : `Cut ${say(n)}`;
    }
    const cs = only(pick(p, o.on, e), 'There is nothing here to delete.', ['open media']), k = o.on.kind, name = cs.length === 1 ? (k === 'text' || cs[0].kind === 'text' ? `“${cs[0].text!.text.split('\n')[0].slice(0, 24)}”` : where(p, cs).replace(/^ on /, '') || 'the clip') : count(cs.length, k && k !== 'clip' ? k : 'clip');
    ops.remove(p, cs.map((c) => c.id)); ops.normalize(p); endTogether(p, was); return `Deleted ${name}`;
  },
  keep: (p, o, e) => {
    const was = length(p), main = mainTrack(p);
    if (o.span) { const own = o.on.who === 'nth' || (o.on.who === 'this' && e.sel.length > 0), c = own ? pick(p, o.on, e)[0] : null, [a, b] = span(p, o.span, e), s = c?.start ?? 0, end = c ? clipEnd(c) : was, pool = c ? [c] : main.clips; cutOut(p, [...across(p, s, Math.min(end, s + a), pool), ...across(p, s + b, end, pool)]); endTogether(p, was); return `Kept ${say(a)} to ${say(b)}. The video is now ${say(length(p))} long`; }
    const cs = pick(p, o.on, e), gone = main.clips.filter((c) => !cs.includes(c)); if (!gone.length || !cs.some((c) => main.clips.includes(c))) throw new No('That is already the only clip.');
    ops.remove(p, gone.map((c) => c.id)); ops.normalize(p); endTogether(p, was); return `Kept ${count(cs.length, 'clip')}, deleted ${gone.length}`;
  },
  trim: (p, o, e) => {
    const was = length(p), main = mainTrack(p).clips, all = o.on.who === 'it' && !o.on.kind && !e.sel.length, c = all ? (o.edge === 'start' ? main[0] : main.at(-1)) : pick(p, o.on, e)[0]; if (!c) throw new No('Add a video first.', ['open media']);
    const t = o.at !== undefined ? moment(p, o.at, e) : 0, by = o.by ?? (o.edge === 'start' ? t - c.start : clipEnd(c) - t);
    if (all) { if (by >= was - 0.1) throw new No(`The video is only ${say(was)} long.`); cutOut(p, o.edge === 'start' ? across(p, 0, by) : across(p, was - by, was)); }
    else { if (by >= c.dur - 0.05) throw new No(`That clip is only ${say(c.dur)} long.`); if (mainTrack(p).clips.includes(c)) cutOut(p, [o.edge === 'start' ? { id: c.id, a: c.start, b: c.start + by } : { id: c.id, a: clipEnd(c) - by, b: clipEnd(c) }]); else ops.trim(p, c.id, o.edge === 'start' ? 'l' : 'r', o.edge === 'start' ? by : -by); }
    endTogether(p, was); return `Took ${say(by)} off the ${o.edge}`;
  },
  length: (p, o, e) => {
    const was = length(p), cs = pick(p, o.on, e); let n = 0;
    for (const c of cs) { ops.trim(p, c.id, 'r', o.seconds - c.dur); ops.normalize(p); const q = findClip(p, c.id)?.clip; if (q && q.dur < o.seconds - 0.05 && isTimed(q)) ops.setSpeed(p, q.id, q.speed * (q.dur / o.seconds)); n++; }
    only(cs, 'There is nothing to change here.'); ops.normalize(p); endTogether(p, was); return `Set ${count(n, 'clip')} to ${say(o.seconds)}`;
  },
  move: (p, o, e) => {
    const cs = pick(p, o.on, e), c = cs[0], main = mainTrack(p).clips; if (!c) throw new No('Choose a clip to move.');
    if (!main.includes(c)) { const to = typeof o.to === 'object' && 'at' in o.to ? moment(p, o.to.at, e) : o.to === 'start' ? 0 : o.to === 'end' ? Math.max(0, length(p) - c.dur) : o.to === 'earlier' ? Math.max(0, c.start - 1) : o.to === 'later' ? c.start + 1 : 0; for (const q of cs) ops.move(p, q.id, Math.max(0, to + q.start - c.start)); return { say: `Moved it to ${say(Math.max(0, to))}`, sel: [c.id] }; }
    const i = main.indexOf(c), n = main.length, fix = (x: number) => (x < 0 ? n + x : x); if (n < 2) throw new No('There is only one clip.');
    let to = o.to === 'start' ? 0 : o.to === 'end' ? n : o.to === 'earlier' ? i - 1 : o.to === 'later' ? i + 2 : typeof o.to === 'object' && 'before' in o.to && o.to.before !== undefined ? fix(o.to.before) : typeof o.to === 'object' && 'after' in o.to && o.to.after !== undefined ? fix(o.to.after) + 1 : typeof o.to === 'object' && 'at' in o.to ? main.filter((q) => q.start + q.dur / 2 < moment(p, (o.to as { at: never }).at, e)).length : i;
    if (to < 0 || to > n) throw new No(to < 0 ? 'It is already the first clip.' : 'There is no such place.'); main.splice(i, 1); if (to > i) to--; if (to === i) { main.splice(i, 0, c); throw new No('It is already there.'); } main.splice(to, 0, c);
    if (p.gaps) { let t = 0; for (const q of main) { q.start = t; t += q.dur; } } return { say: `Moved the clip to place ${to + 1}`, sel: [c.id] };
  },
  swap: (p, o) => { const m = mainTrack(p).clips, a = o.a < 0 ? m.length + o.a : o.a, b = o.b < 0 ? m.length + o.b : o.b; if (!m[a] || !m[b] || a === b) throw new No(`There are only ${count(m.length, 'clip')}.`); [m[a], m[b]] = [m[b], m[a]]; if (p.gaps) { let t = 0; for (const q of m) { q.start = t; t += q.dur; } } return `Swapped clips ${a + 1} and ${b + 1}`; },
  order: (p, o) => {
    const m = mainTrack(p).clips; if (m.length < 2) throw new No('There is only one clip.'); const tr = m.map((c) => c.trans), was = m.map((c) => c.id).join();
    if (o.how === 'reverse') m.reverse(); else for (let k = 0; k < 5 && m.map((c) => c.id).join() === was; k++) for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
    m.forEach((c, i) => { c.trans = tr[i]; }); if (p.gaps) { let t = 0; for (const q of m) { q.start = t; t += q.dur; } } return o.how === 'reverse' ? 'Turned the order of the clips around' : 'Shuffled the clips';
  },
  duplicate: (p, o, e) => { const cs = only(pick(p, o.on, e), 'Choose something to copy.'), n = Math.min(50, o.times ?? 1), made: string[] = []; for (const c of cs) for (let i = 0; i < n; i++) { const id = ops.duplicate(p, c.id); if (id) made.push(id); } return { say: `Made ${count(made.length, 'copy', 'copies')}`, sel: made.slice(-1) }; },
  // ---------- time ----------
  reverse: (p, o, e, part) => { const cs = only(targets(p, o.on, e, part, (c) => isTimed(c) && c.kind === 'video', 'one'), 'Only video clips can play backwards.'); for (const c of cs) ops.reverse(p, c.id); return cs[0].reverse ? `Plays backwards${where(p, cs)}` : `Plays forwards again${where(p, cs)}`; },
  freeze: (p, o, e) => {
    const c = only(pick(p, o.on, e, 'one', (q) => q.kind === 'video' && !q.still), 'Move the playhead over a video to freeze a picture.')[0], want = o.at !== undefined ? moment(p, o.at, e) : e.head, host = o.on.who === 'it' ? mainTrack(p).clips.find((q) => q.kind === 'video' && !q.still && want >= q.start && want < clipEnd(q)) ?? c : c;
    const t = clamp(want, host.start, clipEnd(host) - 0.01), a = assetOf(p, host), u = (t - host.start) / host.dur, src = host.in + (host.reverse ? 1 - u : u) * host.span, id = ops.freeze(p, host.id, t, Math.min(src, (a?.duration ?? 1e9) - 0.02));
    const f = id ? findClip(p, id)?.clip : null; if (!f) throw new No('The picture could not be frozen here.'); f.dur = clamp(o.dur ?? 2, 0.1, 60); return { say: `Froze the picture at ${say(t)} for ${say(f.dur)}`, sel: [id!] };
  },
  speed: (p, o, e, part) => {
    const was = length(p), cs = only(targets(p, o.on, e, part, isTimed), NOTIME), curve = o.curve ? SPEED_CURVES.find((x) => x.id === o.curve) : null;
    if (o.curve && curve) { for (const c of cs) ops.setSpeed(p, c.id, 1, curve.pts.map(([x, y]) => [x, y])); ops.normalize(p); endTogether(p, was); return `Speed ramp “${curve.name}”${where(p, cs)}`; }
    let v = 1; for (const c of cs) { v = o.to ?? c.speed * (o.times ?? 1); const cv = c.curve && o.times ? c.curve.map(([x, y]): [number, number] => [x, clamp(y * o.times!, 0.1, 16)]) : null; ops.setSpeed(p, c.id, v, cv); v = c.speed; }
    ops.normalize(p); endTogether(p, was); return v === 1 && o.to ? `Normal speed${where(p, cs)}` : `${r3(v)}x speed${where(p, cs)}${during(p, part, { ...e, head: e.head })}. The video is now ${say(length(p))} long`;
  },
  fit: (p, o) => { const D = length(p), k = D / o.seconds; if (!D) throw new No('Add a video first.', ['open media']); if (k > 16 || k < 0.1) throw new No('That is too far from the length it has now.'); for (const c of [...mainTrack(p).clips]) if (isTimed(c)) ops.setSpeed(p, c.id, c.speed * k, c.curve ? c.curve.map(([x, y]) => [x, y * k]) : null); else c.dur /= k; ops.normalize(p); endTogether(p, D); return `The video now lasts ${say(length(p))}`; },
  gaps: (p) => { const m = mainTrack(p).clips; let t = 0, n = 0; for (const c of [...m].sort((a, b) => a.start - b.start)) { if (c.start - t > 0.01) n++; c.start = t; t += c.dur; } if (!n) throw new No('There are no gaps between the clips.', ['cut the silent parts']); return `Closed ${count(n, 'gap')}`; },
  // ---------- sound ----------
  volume: (p, o, e, part) => {
    const cs = only(targets(p, o.on, e, part, (c) => audible(p, c)), NOSOUND); let v = 1;
    for (const c of cs) { c.muted = false; if (o.to !== undefined) { delete c.kf.volume; c.volume = clamp(o.to, 0, 10); } else { const k = o.times ?? 1; if (c.volume < 0.01 && k > 1) c.volume = 0.5; scaleProp(c, 'volume', (x) => clamp(r3(x * k), 0, 10)); } v = c.volume; if (v > 2) c.guard = true; }
    return `Volume ${cs.length > 1 && o.to === undefined ? (o.times! > 1 ? 'up' : 'down') : `is now ${pc(v)}`}${where(p, cs)}`;
  },
  mute: (p, o, e) => {
    const cs = o.span ? targets(p, o.on, e, o.span, (c) => audible(p, c)) : pick(p, o.on, e, 'all', (c) => audible(p, c)); only(cs, NOSOUND);
    for (const c of cs) { c.muted = !o.off; if (o.off && c.volume < 0.01) c.volume = 1; } return `${o.off ? 'Sound is back' : 'Muted'}${where(p, cs)}${during(p, o.span, e)}`;
  },
  fade: (p, o, e) => {
    const main = mainTrack(p).clips, whole = o.on.who === 'all' || (o.on.who === 'it' && !e.sel.length && !o.on.kind), cs = only(pick(p, o.on, e, 'all'), 'There is nothing to fade.'), did = new Set<string>();
    const first = whole && !o.on.kind ? [cs[0]] : cs, last = whole && !o.on.kind ? [cs.at(-1)!] : cs;
    for (const [list, d, key] of [[first, o.in, 'in'], [last, o.out, 'out']] as const) if (d) for (const c of list) {
      const t = Math.min(d, c.dur / 2); if (o.what !== 'picture' && audible(p, c)) { if (key === 'in') c.fadeIn = t; else c.fadeOut = t; did.add(key); }
      if (o.what !== 'sound' && seen(c)) { if (key === 'in') { c.animIn = 'fade'; c.animInDur = t; } else { c.animOut = 'fade'; c.animOutDur = t; } did.add(key); }
    }
    if (!did.size) throw new No('There is no sound here to fade.', ['fade to black at the end']); void main; return `Fades ${did.has('in') ? (did.has('out') ? 'in and out' : 'in') : 'out'} over ${say(o.in ?? o.out ?? 1)}${whole ? '' : where(p, cs)}`;
  },
  duck: (p, o, e) => {
    const ms = ofKind(p, 'music'); only(ms, 'There is no music to turn down.', ['add happy music']); let n = 0; const to = o.to ?? 0.3;
    if (to >= 0.999) { for (const c of ms) delete c.kf.volume; return 'The music is even again'; }
    for (const c of ms) { if (!p.tracks.some((t) => t.clips.some((q) => q.caption)) && voices(p, c.id).some((q) => !e.peaks(q.assetId!)?.length)) throw new No('Still listening to the voice. Try again in a moment.'); n += duck(p, c.id, speech(p, c.id, e.peaks), to); }
    if (!n) throw new No('No speech was found over the music.', ['set the music to 30%']); return `The music goes down to ${pc(to)} in ${count(n, 'place')} where someone speaks`;
  },
  voice: (p, o, e, part) => { const cs = only(targets(p, o.on, e, part, (c) => audible(p, c)), NOSOUND); for (const c of cs) { c.voice = o.voice; delete c.voiceAmount; delete c.voiceMore; } return o.voice === 'none' ? `Natural voice${where(p, cs)}` : `${voiceOf(o.voice)?.name ?? o.voice} on the sound${where(p, cs)}`; },
  detach: (p, o, e) => { const cs = only(pick(p, o.on, e, 'one', (c) => c.kind === 'video' && audible(p, c) && !c.muted), 'This clip has no sound to take off.'), made = cs.map((c) => ops.detachAudio(p, c.id)).filter((x): x is string => !!x); return { say: 'The sound is a clip of its own now', sel: made.slice(-1) }; },
  // ---------- text, stickers ----------
  text: (p, o, e) => {
    const pre = TEXT_PRESETS.find((x) => x.id === o.style), k = Math.min(p.width, p.height) / 1080, D = Math.max(length(p), 0.1), a = clamp(o.at !== undefined ? moment(p, o.at, e) : e.head >= D - 0.3 ? Math.max(0, D - 3) : e.head, 0, D), b = o.until !== undefined ? moment(p, o.until, e) : a + (o.dur ?? 3);
    const st = { ...DEFAULT_TEXT, ...pre?.style, text: o.text }; st.size = Math.round(st.size * k * (o.big ?? 1)); if (o.color) { st.color = o.color; st.gradient = ''; } if (/[ಀ-೿]/.test(o.text) && !HAS_KANNADA.test(st.font)) st.font = 'Baloo Tamma 2';
    const c = newClip('text', { start: a, dur: Math.max(0.3, b - a), text: st, animIn: o.anim && ANIM_IN.some((x) => x.id === o.anim) ? o.anim : pre?.animIn ?? 'up', animLoop: o.anim && ANIM_LOOP.some((x) => x.id === o.anim) ? o.anim : pre?.animLoop ?? '' }); c.animInDur = Math.min(0.5, c.dur / 2);
    if (o.place && o.place !== 'middle') put(p, c, o.place); ops.place(p, c); return { say: `Added “${o.text.split('\n')[0].slice(0, 30)}” at ${say(a)}`, sel: [c.id] };
  },
  textEdit: (p, o, e) => {
    const cs = only(pick(p, o.on, e, 'one', (c) => !!c.text), 'There is no text yet.', ['add text "Hello"']), did: string[] = [];
    for (const c of cs) {
      const t = c.text!, on = (s: string) => { if (!did.includes(s)) did.push(s); };
      if (o.text !== undefined) { t.text = o.text; delete c.words; on('new words'); } if (o.style) { const pre = TEXT_PRESETS.find((x) => x.id === o.style)!; bareLook(t); Object.assign(t, { ...DEFAULT_TEXT, ...pre.style, text: t.text, size: t.size }); on(low(pre.name)); }
      if (o.color) { t.color = o.color; t.gradient = ''; delete t.fill; delete t.bevel; delete c.kf['text.color']; on('new colour'); } if (o.big) { scaleProp(c, 'scale', (v) => clamp(r3(v * o.big!), 0.1, 8)); on(o.big > 1 ? 'larger' : 'smaller'); }
      if (o.font) { t.font = o.font; on(`font ${o.font}`); } if (o.bold) { t.weight = 800; on('bold'); } if (o.italic) { t.italic = true; on('italic'); } if (o.upper) { t.upper = true; on('capitals'); } if (o.box) { t.bgOn = true; t.bg = o.box; delete t.plate; on('a box behind'); } if (o.align) { t.align = o.align; on(`lined up ${o.align}`); }
    }
    return { say: `Text changed: ${did.join(', ')}`, sel: cs.map((c) => c.id) };
  },
  sticker: (p, o, e) => {
    const D = Math.max(length(p), 0.1), a = clamp(o.at !== undefined ? moment(p, o.at, e) : e.head >= D - 0.3 ? Math.max(0, D - 3) : e.head, 0, D), c = newClip('sticker', { sticker: o.sticker, start: a, dur: o.dur ?? 3, scale: 0.8 * (o.big ?? 1), animIn: 'pop', animInDur: 0.4 });
    if (o.place && o.place !== 'middle') put(p, c, o.place); ops.place(p, c); return { say: `Added the ${o.name} sticker at ${say(a)}`, sel: [c.id] };
  },
  // ---------- looks ----------
  filter: (p, o, e, part) => { const cs = only(targets(p, o.on, e, part, pic), NOPIC); for (const c of cs) { c.filter = o.id; c.filterAmount = clamp(o.amount ?? 1, 0, 1); delete c.kf.filterAmount; } return `Filter “${nameIn(FILTERS, o.id)}”${where(p, cs)}${during(p, part, e)}`; },
  effect: (p, o, e, part) => {
    const s = o.span ?? part, amount = o.amount ?? 0.6, name = nameIn(EFFECTS, o.id);
    if (s || o.layer) { const [a, b] = s ? span(p, s, e) : [0, length(p)], c = newClip('fx', { start: a, dur: b - a }); setEffect(c, o.id, amount); ops.place(p, c); return { say: `Effect “${name}” from ${say(a)} to ${say(b)}`, sel: [c.id] }; }
    const cs = only(pick(p, o.on, e, 'all', (c) => pic(c) || c.kind === 'fx'), NOPIC); for (const c of cs) setEffect(c, o.id, amount); return `Effect “${name}”${where(p, cs)}`;
  },
  transition: (p, o) => {
    const m = mainTrack(p).clips, MIX = ['mix', 'whipL', 'zoomin', 'slideL', 'spin', 'blurmix', 'whipR', 'flashcut']; if (m.length < 2) throw new No('A transition joins two clips, and there is only one.', ['split into 3 equal parts', 'open media']);
    const at = o.at ? o.at.map((x) => (x < 0 ? m.length + x : x === 0 ? 1 : x)).filter((x) => m[x]) : m.map((_, i) => i).slice(1); if (!at.length) throw new No('There is no cut there.');
    at.forEach((i, k) => { m[i].trans = { id: o.id === 'mixed' ? MIX[k % MIX.length] : o.id, dur: Math.min(o.dur ?? TRANS_SETS[o.id]?.dur ?? 0.6, 3) }; }); return `${o.id === 'mixed' ? 'Different transitions' : `Transition “${nameIn(TRANSITIONS, o.id)}”`} at ${count(at.length, 'cut')}`;
  },
  adjust: (p, o, e, part) => {
    const cs = only(targets(p, o.on, e, part, (c) => pic(c) || (c.kind === 'fx' && !c.effect)), NOPIC), did: string[] = [], last = new Set<string>();
    for (const c of cs) for (const [k, v] of Object.entries(o.to ?? o.by ?? {}) as [keyof Adjust, number][]) {
      const [lo, hi] = RANGE[k] ?? [-1, 1], old = c.adjust[k] ?? 0, now = clamp(r3(o.to ? v : old + v), lo, hi); if (now === old && !o.to) last.add(WORD[k][v > 0 ? 0 : 1]);
      if (o.slowly) keysOver(c, `adjust.${k}`, old, now); else { if (c.kf[`adjust.${k}`]) delete c.kf[`adjust.${k}`]; c.adjust[k] = now; }
      const w = o.to ? `${{ exposure: 'brightness', saturation: 'colour strength', temp: 'warmth', sharpen: 'sharpness' }[k as string] ?? k} ${Math.round(now * 100)}` : WORD[k][v > 0 ? 0 : 1]; if (!did.includes(w)) did.push(w);
    }
    if (last.size && !o.slowly && cs.length === 1) throw new No('It is already as far as it goes.'); return `${o.slowly ? 'Slowly ' : ''}${o.slowly ? did.join(' and ') : did.join(' and ').replace(/^./, (x) => x.toUpperCase())}${where(p, cs)}${during(p, part, e)}`;
  },
  mono: (p, o, e, part) => { const cs = only(targets(p, o.on, e, part, pic), NOPIC); for (const c of cs) { c.adjust.saturation = -1; delete c.kf['adjust.saturation']; } return `Black and white${where(p, cs)}${during(p, part, e)}`; },
  mood: (p, o, e, part) => {
    const cs = only(targets(p, o.on, e, part, pic), NOPIC), m = MOODS[o.mood], k = o.amount ?? 1;
    for (const c of cs) { if (m.filter) { c.filter = m.filter; c.filterAmount = clamp((m.amount ?? 1) * k, 0, 1); } if (m.effect) setEffect(c, m.effect[0], m.effect[1] * k); for (const [a, v] of Object.entries(m.adjust ?? {}) as [keyof Adjust, number][]) { const [lo, hi] = RANGE[a] ?? [-1, 1]; c.adjust[a] = clamp(r3(v * k), lo, hi); delete c.kf[`adjust.${a}`]; } }
    return `${o.mood === 'oldfilm' ? 'Old film' : o.mood === 'vhs' ? 'VHS' : o.mood[0].toUpperCase() + o.mood.slice(1)} look${where(p, cs)}${during(p, part, e)}`;
  },
  lookAll: (p, _o, e) => { const c = only(pick(p, { who: 'this' }, e, 'one', pic), NOPIC)[0], cs = mainTrack(p).clips.filter((q) => q.id !== c.id && pic(q)); if (!cs.length) throw new No('There is no other clip.'); let n = 0; for (const q of cs) if (pasteLook(structuredClone(c), q, ['colour', 'effect'])) n++; if (!n) throw new No('All clips already look like this one.'); return `Put the look of this clip on ${count(n, 'other clip')}`; },
  motionBlur: (p, o, e, part) => { const cs = only(targets(p, o.on, e, part, seen), NOPIC); for (const c of cs) if (o.amount > 0.01) c.motion = o.amount; else delete c.motion; return o.amount ? `Motion blur ${pc(o.amount)}${where(p, cs)}. It shows where something moves` : `No motion blur${where(p, cs)}`; },
  cutout: (p, o, e, part) => {
    const cs = only(targets(p, o.on, e, part, pic), NOPIC); for (const c of cs) c.cutout = true; if (o.behind === 'blur') p.bg = { ...p.bg, type: 'blur' }; else if (o.behind) p.bg = { ...p.bg, type: 'color', color: o.behind };
    return o.behind === 'blur' ? `Blurred what is behind the person${where(p, cs)}` : `Took out the background${where(p, cs)}${o.behind ? ' and put a colour there' : ''}`;
  },
  chroma: (p, o, e, part) => { const cs = only(targets(p, o.on, e, part, pic, 'one'), NOPIC); for (const c of cs) c.chroma = { ...c.chroma, on: true, color: o.color === 'blue' ? '#0000ff' : '#00ff00' }; return `Took out the ${o.color === 'blue' ? 'blue' : 'green'} screen${where(p, cs)}`; },
  canvas: (p, o) => { p.bg = { ...p.bg, type: o.type, ...(o.color ? { color: o.color } : {}) }; if (o.type === 'gradient' && p.bg.color === '#000000') p.bg.color = '#1b2735'; return o.type === 'blur' ? 'The empty space shows a soft copy of the video' : o.type === 'gradient' ? 'A gradient fills the empty space' : 'The empty space has a new colour'; },
  // ---------- taking things off ----------
  clear: (p, o, e) => {
    const many = (k: Kind) => { const cs = ofKind(p, k); if (!cs.length) pick(p, { who: 'all', kind: k }, e); ops.remove(p, cs.map((c) => c.id)); return cs.length; };
    if (o.what === 'music') { const m = ofKind(p, 'music'); only(m, 'There is no music.', ['mute the video']); ops.remove(p, m.map((c) => c.id)); return 'Took the music out'; }
    if (o.what === 'text') return `Deleted ${count(many('text'), 'text')}`; if (o.what === 'captions') return `Deleted ${count(many('caption'), 'caption')}`; if (o.what === 'overlays') return `Deleted ${count(many('overlay'), 'overlay')}`;
    if (o.what === 'stickers') { const cs = ofKind(p, 'sticker').filter((c) => !o.id || c.sticker === o.id); only(cs, 'There is no such sticker.'); ops.remove(p, cs.map((c) => c.id)); return `Deleted ${count(cs.length, 'sticker')}`; }
    if (o.what === 'markers') { if (!p.markers.length) throw new No('There are no markers.'); p.markers = []; return 'Took all markers away'; }
    if (o.what === 'transitions') { const m = mainTrack(p).clips.filter((c) => c.trans && (!o.id || c.trans.id === o.id)); only(m, 'There are no transitions.'); for (const c of m) c.trans = null; return `Took out ${count(m.length, 'transition')}`; }
    if (o.what === 'patches') { const cs = ofKind(p, 'effect').filter((c) => c.follow); only(cs, 'No face is hidden.', ['blur my face']); ops.remove(p, cs.map((c) => c.id)); return 'Took the blur off the face'; }
    const all = o.on.who === 'all' || (o.on.who === 'it' && !e.sel.length), cs = pick(p, o.on, e, 'all'); let n = 0; const hit = (y: boolean, f: () => void) => { if (y) { f(); n++; } };
    for (const c of cs) switch (o.what) {
      case 'effects': hit(!!c.effect && (!o.id || c.effect === o.id), () => { c.effect = ''; }); break; case 'filters': hit(!!c.filter && (!o.id || c.filter === o.id), () => { c.filter = ''; }); break;
      case 'animations': hit(!!(c.animIn || c.animOut || c.animLoop), () => { c.animIn = c.animOut = c.animLoop = ''; }); break; case 'keyframes': hit(Object.keys(c.kf).length > 0, () => { c.kf = {}; }); break;
      case 'colours': hit(Object.values(c.adjust).some(Boolean) || !!c.auto || !!c.grade, () => { c.adjust = { ...ZERO_ADJUST }; delete c.auto; delete c.grade; }); break; case 'cutout': hit(c.cutout || c.chroma.on, () => { c.cutout = false; if (needOf(c.effect) !== 'cut' && !LIKES_CUT.has(c.effect)) delete c.matte; c.chroma.on = false; }); break;
      case 'voice': hit(c.voice !== 'none', () => { c.voice = 'none'; }); break; case 'speed': hit(isTimed(c) && (c.speed !== 1 || !!c.curve), () => ops.setSpeed(p, c.id, 1)); break; case 'crop': hit(Object.values(c.crop).some(Boolean), () => { c.crop = { l: 0, t: 0, r: 0, b: 0 }; }); break;
      case 'fades': hit(!!(c.fadeIn || c.fadeOut || c.animIn === 'fade' || c.animOut === 'fade'), () => { c.fadeIn = c.fadeOut = 0; if (c.animIn === 'fade') c.animIn = ''; if (c.animOut === 'fade') c.animOut = ''; }); break; case 'motionblur': hit(!!c.motion, () => { delete c.motion; }); break;
      case 'look': hit(!!(c.filter || c.effect || c.grade || c.auto || c.cutout) || Object.values(c.adjust).some(Boolean), () => { c.filter = c.effect = ''; c.adjust = { ...ZERO_ADJUST }; delete c.auto; delete c.grade; c.cutout = false; }); break; default:
    }
    if (o.what === 'effects' && all) { const fx = ofKind(p, 'effect').filter((c) => c.effect && !c.follow && (!o.id || c.effect === o.id)); ops.remove(p, fx.map((c) => c.id)); n += fx.length; }
    if (o.what === 'animations' && !o.on.kind && all) for (const c of [...ofKind(p, 'text'), ...ofKind(p, 'sticker')]) hit(!!(c.animIn || c.animOut || c.animLoop), () => { c.animIn = c.animOut = c.animLoop = ''; });
    const NAME: Record<string, string> = { effects: 'effect', filters: 'filter', animations: 'animation', keyframes: 'movement', colours: 'colour change', cutout: 'cut-out', voice: 'voice effect', speed: 'speed change', crop: 'crop', fades: 'fade', look: 'look', motionblur: 'motion blur' };
    if (!n) throw new No(`There is no ${NAME[o.what]} here to take off.`); return `Took off ${count(n, NAME[o.what])}`;
  },
  // ---------- frame and place ----------
  crop: (p, o, e, part) => { const cs = only(targets(p, o.on, e, part, pic), NOPIC); for (const c of cs) for (const k of ['l', 'r', 't', 'b'] as const) if (o[k]) c.crop[k] = clamp(c.crop[k] + o[k]!, 0, 0.9); return `Cropped ${(['l', 'r', 't', 'b'] as const).filter((k) => o[k]).map((k) => `${pc(o[k]!)} ${{ l: 'left', r: 'right', t: 'top', b: 'bottom' }[k]}`).join(', ')}${where(p, cs)}`; },
  place: (p, o, e) => { const cs = only(pick(p, o.on, e, 'one', (c) => seen(c) && c.kind !== 'fx'), 'Choose a text, a sticker or a picture to move.'); for (const c of cs) if (o.place) put(p, c, o.place); else { scaleProp(c, 'x', (v) => clamp(r3(v + (o.dx ?? 0)), -1, 1)); scaleProp(c, 'y', (v) => clamp(r3(v + (o.dy ?? 0)), -1, 1)); } const w = (o.place ?? '').replace(/^(top|bottom)(left|right)$/, '$1 $2'); return { say: o.place ? `Moved it to the ${w}` : 'Moved it a little', sel: cs.map((c) => c.id) }; },
  size: (p, o, e, part) => { const cs = only(targets(p, o.on, e, part, (c) => seen(c) && c.kind !== 'fx'), NOPIC); for (const c of cs) scaleProp(c, 'scale', (v) => clamp(r3(o.to ?? v * (o.times ?? 1)), 0.05, 10)); return `Size is now ${pc(cs[0].scale)}${where(p, cs)}`; },
  zoom: (p, o, e, part) => {
    const k = 1 + (o.amount ?? 0.2);
    if (o.at !== undefined) { const t = moment(p, o.at, e), c = only(pick(p, o.on, e, 'all', pic).filter((q) => t >= q.start - 0.01 && t < clipEnd(q)), 'There is no picture at that moment.')[0], l = clamp(t - c.start, 0, c.dur), v = baseOf(c, 'scale'), to = r3(o.dir === 'in' ? v * Math.max(k, 1.25) : v / Math.max(k, 1.25)); if (l > 0.02) { setKey(c, 'scale', l, v); setKey(c, 'scale', Math.min(c.dur, l + 0.35), to); } else keysOver(c, 'scale', v, to); return { say: `Zooms ${o.dir} at ${say(t)}`, sel: [c.id] }; }
    const cs = only(targets(p, o.on, e, part, (c) => seen(c) && c.kind !== 'fx'), NOPIC); for (const c of cs) { delete c.kf.scale; const v = c.scale; keysOver(c, 'scale', o.dir === 'in' ? v : v * k, o.dir === 'in' ? v * k : v, 'linear'); } return `Slowly zooms ${o.dir}${where(p, cs)}`;
  },
  travel: (p, o, e, part) => {
    const cs = only(targets(p, o.on, e, part, (c) => seen(c) && c.kind !== 'fx', 'one'), 'Choose something to move.');
    for (const c of cs) { const [ax, s1] = from[o.from], [bx, s2] = from[o.to], [w, h] = sizeOf(p, c), full = pic(c) && w > 0.95 && h > 0.95; if (full && !c.kf.scale) c.scale = r3(c.scale * 1.2); const r = (k: 'x' | 'y') => (full ? ((k === 'x' ? w * 1.2 : h * 1.2) - 1) / 2 : Math.max(0.1, 0.5 - (k === 'x' ? w : h) / 2 - 0.05)); if (ax === bx) keysOver(c, ax, s1 * r(ax), s2 * r(ax)); else { keysOver(c, ax, s1 * r(ax), 0); keysOver(c, bx, 0, s2 * r(bx)); } }
    return { say: `Moves from ${o.from} to ${o.to}${where(p, cs)}`, sel: cs.map((c) => c.id) };
  },
  rotate: (p, o, e, part) => { const cs = only(targets(p, o.on, e, part, (c) => seen(c) && c.kind !== 'fx', o.on.kind ? 'one' : 'all'), NOPIC); for (const c of cs) scaleProp(c, 'rotation', (v) => { const x = o.to ?? v + (o.by ?? 90); return c.kf.rotation ? x : ((((x + 180) % 360) + 360) % 360) - 180 || 0; }); return `Turned ${o.to ?? o.by ?? 90}°${where(p, cs)}`; },
  flip: (p, o, e, part) => { const cs = only(targets(p, o.on, e, part, (c) => seen(c) && c.kind !== 'fx'), NOPIC); for (const c of cs) if (o.axis === 'h') c.flipH = !c.flipH; else c.flipV = !c.flipV; return `${o.axis === 'h' ? 'Mirrored' : 'Turned upside down'}${where(p, cs)}`; },
  fill: (p, o, e, part) => { const cs = only(targets(p, o.on, e, part, pic), NOPIC); for (const c of cs) { c.fit = o.fit; c.scale = 1; c.x = c.y = 0; for (const k of ['x', 'y', 'scale'] as const) delete c.kf[k]; } return o.fit === 'cover' ? `Fills the whole frame${where(p, cs)}` : `Shows the whole picture${where(p, cs)}`; },
  shape: (p, o) => { const r = RATIOS.find((x) => x.id === o.ratio); if (!r) throw new No('That shape is not on the list.', ['make it 9:16', 'make it 16:9', 'make it square']); if (p.width === r.w && p.height === r.h) throw new No(`The video already has the shape ${r.id}.`, ['fill the screen', 'follow the person']); p.width = r.w; p.height = r.h; return `The shape is now ${r.id}, for ${r.hint}`; },
  pip: (p, o, e) => {
    const main = mainTrack(p).clips, over = ofKind(p, 'overlay'); let c = o.on.who === 'it' && !e.sel.length && over.length ? over.at(-1)! : only(pick(p, o.on, e, 'one', pic), NOPIC)[0]; if (o.on.who === 'it' && !e.sel.length && !over.length && main.length > 1) c = main[1];
    if (main.includes(c)) { if (main.length < 2) throw new No('Picture in picture needs two videos: one large, one small.', ['open media']); const t = c.start, i = main.indexOf(c); ops.move(p, c.id, i ? main[i - 1].start : t, 'new'); ops.normalize(p); c = findClip(p, c.id)!.clip; }
    c.fit = 'contain'; c.scale = 1; const [w, h] = sizeOf(p, c); c.scale = r3(Math.min(0.38 / w, 0.38 / h)); put(p, c, o.place ?? 'topright'); return { say: 'It is a small picture over the video now', sel: [c.id] };
  },
  toMain: (p, o, e) => { const c = only(pick(p, o.on.kind ? o.on : { ...o.on, kind: 'overlay' }, e, 'one', pic), 'There is no overlay.')[0]; ops.move(p, c.id, c.start, 'main'); const q = findClip(p, c.id)?.clip; if (q) { q.scale = 1; q.x = q.y = 0; } return { say: 'It is on the main track now', sel: [c.id] }; },
  blend: (p, o, e) => { const cs = only(pick(p, o.on, e, 'one', (c) => seen(c) && c.kind !== 'fx'), NOPIC); for (const c of cs) c.blend = o.mode; return `Blend “${o.mode}”${where(p, cs)}`; },
  opacity: (p, o, e, part) => { const cs = only(targets(p, o.on, e, part, seen, 'one'), NOPIC); for (const c of cs) scaleProp(c, 'opacity', (v) => clamp(r3(o.to ?? v * (o.times ?? 1)), 0, 1)); return `Opacity is now ${pc(cs[0].opacity)}${where(p, cs)}`; },
  anim: (p, o, e) => { const cs = only(pick(p, o.on, e, 'one', (c) => seen(c) && c.kind !== 'fx'), 'Choose a text, a sticker or a picture to animate.'), list = o.slot === 'loop' ? ANIM_LOOP : ANIM_IN; for (const c of cs) { if (o.slot === 'in') { c.animIn = o.id; c.animInDur = Math.min(0.6, c.dur / 2); } else if (o.slot === 'out') { c.animOut = o.id; c.animOutDur = Math.min(0.6, c.dur / 2); } else c.animLoop = o.id; } return { say: `Animation “${nameIn(list, o.id)}”${o.slot === 'out' ? ' at its end' : ''}${where(p, cs)}`, sel: cs.map((c) => c.id) }; },
  key: (p, o, e) => { const c = only(pick(p, o.on, e, 'one', (q) => seen(q) && q.kind !== 'fx'), NOPIC)[0], l = clamp(e.head - c.start, 0, c.dur); for (const k of ['x', 'y', 'scale', 'rotation', 'opacity'] as const) setKey(c, k, l, baseOf(c, k)); return { say: `Key set at ${say(c.start + l)}. Move on, then change the clip`, sel: [c.id] }; },
  layer: (p, o, e) => { const cs = only(pick(p, o.on, e, 'one', (c) => !mainTrack(p).clips.includes(c) && c.kind !== 'audio'), 'Only what lies over the video can be moved in front or behind.'); let n = 0; for (const c of cs) if (ops.restack(p, c.id, o.to)) n++; if (!n) throw new No(o.to === 'up' || o.to === 'top' ? 'It is already in front.' : 'It is already behind the other layers.'); return o.to === 'up' || o.to === 'top' ? 'Moved it in front' : 'Moved it behind'; },
  show: (p, o, e) => { const cs = only(pick(p, o.on, e), 'There is nothing to hide.'); for (const c of cs) if (o.off) c.off = true; else delete c.off; return `${o.off ? 'Hidden, not deleted' : 'Shown again'}${where(p, cs)}`; },
  group: (p, o, e) => { if (e.sel.length < 2) throw new No('Choose two or more clips first.'); if (o.off) groups.ungroup(p, e.sel); else groups.group(p, e.sel); return o.off ? 'No group any more' : `Grouped ${e.sel.length} clips`; },
  fps: (p, o) => { p.fps = o.fps; return `${o.fps} frames a second`; },
  name: (p, o) => { p.name = o.name.slice(0, 80); return `The project is called “${p.name}” now`; },
  marker: (p, o, e) => { const t = moment(p, o.at ?? 'head', e); if (!p.markers.some((m) => Math.abs(m - t) < 0.05)) p.markers = [...p.markers, t].sort((a, b) => a - b); return `Marker at ${say(t)}`; },
  markBeats: (p, _o, e) => { const c = ofKind(p, 'music').find((q) => q.assetId && e.beats(q.assetId).length > 3); if (!c) throw new No('No song with a clear beat was found.', ['add energetic music']); const at = e.beats(c.assetId!).map((b) => c.start + (b - c.in) / c.speed).filter((t) => t >= c.start && t <= clipEnd(c)); p.markers = at; return `Marked ${at.length} beats`; },
  captionStyle: (p, o) => {
    const cs = ofKind(p, 'caption'); only(cs, 'There are no captions yet.', ['add captions']); const Y = { top: -0.36, bottom: 0.34, middle: 0 } as Record<string, number>;
    for (const c of cs) { const t = c.text!; if (o.color) { t.color = o.color; t.gradient = ''; } if (o.big) t.size = Math.round(clamp(t.size * o.big, 16, 400)); if (o.upper) t.upper = true; if (o.place) { c.y = Y[/top/.test(o.place) ? 'top' : /bottom/.test(o.place) ? 'bottom' : 'middle']; delete c.kf.y; } }
    return `Changed the look of ${count(cs.length, 'caption')}`;
  },
};
/** Does one order on a copy of the project. */
export const doOp = (p: Project, op: Op, e: Env, part?: Span): Done => {
  const h = HANDLERS[op.do] as ((p: Project, o: Op, e: Env, part?: Span) => Done | string) | undefined; if (!h) throw new No('This cannot be typed yet.');
  if (!mainTrack(p).clips.length && !p.tracks.some((t) => t.clips.length) && !['shape', 'fps', 'name', 'canvas'].includes(op.do)) throw new No('Add a video or a photo first.', ['open media']);
  const r = h(p, op, e, part); return typeof r === 'string' ? { say: r } : r;
};
