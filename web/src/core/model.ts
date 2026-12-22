// The project document. Plain JSON, no classes: it is saved to IndexedDB, sent to
// the engine worker, and read by the phone apps exactly as it is.

import type { Template } from './template.ts';
import type { Word } from './words.ts';

export type AssetKind = 'video' | 'image' | 'audio';

export interface Asset {
  id: string;
  kind: AssetKind;
  name: string;
  size: number;
  duration: number; // seconds, 0 for images
  width: number; // display size, after rotation
  height: number;
  rotation: number; // clockwise degrees stored in the file
  fps: number;
  hasAudio: boolean;
  codec: string;
  builtin?: boolean;
}

export type ClipKind = 'video' | 'image' | 'audio' | 'text' | 'sticker' | 'fx';
export type TrackKind = 'main' | 'overlay' | 'text' | 'fx' | 'audio';

/** `part`: which stretch of the ease the segment after this key covers, when a cut took the rest. */
export interface Key { t: number; v: number; e: 'linear' | 'ease' | 'hold'; part?: [number, number] }
export type KfProp = 'x' | 'y' | 'scale' | 'rotation' | 'opacity' | 'volume' | 'filterAmount' | 'effectAmount' | 'adjustAmount' | MaskProp;
export type MaskProp = 'maskX' | 'maskY' | 'maskW' | 'maskH' | 'maskR' | 'maskF';
/** Strengths and masks that change over time. `live` works them out before a clip is drawn. */
export const LIVE_PROPS: KfProp[] = ['filterAmount', 'effectAmount', 'adjustAmount', 'maskX', 'maskY', 'maskW', 'maskH', 'maskR', 'maskF'];
export const KF_PROPS: KfProp[] = ['x', 'y', 'scale', 'rotation', 'opacity', 'volume', ...LIVE_PROPS];

export interface Adjust {
  exposure: number; contrast: number; saturation: number; temp: number; tint: number;
  highlights: number; shadows: number; fade: number; vignette: number; sharpen: number; grain: number;
}
export const ZERO_ADJUST: Adjust = {
  exposure: 0, contrast: 0, saturation: 0, temp: 0, tint: 0,
  highlights: 0, shadows: 0, fade: 0, vignette: 0, sharpen: 0, grain: 0,
};

/** Finer colour work. Every part may be missing. The engine turns all of it into one lookup table (core/grade.ts). */
export interface Grade {
  curves?: Partial<Record<CurveId, [number, number][]>>; // points from 0,0 to 1,1; the straight line when missing
  wheels?: Partial<Record<WheelId, [number, number, number]>>; // push towards a colour (across, down, from the middle of the circle) and brightness, -1..1
  hsl?: [number, number, number][]; // hue, saturation, brightness, -1..1, one row for each of HUES
  lut?: { id: string; amount: number }; // a colour table from a file, one of Project.files
}
export type CurveId = 'm' | 'r' | 'g' | 'b';
export type WheelId = 'lo' | 'mid' | 'hi';

export type MaskShape = 'none' | 'linear' | 'mirror' | 'circle' | 'rect' | 'heart' | 'star';
export interface Mask { shape: MaskShape; x: number; y: number; w: number; h: number; rotation: number; feather: number; invert: boolean; round?: number } // round: corners of `rect`, 0 to 1

export interface Chroma { on: boolean; color: string; similarity: number; smooth: number }

export type Blend = 'normal' | 'screen' | 'add' | 'multiply' | 'lighten' | 'darken' | 'overlay' | 'softlight' | 'hardlight' | 'dodge' | 'burn' | 'difference';
export type Voice = 'none' | 'deep' | 'high' | 'echo' | 'robot' | 'radio';

export interface TextStyle {
  text: string; font: string; size: number; weight: number; color: string;
  align: 'left' | 'center' | 'right'; lineHeight: number; spacing: number;
  strokeColor: string; stroke: number;
  bg: string; bgOn: boolean; bgRadius: number;
  shadow: number; shadowColor: string;
  gradient: string; // second colour, '' for none
  highlight: string; // colour of the spoken word in karaoke animation
  upper: boolean; italic: boolean;
}

/** A place a template left open. Clips with the same number show the same file. */
export interface Place { n: number; dur: number; aspect?: number; curve?: [number, number][] | null } // aspect: width over height of the place, when it is not the whole picture

