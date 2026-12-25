// Clips chosen again: which file goes with which missing one.
import { describe, expect, it } from 'vitest';
import { fitOf, pairUp } from '../src/ui/home/match.ts';
const a = (name: string, duration: number, size: number, width = 1080, height = 1920, kind = 'video') => ({ id: name + size, name, duration, size, width, height, kind }) as never, f = (name: string, size: number) => ({ name, size });
describe('a clip chosen again', () => {
  it('is known by its size, or by kind, length and shape when the phone made a new file of it', () => {
    const was = a('IMG_1.MOV', 31.2, 9e7); expect(fitOf(was, f('IMG_1.MOV', 9e7), null)).toBe(0); expect(fitOf(was, f('trim.8A.mov', 4e7), a('trim', 31.35, 4e7))).not.toBeNull(); expect(fitOf(was, f('x.mov', 4e7), a('x', 30.6, 4e7))).toBeNull(); expect(fitOf(was, f('x.mov', 4e7), a('x', 31.2, 4e7, 1920, 1080))).toBeNull(); expect(fitOf(was, f('x.mov', 4e7), a('x', 31.2, 4e7, 720, 1280))).not.toBeNull();
  });
  it('comes back alone, and the other one stays missing', () => {
    const one = a('A.MOV', 31.2, 9e7), two = a('B.MOV', 16.4, 5e7), x = { f: f('C.mov', 3e7), b: a('C', 31.17, 3e7) }, p = pairUp([one, two], [x]); expect(p.get(one)).toBe(x); expect(p.has(two)).toBe(false);
  });
  it('goes to the nearest of two alike, and each file to one', () => {
    const one = a('A.MOV', 12.0, 1e7), two = a('B.MOV', 12.3, 2e7), x = { f: f('p.mov', 3), b: a('p', 12.28, 3) }, y = { f: f('q.mov', 4), b: a('q', 12.02, 4) }, p = pairUp([one, two], [x, y]); expect(p.get(one)).toBe(y); expect(p.get(two)).toBe(x); expect(pairUp([one, two], [x]).size).toBe(1);
  });
  it('serves twice for a clip that was in the project twice', () => { const one = a('A.MOV', 12, 1e7), two = { ...(a('A.MOV', 12, 1e7) as object), id: 'other' } as never, x = { f: f('p.mov', 3), b: a('p', 12, 3) }; expect(pairUp([one, two], [x]).size).toBe(2); });
});
