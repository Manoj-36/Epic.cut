import { expect, test } from 'vitest';
import { newClip, newProject, newTrack } from '../src/core/model.ts';
import { foldedOf, rowsOf } from '../src/ui/timeline/layout.ts';
const make = (...kinds: ('text' | 'fx' | 'overlay' | 'audio')[]) => { const p = newProject('t', '9:16'); p.tracks.find((t) => t.kind === 'main')!.clips.push(newClip('image', { dur: 3 })); for (const k of kinds) { const t = newTrack(k); t.clips.push(newClip(k === 'overlay' ? 'image' : k, { dur: 1 })); p.tracks.push(t); } return p; };
test('folded, only the clips are tall and every kind has one line, in the same order as the rows', () => {
  const p = make('overlay', 'fx', 'text', 'text', 'audio'), rows = rowsOf(p, true), thin = foldedOf(p, true, 190), of = (k: string) => rows.flatMap((r, i) => (r.kind === k ? [thin[i]] : []));
  expect(of('main')[0].h).toBeGreaterThan(40); for (const k of ['text', 'fx', 'overlay', 'audio']) for (const l of of(k)) expect(l.h).toBe(6);
  expect(of('text')[0].y).toBe(of('text')[1].y); expect(of('text')[0].y).toBeLessThan(of('fx')[0].y); expect(of('fx')[0].y).toBeLessThan(of('overlay')[0].y); expect(of('overlay')[0].y + 6).toBeLessThan(of('main')[0].y); expect(of('audio')[0].y).toBeGreaterThan(of('main')[0].y + of('main')[0].h);
});
test('however many layers there are, they fit folded, also on a small phone', () => {
  const p = make('overlay', 'fx', 'text', 'text', 'overlay', 'audio', 'audio', 'audio', 'audio');
  for (const room of [144, 190]) { const t = foldedOf(p, true, room); expect(Math.max(...t.map((r) => r.y + r.h)) + 8).toBeLessThanOrEqual(room); }
});
