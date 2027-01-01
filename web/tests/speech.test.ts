import { describe, expect, it } from 'vitest';
import mel from './fixtures/mel.json';
import { Fourier, NEMO_MEL, RATE, WHISPER_MEL, evenWave, logMel, to16k } from '../src/ai/speech/dsp.ts';
import { Cutter, type Piece } from '../src/ai/speech/cutter.ts';
import { Ctc, align, beamSearch, greedy } from '../src/ai/speech/ctc.ts';
import { alike, writes } from '../src/ai/speech/languages.ts';
import type { Graphs } from '../src/ai/speech/graphs.ts';
import { Spelling } from '../src/ai/speech/spelling.ts';
import { CTC } from './standins.ts';
import { stitch } from '../src/ai/speech/stitch.ts';
import { estimate, loops, readVocab, snap, stuck } from '../src/ai/speech/text.ts';
import { timeWarp } from '../src/ai/speech/whisper.ts';
import type { Word } from '../src/core/words.ts';

interface Ref { shape: [number, number]; at: [number, number, number][]; mean: number; std: number }
const ref = mel as unknown as { seconds: number; samples: number; first: number[]; whisper80: Ref; whisper128: Ref; nemo: Ref; nemoZero: Ref };
/** The same sound tools/mel_reference.py makes. */
const wave = (n: number) => { let seed = 1; return Float32Array.from({ length: n }, (_, i) => { seed = (seed * 16807) % 2147483647; const t = i / RATE; let x = 0; for (let k = 1; k < 9; k++) x += Math.sin(2 * Math.PI * (140 * k * t + 30 * k * t * t)) / k; return 0.12 * x * (0.55 + 0.45 * Math.sin(2 * Math.PI * 3 * t)) + 0.02 * (seed / 2147483647 - 0.5); }); };
const same = (got: { data: Float32Array; frames: number }, want: Ref, within: number) => {
  expect(got.data.length / got.frames).toBe(want.shape[0]); expect(got.frames).toBe(want.shape[1]);
  let worst = 0; for (const [m, t, v] of want.at) worst = Math.max(worst, Math.abs(got.data[m * got.frames + t] - v));
  expect(worst).toBeLessThan(within);
  const mean = got.data.reduce((a, b) => a + b, 0) / got.data.length; expect(mean).toBeCloseTo(want.mean, 4);
};

describe('what the model hears', () => {
  const x = wave(ref.samples);
  it('starts from the same sound', () => ref.first.forEach((v, i) => expect(x[i]).toBeCloseTo(v, 6)));
  it('matches a plain Fourier transform', () => {
    for (const n of [400, 512]) {
      const f = new Fourier(n), a = Float64Array.from({ length: n }, (_, i) => Math.sin(i * 0.3) + (i % 7) * 0.1), b = Float64Array.from({ length: n }, (_, i) => Math.cos(i * 1.1)), pa = new Float64Array(n / 2 + 1), pb = new Float64Array(n / 2 + 1);
      f.power(a, b, pa, pb);
      const slow = (s: Float64Array, k: number) => { let r = 0, q = 0; for (let i = 0; i < n; i++) { r += s[i] * Math.cos((2 * Math.PI * k * i) / n); q -= s[i] * Math.sin((2 * Math.PI * k * i) / n); } return r * r + q * q; };
      for (const k of [0, 1, 19, 77, n / 2]) { expect(pa[k]).toBeCloseTo(slow(a, k), 6); expect(pb[k]).toBeCloseTo(slow(b, k), 6); }
    }
  });
  it("equals Whisper's own log-mel, 80 and 128 bands", () => { same(logMel(x, WHISPER_MEL, 30 * RATE), ref.whisper80, 2e-4); same(logMel(x, { ...WHISPER_MEL, mels: 128 }, 30 * RATE), ref.whisper128, 2e-4); });
  it("equals NeMo's log-mel, both kinds of edge", () => { same(logMel(x, NEMO_MEL), ref.nemo, 2e-3); same(logMel(x, { ...NEMO_MEL, edge: 'zero' }), ref.nemoZero, 2e-3); });
  it('evens out a plain wave', () => { const y = evenWave(x), m = y.reduce((a, b) => a + b, 0) / y.length; expect(m).toBeCloseTo(0, 5); expect(y.reduce((a, b) => a + b * b, 0) / y.length).toBeCloseTo(1, 4); });
});

