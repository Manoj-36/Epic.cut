// Follows any one spot of the picture by how it looks: a corner of a sign, the heel of a shoe, a stain on a wall. No model.
// Three things hold on to it together. Small corners around the spot are carried from picture to picture by their light and
// shade, and vote on how the surface moves. The spot's own colour patch is then looked for close to where they say, down to
// a part of a pixel, and set against the first look, so that small errors do not add up. And corners that turn out to belong to
// something else, such as the hill behind a hand, lose their vote. When nothing looks right the spot is hidden, and it is searched
// for until it shows again.
/** One picture: four bytes a point, upright. */
export interface Shot { w: number; h: number; d: Uint8ClampedArray }
export interface Step { x: number; y: number; k: number; turn: number; sure: number } // k, turn: size and direction (radians) against the first picture; sure 0: not seen

// ---------- light and shade, in three sizes ----------
export interface Grey { w: number; h: number; g: Float32Array }
export const greyOf = (s: Shot): Grey[] => {
  const { w, h, d } = s, g = new Float32Array(w * h); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = d[j] * 0.299 + d[j + 1] * 0.587 + d[j + 2] * 0.114;
  const out: Grey[] = [{ w, h, g }];
  while (out.length < 4 && Math.min(out[out.length - 1].w, out[out.length - 1].h) > 60) {
    const p = out[out.length - 1], W = p.w >> 1, H = p.h >> 1, q = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * 2 * p.w + x * 2; q[y * W + x] = (p.g[i] + p.g[i + 1] + p.g[i + p.w] + p.g[i + p.w + 1]) / 4; }
    out.push({ w: W, h: H, g: q });
  }
  return out;
};
const R = 5, M = 2 * R + 1, A = new Float32Array(M * M), GX = new Float32Array(M * M), GY = new Float32Array(M * M);
const inside = (p: Grey, x: number, y: number, m: number) => x > m && y > m && x < p.w - m - 2 && y < p.h - m - 2;
/** Carries one small window from picture a to picture b. Null when it cannot be told. */
export const carry = (a: Grey[], b: Grey[], x: number, y: number, gx: number, gy: number, levels = a.length): [number, number, number] | null => {
  let dx = (gx - x), dy = (gy - y), err = 255; const top = Math.min(levels, a.length) - 1; dx /= 2 ** top; dy /= 2 ** top;
  for (let l = top; l >= 0; l--) {
    const p = a[l], q = b[l], s = 1 / 2 ** l, px = (x + 0.5) * s - 0.5, py = (y + 0.5) * s - 0.5;
    if (l < top) { dx *= 2; dy *= 2; }
    if (!inside(p, px, py, R + 1)) { if (l) continue; return null; }
    const ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy, w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy, W = p.w, g = p.g;
    let xx = 0, yy = 0, xy = 0;
    for (let j = 0, k = 0; j < M; j++) for (let i = 0; i < M; i++, k++) {
      const o = (iy + j - R) * W + ix + i - R; A[k] = g[o] * w00 + g[o + 1] * w10 + g[o + W] * w01 + g[o + W + 1] * w11;
      const u = (g[o + 1] - g[o - 1]) * w00 + (g[o + 2] - g[o]) * w10 + (g[o + W + 1] - g[o + W - 1]) * w01 + (g[o + W + 2] - g[o + W]) * w11, v = (g[o + W] - g[o - W]) * w00 + (g[o + W + 1] - g[o - W + 1]) * w10 + (g[o + 2 * W] - g[o]) * w01 + (g[o + 2 * W + 1] - g[o + 1]) * w11;
      GX[k] = u / 2; GY[k] = v / 2; xx += u * u / 4; yy += v * v / 4; xy += u * v / 4;
    }
    const det = xx * yy - xy * xy, small = (xx + yy - Math.hypot(xx - yy, 2 * xy)) / 2; if (small < M * M * 0.6) { if (l) continue; return null; }
    const t = q.g, V = q.w;
    for (let n = 0; n < 12; n++) {
      const X = px + dx, Y = py + dy; if (!inside(q, X, Y, R)) { if (l) break; return null; }
      const jx = Math.floor(X), jy = Math.floor(Y), ex = X - jx, ey = Y - jy, v00 = (1 - ex) * (1 - ey), v10 = ex * (1 - ey), v01 = (1 - ex) * ey, v11 = ex * ey; let bx = 0, by = 0, e = 0;
      for (let j = 0, k = 0; j < M; j++) for (let i = 0; i < M; i++, k++) { const o = (jy + j - R) * V + jx + i - R, r = A[k] - (t[o] * v00 + t[o + 1] * v10 + t[o + V] * v01 + t[o + V + 1] * v11); bx += r * GX[k]; by += r * GY[k]; e += Math.abs(r); }
      const mx = (yy * bx - xy * by) / det, my = (xx * by - xy * bx) / det; dx += mx; dy += my; err = e / (M * M); if (mx * mx + my * my < 0.0009) break;
    }
  }
  return [x + dx, y + dy, err];
};
/** How much of a corner there is at a place: the smaller of the two slopes. */
const cornerAt = (p: Grey, x: number, y: number, r: number) => { let xx = 0, yy = 0, xy = 0; for (let j = y - r; j <= y + r; j++) for (let i = x - r, o = j * p.w + i; i <= x + r; i++, o++) { const u = p.g[o + 1] - p.g[o - 1], v = p.g[o + p.w] - p.g[o - p.w]; xx += u * u; yy += v * v; xy += u * v; } return (xx + yy - Math.hypot(xx - yy, 2 * xy)) / 2 / (2 * r + 1) ** 2; };

