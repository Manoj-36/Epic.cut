// Turns what the tracking worker saw into ordinary keyframes. A place on a face, a body or an object is known for each
// picture of the file; here it is carried onto the canvas, through trims, speed, zoom and turns of the clip, and written
// down as a few keys that anybody can move afterwards. Nothing in here knows about models or screens.
import { bendOf, unbend } from './steady.ts';
import { type Clip, type Key, type KfProp, type Project, type Asset, assetOf, clamp, clipEnd, isTimed, keyed, newClip, sourceTime, uid } from './model.ts';
import { fitted, pose } from './geometry.ts';
import * as ops from './ops.ts';

export type What = 'face' | 'body' | 'hands' | 'object' | 'point';
/** Things that nobody can look for: they are pointed at by hand, once in every shot. */
export const byHand = (w: What) => w === 'object' || w === 'point';
export const FACE_PARTS = ['face', 'eyes', 'forehead', 'mouth'] as const;
/** Middle, width, height and turn (radians, clockwise), in pixels of the upright picture. */
export type Spot = [x: number, y: number, w: number, h: number, r: number];
/** A place pointed out by hand, at a moment of the file. */
export interface Mark { t: number; box: [number, number, number, number]; two?: [number, number] } // for a point the middle of the box counts; two: a second point
/** One face, body, hand or object through one shot. `from` is the sample its lists begin at. `side`: which of a person's own hands it is. */
export interface Person { shot: number; from: number; side?: 'left' | 'right'; parts: Record<string, (Spot | null)[]> }
/** `t`: moments looked at, in seconds of the file. `shots`: the sample each shot begins at. `crowds`: shots with several bodies, of which the clearest was taken. `weak`: samples where two looks at an object did not agree. */
export interface Found { what: What; t: number[]; shots: number[]; people: Person[]; crowds?: number[]; weak?: number[]; pair?: boolean } // pair: two points, which also tell size and turn
/** One place through the whole clip. */
export interface Path { t: number[]; shots: number[]; s: (Spot | null)[] }
/** Kept on a clip that follows something, so that it can be done again from a moment on. `off`: its place, size and turn against what it follows. */
export interface Follow { asset: string; what: What; part: string; size: boolean; turn: boolean; hide: boolean; off: [number, number, number, number]; shape: [number, number] }

const shotOf = (f: Found, i: number) => { let k = 0; while (k + 1 < f.shots.length && f.shots[k + 1] <= i) k++; return k; };
export const nearest = (t: number[], at: number) => { let lo = 0, hi = t.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (t[m] < at) lo = m + 1; else hi = m; } return lo > 0 && at - t[lo - 1] < t[lo] - at ? lo - 1 : lo; };
const main = (p: Person) => p.parts.face ?? p.parts.body ?? p.parts.hand ?? p.parts.object ?? p.parts.point ?? Object.values(p.parts)[0];
const count = (p: Person) => main(p).reduce((n, s) => n + (s ? 1 : 0), 0);
const near = (p: Person, i: number) => { const l = main(p); for (let d = 0; d < l.length; d++) { const s = l[i - p.from - d] ?? l[i - p.from + d]; if (s) return s; } return null; };

/** Who is meant, from which sample on. A later pick in the same shot takes over from the one before. */
export interface Pick { n: number; from: number }
/** Which person of each shot is meant: the one that was marked, else the only one there, else the one most like the last.
 *  Nothing here can recognise anybody, so where a new shot has several, it says that it is `unsure`. */
