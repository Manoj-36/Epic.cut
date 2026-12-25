// Follows any object by its outline. The cut-out's model says a few times a second where all of the marked thing is, even
// when it turns or changes its shape; between two looks the light box tracker says how it moved, and what the two do not
// agree on is spread over the pictures between them. The frame that was drawn moves, grows and turns with the outline.
import type { Spot } from '../../core/follow.ts';
import type { Box } from './lib/track-common.js';
import type { ObjectTracker } from './lib/object-track.js';
import type { Tap } from './protocol.ts';
import { type Bounds, type Grid, type Rect, boundsOf, roomIn, windowFor } from './crop.ts';
import type { Cutter, Marked } from './cut.ts';
import type { View } from './reader.ts';
import type { Ride } from './ride.ts';

/** An outline in five numbers: its middle, its size, and for something long its direction, which has no front or back. */
interface Shape { x: number; y: number; size: number; way: number; long: number; b: Bounds; tips: [number, number][] } // tips: both ends along its direction
export const shapeOf = (g: Grid): Shape | null => {
  const b = boundsOf(g); if (!b) return null; const { n, v, rect: [X, Y, W, H] } = g; let m = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0;
  for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) { const w = v[i]; if (w < 0.3) continue; const p = ((k + 0.5) / n) * W, q = ((j + 0.5) / n) * H; m += w; x += w * p; y += w * q; xx += w * p * p; yy += w * q * q; xy += w * p * q; }
  x /= m; y /= m; xx = xx / m - x * x; yy = yy / m - y * y; xy = xy / m - x * y; const d = Math.hypot(xx - yy, 2 * xy), big = (xx + yy + d) / 2, small = Math.max(1e-6, (xx + yy - d) / 2);
  // Its ends: the middle of the outermost bit on both sides, so that one stray cell does not count.
  const way = Math.atan2(2 * xy, xx - yy) / 2, ux = Math.cos(way), uy = Math.sin(way), far: [number, number, number, number][] = []; for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) if (v[i] > 0.5) { const p = ((k + 0.5) / n) * W, q = ((j + 0.5) / n) * H; far.push([(p - x) * ux + (q - y) * uy, p, q, v[i]]); }
  far.sort((p, q) => p[0] - q[0]); const few = Math.max(2, Math.round(far.length * 0.02)), tip = (l: typeof far): [number, number] => { let s = 0, a = 0, c = 0; for (const [, p, q, w] of l) { s += w; a += p * w; c += q * w; } return [X + a / s, Y + c / s]; }, tips: [number, number][] = far.length ? [tip(far.slice(0, few)), tip(far.slice(-few))] : [[X + x, Y + y], [X + x, Y + y]];
  return { tips, x: X + x, y: Y + y, size: Math.sqrt((m * W * H) / (n * n)), way: Math.atan2(2 * xy, xx - yy) / 2, long: Math.sqrt(big / small), b };
};
/** The drawn frame, carried to where the outline is now. */
export const carried = (box: Box, a: Shape, b: Shape, turn: number): Spot => {
  const k = Math.min(4, Math.max(0.25, b.size / a.size)), c = Math.cos(turn) * k, s = Math.sin(turn) * k, x = (box[0] + box[2]) / 2 - a.x, y = (box[1] + box[3]) / 2 - a.y;
  return [b.x + x * c - y * s, b.y + x * s + y * c, (box[2] - box[0]) * k, (box[3] - box[1]) * k, turn];
};
export const frameTaps = (b: Box): Tap[] => [[b[0], b[1], 2], [b[2], b[3], 3]];
const LONG = 2.2; // so many times longer than wide, and its direction can be told

/**
 * From a marked picture through `views`, which begin with that same picture, to picture `end`. `every`: pictures from one
 * look to the next. `side`: size of the copies for the light tracker, over a square around the whole picture. `ride`: the
 * bone of a person that the thing was marked on; what is lost is looked for there first.
 */
