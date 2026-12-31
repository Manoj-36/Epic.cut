// Edits. Each one changes a draft project in place; the store clones before calling.
import {
  type Asset, type Clip, type Project, type Track, type TrackKind,
  clamp, clipEnd, cutKeys, findClip, isTimed, KF_PROPS, mainTrack, newClip, newTrack, projectDuration, retime, spanFraction, stretch, uid, ZERO_ADJUST,
} from './model.ts';
import { attached } from './link.ts';
import { followPicture, settleAt, sliceKeys } from './keys.ts';
export { keyTimes, removeKeysAt, setKey, setProp } from './keys.ts';
import { divide, shiftWords } from './words.ts';

export const MIN = 0.1;

/** Which kinds of track stand in front of which, unless a track was moved by hand. */
const order: Record<TrackKind, number> = { main: 0, overlay: 1, fx: 2, text: 3, audio: 4 };

/** How high a layer stands among the others. */
export const heightOf = (t: Track) => t.level ?? order[t.kind];
/** Whether the main track closes up by itself. With the switch off it behaves like any other track. */
const packs = (p: Project, t: Track) => t.kind === 'main' && !p.gaps;

/** Main clips sit end to end, or only never overlap when gaps are allowed. Empty extra tracks are dropped. */
export const normalize = (p: Project) => {
  const main = mainTrack(p);
  if (p.gaps) main.clips = [...main.clips].sort((a, b) => a.start - b.start);
  let t = 0;
  // Changed clips are replaced, never written to: the others may be shared with an older version of the project.
  main.clips = main.clips.map((c) => { const at = p.gaps ? Math.max(t, c.start) : t; t = at + c.dur; return c.start === at ? c : { ...c, start: at }; });
  if (main.clips[0]?.trans) main.clips[0] = { ...main.clips[0], trans: null };
  for (let i = 1; i < main.clips.length; i++) {
    const c = main.clips[i];
    if (!c.trans) continue;
    if (c.start - clipEnd(main.clips[i - 1]) > 1e-3) { main.clips[i] = { ...c, trans: null }; continue; } // nothing to come from
    const dur = clamp(c.trans.dur, 0.1, Math.min(main.clips[i - 1].dur, c.dur) * 0.9);
    if (dur !== c.trans.dur) main.clips[i] = { ...c, trans: { ...c.trans, dur } };
  }
  p.tracks = p.tracks.filter((x) => x.kind === 'main' || x.clips.length);
  lonely(p);
  for (const x of p.tracks) if (x.kind !== 'main') x.clips.sort((a, b) => a.start - b.start);
  p.tracks = p.tracks.map((x, i) => ({ x, i })).sort((a, b) => (a.x.level ?? order[a.x.kind]) - (b.x.level ?? order[b.x.kind]) || a.i - b.i).map((o) => o.x);
  return p;
};

/** A group of one is no group. */
const lonely = (p: Project) => {
  let n: Map<string, number> | null = null;
  for (const t of p.tracks) for (const c of t.clips) if (c.group) { n ??= new Map(); n.set(c.group, (n.get(c.group) ?? 0) + 1); }
  if (n) for (const t of p.tracks) for (let i = 0; i < t.clips.length; i++) { const c = t.clips[i]; if (c.group && n.get(c.group) === 1) { const { group: _, ...rest } = c; t.clips[i] = rest; } }
};

export const trackKindFor = (c: Clip): TrackKind =>
  c.kind === 'audio' ? 'audio' : c.kind === 'fx' ? 'fx' : c.kind === 'text' || c.kind === 'sticker' ? 'text' : 'overlay';

const free = (t: Track, start: number, dur: number, skip?: string) =>
  t.clips.every((c) => c.id === skip || start >= clipEnd(c) - 1e-4 || start + dur <= c.start + 1e-4);

