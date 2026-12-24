// Titles, layouts of details, close-ups and matched cuts.
import { describe, expect, it } from 'vitest';
import { ALSO, EFFECTS, TEXT_PRESETS } from '../src/core/catalog.ts';
import { NONE, detailShot, fitOver, ghost, matchCut, sharpest, sharpness, shotBefore } from '../src/core/framing.ts';
import { inPicture, onCanvas } from '../src/core/follow.ts';
import { type Asset, clipEnd, findClip, mainTrack, newClip, newProject } from '../src/core/model.ts';
import { normalize } from '../src/core/ops.ts';
import { entering } from '../src/core/pieces.ts';
import { BIG, bigTitle } from '../src/core/titles.ts';
import { LAYOUTS } from '../src/engine/shaders.fxtext.ts';
import { fxSource } from '../src/engine/shaders.ts';

describe('layouts of details', () => {
  it('are offered, found by everyday words and safe for old compilers', () => {
    for (const [id, b] of Object.entries(LAYOUTS)) {
      expect(EFFECTS.find((e) => e.id === id)?.group, id).toBe('Split'); expect(ALSO.effect[id], id).toBeTruthy();
      expect(b, id).not.toMatch(/\bwhile\b|random|gl_FragDepth/); for (const m of b.matchAll(/for\((.*?);(.*?);/g)) expect(m[2], id).toMatch(/^\w+<\d+$/);
      for (const [x, y] of ['{}', '()', '[]']) expect(b.split(x).length, id).toBe(b.split(y).length); expect(fxSource(id)).toMatch(id === 'squaresign' ? /u_c2/ : /float dg\(/);
    }
  });
});

const video = (id: string, width: number, height: number): Asset => ({ id, kind: 'video', name: id, size: 1, duration: 10, width, height, rotation: 0, fps: 30, hasAudio: false, codec: 'avc' });
const two = (W = 1920, H = 1080) => { const p = newProject('t', '9:16'); p.assets = [video('a', W, H), video('b', W, H)]; mainTrack(p).clips = [newClip('video', { id: 'A', assetId: 'a', span: 4, dur: 4 }), newClip('video', { id: 'B', assetId: 'b', span: 4, dur: 4, in: 1 })]; normalize(p); return p; };

describe('a close-up', () => {
  it('puts the tapped place in the middle, fills the picture and is as close as asked', () => {
    for (const flipH of [false, true]) {
      const p = two(3840, 2160); findClip(p, 'A')!.clip.flipH = flipH; const spot: [number, number] = [1500, 900]; expect(detailShot(p, 'A', 1, spot, 2, 'clip')).toBe('A');
      const c = findClip(p, 'A')!.clip, m = inPicture(p, c, [540, 960, 1, 1, 0], 1)!; expect(m[0]).toBeCloseTo(spot[0], 0); expect(m[1]).toBeCloseTo(spot[1], 0);
      const l = inPicture(p, c, [0, 960, 1, 1, 0], 1)!, r = inPicture(p, c, [1080, 960, 1, 1, 0], 1)!; expect(Math.abs(r[0] - l[0])).toBeCloseTo((2160 * 9) / 16 / 2, 0);
    }
  });
  it('stays inside the file at an edge', () => { const p = two(); detailShot(p, 'A', 1, [5, 5], 3, 'clip'); const { l, t, r, b } = findClip(p, 'A')!.clip.crop; expect(l).toBeCloseTo(0); expect(t).toBeCloseTo(0); expect(r).toBeGreaterThan(0.5); expect(b).toBeCloseTo(1 - 1 / 3); });
  it('is a second long in the middle of the shot, and the rest stays as it was', () => {
    const p = two(), id = detailShot(p, 'A', 1.5, [900, 500], 2, 'short')!, cs = mainTrack(p).clips; normalize(p); expect(cs).toHaveLength(4); const i = cs.findIndex((c) => c.id === id); expect(i).toBe(1); expect(cs[1].dur).toBeCloseTo(1); expect(cs[1].start).toBeCloseTo(1.5);
    expect(cs[0].crop.l + cs[2].crop.l).toBe(0); expect(clipEnd(cs[3])).toBeCloseTo(8); const q = two(); detailShot(q, 'A', 1.5, [900, 500], 2, 'on'); expect(mainTrack(q).clips).toHaveLength(3);
  });
  it('knows how sharp it is', () => { const p = two(3840, 2160), c = findClip(p, 'A')!.clip; expect(sharpness(p, c, 1)).toBeCloseTo(1.125); expect(sharpness(p, c, sharpest(p, c))).toBeCloseTo(0.6); expect(sharpest(two(640, 360), findClip(two(640, 360), 'A')!.clip)).toBeLessThan(1.5); });
});
describe('a matched cut', () => {
  it('lays one box over the other, also on a clip that moves', () => {
    const p = two(), b = findClip(p, 'B')!.clip; b.x = 0.1; b.kf.y = [{ t: 0, v: 0, e: 'linear' }, { t: 2, v: 0.2, e: 'linear' }]; const box = [700, 400, 200, 300, 0] as [number, number, number, number, number], was = onCanvas(p, b, box, b.start)!, share = (q: number[]) => [q[0] / 1080, q[1] / 1920, q[2] / 1080, q[3] / 1920] as [number, number, number, number], want: [number, number, number, number] = [0.4, 0.55, share(was)[2] * 1.8, share(was)[3] * 1.8];
    expect(matchCut(p, 'B', fitOver(want, share(was)))).toBe(true); share(onCanvas(p, findClip(p, 'B')!.clip, box, 4)!).forEach((v, i) => expect(v).toBeCloseTo(want[i], 4)); expect(matchCut(p, 'B', NONE)).toBe(false);
  });
  it('shows the last picture of the shot before over the first of the next', () => {
    const p = two(), g = ghost(p, 'B', { x: 0.1, y: 0, k: 1.5 }, 0.4), [u, o] = g.tracks.map((t) => t.clips[0]); expect(shotBefore(p, 'A')).toBeNull(); expect(shotBefore(p, 'B')!.id).toBe('A');
    expect([u.in, u.still, u.scale, u.x]).toEqual([1, true, 1.5, 0.1]); expect(o.opacity).toBe(0.4); expect(o.in).toBeCloseTo(4 - 1 / 30); expect(o.start).toBe(4); expect(findClip(p, 'B')!.clip.scale).toBe(1);
  });
});
describe('titles', () => {
  it('a large line fills the width or its share of the height, labels come later at its sides', () => {
    for (const [r, words] of [['9:16', 'Your city'], ['16:9', 'Your city'], ['1:1', 'A much longer title']]) {
      const p = newProject('t', r), l = bigTitle(p, 2, (s) => ({ w: s.text.length * s.size * 0.42, h: s.size }), words), [t, a, b, foot] = l; expect(l).toHaveLength(4); expect(new Set(l.map((c) => c.group)).size).toBe(1);
      const w = (words.length * t.text!.size * 0.42) / p.width, h = (t.text!.size * 0.86) / p.height; expect(Math.max(w / BIG.wide, h / BIG.tall)).toBeCloseTo(1); expect(t.y + 0.5 - h / 2 - (0.066 * t.text!.size) / p.height).toBeCloseTo(BIG.top); expect(a.start - t.start).toBeCloseTo(1.15); expect(a.x).toBeCloseTo(-b.x, 1); expect(foot.text!.size).toBeLessThan(a.text!.size); expect(clipEnd(a)).toBeCloseTo(clipEnd(t));
    }
  });
  it('details stand from the first moment and each turns into its letter at once', () => {
    expect(TEXT_PRESETS.find((x) => x.id === 'detailword')!.style.bgFull).toBe(true); const at = (k: number) => entering('p-details', k, 0, -2, 1, false, 2.5);
    expect(at(0).tile).toBeGreaterThan(0.8); expect(at(0).a).toBe(1); expect(at(0.61).tile).toBeGreaterThan(0.8); expect(at(0.63).tile).toBe(0); expect(at(0.63).dy).toBeCloseTo(at(0.5).dy); expect(at(1).dy).toBe(0);
  });
});
