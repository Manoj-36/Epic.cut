// The whole path from sound to timed words, with stand-in models whose right answer is known. See standins.ts.
import { describe, expect, it } from 'vitest';
import type { Word } from '../src/core/words.ts';
import { RATE } from '../src/ai/speech/dsp.ts';
import type { Ctc } from '../src/ai/speech/ctc.ts';
import { listen } from '../src/ai/speech/listen.ts';
import { type Manifest, RUNTIME, pick, readManifest, sizeOf } from '../src/ai/speech/manifest.ts';
// @ts-expect-error the tests run in Node, whose types the app does not install
import { readFile, stat } from 'node:fs/promises';
import { Pieces, Sense } from '../src/ai/speech/sense.ts';
import { CONFORMER, CTC, SENSIBLE, type Said, WHISPER, rig, whistle } from './standins.ts';

const all = async (r: Awaited<ReturnType<typeof rig>>, x: Float32Array, lang: string, longest = 20, o: { from?: number; careful?: boolean } = {}) => {
  const out: Word[] = [], from = o.from ?? 0;
  for await (const b of listen(r.h, { from, to: from + x.length / RATE, lang, longest, careful: o.careful, sound: async (a, z) => x.slice(Math.round((a - from) * RATE), Math.round((z - from) * RATE)) })) out.push(...b.words);
  return out;
};
const say = (ws: Word[]) => ws.map((w) => w.text).join(' ');
const near = (ws: Word[], at: number[], by: number) => { expect(ws.length).toBe(at.length); ws.forEach((w, i) => expect(Math.abs(w.start - at[i])).toBeLessThan(by)); };
// ನಮಸ್ಕಾರ ಮೈಸೂರು … ಕನ್ನಡ
const KN: Said[] = [{ tok: 0, at: 0.5 }, { tok: 1, at: 0.8 }, { tok: 2, at: 1.1 }, { tok: 3, at: 1.5 }, { tok: 4, at: 1.8 }, { tok: 5, at: 2.1 }, { tok: 6, at: 4 }, { tok: 7, at: 4.3 }, { tok: 8, at: 4.6 }];
const KN_TEXT = 'ನಮಸ್ಕಾರ ಮೈಸೂರು ಕನ್ನಡ', KN_AT = [0.5, 1.5, 4];

describe('CTC models', () => {
  it('writes whole Kannada words at the moments they are said', async () => {
    const ws = await all(await rig(CTC, 'kn'), whistle(KN, 6), 'kn');
    expect(say(ws)).toBe(KN_TEXT); near(ws, KN_AT, 0.05); for (const w of ws) { expect(w.p).toBeGreaterThan(0.8); expect(w.end).toBeGreaterThan(w.start + 0.5); }
  });
  it('hears a doubled token twice and a held one once', async () => {
    const ws = await all(await rig(CTC, 'kn'), whistle([{ tok: 0, at: 0.5 }, { tok: 5, at: 0.9 }, { tok: 5, at: 1.2 }], 2), 'kn'); expect(say(ws)).toBe('ನಮರುರು');
  });
  it('runs an encoder and a head over log-mel, and keeps languages apart', async () => {
    const x = whistle(KN, 6); for (const tight of [false, true]) {
      const kn = await all(await rig(CONFORMER, 'kn', tight), x, 'kn'); expect(say(kn)).toBe(KN_TEXT); near(kn, KN_AT, 0.06);
      const ta = await all(await rig(CONFORMER, 'ta', tight), x, 'ta'); expect(ta.length).toBe(9); expect(ta[0].text).toBe('ம');
    }
  });
});

