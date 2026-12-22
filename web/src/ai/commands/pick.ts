// Which clips and which moments an order means, worked out on the project itself.
import { type Clip, type Project, assetOf, clamp, clipEnd, isTimed, mainTrack, projectDuration } from '../../core/model.ts';
import type { At, Choice, Facts, Kind, Span, Which } from './plan.ts';

/** What an order is done with: the selection, the playhead, and what was heard in each file. */
export interface Env { sel: string[]; head: number; peaks: (asset: string) => ArrayLike<number> | undefined; beats: (asset: string) => number[] }
/** The order cannot be done. `near` holds sentences that can. */
export class No extends Error { near: Choice[]; constructor(m: string, near: string[] = []) { super(m); this.near = near.map((s) => ({ label: s[0].toUpperCase() + s.slice(1), say: s })); } }

const layers = (p: Project) => p.tracks.filter((t) => !t.locked && t.kind !== 'main').flatMap((t) => t.clips);
const everything = (p: Project) => p.tracks.filter((t) => !t.locked).flatMap((t) => t.clips);
const pic = (c: Clip) => c.kind === 'video' || c.kind === 'image';
export const audible = (p: Project, c: Clip) => c.kind === 'audio' || (c.kind === 'video' && !c.still && !!assetOf(p, c)?.hasAudio);
/** Music rather than a voice or an effect: a built-in song, or a long sound file under the video. */
export const isMusic = (p: Project, c: Clip) => { const a = assetOf(p, c); return c.kind === 'audio' && !!a && (a.builtin ? a.duration > 12 : a.kind === 'audio' && a.duration > 12 && !/voice|record/i.test(a.name)); };
export const ofKind = (p: Project, k: Kind | undefined): Clip[] => {
  const by = (cs: Clip[]) => [...cs].sort((a, b) => a.start - b.start);
  switch (k) {
    case 'text': return by(layers(p).filter((c) => c.kind === 'text' && !c.caption)); case 'caption': return by(layers(p).filter((c) => c.caption));
    case 'sticker': return by(layers(p).filter((c) => c.kind === 'sticker')); case 'effect': return by(layers(p).filter((c) => c.kind === 'fx'));
    case 'overlay': return by(layers(p).filter(pic)); case 'music': { const m = by(layers(p).filter((c) => isMusic(p, c))); return m.length ? m : by(layers(p).filter((c) => c.kind === 'audio')); }
    case 'sound': return by(everything(p).filter((c) => audible(p, c) && !isMusic(p, c)));
    case 'photo': return by(everything(p).filter((c) => c.kind === 'image')); case 'video': return by(everything(p).filter((c) => c.kind === 'video'));
    default: return mainTrack(p).clips;
  }
};
const NONE: Record<Kind, [string, string[]]> = {
  text: ['There is no text yet.', ['add text "Hello"']], caption: ['There are no captions yet.', ['add captions']], sticker: ['There is no sticker yet.', ['add a heart sticker']], effect: ['There is no effect layer.', ['add the glitch effect']],
  overlay: ['Nothing lies over the main video yet.', ['open media']], music: ['There is no music yet.', ['add happy music', 'open audio']], sound: ['Nothing here has sound.', ['add music']], photo: ['There is no photo in this video.', ['open media']], video: ['There is no video here.', ['open media']], clip: ['Add a video first.', ['open media']],
};
export const under = (p: Project, t: number, cs = mainTrack(p).clips) => cs.find((c) => t >= c.start - 1e-3 && t < clipEnd(c) - 1e-3) ?? (t >= projectDuration(p) - 0.05 ? cs.at(-1) : undefined);

