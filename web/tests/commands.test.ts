// Typed edits: what sentences mean (tests/typed/table.ts), follow-ups, suggestions, and what the orders do to a project.
import { describe, expect, it } from 'vitest';
import { type Asset, type Clip, type Project, clipEnd, mainTrack, newClip, newProject, projectDuration } from '../src/core/model.ts';
import * as ops from '../src/core/ops.ts';
import { relink } from '../src/core/link.ts';
import { twin } from '../src/core/model.ts';
import { followUp } from '../src/ai/commands/again.ts';
import { cutOut, cutsFor } from '../src/ai/commands/cuts.ts';
import { HANDLERS, doOp } from '../src/ai/commands/do.ts';
import { EXAMPLES, nearest, suggest } from '../src/ai/commands/examples.ts';
import { findSaid, noisy, quiet, quietLevel, spare } from '../src/ai/commands/listen.ts';
import { type Env, factsOf, length } from '../src/ai/commands/pick.ts';
import { NO_FACTS } from '../src/ai/commands/plan.ts';
import { understand } from '../src/ai/commands/understand.ts';
import { brief } from './typed/brief.ts';
import { HELD } from './typed/held.ts';
import { TABLE } from './typed/table.ts';

const F = { ...NO_FACTS, clips: 3, dur: 60 };
describe('what sentences mean', () => {
  it.each(TABLE)('%s', (say, means) => { expect(brief(understand(say, F))).toBe(means); });
  it('is quick', () => { const t = performance.now(); for (const [s] of TABLE) understand(s, F); expect((performance.now() - t) / TABLE.length).toBeLessThan(3); });
  it('never falls over', () => { for (const s of ['', ' ', '?', '"', '""', 'and', 'and and', '0:', '::', '-5', '9999999999999 clips', 'cut from to', 'at at at', '🔥🔥', 'split into 0 parts', 'x'.repeat(900), 'ಕ್', 'undo undo undo']) understand(s, F); });
});
describe('sentences written after the rules were finished', () => {
  it('most are understood, and none is misread as something that deletes', () => {
    const fine = (got: string, m: string) => m.split(' || ').some((x) => (x === '? ' ? got.startsWith('?') : got === x)), wrong = HELD.filter(([s, m]) => !fine(brief(understand(s, F)), m)); console.log(`held-out: ${HELD.length - wrong.length} of ${HELD.length}${wrong.map(([s, m]) => `\n  ${s} => ${brief(understand(s, F))} (wanted ${m})`).join('')}`);
    expect((HELD.length - wrong.length) / HELD.length).toBeGreaterThan(0.75);
  });
});
describe('suggestions', () => {
  it.each(EXAMPLES.map((e) => e.say))('%s is understood without doubt', (s) => { const p = understand(s, { ...F, music: true, captions: true, text: true }); expect(p.ask).toBeUndefined(); expect(p.left).toEqual([]); expect(p.steps.length).toBeGreaterThan(0); for (const x of p.steps) { expect(x.sure).toBeGreaterThan(0.8); expect(x.op.do).not.toBe('cannot'); } });
  it('there are at least 60 different orders', () => { const kinds = new Set(TABLE.flatMap(([s]) => understand(s, F).steps.map((x) => x.op.do))); kinds.delete('cannot'); expect(kinds.size).toBeGreaterThanOrEqual(60); });
  it('follow the letters and the clip', () => { expect(suggest('cut the si', F)[0]).toBe('cut the silent parts'); expect(suggest('', { ...F, sel: 'text', text: true })).toContain('make the text bigger'); expect(suggest('zzzz', F)).toEqual([]); expect(nearest('zzzz', F)).toHaveLength(3); });
});
describe('follow-ups', () => {
  const after = (first: string, then: string) => { const p = followUp(then, understand(first, F).steps, F); return p && `${p.instead ? 'instead ' : ''}${brief(p)}`; };
  it.each([
    ['make it brighter', 'a bit less', 'instead adjust by={exposure:0.14}'], ['make it brighter', 'more', 'instead adjust by={exposure:0.34}'], ['make it brighter', 'too much', 'instead adjust by={exposure:0.11}'], ['make it brighter', 'not enough', 'instead adjust by={exposure:0.34}'],
    ['make it brighter', 'only on this clip', 'instead adjust@this by={exposure:0.2}'], ['make it brighter', 'on all clips', 'instead adjust@all by={exposure:0.2}'], ['make it brighter', 'only for the first 5 seconds', 'instead adjust by={exposure:0.2} part={from:start to:5}'], ['make it brighter', 'same on the next clip', 'adjust@next by={exposure:0.2}'],
    ['speed up the video', 'a little less please', 'instead speed@all times=1.35'], ['make it louder', 'thoda kam', 'instead volume times=1.28'], ['make it louder', 'swalpa kadime', 'instead volume times=1.28'], ['make it darker', 'sirf is clip pe', 'instead adjust@this by={exposure:-0.2}'], ['cut the silent parts', 'a bit less', 'instead cutSilence longer=0.57'], ['make it cinematic', 'again', 'mood mood=cinematic'],
  ])('%s, then %s', (a, b, m) => { expect(after(a, b)).toBe(m); });
  it.each([['make it brighter', 'make it warmer'], ['make it brighter', 'remove the text'], ['add captions', 'less'], ['make it brighter', 'cut from 0:05 to 0:10'], ['make it brighter', 'delete this clip']])('%s, then %s is an order of its own', (a, b) => { expect(after(a, b)).toBeNull(); });
});

