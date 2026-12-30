import { expect, test } from 'vitest';
import { LAYOUTS, addTo, cellsOf, clipsIn, collect, lay } from '../src/core/collage.ts';
import { fitted } from '../src/core/geometry.ts';
import { type Asset, mainTrack, newProject } from '../src/core/model.ts';
import { clipFromAsset, normalize } from '../src/core/ops.ts';

test('every layout has its number of cells, fills the frame and lets none lie over another', () => {
  let n = 0;
  for (const [k, ls] of Object.entries(LAYOUTS)) for (const l of ls) for (const aspect of [1, 9 / 16, 16 / 9]) {
    const cs = cellsOf(l, 0, aspect), g = cellsOf(l, 0.05, aspect); n++; expect(cs.length, l).toBe(+k); expect(cs.reduce((s, c) => s + c[2] * c[3], 0), l).toBeCloseTo(1);
    for (const q of [cs, g]) q.forEach((a, i) => { expect(Math.min(a[0], a[1], 1 - a[0] - a[2], 1 - a[1] - a[3]), l).toBeGreaterThan(-1e-9); q.slice(i + 1).forEach((b) => expect(Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]) > 1e-9 && Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]) > 1e-9, l).toBe(false)); });
    expect(g[0][0] * Math.max(aspect, 0) / Math.min(1, aspect), l).toBeCloseTo(0.05); // the border is as wide as asked, whatever the shape
  }
  expect(n / 3).toBeGreaterThanOrEqual(40); expect(new Set(Object.values(LAYOUTS).flat()).size).toBe(n / 3);
});
test('pictures of any shape are cut to their cells and fill them', () => {
  const as = [[400, 300], [300, 400], [500, 100], [100, 500], [640, 640]].map(([width, height], i) => ({ id: `a${i}`, name: 'x', kind: 'image', duration: 0, width, height }) as unknown as Asset), p = newProject('t'); p.width = 1080; p.height = 1080; p.assets = as;
  let t = 0; mainTrack(p).clips = as.slice(0, 4).map((a) => { const c = clipFromAsset(a); c.start = t; t += c.dur; return c; });
  expect(collect(p)).toBe(true); normalize(p); expect(clipsIn(p).length).toBe(4); expect(mainTrack(p).clips.length).toBe(1);
  const right = () => { const cells = cellsOf(p.collage!.layout, p.collage!.gap * 0.08, 1); clipsIn(p).forEach((c, i) => { const a = as.find((x) => x.id === c.assetId)!, [w, h] = fitted(c, a.width!, a.height!, 1080, 1080); expect((w * c.scale) / 1080).toBeCloseTo(cells[i][2]); expect((h * c.scale) / 1080).toBeCloseTo(cells[i][3]); expect(c.x).toBeCloseTo(cells[i][0] + cells[i][2] / 2 - 0.5); expect(c.y).toBeCloseTo(cells[i][1] + cells[i][3] / 2 - 0.5); }); };
  right(); for (const l of LAYOUTS[4]) { p.collage!.layout = l; p.collage!.gap = 0.8; lay(p); right(); }
  expect(addTo(p, 'a4')).toBe(true); expect(clipsIn(p).length).toBe(5); right();
});
