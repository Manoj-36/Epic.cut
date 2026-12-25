// The box a clip covers on the canvas at a moment, in project pixels. Same maths as the renderer.
import { type Clip, type Project, assetOf, clipEnd, live } from '../../core/model.ts';
import { fitted, pose } from '../../core/geometry.ts';
import { type TextLayout, layoutText } from '../../engine/text.ts';

export interface Box { cx: number; cy: number; w: number; h: number; rot: number }

const texts = new Map<string, TextLayout>();
export const forgetText = () => texts.clear();
const measured = (c: Clip, W: number) => {
  const k = `${W}|${JSON.stringify(c.text)}`;
  let l = texts.get(k);
  if (!l) { if (texts.size > 60) texts.clear(); l = layoutText(c.text!, W); texts.set(k, l); }
  return l;
};

/** Size before the clip's own scale. */
export const baseSize = (p: Project, c: Clip): [number, number] | null => {
  if (c.kind === 'text') { const l = measured(c, p.width); return [l.w, l.h]; }
  if (c.kind === 'sticker') { const s = Math.min(p.width, p.height) * 0.3; return [s, s]; }
  if (c.kind !== 'video' && c.kind !== 'image') return null;
  const a = assetOf(p, c);
  return a ? fitted(c, a.width || 16, a.height || 9, p.width, p.height) : null;
};
/** What stands in a scene has no flat box: it is moved in the 3D window. */
export const boxAt = (p: Project, c: Clip, t: number): Box | null => (c.space ? null : flatBox(p, c, t));
export const flatBox = (p: Project, c: Clip, t: number): Box | null => {
  if (t < c.start - 1e-3 || t > clipEnd(c) + 1e-3) return null;
  if (c.kind === 'fx') return c.mask.shape === 'none' ? null : { cx: p.width / 2, cy: p.height / 2, w: p.width, h: p.height, rot: 0 }; // its mask lies on the whole canvas
  const s = baseSize(p, live(c, t - c.start)); if (!s) return null;
  const q = pose(c, t);
  return { cx: q.cx * p.width, cy: q.cy * p.height, w: Math.abs(s[0] * q.sx), h: Math.abs(s[1] * q.sy), rot: q.rot };
};
/** Whether a chosen clip gets handles at a moment: not when it is a text without a word, and not on its last edge when something follows there. */
export const handled = (p: Project, c: Clip, t: number) => !(c.kind === 'text' && !c.text?.text.trim()) && (t < clipEnd(c) - 1e-3 || !p.tracks.some((k) => k.clips.includes(c) && k.clips.some((q) => q !== c && t >= q.start - 1e-3 && t < clipEnd(q))));
export const inside = (b: Box, x: number, y: number, slack = 0) => {
  const a = (-b.rot * Math.PI) / 180, dx = x - b.cx, dy = y - b.cy;
  return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= b.w / 2 + slack && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= b.h / 2 + slack;
};
/** Front-most clip with a picture at a point, or null. */
export const pickAt = (p: Project, t: number, x: number, y: number, slack: number): Clip | null => {
  for (let i = p.tracks.length - 1; i >= 0; i--) {
    const k = p.tracks[i];
    if (k.kind === 'audio' || k.kind === 'fx' || k.hidden || k.locked) continue;
    for (const c of k.clips) {
      if (c.off || t < c.start || t >= clipEnd(c)) continue;
      const b = boxAt(p, c, t);
      if (b && inside(b, x, y, k.kind === 'main' ? 0 : slack)) return c;
    }
  }
  return null;
};
/** Half the width and height of the upright rectangle around a turned box. */
export const extent = (b: Box): [number, number] => { const a = (b.rot * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return [(b.w * c + b.h * s) / 2, (b.w * s + b.h * c) / 2]; };
