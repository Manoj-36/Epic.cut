import { expect, test } from 'vitest';
import { long, when } from '../src/ui/home/rows.ts';
test('says how long and when', () => {
  const now = new Date(2026, 11, 25, 12).getTime(), h = 36e5;
  expect([13.2, 62, 1930, 3700].map(long)).toEqual(['0:13', '1:02', '32:10', '1:01:40']);
  expect(when(now - h, now)).toMatch(/^Today, 11:00/); expect(when(now + 5000, now)).toMatch(/^Today/); expect(when(now - 20 * h, now)).toMatch(/^Yesterday, /); expect(when(now - 80 * h, now)).toMatch(/22.*4:00|4:00.*22/); expect(when(new Date(2025, 9, 3).getTime(), now)).toMatch(/2025/);
});
