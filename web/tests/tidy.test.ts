import { describe, expect, it } from 'vitest';
import { tidy, unlike, stitch } from '../src/ai/text/tidy.ts';
import type { FoundText } from '../src/ai/text/types.ts';
const T = (text: string, start: number, end: number, y: number, h: number, o: Partial<FoundText> = {}): FoundText => ({ text, start, end, x: 0.5, y, w: 0.3, h, rot: 0, style: { color: '#b91719' }, animIn: '', animInDur: 0.5, animOut: '', animOutDur: 0.5, animLoop: '', confidence: 1, ...o });
it('tells how far two readings are apart', () => { expect(unlike('FT KERALA', 'FT KBIALA')).toBeCloseTo(0.25, 2); expect(unlike('SHORT', 'short')).toBe(0); expect(unlike('ಕನ್ನಡ', 'ESCAPE')).toBe(1); });
it('joins two readings of one line and keeps the surer words', () => { const r = tidy([T('FT KBIALA', 1.3, 4, 0.39, 0.02, { confidence: 0.7 }), T('FT KERALA', 1.3, 3.1, 0.39, 0.02)]); expect(r).toHaveLength(1); expect(r[0]).toMatchObject({ text: 'FT KERALA', start: 1.3, end: 4 }); });
it('small print leaves with its title and takes its colour', () => { const r = tidy([T('SHORT', 1.3, 4, 0.45, 0.05), T('ESCAPE', 1.3, 4.03, 0.51, 0.04), T('FROM SOCIETY', 1, 6.5, 0.545, 0.012, { style: { color: '#d57129' }, animLoop: 'flicker' })]); expect(r.find((x) => x.text === 'FROM SOCIETY')).toMatchObject({ start: 1.3, end: 4.03, animLoop: '', style: { color: '#b91719' } }); });
it('lets one title follow another, and a caption stand alone', () => { const r = tidy([T('ONE', 0, 1, 0.5, 0.05), T('TWO', 1, 2, 0.5, 0.05), T('Hi', 3, 4, 0.8, 0.03), T('028', 5, 6, 0.8, 0.03, { confidence: 0.6 })]); expect(r.map((x) => x.text)).toEqual(['ONE', 'TWO', 'Hi']); });

describe('two readings of one line', () => {
  const t = (text: string, x: number, w: number, start: number, end: number) => ({ text, x, y: 0.5, w, h: 0.015, start, end, rot: 0, style: {}, animIn: '', animInDur: 0, animOut: '', animOutDur: 0, animLoop: '', confidence: 0.95 });
  const known = (s: string) => { const l = s.toLowerCase().split(' '); return l.filter((w) => ['from', 'society', 'free'].includes(w)).join('').length / l.join('').length; };
  it('are laid over each other', () => { const r = stitch([t('SOCIETY', 0.549, 0.154, 1.3, 3.2), t('FROMSOCIET', 0.48, 0.24, 2.5, 3.95)], known); expect(r).toHaveLength(1); expect(r[0].text).toBe('FROM SOCIETY'); expect(r[0].start).toBe(1.3); expect(r[0].end).toBe(3.95); expect(r[0].x - r[0].w / 2).toBeCloseTo(0.36); expect(r[0].x + r[0].w / 2).toBeCloseTo(0.626); });
  it('stay apart when they are different words or do not meet', () => { expect(stitch([t('SOCIETY', 0.5, 0.15, 0, 1), t('FREE FROM', 0.5, 0.2, 0, 1)], known)).toHaveLength(2); expect(stitch([t('SOCIETY', 0.5, 0.15, 0, 1), t('SOCIETY', 0.5, 0.15, 2, 3)], known)).toHaveLength(2); });
});
