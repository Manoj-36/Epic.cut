// The effects and filters of 1 January: engine/shaders.fresh.ts.
import { expect, test } from 'vitest';
import { ALSO, EFFECTS, FILTERS } from '../src/core/catalog.ts';
import { SHELVES } from '../src/core/shelves.ts';
import { FRESH_CUT, PASTS, needOf } from '../src/core/wear.ts';
import { AGAIN, AGAIN_BODY, CREATIVE, FRESH_BODY, FRESH_HEAD } from '../src/engine/shaders.fresh.ts';
import { FX, fxSource, safe } from '../src/engine/shaders.ts';
import { FILTERS_10, FRESH_10, FRESH_11, FRESH_AGAIN, FRESH_AGAIN_2, FRESH_AGAIN_BODY } from './fresh.ts';

const shown = (k: 'effect' | 'body' | 'filter') => new Set(SHELVES[k].flatMap((s) => s.ids));
test('every new one is offered, compared with an older one, stands in a tab and has words it is found by', () => {
  expect([...FRESH_10, ...FRESH_11].map((x) => x[0]).toSorted()).toEqual([...Object.keys(CREATIVE), ...Object.keys(FRESH_BODY)].toSorted()); expect(FRESH_CUT.toSorted()).toEqual(Object.keys(FRESH_BODY).toSorted());
  for (const [id, near] of [...FRESH_10, ...FRESH_11]) { expect(EFFECTS.some((e) => e.id === id), id).toBe(true); expect(FX[near], near).toBeTruthy(); expect(ALSO.effect[id], id).toBeTruthy(); expect(needOf(id), id).toBe(id in FRESH_BODY ? 'cut' : undefined); expect(shown(needOf(id) ? 'body' : 'effect').has(id), id).toBe(true); }
  for (const id of FILTERS_10) { expect(FILTERS.some((f) => f.id === id), id).toBe(true); expect(ALSO.filter[id], id).toBeTruthy(); expect(shown('filter').has(id), id).toBe(true); }
});
test('the ones drawn again are the ones that are used', () => {
  expect(Object.keys(AGAIN).toSorted()).toEqual([...FRESH_AGAIN, ...FRESH_AGAIN_2].toSorted()); for (const id of Object.keys(AGAIN)) expect(FX[id], id).toBe(AGAIN[id]);
  expect(Object.keys(AGAIN_BODY).toSorted()).toEqual(FRESH_AGAIN_BODY.toSorted()); for (const id of Object.keys(AGAIN_BODY)) expect(FX[id], id).toBe(AGAIN_BODY[id]);
  for (const id of Object.keys(FRESH_HEAD)) expect(fxSource(id), id).toContain(FRESH_HEAD[id]); expect(PASTS.timeslice).toBeGreaterThan(0); expect(CREATIVE.timeslice).toContain('u_wk<.5');
});
test('has nothing old Safari compilers refuse, and no chance that is not tied to place and time', () => {
  for (const [id, b] of Object.entries({ ...AGAIN, ...CREATIVE, ...FRESH_BODY, ...AGAIN_BODY, ...FRESH_HEAD })) { expect(b, id).not.toMatch(/\bwhile\b|random|textureSize|gl_FragDepth|\bdo\b/); for (const m of b.matchAll(/for\((.*?);(.*?);/g)) expect(m[2], id).toMatch(/^\w+(<|<=|>=|>)-?\d+$/); for (const [x, y] of [['{', '}'], ['(', ')'], ['[', ']']] as const) expect(b.split(x).length, id).toBe(b.split(y).length); }
});
test('no power is taken of something below zero', () => {
  for (const id of Object.keys(FX)) { const c = safe(fxSource(id)); expect(c.match(/\bpow\(/g)?.length ?? 0, id).toBe(/\bpow\(/.test(fxSource(id)) ? 3 : 0); if (c.includes('pw(')) expect(c.indexOf('float pw('), id).toBeLessThan(c.indexOf('void main')); }
});
test('no effect reads a list of its own at a place it works out: that broke off the graphics of virtual Androids (ASCII, 8-Bit, DV Camera)', () => {
  for (const id of Object.keys(FX)) expect(fxSource(id).match(/\b(u?int|float|[iu]?vec[234])\s*\[\d*\]\s*\(/g) ?? [], id).toEqual([]);
});