// ---------- how a spot looks ----------
interface Look { n: number; v: Float32Array } // n by n cells of red, green and blue, means taken out, weighted, length 1
const CORE = 0.024, WIDE = 2.4, N = 21, bells = new Map<number, Float32Array>();
/** Weights that fall off to the rim, so that what lies behind the spot counts less. */
const bell = (n: number) => { let b = bells.get(n); if (!b) { b = new Float32Array(n * n); const m = (n - 1) / 2; let s = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) s += b[y * n + x] = Math.exp(-((x - m) ** 2 + (y - m) ** 2) / (2 * (n * 0.27) ** 2)); for (let i = 0; i < b.length; i++) b[i] /= s; bells.set(n, b); } return b; };
/** n by n cells of `size` points each around a place, turned by `turn`; each cell is the mean of the points under it, near enough. */
const cells = (s: Shot, x: number, y: number, size: number, turn: number, n: number, v: Float32Array) => {
  const c = Math.cos(turn) * size, q = Math.sin(turn) * size, m = (n - 1) / 2, sub = size > 1.4 ? 2 : 1, { w, h, d } = s; v.fill(0);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 3) for (let a = 0; a < sub * sub; a++) {
    const u = i - m + (sub > 1 ? (a & 1) * 0.5 - 0.25 : 0), t = j - m + (sub > 1 ? (a >> 1) * 0.5 - 0.25 : 0), X = Math.max(0, Math.min(w - 1.001, x + u * c - t * q)), Y = Math.max(0, Math.min(h - 1.001, y + u * q + t * c)), ix = X | 0, iy = Y | 0, fx = X - ix, fy = Y - iy, o = (iy * w + ix) * 4, r = o + w * 4, w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
    v[k] += d[o] * w00 + d[o + 4] * w10 + d[r] * w01 + d[r + 4] * w11; v[k + 1] += d[o + 1] * w00 + d[o + 5] * w10 + d[r + 1] * w01 + d[r + 5] * w11; v[k + 2] += d[o + 2] * w00 + d[o + 6] * w10 + d[r + 2] * w01 + d[r + 6] * w11;
  }
  if (sub > 1) for (let i = 0; i < v.length; i++) v[i] /= 4;
};
/** Makes a patch out of a larger sheet of cells ready for comparing. Gives back how much there is to see in it. */
const ready = (v: Float32Array, W: number, x0: number, y0: number, n: number, out: Float32Array): number => {
  const b = bell(n); let r = 0, g = 0, u = 0; for (let y = 0; y < n; y++) for (let x = 0, o = ((y0 + y) * W + x0) * 3; x < n; x++, o += 3) { const w = b[y * n + x]; r += v[o] * w; g += v[o + 1] * w; u += v[o + 2] * w; }
  let s = 0; for (let y = 0, i = 0; y < n; y++) for (let x = 0, o = ((y0 + y) * W + x0) * 3; x < n; x++, o += 3) { const q = Math.sqrt(b[y * n + x]), a = (v[o] - r) * q, c = (v[o + 1] - g) * q, d = (v[o + 2] - u) * q; out[i++] = a; out[i++] = c; out[i++] = d; s += a * a + c * c + d * d; }
  const l = Math.sqrt(s); if (l > 1e-6) for (let i = 0; i < out.length; i++) out[i] /= l; return Math.sqrt(s / 3);
};
const dot = (a: Float32Array, b: Float32Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const lookAt = (s: Shot, x: number, y: number, size: number, turn: number): { l: Look; plain: number } => { const v = new Float32Array(N * N * 3), o = new Float32Array(N * N * 3); cells(s, x, y, size, turn, N, v); return { plain: ready(v, N, 0, 0, N, o), l: { n: N, v: o } }; };
const peak = (a: number, b: number, c: number) => { const d = a - 2 * b + c; return d < -1e-6 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * d))) : 0; };
interface Hit { x: number; y: number; v: number; next: number } // next: the best place some way off
/** Looks for some looks around a place, up to `reach` cells away. */
const search = (s: Shot, looks: Look[], x: number, y: number, size: number, turn: number, reach: number, pull: number): Hit => {
  const W = N + 2 * reach, v = new Float32Array(W * W * 3), m = 2 * reach + 1, map = new Float32Array(m * m).fill(-1), p = new Float32Array(N * N * 3); cells(s, x, y, size, turn, W, v); let best = -9, bx = reach, by = reach;
  const see = (i: number, j: number) => { ready(v, W, i, j, N, p); let q = -1; for (const l of looks) q = Math.max(q, dot(l.v, p)); map[j * m + i] = q; const r = q - (pull * Math.hypot(i - reach, j - reach)) / Math.max(1, reach); if (r > best) { best = r; bx = i; by = j; } };
  const st = reach > 6 ? 2 : 1; for (let j = 0; j < m; j += st) for (let i = 0; i < m; i += st) see(i, j);
  if (st > 1) { const cx = bx, cy = by; for (let j = Math.max(0, cy - 1); j <= Math.min(m - 1, cy + 1); j++) for (let i = Math.max(0, cx - 1); i <= Math.min(m - 1, cx + 1); i++) if (map[j * m + i] === -1) see(i, j); }
  const at = (i: number, j: number) => { const o = map[Math.max(0, Math.min(m - 1, j)) * m + Math.max(0, Math.min(m - 1, i))]; return o === -1 ? map[by * m + bx] - 0.05 : o; }, c = map[by * m + bx], dx = peak(at(bx - 1, by), c, at(bx + 1, by)), dy = peak(at(bx, by - 1), c, at(bx, by + 1)); let next = -1;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) if (Math.max(Math.abs(i - bx), Math.abs(j - by)) > N * 0.35) next = Math.max(next, map[j * m + i]);
  const u = (bx + dx - reach) * size, w = (by + dy - reach) * size, C = Math.cos(turn), S = Math.sin(turn); return { x: x + u * C - w * S, y: y + u * S + w * C, v: c, next };
};

