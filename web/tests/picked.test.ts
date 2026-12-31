// Effects on somebody who was picked, and Blur Object: offered, found by the words people search with, and safe for old compilers.
import { describe, expect, it } from 'vitest';
import { ALSO, EFFECTS, WAYS } from '../src/core/catalog.ts';
import { patch } from '../src/core/follow.ts';
import { SHELVES } from '../src/core/shelves.ts';
import { needOf } from '../src/core/wear.ts';
import { PICKED } from '../src/engine/shaders.picked.ts';
import { FX } from '../src/engine/shaders.ts';
import { PICKED_9 } from './fresh.ts';

describe('effects on what was picked', () => {
  it('every one is offered, listed and compared with an older one', () => {
    expect([...PICKED_9.map((x) => x[0]), 'blurobject'].toSorted()).toEqual(Object.keys(PICKED).toSorted());
    for (const id of Object.keys(PICKED)) { const e = EFFECTS.find((x) => x.id === id)!; expect(e.name.length, id).toBeLessThanOrEqual(19); expect(ALSO.effect[id], id).toBeTruthy(); expect(SHELVES.body.some((s) => s.ids.includes(id)), id).toBe(true); }
    for (const [id, near] of PICKED_9) { expect(FX[near], near).toBeTruthy(); expect(needOf(id) ?? (id === 'bobblehead' ? 'face' : ''), id).toBeTruthy(); }
    expect(needOf('blurobject')).toBeUndefined(); expect(WAYS.blurobject).toHaveLength(3); expect(typeof patch).toBe('function');
  });
  it('has nothing old Safari compilers refuse', () => { for (const [id, b] of Object.entries(PICKED)) { expect(b, id).not.toMatch(/\bwhile\b|random|gl_FragDepth|\bdo\b/); for (const m of b.matchAll(/for\((.*?);(.*?);/g)) expect(m[2], id).toMatch(/^\w+(<|<=|>=|>)-?\d+$/); expect(b.split('{').length, id).toBe(b.split('}').length); expect(b.split('(').length, id).toBe(b.split(')').length); } });
});
