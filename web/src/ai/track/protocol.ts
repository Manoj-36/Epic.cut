// What the page and the tracking worker say to each other. Positions are in pixels of the upright picture, times in
// seconds of the file.
import type { Asset } from '../../core/model.ts';
import type { Found, Mark, What } from '../../core/follow.ts';

export interface Footage { id: string; file: Blob; info: Asset }
/** How hard to work: every n-th picture, and the longer side of the copy that is looked at. */
export interface Effort { every: number; side: number }
/** Taps on one picture: 1 belongs to the object, 0 does not. A frame around it is its upper left (2) and lower right corner (3), before all taps. */
export type Tap = [x: number, y: number, keep: 0 | 1 | 2 | 3];
export interface Taps { t: number; taps: Tap[] }
/** Which of the two cut-out models: 256 is about four times as fast, 512 has finer edges. */
export type CutSize = 256 | 512;
export type ToTrack =
  | { type: 'look'; base: string }
  | { type: 'find'; id: number; from: Footage; what: What; t: number; side: number }
  | { type: 'track'; id: number; from: Footage; what: What; a: number; b: number; cuts: number[]; marks: Mark[]; effort: Effort }
  | { type: 'peek'; id: number; from: Footage; at: Taps; size: CutSize }
  | { type: 'cut'; id: number; from: Footage; a: number; b: number; marks: Taps[]; size: CutSize; every: number };
export type FromTrack =
  | { type: 'stage'; id: number; stage: 'fetch' | 'open' | 'track'; done: number; total: number; ms?: number } // ms: measured time per picture
  | { type: 'found'; id: number; boxes: [number, number, number, number][] }
  | { type: 'done'; id: number; found: Found; ms: number }
  | { type: 'peeked'; id: number; side: number; cells: Uint8Array; share: number }
  | { type: 'cut'; id: number; matte: Blob; ms: number; gone: number; looked: number } // gone: pictures in which the object was not seen
  | { type: 'failed'; id: number; message: string };