export interface Clip {
  id: string;
  kind: ClipKind;
  assetId?: string;
  start: number; // timeline seconds
  dur: number; // timeline seconds
  in: number; // source seconds
  span: number; // source seconds consumed, 0 for stills
  speed: number;
  curve: [number, number][] | null; // [position 0..1 in the source span, speed]
  reverse: boolean;
  still: boolean; // freeze frame: shows `in` for `dur`
  keepPitch: boolean;
  volume: number; fadeIn: number; fadeOut: number; muted: boolean; voice: Voice;
  x: number; y: number; scale: number; rotation: number; opacity: number;
  flipH: boolean; flipV: boolean;
  fit: 'contain' | 'cover';
  crop: { l: number; t: number; r: number; b: number };
  adjust: Adjust;
  filter: string; filterAmount: number;
  effect: string; effectAmount: number;
  blend: Blend;
  mask: Mask;
  chroma: Chroma;
  cutout: boolean; // remove the background around people
  animIn: string; animInDur: number; animOut: string; animOutDur: number; animLoop: string;
  trans: { id: string; dur: number } | null; // transition from the previous main-track clip
  kf: Partial<Record<KfProp, Key[]>>;
  text?: TextStyle;
  caption?: boolean; // made in the captions panel, so all captions can be styled together
  words?: Word[]; // when each word of the text is spoken, in seconds from the clip's start; read them with wordsOf()
  sticker?: string; // emoji, or "shape:<name>:<colour>"
  // Left out when not used, so big projects stay small.
  group?: string; // clips with the same mark are chosen, moved, trimmed and deleted together
  off?: boolean; // stays on the timeline but is neither seen nor heard
  adjustAmount?: number; // strength of all adjustments together, 1 when missing
  grade?: Grade; // curves, single colours and a colour table
  place?: Place; // from a template; without assetId it is still waiting for a file
  solid?: string; // a plain colour instead of a file
  tones?: [string, string]; // dark and light colour of the two-tone effects
  effectSpeed?: number; effectSize?: number; // further settings of the effect, as a multiple, 1 when missing
}

/** `level`: where a picture track stands among the others when it was moved up or down; its kind decides when missing. */
export interface Track { id: string; kind: TrackKind; level?: number; muted: boolean; hidden: boolean; locked: boolean; clips: Clip[] }

export interface Background { type: 'color' | 'blur' | 'gradient' | 'image'; color: string; color2: string; assetId?: string }

/** Small files that are not footage: colour tables and fonts. Kept next to the media, by id. */
export interface Extra { id: string; kind: 'lut' | 'font'; name: string; size: number }

export interface Project {
  v: 1;
  id: string;
  name: string;
  created: number;
  modified: number;
  width: number; height: number; fps: number;
  bg: Background;
  assets: Asset[];
  files: Extra[];
  tracks: Track[]; // back to front for visual tracks; audio tracks after them
  markers: number[];
  thumb?: string;
  linked: boolean; // texts, sounds and overlays follow the main clip under them (core/link.ts)
  gaps: boolean; // the main track may have empty stretches, which show the background
  template?: Template; // what the open places came from, so it can be fitted to other music
}

let n = 0;
export const uid = (p = 'c') => p + Date.now().toString(36) + (n++).toString(36) + Math.random().toString(36).slice(2, 6);

export const RATIOS: { id: string; w: number; h: number; hint: string }[] = [
  { id: '9:16', w: 1080, h: 1920, hint: 'Reels, Shorts' },
  { id: '16:9', w: 1920, h: 1080, hint: 'YouTube' },
  { id: '1:1', w: 1080, h: 1080, hint: 'Square' },
  { id: '4:5', w: 1080, h: 1350, hint: 'Feed' },
  { id: '3:4', w: 1080, h: 1440, hint: 'Portrait' },
  { id: '4:3', w: 1440, h: 1080, hint: 'Classic' },
  { id: '21:9', w: 2520, h: 1080, hint: 'Cinema' },
];

export const newTrack = (kind: TrackKind): Track => ({ id: uid('t'), kind, muted: false, hidden: false, locked: false, clips: [] });

export const newProject = (name = 'Untitled', ratio = '9:16'): Project => {
  const r = RATIOS.find((x) => x.id === ratio) ?? RATIOS[0];
  return {
    v: 1, id: uid('p'), name, created: Date.now(), modified: Date.now(),
    width: r.w, height: r.h, fps: 30,
    bg: { type: 'color', color: '#000000', color2: '#30343c' },
    assets: [], files: [], tracks: [newTrack('main')], markers: [], linked: true, gaps: false,
  };
};

export const DEFAULT_TEXT: TextStyle = {
  text: 'Add your words', font: 'Geist', size: 88, weight: 700, color: '#ffffff', align: 'center',
  lineHeight: 1.15, spacing: 0, strokeColor: '#000000', stroke: 0, bg: '#000000', bgOn: false, bgRadius: 0.25,
  shadow: 0.35, shadowColor: '#000000', gradient: '', highlight: '#ffd23f', upper: false, italic: false,
};

