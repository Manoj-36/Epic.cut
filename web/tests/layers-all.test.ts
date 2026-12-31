// Every layer of the whole timeline in one list: its order, moving one to any place, and an effect or filter on one clip or on everything below.
import { describe, expect, it } from 'vitest';
import { type Clip, type Project, findClip, newClip, newProject, newTrack } from '../src/core/model.ts';
import { lay, layersAll, normalize, takeOff, wearOn } from '../src/core/ops.ts';

const film = (id: string, o: Partial<Clip> = {}) => newClip('video', { id, dur: 4, span: 4, assetId: 'a', ...o });
const made = (): Project => {
  const p = newProject(); p.tracks[0].clips = [film('m1'), film('m2', { start: 4 })]; const row = (kind: 'overlay' | 'fx' | 'text', ...clips: Clip[]) => p.tracks.push({ ...newTrack(kind), clips });
  row('overlay', film('o1', { start: 0, dur: 2 }), film('o2', { start: 5, dur: 2 })); row('fx', newClip('fx', { id: 'glow', effect: 'glow', effectAmount: 0.8, effectSpeed: 2, start: 1, dur: 2, kf: { effectAmount: [{ t: 0.5, v: 1, e: 'linear' }] } })); row('fx', newClip('fx', { id: 'mono', filter: 'mono', filterAmount: 0.7, start: 6, dur: 1 })); row('text', newClip('text', { id: 'late', start: 7, dur: 1 })); normalize(p); return p;
};
const says = (p: Project) => { normalize(p); return layersAll(p).map((l) => l.clip.id).join(' '); }, row = (p: Project, id: string) => findClip(p, id)!.track.id;

describe('all layers', () => {
  it('stand in one order, whenever they play', () => expect(says(made())).toBe('late mono glow o1 o2 m1 m2'));
  it('one goes under or over another it never meets, and it is a change', () => {
    const p = made(); expect(lay(p, 'late', row(p, 'o1'), false)).toBe(true); expect(says(p)).toBe('mono glow o1 o2 late m1 m2'); expect(lay(p, 'late', row(p, 'mono'), true)).toBe(true); expect(says(p)).toBe('late mono glow o1 o2 m1 m2'); expect(lay(p, 'late', row(p, 'mono'), true)).toBe(false);
  });
  it('to the back is right over the main video; a clip that shares a row gets one of its own', () => { const p = made(); expect(lay(p, 'glow', p.tracks[0].id, true)).toBe(true); expect(says(p)).toBe('late mono o1 o2 glow m1 m2'); expect(lay(p, 'o2', row(p, 'mono'), true)).toBe(true); expect(says(p)).toBe('late o2 mono o1 glow m1 m2'); });
  it('a layer that is alone on the lowest row cannot go lower', () => { const p = made(); lay(p, 'glow', p.tracks[0].id, true); normalize(p); expect(lay(p, 'glow', p.tracks[0].id, true)).toBe(false); });
  it('an effect goes on one clip with its settings and keys, and its empty layer is gone', () => {
    const p = made(); expect(wearOn(p, 'glow', 'o1')).toEqual(['effect']); const c = findClip(p, 'o1')!.clip; expect([c.effect, c.effectAmount, c.effectSpeed, c.kf.effectAmount?.[0].t]).toEqual(['glow', 0.8, 2, 1.5]); expect(says(p)).toBe('late mono o1 o2 m1 m2'); expect(findClip(p, 'm1')!.clip.effect).toBe('');
  });
  it('a filter goes on films, not on texts', () => { const p = made(); expect(wearOn(p, 'mono', 'late')).toEqual([]); expect(wearOn(p, 'mono', 'm2')).toEqual(['filter']); expect(findClip(p, 'm2')!.clip.filterAmount).toBe(0.7); });
  it('from clip to clip, and off again as a layer as long as the clip', () => {
    const p = made(); wearOn(p, 'glow', 'o1'); expect(wearOn(p, 'o1', 'm2', 'effect')).toEqual(['effect']); expect(findClip(p, 'o1')!.clip.effect).toBe(''); const id = takeOff(p, 'm2', 'effect')!; normalize(p); const f = findClip(p, id)!; expect([f.clip.effect, f.clip.start, f.clip.dur, f.clip.effectSpeed]).toEqual(['glow', 4, 4, 2]); expect(says(p)).toBe(`late mono o1 o2 ${id} m1 m2`); expect(findClip(p, 'm2')!.clip.effect).toBe('');
  });
  it('taken off right under or over a given row', () => { const p = made(); wearOn(p, 'glow', 'o1'); const id = takeOff(p, 'o1', 'effect', row(p, 'mono'), true)!; expect(says(p)).toBe(`late ${id} mono o1 o2 m1 m2`); });
  it('a layer that follows a part of the picture stays one', () => { const p = made(); findClip(p, 'glow')!.clip.mask.shape = 'circle'; expect(wearOn(p, 'glow', 'o1')).toEqual([]); });
  it('captions count as one', () => { const p = made(); p.tracks.push({ ...newTrack('text'), clips: [0, 1, 2].map((i) => newClip('text', { id: `c${i}`, start: i, dur: 1, caption: true })) }); expect(says(p).split(' ')[0]).toBe('c0'); lay(p, 'c0', p.tracks[0].id, true); expect(says(p)).toBe('late mono glow o1 o2 c0 m1 m2'); expect(findClip(p, 'c2')!.track.clips.length).toBe(3); });
});
