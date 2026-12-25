// The second batch of looks: everything is offered, found by name, and says how it differs from what was there.
import { describe, expect, it } from 'vitest';
import { ALSO, ANIM_IN, ANIM_LOOP, EFFECTS, MOVE_GROUPS, TRANSITIONS, isWarp, WAITING } from '../src/core/catalog.ts';
import { pose } from '../src/core/geometry.ts';
import { newClip } from '../src/core/model.ts';
import { PIECE_IN, PIECE_LOOP, entering, standing } from '../src/core/pieces.ts';
import { FX, TRANS, guided, moveSource, transSource } from '../src/engine/shaders.ts';
import { MOVES } from '../src/engine/shaders.more.ts';
import * as fresh from './fresh.ts';

const lists = [[fresh.EFFECTS_2, EFFECTS], [fresh.TRANSITIONS_2, TRANSITIONS], [fresh.PICTURE_IN_2, ANIM_IN], [fresh.PICTURE_LOOP_2, ANIM_LOOP], [fresh.TEXT_IN_2, PIECE_IN], [fresh.TEXT_LOOP_2, PIECE_LOOP]] as const;
describe('the second batch', () => {
  it('is offered, with a name that fits its tile and a reason to be there', () => {
    for (const [list, all] of lists) for (const [id, near, why] of list) { const x = all.find((e) => e.id === id); expect(x, id).toBeTruthy(); expect(x!.name.length, id).toBeLessThanOrEqual(19); expect(why.length, id).toBeGreaterThan(20); expect([...EFFECTS, ...TRANSITIONS, ...ANIM_IN, ...ANIM_LOOP, ...PIECE_IN, ...PIECE_LOOP].some((e) => e.id === near), near).toBe(true); }
  });
  it('has no name twice among all pictures moves and all text moves, and no empty or tiny group', () => {
    for (const l of [[...ANIM_IN, ...PIECE_IN], [...ANIM_LOOP, ...PIECE_LOOP]]) { const n = l.map((x) => x.name); expect(n.filter((x, i) => n.indexOf(x) !== i)).toEqual([]); }
    for (const l of [EFFECTS, TRANSITIONS]) for (const g of new Set(l.map((x) => x.group))) expect(l.filter((x) => x.group === g).length, g).toBeGreaterThanOrEqual(3);
  });
  it('every picture move has a shader and the other way round', () => { expect([...ANIM_IN, ...ANIM_LOOP].map((x) => x.id).filter(isWarp).sort()).toEqual(Object.keys(MOVES).sort()); });
  it('other words lead to things that exist', () => { for (const [k, all] of [['effect', EFFECTS], ['transition', TRANSITIONS], ['in', ANIM_IN], ['loop', ANIM_LOOP]] as const) for (const id of Object.keys(ALSO[k])) if (!WAITING.has(id)) expect(all.some((x) => x.id === id), id).toBe(true); });
  it('uses no chance that is not tied to place and time, and nothing old Safari compilers refuse', () => {
    for (const b of [...fresh.EFFECTS_2.map((x) => FX[x[0]]), ...fresh.TRANSITIONS_2.map((x) => TRANS[x[0]]), ...Object.values(MOVES)]) { expect(b).not.toMatch(/\bwhile\b|random|gl_FragDepth|\bdo\b/); for (const m of b.matchAll(/for\((.*?);(.*?);/g)) expect(m[2]).toMatch(/^\w+(<|<=|>=|>)-?\d+$/); }
  });
  it('only morphs ask for the way between the pictures', () => { expect(TRANSITIONS.filter((t) => guided(t.id)).map((t) => t.id)).toEqual(['morph', 'matchmelt']); expect(transSource('morph')).toContain('u_way'); expect(transSource('mix')).not.toContain('u_way'); expect(moveSource('m-soak')).toContain('float fbm('); });
  it('a picture move is only there while it moves', () => {
    const c = newClip('image', { dur: 4, animIn: 'm-folds', animInDur: 1, animOut: 'm-door', animOutDur: 1 });
    expect(pose(c, 0.5).warp).toEqual([{ id: 'm-folds', k: 0.5, out: false }]); expect(pose(c, 2).warp).toBeUndefined(); expect(pose(c, 3.75).warp).toEqual([{ id: 'm-door', k: 0.25, out: true }]);
    c.animLoop = 'm-cloth'; expect(pose(c, 2).warp).toEqual([{ id: 'm-cloth', k: 1, out: false }]); expect(pose(c, 0.5).warp).toHaveLength(2);
  });
  it('text moves come to rest', () => { for (const [id] of fresh.TEXT_IN_2) { const q = entering(id, 0.9999, 2, 1, 1, false, 4); expect(Math.max(...q.cut.map(Math.abs), q.stack, q.fat, q.split, q.rule, 0), id).toBeLessThan(0.02); } for (const [id] of fresh.TEXT_LOOP_2) expect(JSON.stringify(standing(id, 1.3, 0.2, 1, 1, 2, 4)), id).not.toContain('null'); });
});

describe('groups of the moves', () => {
  it('every move stands in exactly one group, and no group is empty or names a move that is not there', () => {
    for (const [groups, ids] of [[MOVE_GROUPS.in, [...ANIM_IN, ...PIECE_IN]], [MOVE_GROUPS.loop, [...ANIM_LOOP, ...PIECE_LOOP]]] as const) {
      const all = groups.flatMap(([, l]) => l); expect(all.toSorted()).toEqual(ids.map((x) => x.id).toSorted());
      const plain = groups.map(([, l]) => l.filter((id) => ids.some((x) => x.id === id && !id.startsWith('p-') && !('text' in x && x.text))).length); expect(plain.filter((n) => n === 1 || n === 2)).toEqual([]);
    }
  });
});