export const newClip = (kind: ClipKind, o: Partial<Clip> = {}): Clip => ({
  id: uid(), kind, start: 0, dur: 3, in: 0, span: 0, speed: 1, curve: null, reverse: false, still: false, keepPitch: true,
  volume: 1, fadeIn: 0, fadeOut: 0, muted: false, voice: 'none',
  x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, flipH: false, flipV: false, fit: 'contain',
  crop: { l: 0, t: 0, r: 0, b: 0 },
  adjust: { ...ZERO_ADJUST }, filter: '', filterAmount: 1, effect: '', effectAmount: 0.6, blend: 'normal',
  mask: { shape: 'none', x: 0, y: 0, w: 0.6, h: 0.6, rotation: 0, feather: 0.05, invert: false },
  chroma: { on: false, color: '#00ff00', similarity: 0.35, smooth: 0.1 },
  cutout: false,
  animIn: '', animInDur: 0.5, animOut: '', animOutDur: 0.5, animLoop: '',
  trans: null, kf: {}, ...o,
});

/** A deep copy of plain data, several times faster than structuredClone. Anything that is not a plain object is shared. */
export const twin = <T>(v: T): T => {
  if (Array.isArray(v)) { const o = new Array(v.length); for (let i = 0; i < v.length; i++) o[i] = twin(v[i]); return o as T; }
  if (!v || typeof v !== 'object' || Object.getPrototypeOf(v) !== Object.prototype) return v;
  const o = { ...v } as Record<string, unknown>; // copying in one go keeps the shape and is far faster than field by field
  for (const k in o) { const x = o[k]; if (typeof x === 'object' && x) o[k] = twin(x); }
  return o as T;
};

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const isVisual = (k: TrackKind) => k !== 'audio';
export const isTimed = (c: Clip) => (c.kind === 'video' || c.kind === 'audio') && !c.still;
export const clipEnd = (c: Clip) => c.start + c.dur;
export const projectDuration = (p: Project) => {
  let d = 0;
  for (const t of p.tracks) for (const c of t.clips) d = Math.max(d, clipEnd(c));
  return d;
};
export const mainTrack = (p: Project) => p.tracks.find((t) => t.kind === 'main')!;
export const assetOf = (p: Project, c: Clip) => (c.assetId ? p.assets.find((a) => a.id === c.assetId) : undefined);
export const findClip = (p: Project, id: string | null | undefined): { clip: Clip; track: Track; index: number } | null => {
  if (id) for (const track of p.tracks) {
    const index = track.clips.findIndex((c) => c.id === id);
    if (index >= 0) return { clip: track.clips[index], track, index };
  }
  return null;
};

// ---------- time mapping ----------

const STEPS = 200;
const curveCache = new WeakMap<object, { inv: Float64Array; total: number }>();

export const curveSpeed = (curve: [number, number][], u: number) => {
  if (u <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [x1, y1] = curve[i];
    if (u <= x1) {
      const [x0, y0] = curve[i - 1];
      const k = x1 === x0 ? 1 : (u - x0) / (x1 - x0);
      const s = k * k * (3 - 2 * k);
      return y0 + (y1 - y0) * s;
    }
  }
  return curve[curve.length - 1][1];
};

/** Cumulative timeline time (for a 1-second source) at each step of the curve. */
const curveTable = (curve: [number, number][]) => {
  let t = curveCache.get(curve);
  if (!t) {
    const inv = new Float64Array(STEPS + 1);
    for (let i = 0; i < STEPS; i++) inv[i + 1] = inv[i] + 1 / STEPS / Math.max(0.05, curveSpeed(curve, (i + 0.5) / STEPS));
    t = { inv, total: inv[STEPS] };
    curveCache.set(curve, t);
  }
  return t;
};

/** Timeline seconds per source second. */
export const stretch = (c: Clip) => (c.curve ? curveTable(c.curve).total : 1 / c.speed);

export const retime = (c: Clip) => {
  if (isTimed(c)) c.dur = Math.max(1 / 60, c.span * stretch(c));
  return c;
};

/** Fraction of the source span reached after `local` timeline seconds. May leave 0..1 outside the clip. */
export const spanFraction = (c: Clip, local: number) => {
  const f = local / c.dur;
  if (!c.curve || f <= 0 || f >= 1) return f;
  const { inv, total } = curveTable(c.curve);
  const x = f * total;
  let lo = 0, hi = STEPS;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (inv[m] <= x) lo = m; else hi = m; }
  return (lo + (x - inv[lo]) / (inv[hi] - inv[lo])) / STEPS;
};

