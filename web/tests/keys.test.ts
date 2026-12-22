import { describe, expect, it } from 'vitest';
import { DEFAULT_TEXT, type Asset, type Clip, type Key, type KfProp, type Project, KF_PROPS, baseOf, clipEnd, cutKeys, findClip, hasProp, keyed, live, newClip, newProject, sourceTime } from '../src/core/model.ts';
import { EASES, type EaseId, type Handles, mirrorOf, shape } from '../src/core/ease.ts';
import * as K from '../src/core/keys.ts';
import * as ops from '../src/core/ops.ts';
import { SPEED_CURVES } from '../src/core/catalog.ts';
import { pasteLook } from '../src/core/look.ts';
import { cleanKeys } from '../src/core/carry.ts';
import { applyTemplate, templateOf } from '../src/core/template.ts';

const rng = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
const all: { e: EaseId; b?: Handles }[] = [...EASES.map((x) => ({ e: x.id })), { e: 'curve', b: [0.1, 1.8, 0.7, -0.6] }];
const asset: Asset = { id: 'a', kind: 'video', name: 'a.mp4', size: 1, duration: 20, width: 1920, height: 1080, rotation: 0, fps: 30, hasAudio: true, codec: 'avc' };
const setup = (o: Partial<Clip> = {}) => { const p: Project = newProject('T', '16:9'), id = ops.addAsset(p, asset, 0), c = findClip(p, id)!.clip; Object.assign(c, { in: 2, span: 10, dur: 10, ...o }); ops.normalize(p); return { p, c, id }; };
const keysFor = (r: () => number, dur: number, n = 5): Key[] => { const ts = Array.from({ length: n }, () => r() * dur).sort((a, b) => a - b).filter((t, i, l) => !i || t - l[i - 1] > 0.05); return ts.map((t) => ({ t, v: r() * 0.8 - 0.4, ...structuredClone(all[Math.floor(r() * all.length)]) })); };
const at = (p: Project, id: string) => findClip(p, id)!.clip;
const track = (p: Project, prop: KfProp, n = 200) => { const cs = p.tracks[0].clips, end = clipEnd(cs[cs.length - 1]); return Array.from({ length: n }, (_, i) => { const t = (end * (i + 0.5)) / n, c = cs.find((q) => t < clipEnd(q))!; return keyed(c, prop, t - c.start); }); };
const off = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

describe('shapes of movement', () => {
  it('start at 0 and end at 1', () => { for (const { e, b } of all) { expect(shape(e, 0, b), e).toBeCloseTo(0, 5); expect(shape(e, 1, b), e).toBeCloseTo(1, 5); for (let x = 0; x < 1; x += 0.01) expect(Number.isFinite(shape(e, x, b))).toBe(true); } });
  it('have no jumps but where one is meant', () => { for (const { e, b } of all) if (e !== 'hold') for (let x = 0; x < 1; x += 0.001) expect(Math.abs(shape(e, x + 0.001, b) - shape(e, x, b)), `${e} ${x}`).toBeLessThan(0.03); });
  it('mirror exactly', () => { for (const { e, b } of all) { const m = mirrorOf(e, b); if (m) for (let x = 0; x <= 1; x += 0.05) expect(shape(m.e, x, m.b), e).toBeCloseTo(1 - shape(e, 1 - x, b), 4); } });
});