describe('bringing sound to 16 kHz', () => {
  const tone = (hz: number, rate: number, s = 0.5) => Float32Array.from({ length: Math.round(rate * s) }, (_, i) => Math.sin((2 * Math.PI * hz * i) / rate));
  const loud = (x: Float32Array) => Math.sqrt(x.subarray(400, -400).reduce((a, b) => a + b * b, 0) / (x.length - 800));
  it('keeps speech and removes what would fold back', () => {
    for (const r of [48000, 44100, 22050]) {
      const y = to16k(tone(1000, r), r); expect(y.length).toBe(8000);
      const w = tone(1000, RATE); let d = 0; for (let i = 200; i < 7800; i++) d = Math.max(d, Math.abs(y[i] - w[i])); expect(d).toBeLessThan(2e-3);
      if (r > 24000) expect(loud(to16k(tone(10500, r), r))).toBeLessThan(1e-3);
    }
    expect(loud(to16k(tone(700, 8000), 8000))).toBeCloseTo(Math.SQRT1_2, 2);
  });
  it('gives the same samples in pieces as in one go', () => {
    const r = 44100, x = tone(440, r, 1), whole = to16k(x, r), a = 0.3, m = 0.01; // 0.3 s lies on a sample of both rates
    const part = to16k(x.subarray(Math.round((a - m) * r), Math.round(0.8 * r)), r, m, 4000); let d = 0; for (let i = 0; i < 4000; i++) d = Math.max(d, Math.abs(part[i] - whole[4800 + i])); expect(d).toBeLessThan(1e-5);
  });
});

describe('finding speech', () => {
  /** A voice: overtones that swell and fade like syllables. */
  const voice = (on: [number, number][], secs: number, noise = 0.002) => { let s = 9; return Float32Array.from({ length: secs * RATE }, (_, i) => { s = (s * 16807) % 2147483647; const t = i / RATE; let v = (s / 2147483647 - 0.5) * noise * 2; if (on.some(([a, b]) => t >= a && t < b)) for (let k = 1; k < 20; k++) v += (0.1 / k ** 0.7) * Math.sin(2 * Math.PI * 130 * k * t) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * t)); return v; }); };
  const pieces = (x: Float32Array, long: number, step = 0.7) => { const c = new Cutter(5, long), out: Piece[] = []; let p; for (let i = 0; i < x.length; i += step * RATE) { c.push(x.slice(i, i + step * RATE)); while ((p = c.next())) out.push(p); } c.end(); while ((p = c.next())) out.push(p); return out; };
  it('finds the edges of talk over quiet and over loud background noise', () => {
    for (const n of [0.0005, 0.02]) { const r = pieces(voice([[1, 2.5], [5, 6]], 8, n), 20).map((p) => [p.from - 5, p.to - 5]); expect(r.length).toBe(2); [1, 2.5, 5, 6].forEach((t, i) => expect(Math.abs(r[i >> 1][i % 2] - t)).toBeLessThan(0.12)); }
  });
  it('finds a voice that was recorded far too quietly, and nothing in quiet hiss', () => {
    const r = pieces(voice([[1, 2.5], [5, 6]], 8, 0.001).map((v) => v / 500), 20); expect(r.length).toBe(2); expect(Math.abs(r[0].from - 6)).toBeLessThan(0.12);
    expect(pieces(voice([], 8, 0.5).map((v) => v / 500), 20)).toEqual([]);
  });
  it('keeps short pauses inside a piece and never cuts inside a word when it can wait', () => {
    const on: [number, number][] = Array.from({ length: 30 }, (_, i) => [i * 2 + 0.5, i * 2 + 2.1]), ps = pieces(voice(on, 61), 14);
    expect(ps.length).toBeLessThan(7); for (const p of ps) { expect(p.open).toBe(false); expect(p.x.length / RATE).toBeLessThan(15); expect(on.some(([a, b]) => p.to - 5 > a + 0.1 && p.to - 5 < b - 0.1)).toBe(false); }
  }, 30000);
  it('cuts endless talk with an overlap, leaves nothing out, and forgets old sound', () => {
    const ps = pieces(voice([[0.5, 100]], 101), 20); expect(ps.length).toBeGreaterThan(4);
    ps.forEach((p, i) => { expect(p.x.length / RATE).toBeLessThan(23); expect(p.at).toBeLessThanOrEqual(p.from); if (i) { expect(p.from).toBeCloseTo(ps[i - 1].to, 1); expect(p.at).toBeLessThan(ps[i - 1].to - 1); } expect(p.open).toBe(i < ps.length - 1); });
    expect(ps.at(-1)!.to - 5).toBeGreaterThan(99.8);
  }, 30000);
});

