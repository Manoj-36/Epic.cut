export type ToVoice = { type: 'begin'; base: string } | { type: 'sound'; l: Float32Array; r: Float32Array } | { type: 'end' };
export type FromVoice = { type: 'ready' } | { type: 'voice'; l: Int16Array<ArrayBuffer>; r: Int16Array<ArrayBuffer> } | { type: 'failed'; message: string };
