import list from '../src/ai/text/english.txt?raw';
import { expect, it } from 'vitest';
import { Lexicon } from '../src/ai/text/lexicon.ts';
it('mends single slips and leaves names, numbers and other writing alone', () => {
  const L = new Lexicon(list);
  const p = (s: string) => L.polish(s);
  expect([p('wth me'), p('Iike'), p('momept'), p('.the.'), p("faster'"), p('1 1 /7/2006')]).toEqual(['with me', 'like', 'moment', 'the', 'faster', '11/7/2006']);
  expect([p('Kerala'), p('qzx'), p('ಮೈಸೂರು'), p('10 000'), p("don't"), p('SOCIETY')]).toEqual(['Kerala', 'qzx', 'ಮೈಸೂರು', '10 000', "don't", 'SOCIETY']);
});