describe('keys', () => {
  it('every property can be read, set and moved', () => {
    const c = newClip('video', { text: { ...DEFAULT_TEXT, gradient: '#00ff00', bgOn: true }, chroma: { on: true, color: '#00ff00', similarity: 0.3, smooth: 0.1 } });
    for (const p of KF_PROPS) { const v = baseOf(c, p); expect(Number.isFinite(v), p).toBe(true); const q = structuredClone(c); K.setKey(q, p, 0, v); K.setKey(q, p, 2, v / 2 + 0.1); if (!/color|bg|gradient/i.test(p)) expect(keyed(q, p, 1)).not.toBeCloseTo(v, 5); expect(live(q, 1)).toBeTruthy(); expect(c.kf).toEqual({}); }
  });
  it('colours mix channel by channel', () => {
    const c = newClip('text', { text: { ...DEFAULT_TEXT, color: '#ff000000' } }); c.kf['text.color'] = [{ t: 0, v: 0xff0000, e: 'linear' }, { t: 2, v: 0x0000ff, e: 'linear' }];
    expect(live(c, 1).text!.color).toBe('#80008000'); expect(c.text!.color).toBe('#ff000000'); expect(live(c, 5).text!.color).toBe('#0000ff00');
  });
  it('limits hold when a shape goes too far', () => { const c = newClip('video'); c.kf.opacity = [{ t: 0, v: 0, e: 'elasticOut' }, { t: 1, v: 1, e: 'backIn' }, { t: 2, v: 0, e: 'ease' }]; for (let t = 0; t < 2; t += 0.01) { const v = keyed(c, 'opacity', t); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); } });
  it('cuts leave both sides moving as before, again and again', () => {
    const r = rng(3);
    for (let n = 0; n < 300; n++) {
      const c = newClip('video', { dur: 10 }); c.kf.x = keysFor(r, 10);
      const was = structuredClone(c), a = r() * 9 + 0.5, [l, rest] = cutKeys(c.kf.x, a), b = r() * (9.9 - a), [m, e] = cutKeys(rest, b);
      const part = (ks: Key[], t: number) => keyed({ ...c, kf: { x: ks } }, 'x', t);
      for (let t = 0.013; t < 10; t += 0.137) { if (Math.abs(t - a) < 1e-3 || Math.abs(t - a - b) < 1e-3) continue; expect(t < a ? part(l, t) : t < a + b ? part(m, t - a) : part(e, t - a - b)).toBeCloseTo(keyed(was, 'x', t), 5); }
    }
  });
  it('a key set without a change changes nothing, and taking it out again neither', () => {
    const r = rng(9);
    for (let n = 0; n < 200; n++) { const c = newClip('video', { dur: 10 }); c.kf.y = keysFor(r, 10); const was = structuredClone(c), t = r() * 10; if (K.keyOf(c, 'y', t)) continue; K.setKey(c, 'y', t, keyed(c, 'y', t)); for (let q = 0.01; q < 10; q += 0.17) expect(keyed(c, 'y', q)).toBeCloseTo(keyed(was, 'y', q), 5); K.dropKey(c, 'y', t); if (t > was.kf.y![0].t && t < was.kf.y!.at(-1)!.t) expect(c.kf.y).toEqual(was.kf.y); }
  });
  it('move, collide, copy and paste', () => {
    const c = newClip('video', { dur: 4 }); c.kf.x = [0, 1, 2, 3].map((t) => ({ t, v: t, e: 'ease' })); c.kf.scale = [{ t: 1, v: 1, e: 'spring' }];
    const base = structuredClone(c), picks = K.picksAt(c, 1); expect(picks.length).toBe(2);
    expect(K.shiftKeys(c, picks, 1)).toBe(1); expect(c.kf.x!.map((k) => k.v)).toEqual([0, 1, 3]); expect(c.kf.scale![0].t).toBe(2);
    const d = structuredClone(base); expect(K.shiftKeys(d, K.picksAt(d, 3), 5)).toBe(1); expect(d.kf.x!.at(-1)!.t).toBe(4); expect(K.shiftKeys(d, K.picksAt(d, 0), -5) + 0).toBe(0);
    const kept = K.copyKeys(base, K.allPicks(base))!, to = newClip('image', { dur: 3 }); expect(K.pasteKeys(to, kept, 1.5).length).toBe(3); expect(to.kf.x!.map((k) => k.t)).toEqual([1.5, 2.5]); expect(to.kf.scale![0].e).toBe('spring');
    const snd = newClip('audio', { dur: 9 }); expect(K.pasteKeys(snd, kept, 0)).toEqual([]);
    K.easeKeys(base, K.allPicks(base, 'x'), 'curve', [0, 1, 0, 1]); expect(base.kf.x![1].b).toEqual([0, 1, 0, 1]); K.deleteKeys(base, K.allPicks(base)); expect(base.kf).toEqual({}); expect(base.x).toBe(3 * 0 + base.x);
  });
  it('set themselves when asked to', () => { const c = newClip('video'); K.setProp(c, 'x', 0.3, 1); expect(c.kf.x).toBeUndefined(); K.auto.on = true; K.setProp(c, 'x', 0.4, 1); K.setProp(c, 'maskX', 0.4, 1); K.auto.on = false; expect(c.kf.x!.length).toBe(1); expect(c.kf.maskX).toBeUndefined(); expect(hasProp(c, 'maskX')).toBe(false); });
});

