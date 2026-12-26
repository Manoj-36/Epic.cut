// Small slips of a long clip taken out of one thing. The sums hold a whole clip together, yet over many seconds a place can drift by
// some points. The spot the thing was put on is also followed by itself (track/point.ts), and what lies between the two, if it is small, sure
// and slow, moves the thing in the picture. Kept as a few numbers: time, and two shares of the picture's longer side.
import type { Solved } from './solve.ts';
import { seenAt } from './surface.ts';

export interface Held { i: number; u: number; v: number; sure: number } // where the followed spot is, from the middle in long sides
const MOST = 0.045, STEP = 0.25, SOFT = 0.35; // the largest slip that is believed; seconds between two kept ones; over how long they are evened out
/** A spot that was followed. at: its place in space. from, to: the pictures in which the scan itself saw it: there its place is right already, so what the follower says otherwise is its own slide. */
export interface Followed { at: number[]; l: Held[]; from?: number; to?: number }
const mid = (l: number[]) => { const s = [...l].sort((a, b) => a - b), h = s.length >> 1; return s.length & 1 ? s[h] : (s[h - 1] + s[h]) / 2; };
/** t: times of the pictures. i0: the picture the thing was put down in. Several spots have to agree. Empty when there is nothing worth moving for. */
export const holdOf = (s: Solved, spots: Followed[], t: number[], i0: number): number[] => {
  const said = new Map<number, { x: number; y: number; w: number; good: boolean }[]>();
  for (const { at, l, from = i0, to = i0 } of spots) for (const way of [l.filter((q) => q.i > i0).sort((a, b) => a.i - b.i), l.filter((q) => q.i < i0).sort((a, b) => b.i - a.i)]) {
    let x = 0, y = 0, zx = 0, zy = 0, was = t[i0], seen = 0; for (const q of way) {
      const p = q.sure > 0.3 && s.sure[q.i] > 0.3 ? seenAt(s, q.i, at) : null; if (!p || Math.abs(q.u) > 0.6 || Math.abs(q.v) > 0.6) continue; let X = q.u - p[0], Y = q.v - p[1]; const known = q.i >= from && q.i <= to, gap = Math.min(3, Math.abs(t[q.i] - was));
      if (known) { seen++; zx = X; zy = Y; X = Y = 0; } else { X -= zx; Y -= zy; if (Math.hypot(X, Y) > MOST || Math.hypot(X - x, Y - y) > 0.006 + 0.006 * gap) continue; } x = X; y = Y; was = t[q.i]; (said.get(q.i) ?? said.set(q.i, []).get(q.i)!).push({ x, y, w: q.sure, good: seen > 15 && Math.hypot(zx, zy) < 0.003 });
    }
  }
  const all: { t: number; x: number; y: number; w: number }[] = [{ t: t[i0], x: 0, y: 0, w: 4 }], one = spots.length === 1;
  // They have to agree. One alone counts only when it did not slide while its place was known. Where they do not, nothing is taken out: a spot that was lost and found again in a wrong place would do more harm than the slip.
  for (const [i, l] of said) { if (!one && l.length < 2 && !l[0].good) continue; const x = mid(l.map((q) => q.x)), y = mid(l.map((q) => q.y)); if (mid(l.map((q) => Math.hypot(q.x - x, q.y - y))) < 0.004) all.push({ t: t[i], x, y, w: mid(l.map((q) => q.w)) }); }
  if (all.length < 8 || !all.some((q) => Math.hypot(q.x, q.y) > 0.0012)) return []; all.sort((a, b) => a.t - b.t);
  const out: number[] = [], add = (at0: number) => { let X = 0, Y = 0, W = 0; for (const q of all) { const d = (q.t - at0) / SOFT; if (Math.abs(d) > 1) continue; const w = q.w * (1 - d * d) ** 2; X += w * q.x; Y += w * q.y; W += w; } if (W > 0.2) out.push(Math.round(at0 * 1000) / 1000, Math.round((X / W) * 1e5) / 1e5, Math.round((Y / W) * 1e5) / 1e5); };
  const a = all[0].t, b = all[all.length - 1].t, n = Math.max(1, Math.round((b - a) / STEP)); for (let k = 0; k <= n; k++) add(a + ((b - a) * k) / n); return out;
};
export const holdFrom = (s: Solved, at: number[], l: Held[], t: number[], i0: number): number[] => holdOf(s, [{ at, l }], t, i0);
