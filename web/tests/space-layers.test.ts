// Layers that stand in a scene: where they lie in the picture, how a finger puts and moves them, and what is kept.
import { describe, expect, it } from 'vitest';
import { type Asset, type Clip, type Project, newClip, newProject, mainTrack } from '../src/core/model';
import { type SceneFile, type Shot, footOf, inClip, laid, mapM, mulM, readScene, sheetOf, slipAt, standOf, undoM } from '../src/core/space';
import { fileOf, partOf, solvedOf } from '../src/ai/space/keep';
import { seenAt } from '../src/ai/space/surface';
import { holdFrom, holdOf } from '../src/ai/space/hold';
import { solve } from '../src/ai/space/solve';
import { along, farOf, found, lookAt, moveTo, movedBy, putFar, standing } from '../src/ui/space/place';
import { layersWith, normalize, restack, split, stack } from '../src/core/ops';
import { newSurface, placeOn, shareSheet } from '../src/core/surface';

// A camera that walks to the right in front of a wall 4 away and over ground 1.5 below. Exact numbers, so any miss is a slip in the sums.
const N = 60, F = 0.8, W = 720, H = 1280, L = H, eyeX = (i: number) => i * 0.02;
const spots: number[][] = []; for (let x = -4; x <= 5; x += 0.45) { for (let y = -4; y <= 1.4; y += 0.45) spots.push([x, y, 4]); for (let z = 1.6; z < 4; z += 0.4) spots.push([x, 1.5, z]); }
const shot: Shot = { kind: 'moves', lens: F, w: W, h: H, t: Array.from({ length: N }, (_, i) => i / 30), cam: Array.from({ length: N }, (_, i) => [0, 0, 0, 1, -eyeX(i), 0, 0]).flat(), whole: [[0, (N - 1) / 30]], left: 0.1, sure: new Array(N).fill(1), points: spots.flatMap((p) => [...p, 1, 40, 0.1]), up: [0, -1, 0] };
const file: SceneFile = { v: 1, w: W, h: H, from: 0, to: 2, shots: [shot] };
const asset = { id: 'a', kind: 'video', name: 'a', width: W, height: H, duration: 2, fps: 30, codec: 'avc' } as unknown as Asset;
const made = (o: Partial<Clip> = {}): { p: Project; foot: Clip } => { const p = newProject(); p.width = W; p.height = H; p.assets.push(asset); const foot = newClip('video', { assetId: 'a', dur: 2, span: 2, scene: 's', ...o }); mainTrack(p).clips.push(foot); return { p, foot }; };
const near = (a: ArrayLike<number>, b: ArrayLike<number>, by = 0.004) => { for (let i = 0; i < b.length; i++) expect(Math.abs(a[i] - b[i])).toBeLessThan(by); };
/** Where a true place is on the canvas of an untouched project. */
const truth = (p: number[], i: number) => [0.5 + (F * (p[0] - eyeX(i))) / p[2] * L / W, 0.5 + (F * p[1]) / p[2]];