describe('keys stay with their picture', () => {
  const curves = SPEED_CURVES.map((s) => s.pts);
  it('through splits, wherever they fall', () => {
    const r = rng(21);
    for (let n = 0; n < 120; n++) {
      const { p, c, id } = setup({ reverse: r() < 0.3 }); if (r() < 0.5) ops.setSpeed(p, id, 1, curves[n % curves.length]); else ops.setSpeed(p, id, 0.5 + r() * 3);
      const k = at(p, id); k.kf.x = keysFor(r, k.dur); const was = track(p, 'x'); for (let q = 0; q < 3; q++) { const cs = p.tracks[0].clips, x = cs[Math.floor(r() * cs.length)]; ops.split(p, x.id, x.start + r() * x.dur); } ops.normalize(p);
      expect(off(track(p, 'x'), was)).toBeLessThan(0.02); void c;
    }
  });
  it('through changes of speed and direction', () => {
    const r = rng(5);
    for (let n = 0; n < 200; n++) {
      const { p, id } = setup({ reverse: r() < 0.5 }); const c0 = at(p, id); c0.kf.x = keysFor(r, 10);
      const spots = c0.kf.x.map((k) => [sourceTime(c0, c0.start + k.t), k.v]);
      for (let q = 0; q < 4; q++) { const w = r(); if (w < 0.4) ops.setSpeed(p, id, 1, curves[Math.floor(r() * curves.length)]); else if (w < 0.7) ops.setSpeed(p, id, 0.3 + r() * 4); else ops.reverse(p, id); }
      const c = at(p, id), now = c.kf.x!.map((k) => [sourceTime(c, c.start + k.t), k.v]); if (c.reverse !== c0.reverse) now.reverse(); now.sort((a, b) => a[0] - b[0]); spots.sort((a, b) => a[0] - b[0]);
      now.forEach(([s, v], i) => { expect(s).toBeCloseTo(spots[i][0], 2); expect(v).toBe(spots[i][1]); });
    }
  });
  it('turned round, the whole movement runs backwards; twice, all is as before', () => {
    const r = rng(8);
    for (let n = 0; n < 200; n++) { const { p, id } = setup(), c = at(p, id); c.kf.x = keysFor(r, 10); const was = structuredClone(c); ops.reverse(p, id); const b = at(p, id); for (let t = 0.0131; t < 10; t += 0.171) expect(keyed(b, 'x', 10 - t)).toBeCloseTo(keyed(was, 'x', t), 4); ops.reverse(p, id); const z = at(p, id); for (let t = 0.0131; t < 10; t += 0.171) expect(keyed(z, 'x', t)).toBeCloseTo(keyed(was, 'x', t), 4); }
  });
  it('through trims at either end', () => {
    for (const curve of [null, ...curves]) for (const edge of ['l', 'r'] as const) {
      const { p, id } = setup(); if (curve) ops.setSpeed(p, id, 1, curve); const c = at(p, id); c.kf.x = [1, 3, 5, 7].map((q) => ({ t: (c.dur * q) / 10, v: q, e: 'linear' }));
      const spots = c.kf.x.map((k) => sourceTime(c, c.start + k.t)); ops.trim(p, id, edge, edge === 'l' ? c.dur * 0.2 : -c.dur * 0.2); const n = at(p, id);
      for (const k of n.kf.x!) if (k.v % 1 === 0 && k.t > 0.01 && k.t < n.dur) expect(sourceTime(n, n.start + k.t), `${edge} ${!!curve}`).toBeCloseTo(spots[[1, 3, 5, 7].indexOf(k.v)], 1);
      expect(n.kf.x!.every((k) => k.t > -1e-6)).toBe(true);
    }
  });
  it('when silences go and when a frame is frozen', () => {
    const { p, id } = setup({ in: 0 }); at(p, id).kf.scale = [{ t: 0, v: 1, e: 'ease' }, { t: 10, v: 3, e: 'ease' }]; const was = structuredClone(at(p, id));
    const peaks = Uint8Array.from({ length: 1000 }, (_, i) => (i % 200 < 100 ? 200 : 0)); expect(ops.removeSilence(p, id, peaks, 50)).toBeGreaterThan(1);
    for (const c of p.tracks[0].clips) expect(keyed(c, 'scale', 0.4)).toBeCloseTo(keyed(was, 'scale', c.in + 0.4), 5);
    const q = setup({ in: 0 }); at(q.p, q.id).kf.x = [{ t: 0, v: 0, e: 'linear' }, { t: 10, v: 1, e: 'linear' }]; const s = ops.freeze(q.p, q.id, 4, 4)!; expect(at(q.p, s).x).toBeCloseTo(0.4); expect(at(q.p, s).kf).toEqual({});
  });
});

