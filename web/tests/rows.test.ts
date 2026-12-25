import { expect, test } from 'vitest';
import { ago, groupOf, long, rowsOf } from '../src/ui/home/rows.ts';
const of = (...r: string[]) => r.map((x) => { const [width, height] = x.split(':').map(Number); return { width, height }; });
test('projects keep their shapes and fill the width', () => {
  const r = rowsOf(of('9:16', '1:1', '9:16', '9:16', '9:16', '16:9'), 362, 240, 8);
  expect(r.map((x) => x.items.length)).toEqual([2, 3, 1]);
  for (const l of r) expect(l.items.reduce((n, c) => n + (l.h * c.width) / c.height, 8 * (l.items.length - 1))).toBeCloseTo(362, 3);
  const one = rowsOf(of('9:16'), 362, 240, 8); expect(one[0].h).toBe(240); // a single one is not blown up
});
test('says when, in words', () => {
  const now = new Date(2026, 11, 25, 12).getTime(), m = 6e4;
  expect([0.2, 1, 20, 180, 60 * 20, 60 * 24 * 3].map((x) => ago(now - x * m, now))).toEqual(['just now', '1 minute ago', '20 minutes ago', '3 hours ago', 'yesterday', '3 days ago']);
  expect([13.2, 62, 1930, 3700].map(long)).toEqual(['0:13', '1:02', '32:10', '1:01:40']);
  expect([groupOf(now - 60 * m, now), groupOf(now - 60 * 24 * 2 * m, now)]).toEqual(['Today', 'This week']); expect(groupOf(new Date(2025, 9, 3).getTime(), now)).toMatch(/2025/);
});
