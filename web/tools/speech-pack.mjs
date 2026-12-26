// Puts a speech model into the app: cuts its files into parts, notes size and fingerprint of each, and writes the manifest.
//   node tools/speech-pack.mjs RECIPE.json [--from=FOLDER] [--dir=public/models/speech]      adds or replaces the model
//   node tools/speech-pack.mjs --remove=ID
// The recipe is the model's entry in the manifest, with plain paths (from FOLDER, else the recipe's own) in place of parts:
//   "files": { "model": "model.onnx", "model.data": { "path": "model.onnx.data", "external": "model.onnx.data" }, "vocab": "vocab.json", "spelling.kn": "kn.eclm" }
// A file may name the size of its own parts in bytes: { "path": "pc.onnx", "part": 29000000 }.
// docs/captions.md has whole examples.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { readManifest, sizeOf } from '../src/ai/speech/manifest.ts';

const PART = 20e6; // small enough for every host, and a broken download loses little
const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=')]; })), from = process.argv.slice(2).find((a) => !a.startsWith('--'));
if (!from && !flags.remove) { console.error('node tools/speech-pack.mjs RECIPE.json [--from=FOLDER] | --remove=ID'); process.exit(2); }
const dir = path.resolve(flags.dir ?? path.join(import.meta.dirname, '../public/models/speech')), file = path.join(dir, 'manifest.json');
const manifest = fs.existsSync(file) ? readManifest(JSON.parse(fs.readFileSync(file, 'utf8'))) : { v: 1, models: [] };
const recipe = from ? JSON.parse(fs.readFileSync(from, 'utf8')) : null, id = recipe?.id ?? flags.remove;
if (!/^[\w.-]+$/.test(id ?? '') || /^\.+$/.test(id)) { console.error('A model needs an id of letters, digits, dots and dashes.'); process.exit(2); }

const files = {}, chunks = [];
for (const [k, v] of Object.entries(recipe?.files ?? {})) {
  const data = fs.readFileSync(path.resolve(flags.from ?? path.dirname(from), typeof v === 'string' ? v : v.path)), parts = [];
  const step = v.part ?? PART; for (let at = 0; at < data.length; at += step) { const b = data.subarray(at, at + step), p = `${id}/${k}.${parts.length}.bin`; parts.push({ path: p, size: b.length, sha256: createHash('sha256').update(b).digest('hex') }); chunks.push([p, b]); }
  files[k] = { parts, ...(v.external ? { external: v.external } : {}) };
}
// What was measured stays true as long as the files are the same.
const before = manifest.models.find((m) => m.id === id), same = before && JSON.stringify(before.files) === JSON.stringify(files);
const entry = recipe && { sampleRate: 16000, scores: same ? before.scores : {}, ...recipe, files };
// Everything is checked before anything on the disk changes.
const next = { v: 1, models: [...manifest.models.filter((m) => m.id !== id), ...(entry ? [entry] : [])] };
readManifest(next);
for (const k of ['name', 'licence', 'precision', 'webgpu', 'memoryMB']) if (entry && entry[k] === undefined) { console.error(`The recipe does not say "${k}".`); process.exit(2); }
fs.rmSync(path.join(dir, id), { recursive: true, force: true });
for (const [p, b] of chunks) { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), b); }
fs.writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
console.log(entry ? `Added ${id}: ${chunks.length} parts, ${(sizeOf(entry) / 1e6).toFixed(1)} MB, languages ${entry.languages.join(', ')}. Now measure it with tools/wer.mjs.` : `Removed ${id}.`);
