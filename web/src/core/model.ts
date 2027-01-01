// The project document. Plain JSON, no classes: it is saved to IndexedDB, sent to
// the engine worker, and read by the phone apps exactly as it is.

import type { PieceSets } from './pieces.ts';
import type { Follow } from './follow.ts';
import type { CoverPic } from './cover.ts';
import type { Collage } from './collage.ts';
import type { Mend } from './relight.ts';
import type { Steady } from './steady.ts';
import type { Worn } from './wear.ts';
import type { Template } from './template.ts';
import type { Word } from './words.ts';
import type { Spot } from './spots.ts';
import { type EaseId, type Handles, shape } from './ease.ts';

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

/**
 * A value at a moment of a clip, in seconds from its start, and how it moves on from there (core/ease.ts, `b` for a free curve).
 * A cut or a reversed clip can leave only a stretch of a movement: `part` says from where to where in it, `of` between which
 * two values the whole movement went. The values of the keys themselves always win, so they can still be changed.
 */
export interface Key { t: number; v: number; e: EaseId; b?: Handles; part?: [number, number]; of?: [number, number] }
export type KfProp =
  | 'x' | 'y' | 'scale' | 'rotation' | 'opacity' | 'volume' | 'filterAmount' | 'effectAmount' | 'adjustAmount'
  | 'maskX' | 'maskY' | 'maskW' | 'maskH' | 'maskR' | 'maskF'
  | 'cropL' | 'cropT' | 'cropR' | 'cropB' | `adjust.${keyof Adjust}` | 'chroma.similarity' | 'chroma.smooth'
  | 'text.size' | 'text.spacing' | 'text.lineHeight' | 'text.stroke' | 'text.shadow' | 'text.color' | 'text.gradient' | 'text.strokeColor' | 'text.bg';
type Part = 'crop' | 'mask' | 'adjust' | 'chroma' | 'text';
/** `on`: the part of the clip that holds the value, '' for the clip itself. Colours are kept in keys as one number, 0xrrggbb. */
interface Prop { on: Part | ''; k: string; min: number; max: number; colour?: boolean }
const P = (on: Prop['on'], k: string, min = -Infinity, max = Infinity): Prop => ({ on, k, min, max }), INK = (k: string): Prop => ({ on: 'text', k, min: 0, max: 0xffffff, colour: true });
export const PROPS: Record<KfProp, Prop> = {
  x: P('', 'x'), y: P('', 'y'), scale: P('', 'scale', 0), rotation: P('', 'rotation'), opacity: P('', 'opacity', 0, 1), volume: P('', 'volume', 0, 8),
  filterAmount: P('', 'filterAmount', 0, 1), effectAmount: P('', 'effectAmount', 0, 1), adjustAmount: P('', 'adjustAmount', 0, 1),
  maskX: P('mask', 'x'), maskY: P('mask', 'y'), maskW: P('mask', 'w', 0.001), maskH: P('mask', 'h', 0.001), maskR: P('mask', 'rotation'), maskF: P('mask', 'feather', 0, 1),
  cropL: P('crop', 'l', 0, 0.98), cropT: P('crop', 't', 0, 0.98), cropR: P('crop', 'r', 0, 0.98), cropB: P('crop', 'b', 0, 0.98),
  'adjust.exposure': P('adjust', 'exposure', -1, 1), 'adjust.contrast': P('adjust', 'contrast', -1, 1), 'adjust.saturation': P('adjust', 'saturation', -1, 1), 'adjust.temp': P('adjust', 'temp', -1, 1), 'adjust.tint': P('adjust', 'tint', -1, 1),
  'adjust.highlights': P('adjust', 'highlights', -1, 1), 'adjust.shadows': P('adjust', 'shadows', -1, 1), 'adjust.fade': P('adjust', 'fade', 0, 1), 'adjust.vignette': P('adjust', 'vignette', 0, 1), 'adjust.sharpen': P('adjust', 'sharpen', 0, 1), 'adjust.grain': P('adjust', 'grain', 0, 1),
  'adjust.bright': P('adjust', 'bright', -1, 1), 'adjust.whites': P('adjust', 'whites', -1, 1), 'adjust.blacks': P('adjust', 'blacks', -1, 1), 'adjust.brilliance': P('adjust', 'brilliance', -1, 1), 'adjust.clarity': P('adjust', 'clarity', -1, 1),
  'chroma.similarity': P('chroma', 'similarity', 0, 1), 'chroma.smooth': P('chroma', 'smooth', 0, 1),
  'text.size': P('text', 'size', 4, 1000), 'text.spacing': P('text', 'spacing', -0.5, 3), 'text.lineHeight': P('text', 'lineHeight', 0.3, 5), 'text.stroke': P('text', 'stroke', 0, 1), 'text.shadow': P('text', 'shadow', 0, 1),
  'text.color': INK('color'), 'text.gradient': INK('gradient'), 'text.strokeColor': INK('strokeColor'), 'text.bg': INK('bg'),
};
export const KF_PROPS = Object.keys(PROPS) as KfProp[];
/** Worked out by `pose` and the mixer. `live` works out all others before a clip is drawn. */
const POSED = new Set<string>(['x', 'y', 'scale', 'rotation', 'opacity', 'volume']);

