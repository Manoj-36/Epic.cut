// What is kept of a clip's scene, and where a thing that stands in it comes to lie in the picture at a moment. No pictures, no screens.
// The camera of every looked-at picture is seven numbers: its turn (a quaternion x, y, z, w) and its place. Space is measured from the
// first camera: x to the right, y down, z ahead. How large a step of space is in metres cannot be known, so sizes are the scene's own.
export type V3 = [number, number, number];
export type Quat = [number, number, number, number];
export interface Scene {
  kind: 'moves' | 'turns' | 'still';
  lens: number; w: number; h: number; // lens in long sides of the picture; w, h: the picture's shape, upright
  t: number[]; cam: number[]; // times in the file, and seven numbers for each
  whole: [number, number][]; // stretches of the file's time in which places hold
  left: number; // what the sums leave unexplained, in points of 720
}
/** A flat thing standing in a scene: its middle, its turn (its own right, down and away from the one who looks), and the length of its longer side. */
export interface Stand { at: V3; turn: Quat; size: number }

const mix = (a: number, b: number, k: number) => a + (b - a) * k, round = (v: number, n: number) => Math.round(v * 10 ** n) / 10 ** n;
export const quatOf = (r: number[]): Quat => { // from nine numbers, rows
  const [a, b, c, d, e, f, g, h, i] = r, t = a + e + i; let q: Quat;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(h - f) / s, (c - g) / s, (d - b) / s, s / 4]; } else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; q = [s / 4, (b + d) / s, (c + g) / s, (h - f) / s]; } else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; q = [(b + d) / s, s / 4, (f + h) / s, (c - g) / s]; } else { const s = Math.sqrt(1 + i - a - e) * 2; q = [(c + g) / s, (f + h) / s, s / 4, (d - b) / s]; }
  const l = Math.hypot(...q); return q.map((v) => v / l) as Quat;
};
export const rowsOfQuat = ([x, y, z, w]: Quat): number[] => [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];

/** Makes the saved form of a solve. `t`: the time of each picture in the file. */
export const sceneOf = (s: { kind: Scene['kind']; f: number; poses: { r: number[]; t: number[] }[]; whole: [number, number][]; err: number }, t: number[], w: number, h: number): Scene => {
  let last: Quat = [0, 0, 0, 1]; const cam: number[] = [];
  for (const p of s.poses) { let q = quatOf(p.r); if (q[0] * last[0] + q[1] * last[1] + q[2] * last[2] + q[3] * last[3] < 0) q = q.map((v) => -v) as Quat; last = q; cam.push(...q.map((v) => round(v, 6)), ...p.t.map((v) => round(v, 5))); } // the same sign all along, so that two neighbours can be mixed
  return { kind: s.kind, lens: s.f, w, h, t: t.map((v) => round(v, 4)), cam, whole: s.whole.map(([a, b]) => [t[a], t[b]]), left: round(s.err, 2) };
};
/** The camera at a time of the file, between two pictures mixed evenly. Null where places do not hold. */
export const cameraAt = (s: Scene, at: number): { r: number[]; t: V3 } | null => {
  if (!s.whole.some(([a, b]) => at >= a - 0.05 && at <= b + 0.05)) return null;
  let lo = 0, hi = s.t.length - 1; while (lo < hi - 1) { const m = (lo + hi) >> 1; if (s.t[m] <= at) lo = m; else hi = m; } const k = hi > lo ? Math.max(0, Math.min(1, (at - s.t[lo]) / (s.t[hi] - s.t[lo] || 1))) : 0, a = lo * 7, b = hi * 7, v = [0, 1, 2, 3, 4, 5, 6].map((i) => mix(s.cam[a + i], s.cam[b + i], k)), l = Math.hypot(v[0], v[1], v[2], v[3]) || 1;
  return { r: rowsOfQuat([v[0] / l, v[1] / l, v[2] / l, v[3] / l]), t: [v[4], v[5], v[6]] };
};
/** From a corner-to-corner square (0..1, 0..1) laid over the thing to the picture (0..1, 0..1 from its upper left): nine numbers, columns, divided by the last at the end. `wide`: width over height of the thing. Null when it is behind the camera altogether or places do not hold. */
export const onPicture = (s: Scene, th: Stand, at: number, wide: number): number[] | null => {
  const c = cameraAt(s, at); if (!c) return null; const m = rowsOfQuat(th.turn), W = th.size * Math.min(1, wide), H = th.size * Math.min(1, 1 / wide), right = [m[0] * W, m[3] * W, m[6] * W], down = [m[1] * H, m[4] * H, m[7] * H], first = th.at.map((v, i) => v - (right[i] + down[i]) / 2), long = Math.max(s.w, s.h), kx = (s.lens * long) / s.w, ky = (s.lens * long) / s.h, { r, t } = c, out: number[] = [];
  for (const [p, one] of [[right, 0], [down, 0], [first, 1]] as [number[], number][]) { const x = r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + t[0] * one, y = r[3] * p[0] + r[4] * p[1] + r[5] * p[2] + t[1] * one, z = r[6] * p[0] + r[7] * p[1] + r[8] * p[2] + t[2] * one; out.push(kx * x + z / 2, ky * y + z / 2, z); }
  const [, , a, , , b, , , z0] = out; return Math.max(z0, z0 + a, z0 + b, z0 + a + b) <= 1e-6 ? null : out;
};
/** Stands a thing flat on a surface: `n` the way the surface faces, `up` what is up for the one who looks. On a floor its foot points to the viewer. */
export const standOn = (at: V3, n: V3, size: number, up: V3 = [0, -1, 0], ahead: V3 = [0, 0, 1]): Stand => {
  const z = n.map((v) => -v), flat = Math.abs(n[0] * up[0] + n[1] * up[1] + n[2] * up[2]) > 0.8 ? ahead : up, k = flat[0] * z[0] + flat[1] * z[1] + flat[2] * z[2], u = flat.map((v, i) => v - z[i] * k), l = Math.hypot(...u) || 1, y = u.map((v) => -v / l), x = [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]];
  return { at, turn: quatOf([x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]), size };
};