/** Puts a clip on the first track of its kind with room, or on a new one. */
export const place = (p: Project, c: Clip, prefer?: string) => {
  const kind = trackKindFor(c);
  const same = p.tracks.filter((t) => t.kind === kind && !t.locked && !t.clips.some((x) => x.made)); // what was laid by itself keeps its tracks, they stand lower
  const t = same.find((x) => x.id === prefer && free(x, c.start, c.dur)) ?? same.find((x) => free(x, c.start, c.dur));
  if (t) t.clips.push(c);
  else { const nt = newTrack(kind); nt.clips.push(c); p.tracks.push(nt); }
};

export const clipFromAsset = (a: Asset): Clip =>
  a.kind === 'image'
    ? newClip('image', { assetId: a.id, dur: 3 })
    : newClip(a.kind, { assetId: a.id, dur: a.duration, span: a.duration });

/** Where a new main-track clip goes: the cut nearest to the playhead. */
export const insertIndexAt = (p: Project, t: number) => {
  const cs = mainTrack(p).clips;
  let i = 0;
  while (i < cs.length && t > cs[i].start + cs[i].dur / 2) i++;
  return i;
};

/** Puts a clip into the main track before clip number `i`. Where gaps are allowed it starts at `at` if it can. */
const putMain = (p: Project, c: Clip, i: number, at: number) => {
  const cs = mainTrack(p).clips, from = i > 0 && cs.length ? clipEnd(cs[Math.min(i, cs.length) - 1]) : 0;
  if (p.gaps) c.start = clamp(at, from, cs[i]?.start ?? Infinity);
  cs.splice(i, 0, c);
};

export const addAsset = (p: Project, a: Asset, at: number, to: 'main' | 'overlay' | 'audio' = a.kind === 'audio' ? 'audio' : 'main', index?: number) => {
  if (!p.assets.some((x) => x.id === a.id)) p.assets.push(a);
  const c = clipFromAsset(a);
  if (to === 'main' && a.kind !== 'audio') putMain(p, c, index ?? insertIndexAt(p, at), Math.min(at, projectDuration(p)));
  else { c.start = at; if (to === 'overlay') c.scale = 0.5; place(p, c); }
  return c.id;
};

/** Where the pictures end: the last thing one can see. A sound alone does not count. */
export const filmEnd = (p: Project) => p.tracks.reduce((d, t) => (t.kind === 'audio' || t.kind === 'fx' ? d : t.clips.reduce((x, c) => Math.max(x, clipEnd(c)), d)), 0);
/** How long only sound goes on after the last picture. Nothing without a picture: then it is a sound project. */
export const soundOver = (p: Project) => { const end = filmEnd(p); return end > 0 ? Math.max(0, projectDuration(p) - end) : 0; };
/** Ends songs and voices where the pictures end. */
export const endWithFilm = (p: Project) => {
  const end = filmEnd(p); if (!end) return;
  for (const t of p.tracks) if (t.kind === 'audio') { t.clips = t.clips.filter((c) => c.start < end - MIN); for (const c of [...t.clips]) if (clipEnd(c) > end) trim(p, c.id, 'r', end - clipEnd(c)); } else if (t.kind === 'fx') for (const c of t.clips) if (c.start < end) c.dur = Math.min(c.dur, end - c.start);
};