// ---------- is it a good spot ----------
/** How well a spot can be followed: 0 for clear sky, 1 and more for a corner. Along a plain edge a patch can slide, so that counts as little. */
export const gripOf = (s: Shot, x: number, y: number): number => {
  const S = Math.min(s.w, s.h), v = new Float32Array(N * N * 3), b = bell(N); cells(s, x, y, (S * 0.06) / N, 0, N, v); let xx = 0, yy = 0, xy = 0;
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) for (let c = 0; c < 3; c++) { const o = (j * N + i) * 3 + c, gx = (v[o + 3] - v[o - 3]) / 2, gy = (v[o + N * 3] - v[o - N * 3]) / 2, w = b[j * N + i]; xx += gx * gx * w; yy += gy * gy * w; xy += gx * gy * w; }
  return Math.sqrt((xx + yy - Math.hypot(xx - yy, 2 * xy)) / 6) / 4;
};
/** The place nearby that can be followed best, or null if there is none that is clearly better. */
export const betterSpot = (s: Shot, x: number, y: number): [number, number] | null => {
  const S = Math.min(s.w, s.h), here = gripOf(s, x, y); let best = Math.max(1, here * 1.6), at: [number, number] | null = null;
  for (let r = 1; r <= 6; r++) for (let k = 0; k < 6 * r; k++) { const a = k / (6 * r) * 6.2832, X = x + Math.cos(a) * r * S * 0.022, Y = y + Math.sin(a) * r * S * 0.022; if (X < S * 0.03 || Y < S * 0.03 || X > s.w - S * 0.03 || Y > s.h - S * 0.03) continue; const g = gripOf(s, X, Y) * (1 - r * 0.05); if (g > best) { best = g; at = [X, Y]; } }
  return at;
};

