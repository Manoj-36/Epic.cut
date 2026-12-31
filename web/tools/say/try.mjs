// Reads the lines of a list ("path<tab>text") aloud into sound files, with the app's own code: node tools/say/try.mjs LANG LIST OUT_FOLDER [--voice=charvi] [--max=N] [--speed=1]
// OUT_FOLDER/list.tsv then goes to tools/wer.mjs: how much of it does the caption model understand?
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import * as ort from 'onnxruntime-web/wasm';
import { Speaker, SAY_RATE } from '../../src/ai/say/net.ts'; import { linesOf } from '../../src/ai/say/read.ts'; import { Latin } from '../../src/ai/say/latin.ts'; import * as letters from '../../src/ai/say/letters.ts';
const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || true]; })), [lang, list, out] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (flags.way) for (const p of String(flags.way).split(',')) { const [k, v] = p.split(':'); letters.WAY[lang][k] = v; }
ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error'; const file = new Uint8Array(zlib.gunzipSync(fs.readFileSync(new URL('../../src/ai/say/say.bin', import.meta.url)))), s = await Speaker.open(ort, file), latin = new Latin(s.english);
const wav = (x, f) => { const b = Buffer.alloc(44 + x.length * 2); b.write('RIFF'); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SAY_RATE, 24); b.writeUInt32LE(SAY_RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40); x.forEach((v, i) => b.writeInt16LE(Math.round(v * 32767), 44 + i * 2)); fs.writeFileSync(f, b); };
fs.mkdirSync(out, { recursive: true }); const rows = []; let took = 0, long = 0;
for (const [i, l] of fs.readFileSync(list, 'utf8').split(/\r?\n/).filter((x) => x.includes('\t')).slice(0, +(flags.max ?? Infinity)).entries()) {
  const text = l.split('\t')[flags.col ? +flags.col : 1], t = performance.now(), parts = []; for (const x of linesOf(text, lang, latin)) { const r = await s.say(x.line, { lang, voice: String(flags.voice ?? 'charvi'), speed: +(flags.speed ?? 1) }); parts.push(r.sound, new Float32Array(3600)); if (flags.show) console.log(x.text, x.line.ids.length, r.words.map((w) => w.toFixed(1)).join(' ')); }
  const all = new Float32Array(parts.reduce((a, p) => a + p.length, 0)); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } took += performance.now() - t; long += all.length / SAY_RATE; wav(all, path.join(out, `${i}.wav`)); rows.push(`${i}.wav\t${text}`);
}
fs.writeFileSync(path.join(out, 'list.tsv'), rows.join('\n')); console.log(`${long.toFixed(1)} s of speech in ${(took / 1000).toFixed(1)} s`);
