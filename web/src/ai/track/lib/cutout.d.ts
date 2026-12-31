import type { Ort } from '../../speech/graphs.ts';
export interface Seen { readonly feats2: unknown; readonly part?: Part }
export interface Answer { mask: Float32Array; side: number; score: number; sure: number; pointer: Float32Array }
export interface Memory { t: number; tokens: Float32Array; pos: Float32Array; pointer: Float32Array; on?: number[] }
import type { Own } from '../net/hands.ts';
import type { Part } from '../net/net.ts';
export function numbers(px: Uint8ClampedArray | Uint8Array, size: number, ch?: number): Float32Array;
export class Thing { marked: Memory[]; past: Memory[] }
export class Cutout {
  static create(ort: Ort | null, load: (name: string) => Promise<Uint8Array>, options?: Record<string, unknown>, memory?: number, own?: (load: (name: string) => Promise<Uint8Array>, size: number) => Promise<Own>): Promise<Cutout>;
  own?: Own; size: number; side: number; memory: number; usual?: number; // memory: how many earlier pictures are looked at. usual: what it is when nobody changed it
  release(): Promise<void>;
  see(px: Uint8ClampedArray | Uint8Array | number, ch?: number, after?: number, part?: Part | null): Promise<Seen>; // part: only there is something to see
  hurry(): void;
  free(seen: Seen): void;
  tap(seen: Seen, points: [number, number][], labels: number[], prior?: Float32Array | null, thing?: Thing | null): Promise<Answer>;
  /** `near`: 32 by 32 places of the look for one of 512 (side / 4), not 0 where the thing may be; the others are worked out roughly. */
  next(seen: Seen, thing: Thing, near?: Uint8Array | null): Promise<Answer>;
  keep(seen: Seen, thing: Thing, r: { mask: Float32Array; score: number; pointer: Float32Array }, t: number, byHand?: boolean, near?: Uint8Array | null): Promise<void>;
}
