// The language of whistles that tools/speech_standins.py teaches its graphs, and a way to run them in Node.
import * as ort from 'onnxruntime-web/wasm';
import { WHISPER_MEL, RATE } from '../src/ai/speech/dsp.ts';
import { Graphs, type Ort } from '../src/ai/speech/graphs.ts';
import { hearing } from '../src/ai/speech/listen.ts';
import type { CtcModel, ModelFile, SpeechModel, WhisperModel } from '../src/ai/speech/manifest.ts';
import tones from './fixtures/speech/tones.json';
// @ts-expect-error the tests run in Node, whose types the app does not install
import { readFile } from 'node:fs/promises';

const dir = new URL('./fixtures/speech/', import.meta.url), file = (f: string) => ({ parts: [{ path: f, size: 1, sha256: '0'.repeat(64) }] }) as ModelFile;
const base = { name: 'stand-in', sampleRate: 16000, licence: 'none', precision: 'fp32', webgpu: 'yes', memoryMB: 10, scores: {} } as const;
export const CTC: CtcModel = { ...base, id: 'ctc', type: 'ctc', languages: ['kn'], files: { model: file('ctc.onnx'), vocab: file('vocab-ctc.json') }, ctc: { blank: 0, space: '▁', frame: 0.02, even: false } };
/** The same with a sentence model that finds the letters ಸೂ very unlikely. */
export const SENSIBLE: CtcModel = { ...CTC, id: 'sensible', files: { ...CTC.files, 'sense.kn': file('sense.onnx'), 'sense.kn.words': file('words.json') }, ctc: { ...CTC.ctc, sense: { weight: 1 } } };
export const CONFORMER: CtcModel = { ...base, id: 'conformer', type: 'ctc', languages: ['kn', 'ta'], files: { encoder: file('enc.onnx'), head: file('head.onnx'), vocab: file('vocab.json') }, mel: WHISPER_MEL, ctc: { blank: 16, space: '▁', frame: 0.02, columns: { kn: [[0, 17]], ta: [[17, 34]] } } };
export const WHISPER: WhisperModel = { ...base, id: 'whisper', type: 'whisper', languages: ['kn', 'en'], files: { encoder: file('whisper-enc.onnx'), decoder: file('whisper-dec.onnx'), tokenizer: file('tokenizer.json') }, mel: WHISPER_MEL, whisper: { alignmentHeads: [[0, 1]] } };

export const rig = async (m: SpeechModel, lang: string, tight = false) => {
  ort.env.wasm.numThreads = 1;
  const read = async (f: string) => new Uint8Array(await readFile(new URL(m.files[f].parts[0].path, dir)));
  const g = new Graphs(ort as unknown as Ort, m, read, false, tight);
  return { h: await hearing(m, g, read, lang), g };
};

export interface Said { tok: number; at: number }
/** Whistles tokens at given moments over a little noise. */
export const whistle = (said: Said[], secs: number, noise = 0.0006, len = tones.tone) => {
  let seed = 3; const x = Float32Array.from({ length: Math.round(secs * RATE) }, () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * noise; });
  for (const { tok, at } of said) { const s = Math.round(at * RATE), n = Math.round(len * RATE), f = tones.tones[tok]; for (let i = 0; i < n && s + i < x.length; i++) if (s + i >= 0) x[s + i] += 0.25 * Math.sin((2 * Math.PI * f * i) / RATE) * Math.min(1, i / 160, (n - i) / 160); }
  return x;
};