export const choose = (f: Found, marks: Mark[]): { picks: Pick[]; unsure: number[] } => {
  const picks: Pick[] = [], unsure: number[] = [...(f.crowds ?? [])], far = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.max(a[2], b[2]) + Math.abs(Math.log(a[2] / b[2]));
  const inShot = (k: number) => picks.filter((q) => f.people[q.n].shot === k);
  for (const m of [...marks].sort((a, b) => a.t - b.t)) {
    const i = nearest(f.t, m.t), k = shotOf(f, i), want: Spot = [(m.box[0] + m.box[2]) / 2, (m.box[1] + m.box[3]) / 2, m.box[2] - m.box[0], m.box[3] - m.box[1], 0]; let best = Infinity, n = -1;
    f.people.forEach((p, q) => { if (p.shot !== k) return; const s = near(p, i), d = s ? far(s, want) : Infinity; if (d < best) { best = d; n = q; } });
    if (n >= 0) { const had = inShot(k); if (had.at(-1)?.n !== n) picks.push({ n, from: had.length ? i : 0 }); const u = unsure.indexOf(k); if (u >= 0) unsure.splice(u, 1); }
  }
  const fill = (k: number, like: Spot | null, side?: Person['side']) => {
    if (inShot(k).length) return;
    const same = f.people.some((p) => p.shot === k && p.side === side) ? side : undefined, all = f.people.map((p, n) => ({ p, n })).filter(({ p }) => p.shot === k && (!same || p.side === same)), long = Math.max(0, ...all.map(({ p }) => count(p))), here = all.filter(({ p }) => count(p) > long * 0.3); // a left hand stays a left hand after a cut
    if (!here.length) return;
    if (here.length > 1) unsure.push(k);
    const width = (p: Person) => near(p, p.from)?.[2] ?? 0;
    picks.push({ n: (like ? here.sort((a, b) => far(near(a.p, a.p.from)!, like) - far(near(b.p, b.p.from)!, like)) : here.sort((a, b) => width(b.p) * count(b.p) - width(a.p) * count(a.p)))[0].n, from: 0 });
  };
  if (!byHand(f.what)) {
    const n = f.shots.length, first = f.shots.findIndex((_, k) => inShot(k).length > 0), at = Math.max(0, first), who = (k: number) => { const q = inShot(k)[0]; return q ? f.people[q.n] : null; }, like = (k: number) => { const p = who(k); return p ? near(p, p.from) : null; };
    fill(at, null);
    for (let k = at + 1; k < n; k++) fill(k, like(k - 1), who(k - 1)?.side);
    for (let k = at - 1; k >= 0; k--) fill(k, like(k + 1), who(k + 1)?.side);
  }
  return { picks, unsure: [...new Set(unsure)].sort((a, b) => a - b) };
};
/** The left or the right hand of every shot, the one seen longest where there are several. */
export const pickSide = (f: Found, side: Person['side']): Pick[] => f.shots.flatMap((_, k) => { const n = f.people.map((_, i) => i).filter((i) => f.people[i].shot === k && f.people[i].side === side).sort((a, b) => count(f.people[b]) - count(f.people[a]))[0]; return n === undefined ? [] : [{ n, from: 0 }]; });
/** The chosen people of every shot as one line. */
export const pathOf = (f: Found, picks: Pick[], part: string): Path => {
  const s: (Spot | null)[] = f.t.map(() => null);
  for (const { n, from } of [...picks].sort((a, b) => a.from - b.from)) { const p = f.people[n]; p?.parts[part]?.forEach((q, i) => { const at = p.from + i; if (at >= from ? q || from > 0 : q) s[at] = q; }); }
  return { t: f.t, shots: f.shots, s };
};
/** One line for each person of each shot, for tools that are meant for everybody. */
export const everyone = (f: Found): Pick[][] => f.people.filter((p) => count(p) > 2).map((p) => [{ n: f.people.indexOf(p), from: 0 }]);
/** Stretches of the file, in seconds, where the thing was not seen. */
export const gaps = (p: Path): [number, number][] => {
  const out: [number, number][] = [];
  for (let i = 0; i < p.s.length; i++) if (!p.s[i]) { const a = i; while (i < p.s.length && !p.s[i]) i++; out.push([p.t[a], i < p.t.length ? p.t[i] : p.t[p.t.length - 1]]); }
  return out;
};

// ---------- from the file to the canvas and back ----------

