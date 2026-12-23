import { expect, test } from 'vitest';
import { InOrder } from '../src/ai/track/reader.ts';
const run = (want: number[], come: number[]) => { const l = new InOrder<number>(want, 0.4), out: number[] = []; const all = (end: boolean) => { for (;;) { const r = l.take(end); if (!r) break; out.push(r[1]); } }; for (const s of come) { const i = l.find(s); if (i >= 0) l.put(i, s); all(false); } all(true); return out; };
test('a later picture that comes first waits for those before it', () => expect(run([1, 2, 3, 4, 5], [0, 4, 2, 1, 3, 5])).toEqual([1, 2, 3, 4, 5]));
test('one alone is found behind a later one', () => expect(run([1], [0, 4, 2, 1])).toEqual([1]));
test('one that never comes holds nothing up', () => expect(run([1, 2, 3, 4, 5, 6, 7], [1, 3, 4, 5, 6, 7])).toEqual([1, 3, 4, 5, 6, 7]));
test('others are left out', () => expect(run([2, 4], [1, 2, 3, 4, 5])).toEqual([2, 4]));
