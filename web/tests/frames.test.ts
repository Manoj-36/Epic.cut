// Flashes, colour blocks, frames and grounds: everything is offered, found by other words, has its settings, and those survive a template.
import { describe, expect, it } from 'vitest';
import { ALSO, EFFECTS, OWN_TONES, TRANSITIONS, TRANS_SETS, WAYS, effectSets } from '../src/core/catalog.ts';
import { FX, TRANS } from '../src/engine/shaders.ts';
import { FRAME_FX, FRAME_TRANS } from '../src/engine/shaders.fxframe.ts';
import { FRAME_FX_4, FRAME_TRANS_4 } from './fresh.ts';

describe('flashes, colour blocks, frames and grounds', () => {
  it('the lists, the shaders and the reasons to be there name the same ones', () => {
    for (const [list, all, bodies, own, also] of [[FRAME_TRANS_4, TRANSITIONS, TRANS, FRAME_TRANS, ALSO.transition], [FRAME_FX_4, EFFECTS, FX, FRAME_FX, ALSO.effect]] as const) {
      expect(list.map((x) => x[0]).toSorted()).toEqual(Object.keys(own).toSorted());
      for (const [id, near, why] of list) { expect(all.find((x) => x.id === id)!.name.length, id).toBeLessThanOrEqual(20); expect(bodies[id!], id).toBeTruthy(); expect(bodies[near!], `${id} against ${near}`).toBeTruthy(); expect(why!.length).toBeGreaterThan(20); expect((also as Record<string, string>)[id!], id).toBeTruthy(); }
    }
  });
  it('a setting is offered exactly where the shader reads it', () => {
    for (const [id, b] of Object.entries(FRAME_TRANS)) { const s = TRANS_SETS[id]!; expect(!!s.ways, `${id} ways`).toBe(/u_opt/.test(b)); expect(!!s.size, `${id} size`).toBe(/u_sz/.test(b)); expect(s.amount !== undefined, `${id} strength`).toBe(/u_k/.test(b)); expect(s.names?.length ?? 0, `${id} colours`).toBe(/u_c2/.test(b) ? 2 : /u_c1/.test(b) ? 1 : 0); expect(s.dur).toBeGreaterThanOrEqual(0.1); }
    for (const [id, b] of Object.entries(FRAME_FX)) { const s = effectSets(id); expect(!!WAYS[id], `${id} ways`).toBe(/u_opt/.test(b)); expect(!!s.size, `${id} size`).toBe(/u_sz/.test(b)); expect(!!OWN_TONES[id], `${id} colours`).toBe(true); expect(s.tones, id).toBe(/u_c2/.test(b)); expect(s.one, id).toBe(!/u_c2/.test(b)); }
  });
  it('uses nothing that old Safari compilers refuse and no chance that is not tied to a place', () => { for (const b of [...Object.values(FRAME_FX), ...Object.values(FRAME_TRANS)]) expect(b).not.toMatch(/\bwhile\b|random|\bdo\b|\bfor\b/); });
});
