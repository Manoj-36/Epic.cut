import { describe, expect, it } from 'vitest';
import { type Clip, type Project, clipEnd, findClip, newClip, newProject } from '../src/core/model.ts';
import * as ops from '../src/core/ops.ts';
import { letters } from '../src/core/script.ts';
import { FIT, type Word, linesOf, realign, spokenAt, spread, stretchWords, wordsOf } from '../src/core/words.ts';
import { addCaps, capsOf, mergeCap, setEdge, setWord, splitCap, srtOf, styleCaps, txtOf, vttOf } from '../src/ui/panels/inspect/captions.ts';

const say = (text: string, at = 0, each = 0.4, gap = 0.1): Word[] => text.split(' ').map((t, i) => ({ text: t, start: at + i * (each + gap), end: at + i * (each + gap) + each }));
const one = (text = 'one two three four', at = 2): [Project, string] => { const p = newProject(), ws = say(text, at); const [id] = addCaps(p, [{ start: at, end: ws.at(-1)!.end + 0.1, text, words: ws }]); return [p, id]; };
const cap = (p: Project, id: string) => findClip(p, id)!.clip;
/** When each word is spoken on the timeline. This must never change through cuts, trims and corrections. */
const spoken = (cs: Clip[]) => cs.flatMap((c) => wordsOf(c)!.map((w) => [w.text, Math.round((c.start + w.start) * 1000) / 1000]));

describe('aksharas', () => {
  it('keeps joined consonants whole in every script', () => {
    expect(letters('ಕ್ಷಮಿಸಿ')).toEqual(['ಕ್ಷ', 'ಮಿ', 'ಸಿ']);
    expect(letters('ಸ್ತ್ರೀ')).toEqual(['ಸ್ತ್ರೀ']);
    expect(letters('ಅಕ್ಕರೆ')).toEqual(['ಅ', 'ಕ್ಕ', 'ರೆ']);
    expect(letters('नमस्ते')).toEqual(['न', 'म', 'स्ते']);
    expect(letters('ప్రేమ')).toEqual(['ప్రే', 'మ']);
    expect(letters('സ്നേഹം')).toEqual(['സ്നേ', 'ഹം']);
  });
  it('lets a visible vowel killer stand alone, and knows Tamil', () => {
    expect(letters('ರಾಜ್\u200cಕು').length).toBe(3);
    expect(letters('பக்கம்')).toEqual(['ப', 'க்', 'க', 'ம்']);
    expect(letters('லக்ஷ்மி')[1]).toContain('க்ஷ');
    expect(letters('e\u0301a👩‍👩‍👧')).toEqual(['e\u0301', 'a', '👩‍👩‍👧']);
  });
});

