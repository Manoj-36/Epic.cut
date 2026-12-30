import { expect, test } from 'vitest';
import { DEFAULT_TEXT, type Asset, clipEnd, mainTrack, newClip, newProject, newTrack, projectDuration, sourceTime } from '../src/core/model.ts';
import { clipFromAsset, normalize } from '../src/core/ops.ts';
import { cutOut, fillersIn, pausesIn, saidIn } from '../src/core/transcript.ts';

const film = { id: 'v', name: 'v', kind: 'video', duration: 20, width: 100, height: 100, hasAudio: true } as unknown as Asset, tune = { ...film, id: 'm', name: 'm', kind: 'audio', duration: 60 } as Asset;
const make = () => {
  const p = newProject('t'); p.assets = [film, tune]; mainTrack(p).clips = [{ ...clipFromAsset(film), id: 'a', dur: 10, span: 10 }, { ...clipFromAsset(film), id: 'b', start: 10, in: 10, dur: 10, span: 10 }];
  const caps = newTrack('text'), over = newTrack('text'), music = newTrack('audio'); p.tracks.push(caps, over, music);
  const say = (id: string, start: number, ws: [string, number, number][]) => { const c = newClip('text', { id, start, dur: ws.at(-1)![2] - start }); c.caption = true; c.text = { ...DEFAULT_TEXT }; c.text.text = ws.map((w) => w[0]).join(' '); c.words = ws.map(([text, s, e]) => ({ text, start: s - start, end: e - start })); caps.clips.push(c); return c; };
  say('one', 1, [['Hello', 1, 1.4], ['um', 1.5, 1.8], ['everyone', 2, 2.6]]); say('two', 6, [['This', 6, 6.3], ['is', 6.4, 6.5], ['it', 6.6, 7]]); say('three', 12, [['Bye', 12, 12.5]]);
  const s = newClip('text', { id: 's', start: 5, dur: 6 }); s.kf = { x: [{ t: 0, v: 0, e: 'linear' }, { t: 5, v: 1, e: 'linear' }] } as never; over.clips.push(s);
  music.clips.push({ ...clipFromAsset(tune), id: 'mu', dur: 20, span: 20 }); normalize(p); return p;
};
const find = (p: ReturnType<typeof make>, id: string) => p.tracks.flatMap((t) => t.clips).find((c) => c.id === id);

test('a stretch goes out of the video and everything after it moves up', () => {
  const p = make(), gone = cutOut(p, [[5.9, 7.1]]); normalize(p); expect(gone).toBeCloseTo(1.2); expect(projectDuration(p)).toBeCloseTo(18.8);
  const m = mainTrack(p).clips; expect(m.map((c) => [+c.start.toFixed(3), +c.in.toFixed(3), +c.span.toFixed(3)])).toEqual([[0, 0, 5.9], [5.9, 7.1, 2.9], [8.8, 10, 10]]);
  expect(find(p, 'two')).toBeUndefined(); expect(find(p, 'three')!.start).toBeCloseTo(10.8); const s = find(p, 's')!; expect([s.start, +s.dur.toFixed(3)]).toEqual([5, 4.8]); expect((s.kf.x as { t: number }[])[1].t).toBeCloseTo(3.8);
  const mu = find(p, 'mu')!; expect([mu.in, +clipEnd(mu).toFixed(3)]).toEqual([0, 18.8]); // the music plays on without a jump and ends with the video
});
test('one word leaves its line and the rest keep their moments in the film', () => {
  const p = make(), was = saidIn(p.tracks[1].clips), f = fillersIn(was); expect(f.length).toBe(1); expect(f[0][0]).toBeGreaterThan(1.4); expect(f[0][1]).toBeLessThan(2);
  const src = (q: typeof p, t: number) => { const c = mainTrack(q).clips.find((x) => t >= x.start && t < clipEnd(x))!; return sourceTime(c, t); };
  cutOut(p, f); normalize(p); const now = saidIn(p.tracks.find((t) => t.clips.some((c) => c.id === 'one'))!.clips); expect(find(p, 'one')!.text!.text).toBe('Hello everyone');
  for (const w of now) expect(src(p, w.start + 0.01)).toBeCloseTo(was.find((x) => x.text === w.text)!.start + 0.01, 2);
});
test('pauses are the gaps between words, a breath left on both sides', () => {
  const p = make(), ws = saidIn(p.tracks[1].clips), r = pausesIn(ws, 0.5); expect(r.map((x) => x.map((y) => +y.toFixed(2)))).toEqual([[2.68, 5.92], [7.08, 11.92]]); expect(pausesIn(ws, 4)).toHaveLength(1); expect(pausesIn(ws, 0.5, () => null)).toEqual([]);
  cutOut(p, r); normalize(p); expect(projectDuration(p)).toBeCloseTo(20 - 3.24 - 4.84); const m = mainTrack(p).clips; for (let i = 1; i < m.length; i++) expect(m[i].start).toBeCloseTo(clipEnd(m[i - 1]));
});
test('a voice on its own track over a silent picture is cut with it, one that is locked is not', () => {
  const p = make(); p.assets[0].hasAudio = false; cutOut(p, [[5, 6]]); normalize(p); const t = p.tracks.find((k) => k.kind === 'audio')!; expect(t.clips.length).toBe(2); expect(t.clips[1].in).toBeCloseTo(6); expect(t.clips[1].start).toBeCloseTo(5);
  const q = make(); q.tracks.find((k) => k.kind === 'audio')!.locked = true; cutOut(q, [[5, 6]]); expect(clipEnd(find(q, 'mu')!)).toBeCloseTo(20);
});
test('stretches at the very start and end, and many at once', () => {
  const p = make(); cutOut(p, [[-1, 1], [19, 30], [3, 4], [3.5, 5]]); normalize(p); expect(projectDuration(p)).toBeCloseTo(16); expect(mainTrack(p).clips[0].in).toBeCloseTo(1); expect(p.tracks.every((t) => t.clips.every((c) => c.start >= -1e-9 && c.dur > 0))).toBe(true);
});
