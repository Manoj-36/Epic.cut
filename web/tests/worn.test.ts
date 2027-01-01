// Effects that sit on somebody: the record of places, what a clip still lacks, and that everything is offered and found by name.
import { describe, expect, it } from 'vitest';
import { ALSO, EFFECTS } from '../src/core/catalog.ts';
import type { Path, Spot } from '../src/core/follow.ts';
import { newClip, sourceTime } from '../src/core/model.ts';
import { BEHIND_FX, FRESH_CUT, BODY_FX, CLONE_FX, DRAWN_CUT, DRAWN_FACE, DRAWN_HAND, STAGE_FX, FACE_FX, HAND_FX, KEEPS, PICKED_CUT, PICKED_FACE, ROW, TRAIL, lacks, lies, livecut, needOf, sparks, stretches, wornAt, wornFrom } from '../src/core/wear.ts';
import { WORN } from '../src/engine/shaders.worn.ts';
import { FX, fxSource } from '../src/engine/shaders.ts';
import { understand } from '../src/ai/commands/understand.ts';
import { WORN_3 } from './fresh.ts';

const W = 720, H = 1280, all = [...FACE_FX, ...HAND_FX, ...BODY_FX, ...CLONE_FX];
const walk = (n = 150, gone: (i: number) => boolean = () => false, shots = [0]): Path => ({ t: Array.from({ length: n }, (_, i) => i / 30), shots, s: Array.from({ length: n }, (_, i): Spot | null => (gone(i) ? null : [360 + 150 * Math.sin(i / 14), 500 + 40 * Math.cos(i / 9), 200 + 20 * Math.sin(i / 30), 70, Math.sin(i / 25) * 0.4])) });

