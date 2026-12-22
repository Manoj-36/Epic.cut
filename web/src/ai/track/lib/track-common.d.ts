// Types of the ready-made modules in this folder. They came with the models and are used as they are (docs/tracking.md).
export interface Frame { data: Uint8ClampedArray; width: number; height: number }
export type Load = (name: string) => Promise<Uint8Array>;
export type Box = [number, number, number, number]; // left, top, right, bottom, in frame pixels
export interface Roi { cx: number; cy: number; size: number; angle: number }
export interface Points { points: Float32Array; size: number; filled?: boolean }
export const iou: (a: ArrayLike<number>, b: ArrayLike<number>) => number;
export const smoothTrack: (track: (Points | null)[], o?: { strength?: number; maxGap?: number; noise?: number }) => (Points | null)[];