describe('the sentence model', () => {
  const words = async () => new Pieces(await readFile(new URL('./fixtures/speech/words.json', import.meta.url), 'utf8'));
  it('cuts a text into the likeliest pieces, and takes unknown letters in one', async () => { const p = await words(); expect(p.cut('ನಮಸ್ಕಾರ  ಮೈಸೂ')).toEqual([1, 2, 4, 3]); expect(p.cut('ಮೈಕಕಸೂ')).toEqual([2, 4, 0, 3]); expect(p.cut('ಮೈ\u200cಸೂ')).toEqual([2, 4, 3]); });
  it('gives every text its own chance, whatever it is asked together with', async () => {
    const r = await rig(SENSIBLE, 'kn'), s = new Sense(r.g, 'sense.kn', await words()), texts = ['ನಮಸ್ಕಾರ ಮೈಸೂ', 'ನಮಸ್ಕಾರ', 'ಮೈ', 'ಸೂ', 'ನಮಸ್ಕಾರ ಮೈ'];
    for (const together of [1, 2, 5]) expect(await s.chance(texts, together)).toEqual([-44, -1, -3, -41, -4]);
  });
  it('chooses the reading people would write, unless the sound is clear', async () => {
    // Token 5 is dear to the sentence model, token 8 is not.
    const r = await rig(SENSIBLE, 'kn'), h = r.h as Ctc, s = new Sense(r.g, 'sense.kn', await words()), ids = async (p: number) => h.judge([[4, 1], [5, p], [6, 1]].map(([k, v]) => Float32Array.from({ length: 17 }, (_, i) => Math.log(i === k ? v : k === 5 && i === 8 ? 1 - v : 1e-30))), s);
    expect(await ids(0.9)).toEqual([4, 8, 6]); expect(await ids(1)).toEqual([4, 5, 6]);
  });
  it('keeps the times of the words, also with one graph open at a time', async () => { for (const tight of [false, true]) { const ws = await all(await rig(SENSIBLE, 'kn', tight), whistle(KN, 6), 'kn'); expect(say(ws)).toBe(KN_TEXT); near(ws, KN_AT, 0.05); } });
});

describe('Whisper models', () => {
  // "ಕನ್ನಡ" from three tokens that each hold half letters, then "the big house." and "cats"
  const S: Said[] = [{ tok: 0, at: 0.4 }, { tok: 1, at: 0.7 }, { tok: 2, at: 1 }, { tok: 6, at: 1.6 }, { tok: 7, at: 1.9 }, { tok: 8, at: 2.2 }, { tok: 9, at: 2.5 }, { tok: 11, at: 4.2 }, { tok: 12, at: 4.5 }], TEXT = 'ಕನ್ನಡ the big house. cats', AT = [0.4, 1.6, 1.9, 2.2, 4.2];
  it('decodes with its cache, joins half letters, and times words from where it listened', async () => {
    const r = await rig(WHISPER, 'kn'), ws = await all(r, whistle(S, 6), 'kn', 28);
    expect(say(ws)).toBe(TEXT); near(ws, AT, 0.08);
  });
  it('does the same with one graph open at a time, and with a wider search', async () => {
    const r = await rig(WHISPER, 'kn', true); expect(say(await all(r, whistle(S, 6), 'kn', 28))).toBe(TEXT); expect(say(await all(r, whistle(S, 6), 'kn', 28, { careful: true }))).toBe(TEXT);
  });
  it('places words by the speech it found when a model does not show where it listened', async () => {
    const r = await rig(WHISPER, 'kn'), g = await r.g.get('decoder'); g.outputs = g.outputs.filter((n) => !n.startsWith('cross'));
    const ws = await all(r, whistle(S, 6), 'kn', 28); expect(say(ws)).toBe(TEXT); expect(ws[0].start).toBeCloseTo(0.4, 1); expect(ws[4].start).toBeCloseTo(4.2, 1); ws.forEach((w, i) => { if (i) expect(w.start).toBeGreaterThanOrEqual(ws[i - 1].end - 1e-6); });
  });
});

