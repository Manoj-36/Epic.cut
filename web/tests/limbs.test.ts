import { describe, expect, it } from 'vitest';
import { ends } from '../src/ai/track/limbs.ts';
const body = (set: Record<number, [number, number]>) => { const p = new Float32Array(99), seen = new Float32Array(33); for (const [i, [x, y]] of Object.entries(set)) { p[3 * +i] = x; p[3 * +i + 1] = y; seen[+i] = 0.9; } return { p, seen }; };
const box: [number, number, number, number] = [100, 50, 200, 350];
describe('feet an outline lacks', () => {
  it('asks for a foot whose leg is in the outline', () => {
    const { p, seen } = body({ 25: [150, 250], 27: [150, 300], 29: [145, 320], 31: [175, 325] }), got = ends(p, seen, box, (_x, y) => y < 310);
    expect(got.map(([x, y]) => [x, y])).toEqual([[145, 320], [175, 325]]); expect(got[0][2]).toBeCloseTo(27);
  });
  it('leaves alone what is there, what cannot be seen and what is somebody else’s', () => {
    const { p, seen } = body({ 25: [150, 250], 27: [150, 300], 29: [145, 320], 31: [175, 325] });
    expect(ends(p, seen, box, () => true)).toEqual([]); expect(ends(p, seen, box, () => false)).toEqual([]);
    seen[31] = 0.4; expect(ends(p, seen, box, (_x, y) => y < 310)).toHaveLength(1); seen[27] = 0.4; expect(ends(p, seen, box, (_x, y) => y < 310)).toEqual([]);
  });
});
