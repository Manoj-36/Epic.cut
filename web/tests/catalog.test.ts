import { describe, expect, it } from 'vitest';
import { ANIM_IN, ANIM_LOOP, EFFECTS, FILTERS, SPEED_CURVES, TRANSITIONS, WAITING } from '../src/core/catalog.ts';
import { pose } from '../src/core/geometry.ts';
import { inPieces } from '../src/core/pieces.ts';
import { newClip } from '../src/core/model.ts';
import { FX, TRANS, fxSource, transSource } from '../src/engine/shaders.ts';
import { READY } from '../src/ui/panels/fx/builtin.ts';

const ids = (l: { id: string }[]) => l.map((x) => x.id);
describe('catalog', () => {
  it('has a shader for every effect and transition, and lists every shader', () => {
    expect([...ids(EFFECTS), ...WAITING].sort()).toEqual(Object.keys(FX).sort());
    expect(ids(TRANSITIONS).sort()).toEqual(Object.keys(TRANS).sort());
    for (const e of EFFECTS) expect(/\b[BQ]\(/.test(FX[e.id]), e.id).toBe(!!e.blur);
  });
  it('is as large as promised and has no doubles', () => {
    expect(EFFECTS.length).toBeGreaterThanOrEqual(60); expect(TRANSITIONS.length).toBeGreaterThanOrEqual(60); expect(FILTERS.length).toBeGreaterThanOrEqual(40);
    expect(ANIM_IN.length).toBeGreaterThanOrEqual(30); expect(ANIM_LOOP.length).toBeGreaterThanOrEqual(16);
    for (const l of [EFFECTS, TRANSITIONS, FILTERS, ANIM_IN, ANIM_LOOP, SPEED_CURVES, READY]) { expect(new Set(ids(l)).size).toBe(l.length); expect(new Set(l.map((x) => x.name)).size).toBe(l.length); }
  });
  it('gives each program only the helpers it needs', () => {
    expect(fxSource('invert')).not.toContain('float hash('); expect(fxSource('leak')).toContain('float fbm('); expect(fxSource('leak')).toContain('float hash(');
    expect(transSource('whipL')).toContain('vec4 whip('); expect(transSource('mix')).not.toContain('vec4 whip('); expect(transSource('no such thing')).toBe(transSource('mix'));
  });
  it('ends every way in with the clip exactly in place', () => {
    for (const a of ANIM_IN) {
      const c = newClip('image', { animIn: a.id, animInDur: 1, dur: 3, animOut: a.id, animOutDur: 1 }), rest = pose(newClip('image', { dur: 3 }), 1.5);
      expect(pose(c, 1.5), a.id).toEqual(rest);
      const near = pose(c, 0.997); expect(Math.abs(near.cx - 0.5) + Math.abs(near.cy - 0.5) + Math.abs(near.sx - 1) + Math.abs(near.rot) / 90, a.id).toBeLessThan(0.05);
      if (!inPieces(a.id)) expect(JSON.stringify(pose(c, 0.1)), a.id).not.toBe(JSON.stringify({ ...rest }));
    }
  });
  it('uses only things that exist in the ready-made templates', () => {
    for (const t of READY) {
      for (const s of t.slots) { if (s.trans) expect(TRANS[s.trans.id], `${t.id} ${s.trans.id}`).toBeTruthy(); if (s.effect) expect(FX[s.effect], s.effect).toBeTruthy(); }
      for (const f of t.fx ?? []) { expect(FX[f.effect], f.effect).toBeTruthy(); expect(f.start + f.dur).toBeLessThanOrEqual(t.duration + 0.01); }
      for (const w of t.texts ?? []) { expect(w.end).toBeLessThanOrEqual(t.duration + 0.01); for (const a of [w.animIn, w.animOut]) if (a) expect(ids(ANIM_IN)).toContain(a); }
      if (t.filter) expect(ids(FILTERS)).toContain(t.filter);
    }
  });
});
