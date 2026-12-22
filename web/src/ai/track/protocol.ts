// What the page and the tracking worker say to each other. Positions are in pixels of the upright picture, times in
// seconds of the file.
import type { Asset } from '../../core/model.ts';
import type { Found, Mark, What } from '../../core/follow.ts';

export interface Footage { id: string; file: Blob; info: Asset }
/** How hard to work: every n-th picture, and the longer side of the copy that is looked at. */
export interface Effort { every: number; side: number }
export type ToTrack =
  | { type: 'look'; base: string }
  | { type: 'find'; id: number; from: Footage; what: What; t: number; side: number }
  | { type: 'track'; id: number; from: Footage; what: What; a: number; b: number; cuts: number[]; marks: Mark[]; effort: Effort };
export type FromTrack =
  | { type: 'stage'; id: number; stage: 'fetch' | 'open' | 'track'; done: number; total: number; ms?: number } // ms: measured time per picture
  | { type: 'found'; id: number; boxes: [number, number, number, number][] }
  | { type: 'done'; id: number; found: Found; ms: number }
  | { type: 'failed'; id: number; message: string };
