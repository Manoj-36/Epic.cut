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

/** An outline in five numbers: its middle, its size, and for something long its direction, which has no front or back. */
interface Shape { x: number; y: number; size: number; way: number; long: number; b: Bounds }
export const shapeOf = (g: Grid): Shape | null => {
  const b = boundsOf(g); if (!b) return null; const { n, v, rect: [X, Y, W, H] } = g; let m = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0;
  for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) { const w = v[i]; if (w < 0.3) continue; const p = ((k + 0.5) / n) * W, q = ((j + 0.5) / n) * H; m += w; x += w * p; y += w * q; xx += w * p * p; yy += w * q * q; xy += w * p * q; }
  x /= m; y /= m; xx = xx / m - x * x; yy = yy / m - y * y; xy = xy / m - x * y; const d = Math.hypot(xx - yy, 2 * xy), big = (xx + yy + d) / 2, small = Math.max(1e-6, (xx + yy - d) / 2);
  return { x: X + x, y: Y + y, size: Math.sqrt((m * W * H) / (n * n)), way: Math.atan2(2 * xy, xx - yy) / 2, long: Math.sqrt(big / small), b };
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
 * look to the next. `side`: size of the copies for the light tracker, over a square around the whole picture.
 */
export const followThing = async (o: { cutter: Cutter; light: ObjectTracker; views: AsyncIterable<View>; mark: Marked; box: Box; W: number; H: number; end: number; every: number; side: number; place?: (r: Rect) => void; tick: () => void }): Promise<Map<number, Spot | null>> => {
  const { cutter, light, box, W, H, end, every, side } = o, out = new Map<number, Spot | null>(), s = Math.max(W, H), all: Rect = [(W - s) / 2, (H - s) / 2, s, s], k = side / s, small = (v: View) => ({ data: v.grab(all, side), width: side, height: side }), into = (q: Spot): Box => [(q[0] - q[2] / 2 - all[0]) * k, (q[1] - q[3] / 2 - all[1]) * k, (q[0] + q[2] / 2 - all[0]) * k, (q[1] + q[3] / 2 - all[1]) * k];
  const first = shapeOf(o.mark.grid); let last: Parameters<Cutter['next']>[1] = o.mark, from = -1, was: Spot | null = null, old: Spot | null = null, turn = 0, seen = first, lost = 0, wait: { i: number; x: number; y: number; z: number; sure: boolean }[] = [];
  const spotNow = (q: Shape): Spot => { if (first && first.long > LONG && q.long > LONG) { let d = q.way - first.way - turn; d -= Math.PI * Math.round(d / Math.PI); turn += d; } return carried(box, first!, q, turn); };
  for await (const v of o.views) {
    if (from < 0) { from = v.i; was = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2, box[2] - box[0], box[3] - box[1], 0]; old = was; out.set(v.i, was); light.start(small(v), into(was)); o.place?.(last.crop); continue; }
    if (!first) { out.set(v.i, null); o.tick(); continue; }
    const q = await light.next(small(v), { smooth: false }); wait.push({ i: v.i, x: (q.box[0] + q.box[2]) / 2 / k + all[0], y: (q.box[1] + q.box[3]) / 2 / k + all[1], z: 0, sure: !q.lost }); o.tick();
    if (Math.abs(v.i - from) < (lost ? Math.ceil(every / 2) : every) && v.i !== end) continue;
    // The window goes along with the movement so far. What was lost is looked for around its last place, then everywhere.
    const p = wait[wait.length - 1], move = old && p.sure && lost % 2 === 0 ? [p.x - old[0], p.y - old[1]] : [0, 0], b: Bounds | null = seen && [seen.b[0] + move[0], seen.b[1] + move[1], seen.b[2] + move[0], seen.b[3] + move[1]], room = [1.6, 3, 6][Math.min(2, lost)];
    const crop: Rect = b && !lost && roomIn(last.crop, b, W, H) ? last.crop : b && lost % 4 < 3 ? windowFor(b, W, H, room) : [0, 0, W, H], now = await cutter.next(v, last, crop, lost > 0), shape = now.seen ? shapeOf(now.grid) : null, spot = shape && spotNow(shape); last = now; o.place?.(now.crop);
    // Between the looks: the light tracker's way, bent so that it ends where the outline is. When it held on to something else, straight across.
    if (was && spot) { const bad = !wait.every((x) => x.sure) || Math.hypot(p.x - spot[0], p.y - spot[1]) > Math.max(spot[2], spot[3]) * 0.6; for (const w of wait) { const u = Math.abs((w.i - from) / (v.i - from)), m = was; out.set(w.i, spot.map((x, n) => (n > 1 || bad ? m[n] + (x - m[n]) * u : (n ? w.y : w.x) + (x - (n ? p.y : p.x)) * u)) as Spot); } } else for (const w of wait) out.set(w.i, null);
    if (spot) { out.set(v.i, spot); seen = shape; old = spot; lost = 0; const [x0, y0, x1, y1] = into([spot[0], spot[1], spot[2], spot[3], 0]); light.b = [(x0 + x1) / 2, (y0 + y1) / 2, Math.max(8, x1 - x0), Math.max(8, y1 - y0)]; } else { out.set(v.i, null); lost++; }
    was = spot; from = v.i; wait = [];
  }
  return out;
};