export interface Adjust {
  exposure: number; contrast: number; saturation: number; temp: number; tint: number;
  highlights: number; shadows: number; fade: number; vignette: number; sharpen: number; grain: number;
  bright?: number; whites?: number; blacks?: number; brilliance?: number; clarity?: number; // newer: missing in older projects, which means 0
}
/** Light and colour worked out from the clip itself, kept apart from the sliders so that each can be made weaker or taken off. */
export interface Auto { by: Partial<Adjust>; all?: number /* strength of Auto adjust, 0 to 1 */; color?: number /* strength of Color correction: only warmth, hue and saturation */ }
const TONES = new Set(['temp', 'tint', 'saturation']);
/** The person's own settings and the automatic ones together. */
export const adjustOf = (c: Pick<Clip, 'adjust' | 'auto'>): Adjust => {
  if (!c.auto) return c.adjust;
  const o: Adjust = { ...c.adjust }, { by, all = 0, color = 0 } = c.auto;
  for (const [k, v] of Object.entries(by ?? {}) as [keyof Adjust, number][]) o[k] = (o[k] ?? 0) + v * (TONES.has(k) ? Math.max(all, color) : all);
  return o;
};
export const ZERO_ADJUST: Adjust = {
  exposure: 0, contrast: 0, saturation: 0, temp: 0, tint: 0,
  highlights: 0, shadows: 0, fade: 0, vignette: 0, sharpen: 0, grain: 0,
  bright: 0, whites: 0, blacks: 0, brilliance: 0, clarity: 0,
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

export interface Chroma { on: boolean; color: string; similarity: number; smooth: number; feather?: number; clean?: number } // feather: how far the edge is softened; clean: how much of the colour is taken out of the edge, 0.5 when missing

export type Blend = 'normal' | 'screen' | 'add' | 'multiply' | 'lighten' | 'darken' | 'overlay' | 'softlight' | 'hardlight' | 'dodge' | 'burn' | 'difference' | 'linearburn' | 'exclusion';
export type Voice = string; // 'none', or one of VOICES (core/voices.ts)

export interface TextStyle {
  text: string; font: string; size: number; weight: number; color: string;
  align: 'left' | 'center' | 'right'; lineHeight: number; spacing: number;
  strokeColor: string; stroke: number;
  bg: string; bgOn: boolean; bgRadius: number; bgFull?: boolean; // bgFull: the box is as large as the whole picture
  shadow: number; shadowColor: string;
  gradient: string; // second colour, '' for none
  highlight: string; // colour of the spoken word in karaoke animation
  upper: boolean; italic: boolean;
  keep?: string; // the words it had in its template: other words get smaller rather than wider or on more lines than these; '' or missing: free
  // All that follows may be missing: the text is then drawn as it always was. Lengths are shares of the size.
  opacity?: number; // of the letters, 0 to 1
  underline?: boolean;
  letters?: 'lower' | 'title'; // small letters, or a capital at the start of each word; all capitals is `upper`
  fill?: [number, string][]; // colours down each line, from its top (0) to its foot (1), in place of `color` and `gradient`
  bevel?: [string, string]; // a light edge at the upper left and a dark one at the lower right
  glow?: { color: string; power: number; range: number }; // 0 to 1 each
  line2?: { color: string; wide: number }; // a second outline round the first
  cast?: { color: string; opacity: number; blur: number; far: number; angle: number }; // a shadow set off from the letters; 0 to 1, angle in degrees, 45 is down to the right
  depth?: { color: string; far: number; angle: number }; // a solid side, as of cut-out letters
  bgOpacity?: number; bgW?: number; bgH?: number; // of the box: see-through, and the air beside, above and below the words
  plate?: { id: string; line?: string; wide?: number }; // a shape in place of the box (engine/plates.ts), with the colour and width of its line
  bend?: number; // on an arc: 1 nearly a full circle with the letters outside, -1 the same hanging down
  upright?: boolean; // letters under each other
  worn?: number; // rubbed off in spots and scratches, as an old print: 0 to 1
  small?: { size: number; first?: boolean; font?: string; weight?: number; italic?: boolean; color?: string; spacing?: number; upper?: boolean }; // another look for all paragraphs but the first (or for the first): size is a share of the text's
}
/** What a new look clears before it is put on, so that nothing of the last one stays. */
export const LOOK_KEYS = ['fill', 'bevel', 'glow', 'line2', 'cast', 'depth', 'bgOpacity', 'bgW', 'bgH', 'plate', 'small', 'worn'] as const satisfies readonly (keyof TextStyle)[];
export const bareLook = (t: TextStyle, more: readonly (keyof TextStyle)[] = []) => { for (const k of [...LOOK_KEYS, ...more]) delete t[k]; };

/** A place a template left open. Clips with the same number show the same file. */
export interface Place { n: number; dur: number; aspect?: number; curve?: [number, number][] | null; aim?: Aim } // aspect: width over height of the place, when it is not the whole picture; aim: which part of the file the person wants to see in it
/** x and y: 0 the left or upper end of the file, 1 the other end, 0.5 the middle. z: how close, 1 shows as much as fits. */
export interface Aim { x: number; y: number; z: number }

/** Points on one picture of the file, in pixels of the upright picture: 1 belongs to the thing, 0 does not. A frame around it is its upper left (2) and lower right corner (3), before all points. */
export type Tap = [x: number, y: number, keep: 0 | 1 | 2 | 3];
export interface Taps { t: number; taps: Tap[] }
/** Edge of a cut-out: soft 0 to 1, grow -1 (tighter) to 1 (wider), clean 0 to 1 (the old background's colour is taken out of it). */
export interface CutEdge { soft: number; grow: number; clean: number }
export const CUT_EDGE: CutEdge = { soft: 0.15, grow: 0, clean: 0.7 };

/** What is cut off each side, as shares, and how far the picture is turned to stand straight (degrees). It is made larger with it, so no corner shows. */
export interface Crop { l: number; t: number; r: number; b: number; a?: number; m?: readonly number[] } // m: only while a picture is drawn, how it lies then (Bend)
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
  crop: Crop;
  steady?: Steady; // held steady, and its light evened, from what was measured in the footage (core/steady.ts)
  mend?: Mend; // less noise, retouched face, other light: made better before anything is laid on it
  bg?: Background; // what shows around it, where that differs from the whole edit
  adjust: Adjust;
  filter: string; filterAmount: number;
  effect: string; effectAmount: number;
  blend: Blend;
  mask: Mask;
  chroma: Chroma;
  cutout: boolean; // remove the background around people
  matte?: string; // with cutout: the outline of a chosen object instead, one of Project.files
  cutEdge?: CutEdge; // how the edge of that outline is drawn, CUT_EDGE when missing
  cutMarks?: Taps[]; // the points it was made from, so that they can be corrected later
  animIn: string; animInDur: number; animOut: string; animOutDur: number; animLoop: string;
  loopSpeed?: number; // how fast its loop runs, 1 when missing
  pieces?: PieceSets; // how a text's moves run through its lines, words or letters, where it differs from how they were made
  trans: { id: string; dur: number; blur?: number; tones?: [string, string]; amount?: number; size?: number; way?: number } | null; // transition from the previous main-track clip; blur: motion blur of the change itself, 0 to 1; the rest: see TRANS_SETS
  kf: Partial<Record<KfProp, Key[]>>;
  text?: TextStyle;
  read?: { of: string; id: string; text?: string; font?: string; trans?: string }; // what a study read (of: which study, id: the clip it was made for), so that a correction can be told from it
  caption?: boolean; // made in the captions panel, so all captions can be styled together
  words?: Word[]; // when each word of the text is spoken, in seconds from the clip's start; read them with wordsOf()
  behind?: boolean; // a text that the people of the main video stand in front of
  spot?: Spot; // a piece of a caption that stands somewhere of its own (core/spots.ts)
  sticker?: string; // emoji, or "shape:<name>:<colour>"
  // Left out when not used, so big projects stay small.
  group?: string; // clips with the same mark are chosen, moved, trimmed and deleted together
  free?: boolean; // stays where it is when the main track changes, though the project links the two (core/link.ts)
  from?: string; // a sound taken off this video clip, so it can go back
  off?: boolean; // stays on the timeline but is neither seen nor heard
  auto?: Auto; // what Auto adjust found, on top of the person's own settings
  adjustAmount?: number; // strength of all adjustments together, 1 when missing
  grade?: Grade; // curves, single colours and a colour table
  motion?: number; // motion blur, 0 to 1, for everything that makes the clip move
  motionWay?: 'after' | 'before'; motionTwice?: boolean; // on which side of the thing the blur lies, both when missing; and twice as long
  place?: Place; // from a template; without assetId it is still waiting for a file
  solid?: string; // a plain colour instead of a file
  worn?: Worn; // where eyes, face or hands are over time, for effects that sit on them
  quickCut?: boolean; // an effect on somebody uses the quick people finder, not an outline of its own
  follow?: Follow; // what its keys were made from, so that they can be made again from a moment on
  tones?: [string, string]; // dark and light colour of the two-tone effects
  scene?: string; // how the camera moved in this footage, one of Project.files, once it was worked out (core/space.ts)
  space?: Space; // stands in the scene of the footage under it instead of lying flat on the picture
  effectLabel?: string; // the word written in effects that have one (OWN_LABELS), its own when missing
  effectSpeed?: number; effectSize?: number; // further settings of the effect, as a multiple, 1 when missing
  voiceAmount?: number; voiceMore?: number; // the two sliders of the audio effect, 0 to 1, as it starts when missing
  clean?: number; enhance?: number; // noise taken out, voice made clearer, 0 to 1
  parts?: { id: string; voice: number; back: number }; // its voice and its background set apart: the found voice, one of Project.files, and how loud each of the two is, 1 as filmed (engine/parts.ts)
  guard?: boolean; // its volume was once put above 200%, from then on loud peaks are held instead of cut off
  even?: { to: number; gain: number }; // brought to this loudness (LUFS) by this gain, before volume and fades
  slowmo?: 'blend' | 'flow'; // where it runs slower than it was filmed: the pictures between two filmed ones laid over each other, or moved on along the way things go
  mainOnly?: boolean; // a layer of an effect, a filter or a correction that changes the main video alone, not what lies over it
  effectWay?: number; // which of its ways (WAYS), the first when missing
}

