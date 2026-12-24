// Podcast mode without a screen: the measure of docs/podcast-mode.md on a few made-up recordings, and the project that comes out.
import { describe, expect, it } from 'vitest';
import { type Asset, clipEnd, mainTrack, newProject, sourceTime } from '../src/core/model.ts';
import { remove } from '../src/core/ops.ts';
import { relink } from '../src/core/link.ts';
import { twin } from '../src/core/model.ts';
import { withGroups } from '../src/core/groups.ts';
import { anglesFor, setAngle } from '../src/core/podcast/angles.ts';
import { buildPodcast } from '../src/core/podcast/build.ts';
import { type Source, cutOf, hear } from '../src/core/podcast/index.ts';
import { topicsOf } from '../src/core/podcast/plan.ts';
import { understand } from '../src/core/podcast/roles.ts';
import { RATE, lineUp } from '../src/core/podcast/sync.ts';
import { devices, loudness, script } from './podcast/made.ts';
import { go } from './podcast/run.ts';

const kind = (n: string) => (/\.(wav|mp3|m4a)$/i.test(n) ? 'audio' as const : /\.(png|jpg)$/i.test(n) ? 'image' as const : 'video' as const);
const read = (...names: string[]) => understand(names.map((n) => ({ id: n, name: n, kind: kind(n) }))).map((r) => `${r.role}${r.who ? ` ${r.who}` : ''}`);

describe('what the files are', () => {
  it('names people, cameras, microphones and what lies on top', () => {
    expect(read('cam1.mp4', 'cam2.mp4', 'cam3.mp4', 'mic-asha.wav', 'mic-ravi.wav', 'overlay-logo.png', 'music.mp3')).toEqual(['camera Asha', 'camera Ravi', 'wide', 'mic Asha', 'mic Ravi', 'overlay', 'music']);
    expect(read('cam-host.mp4', 'cam-guest.mp4', 'host-mic.wav', 'guest-mic.wav', 'wide.mov')).toEqual(['camera Host', 'camera Guest', 'mic Host', 'mic Guest', 'wide']);
    expect(read('cam ಆಶಾ.mp4', 'mic ಆಶಾ.wav')).toEqual(['camera ಆಶಾ', 'mic ಆಶಾ']);
  });
  it('keeps the parts of one camera together', () => { const r = understand(['Cam1_001.MP4', 'Cam1_002.MP4', 'Cam2_001.MP4'].map((n) => ({ id: n, name: n, kind: 'video' as const }))); expect(r[0].source).toBe(r[1].source); expect(r[2].source).not.toBe(r[0].source); });
});

describe('the score of the folder edit', () => {
  for (const [name, seed, o] of [['two people', 202, {}], ['three people', 203, {}], ['real samples', 204, { real: true }], ['cameras only', 210, { mics: false }], ['with captions', 206, { text: true }]] as const)
    it(name, async () => {
      const { line, score: q } = await go(seed, o);
      expect(line.flatMap((l) => l.off).filter((x) => x <= 20).length / line.length / 3).toBeGreaterThanOrEqual(0.9);
      expect(Math.abs(q.start)).toBeLessThan(2); expect(q.silences).toBeGreaterThan(0.9); expect(q.person).toBeGreaterThan(0.9); expect(q.shots).toBe(1); expect(Math.abs(q.length)).toBeLessThan(0.05); expect(q.sentences).toBeGreaterThan(0.9);
    }, 60000);
});

it('shows everyone when the cameras hear all people alike, and says so', async () => { const { ready, score: q } = await go(205, { mics: false }); expect(ready.talk.sure).toBeLessThan(0.25); expect(q.wide).toBeGreaterThan(0.6); expect(q.shots).toBe(1); });

