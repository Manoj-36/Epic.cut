// Two ways of framing a shot by pointing at it: a close-up of one detail, and the next shot laid so that its subject stands
// exactly where the subject of the shot before it stood (a matched cut). Both only change the place, size and crop of a clip.
import { type Clip, type Project, assetOf, clamp, clipEnd, findClip, isTimed, keyed, live, mainTrack, sourceTime } from './model.ts';
import { split } from './ops.ts';
import { onCanvas } from './follow.ts';

const PLACE = ['x', 'y', 'scale', 'rotation', 'cropL', 'cropT', 'cropR', 'cropB'] as const;
export const ZOOM = [1.5, 8] as const;
/** The largest part of a file, in its pixels, that has the shape of the project. */
const widest = (p: Project, c: Clip): [number, number, number, number] | null => { const a = assetOf(p, c); if (!a?.width || !a.height) return null; const w = Math.min(a.width, (a.height * p.width) / p.height); return [w, (w * p.height) / p.width, a.width, a.height]; };
/** How sharp a close-up is: pixels of the file for one of the project, 1 is full sharpness. */
export const sharpness = (p: Project, c: Clip, zoom: number) => { const w = widest(p, c); return w ? w[0] / zoom / p.width : 0; };
/** Below this a close-up is seen to be soft, and below the second it should not be used. It was .6 while enlarged pictures were drawn plainly;
 *  the drawing of engine/shaders.near.ts is measured to be as sharp at .4 as that was at .6. */
export const SOFT = 0.4, POOR = 0.25;
/** The closest a clip can be shown and still look sharp. */
export const sharpest = (p: Project, c: Clip) => sharpness(p, c, 1) / SOFT;
export const isSharp = (p: Project, c: Clip, zoom: number) => sharpness(p, c, zoom) > SOFT - 1e-3;

/** Fills the picture with what lies around a place of the file (in its pixels), nothing else changes. */
export const frameDetail = (p: Project, c: Clip, [x, y]: [number, number], zoom: number) => {
  const q = widest(p, c); if (!q) return false; const [W, H, aw, ah] = q, w = W / zoom, h = H / zoom, l = clamp(x - w / 2, 0, aw - w), t = clamp(y - h / 2, 0, ah - h);
  for (const k of PLACE) delete c.kf[k];
  Object.assign(c, { fit: 'cover', x: 0, y: 0, scale: 1, rotation: 0, crop: { l: l / aw, t: t / ah, r: 1 - (l + w) / aw, b: 1 - (t + h) / ah } });
  return true;
};
/** `clip`: the whole clip, `on`: from the moment on, `short`: a second of close-up, then the shot as it was. */
export type How = 'short' | 'on' | 'clip';
/** Makes a detail shot. Gives back the clip that shows it, or null when the clip has no picture. */
export const detailShot = (p: Project, id: string, at: number, spot: [number, number], zoom: number, how: How, long = 1): string | null => {
  const f = findClip(p, id); if (!f || !assetOf(p, f.clip)) return null; let one = id;
  if (how !== 'clip') {
    const c = f.clip, t = clamp(at, c.start, clipEnd(c));
    if (t - c.start > 0.1 && clipEnd(c) - t > 0.1) one = split(p, id, t) ?? id;
    const n = findClip(p, one)!.clip; if (how === 'short' && n.dur > long + 0.15) split(p, one, n.start + long);
  }
  const c = findClip(p, one)!.clip; return frameDetail(p, c, spot, zoom) ? one : null;
};

