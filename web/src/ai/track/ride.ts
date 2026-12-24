// Something marked on a person: the middle of the trunk, a hand, a cap, a watch. Its outline is lost when an arm or the
// back covers it, and a part such as the trunk has no outline of its own at all. But the body model knows where the joints
// are, so the marked place is written down against the nearest bone and rides along with it. Positions only.
import type { Spot } from '../../core/follow.ts';
import type { Body } from './lib/body-track.js';
import type { Box } from './lib/track-common.js';

/** A bone in one picture: where it begins, which way it points, how large the person is, and how surely it shows. */
export interface Bone { x: number; y: number; way: number; size: number; seen: number }
// From which joints to which, how far around it still belongs to it (in sizes of the person), and which joints must show.
const BONES: { from: number[]; to: number[]; wide: number; joints: number[]; point?: boolean }[] = [
  { from: [0, 7, 8], to: [11, 12], wide: 0.3, joints: [7, 8, 0], point: true }, // the head
  { from: [15, 19], to: [13], wide: 0.16, joints: [15, 19], point: true }, { from: [16, 20], to: [14], wide: 0.16, joints: [16, 20], point: true }, // the hands
  { from: [11, 12], to: [23, 24], wide: 0.32, joints: [11, 12, 23, 24] },
  { from: [11], to: [13], wide: 0.12, joints: [11, 13] }, { from: [12], to: [14], wide: 0.12, joints: [12, 14] }, { from: [13], to: [15], wide: 0.1, joints: [13, 15] }, { from: [14], to: [16], wide: 0.1, joints: [14, 16] },
  { from: [23], to: [25], wide: 0.16, joints: [23, 25] }, { from: [24], to: [26], wide: 0.16, joints: [24, 26] }, { from: [25], to: [27], wide: 0.12, joints: [25, 27] }, { from: [26], to: [28], wide: 0.12, joints: [26, 28] },
  { from: [29, 31], to: [27], wide: 0.14, joints: [29, 31], point: true }, { from: [30, 32], to: [28], wide: 0.14, joints: [30, 32], point: true },
];
export const HANDS = [1, 2]; // their numbers in this list
const mid = (b: Body, l: number[]): [number, number] => { let x = 0, y = 0; for (const i of l) { x += b.points[3 * i]; y += b.points[3 * i + 1]; } return [x / l.length, y / l.length]; };

/** The bone that a place on the picture belongs to, by its number. Null when it is not on this person. `off`: how far beside it. */
export const boneAt = (b: Body, x: number, y: number): { n: number; off: number } | null => {
  let best: { n: number; off: number } | null = null;
  for (const [n, q] of BONES.entries()) {
    if (Math.min(...q.joints.map((i) => b.seen[i])) < 0.2) continue; const [x0, y0] = mid(b, q.from), [x1, y1] = mid(b, q.to), l = (x1 - x0) ** 2 + (y1 - y0) ** 2, u = q.point || !l ? 0 : Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / l));
    const off = Math.hypot(x0 + (x1 - x0) * u - x, y0 + (y1 - y0) * u - y) / (q.wide * b.size); if (off < 1 && (!best || off < best.off)) best = { n, off };
  }
  return best;
};
/** That bone in a picture that is `k` times the size of the file's. */
export const boneOf = (b: Body, n: number, k = 1): Bone => { const q = BONES[n], [x, y] = mid(b, q.from), [X, Y] = mid(b, q.to); return { x: x / k, y: y / k, way: Math.atan2(Y - y, X - x), size: b.size / k, seen: Math.min(...q.joints.map((i) => b.seen[i])) }; };

const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
const turned = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