describe('things in a scene', () => {
  it('stays on its place while the camera walks', () => {
    const { p, foot } = made(), l = lookAt(p, file, foot, 0, 0.4, 0.35)!, u = found(file, l), s = standing(file, l, u, 'wall', 's');
    expect(Math.abs(s.at[2] - 4)).toBeLessThan(0.02); near(mapM(sheetOf(p, file, s, foot, 0)!, 0.5, 0.5), [0.4, 0.35]);
    for (const i of [10, 30, 55]) near(mapM(sheetOf(p, file, s, foot, i / 30 + 1e-4)!, 0.5, 0.5), truth(s.at, i));
  });
  it('lies on the ground with its foot to the viewer, and stands upright on it', () => {
    const { p, foot } = made(), l = lookAt(p, file, foot, 0, 0.5, 0.9)!, u = found(file, l); expect(u.n[1]).toBeLessThan(-0.95);
    const g = sheetOf(p, file, standing(file, l, u, 'ground', 's'), foot, 0)!, top = mapM(g, 0.5, 0.45), low = mapM(g, 0.5, 0.55); expect(low[1]).toBeGreaterThan(top[1]); expect(low[2]).toBeLessThan(top[2]); expect(mapM(g, 0.6, 0.5)[0]).toBeGreaterThan(0.5); // near edge lower, not mirrored
    const up = sheetOf(p, file, standing(file, l, u, 'wall', 's', undefined, 0.06), foot, 0)!, foot2 = mapM(up, 0.5, 0.5 + 0.06 * (W / H)); near(foot2, [0.5, 0.9], 0.006); expect(Math.abs(mapM(up, 0.4, 0.5)[2] - mapM(up, 0.6, 0.5)[2])).toBeLessThan(0.01);
  });
  it('follows the footage when that is moved, turned, cropped or mirrored', () => {
    const { p, foot } = made({ x: 0.1, y: -0.05, scale: 0.7, rotation: 20, flipH: true, crop: { l: 0.1, t: 0, r: 0.2, b: 0.1 } }), m = laid(p, foot, W, H, 0); near(mulM(m, undoM(m)!), [1, 0, 0, 0, 1, 0, 0, 0, 1], 1e-9);
    const l = lookAt(p, file, foot, 0.5, 0.55, 0.45)!, s = standing(file, l, found(file, l), 'free', 's'); near(mapM(sheetOf(p, file, s, foot, 0.5)!, 0.5, 0.5), [0.55, 0.45]);
    const c = inClip(sheetOf(p, file, s, foot, 0.5)!); near(mapM(c, 0, 0), [0.1, -0.1], 0.01);
  });
  it('moves along its surface with the finger, and nearer or farther on the line of sight', () => {
    const { p, foot } = made(), l = lookAt(p, file, foot, 1, 0.4, 0.4)!, s = standing(file, l, found(file, l), 'wall', 's'), to = lookAt(p, file, foot, 1, 0.7, 0.3)!, at = along(file, s, to)!; expect(Math.abs(at[2] - 4)).toBeLessThan(0.03);
    near(mapM(sheetOf(p, file, { ...s, at }, foot, 1)!, 0.5, 0.5), [0.7, 0.3]); const far = farOf(file, s, l), q = putFar(file, s, l, far - 1); near(q, [(s.at[0] + eyeX(30)) / 2, s.at[1] / 2, 2], 0.03); near(mapM(sheetOf(p, file, { ...s, at: q }, foot, 1)!, 0.5, 0.5), [0.4, 0.4], 0.006);
  });
  it('is not seen where places no longer belong together', () => {
    const { p, foot } = made(), f: SceneFile = { ...file, shots: [{ ...shot, whole: [[0, 0.8], [1.1, 1.96]] }] }, l = lookAt(p, f, foot, 0.5, 0.4, 0.4)!, s = standing(f, l, found(f, l), 'wall', 's'); expect(!!sheetOf(p, f, s, foot, 0.7)).toBe(true); expect(sheetOf(p, f, s, foot, 0.95)).toBeNull(); expect(sheetOf(p, f, s, foot, 1.5)).toBeNull();
  });
  it('is seen only with its own footage, and both halves of a split clip carry it', () => {
    const { p, foot } = made(); expect(footOf(p, 's', 1)?.id).toBe(foot.id); expect(footOf(p, 'other', 1)).toBeNull(); expect(footOf(p, 's', 2.5)).toBeNull(); split(p, foot.id, 1); expect(footOf(p, 's', 0.5)!.id).not.toBe(footOf(p, 's', 1.5)!.id);
  });
});

