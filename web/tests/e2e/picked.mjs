// A contact sheet of the effects on somebody who was picked, on real photos and one moving picture: EPIC_MEDIA=folder-of-shots node tests/e2e/picked.mjs --out=file.png [--ids=a,b] [--amount=0.7] [--ways] [--url=…]
// The shots are the ones tools/tiles.mjs draws on: NAME.jpg or .mp4, NAME.cells, NAME.path.json, NAME.face.json.
import fs from 'node:fs';
import path from 'node:path';
import { MEDIA, open, start } from './lib.mjs';
import { catalog, imp, project, put } from './build.mjs';
import { packCells, packMatte } from '../../src/engine/matte.ts';
import { PICKED } from '../../src/engine/shaders.picked.ts';
import { needOf } from '../../src/core/wear.ts';
import { outline } from '../track/figure.mjs';
const opt = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, ids = opt('ids', Object.keys(PICKED).join(',')).split(','), k = +opt('amount', 0.7), S = 230, at = (f) => path.join(MEDIA, f);
const env = await start({ url: opt('url', 'http://127.0.0.1:5211/'), device: opt('device', 'high') }), t = await open(env), shots = {};
await t.ev(() => epic.player.resize(100, 100));
for (const n of ['street', 'denim', 'valleygirl', 'fogroad', 'runner', 'eyesq', 'citysq', 'trio', 'streetface', 'cityfig']) {
  const [asset] = await imp(t, fs.existsSync(at(`${n}.mp4`)) ? `${n}.mp4` : `${n}.jpg`), s = (shots[n] = { asset });
  if (fs.existsSync(at(`${n}.cells`))) {
    const bytes = packCells(new Uint8Array(fs.readFileSync(at(`${n}.cells`))), 512, 512), way = fs.existsSync(at(`${n}.path.json`)) ? JSON.parse(fs.readFileSync(at(`${n}.path.json`), 'utf8')) : [[0, 0, 0, asset.width, asset.height]];
    s.matte = await t.ev(async (b) => (await import('/src/ui/store.ts')).addExtra('matte', new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], 'true')), Buffer.from(await packMatte(asset.width, asset.height, way.map(([t, l, o, r, b]) => ({ t, rect: [l, o, r - l, b - o], w: 512, h: 512, bytes }))).arrayBuffer()).toString('base64'));
  }
  if (fs.existsSync(at(`${n}.face.json`))) s.worn = JSON.parse(fs.readFileSync(at(`${n}.face.json`), 'utf8'));
}
if (process.argv.includes('--figure')) { const [asset] = await imp(t, 'figure.mp4'); shots.figure = { asset, matte: await t.ev(async (b) => (await import('/src/ui/store.ts')).addExtra('matte', new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], 'true')), (await outline(3)).toString('base64')) }; }
const ON = { face: [['eyesq', 1.2], ['citysq', 1.2], ['citysq', 1.55], ['trio', 1]], cut: [['street', 1.3], ['valleygirl', 1.3], ['denim', 2.2], ['runner', 0.95]] }, MORE = { highlight: [['street', 0.5], ['valleygirl', 1.4], ['denim', 2.5], ['runner', 2.8]], autozoom: [['street', 0], ['street', 0.7], ['street', 1.8], ['runner', 1.7]], keepcentre: [['runner', 0.4], ['runner', 0.8], ['runner', 1.2], ['street', 1]], motiontail: [['runner', 0.55], ['runner', 0.95], ['runner', 1.7], ['runner', 2.3]], bodybox: [['street', 0.12], ['street', 1.3], ['fogroad', 1], ['runner', 0.95]] };
MORE.bobblehead = [['eyesq', 1.2], ['citysq', 1.2], ['streetface', 1.55], ['cityfig', 1.35]]; const ways = process.argv.includes('--ways'), rows = ids.flatMap((id) => { const l = shots.figure && needOf(id) === 'cut' ? [0.5, 0.9, 1.6, 2.3].map((x) => ['figure', x]) : MORE[id] ?? ON[needOf(id)], n = ways ? catalog.WAYS[id]?.length ?? 1 : 1; return Array.from({ length: n }, (_, w) => [id, w, l]).filter((_, w) => !ways || w || n === 1); }), cols = 2, cw = 4 * (S + 4) + 16, ch = S + 24, R = Math.ceil(rows.length / cols);
await t.ev((w, h) => { const c = (globalThis.__sheet = document.createElement('canvas')); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#15171b'; x.fillRect(0, 0, w, h); }, cols * cw, R * ch);
for (const [i, [id, way, l]] of rows.entries()) {
  const X = 6 + (i % cols) * cw, Y = Math.floor(i / cols) * ch; await t.ev((s, x, y) => { const c = __sheet.getContext('2d'); c.fillStyle = '#f1f1f1'; c.font = '600 14px sans-serif'; c.fillText(s, x, y + 15); }, `${catalog.EFFECTS.find((e) => e.id === id).name} (${id})${way ? `: ${catalog.WAYS[id][way]}` : ''}`, X, Y);
  for (const [j, [n, when]] of l.entries()) {
    const s = shots[n], p = project([s.asset], 720, n === 'figure' ? 1280 : 720); if (s.matte) p.files = [s.matte]; put(p, s.asset, { fit: 'cover', ...(s.asset.kind === 'video' ? {} : { dur: 6 }), effect: id, effectAmount: k, ...(way ? { effectWay: way } : {}), ...(s.matte ? { matte: s.matte.id } : {}), ...(s.worn ? { worn: s.worn } : {}) });
    await t.ev(async (p, at, S, x, y) => { epic.load(p); await T.flush(); const w = Math.round((S * 2 * p.width) / p.height), d = await T.pixels(at, w, S * 2), c = new OffscreenCanvas(w, S * 2); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.buffer ?? d), w, S * 2), 0, 0); const g = __sheet.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, x, y, w / 2, S); }, p, when, S, X + j * (S + 4), Y + 20);
  }
}
fs.writeFileSync(opt('out', 'scratch/picked.png'), Buffer.from(await t.ev(() => __sheet.toDataURL('image/png').split(',')[1]), 'base64'));
const q = await t.probe(); console.log(rows.length, 'rows, WebGL errors:', q.glErrors.length, q.glErrors.slice(0, 2).join('\n'), t.errors.filter((e) => !/WebSocket/.test(e)).slice(0, 3).join('\n')); await env.stop();