interface Fit { a: Asset; kx: number; ky: number; w: number; h: number }
const fitOf = (p: Project, c: Clip): Fit | null => {
  const a = assetOf(p, c); if (!a?.width || !a.height) return null;
  const [w, h] = fitted(c, a.width, a.height, p.width, p.height);
  return { a, w, h, kx: w / (a.width * Math.max(0.02, 1 - c.crop.l - c.crop.r)), ky: h / (a.height * Math.max(0.02, 1 - c.crop.t - c.crop.b)) };
};
const RAD = Math.PI / 180;
/** A place in the picture to a place on the canvas in project pixels, as the clip stands at that moment. The turn comes back in degrees. */
export const onCanvas = (p: Project, c: Clip, [x, y, w, h, r]: Spot, t: number, f = fitOf(p, c)): Spot | null => {
  if (!f) return null;
  const q = pose(c, t), fx = c.flipH ? -1 : 1, fy = c.flipV ? -1 : 1;
  const bend = bendOf(c, f.a.width / f.a.height, sourceTime(c, t)), [X, Y] = bend ? unbend(bend, x / f.a.width, y / f.a.height) : [x / f.a.width, y / f.a.height], big = bend ? 1 / Math.sqrt(Math.abs(bend[0] * bend[3] - bend[1] * bend[2])) : 1; if (bend) { r -= Math.atan2((bend[2] * f.a.height) / f.a.width, bend[0]); w *= big; h *= big; }
  const u = ((X - c.crop.l) / (1 - c.crop.l - c.crop.r) - 0.5) * f.w * q.sx * fx, v = ((Y - c.crop.t) / (1 - c.crop.t - c.crop.b) - 0.5) * f.h * q.sy * fy, a = q.rot * RAD, co = Math.cos(a), si = Math.sin(a);
  return [q.cx * p.width + u * co - v * si, q.cy * p.height + u * si + v * co, w * f.kx * Math.abs(q.sx), h * f.ky * Math.abs(q.sy), (r / RAD) * fx * fy + (c.flipV ? 180 : 0) + q.rot];
};
/** The other way round: where on the picture a place of the canvas lies. */
export const inPicture = (p: Project, c: Clip, [X, Y, w, h, r]: Spot, t: number): Spot | null => {
  const f = fitOf(p, c); if (!f) return null;
  const q = pose(c, t), a = -q.rot * RAD, dx = X - q.cx * p.width, dy = Y - q.cy * p.height, u = (dx * Math.cos(a) - dy * Math.sin(a)) / (f.w * (q.sx || 1)), v = (dx * Math.sin(a) + dy * Math.cos(a)) / (f.h * (q.sy || 1)), fx = c.flipH ? -1 : 1, fy = c.flipV ? -1 : 1;
  const bend = bendOf(c, f.a.width / f.a.height, sourceTime(c, t)), x = (u * fx + 0.5) * (1 - c.crop.l - c.crop.r) + c.crop.l, y = (v * fy + 0.5) * (1 - c.crop.t - c.crop.b) + c.crop.t; if (bend) { const big = Math.sqrt(Math.abs(bend[0] * bend[3] - bend[1] * bend[2])); w *= big; h *= big; }
  return [(bend ? bend[0] * x + bend[1] * y + bend[4] : x) * f.a.width, (bend ? bend[2] * x + bend[3] * y + bend[5] : y) * f.a.height, w / f.kx / Math.abs(q.sx || 1), h / f.ky / Math.abs(q.sy || 1), (r - q.rot - (c.flipV ? 180 : 0)) * RAD * fx * fy];
};

/** One picture of the project: where the thing is, or null. `cut` when the shot changes right before it. */
export interface Row { t: number; s: Spot | null; cut: boolean }
/** The path at every picture the project draws, between two moments of the timeline. A key set at such a moment is right
 *  for exactly the picture that is shown then, whatever the frame rate of the file and the speed of the clip. */
