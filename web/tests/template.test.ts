import { describe, expect, it } from 'vitest';
import { type Asset, clipEnd, mainTrack, newClip, newProject, projectDuration, sourceTime } from '../src/core/model.ts';
import { type Study, applyTemplate, readTemplate, templateFrom, templateOf } from '../src/core/template.ts';
import { READY } from '../src/ui/panels/fx/builtin.ts';

const asset = (id: string, duration: number, kind: Asset['kind'] = 'video'): Asset => ({ id, kind, name: id, size: 1, duration, width: 1080, height: 1920, rotation: 0, fps: 30, hasAudio: true, codec: 'avc' });
const shot = (dur: number, o: Partial<Study['shots'][0]> = {}): Study['shots'][0] => ({ dur, trans: '', transDur: 0, zoom: 1, dx: 0, dy: 0, shaky: false, still: false, flashes: 0, luma: 0.4, contrast: 0.2, sat: 0.2, warm: 0, tint: 0, ...o });
const study: Study = { duration: 6, width: 720, height: 1280, bpm: 120, beats: Array.from({ length: 12 }, (_, i) => i * 0.5), shots: [shot(1.97, { zoom: 1.2 }), shot(2.05, { trans: 'whipL', transDur: 0.3, flashes: 1, flashAt: [0.5] }), shot(1.98, { trans: 'mix', transDur: 0.5, dx: 0.12, ramp: 'hero' })], words: [{ start: 1, end: 3, x: 0.5, y: 0.8, w: 0.6, h: 0.06 }], bars: { kind: 'color', top: 0.1, left: 0 }, look: { filter: 'chai', adjust: {} } };

describe('templates', () => {
  it('turns a study into slots on the beat, with moves, words and effects', () => {
    const t = templateFrom(study, 'x', 'id');
    expect(t.ratio).toBe('9:16'); expect(t.slots.map((s) => +s.dur.toFixed(3))).toEqual([2, 2, 2]);
    expect(t.slots[0].kf.scale![1].v).toBeCloseTo(1.2); expect(t.slots[1].trans!.id).toBe('whipL'); expect(t.slots[2].curve).toBeTruthy();
    expect(t.fx!.map((f) => f.effect).sort()).toEqual(['bars', 'beatflash']); expect(t.fx!.find((f) => f.effect === 'beatflash')!.start).toBeCloseTo(2.5, 1); expect(t.texts!.length).toBe(1); expect(t.filter).toBe('chai');
  });
  it('fills slots in order, repeats clips, and never reads past the end of a file', () => {
    for (const t of [...READY, templateFrom(study, 'x', 'id')]) {
      const p = newProject(), as = [asset('a', 3), asset('b', 0.4), asset('c', 0, 'image')];
      applyTemplate(p, t, as, { music: asset('m', 90, 'audio') });
      const cs = mainTrack(p).clips;
      expect(cs.length).toBe(t.slots.length); expect(cs.map((c) => c.assetId)).toEqual(t.slots.map((_, i) => as[i % 3].id));
      cs.forEach((c, i) => { expect(c.dur, `${t.id} slot ${i}`).toBeCloseTo(t.slots[i].dur, 2); if (c.kind === 'video') { const d = as.find((a) => a.id === c.assetId)!.duration; for (const k of [0, 0.5, 1]) { const s = sourceTime(c, c.start + c.dur * k); expect(s).toBeGreaterThanOrEqual(-1e-6); expect(s).toBeLessThanOrEqual(d + 1e-3); } } });
      expect(projectDuration(p)).toBeCloseTo(t.duration, 1);
      for (const k of p.tracks) for (let i = 1; i < k.clips.length; i++) expect(k.clips[i].start).toBeGreaterThanOrEqual(clipEnd(k.clips[i - 1]) - 1e-3);
    }
  });
  it('comes back the same from a saved edit and from a file', () => {
    const p = newProject(); applyTemplate(p, READY[0], [asset('a', 30), asset('b', 30)]);
    const t = templateOf(p, 'mine', 'm1'), back = readTemplate(JSON.stringify(t));
    expect(back.slots.length).toBe(READY[0].slots.length); expect(back.slots.map((s) => s.trans?.id)).toEqual(READY[0].slots.map((s) => s.trans?.id)); expect(back.texts!.length).toBe(READY[0].texts!.length);
    const q = newProject(); applyTemplate(q, back, [asset('a', 30), asset('b', 30)]);
    expect(mainTrack(q).clips.map((c) => +c.dur.toFixed(3))).toEqual(mainTrack(p).clips.map((c) => +c.dur.toFixed(3)));
  });
  it('still reads the first version, and refuses files that are not templates', () => {
    const old = { v: 1, id: 'a', name: 'old', ratio: '9:16', duration: 2, bpm: 0, filter: '', adjust: {}, clipCount: 1, slots: [{ dur: 2, trans: null, kf: {}, effect: '', effectAmount: 0.5, animLoop: '', flash: true }] };
    const p = newProject(); applyTemplate(p, readTemplate(JSON.stringify(old)), [asset('a', 9)]);
    expect(p.tracks.find((t) => t.kind === 'fx')!.clips[0].effect).toBe('beatflash');
    for (const s of ['nope', '{}', '{"v":1,"slots":[]}', '{"v":1,"slots":[{"dur":-1}]}', '{"v":1,"slots":[null]}']) expect(() => readTemplate(s)).toThrow();
  });
  it('leaves numbered places open when nothing is chosen', () => { const p = newProject(); mainTrack(p).clips.push(newClip('image')); applyTemplate(p, READY[0], []); expect(mainTrack(p).clips.length).toBe(READY[0].slots.length); expect(mainTrack(p).clips.every((c) => c.place && !c.assetId)).toBe(true); });
});
