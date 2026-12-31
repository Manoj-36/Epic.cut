// TinyASR in the list of models, and, when its files are on this computer (TINYASR=folder made by tools/speech-pack.mjs),
// the real engine through the app's own path.
import { describe, expect, it } from 'vitest';
import { listen, hearing, longest } from '../src/ai/speech/listen.ts';
import { type Manifest, pick, readManifest } from '../src/ai/speech/manifest.ts';
import { relaxed } from '../src/ai/speech/tinyasr.ts';
// @ts-expect-error the tests run in Node, whose types the app does not install
import { readFile } from 'node:fs/promises';
// @ts-expect-error the same
import process from 'node:process';
import { CTC } from './standins.ts';

const part = (path: string) => ({ parts: [{ path, size: 5, sha256: 'a'.repeat(64) }] });
const TINY = { id: 'tiny', type: 'tinyasr', name: 'TinyASR', languages: ['kn', 'ta'], sampleRate: 16000, licence: 'Apache 2.0', precision: '4 bit', webgpu: 'no', memoryMB: 400, maxSeconds: 20, first: true, scores: { kn: { wer: 0.19, cer: 0.06 } }, files: { engine: part('e'), 'engine.simd': part('s'), model: part('m'), vad: part('v') } };

describe('TinyASR in the list', () => {
  it('is a model of its own kind, with its engine and files', () => {
    expect(() => readManifest({ v: 1, models: [TINY] })).not.toThrow();
    for (const f of ['engine.simd', 'model', 'vad']) { const files = { ...TINY.files } as Record<string, unknown>; delete files[f]; expect(() => readManifest({ v: 1, models: [{ ...TINY, files }] })).toThrow(); }
  });
  it('is chosen before a model with better scores when it says so', () => {
    const m = { v: 1, models: [{ ...CTC, id: 'ctc', scores: { kn: { wer: 0.18, cer: 0.04 } } }, TINY] } as Manifest;
    expect(pick(m, 'kn', { webgpu: false, memoryMB: 1000 }).model?.id).toBe('tiny');
    expect(pick({ v: 1, models: [m.models[0], { ...TINY, first: undefined }] } as Manifest, 'kn', { webgpu: false, memoryMB: 1000 }).model?.id).toBe('ctc');
  });
  it('knows whether the engine with relaxed SIMD can run', () => expect(typeof relaxed()).toBe('boolean'));
});

const dir = process.env.TINYASR as string | undefined;
describe.skipIf(!dir)('the real engine', () => {
  it('writes nothing for silence and hum, and words for speech', async () => {
    const list = readManifest(JSON.parse(await readFile(`${dir}/manifest.json`, 'utf8'))), m = list.models.find((x) => x.type === 'tinyasr' && x.languages.includes('kn'))!;
    const read = async (f: string) => { const bs: Uint8Array[] = await Promise.all(m.files[f].parts.map((p) => readFile(`${dir}/${p.path}`))); const out = new Uint8Array(bs.reduce((n: number, b: Uint8Array) => n + b.length, 0)); let at = 0; for (const b of bs) { out.set(b, at); at += b.length; } return out; };
    const h = await hearing(m, null, read, 'kn'), hear = async (x: Float32Array) => { const ws = []; for await (const b of listen(h, { from: 0, to: x.length / 16000, lang: 'kn', longest: longest(m, 'kn'), sound: async (a, z) => x.slice(Math.round(a * 16000), Math.round(z * 16000)) })) ws.push(...b.words); return ws; };
    expect(await hear(new Float32Array(5 * 16000))).toEqual([]);
    expect(await hear(Float32Array.from({ length: 5 * 16000 }, (_, i) => 0.1 * Math.sin((2 * Math.PI * 50 * i) / 16000)))).toEqual([]);
    if (process.env.TINYASR_CLIP) {
      const b = await readFile(process.env.TINYASR_CLIP), x = new Float32Array(b.buffer, b.byteOffset, b.length / 4), ws = await hear(x);
      expect(ws.length).toBeGreaterThan(3); for (const w of ws) { expect(w.end).toBeGreaterThanOrEqual(w.start); expect(w.end).toBeLessThanOrEqual(x.length / 16000 + 0.5); }
    }
  }, 120000);
});