describe('word times', () => {
  it('stay with their words through splits', () => {
    const [p, id] = one(), before = spoken([cap(p, id)]);
    const r = ops.split(p, id, 2.95)!;
    expect(cap(p, id).text!.text).toBe('one two'); expect(cap(p, r).text!.text).toBe('three four');
    expect(spoken([cap(p, id), cap(p, r)])).toEqual(before);
    ops.split(p, r, 3.45); expect(spoken(capsOf(p))).toEqual(before);
  });
  it('leave the text whole when a cut falls outside the words', () => {
    const [p, id] = one(), r = ops.split(p, id, 2.05)!;
    expect(cap(p, r).text!.text).toBe('one two three four'); expect(cap(p, r).start + cap(p, r).words![1].start).toBeCloseTo(2.5);
  });
  it('stay put when the front is trimmed and opened again', () => {
    const [p, id] = one(), before = spoken([cap(p, id)]);
    ops.trim(p, id, 'l', 0.7); expect(cap(p, id).start).toBeCloseTo(2.7); expect(spoken([cap(p, id)])).toEqual(before); expect(spokenAt(wordsOf(cap(p, id))!, 0.1)).toBe(1);
    ops.trim(p, id, 'l', -0.7); expect(spoken([cap(p, id)])).toEqual(before); expect(cap(p, id).words![0].start).toBe(0);
    ops.trim(p, id, 'r', -0.9); expect(spoken([cap(p, id)])).toEqual(before);
    setEdge(p, id, 'start', 1.5); expect(spoken([cap(p, id)])).toEqual(before);
  });
  it('move and copy with the clip', () => {
    const [p, id] = one(); ops.move(p, id, 10); expect(spoken([cap(p, id)])[1]).toEqual(['two', 10.5]);
    const d = ops.duplicate(p, id)!; expect(cap(p, d).words).toEqual(cap(p, id).words);
  });
  it('stretch with a caption that is stretched', () => expect(stretchWords(say('a b'), 0.5).map((w) => w.start)).toEqual([0, 0.25]));
  it('survive a split in the text, even inside a word, and a join', () => {
    const [p, id] = one(), before = spoken([cap(p, id)]), r = splitCap(p, id, 8)!;
    expect(spoken([cap(p, id), cap(p, r)])).toEqual(before); expect(cap(p, r).start).toBeCloseTo(3);
    mergeCap(p, id); expect(spoken([cap(p, id)])).toEqual(before); expect(clipEnd(cap(p, id))).toBeCloseTo(4.0, 1);
    const q = splitCap(p, id, 5)!; // "one t|wo"
    expect(wordsOf(cap(p, id))!.map((w) => w.text)).toEqual(['one', 't']); expect(wordsOf(cap(p, q))!.map((w) => w.text)).toEqual(['wo', 'three', 'four']);
    expect(spoken([cap(p, q)]).slice(1)).toEqual(before.slice(2));
  });
  it('join with a caption that has none', () => {
    const [p, id] = one('one two', 0); addCaps(p, [{ start: 2, end: 3, text: 'typed here' }]); delete capsOf(p)[1].words;
    mergeCap(p, id); expect(wordsOf(cap(p, id))!.map((w) => w.text)).toEqual(['one', 'two', 'typed', 'here']); expect(cap(p, id).words![2].start).toBeGreaterThanOrEqual(2);
  });
});

describe('corrections', () => {
  const ws = say('ನಾನು ಮೈಸೂರಿಗ ಹೋಗುತ್ತೇನೆ');
  it('keep the time of the word they replace', () => {
    const [p, id] = one('ನಾನು ಮೈಸೂರಿಗ ಹೋಗುತ್ತೇನೆ', 0), c = cap(p, id), t = c.words!.map((w) => w.start);
    setWord(c, 1, 'ಮೈಸೂರಿಗೆ'); expect(c.text!.text).toBe('ನಾನು ಮೈಸೂರಿಗೆ ಹೋಗುತ್ತೇನೆ'); expect(c.words!.map((w) => w.start)).toEqual(t); expect(wordsOf(c)).toBe(c.words);
    setWord(c, 1, 'ಈಗ ಮೈಸೂರಿಗೆ'); expect(c.words!.length).toBe(4); expect(c.words![1].start).toBe(t[1]); expect(c.words![2].end).toBeCloseTo(0.9); expect(c.words![3].start).toBe(t[2]);
    setWord(c, 0, ''); expect(c.text!.text).toBe('ಈಗ ಮೈಸೂರಿಗೆ ಹೋಗುತ್ತೇನೆ'); expect(c.words!.length).toBe(3);
    setWord(c, 2, ' '); expect(c.text!.text).toBe('ಈಗ ಮೈಸೂರಿಗೆ');
  });
  it('work for text changed anywhere else in the app', () => {
    expect(realign(ws, ['ನಾನು', 'ಬೆಂಗಳೂರಿಗೆ', 'ಹೋಗುತ್ತೇನೆ']).map((w) => w.start)).toEqual([0, 0.5, 1]);
    const more = realign(ws, ['ನಾನು', 'ಮೈಸೂರಿಗ', 'ನಾಳೆ', 'ಹೋಗುತ್ತೇನೆ']);
    expect(more[0]).toEqual(ws[0]); expect(more[3]).toEqual(ws[2]); expect(more[2].start).toBeGreaterThan(more[1].start); expect(more[2].end).toBeLessThanOrEqual(1);
    expect(realign(ws, ['ಆಗ', 'ನಾನು', 'ಮೈಸೂರಿಗ', 'ಹೋಗುತ್ತೇನೆ']).map((w) => w.text)).toEqual(['ಆಗ', 'ನಾನು', 'ಮೈಸೂರಿಗ', 'ಹೋಗುತ್ತೇನೆ']);
    expect(realign(ws, [])).toEqual([]);
  });
  it('never leave a word out of order', () => {
    const pool = ['a', 'b', 'c', 'd', 'e'];
    let seed = 7; const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    for (let k = 0; k < 400; k++) {
      const old = say(Array.from({ length: 1 + rnd(8) }, () => pool[rnd(5)]).join(' ')), ts = Array.from({ length: rnd(9) }, () => pool[rnd(5)]), out = realign(old, ts);
      expect(out.map((w) => w.text)).toEqual(ts);
      out.forEach((w, i) => { expect(w.end).toBeGreaterThanOrEqual(w.start); if (i) expect(w.start).toBeGreaterThanOrEqual(out[i - 1].start); });
    }
  });
});

