import { describe, expect, it } from 'vitest';
import { DEFAULT_TEXT, type Project, newClip, newProject, newTrack } from '../src/core/model.ts';
import { likeNeighbour, setWords, textRows } from '../src/core/texts.ts';
import { applyTemplate, readTemplate, templateFrom, templateOf } from '../src/core/template.ts';

const text = (s: string, start: number, dur: number, o = {}) => newClip('text', { start, dur, ...o, text: { ...DEFAULT_TEXT, text: s } });
const with_ = (...cs: ReturnType<typeof text>[]): Project => { const p = newProject('x', '9:16'); for (const c of cs) { const t = newTrack('text'); t.clips.push(c); p.tracks.push(t); } return p; };
describe('the list of texts', () => {
  it('is in order of time, and a word that flickers through its looks is one row that changes together', () => {
    const p = with_(text('LATER', 5, 1), text('GO', 1, 0.1), text('go', 1.1, 0.1, { x: 0.02 }), text('GO', 1.2, 2), text('beside', 1, 2, { y: 0.3 })), r = textRows(p);
    expect(r.map((q) => [q.text, q.ids.length])).toEqual([['GO', 3], ['beside', 1], ['LATER', 1]]); expect(r[0].at).toBeGreaterThan(1.2); expect(r[0].end).toBeCloseTo(3.2);
    setWords(p, r[0].ids, 'ನಮಸ್ಕಾರ'); expect(textRows(p).map((q) => [q.text, q.ids.length])[0]).toEqual(['ನಮಸ್ಕಾರ', 3]);
  });
  it('the same word somewhere else, or after a pause, is a row of its own; captions are left out', () => {
    expect(textRows(with_(text('A', 0, 1), text('A', 1, 1, { y: 0.4 }), text('A', 2, 1), text('cap', 0, 1, { caption: true }))).length).toBe(3);
  });
  it('a new one looks like its neighbour and does not stand on it', () => {
    const p = with_(text('one', 1, 2, { x: 0.1, y: 0.1, animIn: 'pop' })), c = likeNeighbour(p, 1.5);
    expect([c.x, c.animIn, c.start, c.text!.font]).toEqual([0.1, 'pop', 1.5, 'Geist']); expect(Math.abs(c.y - 0.1)).toBeGreaterThan(0.03); expect(likeNeighbour(p, 8).y).toBe(0.1);
    expect(likeNeighbour(newProject('x', '9:16'), 2).start).toBe(2);
  });
  it('texts of a template remember their first words, also through a file; one that was set free stays free', () => {
    const p = newProject('x', '9:16'), t = templateFrom({ duration: 3, width: 9, height: 16, bpm: 0, beats: [], shots: [{ dur: 3, trans: '', transDur: 0, zoom: 1, dx: 0, dy: 0, shaky: false, still: false, flashes: 0, luma: 0.5, contrast: 1, sat: 1, warm: 0, tint: 0 }], texts: [{ text: 'HELLO', start: 1, end: 2, x: 0.5, y: 0.5, w: 0.3, h: 0.1, rot: 0, style: { size: 100 }, animIn: '', animInDur: 0, animOut: '', animOutDur: 0, animLoop: '', confidence: 1 }] }, 'n', 'i');
    applyTemplate(p, t, []); const c = p.tracks.find((k) => k.kind === 'text')!.clips[0]; expect(c.text!.keep).toBe('HELLO'); c.text = { ...c.text!, text: 'HELLO EVERYBODY', keep: '' };
    const q = newProject('y', '9:16'); applyTemplate(q, readTemplate(JSON.stringify(templateOf(p, 'n', 'j'))), []); expect(q.tracks.find((k) => k.kind === 'text')!.clips[0].text!.keep).toBe('');
  });
});
