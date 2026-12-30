// What the page and the camera worker say to each other. Times are seconds of the file; places in a picture are measured from its middle, in long sides.
import type { Footage } from '../track/protocol.ts';
import type { SteadyFile } from '../../core/steady.ts';
import type { SceneFile } from '../../core/space.ts';
import type { Under } from './surface.ts';

export type ToSpace =
  | { type: 'solve'; id: number; from: Footage; a: number; b: number; side: number }
  | { type: 'steady'; id: number; from: Footage; a: number; b: number; side: number }
  | { type: 'spot'; id: number; from: Footage; file: SceneFile; shot: number; i: number; u: number; v: number; side: number; known?: Under } // known: the surface there, when it was marked
  | { type: 'hold'; id: number; from: Footage; file: SceneFile; shot: number; i: number; spots: { u: number; v: number; at: number[]; from?: number; to?: number }[]; side: number; at: number[] }; // at: the middle of the thing. spots: places in picture i and in space; from, to: the pictures in which the scan saw them
export type FromSpace =
  | { type: 'at'; id: number; part: number } // 0 to 1
  | { type: 'solved'; id: number; file: SceneFile; ms: number }
  | { type: 'steadied'; id: number; file: SteadyFile; ms: number }
  | { type: 'spot'; id: number; at: Under }
  | { type: 'held'; id: number; hold: number[]; grow?: number[] }
  | { type: 'failed'; id: number; message: string };
