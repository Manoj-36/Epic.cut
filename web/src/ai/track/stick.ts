// Follows something long and thin, such as a stick, through a run of pictures: first the straight lines of a few pictures a
// second, then the one way through them that belongs together, then its exact place and its ends in every picture. Since
// the whole run is known before anything is decided, a moment behind a leg or against dark ground is not the end of it.
import type { Spot } from '../../core/follow.ts';
import type { Box } from './lib/track-common.js';
import { type Bar, type Look, type Pic, bars, once, snap, wayOf } from './bar.ts';

const len = (b: Bar) => Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
/** With its beginning where `a` has its beginning. */
const along = (a: Bar, b: Bar): Bar => ((b.x1 - b.x0) * (a.x1 - a.x0) + (b.y1 - b.y0) * (a.y1 - a.y0) < 0 ? { ...b, x0: b.x1, y0: b.y1, x1: b.x0, y1: b.y0 } : b);
export const between = (a: Bar, b: Bar, u: number): Bar => { const m = (p: number, q: number) => p + (q - p) * u; return { ...a, x0: m(a.x0, b.x0), y0: m(a.y0, b.y0), x1: m(a.x1, b.x1), y1: m(a.y1, b.y1) }; };

/** The straight thing under a mark: `a` and `b` are the ends its outline has. Null when no line is there, or a short or thick one. */
export const stickAt = (p: Pic, a: [number, number], b: [number, number]): Bar | null => {
  const g: Bar = { x0: a[0], y0: a[1], x1: b[0], y1: b[1], thick: 5, full: 1, score: 0, mean: [0, 0, 0] }; if (len(g) < p.w * 0.12) return null; let best: Bar | null = null;
  for (const t of [3, 4, 6, 8]) { const q = snap(p, g, t, 8); if (q && (!best || q.score > best.score * 1.05)) best = q; }
  return best && best.score > len(g) * 0.4 && len(best) > len(g) * 0.6 ? along(g, best) : null;
};

/** Every line of a picture that may be it. */
export const look = (p: Pic, first: Bar, i: number): Look => { const long = Math.max(40, len(first) * 0.45), t = first.thick; return { i, bars: once([...bars(p, { thick: Math.max(3, t * 0.7), long }), ...bars(p, { thick: Math.max(4, t), long })]) }; };

/** The way from the marked picture to the end of `looks`, as its place in each picture from the first look to the last: a function that says about where, and how unsure that is. */
export const guide = (first: Bar, looks: Look[], w: number, pace: number, o?: Parameters<typeof wayOf>[4]): ((i: number) => { at: Bar; room: number } | null) => {
  const l = wayOf(first, looks, w, pace, o); let was = first; const way = looks.map((q, n) => ({ i: q.i, b: l[n] && (was = along(was, l[n]!)) })).filter((q): q is { i: number; b: Bar } => !!q.b);
  return (i) => {
    let a: (typeof way)[0] | null = null, z: (typeof way)[0] | null = null; for (const q of way) { if (q.i === i) return { at: q.b, room: 6 }; if (q.i < i ? !a || q.i > a.i : false) a = q; if (q.i > i ? !z || q.i < z.i : false) z = q; }
    if (!a || !z) return null; const gap = (z.i - a.i) * pace; if (gap > 1.2) return null; return { at: between(a.b, z.b, (i - a.i) / (z.i - a.i)), room: 6 + Math.min(14, gap * 20) };
  };
};

/** Its exact place in one picture. */
export const place = (p: Pic, g: { at: Bar; room: number }, thick: number): Bar | null => { let best: Bar | null = null; for (const t of new Set([Math.max(3, thick * 0.7), Math.max(4, thick)])) { const q = snap(p, g.at, t, g.room); if (q && (!best || q.score > best.score)) best = q; } return best && along(g.at, best); };

const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1]; };
/** Grass and shade cut a piece off an end for a picture or two. Each end keeps to what the pictures around it say, measured along the thing. */
export const calm = (l: (Bar | null)[], r: number): (Bar | null)[] => l.map((b, i) => {
  if (!b) return b; const L = len(b), ux = (b.x1 - b.x0) / L, uy = (b.y1 - b.y0) / L, a: number[] = [], z: number[] = []; let n = 0;
  for (let k = Math.max(0, i - r); k <= Math.min(l.length - 1, i + r); k++) { const q = l[k]; if (!q) continue; a.push(q.x0 * ux + q.y0 * uy); z.push(q.x1 * ux + q.y1 * uy); n++; } if (n < 3) return b;
  const m = b.x0 * ux + b.y0 * uy, p = median(a) - m, q = median(z) - (m + L); return { ...b, x0: b.x0 + ux * p, y0: b.y0 + uy * p, x1: b.x1 + ux * q, y1: b.y1 + uy * q };
});

/** The three places that things can hold on to: all of it, and its two ends. */
export const spotsOf = (l: (Bar | null)[], first: Bar, k: number, box: Box): { object: (Spot | null)[]; upper: (Spot | null)[]; lower: (Spot | null)[] } => {
  const up = first.y0 <= first.y1, way = Math.atan2(first.y1 - first.y0, first.x1 - first.x0); let turn = 0; const out = { object: [] as (Spot | null)[], upper: [] as (Spot | null)[], lower: [] as (Spot | null)[] };
  for (const b of l) {
    if (!b) { out.object.push(null); out.upper.push(null); out.lower.push(null); continue; } let d = Math.atan2(b.y1 - b.y0, b.x1 - b.x0) - way - turn; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); turn += d;
    const e = Math.max(8, (len(first) / k) * 0.14), end = (x: number, y: number): Spot => [x / k, y / k, e, e, turn]; out.object.push([(b.x0 + b.x1) / 2 / k, (b.y0 + b.y1) / 2 / k, box[2] - box[0], box[3] - box[1], turn]); out.upper.push(up ? end(b.x0, b.y0) : end(b.x1, b.y1)); out.lower.push(up ? end(b.x1, b.y1) : end(b.x0, b.y0));
  }
  return out;
};
