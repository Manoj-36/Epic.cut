// The picture a video is known by: a moment of it, or a photo. It is the first picture of the file, which is what most places show.
import { type Project, mainTrack, newClip, newProject } from './model.ts';

export interface CoverPic { t?: number; assetId?: string }
/** What to draw for the cover, or null when there is none of its own. */
export const coverOf = (p: Project): { p: Project; t: number } | null => {
  const c = p.cover, a = c?.assetId ? p.assets.find((x) => x.id === c.assetId) : null;
  if (a) { const q = newProject('cover'); Object.assign(q, { width: p.width, height: p.height, fps: p.fps, assets: [a], bg: { ...p.bg, type: 'blur' } }); mainTrack(q).clips.push(newClip('image', { id: `cover-${a.id}`, assetId: a.id, dur: 1, fit: 'cover' })); return { p: q, t: 0.1 }; }
  return c?.t !== undefined ? { p, t: c.t } : null;
};
