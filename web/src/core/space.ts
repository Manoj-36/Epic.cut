// What is kept of a clip's scene, and where a thing that stands in it comes to lie in the picture at a moment. No pictures, no screens.
// The camera of every looked-at picture is seven numbers: its turn (a quaternion x, y, z, w) and its place. Space is measured from the
// first camera: x to the right, y down, z ahead. How large a step of space is in metres cannot be known, so sizes are the scene's own.
import { bendOf } from './steady.ts';
import { type Clip, type Project, type Space, clamp, clipEnd, live, mainTrack, sourceTime } from './model.ts';
import { fitted, pose } from './geometry.ts';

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

/** How far the camera goes from one quarter of a second to the next, for a list of its places. */
const strides = (n: number, eye: (i: number) => number[], step: number): number[] => { const l: number[] = []; let was = n ? eye(0) : []; for (let i = step; i < n; i += step) { const e = eye(i); l.push(Math.hypot(e[0] - was[0], e[1] - was[1], e[2] - was[2])); was = e; } return l; };
const eyeOf = (r: number[], t: number[]) => [0, 1, 2].map((k) => -(r[k] * t[0] + r[3 + k] * t[1] + r[6 + k] * t[2]));
/** Digits after the point that places in a scene need, so that a camera that goes a short way in the measure of the scene does not move in jumps. */
export const digits = (poses: { r: number[]; t: number[] }[]): number => { const l = strides(poses.length, (i) => eyeOf(poses[i].r, poses[i].t), 8).filter((v) => v > 1e-9).sort((a, b) => a - b), q = l[Math.floor(l.length / 5)]; return q ? Math.max(5, Math.min(9, 4 + Math.ceil(-Math.log10(q)))) : 5; };

