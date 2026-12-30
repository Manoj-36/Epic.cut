import { expect, test } from 'vitest';
import { attached, flipLink, relink } from '../src/core/link.ts';
import { type Asset, mainTrack, newClip, newProject, newTrack } from '../src/core/model.ts';
import { clipFromAsset, detachAudio, normalize, recoverAudio, remove, soundsOff, split } from '../src/core/ops.ts';
const film = { id: 'v', name: 'v', kind: 'video', duration: 20, width: 100, height: 100, hasAudio: true } as unknown as Asset;
const make = () => { const p = newProject('t'); p.assets = [film]; mainTrack(p).clips = ['a', 'b', 'c'].map((id, i) => ({ ...clipFromAsset(film), id, start: i * 3, in: i * 3, dur: 3, span: 3 })); const t = newTrack('text'); t.clips = [newClip('text', { id: 'x', start: 3.5, dur: 1 }), newClip('text', { id: 'y', start: 6.5, dur: 1 })]; p.tracks.push(t); return p; };
const at = (p: ReturnType<typeof make>, id: string) => p.tracks.flatMap((t) => t.clips).find((c) => c.id === id)?.start;
const cut = (p: ReturnType<typeof make>, ids: string[]) => { const n = structuredClone(p); remove(n, ids); normalize(n); relink(p, p, n); return n; };
test('an unlinked layer stays when its clip goes or moves, the others follow', () => {
  const p = make(); expect(at(cut(p, ['a']), 'x')).toBeCloseTo(0.5); expect(flipLink(p, 'x')).toBe(false); const n = cut(p, ['a']); expect(at(n, 'x')).toBe(3.5); expect(at(n, 'y')).toBeCloseTo(3.5 + 0 , 5);
  expect(attached(p, ['b'])).toEqual([]); expect(at(cut(p, ['b']), 'x')).toBe(3.5); expect(flipLink(p, 'x')).toBe(true); expect(attached(p, ['b'])).toEqual(['x']);
});
test('on a main clip it goes for all that lies over it', () => { const p = make(); expect(flipLink(p, 'b')).toBe(false); expect(at(cut(p, ['a']), 'x')).toBe(3.5); expect(at(cut(p, ['a']), 'y')).toBeCloseTo(3.5); expect(flipLink(p, 'b')).toBe(true); expect(at(cut(p, ['a']), 'x')).toBeCloseTo(0.5); });
test('sound that was taken off goes back, with the volume it had there', () => {
  const p = make(), id = detachAudio(p, 'b')!; const c = p.tracks.flatMap((t) => t.clips).find((q) => q.id === id)!; c.volume = 0.4; split(p, id, 4); expect(soundsOff(p, 'b').length).toBe(2); expect(recoverAudio(p, 'b')).toBe(true);
  const b = mainTrack(p).clips[1]; expect([b.muted, b.volume]).toEqual([false, 0.4]); expect(soundsOff(p, 'b')).toEqual([]); expect(recoverAudio(p, 'b')).toBe(false);
});
