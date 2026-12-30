// Copying how one clip looks and sounds onto others, in parts the person can choose.
import { type Clip, type KfProp, KF_PROPS } from './model.ts';
import { sliceKeys } from './keys.ts';

export type LookPart = 'colour' | 'effect' | 'motion' | 'place' | 'cut' | 'text' | 'sound';
export const LOOK_PARTS: { id: LookPart; name: string; hint: string }[] = [
  { id: 'colour', name: 'Colour', hint: 'Filter, adjustments, curves and colour table' }, { id: 'effect', name: 'Effect', hint: 'The effect on the clip and its settings' },
  { id: 'motion', name: 'Animation', hint: 'In, out, looping and motion blur' }, { id: 'place', name: 'Size and place', hint: 'Position, size, turn, crop, opacity, blend and their keyframes' },
  { id: 'cut', name: 'Mask and cut-out', hint: 'Mask, removed background, removed colour' }, { id: 'text', name: 'Text style', hint: 'Font, colours and outline, not the words' }, { id: 'sound', name: 'Sound', hint: 'Volume, fades and voice' },
];

const picture = (c: Clip) => c.kind === 'video' || c.kind === 'image', heard = (c: Clip) => c.kind === 'video' || c.kind === 'audio';
const has: Record<LookPart, (c: Clip) => boolean> = {
  colour: (c) => picture(c) || c.kind === 'fx', effect: (c) => c.kind !== 'audio', motion: (c) => c.kind !== 'audio' && c.kind !== 'fx', place: (c) => c.kind !== 'audio' && c.kind !== 'fx',
  cut: picture, text: (c) => c.kind === 'text', sound: heard,
};
/** The parts that can go from one clip to another. */
export const partsFor = (from: Clip, to: Clip[]): LookPart[] => LOOK_PARTS.map((p) => p.id).filter((k) => has[k](from) && to.some(has[k]));

const take = <K extends keyof Clip>(from: Clip, to: Clip, keys: K[]) => { for (const k of keys) { if (from[k] === undefined) delete to[k]; else to[k] = structuredClone(from[k]); } };
/** Keys keep their times; those after the end of a shorter clip are cut off without changing the movement before. */
const keys = (from: Clip, to: Clip, props: KfProp[]) => { const kf = sliceKeys(from.kf, 0, to.dur); for (const k of props) { if (kf[k]) to.kf[k] = kf[k]; else delete to.kf[k]; } };
const of = (part: string) => KF_PROPS.filter((k) => k.startsWith(part));

const does: Record<LookPart, (a: Clip, b: Clip) => void> = {
  colour: (a, b) => { take(a, b, ['adjust', 'auto', 'adjustAmount', 'grade', 'filter', 'filterAmount']); keys(a, b, ['filterAmount', 'adjustAmount', ...of('adjust.')]); },
  effect: (a, b) => { take(a, b, ['effect', 'effectAmount', 'effectSpeed', 'effectSize', 'effectWay', 'effectLabel', 'tones']); keys(a, b, ['effectAmount']); },
  motion: (a, b) => take(a, b, ['animIn', 'animInDur', 'animOut', 'animOutDur', 'animLoop', 'loopSpeed', 'pieces', 'motion']),
  place: (a, b) => { take(a, b, ['x', 'y', 'scale', 'rotation', 'opacity', 'flipH', 'flipV', 'blend']); if (picture(a) && picture(b)) { take(a, b, ['fit', 'crop']); keys(a, b, of('crop')); } keys(a, b, ['x', 'y', 'scale', 'rotation', 'opacity']); },
  cut: (a, b) => { take(a, b, ['mask', 'chroma', 'cutout']); keys(a, b, [...of('mask'), ...of('chroma.')]); },
  text: (a, b) => { b.text = { ...a.text!, text: b.text!.text }; keys(a, b, of('text.')); },
  sound: (a, b) => { take(a, b, ['volume', 'fadeIn', 'fadeOut', 'muted', 'voice', 'voiceAmount', 'voiceMore', 'clean', 'enhance', 'guard', 'keepPitch']); keys(a, b, ['volume']); },
};
/** Gives `to` the chosen parts of how `from` looks. Parts that do not fit its kind are left out. True when something was given. */
export const pasteLook = (from: Clip, to: Clip, parts: LookPart[]): boolean => {
  let n = 0;
  for (const k of parts) if (has[k](from) && has[k](to)) { does[k](from, to); n++; }
  return n > 0;
};
