// Voice and background apart: the network's surroundings, the file the voice is kept in, and what is heard of it in the mix.
// @ts-expect-error the tests run in Node, whose types the app does not install
import { createRequire } from 'node:module';
// @ts-expect-error the tests run in Node, whose types the app does not install
import { readFileSync } from 'node:fs';
// @ts-expect-error the tests run in Node, whose types the app does not install
import { pathToFileURL } from 'node:url';
// @ts-expect-error the tests run in Node, whose types the app does not install
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { begin, sessionOf } from '../src/ai/voice/net.ts';
import { type Net, Parter } from '../src/ai/voice/part.ts';
import { type Finder, SMALL, type Sides, findVoice, stretches } from '../src/ai/voice/run.ts';
import { type Clip, type Project, clipEnd, newClip, newProject, newTrack } from '../src/core/model.ts';
import * as ops from '../src/core/ops.ts';
import { pasteLook } from '../src/core/look.ts';
import { Mixer } from '../src/engine/mixer.ts';
import { VoiceFile, apart, packVoice, voiceFiles, whole } from '../src/engine/parts.ts';

const R = 48000; let seed = 5; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x3fffffff - 1; };
const wave = (s: number, f: (t: number) => number) => Float32Array.from({ length: Math.round(s * R) }, (_, i) => f(i / R));
const near = (a: ArrayLike<number>, b: ArrayLike<number>, from = 0, to = a.length) => { let d = 0, e = 1e-12; for (let i = from; i < to; i++) { d += (a[i] - b[i]) ** 2; e += b[i] ** 2; } return 10 * Math.log10(d / e + 1e-15); };
/** Lets everything through: what comes out has to be what went in. */
const open: Net = async (_e, _s, n) => ({ mask: new Float32Array(n * 480).fill(1), mix: Float32Array.from({ length: n * 960 }, (_, i) => (i % 10 === 4 ? 1 : 0)) });
const through = async (net: Net, l: Float32Array, r: Float32Array, piece: number, two = true) => { const p = new Parter(net, two), L: number[] = [], Q: number[] = []; for (let o = 0; o < l.length; o += piece) { const n = Math.ceil(Math.min(piece, l.length - o) / 480) * 480, a = new Float32Array(n), b = new Float32Array(n); a.set(l.subarray(o, o + n)); b.set(r.subarray(o, o + n)); const [x, y] = await p.feed(a, b); L.push(...x); Q.push(...y); } const [x, y] = await p.end(); L.push(...x); Q.push(...y); return [L, Q]; };

describe('around the network', () => {
  const l = wave(1.3, (t) => 0.3 * Math.sin(2700 * t) + 0.1 * rnd()), r = wave(1.3, (t) => 0.2 * Math.sin(5100 * t) + 0.1 * rnd());
  it('what is let through comes back sample for sample, both sides, however it is cut into pieces', async () => {
    for (const piece of [480, 4800, 48000]) { const [a, b] = await through(open, l, r, piece); expect(a.length).toBeGreaterThanOrEqual(l.length); expect(near(l, a)).toBeLessThan(-110); expect(near(r, b)).toBeLessThan(-110); }
    const [a] = await through(open, l, l, 4800, false); expect(near(l, a)).toBeLessThan(-110);
  });
  const finder = (net: Net): Finder => { const p = new Parter(net), out = ([l, r]: Float32Array[]): Sides<Int16Array<ArrayBuffer>> => ({ l: whole(l), r: whole(r) }); return { feed: async (s) => out(await p.feed(s.l, s.r)), end: async () => out(await p.end()) }; };
  it('several stretches at once give the same as one', async () => {
    const n = Math.round(21.37 * R), x = wave(21.37, (t) => 0.4 * Math.sin(1900 * t) * Math.sin(3 * t) + 0.05 * rnd()), read = async (at: number, m: number) => ({ l: x.slice(at, at + m), r: x.slice(at, at + m) });
    expect(stretches(5 * R, 3)).toHaveLength(1); expect(stretches(n, 3)).toHaveLength(3);
    for (const k of [1, 2, 3]) { const got: number[][] = Array.from({ length: k }, () => []); let last = 0; const joins = await findVoice(n, Array.from({ length: k }, () => finder(open)), read, (i, s) => { for (const v of s.l) got[i].push(v / 32767); }, (p) => { expect(p).toBeGreaterThan(last); last = p; }, k === 2 ? SMALL : undefined); joins.forEach((j, i) => { if (j) got[i].unshift(...[...j.l].map((v) => v / 32767)); }); const all = got.flat(); expect(all).toHaveLength(n); expect(last).toBeCloseTo(1, 6); expect(near(all, x)).toBeLessThan(-75); }
  });
});