describe('joining pieces', () => {
  const w = (text: string, start: number, end: number): Word => ({ text, start, end });
  it('joins where both heard the same words', () => {
    const a = [w('ನಾನು', 8, 8.4), w('ಇಂದು', 8.5, 9), w('ಮೈಸೂರಿಗೆ', 9.1, 9.8), w('ಹೋಗು', 9.9, 10.6)], b = [w('ದು', 8.8, 9), w('ಮೈಸೂರಿಗೆ', 9.15, 9.8), w('ಹೋಗುತ್ತೇನೆ', 9.9, 10.7), w('ನಾಳೆ', 11, 11.4)];
    expect(stitch(a, b, 9.6, 1.2).map((x) => x.text)).toEqual(['ನಾನು', 'ಇಂದು', 'ಮೈಸೂರಿಗೆ', 'ಹೋಗುತ್ತೇನೆ', 'ನಾಳೆ']);
  });
  it('neither doubles nor loses a word that sits on the cut', () => {
    expect(stitch([w('a', 1, 2), w('mysuru', 9.8, 10.15)], [w('mysore', 9.9, 10.3), w('z', 11, 12)], 10, 1).map((x) => x.text).length).toBe(3);
    expect(stitch([w('a', 1, 2), w('lost', 9.9, 10.3)], [w('found', 10.6, 11)], 10, 1).map((x) => x.text)).toEqual(['a', 'lost', 'found']);
    expect(stitch([], [w('b', 10.6, 11)], 10, 1).length).toBe(1); expect(stitch([w('a', 1, 2)], [], 10, 1).length).toBe(1);
  });
  it('gets the truth back from pieces that each blur the words at their edges', () => {
    let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let doubled = 0, lost = 0, all = 0;
    for (let k = 0; k < 300; k++) {
      const truth: Word[] = []; for (let t = 0; t < 20; ) { const d = 0.15 + rnd() * 0.5; truth.push(w(`w${Math.floor(rnd() * 12)}`, t, t + d)); t += d + rnd() * 0.15; }
      const cut = 8 + rnd() * 4, hear = (from: number, to: number) => truth.filter((q) => q.end > from + 0.05 && q.start < to - 0.05).map((q) => ({ ...q, text: q.start < from || q.end > to ? `${q.text}x` : q.text, start: Math.max(from, q.start + (rnd() - 0.5) * 0.12), end: Math.min(to, q.end + (rnd() - 0.5) * 0.12) }));
      const got = stitch(hear(0, cut + 1.2), hear(cut - 1.2, 22), cut, 1.2); all += truth.length;
      if (got.length > truth.length) doubled++; if (got.length < truth.length) lost++;
      expect(got.map((x) => x.text)).toEqual(truth.map((x) => x.text));
    }
    expect([doubled, lost, all > 5000]).toEqual([0, 0, true]);
  });
});