export const followThing = async (o: { cutter: Cutter; light: ObjectTracker; views: AsyncIterable<View>; mark: Marked; box: Box; W: number; H: number; end: number; every: number; side: number; place?: (r: Rect) => void; tick: () => void; tips?: Map<number, [Spot, Spot]>; ride?: Ride | null }): Promise<Map<number, Spot | null>> => {
  const { cutter, light, box, W, H, end, every, side } = o, out = new Map<number, Spot | null>(), s = Math.max(W, H), all: Rect = [(W - s) / 2, (H - s) / 2, s, s], k = side / s, small = (v: View) => ({ data: v.grab(all, side), width: side, height: side }), into = (q: Spot): Box => [(q[0] - q[2] / 2 - all[0]) * k, (q[1] - q[3] / 2 - all[1]) * k, (q[0] + q[2] / 2 - all[0]) * k, (q[1] + q[3] / 2 - all[1]) * k];
  const first = shapeOf(o.mark.grid); let last: Parameters<Cutter['next']>[1] = o.mark, from = -1, was: Spot | null = null, old: Spot | null = null, turn = 0, seen = first, lost = 0, on = 0, off = 0, wait: { i: number; x: number; y: number; z: number; sure: boolean }[] = [];
  const spotNow = (q: Shape): Spot => { if (first && first.long > LONG && q.long > LONG) { let d = q.way - first.way - turn; d -= Math.PI * Math.round(d / Math.PI); turn += d; } return carried(box, first!, q, turn); };
  // Both ends of something long. Which is which is carried on from look to look; between two looks they go along with the thing.
  let ends: [number, number][] | null = null; const tell = (i: number, q: Shape, s: Spot) => {
    if (!o.tips || q.long < LONG) { ends = null; return; } let [a, b] = q.tips; const way = first!.long > LONG ? [Math.cos(first!.way + turn), Math.sin(first!.way + turn)] : null; if (way && (b[0] - a[0]) * way[0] + (b[1] - a[1]) * way[1] < 0) [a, b] = [b, a];
    const now: [number, number][] = [[a[0] - s[0], a[1] - s[1]], [b[0] - s[0], b[1] - s[1]]], was = ends ?? now, z = Math.min(s[2], s[3]) * 0.3 + 2, n = Math.abs(i - from);
    for (let k = ends ? 1 : n; k <= n; k++) { const j = from + (i > from ? k : -k), at = k === n ? s : out.get(j), u = n ? k / n : 1; if (at) o.tips.set(j, now.map((e, m): Spot => [at[0] + was[m][0] + (e[0] - was[m][0]) * u, at[1] + was[m][1] + (e[1] - was[m][1]) * u, z, z, at[4]]) as [Spot, Spot]); }
    ends = now;
  };
  // On a person the outline likes to run over from a hand to the sleeve, and from there to all of the body. That is several times too large at
  // once. And what had been on its bone all the time is not suddenly found somewhere else after it was lost.
  const slipped = (q: Shape, b: { q: Spot; size: number; seen: number }, p: { x: number; y: number }) => {
    const k = q.size / (first!.size * (b.q[2] / (box[2] - box[0]))), jump = seen ? q.size / seen.size : k, away = Math.hypot(q.x - b.q[0], q.y - b.q[1]) > b.size * 0.25 && off <= on * 0.5;
    if (lost) return k > 2.2 || k < 0.3 || away; if (k > 2.2 && jump > 1.6) return true;
    return away && b.seen > 0.5 && Math.hypot(q.x - p.x, q.y - p.y) > Math.max(q.b[2] - q.b[0], q.b[3] - q.b[1]) * 0.6; // something thrown takes the light tracker along
  };
  for await (const v of o.views) {
    if (from < 0) { from = v.i; was = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2, box[2] - box[0], box[3] - box[1], 0]; old = was; out.set(v.i, was); if (first) tell(v.i, first, was); light.start(small(v), into(was)); o.place?.(last.crop); continue; }
    if (!first) { out.set(v.i, null); o.tick(); continue; }
    const q = await light.next(small(v), { smooth: false }); wait.push({ i: v.i, x: (q.box[0] + q.box[2]) / 2 / k + all[0], y: (q.box[1] + q.box[3]) / 2 / k + all[1], z: 0, sure: !q.lost }); o.tick();
    if (Math.abs(v.i - from) < (lost ? Math.ceil(every / 2) : every) && v.i !== end) continue;
    // The window goes along with the movement so far. What was lost is looked for around its last place, then everywhere.
    const p = wait[wait.length - 1], move = old && p.sure && lost % 2 === 0 ? [p.x - old[0], p.y - old[1]] : [0, 0], b: Bounds | null = seen && [seen.b[0] + move[0], seen.b[1] + move[1], seen.b[2] + move[0], seen.b[3] + move[1]], room = [1.6, 3, 6][Math.min(2, lost)];
    const bone = o.ride?.spot(v.i), at = lost && lost % 3 ? bone?.q : null, by: Bounds | null = at && first ? [at[0] - (first.b[2] - first.b[0]), at[1] - (first.b[3] - first.b[1]), at[0] + (first.b[2] - first.b[0]), at[1] + (first.b[3] - first.b[1])] : null;
    const crop: Rect = by ? windowFor(by, W, H) : b && !lost && roomIn(last.crop, b, W, H) ? last.crop : b && lost % 4 < 3 ? windowFor(b, W, H, room) : [0, 0, W, H], now = await cutter.next(v, last, crop, lost > 0), found = now.seen ? shapeOf(now.grid) : null, wrong = !!found && !!bone && slipped(found, bone, p); if (wrong) cutter.unlearn(); const shape = wrong ? null : found, spot = shape && spotNow(shape); if (spot && bone) { if (Math.hypot(spot[0] - bone.q[0], spot[1] - bone.q[1]) < bone.size * 0.25) on++; else off++; } last = wrong ? { ...now, seen: false } : now; o.place?.(now.crop);
    // Between the looks: the light tracker's way, bent so that it ends where the outline is. When it held on to something else, straight across.
    if (was && spot) { const bad = !wait.every((x) => x.sure) || Math.hypot(p.x - spot[0], p.y - spot[1]) > Math.max(spot[2], spot[3]) * 0.6; for (const w of wait) { const u = Math.abs((w.i - from) / (v.i - from)), m = was; out.set(w.i, spot.map((x, n) => (n > 1 || bad ? m[n] + (x - m[n]) * u : (n ? w.y : w.x) + (x - (n ? p.y : p.x)) * u)) as Spot); } } else {
      // It went between two looks. Where the light tracker saw it go too, what comes before that moment is still true.
      const m = was, gone = m ? wait.findIndex((x) => !x.sure) : 0; wait.forEach((w, n) => out.set(w.i, m && n < gone ? [w.x, w.y, m[2], m[3], m[4]] : null));
    }
    if (spot) { out.set(v.i, spot); seen = shape; old = spot; lost = 0; const [x0, y0, x1, y1] = into([spot[0], spot[1], spot[2], spot[3], 0]); light.b = [(x0 + x1) / 2, (y0 + y1) / 2, Math.max(8, x1 - x0), Math.max(8, y1 - y0)]; } else { out.set(v.i, null); lost++; }
    if (spot && shape) tell(v.i, shape, spot); else ends = null;
    was = spot; from = v.i; wait = [];
  }
  return out;
};
