import { describe, expect, it } from 'vitest';
import { type Asset, clipEnd, mainTrack, newProject, projectDuration, sourceTime } from '../src/core/model.ts';
import { type Study, type Template, applyTemplate, placesOf, templateFrom } from '../src/core/template.ts';
import { PARTS, type Marks, type Need, type PartId, type Shot, bestPart, buildCopy, needsOf, only, partsOf, planOf, swap, toBeats, wholeShots } from '../src/core/copy.ts';
import { READY } from '../src/ui/panels/fx/builtin.ts';
// @ts-expect-error plain script without types
import { made, scoreMade } from './copy/score.mjs';

const need = (n: number, dur: number, o: Partial<Need> = {}): Need => ({ n, dur, use: dur, start: n, box: false, people: false, say: [], ...o });
const vid = (id: string, dur: number, marks?: Marks): Shot => ({ id, name: `${id}.mp4`, dur, ...(marks ? { marks } : {}) });
const asset = (id: string, duration: number, kind: Asset['kind'] = 'video'): Asset => ({ id, kind, name: id, size: 1, duration, width: 1080, height: 1920, rotation: 0, fps: 30, hasAudio: true, codec: 'avc' });
const shot = (dur: number, o: Partial<Study['shots'][0]> = {}): Study['shots'][0] => ({ dur, trans: '', transDur: 0, zoom: 1, dx: 0, dy: 0, shaky: false, still: false, flashes: 0, luma: 0.4, contrast: 0.2, sat: 0.2, warm: 0, tint: 0, ...o });
const study: Study = {
  duration: 6, width: 720, height: 1280, bpm: 0, beats: [], shots: [shot(2, { zoom: 1.2, still: true }), shot(2.5, { trans: 'whipL', transDur: 0.3, effect: 'duotone', ramp: 'rush' }), shot(1.5, { freeze: 0.5 })],
  layers: [{ ...shot(1), start: 0.5, box: { x: 0.5, y: 0.3, w: 0.4, h: 0.3 }, round: 0.1 }], notes: ['One transition was not quite like any of ours. The closest one was used.'],
  texts: [{ text: 'HELLO', start: 0.2, end: 1.5, x: 0.5, y: 0.5, w: 0.4, h: 0.1, rot: 0, style: { size: 100 }, animIn: 'pop', animInDur: 0.3, animOut: '', animOutDur: 0.3, animLoop: '', confidence: 0.7 }],
};
const t = templateFrom(study, 'x', 'id');

describe('filling the places', () => {
  it('goes in order and names what is left', () => {
    const p = planOf([need(1, 1), need(2, 2)], [vid('a', 9), vid('b', 9), vid('c', 9)]);
    expect(p.fills.map((f) => f.shot)).toEqual(['a', 'b']); expect(p.left).toEqual(['c']); expect(p.notes.join()).toMatch(/Left out for now: c\.mp4\. It stays in Media/);
  });
  it('uses shots again when there are too few, with another part, and never twice in a row', () => {
    const p = planOf([1, 2, 3, 4, 5].map((n) => need(n, 2)), [vid('a', 9), vid('b', 9)]);
    expect(p.fills.map((f) => f.shot)).toEqual(['a', 'b', 'a', 'b', 'a']); expect(p.notes[0]).toMatch(/5 places and 2 shots/);
    const a = p.fills.filter((f) => f.shot === 'a').map((f) => [f.from, f.from + f.use]).sort((x, y) => x[0] - y[0]); for (let i = 1; i < a.length; i++) expect(a[i][0]).toBeGreaterThanOrEqual(a[i - 1][1] - 0.02);
  });
  it('slows a short shot a little, then holds its last picture, and says both', () => {
    const p = planOf([need(1, 2), need(2, 2)], [vid('a', 1.8), vid('b', 1)]);
    expect(p.fills[0]).toMatchObject({ speed: 0.9, hold: 0 }); expect(p.fills[1].speed).toBe(0.8); expect(p.fills[1].hold).toBeCloseTo(0.75); expect(p.notes.join('\n')).toMatch(/Place 1: .*slower[\s\S]*Place 2: .*stands still at the end, up to 0\.75 s/);
  });
  it('keeps what the person chose, and swaps two places', () => {
    const n = [need(1, 1), need(2, 1), need(3, 1)], as = [vid('a', 9), vid('b', 9), vid('c', 9)], o = swap(planOf(n, as), { from: { 1: 5, 2: 4 } }, 1, 3), p = planOf(n, as, o);
    expect(p.fills.map((f) => f.shot)).toEqual(['c', 'b', 'a']); expect(p.fills[1].from).toBe(4); expect(planOf(n, as, { put: { 2: 'a' } }).fills.map((f) => f.shot)).toEqual(['b', 'a', 'c']);
    expect(planOf(n, as, { from: { 1: 99 } }).fills[0].from).toBe(8); expect(planOf(n, as, { put: { 1: 'gone' } }).fills[0].shot).toBe('a');
  });
  it('takes the sharp, calm part, with people when they are wanted', () => {
    const at = Array.from({ length: 20 }, (_, i) => i / 2), m: Marks = { t: at, sharp: at.map((x) => (x > 6 ? 1 : 0.2)), motion: at.map(() => 0.1), luma: at.map(() => 0.5), people: at.map((x) => (x < 3 ? 0.4 : 0)) };
    expect(bestPart(vid('a', 10, m), 2)).toBeGreaterThan(5.5); expect(bestPart(vid('a', 10, m), 2, [], true)).toBeLessThan(2.5); expect(bestPart(vid('a', 10), 2)).toBeCloseTo(2, 0); expect(bestPart(vid('a', 1), 2)).toBe(0);
  });
  it('manages with nothing at all, and with a photo', () => { expect(planOf([need(1, 1)], [])).toEqual({ fills: [], left: [], notes: [] }); expect(planOf([need(1, 9)], [vid('p', 0)]).fills[0]).toMatchObject({ hold: 0, speed: 1 }); });
});

