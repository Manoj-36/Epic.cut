// Effects that set somebody on a stage, and the boxes that sit on details of a picture.
import { describe, expect, it } from 'vitest';
import { ALSO, EFFECTS, OWN_LABELS, OWN_TONES } from '../src/core/catalog.ts';
import { STAGE_FX, needOf } from '../src/core/wear.ts';
import { detailsOf, pairsOf, withWide } from '../src/engine/details.ts';
import { understand } from '../src/ai/commands/understand.ts';
import { fxSource } from '../src/engine/shaders.ts';
import { ROTO } from '../src/engine/shaders.roto.ts';
/** Bright squares on dark grey: x, y, side, in cells. */
const pic = (w: number, h: number, spots: number[][]) => { const d = new Uint8Array(w * h * 4).fill(40); for (const [x, y, s] of spots) for (let j = y; j < y + s; j++) for (let i = x; i < x + s; i++) d.fill(230, (j * w + i) * 4, (j * w + i) * 4 + 3); return d; };
const boxes = (o: Float32Array) => Array.from({ length: 12 }, (_, i) => [...o.subarray(i * 4, i * 4 + 4)]).filter((b) => b[2] > b[0]);
describe('staged effects', () => {
  it('are all in one group, with a shader, words to find them and colours of their own', () => {
    expect(EFFECTS.filter((e) => e.group === 'Staged').map((e) => e.id).toSorted()).toEqual(Object.keys(ROTO).toSorted());
    for (const id of Object.keys(ROTO)) { expect(ALSO.effect[id], id).toBeTruthy(); expect(OWN_TONES[id], id).toHaveLength(2); expect(needOf(id) === 'cut', id).toBe(STAGE_FX.includes(id)); expect(fxSource(id), id).toContain('u_c1'); expect('u_tag' in OWN_LABELS).toBe(false); expect(/\btag\(/.test(ROTO[id]), id).toBe(id in OWN_LABELS); }
  });
  it('use no chance that is not tied to place and time, and nothing old Safari compilers refuse', () => { for (const [id, b] of Object.entries(ROTO)) { expect(b, id).not.toMatch(/\bwhile\b|random|gl_FragDepth|\bdo\b/); for (const [x, y] of ['{}', '()', '[]']) expect(b.split(x).length, id).toBe(b.split(y).length); } });
  it('boxes sit on what is bright, and follow it', () => {
    const at = [[10, 10, 4], [40, 12, 5], [22, 36, 6]], b = boxes(detailsOf(pic(64, 48, at), 64, 48)); expect(b).toHaveLength(3);
    for (const [x, y, s] of at) expect(b.some((q) => Math.abs((q[0] + q[2]) / 2 - (x + s / 2) / 64) < 0.01 && Math.abs((q[1] + q[3]) / 2 - (y + s / 2) / 48) < 0.012 && Math.abs(q[2] - q[0] - s / 64) < 0.02)).toBe(true);
    const m = boxes(detailsOf(pic(64, 48, at.map(([x, y, s]) => [x + 3, y + 2, s])), 64, 48)); m.forEach((q, i) => { expect(q[0] - b[i][0]).toBeCloseTo(3 / 64, 2); expect(q[1] - b[i][1]).toBeCloseTo(2 / 48, 2); });
    expect(boxes(detailsOf(pic(64, 48, []), 64, 48))).toHaveLength(0);
  });
  it('adds one box 0.8 of the height wide where the details gather', () => {
    const at = [[10, 10, 4], [40, 12, 5], [22, 36, 6]], b = boxes(withWide(detailsOf(pic(64, 48, at), 64, 48), 64 / 48)); expect(b).toHaveLength(4);
    expect(((b[3][2] - b[3][0]) * 64) / 48).toBeCloseTo(0.8, 2); expect(Math.min(b[3][0], b[3][1])).toBeGreaterThan(0); expect(Math.max(b[3][2], b[3][3])).toBeLessThan(1);
    expect(boxes(withWide(detailsOf(pic(64, 48, [[10, 10, 4]]), 64, 48), 64 / 48))).toHaveLength(1);
  });
  it('joins only details that lie a fifth to a third of the height apart', () => {
    const o = boxes(pairsOf(detailsOf(pic(64, 48, [[10, 10, 5], [23, 12, 4], [56, 40, 3]]), 64, 48), 64 / 48)); expect(o).toHaveLength(2);
    const l = Math.hypot(((o[0][0] + o[0][2] - o[1][0] - o[1][2]) / 2) * (64 / 48), (o[0][1] + o[0][3] - o[1][1] - o[1][3]) / 2); expect(l).toBeGreaterThan(0.2); expect(l).toBeLessThan(0.36);
  });
  it('typed orders find them by name and by everyday words', () => {
    const F = { clips: 3, sel: 'video' as const, music: false, captions: false, text: false } as never, say = { 'add the on plain ground effect': 'plainground', 'add guidelines': 'measured', 'add the measured up effect': 'measured', 'add image in a box': 'closeupbox', 'add the tracking boxes effect': 'detailboxes', 'add the tracking effect': 'detailboxes', 'add the red box highlights effect': 'detailloops', 'add linked details': 'detailloops', 'add the roto silhouette effect': 'whitefigure', 'add the half a world effect': 'halfworld', 'add the object reveal effect': 'oneafterother', 'add object pop': 'quickposes', 'add the rotoscope effect': 'lightdisc' };
    const wrong = Object.entries(say).map(([s, id]) => { const p = understand(s, F), o = p.steps[0]?.op; return o?.do === 'effect' && o.id === id ? '' : `${s}: ${JSON.stringify(o ?? p.ask)}`.slice(0, 200); }).filter(Boolean); expect(wrong).toEqual([]);
  });
});