export const rowsOf = (p: Project, c: Clip, path: Path, from: number, to: number): Row[] => {
  const out: Row[] = [], a = Math.max(from, c.start), b = Math.min(to, clipEnd(c)), n = path.t.length, fit = fitOf(p, c); if (!n || !fit) return out;
  const pace = n > 1 ? (path.t[n - 1] - path.t[0]) / (n - 1) : 1, shot = new Set(path.shots.slice(1));
  // Where one picture of the file stays for several of the project (slow motion), going evenly between them looks calmer than steps.
  const step = (Math.abs(sourceTime(c, a + (b - a) * 0.55) - sourceTime(c, a + (b - a) * 0.45)) / Math.max(1e-6, (b - a) * 0.1)) / p.fps, glide = isTimed(c) && pace > step * 1.5;
  let was = -1, turn = 0, last = NaN;
  for (let k = Math.ceil(a * p.fps - 1e-4); k / p.fps < b - 1e-6; k++) {
    const t = k / p.fps, s = sourceTime(c, t + 0.02 / p.fps); let i = 0, hi = n - 1;
    while (i < hi) { const m = (i + hi + 1) >> 1; if (path.t[m] <= s + 1e-4) i = m; else hi = m - 1; }
    let q = s > path.t[n - 1] + pace * 2 || s < path.t[0] - pace * 2 ? null : path.s[i]; // parts of the file that were not looked at
    if (q && glide) { // half a picture back: early by as much as late
      const u = clamp((s - path.t[i]) / pace - 0.5, -0.5, 0.5), j = u < 0 ? i - 1 : i + 1, o = path.s[j];
      if (o && !shot.has(Math.max(i, j))) { const e = Math.abs(u), d = q; q = [0, 1, 2, 3, 4].map((z) => d[z] + (o[z] - d[z]) * e) as Spot; }
    }
    const v = q && onCanvas(p, c, q, t, fit);
    if (v) { if (!Number.isNaN(last)) while (v[4] + turn - last > 180) turn -= 360; if (!Number.isNaN(last)) while (v[4] + turn - last < -180) turn += 360; v[4] += turn; last = v[4]; }
    let cut = false; if (was >= 0 && was !== i) for (let j = Math.min(was, i) + 1; j <= Math.max(was, i); j++) if (shot.has(j)) cut = true;
    was = i; out.push({ t, s: v, cut });
  }
  return out;
};

// ---------- a few keys instead of many ----------

/** Fewest straight pieces found by halving: which rows must stay so that no other is off by more than 1. `off(a, m, b)` says how far row m is from the line between a and b. */
const thin = (a: number, b: number, off: (a: number, m: number, b: number) => number, keep: Set<number>) => {
  keep.add(a); keep.add(b);
  const todo: [number, number][] = [[a, b]];
  while (todo.length) {
    const [i, j] = todo.pop()!; let worst = 1, at = -1;
    for (let m = i + 1; m < j; m++) { const d = off(i, m, j); if (d > worst) { worst = d; at = m; } }
    if (at >= 0) { keep.add(at); todo.push([i, at], [at, j]); }
  }
};
export interface Line { t: number; v: number[] | null; cut: boolean }
/** Writes rows of values as keys of several properties at the same moments. `slack` gives for each property how far it may be off.
 *  Keys before `from` (clip time) stay. Where the thing is missing the last place is held. Returns how many moments got a key. */
export const writeKeys = (c: Clip, props: KfProp[], rows: Line[], slack: number[], from = -1): number => {
  const keep = new Set<number>(), stop = new Set<number>(), off = (a: number, m: number, b: number) => { const k = (rows[m].t - rows[a].t) / (rows[b].t - rows[a].t); let d = 0; for (let i = 0; i < props.length; i++) { const x = rows[a].v![i], e = (rows[m].v![i] - x - (rows[b].v![i] - x) * k) / slack[i]; d += e * e; } return Math.sqrt(d); };
  for (let i = 0; i < rows.length; i++) {
    if (!rows[i].v) continue;
    const a = i; while (i + 1 < rows.length && rows[i + 1].v && !rows[i + 1].cut) i++;
    thin(a, i, off, keep); stop.add(i);
  }
  const at = [...keep].sort((a, b) => a - b), round = (v: number) => Math.round(v * 1e5) / 1e5;
  if (!at.length) return 0;
  props.forEach((k, n) => {
    const made: Key[] = at.map((i) => ({ t: round(rows[i].t - c.start), v: round(rows[i].v![n]), e: stop.has(i) ? 'hold' : 'linear' }));
    c.kf[k] = [...(from >= 0 ? (c.kf[k] ?? []).filter((q) => q.t < from - 1e-3) : []), ...made];
  });
  return at.length;
};
/** Out of sight while the thing is: opacity 0, and back when it returns. */
const hide = (c: Clip, rows: Row[], from: number) => {
  const old = from >= 0 ? (c.kf.opacity ?? []).filter((q) => q.t < from - 1e-3) : [], made: Key[] = []; let on = true;
  for (const r of rows) if (!!r.s !== on) { on = !!r.s; made.push({ t: Math.round((r.t - c.start) * 1e5) / 1e5, v: on ? c.opacity : 0, e: 'hold' }); }
  if (made.length && !old.length && made[0].t > 1e-3) made.unshift({ t: 0, v: c.opacity, e: 'hold' });
  if (old.length || made.length) c.kf.opacity = [...old, ...made]; else delete c.kf.opacity;
};