describe('X, Y and Z', () => {
  const put = () => { const { p, foot } = made(), l = lookAt(p, file, foot, 0, 0.5, 0.4)!; return { p, foot, s: standing(file, l, found(file, l), 'wall', 's') }; }, mid = (p: Project, foot: Clip, s: typeof put extends () => { s: infer S } ? S : never, m?: [number, number]) => mapM(sheetOf(p, file, s, foot, 0, 0, m)!, ...(m ?? [0.5, 0.5]) as [number, number]);
  it('move a thing right, up and nearer, and back to where it was', () => {
    const { p, foot, s } = put(), at = mid(p, foot, s), q = structuredClone(s); expect(movedBy(file, q)!.by.every((v) => Math.abs(v) < 1e-9)).toBe(true);
    moveTo(file, q, 0, 0.3); expect(mid(p, foot, q)[0]).toBeGreaterThan(at[0] + 0.1); expect(mid(p, foot, q)[1]).toBeCloseTo(at[1], 2); moveTo(file, q, 1, 0.3); expect(mid(p, foot, q)[1]).toBeLessThan(at[1] - 0.05); const far = mid(p, foot, q)[2]; moveTo(file, q, 2, 0.4); expect(mid(p, foot, q)[2]).toBeLessThan(far); expect(movedBy(file, q)!.by.map((v) => +v.toFixed(6))).toEqual([0.3, 0.3, 0.4]);
    for (const k of [0, 1, 2] as const) moveTo(file, q, k, 0); near(q.at, s.at, 1e-9); moveTo(file, q, 2, movedBy(file, q)!.near); expect(sheetOf(p, file, q, foot, 0)).not.toBeNull(); // as near as the slider lets it come, it is still before the viewer
  });
  it('tilt and lift something on a surface about its own middle; without them nothing is different from before', () => {
    const { p, foot, s } = put(), m: [number, number] = [0.7, 0.42]; expect(standOf(s, W / H, m).at).toBe(s.at); near(sheetOf(p, file, s, foot, 0, 0, m)!, sheetOf(p, file, s, foot, 0, 0)!, 1e-12);
    const a = mid(p, foot, s, m), b = mid(p, foot, { ...s, tip: [40, -30] }, m), c = mid(p, foot, { ...s, lift: 0.3 }, m); near(b, a, 1e-9); expect(c[2]).toBeLessThan(a[2]);
  });
});

describe('what is in front', () => {
  const T = (o: Partial<Clip> = {}) => newClip('text', { start: 0, dur: 2, ...o }), set = () => { const { p, foot } = made(), over = newClip('image', { solid: '#ff0000', start: 0, dur: 2 }), a = T(), b = T(); p.tracks.push({ id: 'o', kind: 'overlay', muted: false, hidden: false, locked: false, clips: [over] }, { id: 'x', kind: 'text', muted: false, hidden: false, locked: false, clips: [a] }, { id: 'y', kind: 'text', muted: false, hidden: false, locked: false, clips: [b] }); normalize(p); const say = () => layersWith(p, foot).map((l) => (l.clip === over ? 'over' : l.clip === a ? 'a' : l.clip === b ? 'b' : 'video')).join(' '); return { p, foot, over, a, b, say, move: (f: () => boolean) => { const r = f(); normalize(p); return r; } }; };
  it('any layer goes over or under any other, and stays there', () => {
    const { p, over, a, b, say, move } = set(); expect(say()).toBe('b a over video'); expect(move(() => restack(p, a.id, 'down'))).toBe(true); expect(say()).toBe('b over a video'); expect(move(() => restack(p, a.id, 'down'))).toBe(false); expect(move(() => restack(p, over.id, 'top'))).toBe(true); expect(say()).toBe('over b a video');
    const id = (c: Clip) => p.tracks.find((t) => t.clips.includes(c))!.id; expect(move(() => stack(p, b.id, id(a), false))).toBe(true); expect(say()).toBe('over a b video'); move(() => stack(p, over.id, p.tracks.find((t) => t.kind === 'main')!.id, true)); expect(say()).toBe('a b over video'); expect(stack(p, a.id, p.tracks.find((t) => t.kind === 'main')!.id, false)).toBe(false);
  });
  it('one of several clips on a track moves alone', () => {
    const { p, over, a, say, move } = set(), later = T({ start: 2, dur: 1 }); p.tracks.find((t) => t.clips.includes(a))!.clips.push(later); move(() => restack(p, a.id, 'bottom')); expect(say()).toBe('b over a video'); expect(p.tracks.find((t) => t.clips.includes(later))!.clips).toEqual([later]); void over;
  });
  it('a surface and what lies on it go together', () => {
    const { p, foot, over, move } = set(), l = lookAt(p, file, foot, 0, 0.5, 0.4)!, s = newSurface(p, standing(file, l, found(file, l), 'wall', 's'), 0.5, 0.3), w = T({ space: { ...s.space! } }); s.dur = 2; placeOn(p, s); placeOn(p, w); normalize(p); const at = (c: Clip) => layersWith(p, foot).findIndex((q) => q.clip === c); expect(at(w)).toBeLessThan(at(s));
    move(() => restack(p, s.id, 'top')); expect(at(w)).toBeLessThan(at(s)); expect(at(s)).toBeLessThan(at(over)); move(() => restack(p, w.id, 'bottom')); expect(at(w)).toBeLessThan(at(s)); expect(at(w)).toBeGreaterThan(at(over)); w.space = { ...w.space!, lift: 0.2, tip: [10, 0] }; shareSheet(p, s); expect(w.space).toMatchObject({ lift: 0.2, tip: [10, 0] });
  });
});

