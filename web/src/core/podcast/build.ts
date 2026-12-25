// Makes an ordinary project of the plan: one clip for each shot, with the sound of the microphones under it, cut at the
// same places and grouped with it. So a moment can be moved, shortened or taken out in one go, and everything stays in time.
import { type Asset, type Clip, type Project, clipEnd, mainTrack, newClip, newTrack, uid } from '../model.ts';
import { normalize } from '../ops.ts';
import type { Role } from './roles.ts';
import type { Line } from './sync.ts';
import type { Cut } from './plan.ts';
import type { Talk } from './talk.ts';

export interface Part { asset: Asset; role: Role; who: string; source: string; line: Line }
const SOFT = 0.25; // microphones of those who listen, so that the room does not come and go
const NAME = 5; // seconds a name card stays

export const buildPodcast = (p: Project, parts: Part[], cut: Cut, talk: Talk): void => {
  const main = mainTrack(p), cams = parts.filter((x) => x.role === 'camera' || x.role === 'wide'), mics = parts.filter((x) => x.role === 'mic'), sounds = mics.length ? mics : bestSound(cams);
  const tracks = new Map<string, Clip[]>(); main.clips = []; p.tracks = [main]; let t = 0;
  const inside = (x: Part, a: number, b: number): [number, number] | null => { const s = Math.max(a, x.line.at), e = Math.min(b, x.line.at + x.asset.duration * x.line.k); return e - s > 0.02 ? [s, e] : null; };
  for (const s of cut.shots.length ? cut.shots : cut.keep.map(([a, b]) => ({ cam: '', a, b }))) {
    const cam = cams.find((x) => x.asset.id === s.cam), dur = s.b - s.a, group = uid('g');
    if (!cam && cams.length && dur < 0.25) continue; // the cameras stop a moment before the microphones: no dark blink for that
    main.clips.push(cam ? newClip('video', { assetId: cam.asset.id, start: t, dur, span: dur, in: Math.max(0, Math.min(cam.asset.duration - dur, (s.a - cam.line.at) / cam.line.k)), muted: true, fit: 'cover', group }) : newClip('image', { solid: '#101114', start: t, dur, group }));
    const speak = new Set(talk.turns.filter((x) => x.b > s.a && x.a < s.b && (x.both || Math.min(x.b, s.b) - Math.max(x.a, s.a) > 0.3)).flatMap((x) => (x.both ? talk.people : [talk.people[x.who]])));
    for (const m of sounds) {
      const r = inside(m, s.a, s.b); if (!r) continue; const d = r[1] - r[0], list = tracks.get(m.source) ?? []; tracks.set(m.source, list);
      list.push(newClip('audio', { assetId: m.asset.id, start: t + r[0] - s.a, dur: d, span: d, in: Math.max(0, (r[0] - m.line.at) / m.line.k), group, volume: talk.sure < 0.25 || sounds.length < 2 || !m.who || speak.has(m.who) ? 1 : SOFT }));
    }
    t += dur;
  }
  for (const clips of tracks.values()) { const n = newTrack('audio'); n.clips = clips; p.tracks.push(n); }
  // Pictures that lie on top: a logo stays in the corner, a name comes up when that person is first seen talking.
  const over = newTrack('overlay'), names = newTrack('overlay');
  for (const x of parts) {
    if (x.role !== 'overlay' || x.asset.kind === 'audio') continue;
    if (/logo|watermark/i.test(x.asset.name)) { over.clips.push(newClip(x.asset.kind, { assetId: x.asset.id, start: 0, dur: x.asset.kind === 'image' ? t : Math.min(t, x.asset.duration), span: x.asset.kind === 'image' ? 0 : Math.min(t, x.asset.duration), scale: 0.16, x: 0.4, y: -0.38, muted: true })); continue; }
    if (!x.who) continue;
    const seen = main.clips.find((c) => c.dur > 3 && cams.some((q) => q.asset.id === c.assetId && q.who === x.who) && !names.clips.some((n) => n.start < c.start + NAME && clipEnd(n) > c.start)); if (!seen) continue;
    const dur = Math.min(NAME, seen.dur - 0.4, x.asset.kind === 'image' ? NAME : x.asset.duration); names.clips.push(newClip(x.asset.kind, { assetId: x.asset.id, start: seen.start + 0.4, dur, span: x.asset.kind === 'image' ? 0 : dur, scale: 0.4, x: -0.24, y: 0.3, animIn: 'fade', animOut: 'fade' }));
  }
  if (names.clips.length) p.tracks.push(names); if (over.clips.length) p.tracks.push(over);
  const song = parts.find((x) => x.role === 'music'); if (song) { const dur = Math.min(t, song.asset.duration), n = newTrack('audio'); n.clips = [newClip('audio', { assetId: song.asset.id, dur, span: dur, volume: 0.08, fadeIn: 1, fadeOut: Math.min(3, dur / 4) })]; p.tracks.push(n); }
  p.angles = cams.map((x) => ({ assetId: x.asset.id, source: x.source, name: x.role === 'wide' ? 'Everyone' : x.who || x.asset.name, at: x.line.at, k: x.line.k, dur: x.asset.duration }));
  normalize(p);
};
/** Without microphones: the camera whose sound runs longest, all its files. */
const bestSound = (cams: Part[]): Part[] => { const by = new Map<string, number>(); for (const c of cams) if (c.asset.hasAudio) by.set(c.source, (by.get(c.source) ?? 0) + c.asset.duration + (c.role === 'wide' ? 1e-3 : 0)); const top = [...by].sort((a, b) => b[1] - a[1])[0]?.[0]; return cams.filter((c) => c.source === top && c.asset.hasAudio); };
