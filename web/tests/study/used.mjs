// What the pool's own clips add to a test video: some have cuts of their own, some are black and white. The project is laid out
// again exactly as make.mjs did, so this can be read off its clips.
import { recipe, rng } from './recipes.mjs';
import { project, template } from '../e2e/build.mjs';
import { sourceTime, mainTrack, clipEnd } from '../../src/core/model.ts';
const OWN = { 16: [1.2, 2.82], 17: [0.47, 2.47], 19: [0.47], 20: [4], 21: [3] }, GREY = [13, 14]; // cuts inside clips of the pool; black and white photos
export const used = (name) => {
  const [set, kind, s] = name.split('-'); if (kind === 'other') return { cuts: [], grey: [] };
  const seed = +s, r = rng(seed * 977 + kind.length), all = Array.from({ length: 24 }, (_, i) => i), have = set === 'held' ? all.slice(8) : all.slice(0, 18);
  const order = have.map((a) => [r(), a]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).map((n) => ({ id: String(n), kind: 'video', name: '', size: 0, duration: 4.5, width: 540, height: 960, rotation: 0, fps: 30, hasAudio: false, codec: '' }));
  const t = recipe(kind, seed), p = project([]); p.tracks = p.tracks.slice(0, 1); template.applyTemplate(p, t, order);
  const cuts = [], grey = [];
  for (const k of p.tracks) for (const c of k.clips) { if (!c.assetId) continue; if (GREY.includes(+c.assetId)) grey.push([c.start, clipEnd(c)]); for (const own of OWN[c.assetId] ?? []) for (let u = c.start + 0.02; u < clipEnd(c) - 0.02; u += 1 / 60) if (sourceTime(c, u) < own && sourceTime(c, u + 1 / 60) >= own) cuts.push({ at: u + 1 / 60, main: k === mainTrack(p) }); }
  return { cuts, grey };
};
