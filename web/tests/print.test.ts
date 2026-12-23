import { describe, expect, it } from 'vitest';
import english from '../src/ai/text/english.txt?raw';
import { Lexicon } from '../src/ai/text/lexicon.ts';
import { type Sight, type Still, glances } from '../src/ai/text/glance.ts';
import { agree, printSpans, readPrint, settlePrint } from '../src/ai/text/print.ts';
import { signsOf } from '../src/ai/text/words.ts';

const lex = new Lexicon(english), spell = (t: string) => { const l = [...t]; return lex.spell(signsOf(t, l.map((_, i) => (i + 0.5) / l.length), l.map(() => 0.9), null)).text; };
const row = (t: number, y: number, text: string): Sight => ({ t, x: 0.5, y, w: 0.8, h: 0.04, a: 0, text, conf: 0.9 });

describe('small print', () => {
  it('puts several readings of one line to the vote', () => {
    expect(agree([{ text: 'the smal boat came in', conf: 0.9 }, { text: 'the small boat cme in', conf: 0.92 }, { text: 'the smallboat came n', conf: 0.9 }])).toBe('the small boat came in');
    expect(agree([])).toBe('');
  });
  it('finds spaces from the words alone where no gap was measured, and leaves names in one piece', () => {
    expect(spell('the small boat came in')).toBe('the small boat came in'); expect(spell('wheniwalk')).toBe('when i walk'); expect(spell('mygarden')).toBe('my garden');
    expect(spell('Sunday')).toBe('Sunday'); expect(spell('ravishankar')).not.toContain(' '); expect(spell('ravi.kumar')).toBe('ravi.kumar'); expect(spell('@mygarden')).toBe('@mygarden');
  });
  it('reads a paragraph as one text, from its first picture to its last', async () => {
    const A = 'the small boat came inwiththetide', B = 'andeverybodywenthomeagain', all = Array.from({ length: 12 }, (_, i) => [row(i / 10, 0.3, A), row(i / 10, 0.35, B)]).flat(), spans = printSpans(all, 0.1); expect(spans).toHaveLength(1);
    const p = await readPrint(spans[0], 0.1, async (t) => [{ at: row(t, 0.3, A), said: [{ text: A, conf: 0.9 }] }, { at: row(t, 0.35, B), said: [{ text: B, conf: 0.9 }] }], spell, (s) => lex.known(s));
    expect(p.map((q) => q.text)).toEqual(['the small boat came in with the tide\nand everybody went home again']); expect(p[0].from).toBeLessThan(0.01); expect(p[0].to).toBeCloseTo(1.15, 2);
    expect(settlePrint([p[0], { ...p[0], from: 1.2, to: 1.6 }])).toHaveLength(1);
  });
  it('leaves out rows that make no sense', async () => {
    const X = 'qwrtzplkmnbvcxgfdsahjklw', spans = printSpans(Array.from({ length: 8 }, (_, i) => row(i / 10, 0.3, X)), 0.1);
    expect(await readPrint(spans[0], 0.1, async (t) => [{ at: row(t, 0.3, X), said: [{ text: X, conf: 0.9 }] }], spell, (s) => lex.known(s))).toEqual([]);
  });
});

describe('quick words, followed by their looks', () => {
  const W = 100, still = (t: number, on: boolean): Still => { const y = new Uint8Array(W * 60).fill(200); if (on) for (let j = 20; j < 32; j++) for (let i = 30; i < 60; i++) if ((i * 7 + j * 5) % 11 < 5) y[j * W + i] = 10; return { t, w: W, h: 60, y }; };
  const word = (t: number, text: string): Sight => ({ t, x: 0.45, y: 0.26, w: 0.3, h: 0.12, a: 0, text, conf: 0.97 });
  it('keeps a word for as long as its letters can be seen, read or not', () => {
    const g = glances([word(0.3, 'garden'), word(0.4, 'garden'), word(0.5, 'garden')], 0.1, (s) => s, () => 1, Array.from({ length: 12 }, (_, i) => still(i / 10, i > 1 && i < 9)));
    expect(g).toHaveLength(1); expect(g[0].from).toBeCloseTo(0.15, 5); expect(g[0].to).toBeCloseTo(0.85, 5);
  });
  it('takes two words apart when the second came up on the left of the first', () => {
    const a = (t: number, text: string, x: number, w: number): Sight => ({ t, x, y: 0.3, w, h: 0.1, a: 0, text, conf: 0.97 }), g = glances([a(0, 'boat', 0.6, 0.2), a(0.1, 'boat', 0.6, 0.2), a(0.2, 'boat', 0.6, 0.2), a(0.3, 'smallboat', 0.48, 0.44), a(0.4, 'smallboat', 0.48, 0.44), a(0.5, 'smallboat', 0.48, 0.44)], 0.1, (s) => s, () => 1);
    expect(g.map((q) => q.text).sort()).toEqual(['boat', 'small']);
  });
});
