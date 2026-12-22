// The parts of the text reader that need no canvas: cutting letters out, words, spaces, shapes. The whole reader is tested by tests/text.
import { describe, expect, it } from 'vitest';
import { lookOf } from '../src/ai/text/look.ts';
import { type Patch, distance, frameOf, hex, shapesOf, yuvOf } from '../src/ai/text/pixels.ts';
import english from '../src/ai/text/english.txt?raw';
import { Lexicon, type Sign } from '../src/ai/text/lexicon.ts';
import { signsOf } from '../src/ai/text/words.ts';

const W = 200, H = 118, PAD = 31;
/** Three thick letters "I" and one "L" in one colour, optional outline, over noise that changes from moment to moment. */
const patch = (seed: number, fill: string, edge = '', back = 90): Patch => {
  const d = new Float32Array(W * H * 3), f = yuvOf(fill), e = edge ? yuvOf(edge) : null; let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), bars = [[40, 50], [70, 80], [100, 110], [130, 140]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, inY = y >= 36 && y < 82, on = bars.some(([a, b]) => x >= a && x < b && inY) || (x >= 130 && x < 160 && y >= 72 && y < 82), near = e && (bars.some(([a, b]) => x >= a - 5 && x < b + 5 && y >= 31 && y < 87) || (x >= 125 && x < 165 && y >= 67 && y < 87));
    const c = on ? f : near ? e! : [back + 70 * Math.sin((x + seed * 13) / 9) * Math.cos((y + seed * 7) / 11), 128 + 20 * rnd(), 128 - 20 * rnd()];
    for (let q = 0; q < 3; q++) d[q * W * H + i] = c[q];
  }
  return { w: W, h: H, d };
};

describe('letters out of a picture', () => {
  it('finds the colour of the letters and leaves the moving picture out', () => {
    const [l] = lookOf([1, 2, 3].map((s) => patch(s, '#ffe14d')), PAD);
    expect(l.score).toBeGreaterThan(0.7); expect(hex(...l.fill)).toMatch(/^#f[c-f]/); expect(l.edge).toBeNull();
    const on = l.letters.filter((v) => v > 0.5).length; expect(Math.abs(on - (4 * 460 + 200))).toBeLessThan(260);
  });
  it('tells an outline from the letters', () => {
    const [l] = lookOf([1, 2, 3].map((s) => patch(s, '#ffffff', '#101010')), PAD);
    expect(l.edge).not.toBeNull(); expect(l.fill[0]).toBeGreaterThan(230); expect(l.edge![0]).toBeLessThan(40); expect(l.edgeW).toBeGreaterThan(3); expect(l.edgeW).toBeLessThan(7.5);
  });
});

describe('small tools', () => {
  it('keeps the brightness of a frame and halves its colour', () => {
    const d = new Uint8ClampedArray(8 * 6 * 4).fill(255); for (let i = 0; i < d.length; i += 4) { d[i] = 200; d[i + 1] = 40; d[i + 2] = 40; }
    const f = frameOf({ width: 8, height: 6, data: d } as ImageData, 1); expect(f.y.length).toBe(48); expect(f.u.length).toBe(12); expect(hex(f.y[0], f.u[0], f.v[0])).toMatch(/^#c[6-9a]2[6-9a]2[6-9a]$/);
  });
  it('labels shapes and measures distances', () => {
    const m = [1, 0, 0, 0, 1, 0, 0, 0, 1]; expect(shapesOf(m, 3, 3).shapes.length).toBe(1); expect(shapesOf(m, 3, 3, false).shapes.length).toBe(3);
    expect(distance([1, 0, 0, 0], 4, 1)[3]).toBeCloseTo(3);
  });
  it('puts spaces where the letters stand apart', () => {
    const m = new Float32Array(100 * 10), put = (x: number) => { for (let y = 0; y < 10; y++) for (let q = 0; q < 6; q++) m[y * 100 + x + q] = 1; }; [0, 7, 14, 30, 37].forEach(put);
    const s = signsOf('abcde', [3, 10, 17, 33, 40].map((x) => x / 100), [], { m, w: 100, h: 10, box: [0, 0, 43, 10] }); expect(s.map((q) => q.gap > 0.5)).toEqual([false, false, false, true, false]); expect(words.spell(s).text).toBe('abc de');
  });
});

const words = new Lexicon(english);
/** Letters with a gap before each: `|` a clear space, `~` a gap that could be either, as in tight setting. */
const line = (t: string, sure = 1): Sign[] => { const o: Sign[] = []; let gap = 0; for (const c of t) if (c === '|') gap = 0.25; else if (c === '~') gap = 0.1; else { o.push({ c, sure, gap: o.length ? gap : 0, said: gap > 0.2, x: 0 }); gap = 0.02; } return o; };
describe('spaces and near misses', () => {
  const read = (t: string, sure = 1) => words.spell(line(t, sure)).text;
  it('are settled by words where a gap could be either', () => {
    expect(read('it~was|just~an|idea.')).toBe('it was just an idea.'); expect(read('collabora~ted|with|me')).toBe('collaborated with me'); expect(read('be~lieved')).toBe('believed'); expect(read('again~and|again')).toBe('again and again');
  });
  it('leave names, other languages and numbers alone', () => { for (const t of ['Mysore', 'Chamundi|Hills', 'awais|yaps', 'FT|KERALA', 'namaskara|guru', '11/7/2006', '100000', 'Nagarhole']) expect(read(t)).toBe(t.replace('|', ' ')); });
  it('mend a letter only when one word fits', () => { expect(read('cIients')).toBe('clients'); expect(read('SCCIETY', 0.7)).toBe('SOCIETY'); expect(read('Zcrvix', 0.7)).toBe('Zcrvix'); expect(read('l|am')).toBe('i am'); const maybe = (t: string) => words.spell(line(t, 0.7)).maybe; expect(maybe('it|is|movng')).toBe('it is moving'); expect(maybe('collabcraited')).toBe('collaborated'); expect(maybe('edltng|for')).toBe('editing for'); expect(maybe('moming')).toBe('morning'); expect(maybe('Zcrvix')).toBe(''); });
  it('never put a space where letters stand close', () => { for (const t of ['together', 'nowhere', 'forget', 'Mysorepak', 'weekend']) expect(read(t)).toBe(t); });
});