/** Splits at a timeline time. Returns the id of the right-hand piece. */
export const split = (p: Project, id: string, t: number): string | null => {
  const f = findClip(p, id);
  if (!f) return null;
  const { clip: a, track, index } = f;
  const local = t - a.start;
  if (local < 0.03 || local > a.dur - 0.03) return null;
  const b: Clip = structuredClone(a);
  b.id = uid();
  b.start = t;
  const total = a.dur;
  if (isTimed(a)) {
    const u = spanFraction(a, local);
    const left = a.span * u, right = a.span - left;
    if (a.reverse) { b.in = a.in; a.in = a.in + right; } else b.in = a.in + left;
    if (a.curve) {
      const cut = (from: number, to: number): [number, number][] => {
        const src = f.clip.curve!;
        const at = (x: number): number => { let v = src[0][1]; for (let i = 1; i < src.length; i++) if (x >= src[i - 1][0]) { const k = clamp((x - src[i - 1][0]) / (src[i][0] - src[i - 1][0] || 1), 0, 1); v = src[i - 1][1] + (src[i][1] - src[i - 1][1]) * k * k * (3 - 2 * k); } return v; };
        // The curve eases between its points, so the cut segment gets extra points to keep its shape.
        const xs = src.map(([x]) => x);
        const i = xs.findIndex((x, j) => j > 0 && x >= u);
        if (i > 0) for (let q = 1; q < 10; q++) xs.push(xs[i - 1] + ((src[i][0] - src[i - 1][0]) * q) / 10);
        const mid = [...new Set(xs)].filter((x) => x > from + 1e-4 && x < to - 1e-4).sort((m, n) => m - n).map((x): [number, number] => [(x - from) / (to - from), at(x)]);
        return [[0, at(from)], ...mid, [1, at(to)]];
      };
      const l = cut(0, u), r = cut(u, 1);
      a.curve = l; b.curve = r;
    }
    a.span = left; b.span = right;
    retime(a); retime(b);
    // With a speed curve each half works out its own length. A hair more or less all along the curve makes the two add up again, also when the length is worked out anew later.
    if (a.curve) for (const [c, len] of [[a, local], [b, total - local]] as const) { const k = c.dur / len; c.curve = c.curve!.map(([x, v]) => [x, v * k]); c.dur = len; }
  } else {
    a.dur = local; b.dur = total - local;
    if (a.words) divide(a, b, local);
  }
  for (const prop of KF_PROPS) {
    const ks = a.kf[prop];
    if (!ks?.length) continue;
    [a.kf[prop], b.kf[prop]] = cutKeys(ks, local, prop);
  }
  a.animOut = ''; a.fadeOut = 0;
  b.animIn = ''; b.fadeIn = 0; b.trans = null;
  track.clips.splice(index + 1, 0, b);
  return b.id;
};

/** Takes clips out, and with them what lies wholly over the main ones when clips are linked. */
export const remove = (p: Project, ids: string[]) => {
  ids = [...ids, ...attached(p, ids)];
  for (const t of p.tracks) t.clips = t.clips.filter((c) => !ids.includes(c.id));
};

/** Trims one edge by `d` timeline seconds (positive moves right). Returns the change applied. */
export const trim = (p: Project, id: string, edge: 'l' | 'r', d: number): number => {
  const f = findClip(p, id);
  if (!f) return 0;
  const { clip: c, track } = f, was = structuredClone(c);
  const main = packs(p, track);
  const sorted = track.clips.filter((x) => x.id !== id);
  if (!main) {
    const prev = Math.max(0, ...sorted.filter((x) => clipEnd(x) <= c.start + 1e-3).map(clipEnd));
    const next = Math.min(Infinity, ...sorted.filter((x) => x.start >= clipEnd(c) - 1e-3).map((x) => x.start));
    d = edge === 'l' ? Math.max(d, prev - c.start) : Math.min(d, next - clipEnd(c));
  }
  if (isTimed(c)) {
    const k = stretch(c);
    const len = p.assets.find((a) => a.id === c.assetId)?.duration ?? Infinity;
    // Which side of the source this edge eats into depends on the direction of play.
    const head = (edge === 'l') !== c.reverse;
    let ds = (edge === 'l' ? d : -d) / k; // source seconds removed
    ds = Math.min(ds, Math.max(0, c.span - MIN / k));
    ds = head ? Math.max(ds, -c.in) : Math.max(ds, -(len - c.in - c.span));
    c.span -= ds;
    if (head) c.in += ds;
    const before = c.dur;
    retime(c);
    d = edge === 'l' ? before - c.dur : c.dur - before;
  } else {
    d = edge === 'l' ? Math.min(d, Math.max(0, c.dur - MIN)) : Math.max(d, Math.min(0, MIN - c.dur));
    c.dur += edge === 'l' ? -d : d;
  }
  if (edge === 'l') {
    if (!main) c.start += d;
    if (c.words) c.words = shiftWords(c.words, -d);
  }
  // A speed curve is stretched over what is left, so every picture has a new time and its keys go along.
  const bent = !!c.curve && isTimed(c), from = bent || edge === 'r' ? 0 : d;
  if (bent) followPicture(was, c);
  if (bent || edge === 'l') for (const prop of KF_PROPS) {
    const ks = c.kf[prop];
    if (ks?.length) c.kf[prop] = from >= 0 && ks[0].t < from - 1e-9 ? cutKeys(ks, from, prop)[1] : ks.map((k) => ({ ...k, t: k.t - from }));
  }
  return d;
};

