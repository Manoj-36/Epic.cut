export type ToSay = { type: 'begin'; base: string } | { type: 'say'; id: number; text: string; voice: string; speed: number };
export interface SaidWord { text: string; start: number; end: number }
export type FromSay = { type: 'ready' } | { type: 'part'; id: number; at: number } | { type: 'said'; id: number; sound: Float32Array<ArrayBuffer>; rate: number; words: SaidWord[]; lang: string } | { type: 'failed'; id?: number; message: string };
