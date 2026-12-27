// The points that the scan found, as dots on the canvas, and the flat surface through those that are marked. Pure sums.
import { type Clip, type Project, type Space, assetOf } from '../../core/model.ts';
import { type M3, type Quat, type SceneFile, type V3, cameraAt, laid, mapM, quatOf, shotAt } from '../../core/space.ts';
import { solvedOf } from '../../ai/space/keep.ts';
import { eye } from '../../ai/space/solve.ts';
import { type Through, meets, seenAt, through, under } from '../../ai/space/surface.ts';
import { type Look, pictureAt, shownAt } from './place.ts';

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: number[]): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, less = (a: number[], n: number[], k = dot(a, n)) => a.map((v, i) => v - n[i] * k);

/** One point of the scan on the canvas (0..1). k: its number in the shot. sure: 0 to 1. */
export interface Dot { k: number; x: number; y: number; sure: number }
const LATE = 4; // pictures before and after a point was seen in which it still shows
/** Every point that can really be seen in the picture on the screen; those of `keep` in any case. */
export const dotsAt = (p: Project, f: SceneFile, foot: Clip, t: number, keep?: ReadonlySet<number>): { shot: number; i: number; dots: Dot[] } | null => {
  const at = shownAt(foot, assetOf(p, foot)?.fps || 30, t), shot = shotAt(f, at), s = f.shots[shot], c = s && cameraAt(s, at); if (!c) return null;
  const i = pictureAt(s, at), { r, t: g } = c, q = s.points, n = q.length / 6, long = Math.max(f.w, f.h), kx = (s.lens * long) / f.w, ky = (s.lens * long) / f.h, m = laid(p, foot, f.w, f.h, t), dots: Dot[] = [];
  for (let k = 0; k < n; k++) {
    const must = keep?.has(k); if (!must && s.span && (i < s.span[k * 2] - LATE || i > s.span[k * 2 + 1] + LATE)) continue;
    const a = q[k * 6], b = q[k * 6 + 1], d = q[k * 6 + 2], w = q[k * 6 + 3], z = r[6] * a + r[7] * b + r[8] * d + g[2] * w; if (z < 1e-6) continue;
    const X = (kx * (r[0] * a + r[1] * b + r[2] * d + g[0] * w)) / z + 0.5, Y = (ky * (r[3] * a + r[4] * b + r[5] * d + g[1] * w)) / z + 0.5; if (X < 0 || Y < 0 || X > 1 || Y > 1) continue;
    const [x, y] = mapM(m, X, Y); if (x < 0 || y < 0 || x > 1 || y > 1) continue; dots.push({ k, x, y, sure: Math.min(1, q[k * 6 + 4] / 30) / (1 + 1.2 * Math.max(0, q[k * 6 + 5] - 0.1)) });
  }
  return { shot, i, dots };
};
/** So few that a finger can take one: no two nearer than `gap` points of the page. Marked ones may lie closer together. Those shown before stay as long as they can, so nothing flickers while it plays. */
export const thin = (dots: Dot[], w: number, h: number, gap: number, was?: ReadonlySet<number>, keep?: ReadonlySet<number>): Dot[] => {
  const cell = gap, W = Math.ceil(w / cell) + 1, grid = new Map<number, Dot[]>(), out: Dot[] = [], rank = (d: Dot) => (keep?.has(d.k) ? 3 : was?.has(d.k) ? 1.5 : 0) + d.sure;
  for (const d of [...dots].sort((a, b) => rank(b) - rank(a))) {
    const X = d.x * w, Y = d.y * h, cx = Math.floor(X / cell), cy = Math.floor(Y / cell), g = keep?.has(d.k) ? gap * 0.5 : was?.has(d.k) ? gap * 0.7 : gap; let near = false;
    for (let j = -1; j < 2 && !near; j++) for (let i = -1; i < 2 && !near; i++) for (const o of grid.get((cy + j) * W + cx + i) ?? []) if (Math.hypot(o.x * w - X, o.y * h - Y) < g) { near = true; break; }
    if (near) continue; out.push(d); const o = cy * W + cx, l = grid.get(o); if (l) l.push(d); else grid.set(o, [d]);
  }
  return out;
};
/** The points inside a loop drawn on the canvas. */
export const inLoop = (dots: Dot[], loop: [number, number][]): number[] => dots.filter(({ x, y }) => { let on = false; for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) if (loop[i][1] > y !== loop[j][1] > y && x < ((loop[j][0] - loop[i][0]) * (y - loop[i][1])) / (loop[j][1] - loop[i][1]) + loop[i][0]) on = !on; return on; }).map((d) => d.k);

