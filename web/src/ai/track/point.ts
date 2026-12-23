// Follows any one spot of the picture by how it looks: a corner of a sign, the tip of a shoe, a stain on a wall. No model.
// A small colour patch around the spot is looked up in the next picture, first roughly, then to a part of a pixel. The first
// look is kept: whenever the spot still looks like it, small errors that added up are taken back. As the spot turns or comes
// nearer, further looks are kept beside it. When nothing looks right, the spot is hidden, and it is searched for until it shows again.
export interface Look { n: number; v: Float32Array } // n by n cells of red, green and blue, each colour with its mean taken out; length 1
export interface Eye { grab: (rect: readonly number[], n: number) => Uint8ClampedArray } // a square of the picture as n by n pixels
export interface Step { x: number; y: number; k: number; turn: number; sure: number } // k, turn: size and direction against the first picture

const N = 17, FINE = 25;
const cellsOf = (e: Eye, x: number, y: number, half: number, n: number): Float32Array => { const d = e.grab([x - half, y - half, half * 2, half * 2], n), v = new Float32Array(n * n * 3); for (let i = 0, j = 0; j < v.length; i += 4) { v[j++] = d[i]; v[j++] = d[i + 1]; v[j++] = d[i + 2]; } return v; };
/** Weights that fall off to the rim, so that what lies behind the spot counts less. */
const bell = (n: number) => { const w = new Float32Array(n * n), m = (n - 1) / 2; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) w[y * n + x] = Math.exp(-((x - m) ** 2 + (y - m) ** 2) / (2 * (n * 0.27) ** 2)); let s = 0; for (const q of w) s += q; return w.map((q) => q / s); };
const BELL = new Map<number, Float32Array>(), bellOf = (n: number) => { let b = BELL.get(n); if (!b) BELL.set(n, (b = bell(n))); return b; };
/** A patch made ready for comparing: means out, weighted, of length one. `flat`: how much there is to see in it. */
const ready = (v: Float32Array, W: number, x0: number, y0: number, n: number, out: Float32Array): number => {
  const b = bellOf(n); let r = 0, g = 0, u = 0; for (let y = 0; y < n; y++) for (let x = 0, o = ((y0 + y) * W + x0) * 3; x < n; x++, o += 3) { const w = b[y * n + x]; r += v[o] * w; g += v[o + 1] * w; u += v[o + 2] * w; }
  let s = 0; for (let y = 0, i = 0; y < n; y++) for (let x = 0, o = ((y0 + y) * W + x0) * 3; x < n; x++, o += 3) { const w = b[y * n + x], q = Math.sqrt(w), a = (v[o] - r) * q, c = (v[o + 1] - g) * q, d = (v[o + 2] - u) * q; out[i++] = a; out[i++] = c; out[i++] = d; s += a * a + c * c + d * d; }
  const l = Math.sqrt(s); if (l > 1e-6) for (let i = 0; i < out.length; i++) out[i] /= l; return Math.sqrt(s / 3);
};
const dot = (a: Float32Array, b: Float32Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const lookAt = (e: Eye, x: number, y: number, half: number, n: number): { look: Look; plain: number } => { const v = new Float32Array(n * n * 3), plain = ready(cellsOf(e, x, y, half, n), n, 0, 0, n, v); return { look: { n, v }, plain }; };
/** The top of a hill from three heights beside each other. */
const top = (a: number, b: number, c: number) => { const d = a - 2 * b + c; return d < -1e-6 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * d))) : 0; };
interface Hit { x: number; y: number; v: number; next: number } // next: the best other place, some way off
/** Looks for some looks of a spot around (x, y), up to `reach` cells away. */
const search = (e: Eye, looks: { l: Look; w: number }[], x: number, y: number, half: number, reach: number, pull: number): Hit => {
  const n = looks[0].l.n, W = n + 2 * reach, cell = (2 * half) / n, v = cellsOf(e, x, y, (W * cell) / 2, W), m = 2 * reach + 1, map = new Float32Array(m * m), p = new Float32Array(n * n * 3); let best = -2, bx = 0, by = 0;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { ready(v, W, i, j, n, p); let s = -1; for (const { l, w } of looks) s = Math.max(s, dot(l.v, p) * w); map[j * m + i] = s; const q = s - (pull * Math.hypot(i - reach, j - reach)) / reach; if (q > best) { best = q; bx = i; by = j; } }
  const at = (i: number, j: number) => map[Math.max(0, Math.min(m - 1, j)) * m + Math.max(0, Math.min(m - 1, i))], c = at(bx, by), dx = top(at(bx - 1, by), c, at(bx + 1, by)), dy = top(at(bx, by - 1), c, at(bx, by + 1)); let next = -1; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) if (Math.max(Math.abs(i - bx), Math.abs(j - by)) > n * 0.35) next = Math.max(next, map[j * m + i]);
  return { x: x + (bx + dx - reach) * cell, y: y + (by + dy - reach) * cell, v: c, next };
};

