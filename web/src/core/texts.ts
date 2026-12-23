// All texts of a project as a list to read and change. A word that flickers through several looks is one row.
import { type Clip, type Project, DEFAULT_TEXT, clamp, clipEnd, newClip } from './model.ts';

export interface TextRow { ids: string[]; text: string; start: number; end: number; at: number; long: string } // at: a moment at which it is well seen
const same = (a: Clip, b: Clip) => a.text!.text.trim().toLowerCase() === b.text!.text.trim().toLowerCase() && Math.abs(a.x - b.x) < 0.12 && Math.abs(a.y - b.y) < 0.12;
const textsOf = (p: Project) => p.tracks.flatMap((t) => (t.kind === 'audio' ? [] : t.clips.filter((c) => c.kind === 'text' && c.text && !c.caption))).sort((a, b) => a.start - b.start || a.y - b.y || a.x - b.x);

/** Rows in order of time. Captions have a panel of their own and are left out. */
export const textRows = (p: Project): TextRow[] => {
  const rows: Clip[][] = [];
  for (const c of textsOf(p)) {
    // The same words going on in the same place, one clip right after the other.
    const r = rows.find((q) => { const l = q[q.length - 1]; return same(l, c) && Math.abs(c.start - clipEnd(l)) < 0.15; });
    if (r) r.push(c); else rows.push([c]);
  }
  return rows.map((q) => { const long = q.reduce((a, b) => (b.dur > a.dur ? b : a)), a = q[0]; return { ids: q.map((c) => c.id), text: a.text!.text, start: a.start, end: clipEnd(q[q.length - 1]), at: Math.min(long.start + Math.max(long.animIn ? long.animInDur + 0.02 : 0, long.dur * 0.5), clipEnd(long) - 0.02), long: long.id }; });
};
export const setWords = (p: Project, ids: string[], text: string) => { for (const t of p.tracks) for (const c of t.clips) if (ids.includes(c.id) && c.text) { c.text = { ...c.text, text }; delete c.words; } };

/** A text for a moment, in the look of the nearest one: where that one stands, or below it while it shows. */
export const likeNeighbour = (p: Project, t: number): Clip => {
  const all = textsOf(p), gap = (c: Clip) => Math.max(0, c.start - t, t - clipEnd(c)), n = all.reduce<Clip | null>((a, b) => (!a || gap(b) < gap(a) - 1e-6 ? b : a), null);
  if (!n) return newClip('text', { start: t, dur: 1.5, text: { ...DEFAULT_TEXT } });
  const now = all.filter((c) => c.start < t + 0.4 && clipEnd(c) > t), step = (n.text!.size * n.text!.lineHeight * n.text!.text.split('\n').length) / p.height; let y = n.y;
  for (let i = 0; i < 6 && now.some((c) => Math.abs(c.y - y) < step * 0.8 && Math.abs(c.x - n.x) < 0.3); i++) y = y + step > 0.45 ? n.y - step : y + step;
  const next = all.find((c) => c.start > t + 0.3 && Math.abs(c.y - y) < step * 0.8);
  const c = newClip('text', { start: t, dur: clamp(next ? next.start - t : n.dur, 0.4, 3), x: n.x, y: clamp(y, -0.45, 0.45), rotation: n.rotation, animIn: n.animIn, animInDur: n.animInDur, animOut: n.animOut, animOutDur: n.animOutDur, animLoop: n.animLoop, text: { ...n.text!, text: 'New words' } });
  delete c.text!.keep; return c;
};
