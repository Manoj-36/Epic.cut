import { describe as group, expect, it } from 'vitest';
import { describe as study } from '../src/engine/describe.ts';
import { type Big, type Moment, bigOf, greys, moment, smallSize } from '../src/engine/frames.ts';
import { D } from '../src/engine/shots.ts';
import { steady } from '../src/engine/steady.ts';
import { innerOf, settled, surroundOf } from '../src/engine/surround.ts';
import type { FoundText } from '../src/ai/text/types.ts';
import { type Asset, newProject } from '../src/core/model.ts';
import { adjustPlace, applyTemplate, fillPlace, fillPlaces, fitOf, placesOf, readTemplate, templateFrom } from '../src/core/template.ts';

// Pictures made of numbers: soft blobs with some texture, a different one for each seed. Beyond 0..1 there is nothing.
type Pic = (x: number, y: number) => [number, number, number];
const scene = (s: number): Pic => { const r = (k: number) => { const v = Math.sin(s * 91.7 + k * 47.3) * 43758.5; return v - Math.floor(v); }; const bs = Array.from({ length: 9 }, (_, i) => [r(i * 6), r(i * 6 + 1), 0.05 + r(i * 6 + 2) * 0.16, r(i * 6 + 3) * 255, r(i * 6 + 4) * 255, r(i * 6 + 5) * 255]);
  return (x, y) => { const c: [number, number, number] = [60 + r(99) * 90, 60 + r(98) * 90, 60 + r(97) * 90]; for (const [bx, by, w, R, G, B] of bs) { const k = Math.min(1, Math.exp(-(((x - bx) ** 2 + ((y - by) * 1.6) ** 2) / (w * w))) * 1.4); c[0] += (R - c[0]) * k; c[1] += (G - c[1]) * k; c[2] += (B - c[2]) * k; } const n = Math.sin(x * 61 + s) * Math.sin(y * 83 + s) * 9; return [c[0] + n, c[1] + n, c[2] + n]; }; };
const ASP = 9 / 16, inside = (x: number, y: number) => x >= 0 && x < 1 && y >= 0 && y < 1;
const film = (dur: number, at: (t: number) => Pic) => {
  const z = smallSize(ASP), draw = (p: Pic, w: number, h: number) => { const d = new Uint8Array(w * h * 4); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const c = p((x + 0.5) / w, (y + 0.5) / h); d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; } return d; };
  const f: Moment[] = [], big: Big[] = [];
  for (let k = 0; k / 30 < dur; k++) { const p = at(k / 30); f.push(moment(draw(p, z.w, z.h), z, k / 30, f.at(-1))); if (k % 4 === 0) big.push(bigOf(greys(draw(p, 240, 426), 240, 426), 240, 426, k / 30)); }
  return { f, z, s: study({ f, big, z, width: 720, height: 1280, duration: dur, bars: { kind: 'none', top: 0, left: 0 } }) };
};
const ease = (u: number) => u * u * (3 - 2 * u);

/** Four pictures, each small in the next, the view pulling back from one to the next. */
const zoom = (out: boolean) => {
  const ps = [1, 2, 3, 4].map(scene), S = 0.16, [cx, cy] = [0.56, 0.44], each = 1.1;
  return film(3 * each + 0.4, (t0) => {
    const T = 3 * each + 0.4, t = out ? t0 : T - 1 / 30 - t0, k = Math.min(2, Math.floor(t / each)), u = t >= 3 * each ? 1 : ease(t / each - k), w = Math.exp(Math.log(1 / S) * (1 - u)); // how large picture k + 1 is while k shrinks into its place
    return (x, y) => {
      // From the screen into picture k + 1, then into the ones inside it.
      let a = cx + (x - (0.5 + (cx - 0.5) * u + 0)) / w, b = cy + (y - (0.5 + (cy - 0.5) * u + 0)) / w, n = k + 1;
      while (n > 0) { const p = (a - cx) / S + 0.5, q = (b - cy) / S + 0.5; if (!inside(p, q)) break; a = p; b = q; n--; }
      return inside(a, b) ? ps[n](a, b) : [0, 0, 0];
    };
  });
};

