import { describe, expect, it } from 'vitest';
import { newProject } from '../src/core/model.ts';
import { DRAWN, cleanStrokes, strokeOf, strokeSticker } from '../src/core/strokes.ts';
import { type Study, applyTemplate, templateFrom } from '../src/core/template.ts';
import { Strokes } from '../src/engine/strokes.ts';

/** Ten pictures a second, with a red ring that is drawn from 1.0 to 1.5 s and stands until 3 s, on a scene with moving things. */
const film = (ink: [number, number, number] | null) => {
  const s = new Strokes(640, 360), { w, h } = s, n = w * h * 4, K = w / 320;
  for (let k = 0; k < 40; k++) {
    const t = k / 10, d = new Uint8Array(n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, v = 60 + ((x * 3 + y) % 50); d[i] = v; d[i + 1] = v + 10; d[i + 2] = v + 20; }
    const dot = (x0: number, y0: number, c: number[], r0: number) => { const x = x0 * K, y = y0 * K, r = r0 * K; for (let Y = Math.floor(y - r); Y <= y + r; Y++) for (let X = Math.floor(x - r); X <= x + r; X++) if (X >= 0 && Y >= 0 && X < w && Y < h && Math.hypot(X - x, Y - y) <= r) { const i = (Y * w + X) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; } };
    for (let q = 0; q < 120; q++) dot(40 + k * 3 + q * 0.6, 150 + Math.sin(k) * 9, [170, 120, 60], 1.3); // a stick that wanders about
    if (ink && t >= 1 && t < 3) for (let a = 0; a < Math.min(1, (t - 0.95) / 0.5) * 6; a += 0.01) dot(170 + Math.cos(a - 2) * 60, 80 + Math.sin(a - 2) * 32, ink, 1.4);
    s.push(d, t);
  }
  return s.find([], [], 4);
};
describe('drawn lines', () => {
  it('finds a ring that is drawn, where and when it is, in its colour, and nothing in a scene without one', () => {
    const [k, ...more] = film([210, 10, 20]); expect(more).toEqual([]);
    expect(k.start).toBeGreaterThan(0.85); expect(k.start).toBeLessThan(1.15); expect(k.end).toBeGreaterThan(2.85); expect(k.end).toBeLessThan(3.15); expect(k.draw).toBeGreaterThan(0.25); expect(k.draw).toBeLessThan(0.7);
    expect(k.box.x).toBeCloseTo(170 / 320, 1); expect(k.box.w).toBeGreaterThan(0.33); expect(k.box.w).toBeLessThan(0.42); expect(parseInt(k.color.slice(1, 3), 16)).toBeGreaterThan(180); expect(k.pts.length).toBeGreaterThan(8);
    expect(film(null)).toEqual([]);
  });
  it('becomes a sticker that draws itself, in its place, and survives a file', () => {
    const line = { start: 1, end: 2, draw: 0.4, color: '#c00010', width: 0.01, pts: [[0.2, 0.3], [0.5, 0.35], [0.8, 0.3]] as [number, number][], box: { x: 0.5, y: 0.325, w: 0.6, h: 0.05 } };
    expect(cleanStrokes([line, { ...line, color: 'red' }, null, { ...line, pts: [[1, 'x']] }])).toEqual([line]);
    const { sticker, side } = strokeSticker(line, 1080, 1920), k = strokeOf(sticker)!; expect(side).toBeCloseTo(0.6 * 1080 + 27); expect(k.pts.length).toBe(3); expect((k.width / 1000) * side).toBeCloseTo(10.8, 0); expect(((k.pts[2][0] - 500) / 1000) * side).toBeCloseTo(0.3 * 1080, -1);
    const s: Study = { duration: 3, width: 9, height: 16, bpm: 0, beats: [], strokes: [line], shots: [{ dur: 3, trans: '', transDur: 0, zoom: 1, dx: 0, dy: 0, shaky: false, still: false, flashes: 0, luma: 0.5, contrast: 1, sat: 1, warm: 0, tint: 0 }] }, p = newProject('x', '9:16'); applyTemplate(p, templateFrom(s, 'n', 'i'), []);
    const c = p.tracks.flatMap((t) => t.clips).find((q) => q.kind === 'sticker')!; expect([c.animIn, c.animInDur, c.start, c.dur]).toEqual(['draw', 0.4, 1, 1]); expect(c.x).toBeCloseTo(0);
  });
  it('the ready ones are all lines', () => { for (const id of Object.keys(DRAWN)) expect(strokeOf(`shape:${id}:#ffffff`)!.pts.length).toBeGreaterThan(4); expect(strokeOf('shape:star:#ffffff')).toBeNull(); });
});
