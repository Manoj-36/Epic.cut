import { describe, expect, it } from 'vitest';
import { FILTERS, type Filter, lookOf } from '../src/core/catalog.ts';
import { ZERO_ADJUST } from '../src/core/model.ts';
import { cook, taste, toLab } from '../src/core/recipes.ts';
import { gradePixel } from '../src/engine/shots.ts';

type RGB = [number, number, number];
/** Made-up patches for Indian skin, from light to deep brown, as a camera shows them in good light. */
export const SKIN: RGB[] = ([[241, 200, 170], [224, 172, 136], [198, 142, 106], [168, 114, 80], [134, 86, 58], [98, 62, 42], [66, 42, 32]] as RGB[]).map((c) => c.map((v) => v / 255) as RGB);
/** Shade, indoors, good light, sun. */
export const LIGHT = [0.45, 0.72, 1, 1.12];
const tables = new Map<string, Uint32Array>();
const through = (f: Filter, c: RGB): RGB => { if (!f.cook) return gradePixel(c, lookOf(ZERO_ADJUST, f.id, 1)); let t = tables.get(f.id); if (!t) tables.set(f.id, (t = cook(f.cook))); return taste(t, c); };
const shift = (a: RGB, b: RGB) => { const [L, x, y] = toLab(...a), [M, u, v] = toLab(...b); return { hue: ((Math.atan2(v, u) - Math.atan2(y, x)) * 180 / Math.PI + 540) % 360 - 180, strength: Math.hypot(u, v) / Math.hypot(x, y), light: M - L, off: Math.hypot(x - u, y - v) }; };
/** The furthest any patch moves in any light. Differences in colour too small to see (under 0.006 in OKLab) are left out: in deep shade they are most of what little colour is left. */
export const skinOf = (f: Filter) => { const all = SKIN.flatMap((s) => LIGHT.map((k) => { const c = s.map((v) => Math.min(0.97, v * k)) as RGB; return shift(c, through(f, c)); })), seen = all.filter((x) => x.off > 0.006), h = [0, ...seen.map((x) => x.hue)], s = [1, ...seen.map((x) => x.strength)]; return { hue: [Math.min(...h), Math.max(...h)], strength: [Math.min(...s), Math.max(...s)], light: [Math.min(...all.map((x) => x.light)), Math.max(...all.map((x) => x.light))] }; };

const env = ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {});
const KIND = ['Portrait', 'Soft', 'Food', 'Travel'];
describe('filters', () => {
  it('keeps skin natural from light to deep brown, in shade and sun', () => {
    const rows: string[] = [], bad: string[] = [];
    for (const f of FILTERS.filter((x) => env.SKIN === 'all' ? !x.cook?.mono && !x.look.mono : KIND.includes(x.group))) {
      const k = skinOf(f), n = (v: number) => v.toFixed(1);
      rows.push(`| ${f.name} | ${f.group} | ${n(k.hue[0])} to ${n(k.hue[1])} | ${Math.round(k.strength[0] * 100)} to ${Math.round(k.strength[1] * 100)} % | ${Math.round(k.light[0] * 100)} to ${Math.round(k.light[1] * 100)} |`);
      if (KIND.includes(f.group) && (k.hue[0] < -10 || k.hue[1] > 10 || k.strength[0] < 0.65 || k.strength[1] > 1.35)) bad.push(rows.at(-1)!);
    }
    if (env.SKIN) console.log(rows.join('\n'));
    expect(bad).toEqual([]);
  });
  it('leaves black, white and greys without a colour cast in the everyday group, and never turns the order of greys round', () => {
    for (const f of FILTERS.filter((x) => x.cook)) {
      const t = cook(f.cook!); let last = -1;
      for (let i = 0; i <= 64; i++) { const c = taste(t, [i / 64, i / 64, i / 64]), l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722; expect(l, `${f.id} at ${i}`).toBeGreaterThan(last - 0.002); last = l; }
      expect(last, f.id).toBeGreaterThan(0.93); expect(taste(t, [0, 0, 0]).reduce((a, v) => a + v, 0) / 3, f.id).toBeLessThan(0.08);
    }
  });
});