describe('small slips', () => {
  const q = solvedOf(shot), at = [0.4, 0.2, 4], seen = (slip: (i: number) => [number, number], sure = 1) => Array.from({ length: N }, (_, i) => { const p = seenAt(q, i, at)!, d = slip(i); return { i, u: p[0] + d[0], v: p[1] + d[1], sure }; }).filter((z) => z.i !== 10);
  it('are taken out when slow and small, and the thing moves by them', () => {
    const h = holdFrom(q, at, seen((i) => [(i - 10) * 0.0004, 0]), shot.t, 10); expect(slipAt(h, shot.t[50])[0]).toBeCloseTo(0.016, 2); expect(Math.abs(slipAt(h, shot.t[10])[0])).toBeLessThan(0.001);
    const { p, foot } = made(), s = { scene: 's', shot: 0, t: 0.3, at: [0.4, 0.2, 4] as [number, number, number], turn: [0, 0, 0, 1] as [number, number, number, number], size: 1, stand: 'free' as const }, a = mapM(sheetOf(p, file, s, foot, 1.8)!, 0.5, 0.5), b = mapM(sheetOf(p, file, { ...s, hold: h }, foot, 1.8)!, 0.5, 0.5); expect(b[0] - a[0]).toBeCloseTo((slipAt(h, 1.8)[0] * L) / W, 4);
  });
  it('of a wide surface make it grow and turn as well, and one spot that went astray changes nothing', () => {
    const spread = [[0, 0], [0.12, 0.02], [-0.1, 0.05], [0.03, 0.11], [-0.04, -0.09], [0.09, -0.08]].map(([x, y]) => [at[0] + x * 8, at[1] + y * 8, at[2]]), k = (i: number) => (i - 10) / 60, spots = spread.map((p3, n) => ({ at: p3, l: Array.from({ length: N }, (_, i) => { const p = seenAt(q, i, p3)!, c = seenAt(q, i, at)!, a = 0.08 * k(i), b = 0.04 * k(i), u = p[0] - c[0], v = p[1] - c[1]; return { i, u: p[0] + a * u - b * v + 0.004 * k(i) + (n === 5 ? 0.0004 * (i - 10) : 0), v: p[1] + b * u + a * v, sure: 1 }; }).filter((z) => z.i !== 10) }));
    const h = holdOf(q, spots, shot.t, 10, at), { p, foot } = made(), s = { scene: 's', shot: 0, t: 0.3, at: [0.4, 0.2, 4] as [number, number, number], turn: [0, 0, 0, 1] as [number, number, number, number], size: 1, stand: 'free' as const }, T = shot.t[55], a = sheetOf(p, file, s, foot, T)!, b = sheetOf(p, file, { ...s, ...h }, foot, T)!, wide = (m: number[]) => { const l = mapM(m, 0.4, 0.5), r = mapM(m, 0.6, 0.5); return [(r[0] - l[0]) * W, (r[1] - l[1]) * H]; }, [x0, y0] = wide(a), [x1, y1] = wide(b);
    expect(Math.hypot(x1, y1) / Math.hypot(x0, y0)).toBeCloseTo(Math.hypot(1.06, 0.03), 1); expect(Math.atan2(y1, x1) - Math.atan2(y0, x0)).toBeCloseTo(0.0283, 2); expect((mapM(b, 0.5, 0.5)[0] - mapM(a, 0.5, 0.5)[0]) * W / L).toBeCloseTo(0.003, 2);
  });
  it('are left alone when there are none, when they leap, and when nobody is sure', () => { expect(holdFrom(q, at, seen(() => [0, 0]), shot.t, 10)).toEqual([]); expect(holdFrom(q, at, seen((i) => (i > 10 ? [0.03, 0] : [0, 0])), shot.t, 10).every((v, k) => k % 3 === 0 || Math.abs(v) < 0.002)).toBe(true); expect(holdFrom(q, at, seen((i) => [i * 0.0004, 0], 0.1), shot.t, 10)).toEqual([]); });
});