describe('odd recordings', () => {
  const s = script(301, 6, 2), ds = devices(s, 301), hs = ds.map((d) => ({ id: d.name, dur: d.dur, peaks: loudness(s, d, 301) }));
  it('does not place a file from another day or one without sound', async () => {
    const o = script(302, 5, 2), d = devices(o, 302)[0]; const ps = await lineUp([...hs, { id: 'other', dur: d.dur, peaks: loudness(o, d, 302) }, { id: 'mute', dur: 300, peaks: new Uint8Array(300 * RATE) }]);
    expect(ps.map((p) => p.sure > 0)).toEqual([...hs.map(() => true), false, false]);
  });
  it('places the parts of a camera that stopped in between', async () => {
    const cam = hs[2], cut = Math.floor(cam.peaks.length * 0.4), parts = [cam.peaks.slice(0, cut), cam.peaks.slice(cut + 500)], ps = await lineUp([hs[0], { id: 'a', dur: cut / RATE, peaks: parts[0] }, { id: 'b', dur: parts[1].length / RATE, peaks: parts[1] }], { first: hs[0].id });
    expect(ps[2].at - ps[1].at).toBeCloseTo((cut + 500) / RATE, 1); expect(ps[2].sure).toBeGreaterThan(0);
  });
  it('can be stopped', async () => { await expect(lineUp(hs, { stop: () => { throw new Error('stopped'); } })).rejects.toThrow('stopped'); });
  it('says so when nothing has sound', async () => { await expect(hear([{ id: 'x', role: 'camera', who: 'A', source: 'x', dur: 10, peaks: null }])).rejects.toThrow('sound'); });
  it('works with one camera and with none', async () => {
    const all = (n: number[]): Source[] => n.map((i) => ({ id: hs[i].id, dur: hs[i].dur, peaks: hs[i].peaks, role: hs[i].id.startsWith('mic') ? 'mic' : 'camera', who: 'A', source: hs[i].id }));
    for (const n of [[2], [0], [0, 2]]) { const a = all(n), r = await hear(a), c = cutOf(a, r, {}); expect(c.keep.length).toBeGreaterThan(3); expect(c.shots.length > 0).toBe(n.includes(2)); }
  });
});

describe('the project', async () => {
  const { all, ready, cut, ds } = await go(207, {}), asset = (i: number): Asset => ({ id: all[i].id, kind: all[i].role === 'mic' ? 'audio' : 'video', name: ds[i].name, size: 1, duration: all[i].dur, width: 1920, height: 1080, rotation: 0, fps: 30, hasAudio: true, codec: '' });
  const p = newProject('Podcast', '16:9'); p.assets = all.map((_, i) => asset(i)); buildPodcast(p, all.map((s, i) => ({ asset: p.assets[i], role: s.role, who: s.who, source: s.source, line: ready.placed.get(s.id)! })), cut, ready.talk);
  /** The largest distance, in ms, between what is seen and what is heard. */
  const apart = (q: typeof p) => { let m = 0; for (const c of mainTrack(q).clips) { const g = q.angles!.find((x) => x.assetId === c.assetId)!, t = c.start + c.dur / 2, now = g.at + sourceTime(c, t) * g.k; for (const tr of q.tracks) if (tr.kind === 'audio') for (const a of tr.clips) if (a.start <= t && clipEnd(a) > t) { const l = ready.placed.get(a.assetId!)!; m = Math.max(m, Math.abs(l.at + sourceTime(a, t) * l.k - now) * 1000); } } return m; };
  it('has picture and sound of the same moment everywhere', () => { expect(mainTrack(p).clips.length).toBeGreaterThan(5); expect(apart(p)).toBeLessThan(3); for (const c of p.tracks.flatMap((t) => t.clips)) { const a = p.assets.find((x) => x.id === c.assetId)!; expect(c.in).toBeGreaterThanOrEqual(0); expect(c.in + c.span).toBeLessThanOrEqual(a.duration + 1e-6); } });
  it('stays in time when a moment is taken out', () => { const q = twin(p), id = mainTrack(q).clips[3].id; remove(q, withGroups(q, [id])); relink(p, p, q); expect(mainTrack(q).clips.length).toBe(mainTrack(p).clips.length - 1); expect(apart(q)).toBeLessThan(3); });
  it('shows another camera in time', () => {
    const q = twin(p), c = mainTrack(q).clips[2], list = anglesFor(q, c), other = list.find((x) => !x.now)!; expect(list.length).toBe(new Set(p.angles!.map((a) => a.source)).size);
    expect(setAngle(q, c.id, other.angle.source)).toBe(true); expect(c.assetId).toBe(other.angle.assetId); relink(p, p, q); expect(apart(q)).toBeLessThan(3);
  });
});

it('finds topics and leaves out whole ones', async () => {
  const { script: s, cut } = await go(208, { text: true, minutes: 14, people: 2 }), real = new Set(s.sentences.map((x) => x.topic)).size; expect(cut.topics.length).toBeGreaterThan(real * 0.5); expect(cut.topics.length).toBeLessThan(real * 2 + 1); expect(cut.topics.some((t) => !t.on)).toBe(true);
  expect(topicsOf([])).toEqual([]);
});

it('takes five hours of four devices in a few seconds and little memory', async () => {
  const s = script(209, 300, 2), all: Source[] = devices(s, 209).slice(0, 4).map((d, i) => ({ id: d.name, dur: d.dur, peaks: loudness(s, d, 209), role: i < 2 ? 'mic' : 'camera', who: 'AB'[i % 2], source: d.name }));
  const a = performance.now(), r = await hear(all), c = cutOf(all, r, { length: 3000 }), ms = performance.now() - a; expect(ms).toBeLessThan(20000); expect(Math.abs(c.length / 3000 - 1)).toBeLessThan(0.05); expect(c.shots.length).toBeLessThan(1500);
}, 90000);
