// Two ways of framing a shot by pointing at it: a close-up of one detail, and the next shot laid so that its subject stands
// exactly where the subject of the shot before it stood (a matched cut). Both only change the place, size and crop of a clip.
import { type Clip, type Project, assetOf, clamp, clipEnd, findClip, isTimed, keyed, live, mainTrack, sourceTime } from './model.ts';
import { split } from './ops.ts';

const PLACE = ['x', 'y', 'scale', 'rotation', 'cropL', 'cropT', 'cropR', 'cropB'] as const;
export const ZOOM = [1.5, 8] as const;
/** The largest part of a file, in its pixels, that has the shape of the project. */
const widest = (p: Project, c: Clip): [number, number, number, number] | null => { const a = assetOf(p, c); if (!a?.width || !a.height) return null; const w = Math.min(a.width, (a.height * p.width) / p.height); return [w, (w * p.height) / p.width, a.width, a.height]; };
/** How sharp a close-up is: pixels of the file for one of the project, 1 is full sharpness. */
export const sharpness = (p: Project, c: Clip, zoom: number) => { const w = widest(p, c); return w ? w[0] / zoom / p.width : 0; };
/** Below this a close-up is seen to be soft, and below the second it should not be used. */
export const SOFT = 0.6, POOR = 0.35;
/** The closest a clip can be shown and still look sharp. */
export const sharpest = (p: Project, c: Clip) => sharpness(p, c, 1) / SOFT;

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
