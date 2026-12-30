// Putting things into a scene with a finger: from a place on the canvas to a place in space, and moving along a surface. Pure sums.
import { type Clip, type Project, type Space, assetOf, clamp, sourceTime } from '../../core/model.ts';
import { type Quat, type SceneFile, type Shot, type V3, cameraAt, laid, mapM, quatOf, rowsOfQuat, shotAt, turned, undoM } from '../../core/space.ts';
import { solvedOf } from '../../ai/space/keep.ts';
import { eye } from '../../ai/space/solve.ts';
import { type Under, seenAt, under } from '../../ai/space/surface.ts';

export type StandOn = Space['stand'];
export interface Look { shot: number; i: number; u: number; v: number } // a place in a looked-at picture, from its middle in long sides
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: number[]): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], less = (a: number[], n: number[], k = dot(a, n)) => a.map((v, i) => v - n[i] * k);

/** The time in the file of the picture that stands on the screen: the last one that began before the asked moment. */
export const shownAt = (foot: Clip, fps: number, t: number) => Math.floor(sourceTime(foot, t) * Math.max(1, fps) + 0.05) / Math.max(1, fps);
export const pictureAt = (s: Shot, at: number) => { let lo = 0, hi = s.t.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (s.t[m] < at) lo = m + 1; else hi = m; } return lo > 0 && at - s.t[lo - 1] < s.t[lo] - at ? lo - 1 : lo; };
/** What a place on the canvas (0..1) is in the footage. */
export const lookAt = (p: Project, f: SceneFile, foot: Clip, t: number, x: number, y: number): Look | null => {
  const back = undoM(laid(p, foot, f.w, f.h, t)); if (!back) return null; const [X, Y] = mapM(back, x, y), at = shownAt(foot, assetOf(p, foot)?.fps || 30, t), shot = shotAt(f, at), long = Math.max(f.w, f.h);
  return { shot, i: pictureAt(f.shots[shot], at), u: ((X - 0.5) * f.w) / long, v: ((Y - 0.5) * f.h) / long };
};
export const found = (f: SceneFile, l: Look): Under => under(solvedOf(f.shots[l.shot]), l.i, l.u, l.v);
/** Whether places hold at this moment. */
export const holdsAt = (f: SceneFile, l: { shot: number; i: number }) => { const s = f.shots[l.shot], t = s.t[l.i]; return s.whole.some(([a, b]) => t >= a - 0.05 && t <= b + 0.05); };
/** Whether what lies under a finger is ground or a wall. */
export const kindOf = (f: SceneFile, shot: number, n: number[]): 'ground' | 'wall' => (dot(n, f.shots[shot].up) > 0.6 ? 'ground' : 'wall');

const rayOf = (f: SceneFile, l: Look) => { const s = solvedOf(f.shots[l.shot]), q = s.poses[l.i], { r } = q, c = [l.u / s.f, l.v / s.f, 1]; return { e: eye(q), d: [r[0] * c[0] + r[3] * c[1] + r[6], r[1] * c[0] + r[4] * c[1] + r[7], r[2] * c[0] + r[5] * c[1] + r[8]], r }; };
/** How wide a whole picture is where a place lies, seen from picture l. */
const wideAt = (f: SceneFile, l: Look, at: number[]) => { const { e, r } = rayOf(f, l), z = Math.max(1e-6, dot(less(at, e, 1), [r[6], r[7], r[8]])); return (z * (f.w / Math.max(f.w, f.h))) / f.shots[l.shot].lens; };

/**
 * Stands a sheet at a place. On a wall it lies flat on it; where the finger is on the ground instead, it stands upright on that spot. On the ground it
 * lies flat, its foot to the viewer. Free, it faces the viewer. `size`: keep this width, else one that looks about as large as a flat layer. `half`: half the height of what is on it, in widths of the sheet.
 */