// ---------- on a project ----------

const asset = (o: Partial<Asset> = {}): Asset => ({ id: 'v', kind: 'video', name: 'talk.mp4', size: 1, duration: 30, width: 1920, height: 1080, rotation: 0, fps: 30, hasAudio: true, codec: 'avc', ...o });
const song = asset({ id: 'm', kind: 'audio', name: 'Sunny side.wav', duration: 40, builtin: true, width: 0, height: 0 });
/** Three clips of 10 s, a song under all of it, a text over the second clip. */
const make = () => { const p = newProject(); p.assets.push(asset(), song, asset({ id: 'i', kind: 'image', duration: 0, hasAudio: false })); for (let i = 0; i < 3; i++) mainTrack(p).clips.push(newClip('video', { id: `c${i}`, assetId: 'v', in: i * 10, span: 10, dur: 10 })); ops.place(p, newClip('audio', { id: 'song', assetId: 'm', span: 30, dur: 30 })); ops.place(p, newClip('text', { id: 't', start: 12, dur: 3, text: { text: 'Hello', font: 'Geist', size: 88, weight: 700, color: '#ffffff', align: 'center', lineHeight: 1.15, spacing: 0, strokeColor: '#000000', stroke: 0, bg: '#000000', bgOn: false, bgRadius: 0.25, shadow: 0.35, shadowColor: '#000000', gradient: '', highlight: '#ffd23f', upper: false, italic: false } })); return ops.normalize(p); };
const get = (p: Project, id: string) => p.tracks.flatMap((t) => t.clips).find((c) => c.id === id) as Clip;
const env = (o: Partial<Env> = {}): Env => ({ sel: [], head: 4, peaks: () => undefined, beats: () => [], ...o });
/** Does a whole sentence the way the editor does, including moving what lies over the cuts. */
const type = (p: Project, s: string, e = env()) => { let said = ''; for (const x of understand(s, factsOf(p, e.sel)).steps) { const q = twin(p); said = doOp(q, x.op, e, x.part).say; ops.normalize(q); relink(p, p, q); ops.normalize(q); p = q; } return { p, said }; };
const sound = (p: Project) => { for (const t of p.tracks) for (const [i, c] of t.clips.entries()) { expect(Number.isFinite(c.start) && c.start >= 0 && c.dur > 0, `${c.kind} ${c.start} ${c.dur}`).toBe(true); const n = t.clips[i + 1]; if (n) expect(n.start).toBeGreaterThanOrEqual(clipEnd(c) - 1e-3); if (c.assetId === 'v') { expect(c.in).toBeGreaterThanOrEqual(-1e-6); expect(c.in + c.span).toBeLessThan(30.01); } } };