describe('lines', () => {
  it('break at pauses and sentence ends, and stay readable', () => {
    const ws = [...say('This is the first sentence.', 0), ...say('Then comes another one, which goes on for quite some time without any stop', 2.6), ...say('after a pause', 12)], ls = linesOf(ws);
    expect(ls[0].text).toBe('This is the first sentence.'); expect(ls.at(-1)!.text).toBe('after a pause');
    for (const [i, l] of ls.entries()) { expect(letters(l.text).length).toBeLessThanOrEqual(FIT.chars); expect(l.end - l.start).toBeLessThanOrEqual(6.4); if (i) expect(l.start).toBeGreaterThanOrEqual(ls[i - 1].end); }
    expect(ls.flatMap((l) => l.words!)).toEqual(ws);
  });
  it('counts Kannada by akshara and never cuts a word', () => {
    const text = 'ನಮಸ್ಕಾರ ಎಲ್ಲರಿಗೂ ಸ್ವಾಗತ ಇಂದು ನಾವು ಮೈಸೂರಿನ ಅರಮನೆಯನ್ನು ನೋಡಲು ಹೋಗುತ್ತಿದ್ದೇವೆ', ls = linesOf(say(text));
    expect(ls.map((l) => l.text).join(' ')).toBe(text); expect(ls.length).toBeGreaterThan(1);
  });
  it('gives one huge word a line of its own, and nothing for nothing', () => { expect(linesOf(say(`a ${'x'.repeat(90)} b`)).some((l) => l.text === 'x'.repeat(90))).toBe(true); expect(linesOf([])).toEqual([]); });
  it('shares time by length when nobody knows better', () => { const s = spread(['a', 'elephants'], 0, 6); expect(s[0].end).toBeLessThan(2); expect(s[1].end).toBe(6); });
});

describe('files', () => {
  it('writes SRT, VTT and plain text', () => {
    const p = newProject(); addCaps(p, [{ start: 0.5, end: 2, text: 'ನಮಸ್ಕಾರ' }, { start: 6, end: 7.25, text: 'two\nrows' }, { start: 8, end: 9, text: ' ' }]);
    expect(srtOf(p)).toContain('00:00:06,000 --> 00:00:07,250'); expect(vttOf(p)).toMatch(/^WEBVTT\n\n1\n00:00:00\.500 --> 00:00:02\.000\nನಮಸ್ಕಾರ/); expect(vttOf(p)).not.toContain(',000');
    expect(ops.parseSrt(vttOf(p)).length).toBe(2); expect(txtOf(p)).toBe('ನಮಸ್ಕಾರ\n\ntwo rows\n');
  });
  it('keeps words when the style changes, and gives new captions their own', () => {
    const [p] = one(); styleCaps(p, 'c-karaoke'); expect(capsOf(p)[0].words!.length).toBe(4);
    addCaps(p, [{ start: 20, end: 21, text: 'plain' }]); expect(capsOf(p)[1].words).toBeUndefined(); expect(newClip('text').words).toBeUndefined();
  });
});
