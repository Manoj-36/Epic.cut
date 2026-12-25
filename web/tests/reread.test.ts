// Reading a finished video: melting pictures beside other changes, and words that only look like a change of shot.
import { expect, test } from 'vitest';
import { S, feat, findShots } from '../src/engine/shots.ts';
import { onlyWords } from '../src/engine/settle.ts';
import type { Moment, Size } from '../src/engine/frames.ts';

/** Two calm scenes of soft patches that have nothing in common. */
const scene = (seed: number) => (x: number, y: number) => 110 + 60 * Math.sin(x / (3 + seed) + seed * 2) * Math.cos(y / (5 - seed) + seed) + 25 * Math.sin((x + y * seed) / 4);
const A = scene(1), B = scene(3);
const picture = (at: (x: number, y: number) => number) => { const d = new Uint8ClampedArray(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = at(x, y); d.set([v, v, v, 255], (y * S + x) * 4); } return d; };

test('one picture that melts into the next is a dissolve, also when a word goes in the middle of it', () => {
  const f = Array.from({ length: 90 }, (_, i) => { const t = i / 30, k = Math.max(0, Math.min(1, (t - 1.3) / 0.4)), word = (x: number, y: number) => t < 1.5 && x > 12 && x < 36 && y > 18 && y < 26 && x % 4 < 3; return feat(picture((x, y) => (word(x, y) ? 250 : A(x, y) * (1 - k) + B(x, y) * k)), t); });
  const c = findShots(f, 0.8); expect(c.map((q) => q.id)).toEqual(['mix']); expect(Math.abs(c[0].at - 1.5)).toBeLessThan(0.1);
});
test('a plain cut stays a plain cut', () => {
  const f = Array.from({ length: 90 }, (_, i) => feat(picture(i < 45 ? A : B), i / 30)), c = findShots(f, 0.8); expect(c.map((q) => [q.id, +q.at.toFixed(1)])).toEqual([['', 1.5]]);
});
test('a wipe that is nothing but words coming is taken out, a real one stays', () => {
  const z = { w: 48, h: 48 } as Size, film = (real: boolean) => Array.from({ length: 90 }, (_, i) => { const m = new Uint8Array(48 * 48); for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) m[y * 48 + x] = i >= 45 && y > 20 && y < 28 ? 250 : (real && i >= 45 ? B : A)(x + i / 30, y); return { t: i / 30, m } as unknown as Moment; });
  const shots = () => [{ dur: 1.5, trans: '', transDur: 0 }, { dur: 1.5, trans: 'wipeR', transDur: 0.2 }], words = [{ start: 1.5, end: 3, x: 0.5, y: 0.5, w: 1, h: 0.17 }];
  const a = shots(); expect(onlyWords(a, words, film(false), z)).toBe(1); expect(a).toEqual([{ dur: 3, trans: '', transDur: 0 }]); expect(onlyWords(shots(), words, film(true), z)).toBe(0);
});
