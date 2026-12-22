import { describe as group, expect, it } from 'vitest';
import { describe as study } from '../src/engine/describe.ts';
import { type Big, type Moment, bigOf, greys, moment, smallSize } from '../src/engine/frames.ts';
import { type Asset, mainTrack, newProject } from '../src/core/model.ts';
import { applyTemplate, emptyPlace, fillPlace, fillPlaces, placesOf, readTemplate, refit, templateFrom } from '../src/core/template.ts';

// Pictures made of numbers: soft blobs with some texture, a different one for each seed.
type Pic = (x: number, y: number) => [number, number, number];
const scene = (s: number): Pic => { const r = (k: number) => { const v = Math.sin(s * 91.7 + k * 47.3) * 43758.5; return v - Math.floor(v); }; const bs = Array.from({ length: 9 }, (_, i) => [r(i * 6), r(i * 6 + 1), 0.05 + r(i * 6 + 2) * 0.16, r(i * 6 + 3) * 255, r(i * 6 + 4) * 255, r(i * 6 + 5) * 255]);
  return (x, y) => { const c: [number, number, number] = [60 + r(99) * 90, 60 + r(98) * 90, 60 + r(97) * 90]; for (const [bx, by, w, R, G, B] of bs) { const k = Math.min(1, Math.exp(-(((x - bx) ** 2 + ((y - by) * 1.6) ** 2) / (w * w))) * 1.4); c[0] += (R - c[0]) * k; c[1] += (G - c[1]) * k; c[2] += (B - c[2]) * k; } const n = Math.sin(x * 61 + s) * Math.sin(y * 83 + s) * 9; return [c[0] + n, c[1] + n, c[2] + n]; }; };
const within = (p: Pic, x0: number, y0: number, w: number, h: number, under: Pic): Pic => (x, y) => (x >= x0 && x < x0 + w && y >= y0 && y < y0 + h ? p((x - x0) / w, (y - y0) / h) : under(x, y));
const film = (dur: number, at: (t: number) => Pic) => {
  const z = smallSize(9 / 16), draw = (p: Pic, w: number, h: number) => { const d = new Uint8Array(w * h * 4); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const c = p((x + 0.5) / w, (y + 0.5) / h); d[i] = Math.max(0, Math.min(255, c[0])); d[i + 1] = Math.max(0, Math.min(255, c[1])); d[i + 2] = Math.max(0, Math.min(255, c[2])); d[i + 3] = 255; } return d; };
  const f: Moment[] = [], big: Big[] = []; let had: Pic | null = null, small = new Uint8Array(0);
  for (let k = 0; k / 30 < dur; k++) { const p = at(k / 30); if (p !== had) { small = draw(p, z.w, z.h); had = p; } f.push(moment(small, z, k / 30, f.at(-1))); if (k % 4 === 0) big.push(bigOf(greys(draw(p, 240, 426), 240, 426), 240, 426, k / 30)); }
  return study({ f, big, z, width: 720, height: 1280, duration: dur, bars: { kind: 'none', top: 0, left: 0 } });
};
const A = scene(1), B = scene(2), C = scene(3), D = scene(4);

group('layers of a finished video', () => {
  it('finds a picture that pops up over another one, in its place', () => {
    const p = within(B, 0.25, 0.3, 0.5, 0.4, A), s = film(3, (t) => (t < 1 ? A : t < 2 ? p : A));
    expect(s.shots.length).toBe(1); expect(s.layers!.length).toBe(1);
    const l = s.layers![0]; expect(l.start).toBeCloseTo(1, 1); expect(l.dur).toBeCloseTo(1, 1); expect(l.box.x).toBeCloseTo(0.5, 1); expect(l.box.w).toBeCloseTo(0.5, 1); expect(l.box.h).toBeCloseTo(0.4, 1);
  }, 60000);
  it('tells two halves from one picture', () => {
    const p = within(B, 0, 0, 1, 0.5, C), s = film(3, (t) => (t < 1.5 ? A : p));
    expect(s.layers!.map((l) => +l.box.y.toFixed(2)).sort()).toEqual([0.25, 0.75]); expect(s.layers!.every((l) => Math.abs(l.box.h - 0.5) < 0.03)).toBe(true);
    const q = film(3, (t) => (t < 1.5 ? A : D)); expect(q.layers).toEqual([]); expect(q.shots.length).toBe(2);
  }, 60000);
  it('takes a new picture that arrives in two halves for one shot', () => {
    const half = within((x, y) => B(x * 0.5, y), 0, 0, 0.5, 1, A), s = film(3, (t) => (t < 1.5 ? A : t < 1.56 ? half : B));
    expect(s.layers).toEqual([]); expect(s.shots.length).toBe(2);
  }, 60000);
});

