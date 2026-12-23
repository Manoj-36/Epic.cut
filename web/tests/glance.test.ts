import { expect, test } from 'vitest';
import { type Sight, glances } from '../src/ai/text/glance.ts';

const at = (text: string, from: number, to: number, o: Partial<Sight> = {}): Sight[] => Array.from({ length: Math.round((to - from) * 10) }, (_, i) => ({ t: +(from + i / 10).toFixed(3), x: 0.5, y: 0.5, w: 0.3, h: 0.08, a: 0, text, conf: 0.97, ...o }));
const say = (s: Sight[]) => glances(s, 0.1, undefined, () => 1).map((g) => [g.text, +g.from.toFixed(2), +g.to.toFixed(2)]);

test('one word after the other in the same place are two texts, to the picture', () => { expect(say([...at('went', 1, 1.5), ...at('home', 1.5, 2)])).toEqual([['went', 0.95, 1.45], ['home', 1.45, 1.95]]); });
test('a word that is misread once stays one text', () => { const s = at('followers', 1, 2); s[4] = { ...s[4], text: 'folowers', conf: 0.6 }; expect(say(s)).toEqual([['followers', 0.95, 1.95]]); });
test('a word that moves along is one text', () => { const s = at('faster', 1, 2).map((q, i) => ({ ...q, x: 0.3 + i * 0.04 })); expect(say(s)).toHaveLength(1); });
test('a speck seen in one picture is nothing', () => { expect(say([...at('x', 1, 1.1), ...at('hello', 1, 2, { y: 0.8 })])).toEqual([['hello', 0.95, 1.95]]); });
test('covered for a moment it is still the same text', () => { expect(say([...at('went', 1, 1.5), ...at('went', 1.7, 2)])).toEqual([['went', 0.95, 1.95]]); });
