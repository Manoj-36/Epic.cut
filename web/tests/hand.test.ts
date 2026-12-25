import { describe, expect, it } from 'vitest';
import { SCALE, WEIGHTS } from '../src/ai/text/hand.data.ts';
import { handOf, small } from '../src/ai/text/hand.ts';

// letters made of bars: an l or an i, as wide as asked, with or without feet, leaning or not
const draw = (stem: number, feet: boolean, lean = 0) => { const w = 200, h = 60, m = new Float32Array(w * h); for (const cx of [30, 65, 100, 135, 170]) for (let y = 4; y < 56; y++) { const c = cx + (30 - y) * lean, half = feet && (y < 8 || y > 51) ? stem / 2 + 7 : stem / 2; for (let x = Math.round(c - half); x < Math.round(c + half); x++) if (x >= 0 && x < w) m[y * w + x] = 1; } return { m, w, box: [10, 4, 190, 56] as [number, number, number, number] }; };
const say = (d: ReturnType<typeof draw>) => handOf(d.m, d.w, d.box);

describe('what kind of letters a word is written in', () => {
  it('has all the numbers of the net', () => { expect(SCALE).toHaveLength(10); expect(atob(WEIGHTS)).toHaveLength(21918); });
  it('tells thin, plain and fat strokes apart', () => { const [a, b, c] = [3, 7, 14].map((s) => say(draw(s, false)).heft); expect(a[0]).toBeGreaterThan(b[0]); expect(c[2]).toBeGreaterThan(b[2]); expect(c[2]).toBeGreaterThan(Math.max(c[0], c[1])); });
  it('sees feet and lean', () => { expect(say(draw(7, true)).serif).toBeGreaterThan(say(draw(7, false)).serif); expect(say(draw(7, false, 0.22)).lean).toBeGreaterThan(say(draw(7, false)).lean); });
  it('keeps the middle of a long word and the shares of a short one', () => { const d = draw(8, false), p = small(d.m, d.w, d.box); expect(p).toHaveLength(28 * 96); expect(Math.max(...p)).toBeCloseTo(1); const one = small(d.m, d.w, [26, 4, 34, 56]); expect(one[14 * 96 + 48]).toBeCloseTo(1); expect(one[14 * 96]).toBe(0); });
});
