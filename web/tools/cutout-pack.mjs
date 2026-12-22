// Puts the object cut-out (Meta EdgeTAM, Apache 2.0) into the app. Its files are too large for git, so they are copied in here
// and checked against the fingerprints in public/models/cutout/manifest.json, which is in git.
//   node tools/cutout-pack.mjs --from=FOLDER/cutout            copies the files that are missing or different
//   node tools/cutout-pack.mjs --from=FOLDER/cutout --note     writes the manifest anew, for other files
// Every file is one part of at most 10 MB, fetched on first use and then kept (src/ai/speech/shelf.ts).
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const flag = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), from = flag('from'), dir = path.join(import.meta.dirname, '../public/models/cutout'), file = path.join(dir, 'manifest.json');
if (!from) { console.error('node tools/cutout-pack.mjs --from=FOLDER [--note]'); process.exit(2); }
const NAMES = ['constants.json', 'vision_encoder.onnx', 'mask_decoder.onnx', 'memory_encoder.onnx', 'memory_attention.onnx'], look = (f) => { const b = fs.readFileSync(f); return { size: b.length, sha256: createHash('sha256').update(b).digest('hex') }; };
if (process.argv.includes('--note')) fs.writeFileSync(file, `${JSON.stringify({ v: 1, sizes: Object.fromEntries([256, 512].map((s) => [s, NAMES.map((n) => ({ path: `${s}/${n}`, ...look(path.join(from, `${s}/${n}`)) }))])) }, null, 1)}\n`);
let n = 0;
for (const p of Object.values(JSON.parse(fs.readFileSync(file, 'utf8')).sizes).flat()) {
  const src = path.join(from, p.path), out = path.join(dir, p.path), q = look(src);
  if (q.size !== p.size || q.sha256 !== p.sha256) { console.error(`${p.path} is not the file the manifest names.`); process.exit(1); }
  if (fs.existsSync(out) && look(out).sha256 === p.sha256) continue;
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.copyFileSync(src, out); n += q.size;
}
console.log(`Copied ${(n / 1e6).toFixed(1)} MB.`);
