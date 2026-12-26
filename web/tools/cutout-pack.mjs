// Puts the object cut-out (Meta EdgeTAM, Apache 2.0) into the app. Its files are too large for git, so they are copied in here
// and checked against the fingerprints in public/models/cutout/manifest.json, which is in git.
//   node tools/cutout-pack.mjs --from=FOLDER/cutout/v3            copies the files that are missing or different
//   node tools/cutout-pack.mjs --from=FOLDER/cutout/v3 --note     writes the manifest anew, for other files
// They travel packed (tools/pack-models.py).
// Every file is one part of at most 6 MB, fetched on first use and then kept (src/ai/speech/shelf.ts).
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const flag = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), from = flag('from'), dir = path.join(import.meta.dirname, '../public/models/cutout'), file = path.join(dir, 'manifest.json');
if (!from) { console.error('node tools/cutout-pack.mjs --from=FOLDER [--note]'); process.exit(2); }
const look = (f) => { const b = fs.readFileSync(f); return { size: b.length, sha256: createHash('sha256').update(b).digest('hex') }; };
// The part that looks at the picture is the same for all sizes; one with 16-bit sums serves graphics chips that have them.
const SHARED = ['encoder.bin', 'encoder-f16.bin'], NAMES = ['constants.json', 'decoder.bin', 'memory-encoder.bin', 'memory-attention.bin'], source = (p) => path.join(from, p.replace(/^shared\//, ''));
if (process.argv.includes('--note')) fs.writeFileSync(file, `${JSON.stringify({ v: 2, shared: SHARED.map((n) => ({ path: `shared/${n}`, ...look(source(`shared/${n}`)) })), sizes: Object.fromEntries([512, 768, 1024].map((s) => [s, NAMES.map((n) => ({ path: `${s}/${n}`, ...look(source(`${s}/${n}`)) }))])) }, null, 1)}\n`);
let n = 0;
const list = JSON.parse(fs.readFileSync(file, 'utf8'));
for (const p of [...list.shared, ...Object.values(list.sizes).flat()]) {
  const src = source(p.path), out = path.join(dir, p.path), q = look(src);
  if (q.size !== p.size || q.sha256 !== p.sha256) { console.error(`${p.path} is not the file the manifest names.`); process.exit(1); }
  if (fs.existsSync(out) && look(out).sha256 === p.sha256) continue;
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.copyFileSync(src, out); n += q.size;
}
console.log(`Copied ${(n / 1e6).toFixed(1)} MB.`);