export const standing = (f: SceneFile, l: Look, a: Under, on: StandOn, scene: string, size?: number, half = 0.06): Space => {
  const { e, r } = rayOf(f, l), up = f.shots[l.shot].up, w = size ?? wideAt(f, l, a.p) * 0.8, to = less(e, a.p, 1), across = less(to, up); let at = [...a.p] as V3, z: number[], y: number[], foot = false;
  if (on === 'free') { z = [r[6], r[7], r[8]]; y = [r[3], r[4], r[5]]; }
  else if (on === 'ground') { const n = dot(a.n, up) > 0.6 ? a.n : up; z = n.map((v) => -v); y = less(to, n); if (Math.hypot(...y) < 1e-6) y = [r[3], r[4], r[5]]; y = unit(y); }
  else {
    const steep = Math.abs(dot(a.n, up)) < 0.55, flat = unit(less(steep ? a.n : Math.hypot(...across) > 1e-6 ? across : [-r[6], -r[7], -r[8]], up)); z = flat.map((v) => -v); y = up.map((v) => -v); foot = !steep;
    if (!steep) at = at.map((v, i) => v + up[i] * half * w) as V3;
  }
  const x = unit(cross(y, z)); y = cross(z, x);
  return { scene, shot: l.shot, t: f.shots[l.shot].t[l.i], at, turn: quatOf([x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]) as Quat, size: w, stand: on, ...(foot ? { foot } : {}) };
};
/** Along its own surface to where a finger points; free things keep their distance. Null when the finger points past the surface. */
export const along = (f: SceneFile, s: Space, l: Look): V3 | null => {
  const { e, d, r } = rayOf(f, l), m = rowsOfQuat(turned(s)), n = s.stand === 'free' ? [r[6], r[7], r[8]] : [m[2], m[5], m[8]], far = dot(less(s.at, e, 1), n), k = far / dot(d, n), now = dot(less(s.at, e, 1), [r[6], r[7], r[8]]);
  if (!(k > now * 0.15 && k < now * 12)) return null; return e.map((v, i) => v + d[i] * k) as V3;
};
/** How far away it is, as a multiple of how far the picture's scene is on the whole, and the same place nearer or farther. */
const middleFar = (f: SceneFile, l: Look) => { const { e, r } = rayOf(f, l), p = f.shots[l.shot].points, z: number[] = []; for (let k = 0; k < p.length; k += 6) if (p[k + 3] > 1e-6) { const q = dot([p[k] / p[k + 3] - e[0], p[k + 1] / p[k + 3] - e[1], p[k + 2] / p[k + 3] - e[2]], [r[6], r[7], r[8]]); if (q > 0) z.push(q); } z.sort((a, b) => a - b); return z[z.length >> 1] || 1; };
export const farOf = (f: SceneFile, s: Space, l: Look) => { const { e, r } = rayOf(f, l); return clamp(Math.log2(Math.max(1e-6, dot(less(s.at, e, 1), [r[6], r[7], r[8]])) / middleFar(f, l)), -4, 4); };
export const putFar = (f: SceneFile, s: Space, l: Look, far: number): V3 => { const { e, r } = rayOf(f, l), z = Math.max(1e-6, dot(less(s.at, e, 1), [r[6], r[7], r[8]])), k = (2 ** far * middleFar(f, l)) / z; return e.map((v, i) => v + (s.at[i] - v) * k) as V3; };

/** The scene's own directions as the one who put a thing down saw them: X to the right, Y up, Z towards the viewer. eye: how far the viewer was, along Z. */
export const axesOf = (f: SceneFile, s: Space): { x: V3; y: V3; z: V3; eye: V3 } | null => {
  const c = f.shots[s.shot] && cameraAt(f.shots[s.shot], s.t); if (!c) return null; const { r, t } = c, y = unit(f.shots[s.shot].up); let z = less([-r[6], -r[7], -r[8]], y); if (Math.hypot(...z) < 0.05) z = less([r[3], r[4], r[5]], y); z = unit(z); // straight down: what is below in the picture is nearer
  let x = unit(cross(y, z)); if (dot(x, [r[0], r[1], r[2]]) < 0) x = x.map((v) => -v) as V3; return { x, y, z: z as V3, eye: [0, 1, 2].map((i) => -(r[i] * t[0] + r[i + 3] * t[1] + r[i + 6] * t[2])) as V3 };
};
/** How far a thing was moved from where it was first put, along X, Y and Z, in its own first widths, and how near it may come. */
export const movedBy = (f: SceneFile, s: Space): { by: V3; near: number } | null => { const a = axesOf(f, s); if (!a) return null; const h = s.home ?? [...s.at, s.size], d = less(s.at, h, 1); return { by: [a.x, a.y, a.z].map((v) => dot(d, v) / h[3]) as V3, near: Math.max(0.1, (0.85 * dot(less(a.eye, h, 1), a.z)) / h[3]) }; };
/** Moves it to so far from there along one of them. */
export const moveTo = (f: SceneFile, s: Space, k: 0 | 1 | 2, v: number) => { const a = axesOf(f, s), m = movedBy(f, s); if (!a || !m) return; keepHome(s); const d = (v - m.by[k]) * s.home![3], w = [a.x, a.y, a.z][k]; s.at = s.at.map((q, i) => q + w[i] * d) as V3; delete s.hold; delete s.grow; };
export const keepHome = (s: Space) => { s.home ??= [...s.at, s.size]; };

