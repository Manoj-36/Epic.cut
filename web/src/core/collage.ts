// Several pictures or videos beside each other in one frame. A layout is rows (r) or columns (c), each with its number of
// cells: "r:1x2,3" is one wide picture, twice as high, over a row of three.
import { type Clip, type Project, mainTrack, newTrack, projectDuration, uid } from './model.ts';
import { fitted } from './geometry.ts';
import { clipFromAsset } from './ops.ts';

export interface Collage { ids: string[]; layout: string; gap: number; round: number } // ids: the clips, cell by cell. gap, round: 0 to 1
export type Cell = [x: number, y: number, w: number, h: number]; // shares of the frame, from its upper left corner
export const MOST = 9;
const LIST = `r:1,1 c:1,1 r:1x2,1 r:1,1x2 c:1x2,1 c:1,1x2
r:1,1,1 c:1,1,1 r:1,2 r:2,1 c:1,2 c:2,1 r:1x2,2 c:1x2,2
r:2,2 r:1,1,1,1 c:1,1,1,1 r:1x2,3 r:3,1x2 c:1x2,3 c:3,1x2 r:1,2,1
r:2,3 r:3,2 c:2,3 c:3,2 r:1x2,4 r:1,2,2 r:2,1,2 c:1x2,4
r:3,3 r:2,2,2 r:1,2,3 r:1,3,2 r:2,4 c:2,2,2
r:2,3,2 r:3,1,3 r:1,3,3 c:2,3,2
r:2,3,3 r:3,2,3 r:4,4 r:2,2,2,2
r:3,3,3 r:2,3,4 r:1x2,4,4`;
/** The layouts for a number of pictures. */
export const LAYOUTS: Record<number, string[]> = Object.fromEntries(LIST.split('\n').map((l, i) => [i + 2, l.split(' ')]));

/** The cells of a layout, in reading order. `gap` in shares of the shorter side, around and between; `aspect` is width per height. */
export const cellsOf = (layout: string, gap = 0, aspect = 1): Cell[] => {
  const [way, rest] = layout.split(':'), rows = rest.split(',').map((q) => q.split('x').map(Number)), all = rows.reduce((n, [, k = 1]) => n + k, 0), out: Cell[] = [], along = way === 'c';
  const gx = aspect > 1 ? gap / aspect : gap, gy = aspect > 1 ? gap : gap * aspect, [ga, gb] = along ? [gx, gy] : [gy, gx]; // a: from row to row, b: within a row
  let at = 0;
  for (const [n, k = 1] of rows) {
    const deep = (1 - ga * (rows.length + 1)) * (k / all), a = ga + at; at += deep + ga;
    for (let i = 0; i < n; i++) { const w = (1 - gb * (n + 1)) / n, b = gb + i * (w + gb); out.push(along ? [a, b, deep, w] : [b, a, w, deep]); }
  }
  return out;
};
export const clipsIn = (p: Project): Clip[] => { const all = new Map(p.tracks.flatMap((t) => t.clips.map((c) => [c.id, c] as const))); return (p.collage?.ids ?? []).map((id) => all.get(id)).filter((c): c is Clip => !!c); };
export const sizeOf = (gap: number) => gap * 0.08;

/** Puts every clip of the collage into its cell, cut to the shape of it. */
export const lay = (p: Project): void => {
  const g = p.collage; if (!g) return; const cs = clipsIn(p); g.ids = cs.map((c) => c.id); if (cs.length < 2) { delete p.collage; return; }
  if (!LAYOUTS[cs.length].includes(g.layout)) g.layout = LAYOUTS[cs.length][0];
  const cells = cellsOf(g.layout, sizeOf(g.gap), p.width / p.height);
  cs.forEach((c, i) => {
    const a = p.assets.find((x) => x.id === c.assetId), [x, y, w, h] = cells[i], W = w * p.width, H = h * p.height, aw = a?.width || W, ah = a?.height || H, want = W / H, has = aw / ah, cut = has > want ? (1 - want / has) / 2 : (1 - has / want) / 2;
    c.crop = has > want ? { l: cut, r: cut, t: 0, b: 0 } : { l: 0, r: 0, t: cut, b: cut }; c.fit = 'contain';
    c.scale = W / fitted(c, aw, ah, p.width, p.height)[0]; c.x = x + w / 2 - 0.5; c.y = y + h / 2 - 0.5; c.rotation = 0;
    c.mask = { ...c.mask, shape: g.round > 0 ? 'rect' : 'none', x: 0, y: 0, w: 1, h: 1, rotation: 0, feather: 0, invert: false, round: g.round };
  });
};

/** Turns the clips that follow each other on the main track into one collage, all of them at once. Pictures last as long as the longest video, or five seconds. */
export const collect = (p: Project): boolean => {
  const main = mainTrack(p), cs = main.clips.slice(0, MOST); if (cs.length < 2) return false;
  const long = Math.max(0, ...cs.filter((c) => c.kind === 'video').map((c) => c.dur)) || 5;
  main.clips = [cs[0]]; cs.forEach((c, i) => { c.start = 0; c.trans = null; if (c.kind !== 'video') c.dur = long; else if (i && cs[0].kind === 'video') c.muted = true; });
  for (const [i, c] of cs.entries()) if (i) { const t = newTrack('overlay'); t.clips.push(c); p.tracks.splice(p.tracks.indexOf(main) + i, 0, t); }
  p.collage = { ids: cs.map((c) => c.id), layout: LAYOUTS[cs.length][0], gap: 0.25, round: 0 }; p.gaps = false; lay(p); return true;
};
/** One more picture in the collage. */
export const addTo = (p: Project, assetId: string): boolean => {
  const a = p.assets.find((x) => x.id === assetId), g = p.collage; if (!a || !g || g.ids.length >= MOST) return false;
  const c = clipFromAsset(a), t = newTrack('overlay'); c.id = uid(); c.start = 0; if (c.kind === 'image') c.dur = projectDuration(p); else c.muted = true; t.clips.push(c); p.tracks.splice(p.tracks.indexOf(mainTrack(p)) + g.ids.length, 0, t);
  g.ids.push(c.id); g.layout = ''; lay(p); return true;
};