/** Whether `hide` may write opacity: a fade somebody set by hand stays as it is. */
const mayHide = (c: Clip, how: How) => how.hide && (!c.kf.opacity?.length || !!c.follow?.hide);

/** Off by this share of the canvas's shorter side is not seen. */
const TOL = 0.0025;
const sizeOf = (s: Spot) => Math.sqrt(s[2] * s[3]);
const seen = (rows: Row[], at: number) => { let best: Spot | null = null, d = Infinity; for (const r of rows) if (r.s && Math.abs(r.t - at) < d) { d = Math.abs(r.t - at); best = r.s; } return best; };
export interface How { what: What; part: string; size: boolean; turn: boolean; hide: boolean }

/** Makes a text, sticker or picture follow. It keeps the place it has now, seen from the thing it follows, at the moment `at` of the timeline. */
export const attach = (p: Project, item: Clip, c: Clip, path: Path, how: How, at: number, from = -1): number => {
  const rows = rowsOf(p, c, path, item.start + Math.max(0, from), clipEnd(item)), s = seen(rows, at); if (!s) return 0;
  const l = clamp(at - item.start, 0, item.dur), z = sizeOf(s), a = how.turn ? -s[4] * RAD : 0, dx = (0.5 + keyed(item, 'x', l)) * p.width - s[0], dy = (0.5 + keyed(item, 'y', l)) * p.height - s[1], scale = keyed(item, 'scale', l), rot = keyed(item, 'rotation', l);
  const off: Follow['off'] = [(dx * Math.cos(a) - dy * Math.sin(a)) / z, (dx * Math.sin(a) + dy * Math.cos(a)) / z, scale / z, rot - s[4]];
  const props: KfProp[] = ['x', 'y'], m = Math.min(p.width, p.height) * TOL, slack = [m / p.width, m / p.height], reach = Math.max(z, scale * Math.min(p.width, p.height) * 0.3) / 2;
  if (how.size) { props.push('scale'); slack.push((scale * m * 1.5) / reach); }
  if (how.turn) { props.push('rotation'); slack.push((m * 1.5) / reach / RAD); }
  const lines = rows.map((r): Line => {
    if (!r.s) return { t: r.t, v: null, cut: r.cut };
    const k = how.size ? sizeOf(r.s) : z, b = how.turn ? r.s[4] * RAD : 0, v = [(r.s[0] + (off[0] * Math.cos(b) - off[1] * Math.sin(b)) * k) / p.width - 0.5, (r.s[1] + (off[0] * Math.sin(b) + off[1] * Math.cos(b)) * k) / p.height - 0.5];
    if (how.size) v.push(clamp(off[2] * k, 0.02, 12)); if (how.turn) v.push(r.s[4] + off[3]);
    return { t: r.t, v, cut: r.cut };
  });
  const n = writeKeys(item, props, lines, slack, from), veil = mayHide(item, how);
  if (veil) hide(item, rows, from); else if (item.follow?.hide && from < 0) delete item.kf.opacity;
  item.follow = { asset: c.assetId!, ...how, hide: veil, off, shape: [s[2] / z, s[3] / z] };
  return n;
};

