// Podcast mode without a screen: the measure of docs/podcast-mode.md on a few made-up recordings, and the project that comes out.
import { addStretch } from '../src/core/podcast/live.ts';
import { liveOf } from './podcast/live-run.ts';
import { switchOf } from './podcast/switch-run.ts';
import { dice } from './podcast/made.ts';
import { EAR, First } from '../src/core/podcast/first.ts';
import { Switcher } from '../src/core/podcast/switch.ts';
import { shotsOf } from '../src/core/podcast/plan.ts';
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
import { introOf } from './podcast/intro-run.ts';
import { dropIntro, introInFront, introNow, pickIntro } from '../src/core/podcast/intro.ts';
import { lag, together } from '../src/core/podcast/fine.ts';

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
  it('does not go dark for a moment where the cameras stopped before the microphones', () => {
    const q = newProject('Podcast', '16:9'), last = cut.shots[cut.shots.length - 1]; q.assets = p.assets; buildPodcast(q, all.map((x, i) => ({ asset: q.assets[i], role: x.role, who: x.who, source: x.source, line: ready.placed.get(x.id)! })), { ...cut, shots: [...cut.shots, { cam: '', a: last.b, b: last.b + 0.06 }] }, ready.talk);
    expect(mainTrack(q).clips.length).toBe(cut.shots.length); expect(mainTrack(q).clips.every((c) => c.kind === 'video')).toBe(true);
  });
  it('stays in time when a moment is taken out', () => { const q = twin(p), id = mainTrack(q).clips[3].id; remove(q, withGroups(q, [id])); relink(p, p, q); expect(mainTrack(q).clips.length).toBe(mainTrack(p).clips.length - 1); expect(apart(q)).toBeLessThan(3); });
  it('shows another camera in time', () => {
    const q = twin(p), c = mainTrack(q).clips[2], list = anglesFor(q, c), other = list.find((x) => !x.now)!; expect(list.length).toBe(new Set(p.angles!.map((a) => a.source)).size);
    expect(setAngle(q, c.id, other.angle.source)).toBe(true); expect(c.assetId).toBe(other.angle.assetId); relink(p, p, q); expect(apart(q)).toBeLessThan(3);
  });
});

describe('clocks by the sound itself', () => {
  it('are right to a few ms an hour in a hard room', async () => { const { line } = await go(204, { hard: true, minutes: 3, people: 2, wide: false }); expect(Math.max(...line.map((l) => l.drift))).toBeLessThan(20); expect(Math.max(...line.flatMap((l) => l.off))).toBeLessThan(15); }, 120000);
  it('stay as they were when the sound cannot be read', async () => { const s = script(301, 5, 2), ds = devices(s, 301).slice(0, 2), all: Source[] = ds.map((d) => ({ id: d.name, dur: d.dur, peaks: loudness(s, d, 301), role: 'mic', who: d.name, source: d.name })); const a = await hear(all), b = await hear(all, { read: async () => null }); expect([...b.placed.values()]).toEqual([...a.placed.values()]); });
  it('tells a delay between two sounds, and nothing from silence', () => { let v = 7; const r = () => (v = (v * 16807) % 2147483647) / 2147483647 - 0.5, x = Float32Array.from({ length: 33000 }, r); expect(lag(x.subarray(100), x.subarray(60))!.by * 16000).toBeCloseTo(-40, 1); expect(lag(new Float32Array(9), x)).toBeNull(); });
  it('is not misled by people who sit at different places', () => { const ps = Array.from({ length: 40 }, (_, i) => ({ x: i * 6, y: (i % 3 ? 0.004 : -0.003) + i * 6 * 3e-5, w: 1 })), r = together(ps, 1.5e-4)!; expect(r.q).toBeCloseTo(3e-5, 7); expect(r.p).toBeCloseTo(0.0005, 5); });
});