/** Moves a clip to a new time, and to another track when asked. */
export const move = (p: Project, id: string, start: number, trackId?: string | 'new' | 'main', index?: number) => {
  const f = findClip(p, id);
  if (!f) return;
  const { clip: c, track } = f;
  if (trackId === 'main' || trackId === mainTrack(p).id || (track.kind === 'main' && trackId === undefined)) {
    if (c.kind !== 'video' && c.kind !== 'image') return;
    track.clips.splice(f.index, 1);
    const cs = mainTrack(p).clips;
    let i = index;
    if (i === undefined) i = p.gaps ? insertIndexAt(p, start + c.dur / 2) : 0;
    if (index === undefined && !p.gaps) { let t = 0; while (i < cs.length && start + c.dur / 2 > t + cs[i].dur / 2) { t += cs[i].dur; i++; } }
    if (track.kind !== 'main') c.scale = c.scale === 0.5 ? 1 : c.scale;
    putMain(p, c, i, start);
    return;
  }
  start = Math.max(0, start);
  const target = p.tracks.find((t) => t.id === trackId) ?? track;
  if (target.kind === trackKindFor(c) && trackId !== 'new' && free(target, start, c.dur, id)) {
    track.clips.splice(f.index, 1);
    c.start = start; c.trans = null;
    target.clips.push(c);
    return;
  }
  track.clips.splice(f.index, 1);
  c.start = start; c.trans = null;
  if (trackId === 'new') { const nt = newTrack(trackKindFor(c)); nt.clips.push(c); p.tracks.push(nt); } else place(p, c, target.id);
};

export const duplicate = (p: Project, id: string) => {
  const f = findClip(p, id);
  if (!f) return null;
  const c: Clip = structuredClone(f.clip);
  c.id = uid(); c.trans = null;
  if (f.track.kind === 'main') { c.start = clipEnd(f.clip); f.track.clips.splice(f.index + 1, 0, c); }
  else { c.start = clipEnd(f.clip); place(p, c, f.track.id); }
  return c.id;
};

export const freeze = (p: Project, id: string, t: number, src: number) => {
  const f = findClip(p, id);
  if (!f || f.clip.kind !== 'video') return null;
  const base: Clip = structuredClone(f.clip);
  const right = split(p, id, t);
  const at = p.tracks.find((x) => x.id === f.track.id)!;
  const i = at.clips.findIndex((c) => c.id === (right ?? id));
  const still = { ...base, id: uid(), still: true, in: src, span: 0, dur: 2, speed: 1, curve: null, reverse: false, trans: null, animIn: '', animOut: '', muted: true, start: !right && t <= base.start + base.dur / 2 ? base.start : t };
  settleAt(still, clamp(t - base.start, 0, base.dur));
  if (f.track.kind === 'main') at.clips.splice(right || t > base.start + base.dur / 2 ? (right ? i : i + 1) : i, 0, still);
  else {
    // Too close to an end to cut: the still goes before or after the whole clip.
    if (!right) still.start = t > base.start + base.dur / 2 ? clipEnd(base) : base.start;
    for (const c of at.clips) if (c.start >= still.start - 1e-3) c.start += 2;
    at.clips.push(still);
  }
  return still.id;
};

export const setSpeed = (p: Project, id: string, speed: number, curve: [number, number][] | null = null) => {
  const f = findClip(p, id);
  if (!f || !isTimed(f.clip)) return;
  const was = structuredClone(f.clip);
  f.clip.speed = clamp(speed, 0.1, 16);
  f.clip.curve = curve;
  retime(f.clip);
  followPicture(was, f.clip);
  fixOverlap(f.track, f.clip);
};
/** Plays a clip the other way round. What moves over it stays with the pictures it was made for. */
export const reverse = (p: Project, id: string) => {
  const c = findClip(p, id)?.clip;
  if (!c || !isTimed(c)) return;
  const was = structuredClone(c);
  c.reverse = !c.reverse;
  followPicture(was, c);
};