describe('what is kept of a scene', () => {
  const trails = (from: number, n: number, seed: number) => { let q = seed; const rnd = () => (q = (q * 48271) % 2147483647) / 2147483647; return spots.filter((_, i) => i % 2 === 0).map((p) => { const xy: number[] = []; for (let i = 0; i < n; i++) xy.push(((F * (p[0] - eyeX(i))) / p[2]) * 854 + 240 - 0.5 + (rnd() - 0.5) * 0.3, ((F * p[1]) / p[2]) * 854 + 427 - 0.5 + (rnd() - 0.5) * 0.3); return { from, xy }; }); };
  it('is split at cuts, opens again and still knows its places', { timeout: 30000 }, () => {
    const T = { w: 480, h: 854, n: 95, cuts: [50], list: [...trails(0, 50, 3), ...trails(50, 45, 5)] }, t = Array.from({ length: 95 }, (_, i) => i / 30), f = readScene(JSON.stringify(fileOf(T, t, W, H, 0, 95 / 30, (part) => solve(part, {})))); expect(f.shots.map((s) => s.t.length)).toEqual([50, 45]); expect(partOf(T, 50, 95).list.every((q) => q.from === 0)).toBe(true);
    expect(JSON.stringify(f).length).toBeLessThan(60000); const { p, foot } = made({ dur: 3.1, span: 3.1 }), early = lookAt(p, f, foot, 0.5, 0.5, 0.4)!, late = lookAt(p, f, foot, 2, 0.5, 0.4)!; expect([early.shot, late.shot]).toEqual([0, 1]);
    const s = standing(f, early, found(f, early), 'wall', 's'); expect(sheetOf(p, f, s, foot, 2)).toBeNull(); const q = solvedOf(f.shots[0]), a = seenAt(q, 15, s.at)!, b = mapM(sheetOf(p, f, s, foot, 0.5 + 1e-4)!, 0.5, 0.5); near([0.5 + (a[0] * L) / W, 0.5 + a[1]], [b[0], b[1]], 0.002);
    expect(f.shots[0].up[1]).toBeLessThan(-0.97);
  });
});
