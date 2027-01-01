import { describe, expect, it } from 'vitest';
import english from '../src/ai/text/english.txt?raw';
import { Lexicon } from '../src/ai/text/lexicon.ts';
import { type Seen, joinWords } from '../src/ai/text/join.ts';
import { loneSigns, loneText } from '../src/ai/text/glyph.ts';
import { inkIn, truest } from '../src/ai/text/look.ts';
import { signsOf } from '../src/ai/text/words.ts';

const lex = new Lexicon(english), spell = (t: string) => { const l = [...t]; return lex.spell(signsOf(t, l.map((_, i) => (i + 0.5) / l.length), l.map(() => 0.9), null)); };

describe('slips of the reader', () => {
  it('drops the n before an m and the v beside a w that tight letters make it see', () => {
    expect(spell('canme').text).toBe('came'); expect(spell('ovwn').text).toBe('own'); expect(spell('inmate').text).toBe('inmate'); expect(lex.polish('drunmmer')).toBe('drummer');
  });
  it('does not guess a letter and a space at once', () => { expect(spell('followe').text).not.toContain(' '); });
  it('fills in what the edge of the picture cut off, if only one word fits', () => { expect(lex.whole('AYBE', true)).toBe('MAYBE'); expect(lex.whole('adly', true)).toBeNull(); expect(lex.whole('maybe', true)).toBeNull(); expect(lex.whole('mysuru', false)).toBeNull(); });
  it('puts sentences in tiny letters right word by word', () => {
    expect(lex.prose('Thesmal boatcame inwiththetide,and everybdy wenthome')).toBe('The small boat came in with the tide, and everybody went home');
    expect(lex.prose("Itisnt thefirst timewe triedthis")).toMatch(/the first time we tried this$/); expect(lex.prose('qwrtzpl kmnbvcx gfdsahjklw')).not.toMatch(/the|and/);
  });
});

describe('pieces of words', () => {
  const see = (t: number, text: string, x: number, w: number, conf = 0.97): Seen => ({ t, x, y: 0.5, w, h: 0.1, a: 0, text, conf, at: [...text].map((_, i) => (i + 0.5) / text.length), each: [...text].map(() => conf) });
  const join = (all: Seen[], times: number[]) => joinWords(all, times, (s) => { const r = lex.spell(signsOf(s.text, s.at, s.each, null)); return { text: lex.polish(r.text), spaces: r.spaces }; }, (s) => lex.known(s), [], (s, left) => lex.whole(s, left)).map((g) => [g.text, +g.from.toFixed(1), +g.to.toFixed(1)]);
  const times = Array.from({ length: 14 }, (_, i) => i / 10);
  it('counts what was read of a word that is still coming as that word', () => {
    expect(join([see(0.3, 'gured', 0.55, 0.3), see(0.4, 'gured', 0.55, 0.3), ...times.slice(5, 11).map((t) => see(t, 'figured', 0.5, 0.4))], times)).toEqual([['figured', 0.2, 1.1]]);
  });
  it('leaves the words of a line that stands still where they are, however its height is read', () => {
    const line = (k: number) => times.slice(0, 13).map((t, i) => ({ ...see(t, i < 5 ? 'figured' : 'figured out', i < 5 ? 0.35 : 0.45, (i < 5 ? 0.35 : 0.55) * (i === 9 ? k : 1)), h: i === 9 ? 0.1 * k : 0.1 })), at = (k: number) => joinWords(line(k), times, (s) => { const r = lex.spell(signsOf(s.text, s.at, s.each, null)); return { text: lex.polish(r.text), spaces: r.spaces }; }, (s) => lex.known(s), [], (s, left) => lex.whole(s, left)).flatMap((g) => g.sights.map((q) => [+q.x.toFixed(4), +q.w.toFixed(4)]));
    expect(at(1.18)).toEqual(at(1)); expect(at(1.4)).not.toEqual(at(1));
  });
  it('takes a line that jumps to the side for a new one', () => {
    const out = join(times.slice(0, 13).map((t) => (t < 0.65 ? see(t, 'doing', 0.3, 0.3) : see(t, 'doing', 0.42, 0.3))), times); expect(out.map((q) => q[0])).toEqual(['doing', 'doing']);
  });
});

describe('a lone sign', () => {
  const pic = (t: number, on: boolean, shift = 0) => { const w = 300, h = 220, y = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) y[j * w + i] = 40 + ((i + shift) % 9) + (j % 5); if (on) for (let j = 80; j < 120; j++) for (let i = 150; i < 155; i++) if (j < 85 || j > 91) y[j * w + i] = 245; return { t, w, h, y }; };
  it('is seen when only it changes, with its dot', () => { const l = loneSigns(pic(0, false), pic(0.1, true), []); expect(l).toHaveLength(1); expect(l[0].parts).toBe(2); expect(l[0].cx).toBeCloseTo(152.5 / 300, 2); expect(loneText('1', 2)).toBe('i'); expect(loneText('mm', 1)).toBe(''); });
  it('is left to the finders where they saw it', () => { expect(loneSigns(pic(0, false), pic(0.1, true), [{ cx: 0.5, cy: 0.33, w: 0.3, h: 0.15, a: 0 }])).toEqual([]); });
});

describe('the colour of a word', () => {
  it('is that of the moment at which it stood out most, and nearly white is white', () => {
    const w = 160, h = 120, patch = (v: number) => { const d = new Float32Array(w * h * 3).fill(128); for (let i = 0; i < w * h; i++) d[i] = 30; for (let y = 40; y < 80; y++) for (let x = 40; x < 120; x++) if (x % 6 < 2) d[y * w + x] = v; return { w, h, d }; };
    const faint = inkIn(patch(120), 31)!, full = inkIn(patch(200), 31)!; expect(full.gap).toBeGreaterThan(faint.gap); expect(truest([120, 128, 128], [faint, full])).toEqual([250, 128, 128]); expect(truest([120, 90, 180], [])).toEqual([120, 90, 180]);
  });
});
