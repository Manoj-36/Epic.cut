// Packs the outlines written by previews_shots.py the way the app keeps them: node tools/previews_pack.mjs FOLDER
import fs from 'node:fs';
import { packCells, packMatte } from '../src/engine/matte.ts';
const dir = process.argv[2], w = 144, h = 180;
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.raw'))) {
  const d = fs.readFileSync(`${dir}/${f}`), pics = Array.from({ length: d.length / (w * h) }, (_, i) => ({ t: i / 30, rect: [0, 0, 576, 720], w, h, bytes: packCells(new Uint8Array(d.subarray(i * w * h, (i + 1) * w * h)), w, h) }));
  fs.writeFileSync(`${dir}/${f.slice(0, -4)}.matte`, Buffer.from(await packMatte(576, 720, pics).arrayBuffer())); console.log(f, pics.length, 'outlines');
}
