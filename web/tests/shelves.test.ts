import { expect, test } from 'vitest';
import { EFFECTS, FILTERS, TRANSITIONS } from '../src/core/catalog.ts';
import { needOf } from '../src/core/wear.ts';
import { SHELVES, forBody, strangers } from '../src/core/shelves.ts';

const all = (k: keyof typeof SHELVES) => new Set(SHELVES[k].flatMap((s) => s.ids));
test('every look stands in a tab, and no tab names one that does not exist', () => {
  expect(strangers()).toEqual([]);
  expect(FILTERS.filter((x) => !all('filter').has(x.id))).toEqual([]);
  expect(TRANSITIONS.filter((x) => !all('transition').has(x.id))).toEqual([]);
  expect(EFFECTS.filter((x) => !all('effect').has(x.id) && !all('body').has(x.id))).toEqual([]);
});
test('what needs a person is among the body effects only', () => {
  for (const id of all('effect')) expect(needOf(id)).toBeUndefined();
  for (const e of EFFECTS) if (needOf(e.id)) expect(forBody(e) && all('body').has(e.id)).toBe(true);
});
test('tabs are not empty, have different names and list nothing twice', () => {
  for (const rows of Object.values(SHELVES)) { expect(new Set(rows.map((r) => r.name)).size).toBe(rows.length); for (const r of rows) { expect(r.ids.length).toBeGreaterThan(3); expect(new Set(r.ids).size).toBe(r.ids.length); } }
});
