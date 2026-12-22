// What a sentence means, as plain data. Understanding makes a Plan, doing it is separate (do.ts),
// so another way of understanding (a small language model on the device, or the optional server) only has to return a Plan.
import type { Adjust, Blend, Voice } from '../../core/model.ts';

export type Kind = 'clip' | 'video' | 'photo' | 'text' | 'caption' | 'sticker' | 'effect' | 'overlay' | 'music' | 'sound';
/** Which clips. `it` is the selected clip, or what fits best when nothing is selected. Numbers count from 0; negative ones from the end. */
export interface Which { who: 'it' | 'this' | 'all' | 'nth' | 'next' | 'prev'; kind?: Kind; n?: number[]; /** with `all`: every one but these */ but?: number[] | 'this' }
/** A moment: seconds from the start, or a named place. `back` counts seconds from the end. */
export type At = number | 'start' | 'end' | 'middle' | 'head' | { back: number };
export interface Span { from: At; to: At }
export type Place = 'top' | 'bottom' | 'middle' | 'left' | 'right' | 'topleft' | 'topright' | 'bottomleft' | 'bottomright';
export type Side = 'left' | 'right' | 'top' | 'bottom';
export type Stuck = 'face' | 'eyes' | 'forehead' | 'mouth' | 'head' | 'left' | 'right' | 'body';
export type Clear = 'effects' | 'filters' | 'transitions' | 'animations' | 'text' | 'captions' | 'stickers' | 'music' | 'overlays' | 'keyframes' | 'colours' | 'cutout' | 'voice' | 'markers' | 'speed' | 'crop' | 'look' | 'fades' | 'patches' | 'motionblur';
/** A finished look by its everyday name; do.ts knows what it is made of. */
export type Mood = 'cinematic' | 'vintage' | 'oldfilm' | 'vhs' | 'horror' | 'romantic' | 'dreamy' | 'sunset' | 'noir' | 'moody' | 'clean' | 'cold' | 'neon' | 'vivid' | 'summer' | 'soft' | 'sad' | 'glitchy' | 'night';