/** How the picture around a height moved: the middle one of a few corners from side to side. Near ground and far hills move differently. */
export const drift = (a: Grey[], b: Grey[], at: number): [number, number] => {
  const p = a[0], xs: number[] = [], ys: number[] = [];
  for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) { let best = 40, X = 0, Y = 0; const x0 = Math.round(((i + 0.5) / 4) * p.w), y0 = Math.round(Math.max(p.w * 0.04, Math.min(p.h - p.w * 0.04, at)) + ((j - 2.5) / 6) * p.w * 0.5); for (let v = -20; v <= 20; v += 10) for (let u = -20; u <= 20; u += 10) { const x = x0 + u, y = y0 + v; if (x < 9 || y < 9 || x > p.w - 10 || y > p.h - 10) continue; const q = cornerAt(p, x, y, 2); if (q > best) { best = q; X = x; Y = y; } } if (best > 40) { const f = carry(a, b, X, Y, X, Y); if (f && f[2] < 18) { xs.push(f[0] - X); ys.push(f[1] - Y); } } }
  const mid = (l: number[]) => l.sort((q, r) => q - r)[l.length >> 1] ?? 0; return xs.length > 4 ? [mid(xs), mid(ys)] : [0, 0];
};

// ---------- following ----------
interface Peg { x: number; y: number; u: number; v: number; w: number; age: number } // u, v: where it sits on the thing, against the spot, in the size and direction of the first picture; w: how far it is trusted
export class PointTracker {
  private x = 0; private y = 0; private k = 1; private turn = 0; private S = 480; private size = 1; private last: Grey[] | null = null;
  private pegs: Peg[] = []; private keep: Look[] = []; private round: Look[] = []; private core: Look | null = null; private alive: number[] = []; private now: Look | null = null; lost = 0; private age = 0; private world = 0.5; /* how much it goes along with the whole picture: 1 for a hill, 0 for a hand */ private home: [number, number] = [0, 0]; /* where it was seen last */ private vx = 0; private vy = 0; private plain = 0;