describe('text from tokens', () => {
  it('notices loops in any script, and leaves honest Kannada alone', () => {
    const kn = 'ನಮಸ್ಕಾರ ಎಲ್ಲರಿಗೂ ಸ್ವಾಗತ ಇಂದು ನಾವು ಮೈಸೂರಿನ ಅರಮನೆಯನ್ನು ನೋಡಲು ಹೋಗುತ್ತಿದ್ದೇವೆ ಅಲ್ಲಿ ದಸರಾ ಹಬ್ಬದ ಸಿದ್ಧತೆಗಳು ನಡೆಯುತ್ತಿವೆ';
    expect(loops(kn)).toBeLessThan(2); expect(loops('The quick brown fox jumps over the lazy dog and then it goes home to sleep for a while.')).toBeLessThan(2);
    expect(loops('ಧನ್ಯವಾದಗಳು '.repeat(12))).toBeGreaterThan(2.4); expect(loops('thank you very much '.repeat(9))).toBeGreaterThan(2.4); expect(loops('ha')).toBe(1);
  });
  it('finds where a loop began', () => { expect(stuck([1, 2, 3, 4, 5, 6, 7, 5, 6, 7, 5, 6, 7, 5, 6, 7, 5, 6, 7])).toBe(7); expect(stuck([1, 2, 3, 1, 2, 3])).toBe(-1); expect(stuck([])).toBe(-1); });
  it('reads every kind of vocabulary file', () => {
    expect(readVocab('{"a":0,"b":1}').get(1)).toBe('b'); expect(readVocab('["x","y"]').get(1)).toBe('y'); expect(readVocab('{"kn":["ಕ"],"ta":["க"]}', 'ta').get(0)).toBe('க');
    expect(readVocab('<blk> 0\n▁ಕ 1\n').get(1)).toBe('▁ಕ'); expect(readVocab('a\nb\n').get(1)).toBe('b');
  });
  it('pulls words out of silence', () => {
    const s = snap([{ text: 'a', start: 0, end: 1.2 }, { text: 'b', start: 1.2, end: 3.4 }, { text: 'c', start: 3.4, end: 5 }], [[1, 2], [3.3, 4]]);
    expect(s[0].start).toBe(1); expect(s[1].end).toBeLessThanOrEqual(2.1); expect(s[2].end).toBeCloseTo(4.1);
  });
  it('gives a pause to nobody when it has to guess', () => { const e = estimate(['aaa', 'bbb', 'ccc', 'ddd'], [[1, 2], [5, 6]]); expect(e.map((w) => w.start)).toEqual([1, 1.5, 5, 5.5]); });
});

