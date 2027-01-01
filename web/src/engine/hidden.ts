// Work that would not be seen: layers under a picture that fills the whole frame, and frames that would look like the last one.
import { type Clip, type Project, assetOf, clipEnd, mainTrack } from '../core/model.ts';
import { lookOf } from '../core/catalog.ts';
import { fitted, pose } from '../core/geometry.ts';
import { needsFrames } from './text.ts';

/** Files that cannot have see-through parts. */
const SOLID = new Set(['avc', 'hevc', 'av1', 'image/jpeg']);

/** True when nothing can be seen through or around a clip while it stands still, between its opening and closing animation. */
export const fills = (p: Project, c: Clip): boolean => {
  const a = c.kind === 'video' || c.kind === 'image' ? assetOf(p, c) : null;
  if (!a || !SOLID.has(a.codec) || c.cutout || c.space || c.chroma.on || c.mask.shape !== 'none' || (c.effect && c.effectAmount > 0)) return false;
  if (c.blend !== 'normal' || c.opacity < 1 || c.rotation % 360 || c.animLoop) return false;
  for (const k in c.kf) if (k !== 'volume' && c.kf[k as keyof typeof c.kf]?.length) return false;
  const [w, h] = fitted(c, a.width, a.height, p.width, p.height), s = Math.abs(c.scale);
  return w * s >= p.width * (1 + 2 * Math.abs(c.x)) - 0.01 && h * s >= p.height * (1 + 2 * Math.abs(c.y)) - 0.01;
};

export interface Cover { c: Clip; until: number }
/** The topmost overlay that hides everything drawn before it at t, and when it stops doing so. */
export const cover = (p: Project, t: number): Cover | null => {
  for (let i = p.tracks.length - 1; i >= 0; i--) {
    const tk = p.tracks[i];
    if (tk.kind !== 'overlay' || tk.hidden) continue;
    for (const c of tk.clips) {
      if (c.start > t) break;
      const until = clipEnd(c) - (c.animOut ? Math.min(c.animOutDur, c.dur) : 0);
      if (t < until && t >= c.start + (c.animIn ? Math.min(c.animInDur, c.dur) : 0) && !c.off && fills(p, c)) return { c, until };
    }
  }
  return null;
};

/** The clips on screen at t if none of them moves or changes by itself, otherwise null. Then only new video pictures change the frame. */
export const calm = (p: Project, t: number, top: Clip | null): Clip[] | null => {
  const out: Clip[] = [], main = mainTrack(p);
  for (const c of main.hidden ? [] : main.clips) if (c.trans && t >= c.start - c.trans.dur / 2 && t < c.start + c.trans.dur / 2) return null;
  let on = !top; // layers before the covering one do not count
  for (const tk of [main, ...p.tracks.filter((x) => x !== main)]) {
    if (tk.kind === 'audio' || tk.hidden) continue;
    for (const c of tk.clips) {
      if (c === top) on = true;
      if (!on || t < c.start || t >= clipEnd(c) || c.off) continue;
      const l = t - c.start;
      if (c.kind === 'fx' || c.cutout || c.space?.behind || c.behind || (c.effect && c.effectAmount > 0) || c.animLoop) return null;
      if ((c.animIn && l < c.animInDur) || (c.animOut && l > c.dur - c.animOutDur)) return null;
      for (const k in c.kf) if (k !== 'volume' && c.kf[k as keyof typeof c.kf]?.length) return null;
      if (c.kind === 'text' ? needsFrames(c, pose(c, t)) : lookOf(c.adjust, c.filter, c.filterAmount).grain) return null;
      out.push(c);
    }
  }
  return out;
};
