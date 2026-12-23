import { describe, expect, it } from 'vitest';
import { type Taught, applyLessons, lessonsOf, mergeTaught, taughtBy, wordFixes } from '../src/core/learned.ts';
import { newProject } from '../src/core/model.ts';
import { splitAt } from '../src/core/ops.ts';
import { type Study, type StudyShot, applyTemplate, readTemplate, templateFrom } from '../src/core/template.ts';

const shot = (trans = ''): StudyShot => ({ dur: 2, trans, transDur: trans ? 0.4 : 0, zoom: 1, dx: 0, dy: 0, shaky: false, still: false, flashes: 0, luma: 0.5, contrast: 0.2, sat: 0.4, warm: 0, tint: 0 });
const text = (t: string, confidence = 0.8, font = 'Poppins', start = 0) => ({ text: t, start, end: start + 1, x: 0.5, y: 0.5, w: 0.4, h: 0.05, rot: 0, style: { font }, animIn: '', animInDur: 0, animOut: '', animOutDur: 0, animLoop: '', confidence });
const study = (texts = [text('HELLO MYSORU')], trans = ['', 'whip', 'whip']): Study => ({ duration: trans.length * 2, width: 1080, height: 1920, shots: trans.map(shot), bpm: 0, beats: [], texts });
const word = (w: string) => ['hello', 'my', 'trip', 'day', 'from', 'society', 'the', 'cat', 'bat'].includes(w.toLowerCase().replace(/\W/g, ''));
const edit = (s: Study, change: (p: ReturnType<typeof newProject>) => void = () => {}) => { const p = newProject(); applyTemplate(p, templateFrom(applyLessons(s, [], word), 'x', ''), []); change(p); return p; };
const words = (p: ReturnType<typeof newProject>) => p.tracks.flatMap((t) => t.clips).filter((c) => c.text);