/** Lines of a grid on a sheet, around a middle (0..1 on the sheet), as points of the sheet. */
export const gridLines = (cx: number, cy: number, wide: number, step = 0.12, n = 4): [number, number][][] => {
  const out: [number, number][][] = [], S = step * n; for (let k = -n; k <= n; k++) for (const turn of [0, 1]) { const l: [number, number][] = []; for (let j = -n; j <= n; j++) l.push(turn ? [cx + k * step, cy + j * step * wide] : [cx + j * step, cy + k * step * wide]); out.push(l); } return S ? out : [];
};

/** How much larger the same things are in one scan than in another of the same footage: by how far the corners lie that both see at one place of a picture. */
const share = (a: ReturnType<typeof solvedOf>, i: number, b: ReturnType<typeof solvedOf>, j: number): number => {
  const seen = (s: typeof a, i: number) => s.points.flatMap(({ p, from = 0, to = 1e9 }) => { if (i < from || i > to || p[3] < 1e-6) return []; const w = p.slice(0, 3).map((v) => v / p[3]), z = seenAt(s, i, w), { r, t } = s.poses[i]; return z && Math.abs(z[0]) < 0.5 && Math.abs(z[1]) < 0.5 ? [[z[0], z[1], r[6] * w[0] + r[7] * w[1] + r[8] * w[2] + t[2]]] : []; });
  const A = seen(a, i), l: number[] = []; for (const [u, v, z] of seen(b, j)) { let best: number[] | null = null, near = 0.02; for (const q of A) { const d = Math.hypot(q[0] - u, q[1] - v); if (d < near) { near = d; best = q; } } if (best) l.push(z / best[2]); }
  l.sort((x, y) => x - y); return l.length > 5 ? l[l.length >> 1] : 0;
};
/** The same thing in a new scan of the same footage: where it was put it looks as before. Null when the new scan does not know that moment. */
export const carried = (from: SceneFile, to: SceneFile, s: Space, scene: string): Space | null => {
  const A = from.shots[s.shot], n = shotAt(to, s.t), B = to.shots[n]; if (!A || !B || s.t < B.t[0] - 0.1 || s.t > B.t[B.t.length - 1] + 0.1) return null;
  const a = solvedOf(A), b = solvedOf(B), i = pictureAt(A, s.t), j = pictureAt(B, s.t), k = share(a, i, b, j); if (!k || !holdsAt(to, { shot: n, i: j })) return null;
  const p = a.poses[i], q = b.poses[j], e = eye(q), lens = a.f / b.f; // the new lens may be a little longer: what is seen stays where it is in the picture
  const see = (x: number[]) => [0, 1, 2].map((m) => (p.r[m * 3] * x[0] + p.r[m * 3 + 1] * x[1] + p.r[m * 3 + 2] * x[2] + p.t[m]) * k * (m < 2 ? lens : 1)), put = (x: number[]): V3 => { const c = see(x); return [0, 1, 2].map((m) => q.r[m] * c[0] + q.r[3 + m] * c[1] + q.r[6 + m] * c[2] + e[m]) as V3; };
  const m = rowsOfQuat(s.turn), t = [0, 1, 2].map((y) => [0, 1, 2].map((x) => p.r[y * 3] * m[x] + p.r[y * 3 + 1] * m[3 + x] + p.r[y * 3 + 2] * m[6 + x])), turn = quatOf([0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => q.r[y] * t[0][x] + q.r[3 + y] * t[1][x] + q.r[6 + y] * t[2][x])));
  const { hold: _, grow: __, ...rest } = s; return { ...rest, scene, shot: n, at: put(s.at), turn, size: s.size * k * lens, ...(s.home ? { home: [...put(s.home), s.home[3] * k * lens] as Space['home'] } : {}) };
};
