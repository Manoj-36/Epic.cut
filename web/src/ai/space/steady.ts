// How the whole picture moved from one picture to the next, out of the corners that were carried through it: a shift, a turn and a
// size, agreed on by most of them, so that people who walk through do not pull at it. And how bright it was, place by place.
import type { Shot } from '../track/point.ts';
import type { Trails } from './trails.ts';

type Pair = [x: number, y: number, X: number, Y: number];
/** z = [a, b] is turn and size as one complex number, d the shift. */
interface Fit { a: number; b: number; x: number; y: number }
const least = (l: Pair[], w?: ArrayLike<number>): Fit | null => {
  let n = 0, mx = 0, my = 0, MX = 0, MY = 0; l.forEach((p, i) => { const q = w ? w[i] : 1; n += q; mx += q * p[0]; my += q * p[1]; MX += q * p[2]; MY += q * p[3]; }); if (n < 1e-6) return null; mx /= n; my /= n; MX /= n; MY /= n;
  let s = 0, a = 0, b = 0; l.forEach((p, i) => { const q = w ? w[i] : 1, x = p[0] - mx, y = p[1] - my, X = p[2] - MX, Y = p[3] - MY; s += q * (x * x + y * y); a += q * (x * X + y * Y); b += q * (x * Y - y * X); }); if (s < 1e-9) return { a: 1, b: 0, x: MX - mx, y: MY - my };
  a /= s; b /= s; return { a, b, x: MX - (a * mx - b * my), y: MY - (b * mx + a * my) };
};
const off = (f: Fit, p: Pair) => Math.hypot(f.a * p[0] - f.b * p[1] + f.x - p[2], f.b * p[0] + f.a * p[1] + f.y - p[3]);
/** The move most of the corners agree on, or null. Lengths in long sides. */
export const agree = (l: Pair[], fine = 0.0012): Fit | null => {
  if (l.length < 6) return null; let best: Fit | null = null, top = -1, seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 90; k++) {
    const p = l[Math.floor(rnd() * l.length)], q = l[Math.floor(rnd() * l.length)]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.12) continue; const f = least([p, q]); if (!f || Math.abs(Math.hypot(f.a, f.b) - 1) > 0.2) continue;
    let v = 0; for (const r of l) { const e = off(f, r) / fine; if (e < 3) v += 1 - (e * e) / 9; } if (v > top) { top = v; best = f; }
  }
  if (!best || top < Math.max(3, l.length * 0.12)) return null;
  for (let k = 0; k < 4; k++) { const f: Fit = best, w = l.map((p) => { const e = off(f, p) / fine; return e < 4 ? (1 - (e * e) / 16) ** 2 : 0; }); if (w.filter((v) => v > 0.05).length < 5) break; best = least(l, w) ?? f; }
  return best;
};
/** The way of the picture up to each picture: right, down, turn, size (log). */
export const wayOf = (T: Trails): number[] => {
  const L = Math.max(T.w, T.h), out = [0, 0, 0, 0], cut = new Set(T.cuts), from: Trails['list'][] = Array.from({ length: T.n }, () => []); for (const t of T.list) from[t.from]?.push(t);
  let live: Trails['list'] = [], x = 0, y = 0, a = 0, z = 0; const last = [0, 0, 0, 0];
  for (let i = 1; i < T.n; i++) {
    live = live.filter((t) => t.from + t.xy.length / 2 > i).concat(from[i - 1].filter((t) => t.xy.length > 2));
    const l = live.map((t): Pair => { const k = (i - 1 - t.from) * 2, q = t.xy; return [(q[k] - T.w / 2) / L, (q[k + 1] - T.h / 2) / L, (q[k + 2] - T.w / 2) / L, (q[k + 3] - T.h / 2) / L]; }), f = cut.has(i) ? null : agree(l);
    // A picture that says nothing goes on a little as the one before it did.
    const s = f ? [f.x, f.y, Math.atan2(f.b, f.a), Math.log(Math.hypot(f.a, f.b))] : cut.has(i) ? [0, 0, 0, 0] : last.map((v) => v * 0.6); s.forEach((v, k) => { last[k] = v; });
    x += s[0]; y += s[1]; a += s[2]; z += s[3]; out.push(x, y, a, z);
  }
  return out;
};
const COLS = 12, ROWS = 12;
/** Brightness of each colour from picture to picture: what most places say, so that something bright that comes in does not count. */
export class Light {
  readonly out: number[] = []; private was: Float64Array | null = null; private sum = [0, 0, 0];
  add(s: Shot, cut = false) {
    const now = new Float64Array(COLS * ROWS * 3), n = new Uint32Array(COLS * ROWS), step = Math.max(1, Math.round(Math.sqrt((s.w * s.h) / 9000)));
    for (let y = step >> 1; y < s.h; y += step) for (let x = step >> 1; x < s.w; x += step) { const c = Math.floor((y / s.h) * ROWS) * COLS + Math.floor((x / s.w) * COLS), o = (y * s.w + x) * 4; n[c]++; for (let k = 0; k < 3; k++) now[c * 3 + k] += s.d[o + k]; }
    for (let c = 0; c < n.length; c++) for (let k = 0; k < 3; k++) now[c * 3 + k] /= n[c] || 1;
    const was = this.was; if (was && !cut) for (let k = 0; k < 3; k++) { const l: number[] = []; for (let c = 0; c < n.length; c++) { const a = was[c * 3 + k], b = now[c * 3 + k]; if (a > 12 && b > 12 && a < 243 && b < 243) l.push(Math.log(b / a)); } if (l.length > 8) { l.sort((p, q) => p - q); const m = l.length >> 1; this.sum[k] += l.length % 2 ? l[m] : (l[m] + l[m - 1]) / 2; } }
    this.was = now; this.out.push(...this.sum);
  }
}