export type Op =
  // cutting
  | { do: 'cutSilence'; on: Which; longer?: number }
  | { do: 'cutNoise'; on: Which }
  | { do: 'reduceNoise'; on: Which }
  | { do: 'split'; on: Which; at?: At[]; every?: number; parts?: number; scenes?: boolean }
  | { do: 'delete'; on: Which; span?: Span }
  | { do: 'keep'; on: Which; span?: Span }
  | { do: 'trim'; on: Which; edge: 'start' | 'end'; by?: number; at?: At }
  | { do: 'length'; on: Which; seconds: number }
  | { do: 'move'; on: Which; to: 'start' | 'end' | 'earlier' | 'later' | { before?: number; after?: number } | { at: At } }
  | { do: 'swap'; a: number; b: number }
  | { do: 'order'; how: 'reverse' | 'shuffle' }
  | { do: 'duplicate'; on: Which; times?: number }
  // time
  | { do: 'reverse'; on: Which }
  | { do: 'freeze'; on: Which; at?: At; dur?: number }
  | { do: 'speed'; on: Which; times?: number; to?: number; curve?: string }
  | { do: 'fit'; seconds: number }
  // sound
  | { do: 'volume'; on: Which; times?: number; to?: number }
  | { do: 'mute'; on: Which; off?: boolean; span?: Span }
  | { do: 'fade'; on: Which; what: 'sound' | 'picture' | 'both'; in?: number; out?: number }
  | { do: 'music'; id?: string; mood?: string; at?: At; quiet?: boolean; swap?: boolean } // `swap` puts it in place of the music that is there
  | { do: 'sfx'; id: string; at?: At }
  | { do: 'beatCut'; every?: number }
  | { do: 'voice'; on: Which; voice: Voice }
  | { do: 'detach'; on: Which }
  | { do: 'duck'; to?: number } // music goes down while somebody speaks; 1 makes it even again
  // spoken words, found through the captions
  | { do: 'cutWords'; what: 'fillers' | 'repeats' | 'both' }
  | { do: 'word'; word: string; act: 'go' | 'cut' | 'line' | 'split' | 'mark' | 'mute' } // `line` cuts the whole caption it is said in
  // people in the picture
  | { do: 'hideFace'; how: 'blur' | 'pixel'; all?: boolean }
  | { do: 'spotlight' }
  | { do: 'stick'; on: Which; part: Stuck; sticker?: string; name?: string } // makes a text or sticker follow; `sticker` puts a new one there
  // words and pictures on top
  | { do: 'text'; text: string; style?: string; color?: string; big?: number; place?: Place; at?: At; dur?: number; until?: At; anim?: string }
  | { do: 'textEdit'; on: Which; text?: string; color?: string; big?: number; font?: string; style?: string; bold?: boolean; italic?: boolean; upper?: boolean; box?: string; align?: 'left' | 'center' | 'right' }
  | { do: 'captions'; language?: string; style?: string }
  | { do: 'captionStyle'; style?: string; color?: string; big?: number; place?: Place; upper?: boolean }
  | { do: 'sticker'; sticker: string; name: string; place?: Place; at?: At; dur?: number; big?: number }
  // looks
  | { do: 'filter'; on: Which; id: string; amount?: number }
  | { do: 'effect'; on: Which; id: string; amount?: number; span?: Span; layer?: boolean }
  | { do: 'transition'; id: string; dur?: number; at?: number[] }
  | { do: 'adjust'; on: Which; by?: Partial<Adjust>; to?: Partial<Adjust>; slowly?: boolean }
  | { do: 'mono'; on: Which }
  | { do: 'mood'; on: Which; mood: Mood; amount?: number }
  | { do: 'lookAll' }
  | { do: 'motionBlur'; on: Which; amount: number }
  | { do: 'fixColour'; on: Which }
  | { do: 'cutout'; on: Which; behind?: 'blur' | string }
  | { do: 'chroma'; on: Which; color?: 'green' | 'blue' }
  | { do: 'canvas'; type: 'color' | 'blur' | 'gradient'; color?: string }
  | { do: 'clear'; what: Clear; on: Which; id?: string } // `id`: only this effect, filter, transition or sticker
  // frame and place
  | { do: 'crop'; on: Which; l?: number; r?: number; t?: number; b?: number }
  | { do: 'place'; on: Which; place?: Place; dx?: number; dy?: number }
  | { do: 'size'; on: Which; times?: number; to?: number }
  | { do: 'zoom'; on: Which; dir: 'in' | 'out'; at?: At; amount?: number }
  | { do: 'rotate'; on: Which; by?: number; to?: number }
  | { do: 'flip'; on: Which; axis: 'h' | 'v' }
  | { do: 'fill'; on: Which; fit: 'cover' | 'contain' }
  | { do: 'shape'; ratio: string }
  | { do: 'reframe'; ratio?: string; zoom?: number } // `zoom`: closer, and stays on the person of one clip
  | { do: 'pip'; on: Which; place?: Place }
  | { do: 'toMain'; on: Which }
  | { do: 'blend'; on: Which; mode: Blend }
  | { do: 'opacity'; on: Which; to?: number; times?: number }
  | { do: 'anim'; on: Which; slot: 'in' | 'out' | 'loop'; id: string }
  | { do: 'travel'; on: Which; from: Side; to: Side }
  | { do: 'key'; on: Which }
  | { do: 'layer'; on: Which; to: 'up' | 'down' | 'top' | 'bottom' }
  | { do: 'show'; on: Which; off: boolean } // switches clips off without taking them out
  | { do: 'group'; off?: boolean }
  // whole project
  | { do: 'gaps' }
  | { do: 'markBeats' }
  | { do: 'fps'; fps: number }
  | { do: 'name'; name: string }
  | { do: 'template'; name?: string }
  | { do: 'reel'; seconds?: number; music?: boolean }
  | { do: 'export'; height?: number; what?: 'video' | 'sound' | 'picture'; fps?: number }
  | { do: 'undo'; times?: number } | { do: 'redo'; times?: number }
  | { do: 'goto'; at: At } | { do: 'play'; from?: At } | { do: 'pause' }
  | { do: 'select'; on: Which }
  | { do: 'marker'; at?: At }
  | { do: 'open'; panel: string }
  | { do: 'help' }
  // things Epic Cut does not do, with the nearest it can
  | { do: 'cannot'; why: string; near?: Choice[] };

/** `sure` 0..1. `said`: the words it came from. */
export interface Step { op: Op; sure: number; said: string; /** Only this stretch of the video: clips are cut at its ends first. */ part?: Span }
/** Something to tap instead of a guess. `say` is a sentence that is understood without doubt. */
export interface Choice { label: string; say: string }
export interface Plan {
  steps: Step[];
  /** Parts of the sentence that made no sense. */
  left: string[];
  /** The last typed order is taken back first: this is the same one, changed. */
  instead?: boolean;
  /** Set when a person has to choose or add something first. Nothing is done then. `fill` is put into the field. */
  ask?: { question: string; choices: Choice[]; fill?: string };
}

/** What the understanding may know about the edit. No names, words or pictures of the person are in it. */
export interface Facts {
  sel: Kind | null; // kind of the selected clip
  clips: number; // on the main track
  dur: number; // seconds
  sound: boolean; music: boolean; text: boolean; captions: boolean; stickers: boolean; photos: boolean; overlays: boolean; transitions: boolean;
  bars: boolean; // a clip leaves part of the frame empty
  tall: boolean;
}
export const NO_FACTS: Facts = { sel: null, clips: 1, dur: 30, sound: true, music: false, text: false, captions: false, stickers: false, photos: false, overlays: false, transitions: false, bars: false, tall: false };

/** Anything that turns a sentence into a plan. The rules in understand.ts are the one that ships. */
export interface Understander { name: string; understand(sentence: string, facts: Facts): Plan | Promise<Plan> }

/** Below this a step is not done without asking. */
export const SURE = 0.6;
