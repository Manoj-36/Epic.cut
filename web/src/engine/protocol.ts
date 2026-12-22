import type { Asset, Project } from '../core/model.ts';

export interface ExportOptions { height: number; fps: number; format: 'mp4' | 'webm'; codec: 'avc' | 'hevc' | 'av1' | 'vp9'; quality: number; from?: number; to?: number; audioOnly?: boolean }
export interface Stats { fps: number; late: number; frames: number; scale: number }

export type ToWorker =
  | { type: 'init'; canvas: OffscreenCanvas; base: string }
  | { type: 'project'; project: Project }
  | { type: 'size'; w: number; h: number }
  | { type: 'seek'; t: number }
  | { type: 'play'; t: number; id: number }
  | { type: 'sync'; t: number; at: number }
  | { type: 'pause'; t: number }
  | { type: 'thumbs'; want: { asset: string; step: number; i: number }[] }
  | { type: 'pcm'; asset: string; l: Float32Array; r: Float32Array; rate: number }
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
  | { type: 'ambient'; img: ImageBitmap }
  | { type: 'needPcm'; asset: string }
  | { type: 'note'; key: string; message: string }
  | { type: 'drawn'; t: number }
  | { type: 'stats'; stats: Stats };

export type { Asset };