/** Pushes later clips right when one grew. */
const fixOverlap = (t: Track, c: Clip) => {
  if (t.kind === 'main') return;
  const later = t.clips.filter((x) => x.id !== c.id && x.start > c.start).sort((a, b) => a.start - b.start);
  let end = clipEnd(c);
  for (const x of later) { if (x.start < end) x.start = end; end = clipEnd(x); }
};

export const detachAudio = (p: Project, id: string) => {
  const f = findClip(p, id);
  if (!f || f.clip.kind !== 'video') return null;
  const c: Clip = { ...structuredClone(f.clip), id: uid(), kind: 'audio', from: f.clip.id, trans: null, effect: '', filter: '', kf: f.clip.kf.volume ? { volume: structuredClone(f.clip.kf.volume) } : {} };
  f.clip.muted = true;
  place(p, c);
  return c.id;
};

/** A clip whose voice was found keeps only that, and what was behind it gets a sound clip of its own beside it. */
export const splitParts = (p: Project, id: string): string | null => {
  const f = findClip(p, id); if (!f?.clip.parts) return null; const { id: file, voice, back } = f.clip.parts;
  const c: Clip = { ...structuredClone(f.clip), id: uid(), kind: 'audio', trans: null, effect: '', filter: '', voice: 'none', kf: f.clip.kf.volume ? { volume: structuredClone(f.clip.kf.volume) } : {}, parts: { id: file, voice: 0, back: back || 1 } };
  delete c.from; delete c.voiceAmount; delete c.voiceMore; delete c.enhance; delete c.even; f.clip.parts = { id: file, voice: voice || 1, back: 0 }; place(p, c); return c.id;
};

/** The sound that was taken off a video clip, or what is left of it. */
export const soundsOff = (p: Project, id: string): Clip[] => p.tracks.flatMap((t) => (t.kind === 'audio' && !t.locked ? t.clips.filter((c) => c.from === id) : []));
/** Puts it back: the clip sounds again as loud as its sound was, and the clip of its own goes. */
export const recoverAudio = (p: Project, id: string): boolean => {
  const f = findClip(p, id), l = soundsOff(p, id); if (!f || !l.length) return false;
  f.clip.muted = false; f.clip.volume = l[0].volume; if (l[0].kf.volume) f.clip.kf.volume = structuredClone(l[0].kf.volume); else delete f.clip.kf.volume;
  for (const t of p.tracks) t.clips = t.clips.filter((c) => !l.includes(c)); return true;
};

/** Cuts main-track clips so every cut lands on a beat. */
export const cutToBeats = (p: Project, beats: number[], every = 2) => {
  const pts = beats.filter((_, i) => i % every === 0);
  let t = 0;
  for (const c of mainTrack(p).clips) {
    const want = pts.find((b) => b > t + 0.35);
    if (want === undefined) break;
    const target = want - t;
    if (isTimed(c)) {
      const k = stretch(c);
      const len = p.assets.find((a) => a.id === c.assetId)?.duration ?? c.in + c.span;
      const span = Math.min(target / k, len - c.in);
      c.span = span; retime(c);
    } else c.dur = target;
    c.start = t; t += c.dur;
  }
};