/** A flat layer that stands in a scene. at: its middle, turn: its own right, down and away from the one who looks (x, y, z, w), size: how wide a whole picture's width is there.
 *  All else of the layer (place on the canvas, scale, rotation, moves) happens on that flat sheet. shot: which part of the footage, between two cuts; t: the time in the file it was put there, since places hold only within one stretch. swing, lean, spin: turned around its upright line, around its level line and in its own plane, in degrees. behind: people walk in front of it.
 *  on: things with the same mark lie on one sheet and share where it is: a surface, and the texts and pictures on it. deep: how thick a text stands off its sheet, 0 to 1.
 *  hold: small slips taken out: time in the file and two shares of the picture's longer side, again and again (ai/space/hold.ts). */
export interface Space { scene: string; shot: number; t: number; at: [number, number, number]; turn: [number, number, number, number]; size: number; stand: 'wall' | 'ground' | 'free'; /** Stands upright with its foot on the ground, so it grows from there. */ foot?: boolean; swing?: number; lean?: number; spin?: number; behind?: boolean; on?: string; deep?: number; /** Off the surface it lies on, towards the viewer, in widths of the sheet. */ lift?: number; /** Its own tilt against that surface: back and forward, left and right, in degrees. */ tip?: [number, number]; /** Where it was first put, and the length that its moves are told in. */ home?: [number, number, number, number]; /** Small slips of the scan taken out over time: time and two shares of the picture's longer side, again and again; grow: for each of these how much larger and how far turned. */ hold?: number[]; grow?: number[] }

