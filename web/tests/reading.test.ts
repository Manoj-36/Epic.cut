// What goes wrong when a finished video is read: dark shots, words that a flash hides, things that only look like pictures on top.
import { describe, expect, it } from 'vitest';
import { settle } from '../src/engine/settle.ts';
import { wordLayers } from '../src/engine/layers.ts';
import { joinStrokes } from '../src/engine/strokes.ts';
import { smallSize, type Moment } from '../src/engine/frames.ts';

const z = smallSize(9 / 16), word = { x: 0.5, y: 0.5, w: 0.5, h: 0.12 };
/** Three seconds of a dark picture with a white word, striped like letters, from `a` to `b`. `light`: brightness of the ground at a time. */
const film = (a: number, b: number, light = (_: number) => 40) => Array.from({ length: 90 }, (_, i) => {
  const t = i / 30, m = new Uint8Array(z.w * z.h).fill(light(t)); if (t >= a - 1e-6 && t < b - 1e-6) for (let y = Math.round(z.h * 0.45); y < z.h * 0.55; y++) for (let x = Math.round(z.w * 0.27); x < z.w * 0.73; x++) if (x % 6 < 3) m[y * z.w + x] = 250;
  return { t, m } as unknown as Moment;
});
describe('words start and end on their frame', () => {
  it('moves a rough time to the frame where the word comes and goes', () => { const [q] = settle([{ ...word, start: 1.18, end: 2.08 }], film(1, 2), z, [], 3); expect(q.start).toBeCloseTo(1, 1); expect(q.end).toBeCloseTo(2, 1); expect(Math.abs(q.start - 1)).toBeLessThan(0.04); expect(Math.abs(q.end - 2)).toBeLessThan(0.04); });
  it('takes a word that is there from the first or to the last frame to the edge of the video', () => { const [q] = settle([{ ...word, start: 0.13, end: 2.8 }], film(0, 3), z, [], 3); expect([q.start, q.end]).toEqual([0, 3]); });
  it('leaves a word alone that already starts on a cut, though a flash hides it', () => { const [q] = settle([{ ...word, start: 1, end: 2 }], film(1, 2, (t) => (t >= 1 && t < 1.18 ? 250 : 40)), z, [1], 3); expect(q.start).toBe(1); });
  it('changes nothing where nothing can be seen', () => { const q = { ...word, start: 1.1, end: 1.9 }; expect(settle([q], film(9, 9), z, [], 3)[0]).toEqual(q); });
});
describe('words are no pictures on top', () => {
  const layer = { start: 1, dur: 1, box: { x: 0.5, y: 0.5, w: 0.4, h: 0.1 } };
  it('quick words after one another in one place', () => { const ws = [0, 1, 2, 3].map((k) => ({ start: 1 + k * 0.25, end: 1.25 + k * 0.25, x: 0.5, y: 0.5, w: 0.15, h: 0.08 })); expect(wordLayers([layer], ws)).toEqual([]); });
  it('a small caption on a picture leaves the picture', () => { const big = { ...layer, box: { x: 0.5, y: 0.5, w: 0.5, h: 0.4 } }; expect(wordLayers([big], [{ start: 1, end: 2, x: 0.5, y: 0.65, w: 0.3, h: 0.04 }])).toEqual([big]); });
});
it('the same line seen in both sizes is one line', () => { const s = { start: 1, end: 3, draw: 0.3, color: '#ffdc3c', width: 0.01, pts: [[0.2, 0.5], [0.6, 0.5]] as [number, number][], box: { x: 0.4, y: 0.5, w: 0.4, h: 0.01 } }; expect(joinStrokes([s], [{ ...s, start: 1.05 }])).toHaveLength(1); });