/** Removes quiet stretches from a clip. `loud(src)` says whether the source is audible there. */
export const removeSilence = (p: Project, id: string, peaks: ArrayLike<number>, rate: number, threshold = 0.05, minGap = 0.35, pad = 0.08) => {
  const f = findClip(p, id);
  if (!f || !isTimed(f.clip) || f.clip.reverse || f.clip.curve) return 0;
  const c = f.clip;
  const a = Math.floor(c.in * rate), b = Math.min(peaks.length, Math.ceil((c.in + c.span) * rate));
  const keep: [number, number][] = [];
  let s = -1, quiet = 0;
  for (let i = a; i <= b; i++) {
    const loud = i < b && peaks[i] / 255 > threshold;
    if (loud) { if (s < 0) s = i; quiet = 0; } else if (s >= 0 && (++quiet > minGap * rate || i === b)) { keep.push([s / rate, (i - quiet + 1) / rate]); s = -1; quiet = 0; }
  }
  const ranges = keep.map(([x, y]) => [Math.max(c.in, x - pad), Math.min(c.in + c.span, y + pad)] as const).filter(([x, y]) => y - x > 0.12);
  if (!ranges.length || (ranges.length === 1 && ranges[0][1] - ranges[0][0] > c.span - 0.05)) return 0;
  const before = c.dur;
  const pieces = ranges.map(([x, y]) => retime({ ...structuredClone(c), id: uid(), in: x, span: y - x, trans: null, kf: sliceKeys(c.kf, (x - c.in) / c.speed, (y - c.in) / c.speed) }));
  let t = c.start;
  for (const q of pieces) { q.start = t; t += q.dur; }
  f.track.clips.splice(f.index, 1, ...pieces);
  return before - pieces.reduce((q, x) => q + x.dur, 0);
};

export const parseSrt = (s: string) => {
  const ts = (x: string) => { const m = x.match(/(?:(\d+):)?(\d+):(\d+)[,.](\d+)/); return m ? +(m[1] ?? 0) * 3600 + +m[2] * 60 + +m[3] + +m[4].padEnd(3, '0') / 1000 : 0; };
  return s.replace(/\r/g, '').split(/\n\n+/).flatMap((b) => {
    const ls = b.split('\n'), i = ls.findIndex((l) => l.includes('-->'));
    if (i < 0) return [];
    const [a, z] = ls[i].split('-->');
    const text = ls.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim();
    return text ? [{ start: ts(a), end: ts(z), text }] : [];
  });
};

export const toSrt = (p: Project) => {
  const f = (t: number) => { const ms = Math.round(t * 1000), z = (n: number, w = 2) => String(Math.floor(n)).padStart(w, '0'); return `${z(ms / 3600000)}:${z((ms / 60000) % 60)}:${z((ms / 1000) % 60)},${z(ms % 1000, 3)}`; };
  return p.tracks.flatMap((t) => t.clips).filter((c) => c.kind === 'text').sort((a, b) => a.start - b.start)
    .map((c, i) => `${i + 1}\n${f(c.start)} --> ${f(clipEnd(c))}\n${c.text!.text}\n`).join('\n');
};