/** `level`: where a picture track stands among the others when it was moved up or down; its kind decides when missing. */
export interface Track { id: string; kind: TrackKind; level?: number; muted: boolean; hidden: boolean; locked: boolean; clips: Clip[] }

export interface Background { type: 'color' | 'blur' | 'gradient' | 'image'; color: string; color2: string; assetId?: string; soft?: number; dim?: number; zoom?: number } // soft: how strong the blur is, 1 to 4, 3 when missing; dim: how bright it is, 0.72 when missing; zoom: 1 just covers the screen, 1.1 when missing
/** What shows around a clip: its own background, or the one of the whole edit. */
/** How far each strength of that blur smears, as a share of the picture's width (measured on an edge), and anything between. */
export const SPREAD = [0.0124, 0.0176, 0.0312, 0.0667];
export const spreadAt = (n: number): number => { const i = Math.min(2, Math.max(0, Math.floor(n) - 1)); return SPREAD[i] * (SPREAD[i + 1] / SPREAD[i]) ** (n - 1 - i); };
export const softFor = (spread: number): number => { const s = Math.min(SPREAD[3], Math.max(SPREAD[0], spread)), i = s >= SPREAD[2] ? 2 : s >= SPREAD[1] ? 1 : 0, n = i + 1 + Math.log(s / SPREAD[i]) / Math.log(SPREAD[i + 1] / SPREAD[i]); return Math.abs(n - Math.round(n)) < 0.15 ? Math.round(n) : Math.round(n * 10) / 10; };
export const backOf = (p: Pick<Project, 'bg'>, c?: Pick<Clip, 'bg'> | null): Background => c?.bg ?? p.bg;
/** Every picture used as a background. */
export const backPics = (p: Project): string[] => [...new Set([...(p.cover?.assetId ? [{ type: 'image' as const, assetId: p.cover.assetId }] : []), p.bg, ...mainTrack(p).clips.map((c) => c.bg)].flatMap((b) => (b?.type === 'image' && b.assetId ? [b.assetId] : [])))];

