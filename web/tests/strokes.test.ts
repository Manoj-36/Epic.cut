import { describe, expect, it } from 'vitest';
import { newProject } from '../src/core/model.ts';
import { DRAWN, cleanStrokes, strokeOf, strokeSticker } from '../src/core/strokes.ts';
import { type Study, applyTemplate, templateFrom } from '../src/core/template.ts';
import { Strokes } from '../src/engine/strokes.ts';
import { Ink, bothWays } from '../src/engine/ink.ts';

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
  }, 40000);
  it('tells a line from the letters of its own colour that it runs through, by when each point came', () => {
    const w = 270, h = 480, s = new Ink(w, h), word = { text: 'HHHH', start: 0.5, end: 3, x: 0.5, y: 0.4, w: 0.5, h: 0.06, style: { color: '#fafafa' } };
    for (let k = 0; k < 34; k++) {
      const t = k / 10, d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, v = 50 + ((x + y * 2 + k * 5) % 60); d[i] = v; d[i + 1] = v; d[i + 2] = v + 10; }
      const box = (x0: number, y0: number, x1: number, y1: number, c: number) => { for (let y = Math.round(y0); y < y1; y++) for (let x = Math.round(x0); x < x1; x++) { const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = c; } };
      if (t > 0.49 && t < 3) for (let q = 0; q < 8; q++) box(70 + q * 17, 178, 74 + q * 17, 206, 250); // upright bars, all at once
      if (t > 0.99 && t < 3) for (let x = 0; x < Math.min(1, (t - 0.95) / 0.5) * 170; x++) box(50 + x, 190 + Math.sin(x / 25) * 6, 51 + x, 194 + Math.sin(x / 25) * 6, 250);
      s.push(d, t);
    }
    const found = s.find([], [word], 3.4); expect(found.length).toBe(1); const k = found[0];
    expect(k.start).toBeGreaterThan(0.85); expect(k.start).toBeLessThan(1.12); expect(k.end).toBeGreaterThan(2.85); expect(k.end).toBeLessThan(3.1); expect(k.draw).toBeGreaterThan(0.3); expect(k.draw).toBeLessThan(0.65);
    expect(k.box.w * w).toBeGreaterThan(160); expect(k.box.h * h).toBeLessThan(20); expect(k.pts[0][0] * w).toBeLessThan(60); expect(k.width * w).toBeGreaterThan(2.5); expect(k.width * w).toBeLessThan(6);
    // The same line, half seen in single pictures, does not come twice.
    const half = { ...k, box: { ...k.box, w: k.box.w / 2, x: k.box.x - k.box.w / 4 } }; expect(bothWays(found, [half])).toHaveLength(1); expect(bothWays([half], found)[0].box.w).toBeCloseTo(k.box.w);
  }, 40000);
  it('finds black ink on a dark picture, and takes neither dark things that move nor letters that appear at once for lines', () => {
    const w = 270, h = 480, run = (ink: boolean) => { const s = new Ink(w, h);
      for (let k = 0; k < 34; k++) {
        const t = k / 10, d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, v = 46 + Math.sin((x + k * 2) / 30) * 5 + Math.cos(y / 22 + k / 9) * 5; d[i] = v + 6; d[i + 1] = v; d[i + 2] = v - 4; }
        const box = (x0: number, y0: number, x1: number, y1: number, c: number[]) => { for (let y = Math.round(y0); y < y1; y++) for (let x = Math.round(x0); x < x1; x++) { const i = (y * w + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; } };
        box(20 + k * 5, 330, 60 + k * 5, 400, [12, 8, 6]); // something dark walks by
        if (t > 0.99) for (let q = 0; q < 2; q++) { box(100 + q * 28, 60, 104 + q * 28, 84, [250, 250, 250]); box(100 + q * 28, 80, 116 + q * 28, 84, [250, 250, 250]); } // two letters nobody has read
        if (ink && t > 0.99 && t < 3) for (let x = 0; x < Math.min(1, (t - 0.95) / 0.5) * 150; x++) box(60 + x, 200 + Math.sin(x / 25) * 14, 61 + x, 203 + Math.sin(x / 25) * 14, [20, 20, 22]);
        s.push(d, t);
      }
      return s.find([], [], 3.4); };
    expect(run(false)).toEqual([]); const found = run(true); expect(found).toHaveLength(1); const [k] = found; expect(k.start).toBeGreaterThan(0.85); expect(k.start).toBeLessThan(1.2); expect(k.end).toBeGreaterThan(2.8); expect(k.box.w * w).toBeGreaterThan(130); expect(parseInt(k.color.slice(1, 3), 16)).toBeLessThan(48);
  }, 40000);
  it('takes the tip of an arrow for a piece of the line, even when it was read as a 7, and lets a real 7 be', () => {
    const w = 270, h = 480, seven = { text: '7', start: 0.9, end: 3, x: 0.7, y: 0.32, w: 0.09, h: 0.06, style: { color: '#50e696' } }, real = { ...seven, x: 0.3, y: 0.7 }, s = new Ink(w, h);
    for (let k = 0; k < 34; k++) {
      const t = k / 10, d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, v = 50 + ((x + y * 2 + k * 5) % 60); d[i] = v; d[i + 1] = v; d[i + 2] = v + 10; }
      const dot = (x: number, y: number) => { for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const i = ((Math.round(y) + v) * w + Math.round(x) + u) * 4; d[i] = 80; d[i + 1] = 230; d[i + 2] = 150; } };
      const pen = Math.min(1, (t - 0.45) / 0.5) * 170; if (t > 0.49 && t < 3) for (let q = 0; q < pen; q++) { if (q < 120) dot(80 + q, 220 - q * 0.65); else if (q < 145) dot(200 - (q - 120), 142); else dot(200, 142 + (q - 145)); }
      if (t > 0.89 && t < 3) for (let q = 0; q < 24; q++) { dot(70 + q, 324); dot(94 - q * 0.6, 324 + q); }
      s.push(d, t);
    }
    const found = s.find([], [seven, real], 3.4); expect(found).toHaveLength(1); expect(found[0].box.w * w).toBeGreaterThan(110); expect([...s.tips]).toEqual([seven]);
  }, 40000);
  it('becomes a sticker that draws itself, in its place, and survives a file', () => {
    const line = { start: 1, end: 2, draw: 0.4, color: '#c00010', width: 0.01, pts: [[0.2, 0.3], [0.5, 0.35], [0.8, 0.3]] as [number, number][], box: { x: 0.5, y: 0.325, w: 0.6, h: 0.05 } };
    expect(cleanStrokes([line, { ...line, color: 'red' }, null, { ...line, pts: [[1, 'x']] }])).toEqual([line]);
    const { sticker, side } = strokeSticker(line, 1080, 1920), k = strokeOf(sticker)!; expect(side).toBeCloseTo(0.6 * 1080 + 27); expect(k.pts.length).toBe(3); expect((k.width / 1000) * side).toBeCloseTo(10.8, 0); expect(((k.pts[2][0] - 500) / 1000) * side).toBeCloseTo(0.3 * 1080, -1);
    const s: Study = { duration: 3, width: 9, height: 16, bpm: 0, beats: [], strokes: [line], shots: [{ dur: 3, trans: '', transDur: 0, zoom: 1, dx: 0, dy: 0, shaky: false, still: false, flashes: 0, luma: 0.5, contrast: 1, sat: 1, warm: 0, tint: 0 }] }, p = newProject('x', '9:16'); applyTemplate(p, templateFrom(s, 'n', 'i'), []);
    const c = p.tracks.flatMap((t) => t.clips).find((q) => q.kind === 'sticker')!; expect([c.animIn, c.animInDur, c.start, c.dur]).toEqual(['draw', 0.4, 1, 1]); expect(c.x).toBeCloseTo(0);
  });
  it('the ready ones are all lines', () => { for (const id of Object.keys(DRAWN)) expect(strokeOf(`shape:${id}:#ffffff`)!.pts.length).toBeGreaterThan(4); expect(strokeOf('shape:star:#ffffff')).toBeNull(); });
});