describe('the breakdown', () => {
  it('says what is there and marks what is not sure', () => {
    const ps = partsOf(t, study), of = (id: PartId) => ps.find((p) => p.id === id)!; expect(ps.map((p) => p.id)).toEqual(PARTS);
    expect(of('cuts').lines[0]).toBe('3 shots in 6 s'); expect(of('trans').unsure.length).toBe(1); expect(of('texts').unsure).toEqual(['“HELLO”: The words may be wrong.']); expect(of('speed').count).toBeGreaterThan(1); expect(of('layers').lines[0]).toMatch(/1 picture/);
  });
  it('says about a place only what was seen', () => {
    const n = needsOf(t, study, [{ people: 0.4 }, null, { people: 0.01 }, { people: 0 }]); expect(n.length).toBe(4);
    expect(n[0].say).toEqual(['A photo or a quiet shot', 'a person, close']); const small = n.find((q) => q.box)!; expect(small.say).toEqual(['Shown small', 'no person in it']); expect(n.filter((q) => !q.box).map((q) => q.say.length)).toEqual([2, 1, 1]);
    expect(n[3].dur).toBeCloseTo(1); expect(needsOf(t).every((q) => q.box || !q.say.length)).toBe(true); // half a second of the last one stands still
  });
  it('leaves out each part that is not ticked, and nothing else', () => {
    const all = new Set(PARTS), less = (id: PartId) => only(t, new Set(PARTS.filter((x) => x !== id))); expect(only(t, all)).toEqual({ ...t, clipCount: 4 });
    expect(less('trans').slots.every((s) => !s.trans)).toBe(true); expect(less('trans').slots[1].effect).toBe('duotone'); expect(less('texts').texts).toBeUndefined(); expect(less('texts').layers!.length).toBe(1);
    expect(less('looks').slots[1].effect).toBe(''); expect(less('looks').slots[1].trans!.id).toBe('whipL'); expect(less('layers').layers).toBeUndefined(); expect(less('layers').clipCount).toBe(3);
    const s = less('speed'); expect(s.slots.every((q) => !q.curve && !q.freeze && !Object.keys(q.kf).length)).toBe(true); expect(s.slots.map((q) => q.dur)).toEqual(t.slots.map((q) => q.dur));
    expect(t.texts!.length).toBe(1); // the recipe itself stays whole, so a part can be ticked again
  });
  it('plays the shots whole without the cuts of the video', () => { const w = wholeShots(only(t, new Set<PartId>(['trans', 'texts'])), [vid('a', 4), vid('p', 0), vid('b', 7)]); expect(w.slots.map((s) => s.dur)).toEqual([4, 3, 7]); expect(w.clipCount).toBe(3); expect(w.slots[1].trans!.id).toBe('whipL'); });
});