/** How far the next shot is moved, in shares of the picture, and how much larger it is made. */
export interface Shift { x: number; y: number; k: number }
export const NONE: Shift = { x: 0, y: 0, k: 1 };
/** The shot before a clip on the main track, when they touch. */
export const shotBefore = (p: Project, id: string): Clip | null => { const cs = mainTrack(p).clips, i = cs.findIndex((c) => c.id === id), a = cs[i - 1]; return a && cs[i].start - clipEnd(a) < 0.05 ? a : null; };
/** Moves and scales a clip with everything it does over time, around the middle of the picture. */
export const shift = (c: Clip, s: Shift) => {
  for (const [k, by] of [['x', s.x], ['y', s.y]] as const) { c[k] = c[k] * s.k + by; for (const q of c.kf[k] ?? []) { q.v = q.v * s.k + by; if (q.of) q.of = [q.of[0] * s.k + by, q.of[1] * s.k + by]; } }
  c.scale *= s.k; for (const q of c.kf.scale ?? []) { q.v *= s.k; if (q.of) q.of = [q.of[0] * s.k, q.of[1] * s.k]; }
};
export const matchCut = (p: Project, id: string, s: Shift) => { const f = findClip(p, id); if (!f || (s.x === 0 && s.y === 0 && s.k === 1)) return false; shift(f.clip, s); return true; };
/** One picture of a clip, standing still as it is at a moment. */
const held = (c: Clip, t: number, start: number, o: Partial<Clip>): Clip => {
  const l = t - c.start, q = live(c, l), put = { x: keyed(c, 'x', l), y: keyed(c, 'y', l), scale: keyed(c, 'scale', l), rotation: keyed(c, 'rotation', l) };
  return { ...q, ...put, kf: {}, ...(isTimed(c) ? { in: sourceTime(c, t), span: 0, still: true, curve: null, speed: 1, reverse: false } : {}), trans: null, animIn: '', animOut: '', animLoop: '', start, dur: 1, ...o };
};
/** What the stage shows while a cut is matched: the first picture of the next shot, and over it the last one of the shot before, see-through. */
export const ghost = (p: Project, id: string, s: Shift, veil: number): Project => {
  const f = findClip(p, id), a = shotBefore(p, id); if (!f || !a) return p; const b = f.clip, at = b.start, under = held(b, b.start, at, {}); shift(under, s);
  const over = held(a, clipEnd(a) - 1 / (p.fps || 30), at, { id: `${a.id}~`, opacity: veil, blend: 'normal' });
  return { ...p, bg: { ...p.bg, type: 'color', color: '#0d0d0d' }, tracks: [{ ...mainTrack(p), hidden: false, clips: [under] }, { id: 'match', kind: 'overlay', muted: true, hidden: false, locked: false, clips: [over] }] };
};
/** The shift that puts one box over another; boxes are middle and size in shares of the picture. */
export const fitOver = (a: [number, number, number, number], b: [number, number, number, number]): Shift => {
  const k = clamp(Math.sqrt((a[2] * a[3]) / Math.max(1e-9, b[2] * b[3])), 0.25, 4); return { k, x: a[0] - 0.5 - (b[0] - 0.5) * k, y: a[1] - 0.5 - (b[1] - 0.5) * k };
};

