// Flashes, colour blocks, frames and grounds: everything is offered, found by other words, has its settings, and those survive a template.
import { describe, expect, it } from 'vitest';
import { ALSO, EFFECTS, OWN_TONES, TRANSITIONS, TRANS_SETS, WAYS, effectSets } from '../src/core/catalog.ts';
import { NO_FACTS } from '../src/ai/commands/plan.ts';
import { understand } from '../src/ai/commands/understand.ts';
import { readTemplate, templateOf } from '../src/core/template.ts';
import { newClip, newProject } from '../src/core/model.ts';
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
  it('typed orders lead to them', () => {
    const say: Record<string, string> = { 'add a hard white flash between all clips': 'hardflash', 'add an inverted flash between all clips': 'negcut', 'use the pixel dissolve transition': 'blocksin', 'add a color smash transition': 'coloursmash', 'add a red block transition': 'colourblock', 'add a back to white transition': 'groundflip', 'add a red frame effect': 'colourframe', 'add colour bars effect': 'colourbars', 'add the color flip effect': 'colourground' };
    const wrong = Object.entries(say).map(([s, id]) => { const p = understand(s, { ...NO_FACTS, clips: 3, dur: 60 }), o = p.steps[0]?.op as { do: string; id?: string } | undefined; return (o?.do === 'effect' || o?.do === 'transition') && o.id === id ? '' : `${s}: ${JSON.stringify(o ?? p.ask)}`.slice(0, 200); }).filter(Boolean); expect(wrong).toEqual([]);
    for (const q of ['add a flash cut to all cuts', 'add negative cut to all cuts']) expect(understand(q, { ...NO_FACTS, clips: 3, dur: 60 }).steps.some((x) => x.op.do === 'delete'), q).toBe(false);
  });
  it('a template keeps the settings, and drops broken ones', () => {
    const p = newProject('A', '16:9'), S = { dur: 2, assetId: '' }; p.tracks[0]!.clips = [newClip('image', { ...S, start: 0 }), newClip('image', { ...S, start: 2, trans: { id: 'colourblock', dur: 0.2, way: 1, size: 1.4, tones: ['#123456', '#ffffff'] }, effect: 'colourframe', effectWay: 2 })];
    const t = templateOf(p, 'T', 't1'), back = readTemplate(JSON.stringify(t)), text = JSON.stringify(back); expect(text).toContain('"way":1'); expect(text).toContain('"size":1.4'); expect(text).toContain('#123456'); expect(text).toContain('"effectWay":2');
    const bad = JSON.stringify(readTemplate(JSON.stringify(t).replace('"way":1', '"way":77').replace('#123456', 'javascript:x'))); expect(bad).not.toContain('"way":77'); expect(bad).not.toContain('javascript');
  });
});
