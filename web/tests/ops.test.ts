import { describe, expect, it } from 'vitest';
import { type Asset, clipEnd, findClip, keyed, mainTrack, newClip, newProject, projectDuration, retime, sourceTime } from '../src/core/model.ts';
import * as ops from '../src/core/ops.ts';
import { frameSize, level } from '../src/engine/sizes.ts';

const asset = (id: string, duration = 10, kind: Asset['kind'] = 'video'): Asset => ({ id, kind, name: id, size: 1, duration, width: 1920, height: 1080, rotation: 0, fps: 30, hasAudio: true, codec: 'avc' });
const setup = (n = 2) => {
  const p = newProject();
  const ids = Array.from({ length: n }, (_, i) => ops.addAsset(p, asset('a' + i), 1e9));
  ops.normalize(p);
  return { p, ids };
};

describe('main track', () => {
  it('packs clips end to end', () => {
    const { p, ids } = setup(3);
    expect(mainTrack(p).clips.map((c) => c.start)).toEqual([0, 10, 20]);
    ops.remove(p, [ids[1]]); ops.normalize(p);
    expect(mainTrack(p).clips.map((c) => c.start)).toEqual([0, 10]);
  });
  it('reorders on move', () => {
    const { p, ids } = setup(3);
    ops.move(p, ids[2], 0); ops.normalize(p);
    expect(mainTrack(p).clips.map((c) => c.id)).toEqual([ids[2], ids[0], ids[1]]);
  });
});

describe('a song longer than the film', () => {
  const made = () => { const { p } = setup(2); ops.addAsset(p, asset('song', 45, 'audio'), 3); ops.addAsset(p, asset('late', 5, 'audio'), 30); return p; };
  it('is measured, and ended only when asked', () => {
    const p = made(); expect(projectDuration(p)).toBe(48); expect(ops.filmEnd(p)).toBe(20); expect(ops.soundOver(p)).toBe(28);
    ops.endWithFilm(p); ops.normalize(p); const l = p.tracks.filter((t) => t.kind === 'audio').flatMap((t) => t.clips);
    expect(projectDuration(p)).toBeCloseTo(20, 3); expect(l.map((c) => c.start)).toEqual([3]); expect(l[0].in).toBe(0); expect(l[0].span).toBeCloseTo(17, 3); expect(ops.soundOver(p)).toBeCloseTo(0, 3);
  });
  it('is fine without any picture', () => { const p = newProject(); ops.addAsset(p, asset('song', 45, 'audio'), 0); expect(ops.soundOver(p)).toBe(0); ops.endWithFilm(p); expect(projectDuration(p)).toBe(45); });
});

describe('split', () => {
  const check = (mut: (c: ReturnType<typeof newClip>) => void) => {
    const { p, ids } = setup(1);
    const c = findClip(p, ids[0])!.clip; mut(c); ops.normalize(p);
    const total = c.dur, times = [0.1, 0.33, 0.62, 0.9].map((k) => k * total);
    const before = times.map((t) => sourceTime(c, t));
    ops.split(p, ids[0], total * 0.5); ops.normalize(p);
    expect(projectDuration(p)).toBeCloseTo(total, 1);
    times.forEach((t, i) => {
      const q = mainTrack(p).clips.find((x) => t >= x.start && t < clipEnd(x))!;
      expect(Math.abs(sourceTime(q, t) - before[i])).toBeLessThan(0.12);
    });
  };
  it('keeps the same frames at the same times', () => check(() => {}));
  it('works at 2x', () => check((c) => { c.speed = 2; c.dur = 5; }));
  it('works in reverse', () => check((c) => { c.reverse = true; }));
  it('works with a speed curve', () => {
    const { p, ids } = setup(1);
    ops.setSpeed(p, ids[0], 1, [[0, 1], [0.5, 4], [1, 0.5]]);
    const c = findClip(p, ids[0])!.clip;
    expect(sourceTime(c, c.start)).toBeCloseTo(0);
    expect(sourceTime(c, clipEnd(c))).toBeCloseTo(10);
    check((x) => { x.curve = c.curve; x.dur = c.dur; });
  });
  it('keeps keyframed values', () => {
    const { p, ids } = setup(1);
    const c = findClip(p, ids[0])!.clip;
    c.kf.x = [{ t: 0, v: 0, e: 'linear' }, { t: 10, v: 1, e: 'linear' }];
    const r = ops.split(p, ids[0], 4)!;
    const b = findClip(p, r)!.clip;
    expect(keyed(b, 'x', 0)).toBeCloseTo(0.4);
    expect(keyed(b, 'x', 3)).toBeCloseTo(0.7);
    expect(keyed(c, 'x', 2)).toBeCloseTo(0.2);
  });
});

