import type { Asset, Project } from '../core/model.ts';
import type { Device } from './device.ts';

export interface ExportOptions { height: number; fps: number; format: 'mp4' | 'webm'; codec: 'avc' | 'hevc' | 'av1' | 'vp9'; quality: number; /** bits per second; without it `quality` decides */ bitrate?: number; from?: number; to?: number; audioOnly?: boolean }
/** Measured over the last second of playback: pictures drawn, pictures skipped or shown late, and the preview's size factor. */
export interface Stats { fps: number; late: number; frames: number; scale: number }

export type ToWorker =
  | { type: 'init'; canvas?: OffscreenCanvas; base: string; device?: Device | null; role?: 'preview' | 'export'; without?: string[] }
  | { type: 'project'; project: Project }
  | { type: 'size'; w: number; h: number }
  | { type: 'seek'; t: number }
  | { type: 'play'; t: number; id: number }
  | { type: 'sync'; t: number; at: number }
  | { type: 'pause'; t: number }
  | { type: 'thumbs'; want: { asset: string; step: number; i: number }[] }
  | { type: 'pcm'; id: number; l: Float32Array | null; r: Float32Array | null; rate: number }
  | { type: 'hidden'; hidden: boolean }
  | { type: 'tight'; on: boolean } // other work needs the device: no light copies meanwhile, and a phone closes what it does not need right now
  | { type: 'device'; device: Device }
  | { type: 'rpc'; id: number; call: string; args: unknown[] };

export type FromWorker =
  | { type: 'ready' }
  | { type: 'fatal'; message: string }
  | { type: 'reply'; id: number; ok: boolean; value: unknown }
  | { type: 'progress'; id: number; value: unknown }
  | { type: 'primed'; id: number }
  | { type: 'audio'; id: number; frame: number; l: Float32Array; r: Float32Array }
  | { type: 'ended' }
  | { type: 'thumb'; asset: string; step: number; i: number; img: ImageBitmap }
  | { type: 'needPcm'; id: number; file: ArrayBuffer; rate: number }
  | { type: 'device'; device: Device }
  | { type: 'proxy'; asset: string; done: number } // 0..1 while a light copy is being made, 1 when in use, -1 when given up
  | { type: 'note'; key: string; message: string }
  | { type: 'shown' } // a first picture, maybe not yet the exact one
  | { type: 'drawn'; t: number; some: boolean /* there was something to draw */ }
  | { type: 'stats'; stats: Stats };

export type { Asset };
