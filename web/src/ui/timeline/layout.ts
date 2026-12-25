// Where things sit on the timeline: rows, snap points, free slots. Pure functions over the project.
import { type Clip, type Project, type Track, type TrackKind, clipEnd, isTimed, stretch, timelineTime } from '../../core/model.ts';
import { keyTimes } from '../../core/keys.ts';
import type { Sound } from '../store.ts';

export interface Row { id: string; kind: TrackKind; y: number; h: number; track: Track }
export const RULER = { phone: 24, desk: 28 };
const HEIGHT: Record<'phone' | 'desk', Record<TrackKind, number>> = {
  phone: { main: 64, overlay: 40, text: 38, fx: 38, audio: 40 },
  desk: { main: 72, overlay: 34, text: 32, fx: 32, audio: 38 },
};
export const GAP = 6;

/** Rows top to bottom: front-most visual track first, the main track under them, then sound. */
export const rowsOf = (p: Project, phone: boolean): Row[] => {
  const h = HEIGHT[phone ? 'phone' : 'desk'], out: Row[] = [];
  let y = 0;
  const add = (t: Track) => { out.push({ id: t.id, kind: t.kind, y, h: h[t.kind], track: t }); y += h[t.kind] + GAP; };
  for (let i = p.tracks.length - 1; i >= 0; i--) if (p.tracks[i].kind !== 'audio') add(p.tracks[i]);
  for (const t of p.tracks) if (t.kind === 'audio') add(t);
  return out;
};
/** The same rows folded: only the clips are tall. Each kind above them is one thin line, and the sounds below them are two at most. In the order of rowsOf(). */
export const foldedOf = (p: Project, phone: boolean, room: number): { y: number; h: number }[] => {
  const tight = phone && room < 176, pitch = tight ? 14 : 19, line = 6, main = phone ? Math.round(Math.min(72, Math.max(46, room * 0.38))) : 64, full = rowsOf(p, phone);
  const above = (['text', 'fx', 'overlay'] as const).filter((k) => full.some((r) => r.kind === k && r.track.clips.length)), y0 = above.length * pitch + (above.length ? 3 : 0);
  let n = -1;
  return full.map((r) => {
    if (r.kind === 'main') return { y: y0, h: main };
    if (!r.track.clips.length) return { y: r.kind === 'audio' ? y0 + main : y0, h: 0 };
    if (r.kind === 'audio') { n = Math.min(1, n + 1); return { y: y0 + main + 3 + (pitch - line) + n * pitch, h: line }; }
    return { y: above.indexOf(r.kind) * pitch + (pitch - line) / 2, h: line };
  });
};
export const rowsHeight = (rows: Row[]) => (rows.length ? rows[rows.length - 1].y + rows[rows.length - 1].h : 0);

const none: number[] = [];
const beatCache = new WeakMap<Clip, { from: number[]; at: number[] }>();
/** Beats of a clip's sound as offsets from the clip's start, in timeline seconds. */
export const beatsOf = (c: Clip, s: Sound | undefined): number[] => {
  if (!s?.beats.length || c.muted || !isTimed(c)) return none;
  const hit = beatCache.get(c);
  if (hit && hit.from === s.beats) return hit.at;
  const at: number[] = [];
  for (const b of s.beats) if (b >= c.in && b <= c.in + c.span) at.push(timelineTime(c, b) - c.start);
  if (c.reverse) at.reverse();
  beatCache.set(c, { from: s.beats, at });
  return at;
};

const keyCache = new WeakMap<Clip, number[]>();
export const keysOf = (c: Clip): number[] => {
  let k = keyCache.get(c);
  if (!k) {
    k = keyTimes(c); if (!k.length) k = none;
    keyCache.set(c, k);
  }
  return k;
};

/** Every time a dragged edge may stick to, sorted. */
export const snapPoints = (p: Project, sound: Record<string, Sound>, skip: Set<string>, head: number): number[] => {
  const s = [0, head, ...p.markers];
  for (const t of p.tracks) for (const c of t.clips) {
    if (skip.has(c.id)) continue;
    s.push(c.start, clipEnd(c));
    if (c.kind === 'audio') for (const b of beatsOf(c, sound[c.assetId!])) s.push(c.start + b);
  }
  return s.sort((a, b) => a - b);
};
/** Nearest snap point within `tol`, or null. */
export const nearest = (pts: number[], t: number, tol: number): number | null => {
  let lo = 0, hi = pts.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (pts[m] < t) lo = m + 1; else hi = m; }
  let best: number | null = null, d = tol;
  for (const i of [lo - 1, lo]) if (i >= 0 && i < pts.length && Math.abs(pts[i] - t) <= d) { best = pts[i]; d = Math.abs(pts[i] - t); }
  return best;
};

/** The start nearest to `start` where a clip of length `dur` fits on the track, no further than `reach` away. */
export const slotOn = (t: Track, start: number, dur: number, skip: Set<string>, reach: number): number | null => {
  start = Math.max(0, start);
  const cs = t.clips.filter((c) => !skip.has(c.id));
  let best: number | null = null, d = reach;
  let from = 0;
  for (let i = 0; i <= cs.length; i++) {
    const to = i < cs.length ? cs[i].start : Infinity;
    if (to - from >= dur - 1e-4) {
      const s = Math.min(Math.max(start, from), to - dur), q = Math.abs(s - start);
      if (q <= d) { best = Math.max(0, s); d = q; }
    }
    if (i < cs.length) from = clipEnd(cs[i]);
  }
  return best;
};

export const pxPerSource = (c: Clip, zoom: number) => zoom * stretch(c);

const STEPS = [1 / 30, 1 / 15, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];
/** Seconds between labelled ruler marks, and how many ticks between them. */
export const rulerStep = (zoom: number, fps: number): [number, number] => {
  const f = 1 / fps;
  for (const s of STEPS) {
    if (s * zoom < 74) continue;
    if (s < 0.5) { const q = Math.max(f, Math.round(s / f) * f); if (q * zoom >= 64) return [q, 1]; continue; }
    return [s, s === 15 || s === 30 ? 3 : s === 60 || s === 120 ? 4 : 5];
  }
  return [3600, 4];
};

/** Which keys stand by themselves, and the stretches where at least four stand too close together to be told apart. */
export const crowd = (ks: number[], zoom: number): { alone: number[]; runs: [number, number][] } => {
  const alone: number[] = [], runs: [number, number][] = [];
  for (let i = 0; i < ks.length;) {
    let j = i; while (j + 1 < ks.length && (ks[j + 1] - ks[j]) * zoom < 11) j++;
    if (j - i >= 3) runs.push([ks[i], ks[j]]); else alone.push(...ks.slice(i, j + 1));
    i = j + 1;
  }
  return { alone, runs };
};