/** How well a spot can be followed: 0 for clear sky, 1 and more for a corner. Along a plain edge a patch can slide, so that counts as little. */
export const gripOf = (e: Eye, x: number, y: number, S: number): number => {
  const n = 25, half = S * 0.03, v = cellsOf(e, x, y, half, n), b = bellOf(n); let xx = 0, yy = 0, xy = 0;
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) for (let c = 0; c < 3; c++) { const o = (j * n + i) * 3 + c, gx = (v[o + 3] - v[o - 3]) / 2, gy = (v[o + n * 3] - v[o - n * 3]) / 2, w = b[j * n + i]; xx += gx * gx * w; yy += gy * gy * w; xy += gx * gy * w; }
  const d = Math.hypot(xx - yy, 2 * xy), small = (xx + yy - d) / 2; return Math.sqrt(small / 3) / 4;
};
/** The place nearby that can be followed best, or null if there is none better. */
export const betterSpot = (e: Eye, x: number, y: number, S: number): [number, number] | null => { const here = gripOf(e, x, y, S); let best = Math.max(1, here * 1.6), at: [number, number] | null = null; for (let r = 1; r <= 4; r++) for (let k = 0; k < 6 * r; k++) { const a = (k / (6 * r)) * 6.2832, X = x + Math.cos(a) * r * S * 0.02, Y = y + Math.sin(a) * r * S * 0.02, g = gripOf(e, X, Y, S) * (1 - r * 0.08); if (g > best) { best = g; at = [X, Y]; } } return at; };

export class PointTracker {
  private x = 0; private y = 0; private vx = 0; private vy = 0; private half = 0; private S: number; lost = 0;
  private keep: { rough: Look; fine: Look }[] = []; private now: { rough: Look; fine: Look } | null = null;
  constructor(S: number) { this.S = S; }
  /** `S`: the shorter side of the picture. */
  start(e: Eye, x: number, y: number) {
    this.x = x; this.y = y; this.vx = this.vy = 0; this.lost = 0;
    // As small as can be, so that nothing beside the spot joins in, but large enough to hold on to.
    const S = this.S; this.half = S * 0.028; for (const h of [0.022, 0.03, 0.04, 0.055]) { this.half = S * h; if (lookAt(e, x, y, this.half, N).plain > 9) break; }
    this.keep = [this.see(e, x, y)]; this.now = this.keep[0];
  }
  private see(e: Eye, x: number, y: number) { return { rough: lookAt(e, x, y, this.half * 1.5, N).look, fine: lookAt(e, x, y, this.half, FINE).look }; }
  next(e: Eye): Step {
    const old = this.keep.map((l) => ({ l: l.rough, w: 1 })), px = this.x + this.vx, py = this.y + this.vy, H = this.half * 1.5, all = this.now ? [{ l: this.now.rough, w: 1.02 }, ...old] : old;
    let hit: Hit, X: number, Y: number, v: number;
    if (!this.lost) { hit = search(e, all, px, py, H, 11, 0.12); if (hit.v < 0.72) { const far = search(e, all, px, py, H, 24, 0.12); if (far.v > hit.v + 0.05) hit = far; } }
    else { // Lost: around the last place, wider and wider, and now and then everywhere.
      const wide = Math.min(40, 14 + this.lost * 2); hit = search(e, old, this.x, this.y, H, wide, 0.05);
    }
    // To a part of a pixel, against the latest look, then pulled to the oldest look that still fits.
    const f = search(e, [...(this.now && !this.lost ? [{ l: this.now.fine, w: 1 }] : []), ...this.keep.map((l) => ({ l: l.fine, w: 1 }))], hit.x, hit.y, this.half, 5, 0.03); X = f.x; Y = f.y; v = f.v;
    for (const l of this.keep) { const a = search(e, [{ l: l.fine, w: 1 }], X, Y, this.half, 4, 0.03); if (a.v > 0.8) { X = a.x; Y = a.y; v = Math.max(v, a.v); break; } }
    const good = this.lost ? v > 0.8 && hit.v > 0.75 && hit.next < hit.v - 0.04 : v > 0.55 && hit.v > 0.45;
    if (!good) { this.lost++; this.vx *= 0.6; this.vy *= 0.6; if (this.lost < 4) { this.x += this.vx; this.y += this.vy; } return { x: this.x, y: this.y, k: 1, turn: 0, sure: 0 }; }
    if (this.lost) { this.vx = this.vy = 0; } else { this.vx = this.vx * 0.3 + (X - this.x) * 0.7; this.vy = this.vy * 0.3 + (Y - this.y) * 0.7; }
    this.lost = 0; this.x = X; this.y = Y; this.now = this.see(e, X, Y);
    if (Math.max(...this.keep.map((l) => dot(l.fine.v, this.now!.fine.v))) < 0.78 && v > 0.85) { this.keep.push(this.now); if (this.keep.length > 8) this.keep.splice(1, 1); }
    return { x: X, y: Y, k: 1, turn: 0, sure: v };
  }
}
