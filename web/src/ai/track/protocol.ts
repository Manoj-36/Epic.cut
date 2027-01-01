// What the page and the tracking worker say to each other. Positions are in pixels of the upright picture, times in
// seconds of the file.
import type { Asset, Tap, Taps } from '../../core/model.ts';
export type { Tap, Taps };
import type { Found, Mark, What } from '../../core/follow.ts';

export interface Footage { id: string; file: Blob; info: Asset }
/** How hard to work: every n-th picture, and the longer side of the copy that is looked at. */
export interface Effort { every: number; side: number; looks?: number } // looks: how often a second an object's outline is looked for; 0 or nothing: only the light tracker
/** How large the model sees the part of the picture around the object. 0: the worker chooses, by picture or clip and by how fast this device is. */
export type CutSize = 0 | 512 | 768 | 1024;
/** What did the work, for the small print. */
export interface Ran { model: string; size: number; on: 'webgpu' | 'wasm' }
/** What is known from other pictures: the outline so far, or the marks on them when there is none yet. */
export interface Prior { matte?: Blob; marks?: Taps[] }
/** A run through a clip as far as it got, to go on from after the page was closed. Belongs to exactly one clip, stretch and set of points (`key`). */
export interface Held { key: string; way: 1 | -1; at: number; size: CutSize; rest: unknown; lines: unknown[] }
export type ToTrack =
  | { type: 'look'; base: string; careful?: boolean; alone?: boolean; two?: boolean; plain?: boolean } // two: there are cores and memory for a second worker. careful: a phone whose browser closes the page when it takes too much memory. alone: this worker opens the graphics chip and nothing else, so only one engine is ever in memory
  | { type: 'find'; id: number; from: Footage; what: What; t: number; side: number; /** Bodies only: looks from near around this middle (x, y) at somebody this tall, in pixels of the file. */ near?: [number, number, number]; /** Bodies only: whoever is found is read once more by their joints, which says how tall they are and drops what is nobody. */ sure?: boolean }
  | { type: 'track'; id: number; from: Footage; what: What; a: number; b: number; cuts: number[]; marks: Mark[]; effort: Effort }
  | { type: 'suggest'; id: number; from: Footage; t: number }
  | { type: 'faces'; id: number; pics: { data: Uint8ClampedArray; width: number; height: number }[] } // faces in pictures that are already drawn
  | { type: 'spot'; id: number; from: Footage; t: number; x: number; y: number }
  | { type: 'peek'; id: number; from: Footage; at: Taps; size: CutSize; prior?: Prior }
  // marks: the first says what the thing is, the others correct what was followed up to them. every: look at each n-th
  // picture, 0 for as many as this device has time for. keepBefore: only the mark at t is new, the rest comes from this outline.
  | { type: 'cut'; id: number; from: Footage; a: number; b: number; marks: Taps[]; size: CutSize; every: number; keepBefore?: { t: number; matte: Blob }; back?: Held; proof?: Shape; one?: number }; // back: go on with a run that was cut short. one: so many points at the start mean one thing. proof: what the processor made of the first mark; the graphics chip must see the same
/** An outline as the page keeps it: cells 0 to 255, w by h of them over rect. */
export interface Shape { w: number; h: number; rect: [number, number, number, number]; cells: Uint8Array }
export type FromTrack =
  | { type: 'stage'; id: number; stage: 'fetch' | 'open' | 'track'; done: number; total: number; ms?: number; ran?: Ran } // ms: measured time per picture
  | { type: 'found'; id: number; boxes: [number, number, number, number][] }
  | { type: 'faced'; id: number; faces: [number, number, number, number][][] }
  | { type: 'spotted'; id: number; grip: number; better: [number, number] | null } // grip: under 1 there is too little to hold on to
  | { type: 'done'; id: number; found: Found; ms: number }
  | { type: 'suggested'; id: number; box: [number, number, number, number] | null; taps: Tap[] }
  | { type: 'peeked'; id: number; w: number; h: number; rect: [number, number, number, number]; cells: Uint8Array; share: number; ran: Ran; meant: Tap[]; one: number } // meant: what the points were taken to mean. cells: 0 to 255, w by h of them over rect; share: part of the picture that is kept
  | { type: 'held'; id: number; held: Held }
  | { type: 'part'; id: number; from: number; to: number; matte: Blob }
  | { type: 'cut'; id: number; matte: Blob; ms: number; gone: number; looked: number; weak: number[]; ran: Ran } // ms: for each of at most 31 pictures a second. gone: pictures in which the object was not seen. weak: moments to check
  | { type: 'failed'; id: number; message: string };