describe('the intro', async () => {
  const r = await introOf(212, { minutes: 16, wish: 700, intro: 45 }), len = (p: typeof r.edit) => clipEnd(mainTrack(p).clips.at(-1)!);
  it('has the wished length, whole sentences, nothing twice, picture and sound together', () => { expect(Math.abs(r.length)).toBeLessThan(0.1); expect(r.whole).toBeGreaterThan(0.85); expect(r.clean).toBeGreaterThan(0.9); expect(r.once).toBeGreaterThan(0.9999); expect(r.heard).toBe(1); expect(r.apart).toBeLessThan(25); });
  it('goes in front and moves everything else', () => { const n = introNow(r.front); expect(n).toBeGreaterThan(38); expect(len(r.front)).toBeCloseTo(len(r.edit) + n, 2); expect(introNow(r.edit)).toBe(0); });
  it('takes the place of an earlier one', () => { const p = twin(r.front); introInFront(p, r.moments.slice(0, 2)); expect(len(p)).toBeCloseTo(len(r.edit) + introNow(p), 2); dropIntro(p); expect(len(p)).toBeCloseTo(len(r.edit), 2); expect(p.tracks.map((t) => t.clips.length)).toEqual(r.edit.tracks.map((t) => t.clips.length)); });
  it('is a project of its own with only its clips', () => { expect(r.alone.id).not.toBe(r.edit.id); expect(len(r.alone)).toBeCloseTo(introNow(r.front), 2); expect(r.alone.tracks.some((t) => t.kind === 'text')).toBe(true); });
  it('finds nothing in next to nothing', () => { expect(pickIntro({ talk: { people: ['a'], from: 0, to: 4, turns: [], pauses: [], claps: [], loud: new Uint8Array(200), sure: 0 }, edges: [], dur: 4, asks: [] })).toEqual([]); });
});