describe('trim', () => {
  it('cannot go past the source', () => {
    const { p, ids } = setup(1);
    expect(ops.trim(p, ids[0], 'r', 5)).toBeCloseTo(0);
    ops.trim(p, ids[0], 'l', 3);
    const c = findClip(p, ids[0])!.clip;
    expect([c.in, c.span, c.dur]).toEqual([3, 7, 7]);
    ops.trim(p, ids[0], 'l', -99);
    expect(c.in).toBeCloseTo(0);
  });
  it('trims the right side of the source when reversed', () => {
    const { p, ids } = setup(1);
    const c = findClip(p, ids[0])!.clip; c.reverse = true;
    ops.trim(p, ids[0], 'l', 2);
    expect(c.in).toBeCloseTo(0); expect(c.span).toBeCloseTo(8);
  });
  it('stops at a neighbour on free tracks', () => {
    const p = newProject();
    const a = newClip('text', { start: 0, dur: 2 }), b = newClip('text', { start: 3, dur: 2 });
    ops.place(p, a); ops.place(p, b);
    expect(p.tracks.filter((t) => t.kind === 'text').length).toBe(1);
    expect(ops.trim(p, a.id, 'r', 5)).toBeCloseTo(1);
  });
});

it('opens a new track when there is no room', () => {
  const p = newProject();
  ops.place(p, newClip('text', { start: 0, dur: 2 })); ops.place(p, newClip('text', { start: 1, dur: 2 }));
  expect(p.tracks.filter((t) => t.kind === 'text').length).toBe(2);
});

it('freezes a frame in the middle', () => {
  const { p, ids } = setup(1);
  ops.freeze(p, ids[0], 4, 4); ops.normalize(p);
  expect(mainTrack(p).clips.map((c) => [c.start, c.dur, c.still])).toEqual([[0, 4, false], [4, 2, true], [6, 6, false]]);
});

it('removes silence', () => {
  const { p, ids } = setup(1);
  const peaks = new Uint8Array(500).map((_, i) => ((i > 50 && i < 150) || (i > 300 && i < 400) ? 200 : 0));
  const saved = ops.removeSilence(p, ids[0], peaks, 50); ops.normalize(p);
  expect(mainTrack(p).clips.length).toBe(2);
  expect(saved).toBeGreaterThan(5);
});

it('cuts to beats', () => {
  const { p } = setup(3);
  ops.cutToBeats(p, [0, 0.5, 1, 1.5, 2, 2.5, 3], 2); ops.normalize(p);
  expect(mainTrack(p).clips.map((c) => +clipEnd(c).toFixed(3))).toEqual([1, 2, 3]);
});

it('round-trips subtitles', () => {
  const r = ops.parseSrt('1\n00:00:01,500 --> 00:00:03,000\nHello\nthere\n\n2\n00:01:00,000 --> 00:01:02,250\nBye\n');
  expect(r).toEqual([{ start: 1.5, end: 3, text: 'Hello\nthere' }, { start: 60, end: 62.25, text: 'Bye' }]);
  const p = newProject();
  r.forEach((x) => ops.place(p, newClip('text', { start: x.start, dur: x.end - x.start, text: { text: x.text } as never })));
  expect(ops.parseSrt(ops.toSrt(p))).toEqual(r);
});

// A level that is too low makes the browser refuse the size, and the export window then left it out: 2K was never offered, and
// a recording of a tall phone screen could only be saved in 480p.
describe('levels of H.264', () => {
  const at = (w: number, h: number, short: number, fps: number) => level(...frameSize(w, h, short), fps);
  it('fit the usual sizes', () => { expect([720, 1080, 1440, 2160].map((s) => at(1080, 1920, s, 30))).toEqual(['1f', '28', '32', '33']); expect([720, 1080, 1440, 2160].map((s) => at(1080, 1920, s, 60))).toEqual(['20', '2a', '33', '34']); });
  it('fit tall and odd ones', () => { expect(at(1080, 2340, 1080, 30)).toBe('32'); expect(at(720, 1281, 720, 30)).toBe('20'); expect(at(720, 1281, 1080, 30)).toBe('2a'); });
});

it('halves of a clip with a speed curve on an overlay track meet exactly', () => {
  for (const at of [0.7, 1.9, 3.3]) for (const curve of [[[0, 1], [0.5, 4], [1, 1]], [[0, 0.4], [0.3, 3], [1, 0.8]]] as [number, number][][]) {
    const { p } = setup(1), id = ops.addAsset(p, asset('o', 9), 1, 'overlay'); ops.setSpeed(p, id, 1, curve); ops.normalize(p); const c = findClip(p, id)!.clip, end = clipEnd(c), b = findClip(p, ops.split(p, id, 1 + at)!)!.clip; ops.normalize(p);
    const a = findClip(p, id)!.clip; expect(Math.abs(clipEnd(a) - b.start)).toBeLessThan(1e-6); expect(clipEnd(b)).toBeCloseTo(end, 6); const x = structuredClone(a); retime(x); expect(Math.abs(x.dur - a.dur)).toBeLessThan(1e-3);
  }
});