/** The marked frame on its bone, from picture to picture. */
export class Ride {
  private at = new Map<number, Bone>(); private from: Bone; private box: Box; private step: number; private u: number; private v: number;
  /** `step`: from one picture with a body to the next. */
  constructor(first: Bone, box: Box, step: number) { this.from = first; this.box = box; this.step = step; [this.u, this.v] = this.local(first, (box[0] + box[2]) / 2, (box[1] + box[3]) / 2); }
  put(i: number, b: Bone) { this.at.set(i, b); }
  private local(b: Bone, x: number, y: number): [number, number] { const c = Math.cos(b.way), s = Math.sin(b.way), p = x - b.x, q = y - b.y; return [(p * c + q * s) / b.size, (q * c - p * s) / b.size]; }
  /** One wild answer changes nothing: the middle one of five counts. */
  private calm(i: number): Bone | null {
    const own = this.at.get(i); if (!own) return null; const near = [-2, -1, 0, 1, 2].flatMap((k) => this.at.get(i + k * this.step) ?? []), m = (f: (b: Bone) => number) => median(near.map(f));
    return { x: m((b) => b.x), y: m((b) => b.y), way: own.way + m((b) => turned(b.way - own.way)), size: m((b) => b.size), seen: m((b) => b.seen) };
  }
  private bone(i: number): Bone | null {
    const own = this.calm(i); if (own) return own; let a = i, b = i; const S = this.step; while (a > i - S * 3 && !this.at.has(a)) a--; while (b < i + S * 3 && !this.at.has(b)) b++;
    const p = this.calm(a), q = this.calm(b); if (!p || !q) return null; const u = (i - a) / (b - a), m = (x: number, y: number) => x + (y - x) * u; return { x: m(p.x, q.x), y: m(p.y, q.y), way: p.way + turned(q.way - p.way) * u, size: m(p.size, q.size), seen: Math.min(p.seen, q.seen) };
  }
  /** Where the marked frame is in picture `i` if it stayed on its bone, and how surely that bone shows. */
  spot(i: number): { q: Spot; seen: number; size: number } | null {
    const b = this.bone(i); if (!b) return null; const c = Math.cos(b.way), s = Math.sin(b.way), k = b.size / this.from.size, u = this.u * b.size, v = this.v * b.size;
    return { q: [b.x + u * c - v * s, b.y + u * s + v * c, (this.box[2] - this.box[0]) * k, (this.box[3] - this.box[1]) * k, turned(b.way - this.from.way)], seen: b.seen, size: b.size };
  }
  /**
   * Fills the pictures in which the outline was lost, as long as the thing had stayed on its bone and the bone shows. What
   * the two did not agree on at the rims of a gap is spread over it. At the end of a clip it is trusted for `most` pictures.
   */
  fill(l: Map<number, Spot | null>, most: number): void {
    const no = [...l.keys()].sort((a, b) => a - b), off = (i: number): [number, number] | null => { const q = l.get(i), r = this.spot(i); return q && r ? [q[0] - r.q[0], q[1] - r.q[1]] : null; }, true_ = (i: number) => { const d = off(i), r = this.spot(i); return !!d && !!r && Math.hypot(...d) < r.size * 0.2; };
    for (let n = 0; n < no.length; n++) {
      if (l.get(no[n])) continue; let e = n; while (e < no.length && !l.get(no[e])) e++; const a = n - 1, z = e, before = a >= 0 && true_(no[a]), after = z < no.length && true_(no[z]), end = (a < 0 || z >= no.length) && e - n <= most;
      if ((before && after) || (end && (before || after))) { const p = before ? off(no[a])! : off(no[z])!, q = after ? off(no[z])! : p; for (let k = n; k < e; k++) { const r = this.spot(no[k]); if (!r || r.seen < 0.3) continue; const u = (k - a) / (z - a), w = l.get(no[Math.max(0, a)]) ?? r.q; l.set(no[k], [r.q[0] + p[0] + (q[0] - p[0]) * u, r.q[1] + p[1] + (q[1] - p[1]) * u, w[2], w[3], w[4]]); } }
      n = e;
    }
  }
}
