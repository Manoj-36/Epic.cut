import { describe, expect, it } from 'vitest';
import { type Asset, clipEnd, mainTrack, newClip, newProject, sourceTime } from '../src/core/model.ts';
import * as ops from '../src/core/ops.ts';
import { FONTS, SHAPES, STICKERS, TEXT_PRESETS } from '../src/core/catalog.ts';
import { MUSIC, SOUNDS, finish, wav } from '../src/core/sounds.ts';
import { beatsOf, silenceIn, speechRuns, timelineOf } from '../src/ui/panels/inspect/timing.ts';
import { addCaps, capsOf, mergeCap, setEdge, splitCap, srtOf, styleCaps } from '../src/ui/panels/inspect/captions.ts';

const voice = (on: [number, number][], secs: number, noise = 4) => Uint8Array.from({ length: secs * 50 }, (_, i) => (on.some(([a, b]) => i / 50 >= a && i / 50 < b) ? 120 + ((i * 37) % 60) : noise));

describe('time on the timeline', () => {
  it('undoes sourceTime at any speed', () => {
    for (const o of [{}, { speed: 2, dur: 5 }, { reverse: true }] as const) { const c = newClip('video', { start: 3, in: 1, span: 10, dur: 10, ...o }); for (const t of [3.1, 4, 6.5]) expect(timelineOf(c, sourceTime(c, t))).toBeCloseTo(t, 3); }
  });
  it('undoes a speed curve, forwards and backwards', () => {
    const p = newProject(), a: Asset = { id: 'a', kind: 'video', name: 'a', size: 1, duration: 10, width: 9, height: 16, rotation: 0, fps: 30, hasAudio: true, codec: '' }, id = ops.addAsset(p, a, 0);
    ops.setSpeed(p, id, 1, [[0, 1], [0.5, 4], [1, 0.5]]);
    const c = mainTrack(p).clips[0];
    for (const r of [false, true]) { c.reverse = r; for (const t of [0.3, 1.7, 3]) expect(timelineOf(c, sourceTime(c, t))).toBeCloseTo(t, 2); }
  });
  it('leaves out beats that the clip does not play', () => {
    const c = newClip('audio', { start: 10, in: 2, span: 2, dur: 2 });
    expect(beatsOf(c, [1, 2.5, 3, 5])).toEqual([10.5, 11]);
  });
});

describe('listening', () => {
  it('finds speech and ignores background noise', () => {
    const r = speechRuns(voice([[0.5, 2], [3, 4.2]], 6, 14), 0, 6);
    expect(r.length).toBe(2);
    expect(Math.abs(r[0][0] - 0.5)).toBeLessThan(0.15); expect(Math.abs(r[1][1] - 4.2)).toBeLessThan(0.2);
  });
  it('breaks a long stretch at its quietest moment', () => {
    const v = voice([[0, 5]], 5); for (let i = 118; i < 126; i++) v[i] = 50;
    const r = speechRuns(v, 0, 5);
    expect(r.length).toBe(2); expect(Math.abs(r[0][1] - 2.45)).toBeLessThan(0.3);
    for (const [a, b] of r) expect(b - a).toBeLessThan(3.5);
  });
  it('finds nothing in silence', () => expect(speechRuns(new Uint8Array(500), 0, 10)).toEqual([]));
  it('says what removing silence would do and changes nothing', () => {
    const p = newProject(), c = newClip('audio', { assetId: 'a', span: 6, dur: 6 }); ops.place(p, c);
    const r = silenceIn(p, c.id, voice([[0.5, 2], [3, 4.2]], 6), 0.05, 0.35);
    expect(r.parts).toBe(2); expect(r.saved).toBeGreaterThan(2.5); expect(p.tracks.at(-1)!.clips.length).toBe(1);
  });
});

describe('captions', () => {
  const three = () => { const p = newProject(); addCaps(p, [{ start: 0, end: 2, text: 'one two' }, { start: 2, end: 4, text: 'three' }, { start: 6, end: 8, text: 'four' }]); return p; };
  it('keeps one track with no overlaps', () => {
    const p = three(); addCaps(p, [{ start: 3, end: 7, text: 'late' }, { start: 0.5, end: 1, text: 'covered' }]);
    const cs = capsOf(p); expect(p.tracks.filter((t) => t.kind === 'text').length).toBe(1);
    expect(cs.map((c) => c.text!.text)).toEqual(['one two', 'three', 'late', 'four']);
    for (let i = 1; i < cs.length; i++) expect(cs[i].start).toBeGreaterThanOrEqual(clipEnd(cs[i - 1]) - 1e-6);
  });
  it('splits at the cursor and joins again', () => {
    const p = three(), id = capsOf(p)[0].id; splitCap(p, id, 3);
    expect(capsOf(p).slice(0, 2).map((c) => c.text!.text)).toEqual(['one', 'two']); expect(clipEnd(capsOf(p)[1])).toBeCloseTo(2);
    mergeCap(p, id); expect(capsOf(p)[0].text!.text).toBe('one two'); expect(capsOf(p)[0].dur).toBeCloseTo(2);
  });
  it('holds edges between neighbours', () => {
    const p = three(), id = capsOf(p)[1].id; setEdge(p, id, 'end', 9); expect(clipEnd(capsOf(p)[1])).toBeCloseTo(6); setEdge(p, id, 'start', 0); expect(capsOf(p)[1].start).toBeCloseTo(2);
  });
  it('leaves other text alone when styling and saving', () => {
    const p = three(); ops.place(p, newClip('text', { start: 0, dur: 1, text: { ...TEXT_PRESETS[0].style, text: 'title' } as never }));
    styleCaps(p, 'c-pop'); expect(capsOf(p).every((c) => c.animLoop === 'wordpop')).toBe(true);
    expect(ops.parseSrt(srtOf(p)).map((l) => l.text)).toEqual(['one two', 'three', 'four']);
  });
});

describe('libraries', () => {
  const unique = (xs: string[]) => expect(new Set(xs).size).toBe(xs.length);
  it('has enough of everything, with no repeats', () => {
    unique(TEXT_PRESETS.map((x) => x.id)); unique([...MUSIC, ...SOUNDS].map((x) => x.id)); unique([...MUSIC, ...SOUNDS].map((x) => x.name)); unique(SHAPES.map((x) => x.id)); unique(STICKERS.flatMap((g) => g.items.map(([e]) => e)));
    expect(TEXT_PRESETS.length).toBeGreaterThanOrEqual(30); expect(MUSIC.length).toBeGreaterThanOrEqual(8); expect(SOUNDS.length).toBeGreaterThanOrEqual(30);
    for (const m of MUSIC) { expect(m.dur).toBeGreaterThan(20); expect(m.dur).toBeLessThan(40); }
  });
  it('only uses fonts the app ships', () => { const f = new Set(FONTS.map((x) => x.id)); for (const p of TEXT_PRESETS) expect(f.has(p.style.font!)).toBe(true); });
});

describe('finishing a sound', () => {
  it('folds the tail of a loop onto its start and never clips', async () => {
    const n = 48000, l = new Float32Array(n + 4800).map((_, i) => Math.sin(i * 0.05) * (i < n ? 1 : 0.5)), o = finish(l, l, n, true);
    expect(o.l.length).toBe(n); let pk = 0; for (const v of o.l) pk = Math.max(pk, Math.abs(v)); expect(pk).toBeLessThan(0.95); expect(pk).toBeGreaterThan(0.1);
    const d = new DataView(await wav(o).arrayBuffer()); expect(d.byteLength).toBe(44 + n * 4); expect(d.getUint32(24, true)).toBe(48000);
  });
});