describe('long sound', () => {
  it('loses and doubles nothing over two minutes with few pauses, whatever the kind of model', async () => {
    let seed = 11; const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    // Words of one to three tokens, spoken almost without a stop, so that cuts fall in the middle of speech.
    const starts = [0, 3, 6, 9, 13], said: Said[] = [], words: string[] = [], at: number[] = [], texts = ['ನಮ', 'ಸ್ಕಾ', 'ರ', 'ಮೈ', 'ಸೂ', 'ರು', 'ಕ', 'ನ್ನ', 'ಡ', 'ಅ', 'ರ', 'ಮ', 'ನೆ', 'ನೀ', 'ರು', 'ಗೆ'];
    for (let t = 0.6; t < 118;) { const s = starts[rnd(5)], n = 1 + rnd(3); at.push(t); let w = ''; for (let k = 0; k < n && s + k < 16; k++) { said.push({ tok: s + k, at: t }); w += texts[s + k]; t += 0.28; } words.push(w); t += rnd(25) === 0 ? 1.5 : 0.06; }
    const x = whistle(said, 121);
    for (const [m, long] of [[CTC, 9], [CTC, 20], [CONFORMER, 12]] as const) {
      const ws = await all(await rig(m, 'kn'), x, 'kn', long);
      expect(ws.map((w) => w.text)).toEqual(words); near(ws, at, 0.09);
    }
  }, 60000);
  it('counts from where the clip begins in its file', async () => near(await all(await rig(CTC, 'kn'), whistle(KN, 6), 'kn', 20, { from: 100 }), KN_AT.map((t) => t + 100), 0.05));
  it('writes nothing for silence, hiss and hum', async () => {
    const r = await rig(CTC, 'kn'); let s = 5; const noise = (a: number) => Float32Array.from({ length: 10 * RATE }, () => { s = (s * 16807) % 2147483647; return (s / 2147483647 - 0.5) * a; });
    expect(await all(r, new Float32Array(10 * RATE), 'kn')).toEqual([]); expect(await all(r, noise(0.002), 'kn')).toEqual([]); expect(await all(r, noise(0.3), 'kn')).toEqual([]);
    expect(await all(r, Float32Array.from({ length: 10 * RATE }, (_, i) => 0.1 * Math.sin((2 * Math.PI * 50 * i) / RATE)), 'kn')).toEqual([]);
  });
});

describe('the list of models', () => {
  const part = (path: string, size = 5) => ({ parts: [{ path, size, sha256: 'a'.repeat(64) }] }), two = { v: 1, models: [{ ...CTC, id: 'big', memoryMB: 900, scores: { kn: { wer: 0.2, cer: 0.04 } } }, { ...CTC, id: 'small', scores: { kn: { wer: 0.3, cer: 0.08 } } }, { ...CTC, id: 'chip', languages: ['ta'], webgpu: 'needed' }] } as Manifest;
  const choose = (lang: string, webgpu: boolean, memoryMB: number) => { const c = pick(two, lang, { webgpu, memoryMB }); return c.model?.id ?? c.why; };
  it('chooses the best that fits the device and says why there is none', () => expect([choose('kn', false, 1000), choose('kn', false, 500), choose('kn', false, 5), choose('ta', false, 500), choose('ta', true, 500), choose('ml', true, 500)]).toEqual(['big', 'small', 'memory', 'webgpu', 'chip', 'none']));
  it('refuses entries that would fail later', () => { expect(() => readManifest(two)).not.toThrow(); for (const bad of [{ files: {} }, { type: 'rnn' }, { languages: [] }, { ctc: { blank: 0 } }, { files: { ...CTC.files, vocab: part('../x') } }]) expect(() => readManifest({ v: 1, models: [{ ...CTC, ...bad }] })).toThrow(); });
  it('counts only what the chosen language needs', () => expect(sizeOf({ ...CTC, files: { model: part('m'), vocab: part('v'), 'spelling.kn': part('k', 7), 'spelling.ta': part('t', 9), 'sense.kn': part('s', 20), 'sense.kn.words': part('w', 3), 'sense.ta': part('u', 50) } }, 'kn')).toBe(40));
  it('knows the size of the runtime', async () => { for (const [k, f] of [['cpu', 'ort-wasm-simd-threaded.wasm'], ['gpu', 'ort-wasm-simd-threaded.asyncify.wasm']] as const) expect((await stat(new URL(`../node_modules/onnxruntime-web/dist/${f}`, import.meta.url))).size).toBe(RUNTIME[k]); });
});