/** `it`: with nothing chosen, 'one' means the clip at the playhead, 'all' the whole main track. */
export const pick = (p: Project, w: Which, e: Env, it: 'one' | 'all' = 'one', fits: (c: Clip) => boolean = () => true): Clip[] => {
  const pool = ofKind(p, w.kind === 'clip' ? undefined : w.kind), none = NONE[w.kind ?? 'clip'], all = everything(p);
  const chosen = e.sel.map((id) => all.find((c) => c.id === id)).filter((c): c is Clip => !!c && (!w.kind || w.kind === 'clip' || pool.includes(c)));
  const only = (cs: Clip[]) => cs.filter(fits);
  if (!pool.length && !chosen.length) throw new No(...none);
  if (w.who === 'nth') {
    const at = w.n!.map((n) => pool[n < 0 ? pool.length + n : n]); if (at.some((c) => !c)) throw new No(pool.length === 1 ? `There is only one ${noun(w.kind)}.` : `There are only ${pool.length} ${noun(w.kind)}s.`);
    return only([...new Set(at)]);
  }
  if (w.who === 'all' && w.but) { const now = chosen.at(-1) ?? under(p, e.head, pool), away = w.but === 'this' ? [now] : w.but.map((n) => pool[n < 0 ? pool.length + n : n]); return only(pool.filter((c) => !away.includes(c))); }
  if (w.who === 'all') return only(pool);
  if (w.who === 'next' || w.who === 'prev') { const now = chosen.at(-1) ?? under(p, e.head, pool), i = now ? pool.indexOf(now) : -1, c = pool[i + (w.who === 'next' ? 1 : -1)]; if (!c) throw new No(w.who === 'next' ? 'There is no clip after this one.' : 'There is no clip before this one.'); return only([c]); }
  const good = only(chosen); if (good.length) return good;
  if (w.who === 'it' && it === 'all' && !w.kind) return only(pool);
  const here = only(pool).find((c) => e.head >= c.start - 1e-3 && e.head < clipEnd(c)) ?? (w.kind && w.kind !== 'clip' ? only(pool).at(-1) : under(p, e.head, only(pool)));
  if (here) return [here];
  return only(pool).slice(0, 1);
};
const noun = (k?: Kind) => (k === 'photo' ? 'photo' : k === 'text' ? 'text' : k === 'caption' ? 'caption' : k === 'sticker' ? 'sticker' : k === 'overlay' ? 'overlay' : k === 'music' ? 'song' : 'clip');
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
/** "on all 3 clips", "on the second clip", "" when there is only one. */
export const where = (p: Project, cs: Clip[]): string => {
  const main = mainTrack(p).clips; if (!cs.length) return '';
  if (cs.every((c) => main.includes(c))) return main.length < 2 ? '' : cs.length === main.length ? ` on all ${main.length} clips` : cs.length === 1 ? ` on ${ORD[main.indexOf(cs[0])] ? `the ${ORD[main.indexOf(cs[0])]} clip` : `clip ${main.indexOf(cs[0]) + 1}`}` : ` on ${cs.length} clips`;
  const c = cs[0]; return cs.length > 1 ? ` on ${cs.length} of them` : c.kind === 'text' ? ` on “${c.text!.text.split('\n')[0].slice(0, 20)}”` : c.kind === 'audio' ? ' on the sound' : c.kind === 'sticker' ? ' on the sticker' : ' on the overlay';
};

/** The end of the main track; everything else may run on past it. */
export const length = (p: Project) => { const l = mainTrack(p).clips.at(-1); return l ? clipEnd(l) : projectDuration(p); };
export const moment = (p: Project, a: At, e: Env): number => { const D = length(p); return typeof a === 'number' ? a : typeof a === 'object' ? Math.max(0, D - a.back) : a === 'start' ? 0 : a === 'end' ? D : a === 'middle' ? D / 2 : clamp(e.head, 0, D); };
export const span = (p: Project, s: Span, e: Env): [number, number] => {
  const D = length(p), a = moment(p, s.from, e), b = Math.min(D, moment(p, s.to, e));
  if (a >= D - 0.02 && typeof s.from === 'number') throw new No(`The video is only ${say(D)} long.`);
  if (b - a < 0.05) throw new No('That leaves nothing between the two times.');
  return [a, b];
};
/** Seconds as people say them. */
export const say = (s: number) => (s >= 59.95 ? `${Math.floor(s / 60 + 1e-6)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : `${s < 10 ? (Math.round(s * 10) / 10).toString() : Math.round(s)} s`);
export const count = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

export const factsOf = (p: Project, sel: string[]): Facts => {
  const all = p.tracks.flatMap((t) => t.clips), s = all.find((c) => c.id === sel.at(-1)), main = mainTrack(p).clips, W = p.width / p.height;
  return {
    sel: !s ? null : s.caption ? 'caption' : s.kind === 'image' ? 'photo' : s.kind === 'audio' ? (isMusic(p, s) ? 'music' : 'sound') : s.kind === 'fx' ? 'effect' : s.kind === 'video' && !main.includes(s) ? 'overlay' : s.kind,
    clips: main.length, dur: length(p), sound: all.some((c) => audible(p, c)), music: all.some((c) => isMusic(p, c)), text: all.some((c) => c.kind === 'text' && !c.caption), captions: all.some((c) => !!c.caption),
    stickers: all.some((c) => c.kind === 'sticker'), photos: all.some((c) => c.kind === 'image'), overlays: layers(p).some(pic), transitions: main.some((c) => !!c.trans), tall: W < 1,
    bars: main.some((c) => { const a = assetOf(p, c); return !!a && !c.cutout && c.fit === 'contain' && c.scale <= 1.01 && Math.abs(a.width / a.height / W - 1) > 0.02; }),
  };
};
export const timed = isTimed;