/** The flat surface that the marks give. w, h: how large the marked part is, as wide as a sheet is long. off: marks that do not lie on it. flat: whether they make a surface at all. */
export interface Target { shot: number; i: number; at: V3; turn: Quat; size: number; w: number; h: number; n: number[]; off: Set<number>; flat: boolean; far: boolean; on: 'wall' | 'ground'; look: { u: number; v: number } }
const SHEET = 0.8; // how much of the picture's width a sheet takes up where it lies

/** Lays a sheet on a surface: on the ground its foot points to the viewer, else its upper edge is up. */
const layOn = (n: number[], up: number[], to: number[]): { x: number[]; y: number[]; turn: Quat } => { const z = n.map((v) => -v), flat = Math.abs(dot(n, up)) > 0.75, a = less(flat ? to : up.map((v) => -v), n), y = unit(Math.hypot(...a) > 1e-6 ? a : less([0, 1, 0], n)), x = unit(cross(y, z)); return { x, y, turn: quatOf([x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]) }; };
const wideAt = (f: SceneFile, shot: number, i: number, at: number[]) => { const s = solvedOf(f.shots[shot]), q = s.poses[i], e = eye(q); return (Math.max(1e-6, dot(less(at, e, 1), [q.r[6], q.r[7], q.r[8]])) * (f.w / Math.max(f.w, f.h))) / s.f; };
const made = (f: SceneFile, shot: number, i: number, at: V3, n: number[], w: number, h: number, more: Pick<Target, 'off' | 'flat' | 'far' | 'look'>): Target => { const s = solvedOf(f.shots[shot]), up = f.shots[shot].up, l = layOn(n, up, less(eye(s.poses[i]), at, 1)); return { shot, i, at, turn: l.turn, size: wideAt(f, shot, i, at) * SHEET, w, h, n, on: Math.abs(dot(n, up)) > 0.6 ? 'ground' : 'wall', ...more }; };

/** Through marked points. The picture is the one on the screen, or, when most of them lie behind the camera by now, the one in which most were seen. */
export const targetOf = (f: SceneFile, shot: number, i: number, marks: number[]): Target | null => {
  const sh = f.shots[shot], s = solvedOf(sh); if (!sh || !marks.length) return null;
  const front = (j: number) => { const { r, t } = s.poses[j]; let n = 0; for (const k of marks) { const { p } = s.points[k], z = r[6] * p[0] + r[7] * p[1] + r[8] * p[2] + t[2] * p[3]; if (z > 1e-6 && Math.abs((s.f * (r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + t[0] * p[3])) / z) < 0.5 && Math.abs((s.f * (r[3] * p[0] + r[4] * p[1] + r[5] * p[2] + t[1] * p[3])) / z) < 0.6) n++; } return n; };
  let j = i, n = front(i); if (n < marks.length && sh.span) for (const k of marks) { const m = Math.round((sh.span[k * 2] + sh.span[k * 2 + 1]) / 2), q = front(m); if (q > n) { n = q; j = m; } }
  const o = through(s, j, marks); if (!o) return null; const { r, t } = s.poses[j], up = sh.up, uv: [number, number][] = []; // where the marks that lie on it are in the picture
  marks.forEach((k, a) => { if (o.off[a]) return; const { p } = s.points[k], z = r[6] * p[0] + r[7] * p[1] + r[8] * p[2] + t[2] * p[3]; uv.push([(s.f * (r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + t[0] * p[3])) / z, (s.f * (r[3] * p[0] + r[4] * p[1] + r[5] * p[2] + t[1] * p[3])) / z]); });
  return framed(f, shot, o, uv, new Set(marks.filter((_, a) => o.off[a])), o.share >= (marks.length < 5 ? 0.99 : 0.6), up);
};
const framed = (f: SceneFile, shot: number, o: Pick<Through, 'i' | 'slope' | 'n' | 'far'>, uv: [number, number][], off: Set<number>, flat: boolean, up: number[]): Target | null => {
  const s = solvedOf(f.shots[shot]), P = uv.flatMap(([u, v]) => { const q = meets(s, o, u, v); return q ? [q] : []; }); if (!P.length) return null;
  const c = [0, 1, 2].map((k) => P.reduce((a, q) => a + q[k], 0) / P.length), { x, y } = layOn(o.n, up, less(eye(s.poses[o.i]), c, 1)), X = P.map((q) => dot(less(q, c, 1), x)).sort((a, b) => a - b), Y = P.map((q) => dot(less(q, c, 1), y)).sort((a, b) => a - b), cut = (l: number[]) => { const e = Math.floor(l.length * 0.04); return [l[e], l[l.length - 1 - e]]; }; // the middle of what was marked, without the outermost few
  const [x0, x1] = cut(X), [y0, y1] = cut(Y), at = c.map((v, k) => v + (x[k] * (x0 + x1)) / 2 + (y[k] * (y0 + y1)) / 2) as V3, size = wideAt(f, shot, o.i, at) * SHEET, some = P.length > 2, w = some ? Math.min(2.5, Math.max(0.3, ((x1 - x0) / size) * 1.12)) : 0.6, h = some ? Math.min(2.5, Math.max(0.16, ((y1 - y0) / size) * 1.12)) : 0.34;
  const { r, t } = s.poses[o.i], z = r[6] * at[0] + r[7] * at[1] + r[8] * at[2] + t[2], look = { u: (s.f * (r[0] * at[0] + r[1] * at[1] + r[2] * at[2] + t[0])) / z, v: (s.f * (r[3] * at[0] + r[4] * at[1] + r[5] * at[2] + t[1])) / z };
  return made(f, shot, o.i, at, o.n, w, h, { off, flat, far: o.far, look });
};
/** At a place without a point: what lies under the finger there. */
export const targetAt = (f: SceneFile, l: Look, a = under(solvedOf(f.shots[l.shot]), l.i, l.u, l.v)): Target => made(f, l.shot, l.i, [...a.p] as V3, a.n, 0.6, 0.34, { off: new Set(), flat: true, far: false, look: { u: l.u, v: l.v } });

