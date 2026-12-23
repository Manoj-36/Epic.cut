// What the page and the tracking worker say to each other. Positions are in pixels of the upright picture, times in
// seconds of the file.
import type { Asset, Tap, Taps } from '../../core/model.ts';
import type { Found, Mark, What } from '../../core/follow.ts';

export interface Footage { id: string; file: Blob; info: Asset }
/** How hard to work: every n-th picture, and the longer side of the copy that is looked at. */
export interface Effort { every: number; side: number }
export type { Tap, Taps } from '../../core/model.ts';
/** Which of the two cut-out models: 256 is about four times as fast, 512 has finer edges. */
export type CutSize = 256 | 512;
/** What did the work, for the small print. */
export interface Ran { model: string; size: number; on: 'webgpu' | 'wasm' }
export type ToTrack =
  | { type: 'look'; base: string }
  | { type: 'find'; id: number; from: Footage; what: What; t: number; side: number }
  | { type: 'track'; id: number; from: Footage; what: What; a: number; b: number; cuts: number[]; marks: Mark[]; effort: Effort }
  | { type: 'suggest'; id: number; from: Footage; t: number }
  | { type: 'peek'; id: number; from: Footage; at: Taps; size: CutSize; prior?: { matte?: Blob; marks?: Taps[] } } // prior: what is kept there so far, or the points on other pictures
  | { type: 'cut'; id: number; from: Footage; a: number; b: number; marks: Taps[]; size: CutSize; every: number; keepBefore?: { t: number; matte: Blob } }; // every 0: the worker decides
export type FromTrack =
  | { type: 'stage'; id: number; stage: 'fetch' | 'open' | 'track'; done: number; total: number; ms?: number } // ms: measured time per picture
  | { type: 'found'; id: number; boxes: [number, number, number, number][] }
  | { type: 'done'; id: number; found: Found; ms: number }
  | { type: 'suggested'; id: number; box: [number, number, number, number] | null; taps: Tap[] }
  | { type: 'peeked'; id: number; side?: number; w?: number; h?: number; rect?: [number, number, number, number]; cells: Uint8Array; share: number; ran?: Ran }
  | { type: 'part'; id: number; from: number; to: number; matte: Blob } // a finished stretch of a running cut-out
  | { type: 'cut'; id: number; matte: Blob; ms: number; gone: number; looked: number; weak?: number[]; ran?: Ran } // gone: pictures in which the object was not seen; weak: times at which the model was unsure
  | { type: 'failed'; id: number; message: string };
