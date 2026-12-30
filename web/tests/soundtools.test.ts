// Noise reduction, audio effects, loudness and the limiter, measured on the mix itself: the same code that plays and exports.
import { describe, expect, it } from 'vitest';
import { type Clip, type Project, clipEnd, newClip, newProject, newTrack } from '../src/core/model.ts';
import * as ops from '../src/core/ops.ts';
import { VOICES } from '../src/core/voices.ts';
import { Fft } from '../src/engine/fft.ts';
import { CEILING, Limiter, Loudness } from '../src/engine/loud.ts';
import { Mixer } from '../src/engine/mixer.ts';
import { made } from '../src/engine/voices.ts';

const R = 48000;
let seed = 3; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1; };
const wave = (s: number, f: (t: number, i: number) => number) => Float32Array.from({ length: Math.round(s * R) }, (_, i) => f(i / R, i));
/** Something like talk: a buzz through mouth shapes, in syllables, with a pause. */
const talk = (s: number, hz = 130) => { let p = 0; const x = wave(s, (t) => { p += (hz * (1 + 0.12 * Math.sin(9 * t))) / R; let v = 0; if (p >= 1) { p -= 1; v = 1; } return (v + rnd() * 0.02) * (t % 1.7 > 1.35 ? 0 : Math.max(0, Math.sin(Math.PI * 4 * t)) ** 0.5); }), y = new Float32Array(x.length); for (const [f, bw, g] of [[600, 90, 1], [1400, 120, 0.5], [2600, 160, 0.25]]) { const r = Math.exp((-Math.PI * bw) / R), c = 2 * r * Math.cos((2 * Math.PI * f) / R); let a = 0, b = 0; for (let i = 0; i < x.length; i++) { const v = x[i] + c * a - r * r * b; b = a; a = v; y[i] += v * g * 0.02; } } let m = 0; for (const v of y) m = Math.max(m, Math.abs(v)); return y.map((v) => (v / m) * 0.6); };
const reader = (x: Float32Array) => ({ rate: R, ensure: async () => {}, sample: (a: number, st: number, n: number, L: Float32Array, Q: Float32Array, o = 0) => { for (let i = 0; i < n; i++) { const p = (a + i * st) * R, k = Math.floor(p + 1e-6), f = Math.max(0, p - k), v = (x[k] ?? 0) * (1 - f) + (x[k + 1] ?? 0) * f; L[o + i] = v; Q[o + i] = v; } } });
const project = (x: Float32Array, o: Partial<Clip> = {}): [Project, Clip] => { const p = newProject(), c = newClip('audio', { assetId: 'a', dur: x.length / R, span: x.length / R, ...o }); p.tracks.push({ ...newTrack('audio'), clips: [c] }); return [p, c]; };
const play = async (x: Float32Array, p: Project, from = 0, dur = x.length / R, block = 4800) => { const m = new Mixer(() => reader(x) as never), n = Math.round(dur * R), l = new Float32Array(n), r = new Float32Array(n); for (let f = 0; f < n; f += block) { const k = Math.min(block, n - f); await m.prepare(p, from + f / R, k / R); const [a, b] = m.mix(p, Math.round(from * R) + f, k); l.set(a, f); r.set(b, f); } return [l, r]; };
const run = (x: Float32Array, o: Partial<Clip>) => play(x, project(x, o)[0]);
const loud = ([l, r]: Float32Array[]) => { const m = new Loudness(); for (let o = 0; o + 480 <= l.length; o += 480) m.push(l.subarray(o, o + 480), r.subarray(o, o + 480)); return m.value(); };
const rms = (x: Float32Array, a = 0, b = x.length / R) => { let e = 0; const i = Math.round(a * R), j = Math.round(b * R); for (let k = i; k < j; k++) e += x[k] * x[k]; return Math.sqrt(e / (j - i)); };
const db = (v: number) => 20 * Math.log10(v + 1e-9), top = (xs: Float32Array[]) => Math.max(...xs.map((x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
/** Share of the power between two frequencies, in dB. */
const band = (x: Float32Array, a: number, b: number) => { const n = 4096, f = new Fft(n); let s = 0, all = 0; for (let o = 0; o + n <= x.length; o += n / 2) { const re = Float64Array.from({ length: n }, (_, i) => x[o + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n))), im = new Float64Array(n); f.run(re, im); for (let k = 1; k < n / 2; k++) { const e = re[k] ** 2 + im[k] ** 2, h = (k * R) / n; all += e; if (h >= a && h < b) s += e; } } return 10 * Math.log10(s / all + 1e-12); };
/** The strongest frequency. */
const tone = (x: Float32Array) => { const n = 16384, f = new Fft(n), o = (x.length - n) >> 1, re = Float64Array.from({ length: n }, (_, i) => x[o + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n))), im = new Float64Array(n); f.run(re, im); let best = 0, k0 = 0; for (let k = 1; k < n / 2; k++) { const e = re[k] ** 2 + im[k] ** 2; if (e > best) { best = e; k0 = k; } } return (k0 * R) / n; };
const apart = (a: Float32Array, b: Float32Array) => { let d = 0, e = 0; for (let i = 0; i < a.length; i++) { d += (a[i] - b[i]) ** 2; e += a[i] ** 2; } return 10 * Math.log10(d / (e + 1e-12) + 1e-15); };

describe('audio effects', () => {
  const x = talk(3.4), dry = async () => loud(await run(x, {}));
  it('each one is made, stays finite and under the top, and as loud as the sound it is laid on', { timeout: 120000 }, async () => {
    expect(new Set(VOICES.map((v) => v.id))).toEqual(new Set(made)); expect(VOICES.length).toBeGreaterThanOrEqual(45); expect(new Set(VOICES.map((v) => v.name)).size).toBe(VOICES.length);
    const was = await dry(), off: string[] = [];
    for (const v of VOICES) for (const k of [undefined, 1]) { const y = await run(x, { voice: v.id, voiceAmount: k }), d = loud(y) - was; if (!(top(y) <= 1) || !y[0].every(Number.isFinite) || Math.abs(d) > 5) off.push(`${v.id} ${k ?? 'start'}: ${d.toFixed(1)} LU, top ${top(y).toFixed(2)}`); }
    expect(off).toEqual([]);
  });
  it('they do what their names say', { timeout: 60000 }, async () => {
    const a = wave(2, (t) => 0.3 * Math.sin(2 * Math.PI * 440 * t)), hiss = wave(2.4, () => rnd() * 0.2), hit = wave(4, (_, i) => (i < 40 ? 0.9 : 0)), one = async (s: Float32Array, voice: string, o: Partial<Clip> = {}) => (await run(s, { voice, ...o }));
    // higher and lower
    for (const [id, f] of [['kid', 440 * 2 ** (4.5 / 12)], ['high', 638], ['deep', 326], ['giant', 440 * 2 ** (-7.2 / 12)]] as const) expect(tone((await one(a, id))[0]) / f, id).toBeCloseTo(1, 1);
    for (const st of [-12, -5, 7, 12]) expect(Math.abs(12 * Math.log2(tone((await one(a, 'pitch', { voiceAmount: 0.5 + st / 24 }))[0]) / 440) - st), `pitch ${st}`).toBeLessThan(0.25);
    // small speakers have neither lows nor highs, a wall lets only lows through
    for (const id of ['telephone', 'megaphone', 'walkie', 'gramophone']) { const y = (await one(hiss, id))[0]; expect(band(y, 0, 200), `${id} low`).toBeLessThan(-17); expect(band(y, 6500, 24000), `${id} high`).toBeLessThan(-17); }
    const flat = [band(hiss, 0, 150), band(hiss, 5000, 24000)]; for (const id of ['muffled', 'underwater']) expect(band((await one(hiss, id))[0], 3000, 24000), id).toBeLessThan(-20);
    for (const id of ['bass', 'sub']) expect(band((await one(hiss, id))[0], 0, 150) - flat[0], id).toBeGreaterThan(5); expect(band((await one(talk(2), 'treble'))[0], 5000, 24000) - band(talk(2), 5000, 24000)).toBeGreaterThan(5);
    // how long a clap hangs in the room: seconds until the rest is 40 dB down
    const hang = async (id: string, o: Partial<Clip> = {}) => { const [l] = await one(hit, id, o); let all = 0; for (const v of l) all += v * v; let s = 0; for (let i = l.length - 1; i >= 0; i--) { s += l[i] ** 2; if (s > all * 1e-4) return i / R; } return 0; };
    const room = await hang('room'), hall = await hang('hall'), church = await hang('cathedral'), cave = await hang('cave'); expect(room).toBeLessThan(0.7); expect(hall).toBeGreaterThan(room * 1.8); expect(church).toBeGreaterThan(hall); expect(church).toBeGreaterThan(1.8); expect(cave).toBeGreaterThan(1.2);
    expect(await hang('hall', { voiceMore: 1 })).toBeGreaterThan(await hang('hall', { voiceMore: 0 }));
    // an echo comes back when the slider says
    for (const m of [0.2, 0.8]) { const [l] = await one(hit, 'echo', { voiceMore: m }), at = 0.08 + m * 0.4; expect(rms(l, at, at + 0.01)).toBeGreaterThan(rms(l, at - 0.03, at - 0.01) * 20); }
    // up and down, round the head
    const tr = (await one(a, 'tremolo', { voiceAmount: 1, voiceMore: 0.25 }))[0], level = Array.from({ length: 100 }, (_, i) => rms(tr, 0.5 + i * 0.01, 0.51 + i * 0.01)); expect(Math.min(...level)).toBeLessThan(Math.max(...level) * 0.08); let turns = 0; const mid = (Math.max(...level) + Math.min(...level)) / 2; for (let i = 1; i < 100; i++) if (level[i - 1] < mid && level[i] >= mid) turns++; expect(turns).toBe(5);
    const [ol, or] = await one(wave(8, () => rnd() * 0.2), 'orbit', { voiceAmount: 1, voiceMore: 1 }); expect(db(rms(or, 0.5, 0.75) / rms(ol, 0.5, 0.75))).toBeGreaterThan(6); expect(db(rms(ol, 1.75, 2) / rms(or, 1.75, 2))).toBeGreaterThan(6);
    // a whisper has no tone left, a machine always the same one
    const v = talk(3, 200), pure = (y: Float32Array, hz: number) => { const h = [1, 2, 3, 4]; return h.reduce((s, k) => s + 10 ** (band(y, hz * k - 14, hz * k + 14) / 10), 0) / h.reduce((s, k) => s + 10 ** (band(y, hz * (k + 0.5) - 14, hz * (k + 0.5) + 14) / 10), 0); };
    expect(pure((await one(v, 'whisper', { voiceAmount: 1 }))[0], 200)).toBeLessThan(2.5); expect(pure((await one(talk(3, 160), 'android', { voiceAmount: 1, voiceMore: 30 / 130 }))[0], 100)).toBeGreaterThan(8);
    // few steps
    const crushed = (await one(a, 'arcade', { voiceAmount: 1 }))[0]; expect(band(crushed, 1000, 24000) - band(a, 1000, 24000)).toBeGreaterThan(20);
  });
  it('the same whatever the length of the blocks, and from the middle as from the start', { timeout: 60000 }, async () => {
    const y = talk(5), bad: string[] = [];
    for (const o of [{ voice: 'ghost' }, { voice: 'vinyl' }, { voice: 'cathedral' }, { voice: 'android' }, { voice: 'orbit' }, { clean: 0.8 }, { voice: 'none', enhance: 0.6 }, { clean: 1, voice: 'megaphone', even: { to: -14, gain: 2 } }] as Partial<Clip>[]) {
      const [p] = project(y, o), a = (await play(y, p))[0], b = (await play(y, p, 0, 5, 1601))[0], c = (await play(y, p, 3.313, 1))[0]; let d = 0; for (let i = 240; i < a.length - 240; i++) d = Math.max(d, Math.abs(a[i] - b[i])); // the few milliseconds of fade at each end follow the blocks const m = apart(a.slice(Math.round(3.313 * R), Math.round(3.313 * R) + R), c); if (d > 1e-6 || m > -28) bad.push(`${JSON.stringify(o)} blocks ${d} middle ${m.toFixed(0)} dB`);
    }
    expect(bad).toEqual([]);
  });
  it('a cut in the clip is not heard', async () => {
    const y = talk(4); for (const o of [{ voice: 'cathedral' }, { clean: 0.8, enhance: 0.5 }] as Partial<Clip>[]) { const [p, c] = project(y, o), a = (await play(y, p))[0]; ops.split(p, c.id, 1.777); ops.split(p, p.tracks[1].clips[1].id, 2.9); expect(p.tracks[1].clips.length).toBe(3); expect(clipEnd(p.tracks[1].clips[2])).toBeCloseTo(4, 5); expect(apart(a, (await play(y, p))[0])).toBeLessThan(-60); }
  });
});

describe('loudness', () => {
  it('measures as the standard asks', () => {
    // EBU Tech 3341, cases 1, 2 and 4 in short: a tone at -23 dBFS on both sides reads -23 LUFS, and quiet stretches do not count.
    const read = (parts: [number, number][]) => loud((() => { const x = new Float32Array(parts.reduce((s, [t]) => s + t, 0) * R); let i = 0; for (const [t, d] of parts) for (let k = 0; k < t * R; k++, i++) x[i] = 10 ** (d / 20) * Math.sin((2 * Math.PI * 1000 * i) / R); return [x, x]; })());
    for (const [parts, want] of [[[[8, -23]], -23], [[[8, -33]], -33], [[[4, -36], [16, -23], [4, -36]], -23], [[[4, -72], [16, -23], [4, -72]], -23]] as [[number, number][], number][]) expect(Math.abs(read(parts) - want)).toBeLessThan(0.1);
  });
  it('brings quiet and loud clips to the wish within half a unit, with nothing over the top', { timeout: 60000 }, async () => {
    const y = talk(6), off: string[] = [];
    for (const k of [0.02, 0.2, 1.5]) for (const to of [-23, -16, -14]) for (const o of [{}, { voice: 'telephone' }, { enhance: 0.6 }] as Partial<Clip>[]) { const x = y.map((v) => v * k), [p, c] = project(x, o), r = (await new Mixer(() => reader(x) as never).loudness(p, c, to, CEILING))!; c.even = { to, gain: r.gain }; const z = await play(x, p), got = loud(z); if (Math.abs(got - to) > 0.5 || top(z) > 0.9) off.push(`${k} ${to} ${JSON.stringify(o)}: ${got.toFixed(2)} top ${top(z).toFixed(2)} gain ${r.gain.toFixed(1)}`); }
    expect(off).toEqual([]);
  });
  it('ten times as loud does not crackle', async () => {
    const x = wave(2, (t) => 0.5 * Math.sin(2 * Math.PI * 300 * t)), [l] = await run(x, { volume: 10, guard: true }); expect(top([l])).toBeLessThanOrEqual(0.85); expect(band(l.slice(R / 2), 500, 24000)).toBeLessThan(-50);
    const m = new Limiter(), a = wave(1, () => rnd() * 6), b = a.slice(); m.run(a, b, a.length); expect(top([a])).toBeLessThanOrEqual(CEILING + 1e-4);
  });
});

describe('noise reduction', () => {
  it('hiss, hum and a fan alone go down, a voice stays', { timeout: 60000 }, async () => {
    const down = async (x: Float32Array) => db(rms((await run(x, { clean: 0.8 }))[0], 1.5, 3) / rms(x, 1.5, 3));
    expect(await down(wave(3, () => rnd() * 0.05))).toBeLessThan(-20); expect(await down(wave(3, (t) => 0.05 * Math.sin(2 * Math.PI * 50 * t) + 0.03 * Math.sin(2 * Math.PI * 150 * t) + rnd() * 0.004))).toBeLessThan(-15);
    let z = 0; expect(await down(wave(3, () => { z += (rnd() - z) * 0.08; return z * 0.2; }))).toBeLessThan(-15);
    const v = talk(3); expect(Math.abs(db(rms((await run(v, { clean: 0.8 }))[0]) / rms(v)))).toBeLessThan(3);
  });
});
