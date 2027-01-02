import { describe, expect, it } from 'vitest';
import { settled } from '../src/ai/text/whole.ts';
import { noLetters } from '../src/engine/strokes.ts';
import type { FoundText } from '../src/ai/text/types.ts';

const word = (text: string, o: Partial<FoundText> & { color?: string; weight?: number } = {}): FoundText => ({ text, start: 0, end: 1, x: 0.5, y: 0.5, w: 0.2, h: 0.05, rot: 0, animIn: '', animInDur: 0.5, animOut: '', animOutDur: 0.5, animLoop: '', confidence: 0.95, ...o, style: { color: o.color ?? '#fafafa', weight: o.weight ?? 400, font: 'Geist' } }) as FoundText;

describe('what the whole video tells', () => {
  const whites = ['one', 'two', 'three', 'four'].map((t, i) => word(t, { y: 0.1 + i * 0.2 })), reds = ['five', 'six', 'seven', 'eight'].map((t, i) => word(t, { y: 0.1 + i * 0.2, color: '#c30100' }));
  it('takes a faded colour for the one it is a shade of', () => {
    const out = settled([...whites, ...reds, word('thin', { color: '#a4aaa6', weight: 200 }), word('dim', { color: '#760102' })]);
    expect(out.find((q) => q.text === 'thin')!.style.color).toBe('#fafafa'); expect(out.find((q) => q.text === 'dim')!.style.color).toBe('#c30100');
  });
  it('leaves colours of their own alone', () => {
    const out = settled([...whites, ...reds, word('blue', { color: '#2040c0' }), word('grey', { color: '#a4aaa6', weight: 700 }), word('black', { color: '#0e0e0e' })]);
    expect(out.slice(-3).map((q) => q.style.color)).toEqual(['#2040c0', '#a4aaa6', '#0e0e0e']);
    expect(settled([word('a', { color: '#a4aaa6', weight: 200 }), word('b')]).map((q) => q.style.color)).toEqual(['#a4aaa6', '#fafafa']);
  });
  it('drops pieces of a paragraph that were read twice, not words beside it', () => {
    const p = word('a line of small\nprint in three\nrows of letters', { w: 0.5, h: 0.12, start: 0.2, end: 2 }), out = settled([p, word('print in', { w: 0.1, h: 0.05, y: 0.52, start: 0.1, end: 0.6 }), word('title', { y: 0.2, start: 0.1, end: 2 })]);
    expect(out.map((q) => q.text)).toEqual([p.text, 'title']); expect(out[0].start).toBe(0.1);
  });
});
describe('lines read as text', () => {
  it('go, and real signs stay', () => { const say = (t: string) => settled([word(t)])[0]?.text; expect([say("like'--"), say('__ hello'), say('|'), say('---'), say('500/-'), say('co-'), say('?'), say('wait—'), say('ಕನ್ನಡ')]).toEqual(['like', 'hello', undefined, undefined, '500/-', 'co-', '?', 'wait—', 'ಕನ್ನಡ']); });
});
describe('letters are no drawn lines', () => {
  const line = (x: number, y: number, w: number, h: number, draw = 0.1) => ({ start: 0, end: 1, draw, color: '#fafafa', width: 0.01, pts: [], box: { x, y, w, h } });
  it('drops a stem inside a word and keeps rings and underlines', () => {
    const t = [word('hello', { w: 0.3, h: 0.1 })], ring = line(0.5, 0.5, 0.36, 0.16, 0.4), under = line(0.5, 0.57, 0.28, 0.01, 0.3);
    expect(noLetters([line(0.45, 0.5, 0.03, 0.09), ring, under], t, 1)).toEqual([ring, under]);
  });
});
