// Following: from places in the picture to keys on the canvas, without any model or video.
import { describe, expect, it } from 'vitest';
import * as F from '../src/core/follow.ts';
import { type Clip, type Project, findClip, keyed, newClip, newProject, retime, sourceTime } from '../src/core/model.ts';
import * as ops from '../src/core/ops.ts';

const W = 720, H = 1280, FPS = 30;
const at = (t: number): F.Spot => [640 + 300 * Math.sin(t * 2), 360 + 120 * Math.cos(t * 3), 160 + 40 * Math.sin(t), 200 + 50 * Math.sin(t), 0.3 * Math.sin(t * 1.5)];
const pathOf = (f = at, dur = 6, shots = [0], gap?: [number, number]): F.Path => { const t = Array.from({ length: dur * FPS }, (_, i) => i / FPS); return { t, shots, s: t.map((x) => (gap && x >= gap[0] && x < gap[1] ? null : f(x))) }; };
const film = (o: Partial<Clip> = {}): { p: Project; c: Clip } => {
  const p = Object.assign(newProject('t', '9:16'), { width: W, height: H, fps: FPS }); p.assets.push({ id: 'a', name: 'a', kind: 'video', width: 1280, height: 720, duration: 6, fps: FPS } as Project['assets'][0]);
  const id = ops.addAsset(p, p.assets[0], 0, 'main', 0), c = findClip(p, id)!.clip; Object.assign(c, o); if (o.speed || o.span) retime(c); ops.normalize(p); return { p, c };
};
const HOW: F.How = { what: 'face', part: 'face', size: true, turn: true, hide: true };
const star = (p: Project, c: Clip, o: Partial<Clip> = {}) => { const q = newClip('sticker', { sticker: '⭐', start: c.start, dur: c.dur, scale: 0.4, ...o }); ops.place(p, q); return q; };
/** Off by how many pixels from where the thing is on the canvas, at every picture. */
const worst = (p: Project, c: Clip, q: Clip, f: (t: number) => F.Spot, dx = 0) => { let d = 0; for (let k = 0; k < Math.floor(q.dur * FPS - 1e-3); k++) { const l = k / FPS, t = q.start + l, s = F.onCanvas(p, c, f(Math.floor(sourceTime(c, t + 1e-4) * FPS + 1e-3) / FPS), t)!; d = Math.max(d, Math.hypot((0.5 + keyed(q, 'x', l)) * W - s[0] - dx, (0.5 + keyed(q, 'y', l)) * H - s[1])); } return d; };
const put = (p: Project, c: Clip, q: Clip, path: F.Path, o: Partial<F.How> = {}, t = c.start) => { const s = F.rowsOf(p, c, path, t, t + 0.05)[0].s!; q.x = s[0] / W - 0.5; q.y = s[1] / H - 0.5; return F.attach(p, q, c, path, { ...HOW, ...o }, t); };