describe('live, stretch by stretch', async () => {
  const r = await liveOf(721, { minutes: 17, people: 2 });
  it('loses nothing and has nothing twice where stretches meet', () => { expect(r.joins).toBeGreaterThan(1); expect(r.lost).toBeGreaterThan(0.99); expect(r.once).toBeGreaterThan(0.9999); expect(r.whole).toBeGreaterThan(0.95); });
  it('is as good as the edit of the whole', () => { expect(r.score.person).toBeGreaterThan(r.one!.person - 0.03); expect(r.score.silences).toBeGreaterThan(r.one!.silences - 0.03); expect(r.score.sentences).toBeGreaterThan(r.one!.sentences - 0.03); expect(r.score.shots).toBe(1); });
  it('keeps every file in its place', () => { expect(r.offs.filter((x) => x <= 20).length / r.offs.length).toBeGreaterThan(0.95); });
  it('puts the stretches behind each other on the same tracks', () => {
    const p = newProject('x', '16:9'), file = (id: string, kind: 'video' | 'audio'): Asset => ({ id, kind, name: id, size: 1, duration: 100, width: 1920, height: 1080, rotation: 0, fps: 30, hasAudio: kind === 'audio', codec: '' }), tracks = new Map<string, string>();
    p.assets = [file('c1', 'video'), file('m1', 'audio'), file('c2', 'video'), file('m2', 'audio')]; const parts = p.assets.map((asset, i) => ({ asset, role: i % 2 ? ('mic' as const) : ('camera' as const), who: 'A', source: i % 2 ? 'mic:1' : 'camera:0', line: { at: i < 2 ? 0 : 97, k: 1 } })), talk = { people: ['A'], from: 0, to: 200, turns: [], pauses: [], claps: [], loud: new Uint8Array(0), sure: 0 }, cut = (cam: string, a: number, b: number) => ({ from: a, to: b, keep: [[a, b]] as [number, number][], shots: [{ cam, a, b }], topics: [], length: b - a });
    addStretch(p, parts.slice(0, 2), cut('c1', 5, 90), talk, tracks); addStretch(p, parts, cut('c2', 98, 150), talk, tracks); const m = mainTrack(p).clips; expect(m.length).toBe(2); expect(m[1].start).toBeCloseTo(85, 6); expect(m[1].in).toBeCloseTo(1, 6); expect(p.tracks.filter((t) => t.kind === 'audio').length).toBe(1); expect(p.angles!.length).toBe(2);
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

describe('the camera while it records', () => {
  const r = switchOf(105, { minutes: 5, people: 3 });
  it('shows whoever talks', () => { expect(r.person).toBeGreaterThan(0.95); expect(r.inTime / r.want).toBeGreaterThanOrEqual(0.9); });
  it('has no short shot', () => { expect(r.short).toBe(0); expect(r.log.length).toBeGreaterThan(5); });
  const eyes = [{ source: 'a', who: 'A', wide: false }, { source: 'b', who: 'B', wide: false }, { source: 'w', who: '', wide: true }];
  /** A and B take turns of five seconds, each louder in the own microphone. */
  const say = (s: Switcher, from: number, to: number) => { for (let i = Math.round(from * 10); i < to * 10; i++) { const a = Math.floor(i / 50) % 2 === 0, still = i % 50 < 4; for (const w of [0, 1]) s.hear(w, i / 10, Array.from({ length: 5 }, (_, k) => (still ? 2 : (w === 0) === a ? 90 + 40 * (k % 2) : 14 + 6 * (k % 2)))); s.step(); } };
  it('stays with a camera chosen by hand until it is handed back', () => {
    const s = new Switcher(['A', 'B'], eyes); say(s, 0, 30); expect(s.log.length).toBeGreaterThan(3); s.take('w'); const at = s.shown; say(s, 30, 50); expect(s.log.at(-1)).toEqual({ t: at, source: 'w', hand: true }); s.take(null); say(s, 50, 60); expect(s.log.at(-1)!.source).not.toBe('w'); expect(s.log.at(-1)!.hand).toBeUndefined();
  });
  it('goes on when a camera or a microphone is unplugged', () => {
    const s = new Switcher(['A', 'B'], eyes); say(s, 0, 21); s.lose(s.log.at(-1)!.source); expect(s.log.at(-1)!.source).toBe('w'); for (let i = 210; i < 300; i++) { s.hear(0, i / 10, [90, 120, 90, 120, 90]); s.step(); } expect(s.shown).toBeGreaterThan(27);
  });
  it('finds the camera of any second', () => { const s = new Switcher([], eyes); s.log = [{ t: 0, source: 'w' }, { t: 4, source: 'a' }, { t: 9, source: 'b' }]; expect([0, 3.9, 4, 8, 9, 50].map((t) => s.on(t))).toEqual(['w', 'w', 'a', 'a', 'b', 'b']); });
  it('is cut the same way in the project, a short choice by hand too', () => {
    const k = { people: ['A', 'B'], from: 0, to: 30, turns: [{ who: 0, a: 0, b: 30 }], pauses: [], claps: [], loud: new Uint8Array(1500), sure: 1 }, cams = eyes.map((e, i) => ({ id: e.source, who: e.wide ? -1 : i, has: [[0, 30]] as [number, number][] }));
    expect(shotsOf(k, [[0, 30]], cams, [{ t: 0, cams: ['w'] }, { t: 10, cams: ['b'], hand: true }, { t: 11, cams: ['a'] }])).toEqual([{ cam: 'w', a: 0, b: 10 }, { cam: 'b', a: 10, b: 11 }, { cam: 'a', a: 11, b: 30 }]);
  });
});

describe('who hears a voice first', () => {
  it('tells two people apart although both microphones are equally loud and their clocks part', () => {
    const f = new First(2), r = dice(7), voice = Array.from({ length: 2 }, () => Float32Array.from({ length: EAR * 41 }, () => r() * 2 - 1)), who = (t: number) => Math.floor(t / 4) % 2;
    // The own voice comes after 1 ms, the other one after 6 ms; the second microphone began 20 ms later and runs a little fast.
    for (let i = 0; i < 400; i++) for (const m of [0, 1]) f.hear(m, i / 10, Float32Array.from({ length: EAR / 10 }, (_, k) => { const n = i * (EAR / 10) + k, t = (n / EAR) * (m ? 1.00004 : 1) + (m ? 0.02 : 0), w = who(t); return 0.2 * (voice[w][Math.max(0, Math.round((t - (w === m ? 0.001 : 0.006)) * EAR))] ?? 0) + 0.02 * (r() - 0.5); }));
    expect(f.learn()).toBeGreaterThan(0.8); let good = 0, all = 0; for (let t = 1; t < 39; t += 0.1) { if (t % 4 < 0.4 || t % 4 > 3.6) continue; all++; if (f.tell(0, 1, t) === (who(t) ? -1 : 1)) good++; } expect(good / all).toBeGreaterThan(0.95);
  });
  it('says nothing while only one has spoken', () => { const f = new First(2), r = dice(3), v = Float32Array.from({ length: EAR * 20 }, () => r() - 0.5); for (let i = 0; i < 150; i++) for (const m of [0, 1]) f.hear(m, i / 10, v.slice(i * 800 + (m ? 30 : 0), i * 800 + 800 + (m ? 30 : 0))); expect(f.learn()).toBe(0); expect(f.tell(0, 1, 5)).toBe(0); });
});
