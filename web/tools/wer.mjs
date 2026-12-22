// Measures a speech model that is in public/models/speech, with the very code the app runs (on the processor, one thread).
//   node tools/wer.mjs MODEL LANG LIST [--save="name of the set"] [--careful] [--show] [--max=N] [--dir=public/models/speech]
// LIST: a text file with one line per clip, "path<tab>what is said". Paths count from the list. Needs ffmpeg.
// --save writes the numbers into the manifest; the captions panel shows them to people.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as ort from 'onnxruntime-web/wasm';
import { Graphs } from '../src/ai/speech/graphs.ts';
import { hearing, listen, longest } from '../src/ai/speech/listen.ts';
import { readManifest, sizeOf } from '../src/ai/speech/manifest.ts';
import { score } from './score.mjs';

const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || true]; }));
const [id, lang, list] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!list) { console.error('node tools/wer.mjs MODEL LANG LIST [--save="name of the set"] [--careful] [--show] [--max=N]'); process.exit(2); }
const dir = path.resolve(String(flags.dir ?? path.join(import.meta.dirname, '../public/models/speech'))), file = path.join(dir, 'manifest.json'), manifest = readManifest(JSON.parse(fs.readFileSync(file, 'utf8')));
const m = manifest.models.find((x) => x.id === id);
if (!m) { console.error(`No model "${id}". There are: ${manifest.models.map((x) => x.id).join(', ') || 'none'}`); process.exit(2); }

const RATE = 16000, read = async (f) => new Uint8Array(Buffer.concat(m.files[f].parts.map((p) => fs.readFileSync(path.join(dir, p.path)))));
const wave = (f) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-map', '0:a:0', '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 2e9 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))); };
// The engine's own memory never shrinks, so its size at the end is its most.
let heap = null; const M = WebAssembly.Memory; WebAssembly.Memory = class extends M { constructor(d) { super(d); heap = this; } };
ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
const t0 = performance.now(), h = await hearing(m, new Graphs(ort, m, read, false, true), read, lang);
const lines = fs.readFileSync(list, 'utf8').split(/\r?\n/).filter((l) => l.includes('\t')).slice(0, +(flags.max ?? Infinity)), pairs = [];
let heard = 0, spent = 0;
for (const l of lines) {
  const [f, ...rest] = l.split('\t'), x = wave(path.resolve(path.dirname(list), f)), words = [], a = performance.now();
  for await (const b of listen(h, { from: 0, to: x.length / RATE, lang, longest: longest(m, lang), careful: !!flags.careful, sound: async (s, e) => x.slice(Math.round(s * RATE), Math.round(e * RATE)) })) words.push(...b.words);
  spent += (performance.now() - a) / 1000; heard += x.length / RATE; pairs.push([rest.join(' '), words.map((w) => w.text).join(' ')]);
  if (flags.show) console.log(`${f}\n  said:    ${rest.join(' ')}\n  written: ${pairs.at(-1)[1]}`);
}
const s = score(pairs), pct = (v) => `${(v * 100).toFixed(1)}%`;
console.log(`${m.id}, ${lang}: WER ${pct(s.wer)}, CER ${pct(s.cer)} over ${s.clips} clips, ${s.words} words, ${heard.toFixed(0)} s of sound`);
console.log(`${(heard / spent).toFixed(1)} times as fast as the sound, opened and done in ${((performance.now() - t0) / 1000).toFixed(1)} s, memory of the engine ${heap ? Math.round(heap.buffer.byteLength / 1e6) : '?'} MB, files ${(sizeOf(m, lang) / 1e6).toFixed(1)} MB`);
if (flags.save) { (m.scores ??= {})[lang] = { wer: +s.wer.toFixed(4), cer: +s.cer.toFixed(4), clips: s.clips, ...(flags.save === true ? {} : { set: flags.save }) }; fs.writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`); console.log('Saved in the manifest.'); }
