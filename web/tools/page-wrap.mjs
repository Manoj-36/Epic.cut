// Turns the files of a built page that some hosts do not give to everybody into text (see src/core/wrapped.ts): name.onnx becomes name.onnx.txt.
//   node tools/page-wrap.mjs DIR
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { widen } from './speech-wrap.mjs';
const dir = process.argv[2]; if (!dir) throw new Error('node tools/page-wrap.mjs DIR');
let n = 0, was = 0, now = 0; for (const e of readdirSync(dir, { recursive: true, withFileTypes: true })) {
  const f = join(e.parentPath, e.name); if (!e.isFile() || !/\.(onnx|bin|gz)$/.test(e.name) || f.includes('models/speech/')) continue;
  const b = readFileSync(f), t = widen(gzipSync(b, { level: 9 })); writeFileSync(`${f}.txt`, t); rmSync(f); n++; was += b.length; now += t.length;
}
console.log(`${n} files, ${(was / 1e6).toFixed(0)} MB are ${(now / 1e6).toFixed(0)} MB as text`);