describe('following', () => {
  it('goes from the picture to the canvas and back', () => {
    const { p, c } = film({ flipH: true, crop: { l: 0.1, t: 0.05, r: 0.2, b: 0 }, scale: 1.4, x: 0.1, y: -0.05, rotation: 25 }), s = at(1), b = F.inPicture(p, c, F.onCanvas(p, c, s, 0)!, 0)!;
    s.forEach((v, i) => expect(b[i]).toBeCloseTo(v, 6));
  });
  it('writes few keys that stay close', () => { const { p, c } = film(), q = star(p, c), n = put(p, c, q, pathOf()); expect(n).toBeLessThan(75); expect(n).toBeGreaterThan(4); expect(worst(p, c, q, at)).toBeLessThan(2.6); expect(Object.keys(q.kf).sort()).toEqual(['rotation', 'scale', 'x', 'y']); });
  it('is right for a zoomed, turned, mirrored clip that moves by itself', () => { const { p, c } = film({ flipH: true, rotation: 12, scale: 1.5 }); c.kf = { x: [{ t: 0, v: -0.2, e: 'ease' }, { t: 5, v: 0.2, e: 'linear' }] }; const q = star(p, c); put(p, c, q, pathOf()); expect(worst(p, c, q, at)).toBeLessThan(2.6); });
  it('is right at other speeds, trimmed and backwards', () => { for (const o of [{ speed: 2 }, { in: 1, span: 3 }, { reverse: true }, { speed: 1.5, reverse: true, in: 0.5, span: 4 }]) { const { p, c } = film(o), q = star(p, c); put(p, c, q, pathOf()); expect(worst(p, c, q, at), JSON.stringify(o)).toBeLessThan(9); } });
  it('jumps at a cut instead of sliding', () => {
    const f = (t: number): F.Spot => (t < 3 - 1e-6 ? [200, 300, 100, 100, 0] : [1000, 400, 100, 100, 0]), { p, c } = film(), q = star(p, c); put(p, c, q, pathOf(f, 6, [0, 90]));
    expect(q.kf.x!.length).toBe(4); const a = keyed(q, 'x', 89.9 / FPS), b = keyed(q, 'x', 90 / FPS + 1e-4); expect(a).toBeCloseTo(keyed(q, 'x', 0), 4); expect(b - a).toBeGreaterThan(0.3);
  });
  it('hides while the thing is out of sight, and leaves a fade of one\'s own alone', () => {
    const { p, c } = film(), q = star(p, c), path = pathOf(at, 6, [0], [2, 3]); put(p, c, q, path); expect([1.9, 2.5, 3.1].map((t) => keyed(q, 'opacity', t))).toEqual([1, 0, 1]);
    F.attach(p, q, c, path, { ...HOW, hide: false }, 0); expect(q.kf.opacity).toBeUndefined();
    const w = star(p, c); w.kf.opacity = [{ t: 0, v: 0, e: 'ease' }, { t: 1, v: 1, e: 'linear' }]; put(p, c, w, path); expect(w.kf.opacity.length).toBe(2); expect(w.follow!.hide).toBe(false);
    F.attach(p, w, c, path, { ...HOW, hide: false }, 0); expect(w.kf.opacity.length).toBe(2);
  });
  it('goes on from a corrected key and keeps what was before', () => {
    const { p, c } = film(), q = star(p, c), off = (t: number): F.Spot => { const s = at(t); return t >= 3 ? [s[0] + 200, ...s.slice(1)] as F.Spot : s; }; put(p, c, q, pathOf(off)); const before = structuredClone(q.kf.x!.filter((k) => k.t < 2.9));
    // Somebody drags it to the right place at 3 s: what the tracker then has to look for is where the thing is.
    const s = F.onCanvas(p, c, at(3), 3)!; ops.setProp(q, 'x', s[0] / W - 0.5, 3); ops.setProp(q, 'y', s[1] / H - 0.5, 3); ops.setProp(q, 'scale', (0.4 * Math.sqrt(at(3)[2] * at(3)[3])) / Math.sqrt(at(0)[2] * at(0)[3]), 3); ops.setProp(q, 'rotation', ((at(3)[4] - at(0)[4]) * 180) / Math.PI, 3);
    const place = F.placeFrom(p, q, c, 3)!; [0, 1].forEach((i) => expect(Math.abs(place[i] - at(3)[i])).toBeLessThan(2)); expect(Math.abs(place[2] / at(3)[2] - 1)).toBeLessThan(0.1);
    F.attach(p, q, c, pathOf(), HOW, 3, 3); expect(q.kf.x!.filter((k) => k.t < 2.9)).toEqual(before); let d = 0; for (let t = 3; t < 5.9; t += 1 / FPS) { const z = F.onCanvas(p, c, at(Math.floor(t * FPS + 0.01) / FPS), t)!; d = Math.max(d, Math.abs((keyed(q, 'x', t) + 0.5) * W - z[0])); } expect(d).toBeLessThan(6);
  });
  it('covers the face with a patch all the time, also while it is not seen', () => {
    const { p, c } = film(), fx = F.patch(p, c, pathOf(at, 6, [0], [2, 3]), HOW, 'blur')!; expect(fx.kf.opacity).toBeUndefined(); expect(fx.follow!.hide).toBe(false);
    for (let k = 0; k < 170; k++) { const t = k / FPS; if (t >= 2 && t < 3) { expect(keyed(fx, 'maskX', t)).toBeGreaterThan(-0.9); continue; } const s = F.onCanvas(p, c, at(t), t)!; expect(Math.abs((keyed(fx, 'maskX', t) + 0.5) * W - s[0])).toBeLessThan(4); expect(keyed(fx, 'maskW', t) * W).toBeGreaterThan(s[2] * 1.35); }
  });
  it('has the patch in place from the first picture after a cut', () => {
    const f = (t: number): F.Spot => (t < 3 - 1e-6 ? [500, 300, 100, 100, 0] : [800, 400, 100, 100, 0]), { p, c } = film(), fx = F.patch(p, c, pathOf(f, 6, [0, 90], [3, 3.4]), HOW, 'pixel')!, s = F.onCanvas(p, c, f(4), 4)!;
    expect(Math.abs((keyed(fx, 'maskX', 3.001) + 0.5) * W - s[0])).toBeLessThan(2); expect((keyed(fx, 'maskX', 2.99) + 0.5) * W).toBeLessThan(s[0] - 150);
  });
  it('keeps the thing in the middle without a bare edge', () => {
    const { p, c } = film(); F.keepMiddle(p, c, pathOf(), 1.2, 0.2); const w = (1280 / 720) * H * 1.2; let far = 0;
    for (let k = 0; k < 175; k++) { const t = k / FPS, s = F.onCanvas(p, c, at(t), t)!; far = Math.max(far, Math.abs(s[0] - W / 2)); expect(Math.abs(keyed(c, 'x', t)) * W).toBeLessThanOrEqual((w - W) / 2 + 2); expect(Math.abs(keyed(c, 'y', t)) * H).toBeLessThanOrEqual((1.2 * H - H) / 2 + 3); }
    expect(far).toBeLessThan(W * 0.28); expect(c.kf.x!.length).toBeLessThan(80);
  });
  it('says so when a new shot shows several people, and takes the one that was tapped', () => {
    const one = (x: number, shot: number, from: number): F.Person => ({ shot, from, parts: { face: Array.from({ length: 30 }, () => [x, 300, 100, 100, 0] as F.Spot) } }), f: F.Found = { what: 'face', t: Array.from({ length: 60 }, (_, i) => i / 30), shots: [0, 30], people: [one(200, 0, 0), one(800, 0, 0), one(790, 1, 30), one(210, 1, 30)] };
    const tap = (t: number, x: number): F.Mark => ({ t, box: [x - 50, 250, x + 50, 350] }), a = F.choose(f, [tap(0.5, 800)]); expect(a.unsure).toEqual([1]); expect(F.pathOf(f, a.picks, 'face').s.map((s) => s![0])[45]).toBe(790); expect(F.pathOf(f, a.picks, 'face').s[3]![0]).toBe(800);
    const b = F.choose(f, [tap(0.5, 800), tap(1.5, 210)]); expect(b.unsure).toEqual([]); expect(F.pathOf(f, b.picks, 'face').s[45]![0]).toBe(210); expect(F.everyone(f).length).toBe(4);
  });
  it('makes the clip\'s own mask follow', () => { const { p, c } = film({ scale: 1.3, x: 0.1 }); c.mask.shape = 'circle'; const n = F.attachMask(p, c, pathOf(), 1.5); expect(n).toBeGreaterThan(3); const t = 2; expect(Math.abs(keyed(c, 'maskX', t) - (at(t)[0] / 1280 - 0.5))).toBeLessThan(0.01); expect(Math.abs(keyed(c, 'maskY', t) - (at(t)[1] / 720 - 0.5))).toBeLessThan(0.01); });
});
