import type { Load } from './track-common.js';
export interface CutMask { mask: Float32Array; side: number; visible: boolean; confidence: number }
export class CutoutTracker {
  static create(ort: unknown, load: Load, o?: object): Promise<CutoutTracker>;
  size: number;
  reset(): void;
  encode(px: Uint8ClampedArray, ch?: 3 | 4): Promise<unknown>;
  start(px: Uint8ClampedArray, points: [number, number][], labels: number[], ch?: 3 | 4): Promise<CutMask>;
  next(px: Uint8ClampedArray, ch?: 3 | 4): Promise<CutMask>;
  ve: { release(): Promise<void> }; md: { release(): Promise<void> }; me: { release(): Promise<void> }; ma: { release(): Promise<void> };
}