/** Fills what was not seen, shot by shot: evenly between two sightings, else the nearest one. A face that is hidden must not show for the moment it takes to find it again. */
export const bridge = (rows: Row[]): Row[] => {
  const out = rows.map((r) => ({ ...r }));
  for (let i = 0; i < out.length; i++) {
    if (out[i].s) continue;
    let a = i, b = i; while (a > 0 && !out[a].cut && !out[a].s) a--; while (b < out.length - 1 && !out[b + 1].cut && !out[b].s) b++;
    const l = out[a].s, r = out[b].s; if (l || r) out[i].s = l && r ? (l.map((v, k) => v + ((r[k] - v) * (out[i].t - out[a].t)) / (out[b].t - out[a].t)) as Spot) : l ?? r;
  }
  return out;
};

/** Makes the mask of an effect layer follow, `grow` times as large as the thing. */
export const attachRegion = (p: Project, fx: Clip, c: Clip, path: Path, how: How, grow: number, from = -1): number => {
  const seenRows = rowsOf(p, c, path, fx.start + Math.max(0, from), clipEnd(fx)), rows = how.hide ? seenRows : bridge(seenRows), s = rows.find((r) => r.s)?.s; if (!s) return 0;
  const m = Math.min(p.width, p.height) * TOL * 1.5, props: KfProp[] = ['maskX', 'maskY', 'maskW', 'maskH'], slack = [m / p.width, m / p.height, (2 * m) / p.width, (2 * m) / p.height];
  if (how.turn) { props.push('maskR'); slack.push((m * 2) / sizeOf(s) / RAD); }
  const n = writeKeys(fx, props, rows.map((r) => ({ t: r.t, cut: r.cut, v: r.s && [r.s[0] / p.width - 0.5, r.s[1] / p.height - 0.5, clamp((r.s[2] * grow) / p.width, 0.01, 3), clamp((r.s[3] * grow) / p.height, 0.01, 3), ...(how.turn ? [r.s[4]] : [])] })), slack, from);
  const veil = mayHide(fx, how); if (veil) hide(fx, rows, from);
  fx.follow = { asset: c.assetId!, ...how, hide: veil, off: [0, 0, grow, 0], shape: [s[2] / sizeOf(s), s[3] / sizeOf(s)] };
  return n;
};
/** Makes the clip's own mask follow something in its own picture. */
export const attachMask = (p: Project, c: Clip, path: Path, grow: number): number => {
  // Mask places count from the cropped, mirrored picture, whatever its size and place on the canvas.
  const a = assetOf(p, c); if (!a) return 0;
  const flat: Clip = { ...c, kf: {}, x: 0, y: 0, scale: 1, rotation: 0, animIn: '', animOut: '', animLoop: '' }, [w, h] = fitted(c, a.width, a.height, p.width, p.height), m = Math.min(w, h) * TOL * 1.5;
  return writeKeys(c, ['maskX', 'maskY', 'maskW', 'maskH', 'maskR'], rowsOf(p, flat, path, c.start, clipEnd(c)).map((r) => ({ t: r.t, cut: r.cut, v: r.s && [(r.s[0] - p.width / 2) / w, (r.s[1] - p.height / 2) / h, clamp((r.s[2] * grow) / w, 0.01, 3), clamp((r.s[3] * grow) / h, 0.01, 3), r.s[4]] })), [m / w, m / h, (2 * m) / w, (2 * m) / h, 2]);
};

