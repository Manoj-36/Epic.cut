// Drawings, lights and masks round somebody, and party effects: offered, found by name, and safe for old compilers.
import { describe, expect, it } from 'vitest';
import { understand } from '../src/ai/commands/understand.ts';
import { ALSO, EFFECTS, FILTERS, FRAMES, OWN_TONES, lookOf } from '../src/core/catalog.ts';
import { ZERO_ADJUST } from '../src/core/model.ts';
import { DRAWN_CUT, DRAWN_FACE, DRAWN_HAND, needOf } from '../src/core/wear.ts';
import { DRAWN, PARTY } from '../src/engine/shaders.drawn.ts';
import { FX, LAYER, fxSource } from '../src/engine/shaders.ts';
import { DRAWN_5 } from './fresh.ts';

const both = { ...DRAWN, ...PARTY };
describe('drawings, lights, masks and party effects', () => {
  it('every one is offered, listed and compared with an older one', () => {
    expect(DRAWN_5.map((x) => x[0]).toSorted()).toEqual(Object.keys(both).toSorted()); expect([...DRAWN_CUT, ...DRAWN_FACE, ...DRAWN_HAND].toSorted()).toEqual(Object.keys(DRAWN).toSorted());
    for (const [id, near] of DRAWN_5) { const e = EFFECTS.find((x) => x.id === id)!; expect(e.name.length, id).toBeLessThanOrEqual(19); expect(ALSO.effect[id], id).toBeTruthy(); expect(FX[near], near).toBeTruthy(); if (/u_c1/.test(FX[id])) expect(OWN_TONES[id], id).toBeTruthy(); }
    for (const id of Object.keys(PARTY)) expect(needOf(id), id).toBeUndefined();
  });
  it('brings the helpers a body mentions, once', () => { for (const id of Object.keys(both)) { const s = fxSource(id); for (const f of ['seg', 'star5', 'hart', 'doodle', 'eyes', 'over', 'rim', 'noise']) if (new RegExp(`\\b${f}\\(`).test(both[id])) expect(s.match(new RegExp(`(float|vec2|void) ${f}\\(`, 'g'))?.length, `${id} ${f}`).toBe(1); } });
  it('has nothing old Safari compilers refuse', () => { for (const [id, b] of Object.entries(both)) { expect(b, id).not.toMatch(/\bwhile\b|random|gl_FragDepth|\bdo\b/); for (const m of b.matchAll(/for\((.*?);(.*?);/g)) expect(m[2], id).toMatch(/^\w+(<|<=|>=|>)-?\d+$/); expect(b.split('{').length, id).toBe(b.split('}').length); expect(b.split('(').length, id).toBe(b.split(')').length); } });
  it('a look can bring its own edges, and none are left without strength', () => {
    const f = FILTERS.filter((x) => x.look.frame); expect(new Set(f.map((x) => x.look.frame)).size).toBe(Object.keys(FRAMES).length);
    for (const x of f) { expect(lookOf(ZERO_ADJUST, x.id, 1).frame).toBe(FRAMES[x.look.frame!]); expect(lookOf(ZERO_ADJUST, x.id, 0).frame).toBe(0); } expect(lookOf(ZERO_ADJUST, 'clean', 1).frame).toBe(0); expect(LAYER).toContain('vec4 edges(');
    for (const g of new Set(FILTERS.map((x) => x.group))) expect(FILTERS.filter((x) => x.group === g).length, g).toBeGreaterThanOrEqual(3);
  });
  it('typed orders find them by name and by everyday words', () => {
    const F = { clips: 3, sel: 'video' as const, music: false, captions: false, text: false } as never, say = { 'add crayon outline': 'crayonline', 'add the dotted outline effect': 'dotline', 'add graffiti': 'spraywall', 'add the doodles effect': 'doodles', 'add angel wings': 'lightwings', 'add lightning eyes': 'stormeyes', 'add pixel glasses': 'pixelshades', 'add fireworks': 'fireworks', 'add the new year countdown effect': 'countdown', 'add the paper collage effect': 'paperstars' };
    const wrong = Object.entries(say).map(([s, id]) => { const p = understand(s, F), o = p.steps[0]?.op; return o?.do === 'effect' && o.id === id ? '' : `${s}: ${JSON.stringify(o ?? p.ask)}`.slice(0, 200); }).filter(Boolean); expect(wrong).toEqual([]);
  });
});
