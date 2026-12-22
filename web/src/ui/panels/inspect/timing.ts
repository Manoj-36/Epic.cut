// Finding beats, silences and speech, and putting them on the timeline. Plain functions, tested in Node.
import { type Clip, type Project, clipEnd, isTimed, sourceTime } from '../../../core/model.ts';
import * as ops from '../../../core/ops.ts';

export const PEAK_RATE = 50; // values per second in a sound's peaks

/** Timeline time at which a clip plays a moment of its source, or null when it never does. */
export const timelineOf = (c: Clip, src: number): number | null => {
  if (!isTimed(c) || src < c.in - 1e-6 || src > c.in + c.span + 1e-6) return null;
  if (!c.curve) { const u = (src - c.in) / (c.span || 1); return c.start + (c.reverse ? 1 - u : u) * c.dur; }
  let lo = c.start, hi = clipEnd(c);
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (sourceTime(c, m) < src !== c.reverse) lo = m; else hi = m; }
  return (lo + hi) / 2;
};
export const beatsOf = (c: Clip, beats: number[]) => beats.map((b) => timelineOf(c, b)).filter((t): t is number => t !== null).sort((a, b) => a - b);

/** What removing the quiet parts would do, without doing it. */
export const silenceIn = (p: Project, id: string, peaks: ArrayLike<number>, threshold: number, minGap: number) => {
  const q: Project = structuredClone({ ...p, assets: [] as Project['assets'], tracks: p.tracks.filter((t) => t.kind === 'main' || t.clips.some((c) => c.id === id)) });
  const before = q.tracks.reduce((n, t) => n + t.clips.length, 0);
  const saved = ops.removeSilence(q, id, peaks, PEAK_RATE, threshold, minGap);
  return { saved, parts: q.tracks.reduce((n, t) => n + t.clips.length, 0) - before + 1 };
};

/** Stretches of speech, in source seconds. Loudness is judged against the clip's own background noise. */
export const speechRuns = (peaks: ArrayLike<number>, from: number, to: number, longest = 3.2, rate = PEAK_RATE): [number, number][] => {
  const a = Math.max(0, Math.floor(from * rate)), b = Math.min(peaks.length, Math.ceil(to * rate));
  if (b - a < 5) return [];
  const v = Float32Array.from({ length: b - a }, (_, i) => Math.max(peaks[a + i], i ? peaks[a + i - 1] : 0, a + i + 1 < b ? peaks[a + i + 1] : 0));
  const s = Float32Array.from(v).sort(), low = s[Math.floor(s.length * 0.12)], high = s[Math.floor(s.length * 0.95)];
  if (high < 6) return [];
  const thr = high - low < high * 0.25 ? low * 0.5 : low + (high - low) * 0.16;
  const runs: [number, number][] = [];
  let st = -1, quiet = 0;
  for (let i = 0; i <= v.length; i++) {
    const on = i < v.length && v[i] > thr;
    if (on) { if (st < 0) st = i; quiet = 0; } else if (st >= 0 && (++quiet > rate * 0.3 || i === v.length)) { const e = i - quiet + 1; if (e - st > rate * 0.22) runs.push([st, e]); st = -1; quiet = 0; }
  }
  // Long stretches break at their quietest moment, so a caption stays short enough to read.
  const out: [number, number][] = [], cut = (x: number, y: number) => {
    if (y - x <= longest * rate) { out.push([x, y]); return; }
    let best = Infinity, at = (x + y) >> 1;
    const m = Math.floor(rate * 0.8);
    for (let i = x + m; i < Math.min(y - m, x + longest * rate); i++) { let e = 0; for (let j = -4; j <= 4; j++) e += v[i + j]; e *= 1.25 - 0.25 * ((i - x) / (longest * rate)); if (e < best) { best = e; at = i; } }
    out.push([x, at]); cut(at, y);
  };
  for (const [x, y] of runs) cut(x, y);
  return out.map(([x, y]) => [Math.max(from, (a + x) / rate - 0.06), Math.min(to, (a + y) / rate + 0.1)]);
};