/** Moves the clip itself so that the thing stays in the middle and the canvas stays full. `calm` 0..1: how slowly the picture follows. */
export const keepMiddle = (p: Project, c: Clip, path: Path, zoom: number, calm: number): number => {
  for (const k of ['x', 'y', 'scale', 'rotation'] as const) delete c.kf[k];
  Object.assign(c, { fit: 'cover', x: 0, y: 0, scale: zoom, rotation: 0 });
  const f = fitOf(p, c); if (!f) return 0;
  const bare: Clip = { ...c, animIn: '', animOut: '', animLoop: '' }, rows = rowsOf(p, bare, path, c.start, clipEnd(c)), mx = Math.max(0, (f.w * zoom) / p.width - 1) / 2, my = Math.max(0, (f.h * zoom) / p.height - 1) / 2;
  const want = rows.map((r) => r.s && [0.5 - r.s[0] / p.width, 0.5 - r.s[1] / p.height]), R = Math.max(1, Math.round((0.12 + calm * 0.9) * p.fps));
  // Each shot is steadied on its own; where the thing is missing the picture stays where it was going.
  const lines: Line[] = rows.map((r) => ({ t: r.t, v: null, cut: r.cut }));
  for (let i = 0; i < rows.length; i++) {
    const a = i; while (i + 1 < rows.length && !rows[i + 1].cut) i++;
    const known = want.slice(a, i + 1); if (!known.some(Boolean)) { const v = lines[a - 1]?.v ?? [0, 0]; for (let j = a; j <= i; j++) lines[j].v = v; continue; }
    let last = known.find(Boolean)!; const full = known.map((q) => (last = q ?? last)), L = full.length;
    for (let j = 0; j < L; j++) { let x = 0, y = 0, w = 0; for (let d = -R; d <= R; d++) { const q = full[clamp(j + d, 0, L - 1)], g = Math.exp(-4.5 * (d / R) ** 2); x += q[0] * g; y += q[1] * g; w += g; } lines[a + j].v = [clamp(x / w, -mx, mx), clamp(y / w, -my, my)]; }
  }
  return writeKeys(c, ['x', 'y'], lines, [TOL * 1.8, TOL * 1.8]);
};

// ---------- ready-made layers ----------

const layer = (c: Clip, o: Partial<Clip>, soft: number, invert = false): Clip => newClip('fx', { id: uid(), start: c.start, dur: c.dur, ...o, mask: { shape: 'circle', x: 0, y: 0, w: 0.3, h: 0.3, rotation: 0, feather: soft, invert } });
export type Patch = 'blur' | 'pixel' | 'spot' | 'object';
/** An effect layer that only works on the place that is followed: hides a face, or darkens everything around it. */
export const patch = (p: Project, c: Clip, path: Path, how: How, kind: Patch): Clip | null => {
  const fx = kind === 'spot' ? layer(c, { adjust: { ...newClip('fx').adjust, exposure: -0.75, saturation: -0.25 } }, 0.22, true) : layer(c, kind === 'object' ? { effect: 'blurobject', effectAmount: 0.8 } : { effect: kind, effectAmount: kind === 'blur' ? 1 : 0.7 }, 0.05);
  if (kind === 'object') fx.mask = { ...fx.mask, shape: 'rect', feather: 0.03, round: 0.2 }; // plates and screens have corners
  // A hidden face must stay hidden: when it is not seen for a moment, the patch waits where it was.
  if (!attachRegion(p, fx, c, path, { ...how, hide: kind === 'spot' && how.hide }, kind === 'spot' ? 1.7 : kind === 'object' ? 1.2 : 1.45)) return null;
  ops.place(p, fx); return fx;
};

/** Where the thing followed by a clip should be by the clip's own place: what a corrected key says. In pixels of the picture. */
export const placeFrom = (p: Project, item: Clip, c: Clip, t: number): Spot | null => {
  const f = item.follow; if (!f) return null;
  const l = clamp(t - item.start, 0, item.dur);
  if (item.kind === 'fx') return inPicture(p, c, [(keyed(item, 'maskX', l) + 0.5) * p.width, (keyed(item, 'maskY', l) + 0.5) * p.height, (keyed(item, 'maskW', l) * p.width) / f.off[2], (keyed(item, 'maskH', l) * p.height) / f.off[2], f.turn ? keyed(item, 'maskR', l) : 0], t);
  const z = keyed(item, 'scale', l) / f.off[2], r = f.turn ? keyed(item, 'rotation', l) - f.off[3] : 0, a = r * RAD;
  return inPicture(p, c, [(keyed(item, 'x', l) + 0.5) * p.width - (f.off[0] * Math.cos(a) - f.off[1] * Math.sin(a)) * z, (keyed(item, 'y', l) + 0.5) * p.height - (f.off[0] * Math.sin(a) + f.off[1] * Math.cos(a)) * z, f.shape[0] * z, f.shape[1] * z, r], t);
};
