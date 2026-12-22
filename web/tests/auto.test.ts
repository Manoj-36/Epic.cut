import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/ui/store.ts', () => ({ get: () => ({}), edit: () => {}, player: {} }));
import { bestMoments, calmPath, colourFor, reelTimes, reframeClip, snapCuts, timelineBeats } from '../src/ui/panels/fx/auto.ts';
import { type Asset, keyed, newClip, mainTrack, newProject, newTrack } from '../src/core/model.ts';

const flat = (r: number, g: number, b: number) => { const o: number[] = []; for (let i = 0; i < 400; i++) { const k = 0.3 + (i / 400) * 1.2; o.push(r * k, g * k, b * k, 255); } return o; };
describe('auto tools', () => {
  it('cools warm light, warms cold light, lifts dark pictures', () => {
    expect(colourFor(flat(150, 120, 90)).temp!).toBeLessThan(-0.1); expect(colourFor(flat(95, 120, 150)).temp!).toBeGreaterThan(0.1);
    expect(colourFor(flat(60, 60, 60)).exposure!).toBeGreaterThan(0.05); expect(Math.abs(colourFor(flat(128, 128, 128)).temp!)).toBeLessThan(0.02);
  });
  it('puts reel cuts on the beats and stops at the length asked for', () => { const beats = Array.from({ length: 80 }, (_, i) => 1 + i * 0.5), t = reelTimes(beats, 120, 15); expect(t[0]).toBe(0); for (const x of t) expect((x * 2) % 1).toBeCloseTo(0); expect(t[t.length - 1]).toBeGreaterThan(13); expect(t[t.length - 1]).toBeLessThanOrEqual(17); expect(reelTimes([], 0, 10).length).toBeGreaterThan(5); });
  it('prefers sharp moments with people and keeps them apart', () => {
    const t = Array.from({ length: 20 }, (_, i) => i * 0.5), s = { t, sharp: t.map((x) => (x > 4 && x < 6 ? 1 : 0.3)), motion: t.map(() => 0.1), luma: t.map(() => 0.5), people: t.map((x) => (x > 4 && x < 6 ? 0.4 : 0)), cx: t, cy: t }, m = bestMoments([s], [10], 1.5);
    expect(m[0].at).toBeGreaterThan(4); expect(m[0].at).toBeLessThan(6); for (const a of m) for (const b of m) if (a !== b) expect(Math.abs(a.at - b.at)).toBeGreaterThanOrEqual(1.5);
  });
  it('follows a person and never shows past the edge', () => {
    const c = newClip('video', { assetId: 'a', dur: 8, span: 8 }), a = { id: 'a', width: 1920, height: 1080, duration: 8 } as Asset, t = Array.from({ length: 17 }, (_, i) => i * 0.5), of = (v: number) => t.map(() => v);
    expect(reframeClip(c, a, { t, sharp: of(1), motion: of(1), luma: of(0.5), people: of(0.2), cx: t.map((x) => 0.1 + x * 0.1), cy: of(0.5) }, 1080, 1920)).toBe(true);
    const room = ((1920 * (1920 / 1080)) / 1080 - 1) / 2; for (const x of [0, 2, 4, 6, 8]) expect(Math.abs(keyed(c, 'x', x))).toBeLessThanOrEqual(room + 1e-6); expect(keyed(c, 'x', 0.2)).toBeGreaterThan(0.5); expect(keyed(c, 'x', 7.8)).toBeLessThan(-0.5);
    expect(calmPath([0, 1, 2], [0.5, 0.505, 0.5]).length).toBe(1);
  });
  it('moves each cut to its nearest beat, within the file', () => { const p = newProject(); p.assets = [{ id: 'a', duration: 10 } as Asset]; mainTrack(p).clips = [4.2, 2.9, 3].map((d) => newClip('video', { assetId: 'a', dur: d, span: d })); snapCuts(p, Array.from({ length: 40 }, (_, i) => i * 0.5), 2); expect(mainTrack(p).clips.map((c) => c.dur)).toEqual([4, 3, 3]); });
  it('maps the beats of a song to the timeline', () => { const p = newProject(), k = newTrack('audio'); k.clips.push(newClip('audio', { assetId: 'm', start: 2, in: 1, span: 4, dur: 4 })); p.tracks.push(k); expect(timelineBeats(p, { m: { peaks: new Uint8Array(1), bpm: 60, beats: [0, 1, 2, 3, 4, 5, 6] } })).toEqual([2, 3, 4, 5, 6]); });
});
