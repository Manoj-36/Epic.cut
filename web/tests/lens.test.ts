// Effects on the whole picture from creators' videos: offered, found by name, and safe for old compilers.
import { describe, expect, it } from 'vitest';
import { understand } from '../src/ai/commands/understand.ts';
import { ALSO, EFFECTS } from '../src/core/catalog.ts';
import { newClip } from '../src/core/model.ts';
import { LIKES_CUT, PASTS, lacks, livecut, needOf } from '../src/core/wear.ts';
import { LENS, LENS_HEAD } from '../src/engine/shaders.lens.ts';
import { FX, fxSource } from '../src/engine/shaders.ts';
import { LIGHT_HEAD } from '../src/engine/shaders.light.ts';
import { LENS_4 } from './fresh.ts';

describe('effects on the whole picture', () => {
  it('every one is offered, listed and compared with an older one', () => {
    const ids = Object.keys(LENS); expect(LENS_4.map((x) => x[0]).toSorted()).toEqual(ids.toSorted());
    for (const [id, near] of LENS_4) { const e = EFFECTS.find((x) => x.id === id)!; expect(e.name.length, id).toBeLessThanOrEqual(19); expect(ALSO.effect[id], id).toBeTruthy(); expect(FX[near], near).toBeTruthy(); expect(needOf(id), id).toBeUndefined(); expect(fxSource(id)).toContain(LENS_HEAD[id] ?? ''); }
    for (const id of [...Object.keys(PASTS), ...LIKES_CUT]) expect([...ids, ...Object.keys(LIGHT_HEAD), 'bobblehead' /* shaders.picked.ts */, 'timeslice' /* shaders.fresh.ts */]).toContain(id); // the trails of shaders.light.ts read earlier pictures too, see light.test.ts
  });
  it('has nothing old Safari compilers refuse', () => { for (const [id, b] of Object.entries(LENS)) { expect(b, id).not.toMatch(/\bwhile\b|random|gl_FragDepth|\bdo\b/); for (const m of b.matchAll(/for\((.*?);(.*?);/g)) expect(m[2], id).toMatch(/^\w+(<|<=|>=|>)-?\d+$/); expect(b.split('{').length, id).toBe(b.split('}').length); expect(b.split('(').length, id).toBe(b.split(')').length); } });
  it('the figure before a light needs no outline, but uses one', () => { const c = newClip('video', { assetId: 'a', effect: 'backlit' }); expect(lacks(c)).toBeNull(); expect(livecut(c)).toBe(false); c.quickCut = true; expect(livecut(c)).toBe(true); });
  it('typed orders find them by name and by the words of the videos', () => {
    const F = { clips: 3, sel: 'video' as const, music: false, captions: false, text: false } as never, say = { 'add low shutter': 'openshutter', 'add the low shutter motion effect': 'openshutter', 'add the shutter drag effect': 'dragshutter', 'add teal negative': 'tintneg', 'add lens distortion': 'sidemelt', 'add directional blur': 'upsmear', 'add silhouette shot effect': 'backlit', 'add the red band effect': 'colourband', 'add black and white glow effect': 'whitebloom', 'add red duotone': 'boldink', 'add macro push in': 'macrodash', 'add the grey negative effect': 'filmneg' };
    const wrong = Object.entries(say).map(([s, id]) => { const p = understand(s, F), o = p.steps[0]?.op; return o?.do === 'effect' && o.id === id ? '' : `${s}: ${JSON.stringify(o ?? p.ask)}`.slice(0, 200); }).filter(Boolean); expect(wrong).toEqual([]);
  });
});
