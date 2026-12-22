// What the part that reads words in a finished video hands over. See engine/study.ts for how it is called.
import type { TextStyle } from '../../core/model.ts';

export interface FoundText {
  text: string; start: number; end: number;
  x: number; y: number; w: number; h: number; rot: number; // middle and size as shares of the frame, turn in degrees
  style: Partial<TextStyle>;
  animIn: string; animInDur: number; animOut: string; animOutDur: number; animLoop: string;
  confidence: number; note?: string;
}
export interface TextOptions { width: number; height: number; duration: number; fps: number; base: string } // size of the finished video; base: where the app's files are
export interface TextStudyLike {
  /** Whether a picture at this time is wanted. Called for every frame that goes by. */
  wants(t: number): boolean;
  /** One picture, about 480 pixels wide, upright. */
  push(img: OffscreenCanvas | Uint8ClampedArray, t: number): void;
  finish(progress: (v: number) => void, cancelled: () => boolean): Promise<FoundText[]>;
}