/** The same target once the pictures were asked how far its middle is: nearer or farther on the same line of sight, when that is sure and not something else in front. */
export const settled = (f: SceneFile, q: Target, a: { p: number[]; sure: number }): Target => { const s = solvedOf(f.shots[q.shot]), e = eye(s.poses[q.i]), to = less(q.at, e, 1), k = dot(less(a.p, e, 1), to) / dot(to, to); return a.sure < 0.5 || !(k > 0.75 && k < 1.33) || q.far ? q : { ...q, at: e.map((v, j) => v + to[j] * k) as V3, size: q.size * k }; };

/** The sheet of a target as a layer keeps it. */
export const sheetFor = (f: SceneFile, q: Target, scene: string): Space => ({ scene, shot: q.shot, t: f.shots[q.shot].t[q.i], at: q.at, turn: q.turn, size: q.size, stand: q.on });
/** From the canvas to a sheet and back is one matrix; a place on the canvas as a place on the sheet (0..1). */
export const onSheet = (back: M3, x: number, y: number): [number, number] | null => { const q = mapM(back, x, y); return Number.isFinite(q[0]) && Number.isFinite(q[1]) ? [q[0], q[1]] : null; };

/** Something of the scan that is followed through the clip once more: where it is in the picture, and in space. from, to: the pictures the scan saw it in. */
export interface Spot { u: number; v: number; at: number[]; from?: number; to?: number }
const GRIPS = 8; // so many are followed; together they tell how a surface moves, grows and turns
const placed = (p: number[]) => p.slice(0, 3).map((x) => x / Math.max(p[3], 1e-6));
/** The points by which a surface is held: the best one near its middle, then always the one farthest from those there are, good ones first. */
export const grips = (f: SceneFile, q: Pick<Target, 'shot' | 'i' | 'look'> & { off?: ReadonlySet<number> }, marks: readonly number[], most = GRIPS): Spot[] => {
  const v = solvedOf(f.shots[q.shot]), l = marks.flatMap((k) => { if (q.off?.has(k)) return []; const { p, err, n, from, to } = v.points[k], at = placed(p), z = seenAt(v, q.i, at); return z && Math.abs(z[0]) < 0.5 && Math.abs(z[1]) < 0.5 ? [{ bad: 0.05 * err + 0.5 / n, u: z[0], v: z[1], at, from, to }] : []; });
  const out: typeof l = [], away = (o: (typeof l)[number]) => Math.min(...out.map((x) => Math.hypot(x.u - o.u, x.v - o.v)));
  while (out.length < most && l.length) { let best = 0, top = -Infinity; l.forEach((o, k) => { const w = out.length ? away(o) - o.bad : -Math.hypot(o.u - q.look.u, o.v - q.look.v) - o.bad; if (w > top) { top = w; best = k; } }); out.push(l.splice(best, 1)[0]); if (!l.some((o) => away(o) > 0.004)) break; }
  return out.map(({ bad: _, ...o }) => o);
};