  start(s: Shot, x: number, y: number) {
    this.S = Math.min(s.w, s.h); this.x = x; this.y = y; this.k = 1; this.turn = 0; this.lost = this.age = 0; this.world = 0.5; this.vx = this.vy = 0;
    // As small as can be, so that nothing beside the spot joins in, but large enough to hold on to.
    for (const h of [0.02, 0.028, 0.038, 0.052]) { this.size = (this.S * h * 2) / N; this.plain = lookAt(s, x, y, this.size, 0).plain; if (this.plain > 9) break; }
    this.keep = [lookAt(s, x, y, this.size, 0).l]; this.round = [lookAt(s, x, y, this.size * WIDE, 0).l]; this.alive = []; this.core = lookAt(s, x, y, (this.S * CORE) / N, 0).l; this.now = this.keep[0]; this.last = greyOf(s); this.pegs = []; this.sow(this.last);
  }
  /** The person put the spot right: goes on from there, and knows its earlier looks as well. */
  again(s: Shot, x: number, y: number) { const was = this.keep, far = this.round, k = this.k, turn = this.turn; this.start(s, x, y); this.keep.push(...was.slice(0, 5)); this.round.push(...far.slice(0, 5)); this.k = k; this.turn = turn; }

  /** New corners around the spot, the nearer the better. */
  private sow(g: Grey[]) {
    const p = g[0], r = this.S * 0.085, gap = this.S * 0.012, found: { x: number; y: number; q: number }[] = [], st = Math.max(2, Math.round(this.S / 200));
    for (let y = Math.max(9, Math.round(this.y - r)); y < Math.min(p.h - 9, this.y + r); y += st) for (let x = Math.max(9, Math.round(this.x - r)); x < Math.min(p.w - 9, this.x + r); x += st) { const d = Math.hypot(x - this.x, y - this.y); if (d > r) continue; const q = cornerAt(p, x, y, 2); if (q > 25) found.push({ x, y, q: Math.min(q, 900) * (1 - 0.75 * d / r) }); }
    found.sort((a, b) => b.q - a.q); const c = Math.cos(-this.turn) / this.k, n = Math.sin(-this.turn) / this.k;
    for (const f of found) { if (this.pegs.length >= 36) break; if (this.pegs.some((q) => Math.hypot(q.x - f.x, q.y - f.y) < gap)) continue; const dx = f.x - this.x, dy = f.y - this.y; this.pegs.push({ x: f.x, y: f.y, u: dx * c - dy * n, v: dx * n + dy * c, w: 0.5, age: 0 }); }
  }
  /** Where the corners say the spot has gone. */
  private vote(moved: { p: Peg; x: number; y: number }[]): { x: number; y: number; k: number; turn: number; sum: number } | null {
    if (moved.length < 3) return null;
    const tol = this.S * 0.007, near = (p: Peg) => 1 / (1 + (Math.hypot(p.u, p.v) * this.k / (this.S * 0.035)) ** 2), wt = moved.map((m) => m.p.w * near(m.p)); let best: { a: number; b: number; x: number; y: number } | null = null, top = 0;
    // Each corner alone, with size and direction as they were; and pairs of them, for turning things.
    const tryIt = (a: number, b: number, X: number, Y: number) => { let s = 0; moved.forEach((m, i) => { const ex = X + a * m.p.u - b * m.p.v - m.x, ey = Y + b * m.p.u + a * m.p.v - m.y, e = ex * ex + ey * ey; if (e < tol * tol * 4) s += wt[i] * (1 - e / (tol * tol * 4)); }); if (s > top) { top = s; best = { a, b, x: X, y: Y }; } };
    const a0 = Math.cos(this.turn) * this.k, b0 = Math.sin(this.turn) * this.k; for (const m of moved) tryIt(a0, b0, m.x - a0 * m.p.u + b0 * m.p.v, m.y - b0 * m.p.u - a0 * m.p.v);
    for (let i = 0; i < moved.length; i++) for (let j = i + 1; j < moved.length; j += 1 + (moved.length >> 3)) { const p = moved[i], q = moved[j], du = q.p.u - p.p.u, dv = q.p.v - p.p.v, d = du * du + dv * dv; if (d < (this.S * 0.03) ** 2) continue; const dx = q.x - p.x, dy = q.y - p.y, a = (dx * du + dy * dv) / d, b = (dy * du - dx * dv) / d, r = Math.hypot(a, b) / this.k; if (r < 0.9 || r > 1.1) continue; tryIt(a, b, p.x - a * p.p.u + b * p.p.v, p.y - b * p.p.u - a * p.p.v); }
    if (!best) return null; const b: { a: number; b: number; x: number; y: number } = best;
    // Once more with all that agree.
    let sw = 0, mu = 0, mv = 0, mx = 0, my = 0; const ok = moved.map((m, i) => { const ex = b.x + b.a * m.p.u - b.b * m.p.v - m.x, ey = b.y + b.b * m.p.u + b.a * m.p.v - m.y, w = Math.hypot(ex, ey) < tol * 1.5 ? wt[i] : 0; sw += w; mu += w * m.p.u; mv += w * m.p.v; mx += w * m.x; my += w * m.y; return w; });
    mu /= sw; mv /= sw; mx /= sw; my /= sw; let d = 0, sa = 0, sb = 0; moved.forEach((m, i) => { const u = m.p.u - mu, v = m.p.v - mv, X = m.x - mx, Y = m.y - my; d += ok[i] * (u * u + v * v); sa += ok[i] * (X * u + Y * v); sb += ok[i] * (Y * u - X * v); });
    // Few corners close together know little of size and direction: they are held back.
    const hold = sw * (this.S * 0.02) ** 2, a = (sa + hold * a0) / (d + hold), c = (sb + hold * b0) / (d + hold);
    return { x: mx - a * mu + c * mv, y: my - c * mu - a * mv, k: Math.hypot(a, c), turn: Math.atan2(c, a), sum: sw / Math.max(0.3, wt.reduce((s, q) => s + q, 0)) };
  }

