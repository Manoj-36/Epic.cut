import type { Box, Frame, Load } from './track-common.js';
export interface Seen { box: Box; score: number; lost: boolean; agree?: number }
export class ObjectTracker {
  static create(ort: unknown, load: Load, o?: object): Promise<ObjectTracker>;
  start(f: Frame, box: Box): void;
  next(f: Frame, o?: { dt?: number; smooth?: 'live' | false; min?: number }): Promise<Seen>;
  b: [number, number, number, number]; // where it was seen last: middle, width, height
  net: { release(): Promise<void> };
}
export const joinTracks: (forward: Seen[], backward: Seen[]) => Seen[];
