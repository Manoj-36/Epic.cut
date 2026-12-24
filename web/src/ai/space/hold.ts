// Small slips of a long clip taken out of one thing. The sums hold a whole clip together, yet over many seconds a place can drift by
// some points. The spot the thing was put on is also followed by itself (track/point.ts), and what lies between the two, if it is small, sure
// and slow, moves the thing in the picture. Kept as a few numbers: time, and two shares of the picture's longer side.
import type { Solved } from './solve.ts';
import { seenAt } from './surface.ts';

export interface Held { i: number; u: number; v: number; sure: number } // where the followed spot is, from the middle in long sides
const MOST = 0.045, STEP = 0.25, SOFT = 0.35; // the largest slip that is believed; seconds between two kept ones; over how long they are evened out
/** at: the place in space of the spot. t: times of the pictures. Empty when there is nothing worth moving for. */
export const holdFrom = (s: Solved, at: number[], l: Held[], t: number[], i0: number): number[] => {
  const all: { t: number; x: number; y: number; w: number }[] = [{ t: t[i0], x: 0, y: 0, w: 4 }];
  for (const way of [l.filter((q) => q.i > i0).sort((a, b) => a.i - b.i), l.filter((q) => q.i < i0).sort((a, b) => b.i - a.i)]) {
    let x = 0, y = 0, was = t[i0]; for (const q of way) { const p = q.sure > 0.3 && s.sure[q.i] > 0.3 ? seenAt(s, q.i, at) : null; if (!p || Math.abs(q.u) > 0.6 || Math.abs(q.v) > 0.6) continue; const X = q.u - p[0], Y = q.v - p[1], gap = Math.min(3, Math.abs(t[q.i] - was)); if (Math.hypot(X, Y) > MOST || Math.hypot(X - x, Y - y) > 0.006 + 0.006 * gap) continue; x = X; y = Y; was = t[q.i]; all.push({ t: t[q.i], x, y, w: q.sure }); }
  }
  if (all.length < 8 || !all.some((q) => Math.hypot(q.x, q.y) > 0.0012)) return []; all.sort((a, b) => a.t - b.t);
  const out: number[] = [], add = (at0: number) => { let X = 0, Y = 0, W = 0; for (const q of all) { const d = (q.t - at0) / SOFT; if (Math.abs(d) > 1) continue; const w = q.w * (1 - d * d) ** 2; X += w * q.x; Y += w * q.y; W += w; } if (W > 0.2) out.push(Math.round(at0 * 1000) / 1000, Math.round((X / W) * 1e5) / 1e5, Math.round((Y / W) * 1e5) / 1e5); };
  const a = all[0].t, b = all[all.length - 1].t, n = Math.max(1, Math.round((b - a) / STEP)); for (let k = 0; k <= n; k++) add(a + ((b - a) * k) / n); return out;
};