/** A camera or microphone that recorded the same talk as the others: project-wide second = at + file second * k. Files with the same `source` come from one device. */
export interface Angle { assetId: string; source: string; name: string; at: number; k: number; dur: number }

/** Small files that are not footage: colour tables, fonts, outlines of things that were cut out, how the camera moved, and voices found in a recording. Kept next to the media, by id. */
export interface Extra { id: string; kind: 'lut' | 'font' | 'matte' | 'scene' | 'steady' | 'voice'; name: string; size: number }

export type Origin = 'template' | 'copy' | 'podcast';
export interface Project {
  v: 1;
  id: string;
  name: string;
  created: number;
  modified: number;
  width: number; height: number; fps: number;
  bg: Background;
  collage?: Collage; // several pictures at once in one frame (core/collage.ts)
  cover?: CoverPic; // the picture the video is known by (core/cover.ts)
  assets: Asset[];
  files: Extra[];
  tracks: Track[]; // back to front for visual tracks; audio tracks after them
  markers: number[];
  thumb?: string;
  linked: boolean; // texts, sounds and overlays follow the main clip under them (core/link.ts)
  gaps: boolean; // the main track may have empty stretches, which show the background
  angles?: Angle[]; // cameras that show the same moments, so that a clip can change to another one (core/podcast/angles.ts)
  photo?: boolean; // one photo to be edited: saved as a picture, not as a video
  from?: Origin; // how it was begun, for the list of projects
  template?: Template; // what the open places came from, so it can be fitted to other music
}

let n = 0;
export const uid = (p = 'c') => p + Date.now().toString(36) + (n++).toString(36) + Math.random().toString(36).slice(2, 6);