// ---------- what stands in front of what ----------
const flat = (t: Track) => t.kind !== 'main' && t.kind !== 'audio';
const meets = (a: Clip, b: Clip) => a.start < clipEnd(b) - 1e-6 && clipEnd(a) > b.start + 1e-6;
/** A surface in a scene, and whether two things lie on the same one. */
const plate = (c: Clip) => !!c.solid && !!c.space?.on;
const oneSheet = (a: Clip, b: Clip) => !!a.space?.on && a.space.on === b.space?.on;
export interface Layer { track: Track; clip: Clip }
/** The layers that are seen together with a clip, the front one first, the clip's own among them. A track of captions counts as one. */
export const layersWith = (p: Project, c: Clip): Layer[] => [...p.tracks].reverse().filter((t) => t.kind !== 'audio').flatMap((track) => { const clip = track.clips.includes(c) ? c : track.clips.find((d) => meets(d, c)); return clip ? [{ track, clip }] : []; });
/** Takes a clip's layer out and puts it right over or right under another track. A clip that shares its track gets one of its own, unless everything on it is meant. */
const beside = (p: Project, c: Clip, past: Track, over: boolean) => {
  let t = p.tracks.find((k) => k.clips.includes(c))!;
  if (t.clips.length > 1 && !t.clips.every((d) => d.caption)) { t.clips.splice(t.clips.indexOf(c), 1); t = { ...newTrack(t.kind), muted: t.muted, hidden: t.hidden, clips: [c] }; } else p.tracks.splice(p.tracks.indexOf(t), 1);
  t.level = heightOf(past); p.tracks.splice(p.tracks.indexOf(past) + (over ? 1 : 0), 0, t);
};
/** A sheet has no thickness, so what lies on a surface is drawn after it: whichever of the two was moved takes the other along. */
const keepSheet = (p: Project, c: Clip) => {
  if (!c.space?.on) return; const at = (d: Clip) => p.tracks.findIndex((t) => t.clips.includes(d)), all = p.tracks.flatMap((t) => (flat(t) ? t.clips.filter((d) => d !== c && oneSheet(c, d) && meets(c, d)) : []));
  if (plate(c)) { for (const d of all.filter((q) => at(q) < at(c)).reverse()) beside(p, d, p.tracks[at(c)], true); } else for (const d of all.filter((q) => plate(q) && at(q) > at(c))) beside(p, d, p.tracks[at(c)], false);
};
/** Puts a clip's layer right over or right under another layer, or right over the main video. Returns false when it lies there already. */
export const stack = (p: Project, id: string, by: string, over: boolean): boolean => {
  const f = findClip(p, id), past = p.tracks.find((t) => t.id === by); if (!f || !flat(f.track) || !past || past.kind === 'audio' || past === f.track || (past.kind === 'main' && !over)) return false;
  const was = layersWith(p, f.clip).map((l) => l.clip.id).join();
  if (past.kind === 'main') { const low = p.tracks.find((t) => flat(t) && t !== f.track); if (!low) return false; beside(p, f.clip, low, false); } else beside(p, f.clip, past, over);
  keepSheet(p, f.clip); return was !== layersWith(p, f.clip).map((l) => l.clip.id).join();
};
/** Every layer of the whole timeline, the front one first and the main video last. What shares a row there stands together, the earliest first; a row of captions counts as one. */
export const layersAll = (p: Project): Layer[] => [...p.tracks].reverse().filter((t) => t.kind !== 'audio').flatMap((track) => (track.kind !== 'main' && track.clips.every((c) => c.caption) ? track.clips.slice(0, 1) : [...track.clips].sort((a, b) => a.start - b.start)).map((clip) => ({ track, clip })));
const orderOf = (p: Project) => p.tracks.filter((t) => t.kind !== 'audio').map((t) => t.clips.map((c) => c.id).join()).join('|');
/** Like `stack`, but it counts where a layer stands among all of them, also among those it never meets. */
export const lay = (p: Project, id: string, by: string, over: boolean): boolean => {
  const f = findClip(p, id), past = p.tracks.find((t) => t.id === by); if (!f || !flat(f.track) || !past || past.kind === 'audio' || (past === f.track && (past.clips.length < 2 || past.clips.every((c) => c.caption)))) return false;
  const was = orderOf(p), low = past.kind === 'main' ? p.tracks.find((t) => flat(t) && (t !== f.track || t.clips.length > 1)) : null; if (past.kind === 'main' && !low) return false;
  beside(p, f.clip, low ?? past, low ? false : over); keepSheet(p, f.clip); return was !== orderOf(p);
};

