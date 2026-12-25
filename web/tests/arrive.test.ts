// Words by the moment they come: what is new, stays and has one colour is kept apart from what was there and from a moving picture.
import { describe, expect, it } from 'vitest';
import english from '../src/ai/text/english.txt?raw';
import { Arrivals } from '../src/ai/text/arrive.ts';
import { Lexicon } from '../src/ai/text/lexicon.ts';
import { frameOf } from '../src/ai/text/pixels.ts';
import type { FoundText } from '../src/ai/text/types.ts';

const W = 200, H = 300, words = new Lexicon(english);
type Bar = { x: number; y: number; w: number; h: number; c: [number, number, number]; from: number; to?: number; fade?: number };
/** Ten pictures a second over a soft ground that drifts. */
const film = (bars: Bar[], seconds: number, cutAt = 99) => {
  const a = new Arrivals(); for (let n = 0; n <= seconds * 10; n++) {
    const t = n / 10, d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const g = t >= cutAt ? 150 - y / 4 : 40 + 20 * Math.sin((x + n) / 40) + y / 10, i = (y * W + x) * 4; d[i] = g; d[i + 1] = g * 0.9; d[i + 2] = g * 0.8; d[i + 3] = 255; }
    for (const b of bars) if (t >= b.from - 1e-6 && t < (b.to ?? 99)) { const k = b.fade ? Math.min(1, (t - b.from) / b.fade + 0.1) : 1; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { const i = (y * W + x) * 4; for (let q = 0; q < 3; q++) d[i + q] = d[i + q] * (1 - k) + b.c[q] * k; } }
    a.push(frameOf({ data: d, width: W, height: H } as ImageData, t));
  } return a.all;
};
const white: [number, number, number] = [250, 250, 250], red: [number, number, number] = [208, 20, 20];

describe('what comes', () => {
  it('two marks that touch come apart when they come one after the other', () => {
    const l = film([{ x: 40, y: 100, w: 6, h: 30, c: white, from: 0.5 }, { x: 46, y: 100, w: 20, h: 30, c: red, from: 0.8 }], 1.6);
    expect(l.map((b) => b.t)).toEqual([0.5, 0.8]); expect(l[0].tint[0]).toBeGreaterThan(220); expect(l[1].tint[2]).toBeGreaterThan(190);
    expect(l[1].shapes[0].x0 + l[1].x0).toBe(46); expect(l[1].shapes[0].x1 + l[1].x0).toBe(66);
  });
  it('tells how long a mark stays', () => { const l = film([{ x: 40, y: 100, w: 20, h: 30, c: white, from: 0.5, to: 1.2 }], 2); expect(l[0].t).toBe(0.5); expect(l[0].to).toBeCloseTo(1.1, 5); });
  it('what fades in is found once it is nearly there', () => { const l = film([{ x: 40, y: 100, w: 20, h: 30, c: white, from: 0.5, fade: 0.2 }], 1.6); expect(l.length).toBeGreaterThan(0); expect(l[0].t).toBeLessThan(0.75); });
  it('a drifting picture and a cut are nothing new', () => { expect(film([], 2)).toEqual([]); expect(film([], 2, 1)).toEqual([]); });
});
describe('words that ran together', () => {
  const part = (text: string) => Arrivals.part({ text, style: { text } } as FoundText, words).text;
  it('are parted where every part is a word', () => { expect(part('wehadav anandno plan')).toBe('we had a van and no plan'); expect(part('paidme9')).toBe('paid me 9'); });
  it('names, numbers and longer words stay as they are', () => { for (const s of ['photoshop', 'Kaveri', 'Mysurupalace', 'iPhone 15', 'Photon platform', 'MYSURU', 'it was up']) expect(part(s)).toBe(s); });
});