describe('own music', () => {
  it('moves every cut to a beat, in order, and takes texts and layers along', () => {
    const beats = Array.from({ length: 30 }, (_, i) => 0.1 + i * 0.47), q = toBeats(t, beats, 128); let at = 0; const cuts = q.slots.slice(0, -1).map((s) => (at += s.dur));
    for (const c of cuts) expect(Math.min(...beats.map((b) => Math.abs(b - c)))).toBeLessThan(0.002); expect(q.texts![0].end).toBeLessThan(q.slots[0].dur); expect(q.layers![0].start).toBeGreaterThan(0.3); expect(toBeats(t, [1, 2])).toBe(t);
  });
  it('keeps the rhythm of an edit that sat on beats', () => { const b = READY[0]; const x: Template = { ...b, beats: Array.from({ length: 40 }, (_, i) => i * 0.5) }, q = toBeats(x, Array.from({ length: 60 }, (_, i) => i * 0.6), 100); expect(q.slots[0].dur / x.slots[0].dur).toBeCloseTo(1.2, 1); });
});

describe('the finished timeline', () => {
  const p = newProject(), as = [asset('a', 9), asset('b', 1.2), asset('c', 0, 'image')], song = asset('m', 90, 'audio'); p.assets.push(...as, song);
  const plan = planOf(needsOf(t, study), as.map((a) => ({ id: a.id, name: a.name, dur: a.duration })), { put: { 1: 'b' } }); buildCopy(p, t, plan, { sounds: [song], keep: true });
  it('holds the last picture without a gap, and never reads past the end of a file', () => {
    const cs = mainTrack(p).clips, first = cs.filter((c) => c.place?.n === 1); expect(first.length).toBe(2); expect(first[1].still).toBe(true); expect(clipEnd(first[1])).toBeCloseTo(2, 2); expect(first[1].in).toBeGreaterThan(1.1);
    for (const k of p.tracks) k.clips.forEach((c, i) => { if (i && k.kind === 'main') expect(c.start).toBeCloseTo(clipEnd(k.clips[i - 1]), 3); if (c.kind === 'video') for (const u of [0, 0.5, 1]) { const s = sourceTime(c, c.start + c.dur * u); expect(s).toBeGreaterThanOrEqual(-1e-3); expect(s).toBeLessThanOrEqual(as.find((a) => a.id === c.assetId)!.duration + 1e-3); } });
    expect(projectDuration(p)).toBeCloseTo(6, 1); expect(placesOf(p).every((r) => r.assetId)).toBe(true);
  });
  it('has the own sound to the end of the picture, and the sound of the shots when asked', () => { const k = p.tracks.filter((x) => x.kind === 'audio'); expect(k.length).toBe(1); expect(k[0].clips[0].dur).toBeCloseTo(6, 1); expect(mainTrack(p).clips.some((c) => c.kind === 'video' && !c.muted)).toBe(true); });
  it('stays a template that can be filled differently', () => { expect(p.template).toBe(t); const q = newProject(); applyTemplate(q, p.template!, [as[0]]); expect(placesOf(q).length).toBe(4); });
  it('matches known edits by 95% and more, with plenty of shots and with too few and too short ones', () => {
    for (const how of ['enough', 'scarce']) for (const m of made()) { const R = scoreMade(m, how); expect(R.all, `${m.id} ${how}`).toBeGreaterThan(0.95); expect(R.filled).toBe(1); }
  });
  it('the measure notices what went wrong', () => {
    const with_ = (f: (q: ReturnType<typeof newProject>) => void) => scoreMade(READY[0], 'enough', undefined, f), clips = (q: ReturnType<typeof newProject>) => q.tracks.flatMap((k) => k.clips);
    expect(with_(() => {}).all).toBeGreaterThan(0.99); expect(with_((q) => { mainTrack(q).clips[1].dur += 0.4; for (const c of mainTrack(q).clips.slice(2)) c.start += 0.4; }).cuts).toBeLessThan(0.5);
    expect(with_((q) => { for (const c of clips(q)) if (c.text) c.text.text = 'other'; }).words).toBeLessThan(0.1); expect(with_((q) => { for (const c of clips(q)) c.filter = 'mono'; }).effects).toBeLessThan(0.7);
    expect(with_((q) => { for (const c of mainTrack(q).clips) if (c.kind === 'video') c.span *= 2; }).speed).toBeLessThan(0.8); expect(with_((q) => { for (const c of clips(q)) c.trans = null; }).transitions).toBeLessThan(0.7);
  });
});