describe('what a correction is', () => {
  it('finds the word that was put right, also when only the spaces were wrong', () => {
    expect(wordFixes('HELLO MYSORU', 'HELLO MYSURU')).toEqual([{ from: 'mysoru', to: 'MYSURU' }]);
    expect(wordFixes('FROMSOCIETY', 'FROM SOCIETY')).toEqual([{ from: 'fromsociety', to: 'FROM SOCIETY' }]);
    expect(wordFixes('ನಮ್ಮ ಮೈಸೂರ', 'ನಮ್ಮ ಮೈಸೂರು')).toEqual([{ from: 'ಮೈಸೂರ', to: 'ಮೈಸೂರು' }]);
  });
  it('does not take the person\'s own words for a correction', () => {
    expect(wordFixes('SUMMER IN GOA', 'WINTER WITH FRIENDS')).toBeNull(); expect(wordFixes('GOA', 'LEH')).toBeNull(); expect(wordFixes('hello', 'HELLO')).toEqual([]); expect(wordFixes('ONE', '')).toBeNull();
  });
});
describe('learning', () => {
  it('learns from an edit, once for each video, and uses it on the next', () => {
    const p = edit(study(), (q) => { words(q)[0].text!.text = 'HELLO MYSURU'; });
    const t = taughtBy(p, false, 1), l = lessonsOf(mergeTaught(mergeTaught([], t), taughtBy(p, false, 2)));
    expect(l).toEqual([{ kind: 'word', from: 'mysoru', to: 'MYSURU', n: 1, on: true }]);
    const s = applyLessons(study([text('mysoru day'), text('MYSORU TRIP')]), l, word);
    expect(s.texts!.map((x) => x.text)).toEqual(['mysuru day', 'MYSURU TRIP']); expect(s.texts![0].read!.text).toBe('mysoru day'); expect(s.learned).toHaveLength(2);
  });
  it('leaves a real word, and a word that was read surely, alone until two videos agree', () => {
    const one: Taught[] = [{ id: 'a', at: 1, fixes: [{ kind: 'word', from: 'cat', to: 'bat' }, { kind: 'word', from: 'mysoru', to: 'Mysuru' }], kept: [] }], s = study([text('the cat', 0.7), text('mysoru', 0.99)]);
    expect(applyLessons(s, lessonsOf(one), word).texts!.map((x) => x.text)).toEqual(['the cat', 'mysoru']);
    expect(applyLessons(s, lessonsOf([...one, { ...one[0], id: 'b' }]), word).texts!.map((x) => x.text)).toEqual(['the bat', 'Mysuru']);
  });
  it('drops a lesson once the word was right as it was read', () => {
    const a = taughtBy(edit(study(), (q) => { words(q)[0].text!.text = 'HELLO MYSURU'; }), true, 1), b = taughtBy(edit(study()), true, 2);
    expect(lessonsOf([...a, ...b]).filter((l) => l.on)).toEqual([]);
  });
  it('a lesson that did harm is taken back by putting the word right again', () => {
    const l = lessonsOf([{ id: 'a', at: 1, fixes: [{ kind: 'word', from: 'manju', to: 'Manja' }], kept: [] }]), p = newProject();
    applyTemplate(p, templateFrom(applyLessons(study([text('manju')]), l, word), 'x', ''), []); expect(words(p)[0].text!.text).toBe('Manja'); words(p)[0].text!.text = 'manju';
    const t = taughtBy(p, true, 2); expect(t[0].kept).toContainEqual({ kind: 'word', from: 'manju' });
    expect(lessonsOf(mergeTaught([{ id: 'a', at: 1, fixes: [{ kind: 'word', from: 'manju', to: 'Manja' }], kept: [] }], t))[0].on).toBe(false);
  });
  it('needs three videos for a transition or a font, and none that kept it', () => {
    const fix = (all: boolean) => edit(study(), (q) => { q.tracks.find((t) => t.kind === 'main')!.clips.forEach((c, i) => { if (c.trans && (all || i === 1)) c.trans = null; }); words(q)[0].text!.font = 'Inter'; });
    const t = [1, 2, 3].map((i) => taughtBy(fix(true), true, i)[0]), on = (x: Taught[]) => lessonsOf(x).filter((l) => l.on).map((l) => `${l.kind} ${l.from}>${l.to}`);
    expect(on(t.slice(0, 2))).toEqual([]); expect(on(t).sort()).toEqual(['cut whip>', 'font Poppins>Inter']);
    expect(on([...t.slice(0, 2), taughtBy(fix(false), true, 3)[0]])).toEqual(['font Poppins>Inter']);
    const s = applyLessons(study(), lessonsOf(t), word); expect(s.shots.map((q) => [q.trans, q.read])).toEqual([['', undefined], ['', 'whip'], ['', 'whip']]);
    expect(templateFrom(s, 'x', '').texts![0].style!.font).toBe('Inter');
  });
  it('is not misled by splitting a clip, and a shared template teaches nothing', () => {
    const p = edit(study(), (q) => { const c = q.tracks.find((t) => t.kind === 'main')!.clips[1]; splitAt(q, c.id, [c.start + 1]); });
    expect(taughtBy(p, false, 1)).toEqual([]);
    const t = readTemplate(JSON.stringify(templateFrom(applyLessons(study(), [], word), 'x', ''))), q = newProject(); applyTemplate(q, t, []); words(q)[0].text!.text = 'HELLO MYSURU'; expect(taughtBy(q, true, 1)).toEqual([]);
  });
  it('changes nothing on a video it has no lesson for', () => { const s = study([text('MY TRIP')]), l = lessonsOf([{ id: 'a', at: 1, fixes: [{ kind: 'word', from: 'mysoru', to: 'Mysuru' }], kept: [] }]), r = applyLessons(s, l, word); expect(r.texts!.map((x) => x.text)).toEqual(['MY TRIP']); expect(r.learned).toBeUndefined(); });
});