describe('searches', () => {
  const rows = (ps: number[][]) => ps.map((p) => Float32Array.from(p, Math.log));
  it('counts all ways of saying the same thing', () => {
    // The best single way is "nothing", but "a" is likelier over all its ways.
    const r = rows([[0.6, 0.4], [0.6, 0.4]]); expect(greedy(r, 0)).toEqual([]); expect(beamSearch(r, 0, 4)).toEqual([1]);
  });
  it('agrees with trying everything', () => {
    let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 40; k++) {
      const p = Array.from({ length: 5 }, () => { const q = [rnd(), rnd(), rnd()], t = q[0] + q[1] + q[2]; return q.map((v) => v / t); }), sums = new Map<string, number>();
      for (let c = 0; c < 243; c++) { let v = 1, last = 0; const ids: number[] = []; for (let t = 0, x = c; t < 5; t++, x = Math.floor(x / 3)) { const i = x % 3; v *= p[t][i]; if (i && i !== last) ids.push(i); last = i; } sums.set(ids.join(), (sums.get(ids.join()) ?? 0) + v); }
      expect(beamSearch(rows(p), 0, 60).join()).toBe([...sums].sort((a, b) => b[1] - a[1])[0][0]);
    }
  });
  it('lets spelling decide between letters that sound the same', () => {
    // A spelling file that knows "a", "b" and the space, and that b follows a.
    const list = (es: [number[], number][]) => es.map(([ids, v]) => [Spelling.print(ids, 0, ids.length), v * 16]).sort((a, b) => a[0] - b[0]);
    const lists = [list([[[1], 2], [[2], 2], [[3], 6]]), [], list([[[2, 3], 0.1]]), list([[[2], 1]])], gaps = (l: number[][]) => { const out = [0, 0, 0, 0]; let p = 0; for (const [k] of l) { let v = k - p; p = k; do { const c = v % 128; v = Math.floor(v / 128); out.push(v ? c | 128 : c); } while (v); } return out; };
    const head = [...new TextEncoder().encode(JSON.stringify({ order: 2, symbols: ['|', ' ', 'a', 'b'], sizes: lists.map((l) => l.length) }))], b = Uint8Array.from([0x45, 0x43, 0x4c, 0x4d, head.length & 255, head.length >> 8, 0, 0, ...head, ...lists.flatMap(gaps), ...lists.flatMap((l) => l.map((x) => x[1]))]);
    const s = new Spelling(b); expect(s.chance([2, 3])).toBeCloseTo(-0.1, 1); expect(s.chance([2, 2])).toBeCloseTo(-3); expect(s.chance([1, 3])).toBeCloseTo(-6); expect(s.symbols('ab')).toEqual([2, 3]); expect(s.symbols('7')).toBe(null);
    const r = rows([[0.02, 0.96, 0.01, 0.01], [0.02, 0.44, 0.42, 0.12], [0.97, 0.01, 0.01, 0.01]]), guide = { spelling: s, tokens: [null, [2], [3], [1]], weights: { weight: 1, bonus: 0.5 } };
    expect(beamSearch(r, 0, 8)).toEqual([1]); expect(beamSearch(r, 0, 8, 14, guide)).toEqual([1, 2]);
    expect(beamSearch(rows([[0.1, 0.1, 0.1, 0.7], [0.1, 0.7, 0.1, 0.1]]), 0, 8, 14, guide)[0]).not.toBe(3);
  });
  it('keeps each language to its own letters', () => { expect([writes('kn', 'ಕ'), writes('kn', 'క'), writes('kn', '7'), writes('kn', 'k'), writes('en', "it's"), writes('ja', 'か')]).toEqual([true, false, true, false, true, true]); });
  it('knows the same sound in the other Indian scripts', () => {
    const first = (l: string, s: string) => [...s].map((c) => alike(l, c)[0] ?? '-').join('');
    expect(first('kn', 'नमस्कार')).toBe('ನಮಸ್ಕಾರ'); expect(first('kn', 'నమస్కారం')).toBe('ನಮಸ್ಕಾರಂ'); expect(first('hi', 'ಕನ್ನಡ')).toBe('कन्नड'); expect(first('te', 'ಮೈಸೂರು')).toBe('మైసూరు');
    expect(first('kn', 'ಕa7।')).toBe('----'); expect(first('en', 'क')).toBe('-'); expect(alike('ta', 'ಗ')).toContain('க'); expect(alike('kn', 'ॉ')).toContain('ಾ');
  });
  it('writes Kannada in Kannada letters when the model hears it in others', () => {
    // Half of the sounds come out in Hindi and Telugu letters, as real models do with everyday Kannada; Latin letters stay out.
    const vocab = ['<pad>', ' ', 'ನ', 'न', 'మ', 'ಮ', 'k', 'ಕ', 'ஷ'], says = ['न', '', 'మ', ' ', 'ಮ', '', 'न', 'k', ''];
    const t = Float32Array.from(says.flatMap((s) => vocab.map((v, i) => (s ? (v === s ? 6 : 0) : i ? 0 : 6))));
    const h = new Ctc({ tight: false } as Graphs, { ...CTC, ctc: { blank: 0, space: ' ', frame: 0.02, own: true } }, new Map(vocab.map((v, i) => [i, v])), 'kn'), p: Piece = { x: new Float32Array(9 * 320), at: 0, from: 0, to: 0.18, runs: [[0, 0.18]], open: false }, rows = h.rows(t, [9, 9], p, 'kn');
    expect(h.read(rows, greedy(rows, 0), p).map((w) => w.text).join(' ')).toBe('ನಮ ಮನ');
  });
  it('takes a letter in many seconds of sound for no speech, and a short answer for speech', () => {
    const h = new Ctc({ tight: false } as Graphs, CTC, new Map([[0, '<pad>'], [1, '▁ಹಾ']]), 'kn'), rows = Array.from({ length: 450 }, (_, i) => Float32Array.from(i === 20 ? [0.1, 0.9] : [0.99, 0.01], Math.log)), hear = (secs: number) => h.read(rows, [1], { x: new Float32Array(9 * RATE), at: 0, from: 0, to: 9, runs: [[0.2, 0.2 + secs]], open: false }).map((w) => w.text);
    expect(hear(8)).toEqual([]); expect(hear(0.6)).toEqual(['ಹಾ']);
  });
  it('finds when known tokens were said', () => {
    const r = rows([[0.9, 0.05, 0.05], [0.1, 0.8, 0.1], [0.1, 0.8, 0.1], [0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8], [0.9, 0.05, 0.05]]);
    expect(align(r, [1, 1, 2], 0).map((a) => [a.from, a.to])).toEqual([[1, 2], [4, 4], [5, 5]]);
  });
  it('follows attention that moves forward', () => {
    const m = [0, 1, 2, 3].map((i) => Float32Array.from({ length: 40 }, (_, t) => (t >= i * 10 && t < i * 10 + 10 ? 1 : -0.3))); expect(timeWarp(m, 40)).toEqual([0, 10, 20, 30]);
  });
});