group('one view over several pictures', () => {
  it.each([true, false])('reads an endless zoom as one layer for each picture (out: %s)', (out) => {
    const { s } = zoom(out); expect(s.shots.length).toBe(1); expect(s.shots[0].solid).toBe('#000000'); expect(s.runs).toMatchObject([{ kind: 'zoom', pics: 4 }]);
    const ls = [...s.layers!].sort((a, b) => a.start - b.start); expect(ls.length).toBe(4);
    // The smaller picture always lies on top, and every one fills the screen once.
    expect(ls.map((l) => l.layer)).toEqual(out ? [4, 3, 2, 1] : [1, 2, 3, 4]); for (const l of ls) expect(l.keys!.some((k) => Math.abs(k.box.w - 1) < 0.05 && Math.abs(k.box.x - 0.5) < 0.04)).toBe(true);
    const t = readTemplate(JSON.stringify(templateFrom({ ...s, bpm: 0, beats: [] }, 'z', 'z'))), p = newProject(); applyTemplate(p, t, []); expect(placesOf(p).length).toBe(4);
    const tops = p.tracks.filter((k) => k.kind === 'overlay').map((k) => k.clips[0].place!.n); expect(tops).toEqual(out ? [4, 3, 2, 1] : [1, 2, 3, 4]);
  }, 60000);
  it('reads pictures that scroll by as a row on a plain ground', () => {
    const ps = [5, 6, 7, 8].map(scene), h = 0.5, gap = 0.04, step = h + gap, go = 0.4, rest = 0.6;
    const { s } = film(4 * rest + 3 * go, (t) => { const k = Math.min(3, Math.floor(t / (go + rest))), u = t - k * (go + rest), at = k + (k < 3 && u > rest ? ease((u - rest) / go) : 0); return (x, y) => { const v = y - 0.25 + at * step, n = Math.floor(v / step), q = (v - n * step) / h; return n >= 0 && n < 4 && q < 1 ? ps[n](x, q) : [250, 250, 250]; }; });
    expect(s.runs).toMatchObject([{ kind: 'row', pics: 4 }]); expect(s.shots.map((q) => q.solid)).toEqual(['#ffffff']);
    for (const l of s.layers!) { expect(l.box.h).toBeCloseTo(h, 1); expect(l.box.w).toBe(1); }
  }, 60000);
  it('reads turned prints that pile up, with their white border', () => {
    const ps = [1, 2, 3].map(scene), lie = [[0.45, 0.42, 9], [0.56, 0.56, -7], [0.5, 0.48, 12]], W = 0.62, H = 0.42;
    const { s } = film(3.2, (t) => (x, y) => { for (let k = 2; k >= 0; k--) { if (t < 0.5 + k * 0.8) continue; const [cx, cy, d] = lie[k], a = (d * Math.PI) / 180, dx = (x - cx) * ASP, dy = y - cy, u = (dx * Math.cos(a) + dy * Math.sin(a)) / ASP / W + 0.5, v = (dy * Math.cos(a) - dx * Math.sin(a)) / H + 0.5; if (!inside(u, v)) continue; const m = 0.05; return u < m || u > 1 - m || v < m * 0.83 || v > 1 - m * 0.83 ? [248, 248, 246] : ps[k](u, v); } return [40, 44, 60]; });
    expect(s.runs).toMatchObject([{ kind: 'pile', pics: 3 }]); const on = s.layers!.filter((l) => !l.solid); expect(on.length).toBe(3); expect(s.layers!.length).toBeGreaterThan(3);
    on.forEach((l, k) => { expect(Math.abs(l.rot! - lie[k][2])).toBeLessThan(2); expect(l.box.x).toBeCloseTo(lie[k][0], 1); expect(l.start).toBeCloseTo(0.5 + k * 0.8, 1); });
  }, 60000);
  it('keeps how a shot rushes in and settles', () => {
    const A = scene(3), B = scene(4), z = (t: number) => 1 + 0.35 * (1 - Math.min(1, t / 0.3)) ** 3, { s } = film(2, (t) => { const P = t < 1 ? A : B, k = z(t < 1 ? t : t - 1); return (x, y) => P(0.5 + (x - 0.5) / k, 0.5 + (y - 0.5) / k); });
    expect(s.shots.length).toBe(2); for (const q of s.shots) { expect(q.path![0].s).toBeGreaterThan(1.25); expect(q.path!.at(-1)!.s).toBeCloseTo(1, 1); }
    const t = templateFrom({ ...s, bpm: 0, beats: [] }, 'p', 'p'); expect(t.slots[0].kf.scale!.length).toBeGreaterThan(3);
  }, 60000);
  it('joins the pieces of words that lie still over the travel', () => {
    const at = (x: number, y: number) => ((Math.floor(x * 90) % 3 < 2 && x > 0.2 && x < 0.4) || (x > 0.42 && x < 0.62 && Math.floor(x * 90) % 3 < 2)) && y > 0.49 && y < 0.51, ps = scene(6);
    const { f, z } = film(3, (t) => (x, y) => (at(x, y) ? [255, 255, 255] : ps(Math.abs((((x + t * 1.4) * 0.6) % 2) - 1), y * 0.9))), one = (text: string, start: number, end: number, x: number): FoundText => ({ text, start, end, x, y: 0.5, w: 0.2, h: 0.03, rot: 0, style: {}, animIn: 'fade', animInDur: 0.3, animOut: '', animOutDur: 0.3, animLoop: '', confidence: 0.9 }) as FoundText;
    const got = steady([one('hello', 0, 0.6, 0.3), one('hell', 0.8, 1.4, 0.3), one('there', 0.2, 2.1, 0.52)], [{ start: 0, end: 3 }], f, z);
    expect(got.map((q) => [q.text, q.start, q.end])).toEqual([['hello there', 0, 3]]); expect(got[0].animIn).toBe('');
  });
});

