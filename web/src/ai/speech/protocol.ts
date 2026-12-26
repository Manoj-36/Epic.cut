import type { Word } from '../../core/words.ts';
import type { Score } from './manifest.ts';

/** What can be said about a language before anything is downloaded. */
export interface LangState {
  lang: string;
  why?: 'none' | 'webgpu' | 'memory'; // why there is no model for it here
  model?: { id: string; name: string; licence: string; precision: string; size: number; left: number; score?: Score }; // `left`: bytes still to download, the runtime included
}
export interface Stretch { asset: string; from: number; to: number } // seconds of the source

export type ToSpeech =
  | { type: 'look'; base: string; memoryMB: number; tight: boolean }
  | { type: 'start'; id: number; lang: string; stretches: Stretch[]; careful: boolean }
  | { type: 'sound'; n: number; x: Float32Array | null; rate: number; skip: number }
  | { type: 'forget'; model: string };
export type FromSpeech =
  | { type: 'seen'; langs: LangState[]; gpu: boolean }
  | { type: 'stage'; id: number; stage: 'fetch' | 'open' | 'hear'; done: number; total: number }
  | { type: 'need'; n: number; asset: string; from: number; to: number }
  | { type: 'words'; id: number; stretch: number; words: Word[] }
  | { type: 'less' } // the large kind was too much for this device's memory
  | { type: 'end'; id: number }
  | { type: 'failed'; id: number; message: string };