group('places of a template', () => {
  const asset = (id: string, duration = 9): Asset => ({ id, kind: 'video', name: id, size: 1, duration, width: 1080, height: 1920, rotation: 0, fps: 30, hasAudio: true, codec: 'avc' });
  const base = { trans: '', transDur: 0, zoom: 1, dx: 0, dy: 0, shaky: false, still: false, flashes: 0, luma: 100, contrast: 0.2, sat: 0.2, warm: 0, tint: 0 };
  const t = templateFrom({ duration: 4, width: 720, height: 1280, bpm: 0, beats: [], shots: [{ ...base, dur: 1, solid: '#000000' }, { ...base, dur: 1.5, id: 1 }, { ...base, dur: 1.5, id: 2 }], layers: [{ ...base, dur: 0.5, start: 0.2, id: 3, box: { x: 0.5, y: 0.25, w: 1, h: 0.5 }, round: 0 }, { ...base, dur: 0.4, start: 1.2, id: 4, same: 2, box: { x: 0.5, y: 0.5, w: 0.4, h: 0.3 }, round: 0.3 }], bars: { kind: 'none', top: 0, left: 0 }, look: { filter: '', adjust: {} } }, 'x', 'i');
  it('numbers them, and one picture shown twice is one place', () => {
    const p = newProject(); applyTemplate(p, t, []); const r = placesOf(p);
    expect(r.map((q) => q.n)).toEqual([1, 2, 3]); expect(r.some((q) => q.ids.length === 2)).toBe(true); expect(r.every((q) => !q.assetId)).toBe(true); expect(mainTrack(p).clips[0].solid).toBe('#000000');
  });
  it('fills in any order, with too few or too many clips, and empties again', () => {
    const p = newProject(); applyTemplate(p, t, []); p.assets.push(asset('a'), asset('b'), asset('c'), asset('d'));
    fillPlace(p, 2, p.assets[0]); expect(placesOf(p).map((r) => r.assetId)).toEqual([undefined, 'a', undefined]);
    fillPlaces(p, [p.assets[1]]); expect(placesOf(p).filter((r) => r.assetId).length).toBeGreaterThan(0);
    fillPlaces(p, p.assets, true); expect(placesOf(p).every((r) => r.assetId)).toBe(true);
    emptyPlace(p, 1); expect(placesOf(p)[0].assetId).toBeUndefined();
  });
  it('comes back from a file with its layers, and refuses odd boxes', () => {
    const b = readTemplate(JSON.stringify(t)); expect(b.layers!.length).toBe(2); expect(b.layers![1].round).toBeCloseTo(0.3); expect(b.layers![0].box).toEqual(t.layers![0].box);
    const odd = JSON.parse(JSON.stringify(t)); odd.layers[0].box = { x: 'a', y: null, w: 1e9, h: -4 }; const c = readTemplate(JSON.stringify(odd)); for (const l of c.layers ?? []) for (const v of Object.values(l.box)) { expect(Number.isFinite(v)).toBe(true); expect(Math.abs(v)).toBeLessThan(20); }
  });
  it('moves to the beats of other music', () => {
    const on = { ...t, beats: [0, 1, 2.5, 4] } as typeof t, n = refit(on, [0, 0.8, 1.6, 2.4, 3.2, 4, 4.8]);
    let at = 0; for (const s of n.slots) { expect(Math.min(...[0, 0.8, 1.6, 2.4, 3.2, 4, 4.8].map((b) => Math.abs(b - at)))).toBeLessThan(0.06); at += s.dur; }
  });
});