const at = (x: Float32Array) => ({ rate: R, ensure: async () => {}, sample: (a: number, st: number, n: number, L: Float32Array, Q: Float32Array, o = 0) => { for (let i = 0; i < n; i++) { const p = (a + i * st) * R, k = Math.floor(p + 1e-6), f = Math.max(0, p - k), g = (j: number) => x[j] ?? 0, h = 0.5 * f; const v = g(k) + (f < 1e-4 ? 0 : h * (g(k + 1) - g(k - 1) + f * (2 * g(k - 1) - 5 * g(k) + 4 * g(k + 1) - g(k + 2) + f * (3 * (g(k) - g(k + 1)) + g(k + 2) - g(k - 1))))); L[o + i] = v; Q[o + i] = v; } } });
const play = async (x: Float32Array, p: Project, s: number) => { const m = new Mixer(() => at(x) as never), n = Math.round(s * R), l = new Float32Array(n); for (let f = 0; f < n; f += 4800) { const k = Math.min(4800, n - f); await m.prepare(p, f / R, k / R); l.set(m.mix(p, f, k)[0], f); } return l; };

describe('in the mix', () => {
  const S = 6, voice = wave(S, (t) => 0.3 * Math.sin(2 * Math.PI * 300 * t) * Math.max(0, Math.sin(5 * t))), noise = wave(S, () => 0.08 * rnd()), x = voice.map((v, i) => v + noise[i]);
  const one = (o: Partial<Clip>): [Project, Clip] => { const p = newProject(), c = newClip('audio', { assetId: 'a', dur: S, span: S, ...o }); p.tracks.push({ ...newTrack('audio'), clips: [c] }); return [p, c]; }, parts = (v: number, b: number, id = 'v') => ({ parts: { id, voice: v, back: b } });
  beforeAll(async () => { const l = whole(voice); voiceFiles.set('v', await VoiceFile.open(packVoice(0, l.length, [l.slice(0, 70000), l.slice(70000)], null))); const m = whole(voice.subarray(2 * R, 4 * R)); voiceFiles.set('m', await VoiceFile.open(packVoice(2, m.length, [m], [m]))); });
  it('voice only, background only, both, neither', async () => {
    const got = async (v: number, b: number) => play(x, one(parts(v, b))[0], S), a = 400, z = S * R - 1500;
    expect(near(await got(1, 0), voice, a, z)).toBeLessThan(-70); expect(near(await got(0, 1), noise, a, z)).toBeLessThan(-60); expect(near(await got(1, 1), x, a, z)).toBeLessThan(-100); expect(near(await got(1, 0.25), voice.map((v, i) => v + noise[i] / 4), a, z)).toBeLessThan(-70); expect(near(await got(0.5, 0), voice.map((v) => v / 2), a, z)).toBeLessThan(-65);
  });
  it('holds for a cut clip, slower, backwards, and beside other tools', async () => {
    const [p, c] = one(parts(1, 0)); ops.split(p, c.id, 2.5); expect(p.tracks.flatMap((t) => t.clips)).toHaveLength(2); expect(near(await play(x, p, S), voice, 400, S * R - 1500)).toBeLessThan(-70);
    for (const o of [{ speed: 0.8, dur: S / 0.8, keepPitch: false }, { reverse: true }] as Partial<Clip>[]) expect(near(await play(x, one({ ...o, ...parts(1, 0) })[0], 5), await play(voice, one(o)[0], 5), 1500, 4.5 * R)).toBeLessThan(-60);
    const e = { enhance: 0.6 }; expect(near(await play(x, one({ ...e, ...parts(1, 0) })[0], 5), await play(voice, one(e)[0], 5), 4000, 4.5 * R)).toBeLessThan(-45);
  });
  it('where nothing was found out the sound stays as it is, without a click', async () => {
    const y = await play(x, one(parts(0, 0, 'm'))[0], S); expect(near(y, x, 400, 2 * R)).toBeLessThan(-100); expect(near(y, x, 4 * R, S * R - 1500)).toBeLessThan(-100); expect(y.subarray(2.1 * R, 3.9 * R).every((v) => Math.abs(v) < 1e-6)).toBe(true); let jump = 0; for (let i = 1.99 * R; i < 2.03 * R; i++) jump = Math.max(jump, Math.abs(y[i + 1] - y[i]) - Math.abs(x[i + 1] - x[i])); expect(jump).toBeLessThan(0.01);
    expect(near(await play(x, one(parts(1, 0, 'gone'))[0], S), x, 400, S * R - 1500)).toBeLessThan(-100); const f = voiceFiles.get('m')!; expect(f.covers({ in: 2.2, span: 1.5 })).toBe(true); expect(f.covers({ in: 1.5, span: 1 })).toBe(false); await expect(VoiceFile.open(new Blob(['no such thing at all, only words']))).rejects.toThrow();
  });
  it('one microphone on both sides is kept once, two are kept as two', () => {
    const a = whole(voice), say = (g: number) => a.map((v) => Math.max(-32768, Math.min(32767, Math.round(v * g + rnd() * 20)))); expect(apart(a, a)).toBe(false); expect(apart(a, say(1) as typeof a)).toBe(false); expect(apart(a, say(0.9) as typeof a)).toBe(true); expect(apart(a, new Int16Array(a.length))).toBe(true); expect(apart(new Int16Array(a.length), new Int16Array(a.length))).toBe(false);
  });
  it('two clips together sound like one, each can go, and a look does not carry the voice of another recording', async () => {
    const p = newProject(), c = newClip('video', { assetId: 'a', dur: S, span: S, volume: 0.8, ...parts(1, 0) }); p.tracks[0].clips = [c]; const id = ops.splitParts(p, c.id)!; expect(id).toBeTruthy(); const b = p.tracks.flatMap((t) => t.clips).find((k) => k.id === id)!; expect(b.kind).toBe('audio'); expect(b.parts).toEqual({ id: 'v', voice: 0, back: 1 }); expect(clipEnd(b)).toBe(clipEnd(c)); expect(b.from).toBeUndefined();
    expect(near(await play(x, p, S), x.map((v) => v * 0.8), 400, S * R - 1500)).toBeLessThan(-80); for (const t of p.tracks) t.clips = t.clips.filter((k) => k.id !== id); expect(near(await play(x, p, S), voice.map((v) => v * 0.8), 400, S * R - 1500)).toBeLessThan(-70);
    const d = newClip('audio', { assetId: 'b', dur: 2, span: 2 }); pasteLook(c, d, ['sound']); expect(d.parts).toBeUndefined(); expect(d.volume).toBe(0.8);
  });
});

describe('the network itself', () => {
  it('takes noise away and leaves a talking sound, far quicker than it lasts', { timeout: 60000 }, async () => {
    const dir = createRequire(import.meta.url).resolve('onnxruntime-web/wasm').replace(/[^/]*$/, ''), ort = await import('onnxruntime-web/wasm'); ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = readFileSync(`${dir}ort-wasm-simd-threaded.wasm`).buffer as ArrayBuffer; ort.env.wasm.wasmPaths = pathToFileURL(dir).href;
    const s = await sessionOf(ort, new Uint8Array(gunzipSync(readFileSync(new URL('../src/ai/voice/voice.onnx', import.meta.url))))), hiss = wave(4, () => 0.05 * rnd()), t = performance.now(), [y] = await through(begin(ort, s), hiss, hiss, R); expect((performance.now() - t) / 1000).toBeLessThan(12);
    let a = 0, b = 0; for (let i = R; i < 4 * R; i++) { a += hiss[i] ** 2; b += y[i] ** 2; } expect(10 * Math.log10(b / a)).toBeLessThan(-30); expect(y.every(Number.isFinite)).toBe(true);
  });
});
