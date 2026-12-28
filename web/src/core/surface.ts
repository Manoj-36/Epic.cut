// A surface in the scene of a clip: a plain colour with a mask, standing like any other layer. What lies on it carries the same mark (Space.on)
// and shares its sheet, so its own place, size and turn on that sheet are those of a flat layer. No screens here.
import { type Clip, type Project, type Space, newClip, newTrack, uid } from './model.ts';
import { heightOf, place } from './ops.ts';

export const SURFACE = '#2b6cf0';
export const isSurface = (c: Clip | null | undefined): boolean => !!c?.solid && !!c.space?.on;
/** How wide a plain colour is before its own scale, in widths of the canvas. */
const side = (p: Pick<Project, 'width' | 'height'>) => Math.min(1, p.height / p.width);
const EDGE = 1.04; // some room around the colour, so that its edge is drawn softly
/** Width and height of a surface, in widths of its sheet. */
export const sizeOf = (p: Pick<Project, 'width' | 'height'>, c: Clip): [number, number] => { const k = c.scale * side(p); return [c.mask.w * k, c.mask.h * k]; };
export const setSize = (p: Pick<Project, 'width' | 'height'>, c: Clip, w: number, h: number) => { const k = Math.max(w, h) * EDGE; c.scale = k / side(p); c.mask = { ...c.mask, w: w / k, h: h / k }; };
export const newSurface = (p: Pick<Project, 'width' | 'height'>, space: Space, w: number, h: number): Clip => { const c = newClip('image', { solid: SURFACE, opacity: 0.9, space: { ...space, on: uid('s') } }); c.mask = { shape: 'rect', x: 0, y: 0, w: 1, h: 1, rotation: 0, feather: 0, invert: false, round: 0.12 }; setSize(p, c, w, h); return c; };

/** What things on one sheet share: where it is, how it is turned and how large it is, and whether people walk in front. */
const SHARED = ['scene', 'shot', 't', 'at', 'turn', 'size', 'stand', 'swing', 'lean', 'spin', 'behind', 'hold', 'grow', 'on', 'home'] as const;
export const sheetOnly = (s: Space): Space => { const o = {} as Record<string, unknown>; for (const k of SHARED) if (s[k] !== undefined) o[k] = structuredClone(s[k]); return o as unknown as Space; };
/** Everything on the sheet of a thing, itself included. */
export const onSame = (p: Project, c: Clip): Clip[] => (c.space?.on ? p.tracks.flatMap((k) => k.clips.filter((d) => d.space?.on === c.space!.on)) : [c]);
export const surfaceOf = (p: Project, c: Clip | null | undefined): Clip | null => (!c?.space?.on ? null : isSurface(c) ? c : onSame(p, c).find((d) => isSurface(d) && d.start < c.start + c.dur && c.start < d.start + d.dur) ?? null);
/** Gives everything on the sheet of a thing the place it has now. */
export const shareSheet = (p: Project, c: Clip) => { for (const d of onSame(p, c)) if (d !== c) { const { deep, lift, tip } = d.space!; d.space = { ...sheetOnly(c.space!), ...(deep !== undefined ? { deep } : {}), ...(lift ? { lift } : {}), ...(tip ? { tip } : {}) }; } };
/** Copies of a surface are a surface of their own, with the copies of what lies on it. */
export const resheet = (cs: Clip[]) => { for (const on of new Set(cs.filter(isSurface).map((c) => c.space!.on!))) { const k = uid('s'); for (const c of cs) if (c.space?.on === on) c.space = { ...c.space, on: k }; } };
/** Puts a layer where layers of its kind go, and in front of the surface it lies on: a sheet has no thickness, so what is on it has to be drawn later. */
export const placeOn = (p: Project, c: Clip) => {
  place(p, c); if (!c.space?.on || isSurface(c)) return; const mine = p.tracks.findIndex((t) => t.clips.includes(c)), under = p.tracks.map((t, i) => (t.clips.some((d) => d !== c && isSurface(d) && d.space!.on === c.space!.on) ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
  const h = (i: number) => heightOf(p.tracks[i]); if (under < 0 || h(mine) > h(under) || (h(mine) === h(under) && mine > under)) return;
  const old = p.tracks[mine], t = newTrack(old.kind); old.clips.splice(old.clips.indexOf(c), 1); t.level = h(under); t.clips.push(c); p.tracks.push(t);
};
