// The effects of engine/shaders.light.ts: listed, found by everyday words, cheap enough, and with a way to be drawn where there is no earlier picture.
import { expect, test } from 'vitest';
import { ALSO, EFFECTS } from '../src/core/catalog.ts';
import { PASTS, needOf } from '../src/core/wear.ts';
import { LIGHT_FX, LIGHT_HEAD } from '../src/engine/shaders.light.ts';
import { FX, fxSource } from '../src/engine/shaders.ts';
import { LIGHT_6, LIGHT_AGAIN } from './fresh.ts';

test('every one is on a list, has a name of its own and words it is found by', () => {
  expect([...LIGHT_6.map((x) => x[0]!), ...LIGHT_AGAIN].toSorted()).toEqual(Object.keys(LIGHT_FX).toSorted());
  for (const [id, near] of LIGHT_6 as [string, string][]) { const e = EFFECTS.find((x) => x.id === id)!; expect(e.name.length, id).toBeLessThanOrEqual(19); expect(ALSO.effect[id], id).toBeTruthy(); expect(FX[near], near).toBeTruthy(); expect(needOf(id), id).toBeUndefined(); }
});
test('those that read earlier pictures name the time between two and can do without', () => {
  for (const id of Object.keys(LIGHT_FX)) { expect(/\bW\(/.test(LIGHT_FX[id]!), id).toBe(!!LIGHT_HEAD[id]); if (LIGHT_HEAD[id]) { expect(PASTS[id], id).toBeGreaterThan(0); expect(LIGHT_FX[id], id).toContain('u_wk<.5'); expect(fxSource(id)).toContain('sampler2D u_was'); } }
});
test('has nothing old Safari compilers refuse', () => { for (const [id, b] of Object.entries(LIGHT_FX)) { expect(b, id).not.toMatch(/\bwhile\b|random|gl_FragDepth|\bdo\b/); for (const m of b.matchAll(/for\((.*?);(.*?);/g)) expect(m[2], id).toMatch(/^\w+(<|<=|>=|>)-?\d+$/); for (const [x, y] of [['{', '}'], ['(', ')']] as const) expect(b.split(x).length, id).toBe(b.split(y).length); } });