export const RATIOS: { id: string; w: number; h: number; hint: string }[] = [
  { id: '9:16', w: 1080, h: 1920, hint: 'Reels, Shorts' },
  { id: '16:9', w: 1920, h: 1080, hint: 'YouTube' },
  { id: '1:1', w: 1080, h: 1080, hint: 'Square' },
  { id: '4:3', w: 1440, h: 1080, hint: 'Classic' },
  { id: '3:4', w: 1080, h: 1440, hint: 'Portrait' },
  { id: '5.8"', w: 1080, h: 2340, hint: 'Phone' },
  { id: '4:5', w: 1080, h: 1350, hint: 'Feed' },
  { id: '2:1', w: 2160, h: 1080, hint: 'Wide' },
  { id: '2.35:1', w: 2538, h: 1080, hint: 'Film' },
  { id: '1.85:1', w: 1998, h: 1080, hint: 'Movie' },
  { id: '21:9', w: 2520, h: 1080, hint: 'Cinema' },
  { id: '1:2', w: 1080, h: 2160, hint: 'Tall' },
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
  shadow: 0, shadowColor: '#000000', gradient: '', highlight: '#ffd23f', upper: false, italic: false,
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
/** Everything over the main video in the order it is drawn: first what changes the main video alone. */
export const inOrder = (p: Project): Clip[] => { const own: Clip[] = [], rest: Clip[] = []; for (const t of p.tracks) if (t.kind !== 'main' && t.kind !== 'audio' && !t.hidden) for (const c of t.clips) (c.mainOnly && c.kind === 'fx' ? own : rest).push(c); return own.length ? [...own, ...rest] : rest; };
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

export const ease = (k: number) => shape('ease', k);

/** The value when `k` of the time between two keys has passed. */
const between = (a: Key, b: Key, k: number): number => {
  if (a.e === 'hold') return a.part && a.part[0] > a.part[1] ? (k > 0 ? b.v : a.v) : a.v; // played backwards, the jump comes first
  if (a.e === 'linear' || !a.part) return a.v + (b.v - a.v) * (a.e === 'linear' ? k : shape(a.e, k, a.b));
  const [x, y] = a.part, f = (u: number) => shape(a.e, x + (y - x) * u, a.b);
  if (!a.of) { const from = f(0), to = f(1); return a.v + (b.v - a.v) * (Math.abs(to - from) < 1e-9 ? k : (f(k) - from) / (to - from)); }
  // The movement as it was, bent so that it still starts and ends on the values the keys have now.
  const [p, q] = a.of, at = (u: number) => p + (q - p) * f(u);
  return at(k) + (a.v - at(0)) * (1 - k) + (b.v - at(1)) * k;
};
const ink = (n: number, s: number) => (Math.round(n) >> s) & 255;
/** The same for colours: red, green and blue each go their own way. */
const mixed = (a: Key, b: Key, k: number) => {
  const one = (s: number) => clamp(Math.round(between({ ...a, v: ink(a.v, s), of: a.of && [ink(a.of[0], s), ink(a.of[1], s)] }, { ...b, v: ink(b.v, s) }, k)), 0, 255);
  return one(16) * 65536 + one(8) * 256 + one(0);
};
const step = (prop: KfProp | undefined, a: Key, b: Key, k: number) => (prop && PROPS[prop].colour ? mixed(a, b, k) : between(a, b, k));
/** The key at or before a moment, -1 when there is none. */
const before = (ks: Key[], t: number) => {
  let lo = 0, hi = ks.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ks[m].t <= t) lo = m + 1; else hi = m; }
  return lo - 1;
};
/** Cuts keys at a time so that both sides keep moving exactly as before. */
export const cutKeys = (ks: Key[], t: number, prop?: KfProp): [Key[], Key[]] => {
  const i = before(ks, t + 1e-9) + 1, a = ks[i - 1], b = ks[i];
  if (!a) return [[{ t, v: ks[0].v, e: 'linear' }], [{ t: 0, v: ks[0].v, e: 'linear' }, ...ks.map((k) => ({ ...k, t: k.t - t }))]];
  if (!b) return [ks.filter((k) => k.t <= t), [{ ...a, t: 0 }]];
  const k = (t - a.t) / (b.t - a.t), v = step(prop, a, b, k), later = ks.slice(i).map((q) => ({ ...q, t: q.t - t }));
  if (k < 1e-6) return [ks.slice(0, i), [{ ...a, t: 0 }, ...later]];
  if (a.e === 'linear' || (a.e === 'hold' && !a.part)) return [[...ks.slice(0, i), { t, v, e: 'linear' }], [{ t: 0, v, e: a.e }, ...later]];
  const [x, y] = a.part ?? [0, 1], m = x + (y - x) * k, of = a.of ?? (a.part ? undefined : [a.v, b.v] as [number, number]), piece = (p: [number, number]) => ({ e: a.e, ...(a.b ? { b: a.b } : {}), part: p, ...(of ? { of } : {}) });
  return [[...ks.slice(0, i - 1), { t: a.t, v: a.v, ...piece([x, m]) }, { t, v, e: 'linear' }], [{ t: 0, v, ...piece([m, y]) }, ...later]];
};