describe('effects on somebody', () => {
  it('every one is offered, in three groups, says what it needs and has a shader', () => {
    expect(all.toSorted()).toEqual(Object.keys(WORN).toSorted()); expect(all.toSorted()).toEqual(WORN_3.map((x) => x[0]).toSorted());
    for (const id of all) { const e = EFFECTS.find((x) => x.id === id)!; expect(['Eyes and face', 'Body', 'Clones'], id).toContain(e.group); expect(e.name.length, id).toBeLessThanOrEqual(19); expect(ALSO.effect[id], id).toBeTruthy(); }
    for (const [id, near] of WORN_3) expect(FX[near], `${id} against ${near}`).toBeTruthy(); for (const e of EFFECTS) expect(!!needOf(e.id), e.id).toBe(all.includes(e.id) || [...STAGE_FX, ...DRAWN_CUT, ...DRAWN_FACE, ...DRAWN_HAND, ...BEHIND_FX, ...FRESH_CUT, ...PICKED_CUT, ...PICKED_FACE].includes(e.id));
    for (const id of [...Object.keys(KEEPS), ...Object.keys(TRAIL)]) expect([...all, ...DRAWN_HAND]).toContain(id);
  });
  it('uses no chance that is not tied to place and time, and nothing old Safari compilers refuse', () => { for (const [id, b] of Object.entries(WORN)) { expect(b, id).not.toMatch(/\bwhile\b|random|gl_FragDepth|\bdo\b/); for (const m of b.matchAll(/for\((.*?);(.*?);/g)) expect(m[2], id).toMatch(/^\w+(<|<=|>=|>)-?\d+$/); expect(b.split('{').length, id).toBe(b.split('}').length); expect(b.split('(').length, id).toBe(b.split(')').length); expect(fxSource(id)).toContain('u_man'); } expect(fxSource('blur')).not.toContain('u_man'); });
  it('keeps a path small and within a third of a percent of the picture', () => {
    const p = walk(), [s, ...more] = stretches(p, W, H); expect(more).toEqual([]); expect(s.length / ROW).toBeLessThan(75); expect(s.length % ROW).toBe(0);
    for (let i = 0; i < p.t.length; i++) { const a = wornAt([s], p.t[i])!, b = p.s[i]!; expect(Math.hypot(a.x * W - b[0], a.y * H - b[1])).toBeLessThan(W * 0.0033); expect(Math.abs(a.w * W - b[2])).toBeLessThan(5); expect(a.on).toBe(1); }
  });
  it('bridges a blink, fades at a real gap, never crosses a cut', () => {
    expect(stretches(walk(150, (i) => i > 40 && i < 46), W, H)).toHaveLength(1);
    const l = stretches(walk(150, (i) => i > 40 && i < 80), W, H); expect(l).toHaveLength(2); expect(wornAt(l, 2)).toBeNull(); expect(wornAt(l, 40 / 30)!.on).toBe(0); expect(wornAt(l, 36 / 30)!.on).toBe(1); expect(wornAt(l, 0)!.on).toBe(1); expect(wornAt(l, 149 / 30)!.on).toBe(1);
    const cut = walk(100, undefined, [0, 50]); for (let i = 50; i < 100; i++) cut.s[i]![0] += 300; const c = stretches(cut, W, H); expect(c).toHaveLength(2); expect(wornAt(c, 49.9 / 30)!.x * W - cut.s[49]![0]).toBeLessThan(3); expect(wornAt(c, 50 / 30)!.x * W).toBeCloseTo(cut.s[50]![0], 0); expect(wornAt(c, 50 / 30)!.on).toBe(1);
  });
  it('a turn goes on past half a circle', () => { const p: Path = { t: [0, 0.1, 0.2], shots: [0], s: [[100, 100, 50, 50, 3.0], [100, 100, 50, 50, -3.0], [100, 100, 50, 50, -2.6]] }, a = wornAt(stretches(p, W, H), 0.05)!; expect(Math.abs(a.r - Math.PI)).toBeLessThan(0.1); });
  it('knows how a cropped and mirrored picture lies', () => { const c = newClip('video', { crop: { l: 0.2, t: 0.1, r: 0.3, b: 0 }, flipH: true }), [x, y, w, h] = lies(c); expect(x).toBeCloseTo(0.7); expect(w).toBeCloseTo(-0.5); expect(y).toBeCloseTo(0.1); expect(h).toBeCloseTo(0.9); expect(x + w).toBeCloseTo(0.2); });
  it('sparks are the same ones at the same moment, leave the hand and fall', () => { const tr = new Float32Array(96); for (let i = 0; i < 32; i++) tr.set([0.5, 0.4, i < 16 ? 1 : 0], i * 3); const a = sparks(tr, [0.3, 40], 0.06, 0.6, 1), b = sparks(tr, [0.3, 40], 0.06, 0.6, 1); expect([...a.at]).toEqual([...b.at]); expect([...a.light].filter((v) => v > 0)).toHaveLength(20); expect(Math.hypot((a.at[0] - 0.5) * 0.6, a.at[1] - 0.4)).toBeLessThan(0.02); const c = sparks(tr, [0.3, 41], 0.06, 0.6, 1); expect(Math.abs(c.at[8 + 2] - a.at[2])).toBeLessThan(0.005); expect(a.box[0]).toBeGreaterThan(0); expect(a.box[2]).toBeLessThan(1); });
  it('says what a clip lacks', () => {
    const c = newClip('video', { assetId: 'a', in: 2, span: 3, dur: 3, effect: 'eyeglow' }); expect(lacks(c)).toBe('face'); expect(lacks(c, 'blur')).toBeNull(); expect(lacks(c, 'aura')).toBe('cut'); expect(lacks(c, 'handlight')).toBe('hands');
    c.worn = { from: 2, to: 5, eyes: [[2, 0.5, 0.5, 0.1, 0.1, 0, 1]] }; expect(lacks(c)).toBeNull(); expect(lacks(c, 'handsparks')).toBe('hands'); c.span = 5; expect(lacks(c)).toBe('face'); expect(sourceTime(c, 0)).toBe(2);
    c.effect = 'crowd'; expect(livecut(c)).toBe(false); c.quickCut = true; expect(livecut(c)).toBe(true); expect(lacks(c)).toBeNull(); c.matte = 'x'; expect(livecut(c)).toBe(false); c.effect = 'blur'; delete c.matte; expect(livecut(c)).toBe(false); expect(lacks(newClip('fx', { effect: 'aura' }))).toBeNull();
  });
  it('typed orders find them by name and by everyday words', () => {
    const F = { clips: 3, sel: 'video' as const, music: false, captions: false, text: false } as never, say = { 'add glowing eyes': 'eyeglow', 'add the lit eyes effect': 'eyeglow', 'add light trails from the eyes': 'eyetrails', 'add stars in the eyes effect': 'eyestars', 'add the flame eyes effect': 'eyefire', 'add big eyes': 'bigeyes', 'add the zoom into the eye effect': 'eyedive', 'add face spotlight effect': 'facelight', 'add body glow': 'aura', 'add electric outline': 'livewire', 'add the chalk outline effect': 'chalkline', 'add galaxy body': 'nightfigure', 'add the light painting effect': 'handlight', 'add sparks from hands': 'handsparks', 'add the clone effect': 'sidebyside', 'add mirror twin': 'mirrortwin', 'add clones in a circle': 'copyring', 'add the crowd of one effect': 'crowd', 'add frozen clones': 'leftbehind', 'add the strobe trail effect': 'strobecopies' };
    const wrong = Object.entries(say).map(([s, id]) => { const p = understand(s, F), o = p.steps[0]?.op; return o?.do === 'effect' && o.id === id ? '' : `${s}: ${JSON.stringify(o ?? p.ask)}`.slice(0, 200); }).filter(Boolean); expect(wrong).toEqual([]);
  });
  it('makes a record from a run, both hands at once', () => {
    const s = walk(30).s, t = walk(30).t, f = { what: 'hands' as const, t, shots: [0], people: [{ shot: 0, from: 0, side: 'left' as const, parts: { hand: s } }, { shot: 0, from: 0, side: 'right' as const, parts: { hand: s } }] };
    const w = wornFrom(f, { picks: [{ n: 0, from: 0 }] }, W, H); expect(w.left).toHaveLength(1); expect(w.right).toHaveLength(1); expect(w.eyes).toBeUndefined(); expect(wornFrom({ what: 'face', t, shots: [0], people: [{ shot: 0, from: 0, parts: { face: s, eyes: s } }] }, { picks: [{ n: 0, from: 0 }] }, W, H).eyes).toHaveLength(1);
  });
});
