// One word in one place that changes its letters every tenth of a second: each look is a text of its own, through all steps after the reading.
import { expect, it } from 'vitest';
import { once } from '../src/ai/text/arrive.ts';
import { decide } from '../src/ai/text/relook.ts';
import { twins } from '../src/ai/text/twins.ts';
import type { FoundText } from '../src/ai/text/types.ts';

const w = (start: number, end: number, width: number, font: string, weight: number): FoundText => ({ text: 'BOLD', start, end, x: 0.5, y: 0.5, w: width, h: 0.05, rot: 0, style: { font, weight, text: 'BOLD', color: '#ffffff', italic: false }, animIn: '', animInDur: 0.5, animOut: '', animOutDur: 0.5, animLoop: '', confidence: 0.95 }) as FoundText;
const row = [w(1.3, 1.73, 0.346, 'Geist', 600), w(1.73, 1.83, 0.403, 'Poppins', 800), w(1.83, 1.93, 0.39, 'Poppins', 400), w(1.93, 2.03, 0.497, 'Cinzel', 400), w(2.03, 2.13, 0.355, 'JetBrains Mono', 500), w(2.13, 2.23, 0.364, 'Cinzel', 400), w(2.23, 4.03, 0.346, 'Geist', 600)];
const all = { once, twins: (l: FoundText[]) => twins(l, true), decide: (l: FoundText[]) => decide(l.map((f) => ({ f, words: [] })) as never, 1080, 1920) };

for (const [name, f] of Object.entries(all)) {
  it(`${name} keeps every look of a word that changes its font`, () => expect(f(row).map((q) => [q.start, q.end])).toEqual(row.map((q) => [q.start, q.end])));
  it(`${name}: the same letters read twice in a row are still one text`, () => expect(f([w(1, 2, 0.4, 'Geist', 600), w(2, 3, 0.401, 'Geist', 600)]).map((q) => [q.start, q.end])).toEqual([[1, 3]]));
}
it('a word that is gone for a moment and comes back alike flickers', () => { const [q, ...more] = all.decide([w(1, 1.5, 0.4, 'Geist', 600), w(1.7, 2.5, 0.4, 'Geist', 600)]); expect(more).toEqual([]); expect(q.end).toBe(2.5); expect(q.animLoop).toBe('blink'); });