const toInk = (s: string) => parseInt(s.slice(1, 7), 16) || 0;
/** The plain value of something that can have keys, and a way to set it. */
export const baseOf = (c: Clip, prop: KfProp): number => {
  const p = PROPS[prop], o = (p.on ? c[p.on] : c) as unknown as Record<string, unknown> | undefined, v = o?.[p.k];
  return p.colour ? toInk((v as string) || '#ffffff') : (v as number | undefined) ?? (prop === 'adjustAmount' ? 1 : 0);
};
export const putBase = (c: Clip, prop: KfProp, v: number) => {
  const p = PROPS[prop], o = (p.on ? c[p.on] : c) as unknown as Record<string, unknown> | undefined;
  if (o) o[p.k] = p.colour ? `#${Math.round(v).toString(16).padStart(6, '0')}${String(o[p.k] ?? '').slice(7)}` : v;
};
/** Whether a clip has the thing a property belongs to, so that keys for it mean something. */
export const hasProp = (c: Clip, prop: KfProp): boolean => {
  const { on } = PROPS[prop], pic = c.kind === 'video' || c.kind === 'image';
  if (prop === 'volume') return c.kind === 'audio' || (c.kind === 'video' && !c.still);
  if (c.kind === 'audio') return false;
  if (on === 'text') return !!c.text && (prop !== 'text.gradient' || !!c.text.gradient) && (prop !== 'text.bg' || c.text.bgOn);
  if (on === 'crop' || on === 'chroma') return pic;
  if (on === 'mask') return (pic || c.kind === 'fx') && c.mask.shape !== 'none';
  if (on === 'adjust' || prop === 'adjustAmount' || prop === 'filterAmount') return pic || c.kind === 'fx';
  return c.kind !== 'fx' || prop === 'effectAmount' || prop === 'opacity';
};

/** The clip as it is at a moment, with everything worked out that moves but its place and volume. The clip itself when nothing does. */
export const live = (c: Clip, local: number): Clip => {
  let o: Clip | null = null;
  for (const k in c.kf) {
    if (POSED.has(k) || !c.kf[k as KfProp]?.length || !PROPS[k as KfProp]) continue;
    const { on } = PROPS[k as KfProp];
    o ??= { ...c };
    if (on) { if (!c[on]) continue; if (o[on] === c[on]) (o as unknown as Record<string, unknown>)[on] = { ...c[on] }; }
    putBase(o, k as KfProp, keyed(c, k as KfProp, local));
  }
  return o ?? c;
};

export const keyed = (c: Clip, prop: KfProp, local: number): number => {
  const ks = c.kf[prop];
  if (!ks || !ks.length) return baseOf(c, prop);
  const i = before(ks, local), a = ks[i], b = ks[i + 1];
  if (!a || !b) return (a ?? b).v;
  const { min, max } = PROPS[prop];
  return clamp(step(prop, a, b, (local - a.t) / (b.t - a.t || 1)), min, max);
};

export const fmtTime = (s: number, fps = 0) => {
  s = Math.max(0, s);
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  const base = `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  if (!fps) return base;
  return `${base}.${String(Math.floor((s % 1) * fps + 1e-6)).padStart(2, '0')}`;
};