group('what lies round the picture', () => {
  const looks = (p: (k: number) => Pic, w = D, h = D) => Array.from({ length: 6 }, (_, k) => { const d = new Uint8Array(w * h * 4), q = p(k); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const c = q((x + 0.5) / w, (y + 0.5) / h); d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; } return d; });
  it('finds a card on a plain ground of any colour, and the picture stands in it', () => {
    const p = (k: number): Pic => { const s = scene(k + 1); return (x, y) => (x > 0.1 && x < 0.9 && y > 0.3 && y < 0.62 ? s((x - 0.1) / 0.8, (y - 0.3) / 0.32) : [238, 226, 212]); }, b = settled(surroundOf(looks(p)), looks(p, 360, 640).map((d) => ({ d, w: 360, h: 640 }))), r = innerOf(b);
    expect(b.kind).toBe('color'); expect(b.color).toBe('#eee2d4'); for (const [a, c] of [[r.x0, 0.1], [r.x1, 0.9], [r.y0, 0.3], [r.y1, 0.62]]) expect(Math.abs(a - c)).toBeLessThan(0.006);
    const shot = { dur: 1, trans: '', transDur: 0, zoom: 1, dx: 0, dy: 0, shaky: false, still: false, flashes: 0, luma: 0.4, contrast: 0.2, sat: 0.2, warm: 0, tint: 0 }, t = readTemplate(JSON.stringify(templateFrom({ duration: 2, width: 720, height: 1280, bpm: 0, beats: [], shots: [shot, { ...shot, trans: 'slideL', transDur: 0.3 }], bars: b }, 'c', 'c')));
    expect(t.frame!.box.w).toBeCloseTo(0.8, 1); const q = newProject(); applyTemplate(q, t, []); expect(q.bg).toMatchObject({ type: 'color', color: '#eee2d4' }); expect(q.tracks.flatMap((k) => k.clips).some((c) => c.mask.invert)).toBe(true); // what slides may not leave the card
  });
  it('sees nothing round a picture that fills the screen', () => { expect(surroundOf(looks((k) => scene(k + 1))).kind).toBe('none'); });
});

group('choosing what is seen in a place', () => {
  const asset = (id: string, width: number, height: number, duration = 9): Asset => ({ id, kind: 'video', name: id, size: 1, duration, width, height, rotation: 0, fps: 30, hasAudio: true, codec: 'avc' });
  const shot = { dur: 2, trans: '', transDur: 0, zoom: 1, dx: 0, dy: 0, shaky: false, still: false, flashes: 0, luma: 0.4, contrast: 0.2, sat: 0.2, warm: 0, tint: 0 }, t = templateFrom({ duration: 4, width: 720, height: 1280, bpm: 0, beats: [], shots: [shot, shot] }, 'a', 'a');
  it('moves the start and the framing, and keeps the length', () => {
    const p = newProject(); applyTemplate(p, t, []); p.assets = [asset('w', 1920, 1080), asset('b', 1080, 1920, 5), asset('n', 1080, 1920)]; fillPlaces(p, p.assets); const c = p.tracks[0].clips[0]; let f = fitOf(p, 1)!;
    expect(f).toMatchObject({ wide: true, tall: false, sound: false }); expect(f.last).toBeCloseTo(7, 5);
    adjustPlace(p, 1, { from: 5.5, sound: true, aim: { x: 0, y: 0.5, z: 1 } }); expect(c.in).toBeCloseTo(5.5); expect(c.dur).toBeCloseTo(2); expect(c.muted).toBe(false); expect(c.crop.l).toBe(0); expect(1 - c.crop.r).toBeCloseTo((9 / 16) ** 2, 5);
    adjustPlace(p, 1, { from: 99, aim: { x: 1, y: 1, z: 2 } }); expect(c.in + c.span).toBeLessThanOrEqual(9 + 1e-6); expect(c.crop.r).toBeCloseTo(0); expect(c.crop.t).toBeCloseTo(0.5); f = fitOf(p, 1)!; expect(f.tall).toBe(true);
    // Another file is looked at afresh, and the other place never changed.
    fillPlace(p, 1, p.assets[2]); expect(p.tracks[0].clips[0].crop).toEqual({ l: 0, t: 0, r: 0, b: 0 }); expect(p.tracks[0].clips[1].crop).toEqual({ l: 0, t: 0, r: 0, b: 0 }); expect(fitOf(p, 3)).toBe(null);
  });
});
