// The transitions and clip moves people know by name: offered, found by old and new names, with their settings where the shader reads them.
import { describe, expect, it } from 'vitest';
import { ALSO, ANIM_IN, ANIM_LOOP, COMBOS, TRANSITIONS, TRANS_SETS, outName } from '../src/core/catalog.ts';
import { comboGoes, pose } from '../src/core/geometry.ts';
import { newClip } from '../src/core/model.ts';
import { SHELVES } from '../src/core/shelves.ts';
import { TRANS, transSource } from '../src/engine/shaders.ts';
import { CUTS } from '../src/engine/shaders.cuts.ts';
import { GLT } from '../src/engine/shaders.glt.ts';
import { MOVES_7, TRANSITIONS_7 } from './fresh.ts';

const found = (q: string) => TRANSITIONS.filter((t) => `${t.name} ${ALSO.transition[t.id] ?? ''}`.toLowerCase().includes(q)).map((t) => t.id);
describe('transitions by their known names', () => {
  it('the lists, the shaders and the tests name the same ones', () => {
    expect(TRANSITIONS_7.map((x) => x[0]).toSorted()).toEqual([...Object.keys(CUTS), ...Object.keys(GLT)].toSorted()); expect(TRANSITIONS.map((x) => x.id).toSorted()).toEqual(Object.keys(TRANS).toSorted());
    for (const [id, near] of TRANSITIONS_7) { expect(TRANSITIONS.some((x) => x.id === id), id).toBe(true); expect(TRANS[near], near).toBeTruthy(); }
  });
  it('people find them, by the old names too', () => {
    const say: Record<string, string> = { 'flash zoom': 'flashzoom', 'rgb split': 'rgbsplit', 'glitch warp': 'glitchwarp', 'pull in': 'pullin', squeeze: 'squeezein', swirl: 'swirl', wave: 'wavewarp', roll: 'rollzoom', dissolve: 'mix', 'fade to black': 'black', 'through black': 'black', 'soft focus': 'blurmix', 'punch in': 'zoomin', 'iris open': 'iris', 'signal loss': 'signal', vhs: 'tapeglitch', matrix: 'coderain', polaroid: 'snapshot', blink: 'blinkeye', 'whip pan': 'whipL', 'colour smash': 'coloursmash' };
    for (const [q, id] of Object.entries(say)) expect(found(q), q).toContain(id);
    for (const t of TRANSITIONS) { expect(t.name.length, t.name).toBeLessThanOrEqual(19); expect(t.name, 'no brand is shown').not.toMatch(/polaroid|vhs|matrix|rubik|super 8/i); }
  });
  it('at most fourteen tabs, the most used first', () => { expect(SHELVES.transition.length).toBeLessThanOrEqual(14); expect(SHELVES.transition.slice(0, 2).map((s) => s.name)).toEqual(['Trending', 'Basic']); });
  it('a setting is offered exactly where the shader reads it', () => {
    for (const { id } of TRANSITIONS) { const b = TRANS[id], s = TRANS_SETS[id] ?? {}, turns = /^\/\/ turn/.test(b); expect(!!s.ways, `${id} ways`).toBe(/u_opt/.test(b) || turns); if (turns) expect(s.ways, id).toHaveLength(4); expect(!!s.size, `${id} size`).toBe(/u_sz/.test(b)); expect(s.amount !== undefined, `${id} strength`).toBe(/u_k/.test(b)); expect(s.names?.length ?? 0, `${id} colors`).toBe(/u_c2/.test(b) ? 2 : /u_c1/.test(b) ? 1 : 0); }
  });
  it('what is borrowed says whose it is and is free to ship', () => { for (const [id, g] of Object.entries(GLT)) { expect(g.lic, id).toMatch(/^(MIT|BSD)/); expect(g.by.length, id).toBeGreaterThan(2); expect(transSource(id)).toContain('p<=0.?texture(A,uv):p>=1.?texture(B,uv)'); expect(g.src, id).not.toMatch(/\buniform\b|\bwhile\b|\bdo\b/); } });
});
describe('clip moves by their known names', () => {
  const at = (o: object, t: number) => pose(newClip('image', { dur: 4, animInDur: 1, animOutDur: 1, ...o }), t), still = at({}, 2), far = (p: ReturnType<typeof pose>, r = still) => Math.max(Math.abs(p.cx - r.cx), Math.abs(p.cy - r.cy), Math.abs(p.sx - r.sx), Math.abs(p.sy - r.sy), Math.abs(p.rot - r.rot) / 90, Math.abs(p.opacity - r.opacity));
  it('ways in begin away and come to rest without a jump, ways out the other way round', () => {
    for (const [slot, id] of MOVES_7) if (slot === 'in') {
      expect(ANIM_IN.some((x) => x.id === id), id).toBe(true); expect(far(at({ animIn: id }, 0.02)), id).toBeGreaterThan(0.2); expect(far(at({ animIn: id }, 0.9995)), id).toBeLessThan(0.004); expect(far(at({ animOut: id }, 3.0005)), id).toBeLessThan(0.004); expect(far(at({ animOut: id }, 3.98)), id).toBeGreaterThan(0.2);
    }
  });
  it('a combo runs once over the clip, however long that is', () => {
    expect(COMBOS.size).toBe(18);
    for (const id of COMBOS) { expect(ANIM_LOOP.some((x) => x.id === id), id).toBe(true); for (const dur of [0.4, 4, 30]) { let was = null as ReturnType<typeof pose> | null, moved = 0; for (let i = 0; i <= 200; i++) { const q = pose(newClip('image', { dur, animLoop: id }), (i / 200) * dur); for (const v of [q.cx, q.cy, q.sx, q.sy, q.rot, q.opacity]) expect(Number.isFinite(v), id).toBe(true); if (was) moved += far(q, was); was = q; } expect(moved, `${id} ${dur}`).toBeGreaterThan(0.05); } if (comboGoes(id)) { const a = pose(newClip('image', { dur: 4, animLoop: id }), 0), b = pose(newClip('image', { dur: 4, animLoop: id }), 4); for (const q of [a, b]) expect(q.opacity < 0.02 || q.sx < 0.02 || Math.abs(q.cx - 0.5) > 0.9 || Math.abs(q.cy - 0.5) > 0.9, id).toBe(true); } }
  });
  it('a way out has a name of its own where the way in would mislead', () => { const n = (id: string) => outName(ANIM_IN.find((x) => x.id === id)!); expect(n('fade')).toBe('Fade out'); expect(n('left')).toBe('Slide left'); expect(n('frombottom')).toBe('Slide down'); const all = ANIM_IN.map(outName); expect(all.filter((x, i) => all.indexOf(x) !== i)).toEqual([]); });
});