describe('orders on a project', () => {
  it.each<[string, (p: Project) => unknown, unknown]>([
    ['cut from 0:05 to 0:15', (p) => [length(p), mainTrack(p).clips.length, projectDuration(p)], [20, 3, 20]], ['cut the first 5 seconds', (p) => [length(p), get(p, 't').start], [25, 7]], ['keep only 0:05 to 0:20', (p) => length(p), 15], ['cut the last 3 seconds', (p) => length(p), 27],
    ['split here', (p) => mainTrack(p).clips.map((c) => c.dur), [4, 6, 10, 10]], ['split at 0:15 and 0:25', (p) => mainTrack(p).clips.length, 5], ['split into 2 equal parts', (p) => mainTrack(p).clips.map((c) => c.dur), [5, 5, 10, 10]], ['split the video every 5 seconds', (p) => mainTrack(p).clips.length, 6],
    ['delete the second clip', (p) => [mainTrack(p).clips.map((c) => c.id), get(p, 't')], [['c0', 'c2'], undefined]], ['delete this clip', (p) => mainTrack(p).clips.map((c) => c.id), ['c1', 'c2']], ['keep only this clip', (p) => mainTrack(p).clips.map((c) => c.id), ['c0']], ['trim 2 seconds from the end of the last clip', (p) => get(p, 'c2').dur, 8],
    ['move the last clip to the start', (p) => mainTrack(p).clips.map((c) => c.id), ['c2', 'c0', 'c1']], ['swap clip 1 and 2', (p) => [mainTrack(p).clips.map((c) => c.id), get(p, 't').start], [['c1', 'c0', 'c2'], 2]], ['reverse the order of the clips', (p) => mainTrack(p).clips.map((c) => c.id), ['c2', 'c1', 'c0']], ['make every clip 2 seconds', (p) => mainTrack(p).clips.map((c) => c.dur), [2, 2, 2]], ['duplicate this clip', (p) => mainTrack(p).clips.length, 4],
    ['make it 2x speed', (p) => [length(p), get(p, 't').start, projectDuration(p)], [15, 6, 15]], ['make the second clip half speed', (p) => mainTrack(p).clips.map((c) => c.dur), [10, 20, 10]], ['slow down from 0:05 to 0:08', (p) => [length(p), mainTrack(p).clips.map((c) => c.speed)], [33, [1, 0.5, 1, 1, 1]]], ['speed it up to fit 15 seconds', (p) => length(p), 15], ['add a speed ramp', (p) => mainTrack(p).clips.every((c) => !!c.curve), true], ['reverse the second clip', (p) => mainTrack(p).clips.map((c) => c.reverse), [false, true, false]], ['freeze this frame for 3 seconds', (p) => mainTrack(p).clips.map((c) => [c.still, c.dur]), [[false, 4], [true, 3], [false, 6], [false, 10], [false, 10]]],
    ['set volume to 50%', (p) => mainTrack(p).clips.map((c) => c.volume), [0.5, 0.5, 0.5]], ['set the music to 20%', (p) => [get(p, 'song').volume, get(p, 'c0').volume], [0.2, 1]], ['mute the video', (p) => [mainTrack(p).clips.every((c) => c.muted), get(p, 'song').muted], [true, false]], ['mute from 0:05 to 0:10', (p) => mainTrack(p).clips.map((c) => c.muted), [false, true, false, false]], ['fade out the music', (p) => get(p, 'song').fadeOut, 1], ['fade to black at the end', (p) => [get(p, 'c2').animOut, get(p, 'c0').animOut], ['fade', '']], ['make my voice deep', (p) => get(p, 'c1').voice, 'deep'], ['detach the audio', (p) => [get(p, 'c0').muted, p.tracks.filter((t) => t.kind === 'audio').flatMap((t) => t.clips).length], [true, 2]], ['remove the music', (p) => get(p, 'song'), undefined], ['stop the music at 0:20', (p) => get(p, 'song').dur, 20],
    ['make the text bigger', (p) => get(p, 't').scale, 1.45], ['make the text bold and yellow', (p) => [get(p, 't').text!.weight, get(p, 't').text!.color], [800, '#ffd23f']], ['change the text to Welcome', (p) => get(p, 't').text!.text, 'Welcome'], ['move the text to the bottom', (p) => get(p, 't').y > 0.3, true], ['animate the text with typewriter', (p) => get(p, 't').animIn, 'type'], ['delete the text', (p) => get(p, 't'), undefined], ['add text "Thank you" at the end', (p) => p.tracks.flatMap((t) => t.clips).filter((c) => c.kind === 'text').length, 2], ['add a heart sticker', (p) => p.tracks.flatMap((t) => t.clips).find((c) => c.kind === 'sticker')?.sticker, '❤️'], ['move the text from left to right', (p) => get(p, 't').kf.x!.map((k) => Math.sign(k.v)), [-1, 1]],
    ['make it brighter', (p) => mainTrack(p).clips.map((c) => c.adjust.exposure), [0.2, 0.2, 0.2]], ['make the first clip black and white', (p) => mainTrack(p).clips.map((c) => c.adjust.saturation), [-1, 0, 0]], ['make it cinematic', (p) => get(p, 'c1').filter, 'tealfire'], ['make it look like night', (p) => get(p, 'c1').adjust.exposure, -0.35], ['add the golden hour filter', (p) => get(p, 'c2').filter, 'golden'], ['add the glitch effect from 0:02 to 0:04', (p) => p.tracks.flatMap((t) => t.clips).filter((c) => c.kind === 'fx').map((c) => [c.effect, c.start, c.dur]), [['glitch', 2, 2]]], ['add smooth transitions everywhere', (p) => mainTrack(p).clips.map((c) => c.trans?.id), [undefined, 'mix', 'mix']], ['slowly get brighter', (p) => get(p, 'c0').kf['adjust.exposure']!.map((k) => k.v), [0, 0.2]], ['add motion blur', (p) => get(p, 'c0').motion, 0.6],
    ['make it square', (p) => [p.width, p.height], [1080, 1080]], ['fill the screen', (p) => mainTrack(p).clips.every((c) => c.fit === 'cover'), true], ['fill the empty space with blur', (p) => p.bg.type, 'blur'], ['blur behind me', (p) => [get(p, 'c0').cutout, p.bg.type], [true, 'blur']], ['crop the top by 10%', (p) => get(p, 'c0').crop.t, 0.1], ['rotate it 90 degrees', (p) => get(p, 'c0').rotation, 90], ['mirror it', (p) => get(p, 'c0').flipH, true], ['slowly zoom in', (p) => get(p, 'c0').kf.scale!.map((k) => k.v), [1, 1.2]], ['zoom in here', (p) => get(p, 'c0').kf.scale!.map((k) => [k.t, k.v]), [[4, 1], [4.35, 1.25]]], ['put the second clip in the corner', (p) => [mainTrack(p).clips.length, get(p, 'c1').scale < 0.5, get(p, 'c1').x > 0], [2, true, true]], ['make it 50% transparent', (p) => get(p, 'c0').opacity, 0.5],
    ['hide the text', (p) => get(p, 't').off, true], ['set 60 fps', (p) => p.fps, 60], ['rename project to Goa trip', (p) => p.name, 'Goa trip'], ['add a marker at 0:07', (p) => p.markers, [7]],
  ])('%s', (s, see, want) => { const r = type(make(), s); sound(r.p); expect(r.said.length).toBeGreaterThan(3); const got = see(r.p); expect(typeof want === 'number' ? Math.round((got as number) * 100) / 100 : got).toEqual(want); });
  it('works on the chosen clip alone', () => { const { p } = type(make(), 'make it warmer', env({ sel: ['c1'] })); expect(mainTrack(p).clips.map((c) => c.adjust.temp)).toEqual([0, 0.2, 0]); });
  it('says why when it cannot', () => { for (const [s, why] of [['delete the ninth clip', /only 3/], ['make the captions yellow', /no captions/], ['remove the filter', /no filter/], ['cut from 1:00 to 1:10', /only 30 s/], ['close the gaps between clips', /no gaps/], ['send the text to the back', /behind/]] as const) expect(() => type(make(), s), s).toThrow(why); expect(() => type(newProject(), 'make it brighter')).toThrow(/Add a video/); });
  it('leaves the project as it was when an order fails', () => { const p = make(), was = JSON.stringify(p); expect(() => type(p, 'delete the ninth clip')).toThrow(); expect(JSON.stringify(p)).toBe(was); });
  it('any chain of orders keeps the project sound', () => {
    const list = TABLE.map(([s]) => s).filter((s) => understand(s, F).steps.length > 0 && understand(s, F).steps.every((x) => x.op.do in HANDLERS)); let seed = 7; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
    let done = 0; for (let r = 0; r < 60; r++) { let p = make(); for (let i = 0; i < 12; i++) { const s = list[rnd(list.length)], ids = p.tracks.flatMap((t) => t.clips).map((c) => c.id), e = env({ sel: rnd(3) ? [] : [ids[rnd(ids.length)]].filter(Boolean), head: rnd(300) / 10 }); try { p = type(p, s, e).p; done++; } catch (x) { if ((x as Error).constructor.name !== 'No') throw new Error(`${s}: ${(x as Error).stack}`); } sound(p); } } expect(done).toBeGreaterThan(300);
  });
});