describe('keys travel', () => {
  it('with a copied look', () => { const a = newClip('text', { text: { ...DEFAULT_TEXT }, motion: 0.5 }), b = newClip('text', { text: { ...DEFAULT_TEXT, text: 'b' }, dur: 1 }); a.kf['text.size'] = [{ t: 0, v: 40, e: 'spring' }, { t: 2, v: 90, e: 'ease' }]; a.kf.x = [{ t: 0, v: 1, e: 'back' }]; pasteLook(a, b, ['text', 'motion']); expect(keyed(b, 'text.size', 0.5)).toBeCloseTo(keyed(a, 'text.size', 0.5)); expect(b.kf.x).toBeUndefined(); expect(b.motion).toBe(0.5); });
  it('with a template, with nothing in them that does not belong', () => {
    const { p, id } = setup(), c = at(p, id); c.motion = 0.8; c.kf = { x: [{ t: 0, v: 0, e: 'curve', b: [0.2, 1.5, 0.4, 1] }, { t: 5, v: 1, e: 'backOut', part: [0, 0.5], of: [1, 2] }], 'adjust.exposure': [{ t: 0, v: 0.2, e: 'ease' }] };
    const t = JSON.parse(JSON.stringify(templateOf(p, 'T', 't'))), q = newProject('Q', '16:9'); applyTemplate(q, t, [asset]); const d = q.tracks[0].clips[0]; expect(d.kf).toEqual(c.kf); expect(d.motion).toBe(0.8);
    expect(cleanKeys({ x: [{ t: 0, v: 1, e: 'nonsense', b: [9, 'a'], part: 'x', of: [1], more: 1 }], 'text.color': [{ t: 0, v: 0xffffff, e: 'linear' }], nothing: [{ t: 0, v: 0, e: 'linear' }], y: [{ t: 3, v: 0, e: 'linear' }, { t: 1, v: 5, e: 'linear' }] } as never)).toEqual({ x: [{ t: 0, v: 1, e: 'ease' }], 'text.color': [{ t: 0, v: 0xffffff, e: 'linear' }], y: [{ t: 1, v: 5, e: 'linear' }, { t: 3, v: 0, e: 'linear' }] });
  });
});
