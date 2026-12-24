import type { Clip } from '../../../core/model.ts';

/** Puts another effect on a clip. Settings made for the last one do not carry over. */
export const setEffect = (c: Clip, id: string, amount: number) => { if (c.effect !== id) { delete c.effectSpeed; delete c.effectSize; delete c.effectWay; delete c.effectLabel; delete c.tones; } c.effect = id; c.effectAmount = amount; };