/** Makes the saved form of a solve. `t`: the time of each picture in the file. */
export const sceneOf = (s: { kind: Scene['kind']; f: number; poses: { r: number[]; t: number[] }[]; whole: [number, number][]; err: number }, t: number[], w: number, h: number): Scene => {
  let last: Quat = [0, 0, 0, 1]; const cam: number[] = [], fine = digits(s.poses);
  for (const p of s.poses) { let q = quatOf(p.r); if (q[0] * last[0] + q[1] * last[1] + q[2] * last[2] + q[3] * last[3] < 0) q = q.map((v) => -v) as Quat; last = q; cam.push(...q.map((v) => round(v, 7)), ...p.t.map((v) => round(v, fine))); } // the same sign all along, so that two neighbours can be mixed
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

// ---------- the file that is kept, and where a layer of the project comes to lie ----------

/** One stretch between two cuts. sure: how well each picture is held, 0 to 1. points: a few hundred corners, six numbers each: place (x, y, z and 1, or 0 for endlessly far), in how many pictures it was seen, and how far off it is. span: the first and the last picture each corner was seen in (missing in older files). up: what is up in the scene. */
export interface Shot extends Scene { sure: number[]; points: number[]; span?: number[]; up: V3 }
/** by: 2 for a scan that keeps its measure all along; missing in older ones. */
export interface SceneFile { v: 1; by?: number; w: number; h: number; from: number; to: number; shots: Shot[] }
/** An older scan that lost its measure on the way: from some moment on the camera goes a small share of the way it went before, so things end there or shake. It has to be made anew. */
export const slipped = (f: SceneFile): boolean => !f.by && f.shots.some((s) => { if (s.kind !== 'moves' || s.t.length < 40) return false; const l = strides(s.t.length, (i) => eyeOf(rowsOfQuat(s.cam.slice(i * 7, i * 7 + 4) as Quat), s.cam.slice(i * 7 + 4, i * 7 + 7)), 15); return Math.max(...l) > 50 * Math.min(...l); });
export const readScene = (text: string): SceneFile => { const f = JSON.parse(text) as SceneFile; if (f?.v !== 1 || !Array.isArray(f.shots)) throw new Error('The camera of this clip could not be read.'); return f; };
/** The shot a time of the file belongs to, or the nearest one. */
export const shotAt = (f: SceneFile, at: number): number => { let best = 0, far = Infinity; f.shots.forEach((s, i) => { const a = s.t[0], b = s.t[s.t.length - 1], d = Math.max(a - at, at - b, 0); if (d < far) { far = d; best = i; } }); return best; };
/** Whether what is known of the camera covers all that a clip shows. */
export const knows = (f: SceneFile, c: Clip) => c.in >= f.from - 0.1 && c.in + c.span <= f.to + 0.1;

/** The footage in whose scene something stands, at a moment of the timeline. */
export const footOf = (p: Project, scene: string, t: number): Clip | null => {
  const at = (c: Clip) => c.scene === scene && !c.off && t >= c.start - 1e-4 && t < clipEnd(c);
  const m = mainTrack(p); if (!m.hidden) { const c = m.clips.find(at); if (c) return c; }
  for (const k of p.tracks) if (k.kind === 'overlay' && !k.hidden) { const c = k.clips.find(at); if (c) return c; } return null;
};
/** Whether people have to be told from the rest for this layer. */
export const needsPeople = (c: Clip) => c.cutout || !!c.space?.behind || !!c.behind;
/** The main footage whose people stand in front of a flat text. */
export const coverOf = (p: Project, c: Clip, t: number): Clip | null => { if (!c.behind || c.space) return null; const m = mainTrack(p); return (!m.hidden && m.clips.find((q) => !q.off && t >= q.start - 1e-4 && t < clipEnd(q) && (q.kind === 'video' || q.kind === 'image'))) || null; };
export type M3 = number[]; // nine numbers, columns
export const mulM = (a: ArrayLike<number>, b: ArrayLike<number>): M3 => { const o: M3 = []; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o.push(a[r] * b[c * 3] + a[r + 3] * b[c * 3 + 1] + a[r + 6] * b[c * 3 + 2]); return o; };
export const mapM = (m: ArrayLike<number>, x: number, y: number): [number, number, number] => { const w = m[2] * x + m[5] * y + m[8]; return [(m[0] * x + m[3] * y + m[6]) / w, (m[1] * x + m[4] * y + m[7]) / w, w]; };
export const undoM = (m: ArrayLike<number>): M3 | null => { const [a, b, c, d, e, f, g, h, i] = Array.from(m), A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C; return Math.abs(det) < 1e-18 ? null : [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((v) => v / det); };

/** The stretch around a time in which places hold together. */
export const stretchAt = (s: Scene, at: number): [number, number] | null => s.whole.find(([a, b]) => at >= a - 0.05 && at <= b + 0.05) ?? null;
/** From the upright picture of a footage clip (0..1, from its upper left) to the canvas (0..1, from its upper left), as the clip lies there now. */
export const laid = (p: Project, c: Clip, w: number, h: number, t: number): M3 => {
  const q = pose(c, t), k = live(c, clamp(t - c.start, 0, c.dur)), [fw, fh] = fitted(k, w, h, p.width, p.height), sx = fw * q.sx, sy = fh * q.sy, a = (q.rot * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a), W = p.width, H = p.height;
  const box = [(co * sx) / W, (si * sx) / H, 0, (-si * sy) / W, (co * sy) / H, 0, q.cx - (co * sx - si * sy) / 2 / W, q.cy - (si * sx + co * sy) / 2 / H, 1];
  const cw = 1 - k.crop.l - k.crop.r, ch = 1 - k.crop.t - k.crop.b, fx = c.flipH ? -1 : 1, fy = c.flipV ? -1 : 1;
  const v = bendOf(k, w / h, sourceTime(c, t)), straight = v && undoM([v[0], v[2], 0, v[1], v[3], 0, v[4], v[5], 1]), at = (m: M3) => (straight ? mulM(m, straight) : m);
  return at(mulM(box, [fx / cw, 0, 0, 0, fy / ch, 0, (c.flipH ? 1 : 0) - (fx * k.crop.l) / cw, (c.flipV ? 1 : 0) - (fy * k.crop.t) / ch, 1]));
};
const mulQ = ([a, b, c, d]: Quat, [e, f, g, h]: Quat): Quat => [d * e + a * h + b * g - c * f, d * f - a * g + b * h + c * e, d * g + a * f - b * e + c * h, d * h - a * e - b * f - c * g];
/** The turn of a thing with what was added by hand: around its upright line, around its level line, and in its own plane. */
export const turned = (s: Space): Quat => { let q = s.turn; for (const [k, by] of [[1, s.swing], [0, s.lean], [2, s.spin]] as const) if (by) { const a = (by * Math.PI) / 360, o: Quat = [0, 0, 0, Math.cos(a)]; o[k] = Math.sin(a); q = mulQ(q, o); } return q; };
/**
 * How a sheet stands in the scene. Something on a surface can be lifted off it and tilted by itself, about its own middle (`mid`, 0..1 on the
 * sheet): then its sheet is no longer that of the surface, but still goes wherever the surface goes.
 */
export const standOf = (s: Space, wide: number, [mx, my]: readonly [number, number] = [0.5, 0.5]): Stand => {
  const turn = turned(s), size = s.size * Math.max(1, 1 / wide), tip = s.tip && (s.tip[0] || s.tip[1]) ? s.tip : null; if (!s.lift && !tip) return { at: s.at, turn, size };
  const W = size * Math.min(1, wide) * (mx - 0.5), H = size * Math.min(1, 1 / wide) * (my - 0.5), L = (s.lift ?? 0) * s.size, m = rowsOfQuat(turn), to = tip ? turned({ ...s, turn, swing: tip[1], lean: tip[0], spin: 0 }) : turn, n = rowsOfQuat(to);
  return { at: s.at.map((v, i) => v + (m[i * 3] - n[i * 3]) * W + (m[i * 3 + 1] - n[i * 3 + 1]) * H - m[i * 3 + 2] * L) as V3, turn: to, size };
};
/** The slip that is taken out at a time of the file, in shares of the picture's longer side. */
export const slipAt = (h: number[] | undefined, at: number): [number, number] => {
  if (!h || h.length < 3) return [0, 0]; let lo = 0, hi = h.length / 3 - 1; while (lo < hi - 1) { const m = (lo + hi) >> 1; if (h[m * 3] <= at) lo = m; else hi = m; } const a = lo * 3, b = hi * 3, k = hi > lo ? clamp((at - h[a]) / (h[b] - h[a] || 1), 0, 1) : 0; return [mix(h[a + 1], h[b + 1], k), mix(h[a + 2], h[b + 2], k)];
};
/** How much larger and how far turned about its middle a thing is made at a time of the file. */
const growAt = ({ hold: h, grow: g }: Space, at: number): [number, number] => { if (!h || !g || g.length * 3 !== h.length * 2) return [0, 0]; const l: number[] = []; for (let k = 0; k < h.length / 3; k++) l.push(h[k * 3], g[k * 2], g[k * 2 + 1]); return slipAt(l, at); };
/**
 * Where the flat sheet of a layer that stands in a scene comes to lie: from the canvas (0..1), on which the layer lives as ever, to the
 * canvas on which it is seen. `at`: the time in the file of the picture that is shown, when it is known. `mid`: the middle of the layer on its sheet. Null when it cannot be seen.
 */
export const sheetOf = (p: Project, f: SceneFile, s: Space, foot: Clip, t: number, at = sourceTime(foot, t), mid?: readonly [number, number]): M3 | null => {
  const shot = f.shots[s.shot]; if (!shot || shotAt(f, at) !== s.shot) return null; const on = stretchAt(shot, at); if (!on || on !== (stretchAt(shot, s.t) ?? on)) return null;
  const wide = p.width / p.height, m = onPicture(shot, standOf(s, wide, mid), at, wide); if (!m) return null;
  const [dx, dy] = slipAt(s.hold, at), [a, b] = growAt(s, at), long = Math.max(f.w, f.h), kx = long / f.w, ky = long / f.h, all = laid(p, foot, f.w, f.h, t); if (!dx && !dy && !a && !b) return mulM(all, m);
  const [x, y] = mapM(m, 0.5, 0.5); return mulM(all, mulM([1 + a, (b * ky) / kx, 0, (-b * kx) / ky, 1 + a, 0, dx * kx - a * x + (b * kx * y) / ky, dy * ky - (b * ky * x) / kx - a * y, 1], m)); // about its own middle
};
/** The same between clip coordinates (-1..1), as the drawing needs it. */
export const inClip = (m: M3): M3 => mulM(mulM([2, 0, 0, 0, 2, 0, -1, -1, 1], m), [0.5, 0, 0, 0, 0.5, 0, 0.5, 0.5, 1]);
/** Points of the canvas for one point of the sheet, the most of its middle and corners that can be seen. */
export const grown = (m: M3, wide: number): number => { let most = 0; for (const [x, y] of [[0.5, 0.5], [0.3, 0.4], [0.7, 0.4], [0.3, 0.6], [0.7, 0.6]]) { const [X, Y, w] = mapM(m, x, y); if (w <= 0) continue; const e = 0.002, a = mapM(m, x + e, y), b = mapM(m, x, y + e * wide); if (a[2] > 0 && b[2] > 0) most = Math.max(most, Math.hypot(a[0] - X, (a[1] - Y) / wide) / e, Math.hypot(b[0] - X, (b[1] - Y) / wide) / e); } return Math.min(most, 12); };