/** Source time shown at timeline time t. */
export const sourceTime = (c: Clip, t: number) => {
  if (!isTimed(c)) return c.in;
  let u = spanFraction(c, t - c.start);
  if (c.reverse) u = 1 - u;
  return c.in + u * c.span;
};

/** Timeline time at which a clip shows source second `s`. */
export const timelineTime = (c: Clip, s: number) => {
  let u = (s - c.in) / (c.span || 1);
  if (c.reverse) u = 1 - u;
  if (!c.curve) return c.start + u * c.dur;
  let lo = 0, hi = c.dur;
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (spanFraction(c, m) < u) lo = m; else hi = m; }
  return c.start + lo;
};

/** Speed at a point of the clip, for pitch and for the speed badge. */
export const speedAt = (c: Clip, local: number) => (c.curve ? curveSpeed(c.curve, clamp(spanFraction(c, local), 0, 1)) : c.speed);

// ---------- keyframes ----------

export const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

/** How far the value has gone, 0..1, when `k` of the time between two keys has passed. */
const along = (a: Key, k: number) => {
  if (a.e !== 'ease') return k;
  if (!a.part) return ease(k);
  const [x, y] = a.part, from = ease(x), to = ease(y);
  return to - from < 1e-9 ? k : (ease(x + (y - x) * k) - from) / (to - from);
};
/** Cuts keys at a time so that both sides keep moving exactly as before. */
export const cutKeys = (ks: Key[], t: number): [Key[], Key[]] => {
  const i = ks.findIndex((k) => k.t > t + 1e-9), a = ks[(i < 0 ? ks.length : i) - 1], b = ks[i];
  if (!a) return [[{ t, v: ks[0].v, e: 'linear' }], [{ t: 0, v: ks[0].v, e: 'linear' }, ...ks.map((k) => ({ ...k, t: k.t - t }))]];
  if (!b) return [ks.filter((k) => k.t <= t), [{ ...a, t: 0 }]];
  const k = (t - a.t) / (b.t - a.t), v = a.e === 'hold' ? a.v : a.v + (b.v - a.v) * along(a, k), [x, y] = a.part ?? [0, 1], m = x + (y - x) * k;
  const l = a.e === 'ease' ? { part: [x, m] as [number, number] } : {}, r = a.e === 'ease' ? { part: [m, y] as [number, number] } : {};
  return [k < 1e-6 ? ks.slice(0, i) : [...ks.slice(0, i - 1), { ...a, ...l }, { t, v, e: 'linear' }], [{ t: 0, v, e: a.e, ...r }, ...ks.slice(i).map((q) => ({ ...q, t: q.t - t }))]];
};

const MASK: Record<MaskProp, 'x' | 'y' | 'w' | 'h' | 'rotation' | 'feather'> = { maskX: 'x', maskY: 'y', maskW: 'w', maskH: 'h', maskR: 'rotation', maskF: 'feather' };
const isMask = (k: KfProp): k is MaskProp => k in MASK;
/** The plain value of something that can have keys, and a way to set it. */
export const baseOf = (c: Clip, prop: KfProp): number => (isMask(prop) ? c.mask[MASK[prop]] : prop === 'adjustAmount' ? c.adjustAmount ?? 1 : c[prop]);
export const putBase = (c: Clip, prop: KfProp, v: number) => { if (isMask(prop)) c.mask[MASK[prop]] = v; else c[prop] = v; };

/** The clip as it is at a moment, with moving strengths and masks worked out. The clip itself when nothing of it moves. */
export const live = (c: Clip, local: number): Clip => {
  let o: Clip | null = null;
  for (const k of LIVE_PROPS) if (c.kf[k]?.length) { o ??= { ...c, mask: { ...c.mask } }; putBase(o, k, keyed(c, k, local)); }
  return o ?? c;
};

export const keyed = (c: Clip, prop: KfProp, local: number): number => {
  const ks = c.kf[prop];
  if (!ks || !ks.length) return baseOf(c, prop);
  if (local <= ks[0].t) return ks[0].v;
  for (let i = 1; i < ks.length; i++) {
    const b = ks[i];
    if (local < b.t) {
      const a = ks[i - 1];
      if (a.e === 'hold') return a.v;
      const k = (local - a.t) / (b.t - a.t || 1);
      return a.v + (b.v - a.v) * along(a, k);
    }
  }
  return ks[ks.length - 1].v;
};

export const fmtTime = (s: number, fps = 0) => {
  s = Math.max(0, s);
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  const base = `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  if (!fps) return base;
  return `${base}.${String(Math.floor((s % 1) * fps + 1e-6)).padStart(2, '0')}`;
};
