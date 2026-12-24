// Corners of the picture, carried through a clip. A few hundred of them, spread over the whole picture; where one goes out of
// sight a new one is taken. Each is carried from picture to picture, then set against the picture it was first seen in, so that
// small errors do not add up. Nothing is decided here about what stands still and what walks: that comes out of the sums.
import { carry, drift, greyOf, type Grey, type Shot } from '../track/point';

/** One corner's way: its places in the pictures from, from + 1, ... in points of the copy. */
export interface Trail { from: number; xy: number[] }
export interface Trails { w: number; h: number; n: number; cuts: number[]; list: Trail[] } // cuts: numbers of pictures that begin a new shot

interface Live { t: Trail; x: number; y: number; vx: number; vy: number; ref: Grey[]; rx: number; ry: number; at: number }
const EVERY = 6, OLD = 45; // pictures between two looks for new corners; how long a first look is good for

/** The best corner of every cell of a grid that holds none yet, strongest first. */
const corners = (p: Grey, cell: number, taken: (x: number, y: number) => boolean): [number, number][] => {
  const { w, h, g } = p, r = 2, sw = w + 1, xx = new Float64Array(sw * (h + 1)), yy = new Float64Array(sw * (h + 1)), xy = new Float64Array(sw * (h + 1));
  for (let y = 0; y < h; y++) { let a = 0, b = 0, c = 0; for (let x = 0; x < w; x++) { const o = y * w + x, u = x && x < w - 1 ? g[o + 1] - g[o - 1] : 0, v = y && y < h - 1 ? g[o + w] - g[o - w] : 0; a += u * u; b += v * v; c += u * v; const s = (y + 1) * sw + x + 1; xx[s] = xx[s - sw] + a; yy[s] = yy[s - sw] + b; xy[s] = xy[s - sw] + c; } }
  const box = (t: Float64Array, x: number, y: number) => t[(y + r + 1) * sw + x + r + 1] - t[(y - r) * sw + x + r + 1] - t[(y + r + 1) * sw + x - r] + t[(y - r) * sw + x - r];
  const out: [number, number, number][] = [], m = 8;
  for (let cy = 0; cy * cell < h; cy++) for (let cx = 0; cx * cell < w; cx++) {
    let best = 0, bx = 0, by = 0; const x1 = Math.min(w - m, (cx + 1) * cell), y1 = Math.min(h - m, (cy + 1) * cell);
    for (let y = Math.max(m, cy * cell); y < y1; y++) for (let x = Math.max(m, cx * cell); x < x1; x++) {
      const a = box(xx, x, y), b = box(yy, x, y); if (a + b < best) continue; const c = box(xy, x, y), v = (a + b - Math.sqrt((a - b) * (a - b) + 4 * c * c)) / 2; if (v > best && !taken(x, y)) { best = v; bx = x; by = y; }
    }
    if (best > 25 * 14) out.push([bx, by, best]);
  }
  return out.sort((a, b) => b[2] - a[2]).map(([x, y]) => [x, y]);
};

export class TrailMaker {
  readonly out: Trails; private live: Live[] = []; private last?: Grey[]; private cell: number;
  constructor(w: number, h: number, private most = 320) { this.out = { w, h, n: 0, cuts: [], list: [] }; this.cell = Math.max(6, Math.round(Math.sqrt((w * h) / most) / 2)); }
  add(s: Shot) {
    const now = greyOf(s), i = this.out.n++, prev = this.last; this.last = now;
    if (prev) {
      const up = drift(prev, now, s.h * 0.25), low = drift(prev, now, s.h * 0.75), had = this.live.length, next: Live[] = [];
      for (const l of this.live) {
        // from where the whole picture went; when that fails, from the corner's own way
        const m = Math.max(0, Math.min(1, l.y / s.h * 2 - 0.5)); let q = carry(prev, now, l.x, l.y, l.x + up[0] + (low[0] - up[0]) * m, l.y + up[1] + (low[1] - up[1]) * m); if (!q || q[2] > 9) { const q2 = carry(prev, now, l.x, l.y, l.x + l.vx, l.y + l.vy); if (q2 && (!q || q2[2] < q[2])) q = q2; }
        if (!q || q[2] > 22 || !(Math.abs(q[0] - l.x) + Math.abs(q[1] - l.y) < 0.25 * s.h)) continue;
        const f = carry(l.ref, now, l.rx, l.ry, q[0], q[1], 2);
        if (f && f[2] < 14) { const d = Math.hypot(f[0] - q[0], f[1] - q[1]); if (d > 2.5) continue; q = f; } else if (l.at < i - 1) { l.ref = prev; l.rx = l.x; l.ry = l.y; l.at = i - 1; }
        l.vx = q[0] - l.x; l.vy = q[1] - l.y; l.x = q[0]; l.y = q[1]; l.t.xy.push(q[0], q[1]); next.push(l);
      }
      this.live = next;
      if (had > 20 && next.length < had * 0.12) { this.out.cuts.push(i); this.live = []; }
    }
    if (i % EVERY === 0 || this.live.length < this.most * 0.4) {
      const half = now[1] ?? now[0], k = now[1] ? 2 : 1, W = Math.ceil(half.w / this.cell) + 1, full = new Set<number>(), key = (x: number, y: number) => Math.floor(y / this.cell) * W + Math.floor(x / this.cell);
      this.live = this.live.filter((l) => { const o = key(l.x / k, l.y / k); if (full.has(o)) return false; full.add(o); if (i - l.at > OLD) { l.ref = now; l.rx = l.x; l.ry = l.y; l.at = i; } return true; });
      for (const [x, y] of corners(half, this.cell, (x, y) => full.has(key(x, y)))) { if (this.live.length >= this.most) break; const X = x * k + (k - 1) / 2, Y = y * k + (k - 1) / 2, t: Trail = { from: i, xy: [X, Y] }; this.out.list.push(t); this.live.push({ t, x: X, y: Y, vx: 0, vy: 0, ref: now, rx: X, ry: Y, at: i }); }
    }
  }
}
