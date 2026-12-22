// Turns music down while somebody speaks. The result is ordinary volume keyframes, so it can be seen and changed by
// hand afterwards, and preview and export need to know nothing about it.
import { type Clip, type Key, type Project, clamp, clipEnd, findClip, timelineTime } from './model.ts';

/** Loudness readings of the files, 50 a second, 0..255. */
export type Peaks = (asset: string) => ArrayLike<number> | undefined;
const RATE = 50;

const heard = (c: Clip) => (c.kind === 'video' || c.kind === 'audio') && !c.muted && !c.off && !c.still && c.volume > 0.02;
/** Other clips that can be heard at the same time as this one. */
export const voices = (p: Project, id: string): Clip[] => {
  const me = findClip(p, id)?.clip; if (!me) return [];
  return p.tracks.flatMap((t) => (t.muted ? [] : t.clips.filter((c) => c.id !== id && heard(c) && c.start < clipEnd(me) && clipEnd(c) > me.start)));
};

/** Joins stretches that lie closer together than `gap` and drops the very short ones. */
const join = (xs: [number, number][], gap: number, min: number) => {
  const out: [number, number][] = [];
  for (const [a, b] of xs.sort((x, y) => x[0] - y[0])) { const l = out.at(-1); if (l && a - l[1] < gap) l[1] = Math.max(l[1], b); else out.push([a, b]); }
  return out.filter(([a, b]) => b - a >= min);
};
/** Timeline stretches in which somebody speaks: where the captions are, or, without captions, where other clips are loud. */
export const speech = (p: Project, id: string, peaks: Peaks, threshold = 0.08): [number, number][] => {
  const words = p.tracks.flatMap((t) => (t.hidden ? [] : t.clips.filter((c) => c.caption && !c.off).map((c): [number, number] => [c.start, clipEnd(c)])));
  if (words.length) return join(words, 0.8, 0.1);
  const out: [number, number][] = [];
  for (const c of voices(p, id)) {
    const v = peaks(c.assetId!); if (!v?.length) continue;
    const a = Math.floor(c.in * RATE), b = Math.min(v.length, Math.ceil((c.in + c.span) * RATE)), mine: [number, number][] = []; let from = -1;
    for (let i = a; i <= b; i++) { const loud = i < b && (v[i] / 255) * c.volume > threshold; if (loud && from < 0) from = i; else if (!loud && from >= 0) { const x = clamp(timelineTime(c, from / RATE), c.start, clipEnd(c)), y = clamp(timelineTime(c, i / RATE), c.start, clipEnd(c)); mine.push(x < y ? [x, y] : [y, x]); from = -1; } }
    out.push(...join(mine, 0.3, 0.12)); // a click or a knock is not speech
  }
  return join(out, 0.8, 0.1);
};

const DOWN = 0.25, UP = 0.45;
/** Writes the volume of a clip so it goes down to `to` of its level in the given stretches. Returns how many there were. */
export const duck = (p: Project, id: string, parts: [number, number][], to: number): number => {
  const c = findClip(p, id)?.clip; if (!c) return 0;
  const v = c.volume, low = v * to, keys: Key[] = [], here = parts.filter(([a, b]) => b > c.start && a < clipEnd(c));
  const put = (t: number, x: number) => { const l = keys.at(-1); if (l && t <= l.t + 1e-3) { if (x < l.v) l.v = x; } else keys.push({ t: clamp(t, 0, c.dur), v: x, e: 'linear' }); };
  let up = -1; // when it was back up after the last stretch
  for (const [a, b] of here) {
    const s = a - c.start, e = b - c.start;
    if (s - DOWN > Math.max(0, up)) put(s - DOWN, v); else if (up >= 0) while (keys.length && keys[keys.length - 1].v > low && keys[keys.length - 1].t > s - DOWN) keys.pop(); // no way up between two words
    put(Math.max(0, s), low);
    if (e < c.dur) { put(e, low); up = e + UP; if (up < c.dur) put(up, v); else put(c.dur, low + (v - low) * ((c.dur - e) / UP)); } else { put(c.dur, low); break; }
  }
  if (here.length && to < 0.999) c.kf.volume = keys; else delete c.kf.volume;
  return here.length;
};
