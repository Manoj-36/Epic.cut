import { describe, expect, it } from 'vitest';
import { DEFAULT_TEXT, type Asset, type Clip, type Project, clipEnd, mainTrack, newClip, newProject, newTrack, projectDuration, sourceTime } from '../src/core/model.ts';
import { type Study, applyTemplate, readTemplate, templateFrom, templateOf } from '../src/core/template.ts';
import { cubeOf, packTable } from '../src/core/carry.ts';
import { readCube } from '../src/core/grade.ts';
import { normalize } from '../src/core/ops.ts';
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

describe('templates carry the finer looks', () => {
  const rich = () => {
    const p = newProject(); p.gaps = true;
    const mk = (o: Partial<Clip>) => newClip('video', { assetId: 'a', in: 0, span: 2, dur: 2, ...o });
    p.assets.push(asset('a', 30)); p.files.push({ id: 'xtab', kind: 'lut', name: 'Warm', size: 1 });
    mainTrack(p).clips = [
      mk({ start: 0, filter: 'golden', grade: { curves: { m: [[0, 0], [0.5, 0.7], [1, 1]] }, lut: { id: 'xtab', amount: 0.6 } }, adjustAmount: 0.4, kf: { adjustAmount: [{ t: 0, v: 0, e: 'linear' }, { t: 2, v: 1, e: 'linear' }], maskX: [{ t: 0, v: 0, e: 'ease' }] }, mask: { shape: 'circle', x: 0.1, y: 0, w: 0.5, h: 0.5, rotation: 0, feather: 0.2, invert: false } }),
      mk({ start: 3, blend: 'softlight', scale: 0.8, x: 0.1, off: true, grade: { hsl: Array.from({ length: 8 }, () => [0.1, 0, -0.2] as [number, number, number]) } }),
    ];
    const low = newTrack('text'), high = newTrack('text'); low.level = 0.5;
    low.clips.push(newClip('text', { start: 0, dur: 2, text: { ...DEFAULT_TEXT, text: 'a' }, group: 'g1', blend: 'overlay', kf: { opacity: [{ t: 0, v: 0, e: 'linear' }] } }));
    high.clips.push(newClip('text', { start: 0.5, dur: 2, text: { ...DEFAULT_TEXT, text: 'b' }, group: 'g1' }));
    const fx = newTrack('fx'); fx.clips.push(newClip('fx', { start: 1, dur: 3, effect: '', grade: { curves: { r: [[0, 0.1], [1, 1]] } } }));
    p.tracks.push(low, fx, high); normalize(p); return p;
  };
  const table = () => packTable('xtab', 'Warm', readCube(['LUT_3D_SIZE 2', ...Array.from({ length: 8 }, (_, i) => `${i & 1} ${(i >> 1) & 1} ${((i >> 2) & 1) * 0.5}`)].join('\n')));
  it('from an edit, through a file, onto a new project', () => {
    const p = rich(), t = readTemplate(JSON.stringify(templateOf(p, 'mine', 'm', [table()]))), q = newProject();
    applyTemplate(q, t, [asset('z', 30)], { tables: new Map([['xtab', 'here']]) });
    const A = mainTrack(p).clips, B = mainTrack(q).clips;
    expect(q.gaps).toBe(true); expect(B.map((c) => c.start)).toEqual([0, 3]);
    B.forEach((c, i) => { for (const k of ['filter', 'adjustAmount', 'mask', 'blend', 'scale', 'x', 'off', 'kf'] as const) expect(c[k], k).toEqual(A[i][k]); });
    expect(B[0].grade).toEqual({ ...A[0].grade, lut: { id: 'here', amount: 0.6 } }); expect(B[1].grade).toEqual(A[1].grade);
    const words = (x: Project) => x.tracks.filter((k) => k.kind !== 'main').map((k) => [k.kind, k.level, k.clips.map((c) => [c.text?.text, c.start, c.blend, c.kf, c.grade])]);
    expect(words(q)).toEqual(words(p));
    const g = q.tracks.flatMap((k) => k.clips.map((c) => c.group)).filter(Boolean); expect(g.length).toBe(2); expect(g[0]).toBe(g[1]); expect(g[0]).not.toBe('g1');
  });
  it('a missing table is left out, the rest of the colours stay', () => {
    const t = templateOf(rich(), 'x', 'm'), q = newProject(); applyTemplate(q, t, [asset('z', 30)]);
    expect(Object.keys(mainTrack(q).clips[0].grade!)).toEqual(['curves']);
  });
  it('a packed table reads back as it was', () => { const t = readCube(cubeOf(table())), last = t.data.slice(-3); expect(t.size).toBe(33); expect([...last].map((v) => +v.toFixed(2))).toEqual([1, 1, 0.5]); });
  it('nonsense in a file is not taken over', () => {
    const t = JSON.parse(JSON.stringify(templateOf(rich(), 'x', 'm'))); t.slots[0].more = { grade: { curves: { m: [[0, 0], [0, 5]] }, hsl: 'x' }, mask: { shape: 3, x: 'a' }, scale: 'NaN', text: 'x', __proto__: { a: 1 } }; t.tables = [{ id: '../x', rgb: 'a' }]; t.slots[0].kf = { volume: [], scale: [{ t: 'x', v: 1 }] };
    const r = readTemplate(JSON.stringify(t)); expect(r.slots[0].more).toEqual({ mask: newClip('video').mask }); expect(r.slots[0].kf).toEqual({}); expect(r.tables).toBeUndefined();
  });
});
