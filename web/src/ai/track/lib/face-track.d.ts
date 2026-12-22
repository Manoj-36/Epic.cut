import type { Box, Frame, Load } from './track-common.js';
export interface Face { id: number; score: number; points: Float32Array | null; simple?: [number, number][]; size: number; angle: number; box: Box }
export class FaceTracker {
  static create(ort: unknown, load: Load, o?: object): Promise<FaceTracker>;
  reset(): void;
  cut(): void;
  find(f: Frame, o?: { side?: number; min?: number }): Promise<{ score: number; box: Box; pts: [number, number][] }[]>;
  next(f: Frame, o?: { maxFaces?: number; every?: number; side?: number; dt?: number; smooth?: 'live' | false }): Promise<Face[]>;
  det: { release(): Promise<void> }; mesh: { release(): Promise<void> };
}