/** Middle and size, in shares of the picture. */
export type Box = [number, number, number, number];
const moved = (b: Box, s: Shift): Box => [(b[0] - 0.5) * s.k + 0.5 + s.x, (b[1] - 0.5) * s.k + 0.5 + s.y, b[2] * s.k, b[3] * s.k];
/** Shots up to this length belong to a quick run, and one look at them is enough: nobody gets far in that time. */
export const QUICK = 0.7;
const isPicture = (c?: Clip) => !!c && (c.kind === 'video' || c.kind === 'image'), touch = (a?: Clip, b?: Clip) => !!a && !!b && isPicture(a) && isPicture(b) && b.start - clipEnd(a) < 0.05;
/** The shots, one touching the next on the main track, that are lined up together: those chosen, or else the quick ones round a cut, or else all. `n` of `shots` are taken, the others could follow. */
export const runAt = (p: Project, id: string, chosen: string[] = []): { shots: Clip[]; n: number } => {
  const cs = mainTrack(p).clips, i = cs.findIndex((c) => c.id === id); let a = i, z = i; if (i < 1) return { shots: [], n: 0 };
  while (touch(cs[a - 1], cs[a])) a--; while (touch(cs[z], cs[z + 1])) z++;
  const picked = cs.map((c, k) => (chosen.includes(c.id) && k >= a && k <= z ? k : -1)).filter((k) => k >= 0);
  if (picked.length > 1) return { shots: cs.slice(picked[0], z + 1), n: picked.at(-1)! - picked[0] + 1 };
  const quick = (k: number) => k >= a && k <= z && cs[k].dur <= QUICK; let f = i, l = i; while (quick(f - 1)) f--; while (quick(l + 1)) l++;
  return quick(i) && l - f > 1 ? { shots: cs.slice(f, z + 1), n: l - f + 1 } : { shots: cs.slice(a, z + 1), n: z - a + 1 };
};
/** Lays the subject of every shot over that of the shot before it. `look` finds the subject of a shot as it is, at its beginning or its end. A shot without one stays as it is (null). */
export const lineUp = async (n: number, look: (i: number, what: 'face' | 'body', end: boolean) => Promise<Box | null>, step: (i: number) => void = () => {}): Promise<(Shift | null)[]> => {
  const out: (Shift | null)[] = [NONE]; let last = 0; step(0);
  for (let i = 1; i < n; i++) {
    step(i); let hit: Shift | null = null;
    for (const what of ['face', 'body'] as const) { const a = await look(last, what, true), b = a && (await look(i, what, false)); if (a && b) { hit = fitOver(moved(a, out[last]!), b); break; } }
    if (!hit && !(await look(last, 'face', true)) && !(await look(last, 'body', true))) { out[last] = last ? null : NONE; out.push(NONE); last = i; continue; } // nobody in the first one: begin here
    out.push(hit); if (hit) last = i;
  }
  return out;
};
/** Where the picture of a clip lies, or null when it is turned or leaves part of the frame free on purpose. */
const extent = (p: Project, c: Clip, t: number) => {
  const a = assetOf(p, c), { l, t: u, r, b } = c.crop, q = a && onCanvas(p, c, [((l + 1 - r) / 2) * a.width, ((u + 1 - b) / 2) * a.height, (1 - l - r) * a.width, (1 - u - b) * a.height, 0], t); if (!q || Math.abs(q[4] % 180) > 0.1) return null;
  const e = [q[0] / p.width - q[2] / p.width / 2, q[1] / p.height - q[3] / p.height / 2, q[0] / p.width + q[2] / p.width / 2, q[1] / p.height + q[3] / p.height / 2]; return e[0] < 0.002 && e[1] < 0.002 && e[2] > 0.998 && e[3] > 0.998 ? e : null;
};
/** The most a whole run is enlarged so that no edge shows. */
export const COVER = 1.6;
/** One more move for all shots alike, the smallest that hides the edges the lining up has uncovered. The subjects stay on each other. */
export const coverAll = (p: Project, shots: Clip[], s: (Shift | null)[]): { by: Shift; whole: boolean } => {
  let l = -9, u = -9, r = 9, b = 9; shots.forEach((c, i) => { const q = extent(p, c, c.start + c.dur / 2), k = s[i]; if (!q || !k) return; const at = (v: number, o: number) => (v - 0.5) * k.k + 0.5 + o; l = Math.max(l, at(q[0], k.x)); u = Math.max(u, at(q[1], k.y)); r = Math.min(r, at(q[2], k.x)); b = Math.min(b, at(q[3], k.y)); });
  if (l < 0.002 && u < 0.002 && r > 0.998 && b > 0.998) return { by: NONE, whole: true };
  const need = Math.max(1, 1 / Math.max(1e-3, r - l), 1 / Math.max(1e-3, b - u)) * 1.002, k = Math.min(COVER, need), free = (lo: number, hi: number) => { const from = 1 - k * hi, to = -k * lo, mid = 0.5 - 0.5 * k; return (from > to ? (from + to) / 2 : clamp(mid, from, to)) - mid; };
  return { by: { k, x: free(l, r), y: free(u, b) }, whole: need <= COVER };
};
/** Writes a lined-up run. Gives back how many shots were moved. */
export const matchRun = (p: Project, ids: string[], s: (Shift | null)[], by: Shift = NONE) => { let n = 0; ids.forEach((id, i) => { const c = findClip(p, id)?.clip, k = s[i]; if (!c || !k) return; const one = { k: k.k * by.k, x: k.x * by.k + by.x, y: k.y * by.k + by.y }; if (one.k === 1 && !one.x && !one.y) return; shift(c, one); n++; }); return n; };