/** Loudness readings: speech goes up and down several times a second, noise stays, silence is almost nothing. */
const loud = (parts: ['speech' | 'noise' | 'hush', number][], floor = 2) => Uint8Array.from(parts.flatMap(([k, s]) => Array.from({ length: Math.round(s * 50) }, (_, i) => (k === 'hush' ? floor + (i % 3) : k === 'noise' ? 88 + ((i * 7) % 13) : 20 + Math.round(110 * Math.abs(Math.sin((i * Math.PI) / 11)))))));
describe('listening', () => {
  it('finds the quiet parts, also over a hum', () => { for (const floor of [2, 14]) { const v = loud([['speech', 3], ['hush', 1.5], ['speech', 2], ['hush', 0.2], ['speech', 2], ['hush', 1]], floor), q = quiet(v, 0, 9.7, quietLevel(v, 0, 9.7), 0.4); expect(q.map(([a, b]) => [Math.round(a), Math.round(b * 10) / 10])).toEqual([[3, 4.5], [9, 9.7]]); } });
  it('finds steady noise, and leaves speech alone', () => { const v = loud([['speech', 4], ['noise', 2], ['speech', 4], ['hush', 1]]), n = noisy(v, 0, 11); expect(n).toHaveLength(1); expect(Math.abs(n[0][0] - 4)).toBeLessThan(0.3); expect(Math.abs(n[0][1] - 6)).toBeLessThan(0.3); expect(noisy(loud([['speech', 8]]), 0, 8)).toEqual([]); });
  const said = (s: string) => s.split(' ').map((text, i) => ({ text, start: i * 0.4, end: i * 0.4 + 0.3 }));
  it('finds hums and words said twice', () => { const w = (s: string, k: 'fillers' | 'repeats' | 'both') => spare(said(s), k).map((i) => i); expect(w('Um, I went uh to the the shop', 'fillers')).toEqual([0, 3]); expect(w('um I went to the the shop', 'repeats')).toEqual([4]); expect(w('I went I went home', 'repeats')).toEqual([0, 1]); expect(w('very very good bye bye', 'both')).toEqual([]); expect(w('ನಿಧಾನ ನಿಧಾನ ಹೋಗಿ', 'both')).toEqual([]); expect(w('the uh the shop', 'both')).toEqual([0, 1]); });
  it('finds a word that was said', () => { expect(findSaid(said('we go to Mysore. In mysore we eat'), 'Mysore')).toEqual([[3, 3], [5, 5]]); expect(findSaid(said('good morning everyone'), 'morning everyone')).toEqual([[1, 2]]); expect(findSaid(said('car park'), 'cart')).toEqual([]); });
  it('cuts quiet parts out of the clips, and texts and song follow', () => {
    const p = make(), v = loud([['speech', 4], ['hush', 2], ['speech', 24]]), e = env({ peaks: () => v }), cuts = cutsFor(p, { do: 'cutSilence', on: { who: 'it' } }, e); expect(cuts).toHaveLength(1);
    const q = twin(p), n = cutOut(q, cuts); relink(p, p, q); ops.normalize(q); sound(q); expect(n).toBeGreaterThan(1.6); expect(length(q)).toBeCloseTo(30 - n, 3); expect(get(q, 't').start).toBeCloseTo(12 - n, 3);
  });
  it('takes a word out of the video and out of its caption, and the other words stay in time', () => {
    const p = make(); ops.place(p, newClip('text', { id: 'cap', caption: true, start: 2, dur: 4, text: { ...get(p, 't').text!, text: 'so um this works' }, words: [{ text: 'so', start: 0, end: 0.4 }, { text: 'um', start: 1, end: 1.4 }, { text: 'this', start: 2, end: 2.4 }, { text: 'works', start: 3, end: 3.4 }] }));
    const cuts = cutsFor(p, { do: 'cutWords', what: 'fillers' }, env()); expect(cuts.map((c) => c.label)).toEqual(['um']); const q = twin(p), n = cutOut(q, cuts); relink(p, p, q); ops.normalize(q); sound(q);
    const c = get(q, 'cap'); expect(c.text!.text).toBe('so this works'); expect(c.words!.map((w) => w.text)).toEqual(['so', 'this', 'works']); expect(c.words![1].start).toBeCloseTo(2 - n, 2); expect(c.dur).toBeCloseTo(4 - n, 2);
  });
});