export type Laid = 'effect' | 'filter' | 'adjust';
/** What of a layer over everything a clip can wear by itself. */
export const takes = (c: Clip): Laid[] => (c.kind === 'video' || c.kind === 'image' ? ['effect', 'filter', 'adjust'] : c.kind === 'text' || c.kind === 'sticker' ? ['effect'] : []);
const adjusted = (c: Clip) => !!c.grade || Object.values(c.adjust).some(Boolean);
export const laid = (c: Clip): Laid[] => [...(c.effect ? ['effect' as const] : []), ...(c.filter ? ['filter' as const] : []), ...(c.kind === 'fx' && adjusted(c) ? ['adjust' as const] : [])];
/** Hands an effect, a filter or a correction with all its settings from one clip to another; keys keep their moments. */
const hand = (from: Clip, to: Clip, what: Laid) => {
  const by = from.start - to.start; for (const key of KF_PROPS) if (key === `${what}Amount` || (what === 'adjust' && key.startsWith('adjust.'))) { const ks = from.kf[key]; delete to.kf[key]; delete from.kf[key]; if (ks?.length) to.kf[key] = ks.map((k) => ({ ...k, t: Math.max(0, k.t + by) })); }
  if (what === 'filter') { to.filter = from.filter; to.filterAmount = from.filterAmount; from.filter = ''; from.filterAmount = 1; }
  else if (what === 'effect') { to.effect = from.effect; to.effectAmount = from.effectAmount; for (const k of ['effectSpeed', 'effectSize', 'effectWay', 'effectLabel', 'tones'] as const) { delete to[k]; if (from[k] !== undefined) Object.assign(to, { [k]: from[k] }); delete from[k]; } from.effect = ''; }
  else { to.adjust = { ...from.adjust }; if (from.grade) to.grade = from.grade; else delete to.grade; if (from.adjustAmount !== undefined) to.adjustAmount = from.adjustAmount; else delete to.adjustAmount; from.adjust = { ...ZERO_ADJUST }; delete from.grade; delete from.adjustAmount; }
};
/** Puts what a layer does, or what a clip wears (`what`), on one other clip alone. An empty layer goes away. Returns what was handed over. */
export const wearOn = (p: Project, id: string, on: string, what?: Laid): Laid[] => {
  const f = findClip(p, id), g = findClip(p, on); if (!f || !g || f.clip === g.clip || (f.clip.kind === 'fx' && f.clip.mask.shape !== 'none')) return [];
  const can = takes(g.clip), l = laid(f.clip).filter((k) => can.includes(k) && (!what || k === what)), all = g.clip.caption ? g.track.clips : [g.clip];
  for (const k of l) for (const c of all) hand(c === all[all.length - 1] ? f.clip : structuredClone(f.clip), c, k);
  if (f.clip.kind === 'fx' && !laid(f.clip).length) f.track.clips.splice(f.track.clips.indexOf(f.clip), 1); return l;
};
/** Takes an effect or a filter off a clip and makes it a layer over everything below it, as long as the clip: right over or under the given row. Returns the layer's id. */
export const takeOff = (p: Project, id: string, what: Laid, by?: string, over = true): string | null => {
  const f = findClip(p, id); if (!f || !laid(f.clip).includes(what)) return null; const past = p.tracks.find((t) => t.id === by) ?? f.track, c = newClip('fx', { start: f.clip.start, dur: f.clip.dur, span: f.clip.dur }), t = { ...newTrack('fx'), clips: [c] }; hand(f.clip, c, what);
  const low = past.kind === 'main' ? p.tracks.find(flat) : null, next = low ?? past; if (next.kind !== 'main') t.level = heightOf(next); p.tracks.splice(p.tracks.indexOf(next) + (low || (!over && next.kind !== 'main') ? 0 : 1), 0, t); return c.id;
};

/** Moves a clip one layer forwards or backwards, or all the way. Returns false when it is already there. */
export const restack = (p: Project, id: string, to: 'up' | 'down' | 'top' | 'bottom'): boolean => {
  const f = findClip(p, id); if (!f || !flat(f.track)) return false; const up = to === 'up' || to === 'top', all = p.tracks.filter(flat), at = all.indexOf(f.track);
  // Only layers it meets count, and not what goes along with it.
  const near = (t: Track) => { const l = t.clips.filter((c) => meets(c, f.clip)); return l.length > 0 && !l.every((c) => oneSheet(c, f.clip) && (up ? plate(f.clip) : plate(c))); };
  const beyond = (up ? all.slice(at + 1) : all.slice(0, at).reverse()).filter(near); if (!beyond.length) return false;
  beside(p, f.clip, to === 'up' || to === 'down' ? beyond[0] : beyond[beyond.length - 1], up); keepSheet(p, f.clip); return true;
};

/** Cuts a clip at several timeline times, for scene changes. Returns how many cuts were made. */
export const splitAt = (p: Project, id: string, times: number[]): number => {
  let n = 0;
  for (const t of [...times].sort((a, b) => b - a)) if (split(p, id, t)) n++;
  return n;
};
