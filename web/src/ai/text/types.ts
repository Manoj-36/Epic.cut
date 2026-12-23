// What the text reader takes and gives back.
import type { TextStyle } from '../../core/model.ts';

/** One text seen in a video, ready to become a text clip. Places are shares of the frame. */
export interface FoundText {
  text: string;
  start: number; end: number; // seconds in the video
  x: number; y: number; // the clip's place: x - 0.5 and y - 0.5 are the clip's own x and y
  w: number; h: number; // size of the letters themselves, outline included, before turning
  rot: number; // degrees
  style: Partial<TextStyle>; // sizes are for a project whose shorter side is 1080, as all of ours are
  animIn: string; animInDur: number; animOut: string; animOutDur: number; animLoop: string;
  confidence: number; // 0 to 1, how sure the words are
  note?: string;
  read?: { text: string; font?: string }; // as it was read, before any lesson was used (core/learned.ts)
  path?: { t: number; x: number; y: number }[]; // where it was from time to time, if it moved about
  row?: number; // the same for the pieces of one line that was set in several styles
}

export type Picture = OffscreenCanvas | ImageData;

export interface TextOptions {
  /** Where the app's own files are, for the fonts, the reader and its languages. */
  base: string;
  /** Length of the video in seconds. */
  duration: number;
  /** Size of the video. Only its shape matters. */
  width?: number; height?: number; fps?: number;
  /** Fetches the frame at a moment, about `width` pixels wide. Mostly asked for in rising order of time. Without it, moves and small letters are read less well. */
  more?: (t: number, width: number) => Promise<Picture | null>;
  /** Moments where the picture cuts, if known. Helps to tell overlaid words from signs in the scene. */
  cuts?: number[];
  /** Two-letter codes of languages to prefer when a script is unclear, best first. */
  languages?: string[];
  /** Words of the person's own, such as names they corrected before. They count as words of the language. */
  own?: string[];
  /** Width frames are searched at. Left out, slow devices use less than the whole frame. */
  side?: number;
  /** Notes for developers. */
  log?: (what: string, data?: unknown) => void;
}
