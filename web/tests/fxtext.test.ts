// Titles, layouts of details, close-ups and matched cuts.
import { describe, expect, it } from 'vitest';
import { ALSO, EFFECTS } from '../src/core/catalog.ts';
import { LAYOUTS } from '../src/engine/shaders.fxtext.ts';
import { fxSource } from '../src/engine/shaders.ts';

describe('layouts of details', () => {
  it('are offered, found by everyday words and safe for old compilers', () => {
    for (const [id, b] of Object.entries(LAYOUTS)) {
      expect(EFFECTS.find((e) => e.id === id)?.group, id).toBe('Split'); expect(ALSO.effect[id], id).toBeTruthy();
      expect(b, id).not.toMatch(/\bwhile\b|random|gl_FragDepth/); for (const m of b.matchAll(/for\((.*?);(.*?);/g)) expect(m[2], id).toMatch(/^\w+<\d+$/);
      for (const [x, y] of ['{}', '()', '[]']) expect(b.split(x).length, id).toBe(b.split(y).length); expect(fxSource(id)).toMatch(id === 'squaresign' ? /u_c2/ : /float dg\(/);
    }
  });
});
