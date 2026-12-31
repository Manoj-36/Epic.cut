import type { Box, Frame, Load, Roi } from './track-common.js';
export interface Body { score: number; points: Float32Array; seen: Float32Array; size: number; roi: Roi }
export class BodyTracker {
  static create(ort: unknown, load: Load, o?: object): Promise<BodyTracker>;
  reset(): void;
  start(box: Box): void;
  find(f: Frame, o?: { min?: number; at?: { cx: number; cy: number; size: number } }): Promise<{ score: number; roi: Roi }[]>;
  next(f: Frame, o?: { dt?: number; smooth?: 'live' | false }): Promise<Body | null>;
  roi: Roi | null; last: Roi | null;
  det: { release(): Promise<void> }; net: { release(): Promise<void> };
}
