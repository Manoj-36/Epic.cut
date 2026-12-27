// Small slips of a long clip taken out of one thing. The sums hold a whole clip together, yet over many seconds a place can drift by
// some points. The spot the thing was put on is also followed by itself (track/point.ts), and what lies between the two, if it is small, sure
// and slow, moves the thing in the picture. Kept as a few numbers: time, and two shares of the picture's longer side.
import type { Solved } from './solve.ts';
import { seenAt } from './surface.ts';

export interface Held { i: number; u: number; v: number; sure: number } // where the followed spot is, from the middle in long sides
const MOST = 0.045, STEP = 0.25, SOFT = 0.35, SPOT = 0.004, SAME = 0.006, LEAN = 0.2, KNOWN = 5; // the largest slip that is believed; seconds between two kept ones; over how long they are evened out; how exact a followed spot is, how near spots have to be to agree, how much a thing is stretched or turned at most as a rule; a spot the scan saw for longer than this many seconds slipped in the scan itself
/** A spot that was followed. at: its place in space. from, to: the pictures in which the scan itself saw it: there its place is right already, so what the follower says otherwise is its own slide. */
export interface Followed { at: number[]; l: Held[]; from?: number; to?: number }
const mid = (l: number[]) => { const s = [...l].sort((a, b) => a - b), h = s.length >> 1; return s.length & 1 ? s[h] : (s[h - 1] + s[h]) / 2; };
/** What is taken out of a thing over time. hold: time and two shares of the longer side, again and again. grow: for each of these, how much larger and how far turned about the thing's middle (a and b of a small turn with a stretch); left out when there is nothing to it. */
export interface Hold { hold: number[]; grow?: number[] }
interface Said { x: number; y: number; w: number; good: boolean; u: number; v: number }
/**
 * How the spots of one picture moved together: aside, and, when they lie wide enough apart, larger and turned about the middle. Those that disagree with the rest count little.
 * One alone counts only when it did not slide while its place was known. Where they do not agree nothing is taken out: a spot that was lost and found again in a wrong place would do more harm than the slip.
 */
const together = (l: Said[], one: boolean): number[] | null => {
  const n = l.length, x = mid(l.map((q) => q.x)), y = mid(l.map((q) => q.y)); if (n === 1) return one || l[0].good ? [x, y, 0, 0, l[0].w] : null; const w = mid(l.map((q) => q.w));
  let m = [x, y, 0, 0]; const off = (q: Said, [X, Y, a, b]: number[]) => [X + a * q.u - b * q.v - q.x, Y + b * q.u + a * q.v - q.y], far = (q: Said) => Math.hypot(...off(q, m) as [number, number]);
  if (n > 2) for (let go = 0; go < 8; go++) { // four unknowns; a and b are held near nothing, the more the closer the spots lie together
    const K = (SPOT / LEAN) ** 2; let W = 0, U = 0, V = 0, R = K, X = 0, Y = 0, P = 0, Q = 0; for (const q of l) { const k = 1 / (1 + (far(q) / (go < 3 ? 2 * SPOT : SPOT)) ** 2) ** 2; W += k; U += k * q.u; V += k * q.v; R += k * (q.u * q.u + q.v * q.v); X += k * q.x; Y += k * q.y; P += k * (q.u * q.x + q.v * q.y); Q += k * (q.u * q.y - q.v * q.x); }
    const D = R - (U * U + V * V) / W; if (!(D > 1e-12)) break; const a = (P - (U * X + V * Y) / W) / D, b = (Q - (U * Y - V * X) / W) / D; m = [(X - a * U + b * V) / W, (Y - b * U - a * V) / W, a, b];
  }
  const on = l.filter((q) => far(q) < SAME).length; return on >= 2 && on * 2 >= n ? [...m, w] : null;
};
/** t: times of the pictures. i0: the picture the thing was put down in. at: its middle. Several spots have to agree. Empty when there is nothing worth moving for. */
export const holdOf = (s: Solved, spots: Followed[], t: number[], i0: number, at?: number[]): Hold => {
  const said = new Map<number, Said[]>(), one = spots.length === 1;
  for (const { at: p3, l, from = i0, to = i0 } of spots) for (const way of [l.filter((q) => q.i > i0).sort((a, b) => a.i - b.i), l.filter((q) => q.i < i0).sort((a, b) => b.i - a.i)]) {
    const short = Math.abs(t[to] - t[from]) <= KNOWN; let x = 0, y = 0, zx = 0, zy = 0, was = t[i0], seen = 0; for (const q of way) {
      const p = q.sure > 0.3 && s.sure[q.i] > 0.3 ? seenAt(s, q.i, p3) : null; if (!p || Math.abs(q.u) > 0.6 || Math.abs(q.v) > 0.6) continue; let X = q.u - p[0], Y = q.v - p[1]; const known = short && q.i >= from && q.i <= to, gap = Math.min(3, Math.abs(t[q.i] - was));
      if (known) { seen++; zx = X; zy = Y; X = Y = 0; } else { X -= zx; Y -= zy; if (Math.hypot(X, Y) > MOST || Math.hypot(X - x, Y - y) > 0.006 + 0.006 * gap) continue; } x = X; y = Y; was = t[q.i]; const c = (at && seenAt(s, q.i, at)) || p; (said.get(q.i) ?? said.set(q.i, []).get(q.i)!).push({ x, y, w: q.sure, good: seen > 15 && Math.hypot(zx, zy) < 0.003, u: p[0] - c[0], v: p[1] - c[1] });
    }
  }
  const all: number[][] = [[t[i0], 0, 0, 0, 0, 4]]; for (const [i, l] of said) { const m = together(l, one); if (m) all.push([t[i], ...m]); }
  if (all.length < 8 || !all.some((q) => Math.hypot(q[1], q[2]) > 0.0012 || Math.hypot(q[3], q[4]) > 0.008)) return { hold: [] }; all.sort((a, b) => a[0] - b[0]);
  const hold: number[] = [], grow: number[] = [], round = (v: number) => Math.round(v * 1e5) / 1e5, add = (at0: number) => { const z = [0, 0, 0, 0]; let W = 0; for (const q of all) { const d = (q[0] - at0) / SOFT; if (Math.abs(d) > 1) continue; const w = q[5] * (1 - d * d) ** 2; for (let k = 0; k < 4; k++) z[k] += w * q[k + 1]; W += w; } if (W > 0.2) { hold.push(Math.round(at0 * 1000) / 1000, round(z[0] / W), round(z[1] / W)); grow.push(round(z[2] / W), round(z[3] / W)); } };
  const a = all[0][0], b = all[all.length - 1][0], n = Math.max(1, Math.round((b - a) / STEP)); for (let k = 0; k <= n; k++) add(a + ((b - a) * k) / n); return grow.some((v) => Math.abs(v) > 0.002) ? { hold, grow } : { hold };
};
export const holdFrom = (s: Solved, at: number[], l: Held[], t: number[], i0: number): number[] => holdOf(s, [{ at, l }], t, i0).hold;
