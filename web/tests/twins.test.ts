import { describe, expect, it } from 'vitest';
import { oneByOne, twins } from '../src/ai/text/twins.ts';
import type { FoundText } from '../src/ai/text/types.ts';

const text = (t: string, start: number, end: number, x: number, y: number, w: number, h = 0.03, more: Partial<FoundText> = {}): FoundText => ({ text: t, start, end, x, y, w, h, rot: 0, style: { text: t }, animIn: '', animInDur: 0, animOut: '', animOutDur: 0, animLoop: '', confidence: 0.9, ...more });
const say = (l: FoundText[]) => l.map((f) => `${f.text} ${f.start}-${f.end}`);

describe('words read twice', () => {
  it('a piece of a line that is there in full goes', () => { expect(say(twins([text('we go anyway', 0.4, 2.4, 0.5, 0.5, 0.47), text('we go', 0.4, 2.4, 0.36, 0.5, 0.19)]))).toEqual(['we go anyway 0.4-2.4']); });
  it('the lost end of a line comes back', () => { expect(say(twins([text('try it for a month', 0, 1.07, 0.5, 0.5, 0.6), text('try it for', 1.02, 1.6, 0.4, 0.5, 0.3)]))).toEqual(['try it for a month 0-1.6']); });
  it('a digit inside a word of another script is part of it', () => { expect(say(twins([text('ನಮ್ಮ ಊರು', 4, 4.2, 0.5, 0.5, 0.4, 0.06), text('6', 4, 5.6, 0.4, 0.5, 0.05)]))).toEqual(['ನಮ್ಮ ಊರು 4-5.6']); });
  it('one word seen for two stretches is one', () => { expect(say(twins([text('he', 6.5, 7.1, 0.5, 0.5, 0.1), text('he', 6.8, 7.8, 0.5, 0.5, 0.101)]))).toEqual(['he 6.5-7.8']); });
  it('words that follow each other in one place stay, and so does a small word beside a big one', () => {
    const l = [text('in', 1, 1.15, 0.5, 0.5, 0.1, 0.1), text('paper', 1.13, 1.3, 0.5, 0.5, 0.4, 0.1), text('to', 1, 3, 0.7, 0.52, 0.12, 0.06), text('coming', 1, 3, 0.55, 0.5, 0.3, 0.03)]; expect(twins(l)).toBe(l);
  });
  it('a line that was also read word by word gives way to its words', () => { expect(say(twins([text('so i', 0.3, 2.6, 0.5, 0.5, 0.3), text('so', 0.1, 2.6, 0.42, 0.5, 0.14), text('i', 0.3, 2.6, 0.62, 0.5, 0.02)]))).toEqual(['so 0.1-2.6', 'i 0.3-2.6']); });
  it('words that came one by one get their own moments, those between are taken evenly', () => {
    const f = text('wrote to 7 of', 6.8, 9, 0.36, 0.35, 0.42), ws = [['wrote', 0.25], ['to', 0.39], ['7', 0.45], ['of', 0.53]].map(([t, x]) => ({ text: t as string, x: x as number, y: 0.35 }));
    const got = oneByOne(f, ws, [f, text('w ote', 6.95, 9, 0.26, 0.35, 0.21), text('to', 7.1, 9, 0.39, 0.35, 0.06), text('of', 7.7, 9, 0.53, 0.35, 0.07)]); expect(got).toEqual([{ at: 6.8, alone: false }, { at: 7.1, alone: true }, { at: 7.4, alone: false }, { at: 7.7, alone: true }]);
    expect(oneByOne(f, ws, [f])).toBeNull();
  });
});
