import type { Ort } from '../../speech/graphs.ts';
export interface Seeing { readonly feats0: unknown }
export interface Cutting { raw: unknown; mask: Float32Array; side: number; visible: boolean; sure: number }
export class CutoutTracker {
  static create(ort: Ort, load: (name: string) => Promise<Uint8Array>, options?: Record<string, unknown>, stay?: boolean): Promise<CutoutTracker>;
  size: number; grid: number;
  reset(): void;
  free(f: Seeing): void;
  close(): void;
  see(px: Uint8ClampedArray | Uint8Array, ch?: number): Promise<Seeing>;
  point(f: Seeing, points: [number, number][], labels: number[]): Promise<Cutting>;
  start(f: Seeing, r: Cutting): Promise<void>;
  next(f: Seeing): Promise<Cutting>;
  keep(f: Seeing, r: Cutting): Promise<void>;
}