  next(s: Shot): Step {
    const g = greyOf(s), was = this.last!, moved: { p: Peg; x: number; y: number }[] = [], S = this.S; this.last = g;
    if (this.lost < 8) for (const p of this.pegs) {
      const f = carry(was, g, p.x, p.y, p.x + this.vx, p.y + this.vy); if (!f || f[2] > 22) { p.w = 0; continue; }
      const back = carry(g, was, f[0], f[1], p.x, p.y, 2); if (!back || Math.hypot(back[0] - p.x, back[1] - p.y) > S * 0.003) { p.w *= 0.5; p.x = f[0]; p.y = f[1]; continue; }
      moved.push({ p, x: f[0], y: f[1] });
    }
    const say = this.vote(moved), own = this.lost ? null : carry(was, g, this.x, this.y, this.x + this.vx, this.y + this.vy);
    const looks = this.now && !this.lost ? [this.now, ...this.keep] : this.keep, cand: { x: number; y: number; k: number; turn: number; v: number; next: number }[] = [];
    const test = (x: number, y: number, k: number, turn: number, reach: number, pull = 0.06) => { const h = search(s, looks, x, y, this.size * k, turn, reach, pull); cand.push({ ...h, k, turn }); return h.v; };
    if (!this.lost) {
      if (say) test(say.x, say.y, say.k, say.turn, 3); if (own && (!say || Math.hypot(own[0] - say.x, own[1] - say.y) > S * 0.004)) test(own[0], own[1], this.k, this.turn, 3);
      if (!cand.some((c) => c.v > 0.82)) test(this.x + this.vx, this.y + this.vy, this.k, this.turn, 10, 0.12);
    } else {
      if (say && say.sum > 0.5) test(say.x, say.y, say.k, say.turn, 4);
      // Where the picture as a whole went, the lost spot most likely went too.
      const [mx, my] = drift(was, g, this.y); const still = this.world > 0.6, off = still ? S : 0; this.x = Math.max(-off, Math.min(s.w + off, this.x + mx)); this.y = Math.max(-off, Math.min(s.h + off, this.y + my));
      // Meanwhile the camera may have come nearer, or gone away: other sizes take turns.
      const wide = Math.min(60, 14 + this.lost * 2), z = [1, 1, 1.22, 1, 0.82, 1.22, 1.5, 1][this.lost % 8]; if ((this.lost < 30 || this.lost % 2 === 0) && this.x > 0 && this.y > 0 && this.x < s.w && this.y < s.h) test(this.x, this.y, this.k * z, this.turn, Math.round(wide / z), 0.05);
      // A swinging hand comes back far from where it went: its wider surroundings are looked for in most of the picture.
      if (!still && this.lost % 3 === 1) { const q = this.size * WIDE * this.k * z, home = this.lost % 2 ? this.home : [this.x, this.y], f = search(s, this.round, home[0], home[1], q, this.turn, Math.round(Math.min(48, 8 + this.lost, (S * 0.6) / q)), 0.04); if (f.v > 0.55) test(f.x, f.y, this.k * z, this.turn, 9, 0.03); }
    }
    cand.sort((a, b) => b.v - a.v); let c = cand[0];
    // The corners know the motion, the patch knows the look: when both fit about as well, what the corners say goes.
    const agree = say && c ? Math.hypot(c.x - say.x, c.y - say.y) < S * 0.012 : false;
    // Back where it is expected, a fair likeness will do. Anywhere else it has to be a good one.
    const easy = this.world > 0.6 || (!!c && this.lost < 45 && Math.hypot(c.x - this.home[0], c.y - this.home[1]) < S * 0.2);
    let good = !!c && (this.lost ? c.v > (easy ? 0.78 : 0.84) && c.next < c.v - 0.04 : c.v > (agree ? 0.45 : 0.68)), sure = c?.v ?? 0;
    if (!good && !this.lost && say && say.sum > 0.6 && moved.length > 5 && c && c.v > 0.25) { c = { ...say, v: c.v, next: 0 }; good = true; sure = 0.3; }
    if (!c || !good) {
      this.lost++; const held = say && say.sum > 0.5 && this.lost < 8; if (held) { this.x = say.x; this.y = say.y; } else if (this.lost < 4) { this.vx *= 0.6; this.vy *= 0.6; this.x += this.vx; this.y += this.vy; }
      for (const m of moved) { m.p.x = m.x; m.p.y = m.y; } this.pegs = this.pegs.filter((p) => p.w > 0.05); return { x: this.x, y: this.y, k: this.k, turn: this.turn, sure: 0 };
    }
    let { x, y } = c;
    // Back to the oldest look that still fits, so that small errors do not add up.
    for (const l of this.keep) { const h = search(s, [l], x, y, this.size * c.k, c.turn, 3, 0.02); if (h.v > 0.86) { x = h.x; y = h.y; sure = Math.max(sure, h.v); break; } }
    // Something thin, such as the end of a stick, fills little of the patch, and what lies behind it would win. The very middle decides.
    if (this.core && !this.lost && this.age < 90) {
      const q = ((S * CORE) / N) * c.k, at = lookAt(s, x, y, q, c.turn).l, like = dot(at.v, this.core.v); if (like < 0.7) { const h = search(s, [this.core], x, y, q, c.turn, 9, 0.05); if (h.v > 0.8 && h.v > like + 0.2) { x = h.x; y = h.y; for (const m of moved) m.p.w *= 0.6; } }
      if (like > 0.9 && this.age % 5 === 0) this.core = at;
    }
    if (this.age++ % 4 === 0 && !this.lost) { const [mx, my] = drift(was, g, y), d = Math.hypot(x - this.x - mx, y - this.y - my), far = Math.hypot(mx, my); if (d > S * 0.004 || far > S * 0.003) this.world += ((d < S * 0.0025 + far * 0.3 ? 1 : 0) - this.world) * 0.12; }
    if (x < 0 || y < 0 || x >= s.w || y >= s.h) { this.lost++; this.pegs = []; return { x, y, k: this.k, turn: this.turn, sure: 0 }; }
    // Found again only if what lies around it fits as well: many things have a corner like it.
    if (this.lost) { const r = this.size * c.k * N * 0.3, all = lookAt(s, x, y, this.size * c.k * WIDE, c.turn).l; if (x < r || y < r || x > s.w - r || y > s.h - r || Math.max(...this.round.map((l) => dot(l.v, all.v))) < (easy ? 0.6 : c.v > 0.92 ? 0.68 : 0.78)) { this.lost++; return { x: this.x, y: this.y, k: this.k, turn: this.turn, sure: 0 }; } this.vx = this.vy = 0; this.pegs = []; this.alive = []; } else { this.vx = x - this.x; this.vy = y - this.y; }
    this.lost = 0; this.x = x; this.y = y; this.home = [x, y]; if (c.k > 0.2 && c.k < 6) { this.k = c.k; this.turn = c.turn; }
    const now = lookAt(s, x, y, this.size * this.k, this.turn).l, like = Math.max(...this.keep.map((l) => dot(l.v, now.v)));
    // Something passing in front takes the corners away one after the other, and the patch looks less and less like itself.
    const old = this.pegs.filter((p) => p.age > 9 && Math.hypot(p.u, p.v) * this.k < this.size * this.k * N * 0.75), stay = old.filter((p) => moved.some((m) => m.p === p && Math.hypot(x + Math.cos(this.turn) * this.k * p.u - Math.sin(this.turn) * this.k * p.v - m.x, y + Math.sin(this.turn) * this.k * p.u + Math.cos(this.turn) * this.k * p.v - m.y) < S * 0.012)).length;
    this.alive.push(old.length ? stay / old.length : 1); if (this.alive.length > 10) this.alive.shift();
    const left = this.alive.reduce((a, b) => a * b, 1);
    if (like < 0.62 && left < 0.4) { this.lost = 1; this.alive = []; this.now = null; return { x, y, k: this.k, turn: this.turn, sure: 0 }; }
    this.now = now; if (like < 0.8 && sure > 0.8 && left > 0.5) { this.keep.push(now); this.round.push(lookAt(s, x, y, this.size * WIDE * this.k, this.turn).l); if (this.keep.length > 8) { this.keep.splice(1, 1); this.round.splice(1, 1); } }
    // Corners that went another way than the spot belong to something else.
    const a = Math.cos(this.turn) * this.k, b = Math.sin(this.turn) * this.k, tol = S * 0.006;
    for (const m of moved) { const p = m.p, e = Math.hypot(x + a * p.u - b * p.v - m.x, y + b * p.u + a * p.v - m.y); p.x = m.x; p.y = m.y; p.age++; p.w = e < tol ? Math.min(1, p.w + 0.06) : p.w * (e > tol * 3 ? 0.4 : 0.85); if (e < tol * 2) { const c1 = Math.cos(-this.turn) / this.k, n1 = Math.sin(-this.turn) / this.k, dx = m.x - x, dy = m.y - y; p.u += (dx * c1 - dy * n1 - p.u) * 0.03; p.v += (dx * n1 + dy * c1 - p.v) * 0.03; } }
    this.pegs = this.pegs.filter((p) => p.w > 0.12 && Math.hypot(p.x - x, p.y - y) < S * 0.13); if (this.pegs.length < 22) this.sow(g);
    return { x, y, k: this.k, turn: this.turn, sure };
  }
}
