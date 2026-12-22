// From the points a model gives to the one thing the editor needs: a place with a size and a turn. Positions only.
import type { Spot } from '../../core/follow.ts';
import { FACE_PARTS } from '../../core/follow.ts';
import type { Body } from './lib/body-track.js';
import type { Face } from './lib/face-track.js';
import { type Points, smoothTrack } from './lib/track-common.js';

/** The rectangle around some points, turned by `r`. */
const around = (p: ArrayLike<number>, n: number, step: number, r: number): Spot => {
  const c = Math.cos(r), s = Math.sin(r); let a = 1e9, b = 1e9, d = -1e9, e = -1e9;
  for (let i = 0; i < n; i++) { const X = p[step * i], Y = p[step * i + 1], x = X * c + Y * s, y = Y * c - X * s; if (x < a) a = x; if (x > d) d = x; if (y < b) b = y; if (y > e) e = y; }
  const mx = (a + d) / 2, my = (b + e) / 2;
  return [mx * c - my * s, mx * s + my * c, d - a, e - b, r];
};

/** The places on one face: all of it, the eyes, the forehead and the mouth. */
export const faceSpots = (f: Face): Record<(typeof FACE_PARTS)[number], Spot> => {
  const p = f.points, at = (i: number): [number, number] => [p![3 * i], p![3 * i + 1]];
  if (p) {
    const mid = (...ix: number[]): [number, number] => { let x = 0, y = 0; for (const i of ix) { x += at(i)[0]; y += at(i)[1]; } return [x / ix.length, y / ix.length]; };
    // The outer corners of both eyes give the turn; more points than one make it steady.
    const R = mid(33, 133, 159, 145), L = mid(263, 362, 386, 374), r = Math.atan2(L[1] - R[1], L[0] - R[0]), all = around(p, 468, 3, r), wide = Math.hypot(at(263)[0] - at(33)[0], at(263)[1] - at(33)[1]);
    const m = mid(61, 291, 0, 17), top = mid(10, 109, 338), mw = Math.hypot(at(291)[0] - at(61)[0], at(291)[1] - at(61)[1]);
    return { face: all, eyes: [(R[0] + L[0]) / 2, (R[1] + L[1]) / 2, wide * 1.35, wide * 0.5, r], forehead: [top[0], top[1], all[2], all[2] * 0.4, r], mouth: [m[0], m[1], mw * 1.2, mw * 0.7, r] };
  }
  // A full side view: five points are left, enough to stay in place.
  const [a, b, , c, d] = f.simple!, r = Math.atan2(b[1] - a[1], b[0] - a[0]), [x0, y0, x1, y1] = f.box, w = x1 - x0, h = y1 - y0, up = (k: number): [number, number] => [(x0 + x1) / 2 + Math.sin(r) * h * k, (y0 + y1) / 2 - Math.cos(r) * h * k];
  return { face: [(x0 + x1) / 2, (y0 + y1) / 2, w, h, r], eyes: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, w * 0.9, w * 0.33, r], forehead: [...up(0.45), w, w * 0.4, r], mouth: [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2, w * 0.5, w * 0.3, r] };
};

/** The places on one body: all of it, the head and both hands. The size comes from the whole figure, so that waving arms do not change it. */
export const bodySpots = (b: Body): Record<string, Spot | null> => {
  const p = b.points, at = (i: number): [number, number] => [p[3 * i], p[3 * i + 1]], mid = (i: number, j: number): [number, number] => [(at(i)[0] + at(j)[0]) / 2, (at(i)[1] + at(j)[1]) / 2];
  const s = mid(11, 12), ear = mid(7, 8), nose = at(0), k = Math.min(1, Math.max(0, (Math.min(b.seen[23], b.seen[24]) - 0.3) / 0.4)), mix = (u: number, v: number) => u + (v - u) * k;
  // Hips that are out of the picture are only guessed. Then the head and shoulders alone give the size and the turn.
  const neck = Math.hypot(s[0] - ear[0], s[1] - ear[1]), z = mix(Math.max(neck * 3.6, Math.hypot(at(11)[0] - at(12)[0], at(11)[1] - at(12)[1]) * 2.3), b.size), tilt = Math.atan2(at(11)[1] - at(12)[1], at(11)[0] - at(12)[0]), lean = Math.abs(tilt) < 1 ? tilt : 0;
  const q0 = mid(23, 24), h: [number, number] = [mix(s[0] - Math.sin(lean) * z * 0.6, q0[0]), mix(s[1] + Math.cos(lean) * z * 0.6, q0[1])], r = Math.atan2(h[0] - s[0], h[1] - s[1]) * -1;
  const hand = (w: number, a: number): Spot | null => { if (Math.max(b.seen[w], b.seen[a]) < 0.4) return null; const q = mid(w, a); return [q[0], q[1], z * 0.22, z * 0.22, 0]; };
  return { body: [(s[0] + h[0]) / 2, (s[1] + h[1]) / 2, z * 0.95, z * 2, r], head: [(ear[0] + nose[0]) / 2, (ear[1] * 2 + nose[1]) / 3, neck * 1.1, neck * 1.45, r], left: hand(15, 19), right: hand(16, 20) };
};

/** Steadies a line of places with the pictures before and after each. A null is a picture that was not looked at, or where the thing was missing. */
export const steady = (s: (Spot | null)[], maxGap = 8): (Spot | null)[] => {
  // As three points (middle, right edge, lower edge) everything about a place is a plain position.
  const t: (Points | null)[] = s.map((q) => { if (!q) return null; const [x, y, w, h, r] = q, c = Math.cos(r) / 2, n = Math.sin(r) / 2; return { points: Float32Array.of(x, y, x + c * w, y + n * w, x - n * h, y + c * h), size: Math.sqrt(w * h) }; });
  return smoothTrack(t, { maxGap }).map((q) => { if (!q) return null; const [x, y, a, b, c, d] = q.points; return [x, y, Math.hypot(a - x, b - y) * 2, Math.hypot(c - x, d - y) * 2, Math.atan2(b - y, a - x)]; });
};
