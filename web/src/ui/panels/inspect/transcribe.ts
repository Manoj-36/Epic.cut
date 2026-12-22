// Turning speech into words. This is where a speech model plugs in; none ships with the app yet,
// so `speech.ready` is false and nothing here pretends otherwise.
//
// To add one: put the model file in web/public/models, run it in the engine worker (as engine/cutout.ts
// does for background removal), set `speech.ready` to true, and make `transcribe` return lines timed in
// source seconds. The captions panel already places them on the timeline.
import type { Line } from './captions.ts';

export const speech = { ready: false, why: 'Writing captions by itself needs a speech model file, and this version of Epic Cut does not include one.' };
export const transcribe = async (_assetId: string): Promise<Line[]> => { throw new Error(speech.why); };
