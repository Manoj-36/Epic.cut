// Labelled contact sheets of the effects that sit on somebody: node tests/e2e/worn.mjs eyes|body|clones|drawn --out=file.png [--ids=a,b] [--part=1/2] [--url=…]
// Only free test pictures: NASA's portrait (public domain) with its outline, moved along a path, drawn hands, a drawn figure.
import fs from 'node:fs';
import { MEDIA, open, start } from './lib.mjs';
import { catalog, imp, model, project, put } from './build.mjs';
import { packCells, packMatte } from '../../src/engine/matte.ts';
import { needOf } from '../../src/core/wear.ts';
import { outline } from '../track/figure.mjs';
const what = process.argv[2], opt = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, only = opt('ids', '').split(',').filter(Boolean), [part, of] = opt('part', '1/1').split('/').map(Number), W = 176, H = 220, cols = 2;
const env = await start({ url: opt('url', 'http://127.0.0.1:5211/'), device: opt('device', 'high') }), t = await open(env), [face, hand, fig, astro] = await imp(t, 'track-face.mp4', 'track-hands.mp4', 'figure.mp4', 'astro.png');
const mask = new Float32Array(new Uint8Array(fs.readFileSync(`${MEDIA}/astro.png.mask.f32`)).buffer), cells = Uint8Array.from(mask, (v) => Math.round(v * 255)), whole = Buffer.from(await packMatte(512, 512, [{ t: 0, rect: [0, 0, 512, 512], w: 256, h: 256, bytes: packCells(cells, 256, 256) }]).arrayBuffer());
const give = (b) => t.ev(async (s) => { const S = await import('/src/ui/store.ts'); return S.addExtra('matte', new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], 'true')); }, b.toString('base64')), mFig = await give(await outline(3)), mAstro = await give(whole);
await t.ev(() => epic.player.resize(100, 100));
const find = async (a, id) => { const p = project([a], 720, 1280); put(p, a, { fit: 'cover' }); return t.ev(async (p, id) => { epic.load(p); await T.flush(); const M = await import('/src/ui/track/wear.ts'), c = epic.get().project.tracks[0].clips[0]; await M.putOn(c, id, 0.7); return epic.get().project.tracks[0].clips[0].worn; }, p, id); };
const GROUP = { eyes: ['Eyes and face'], body: ['Body'], clones: ['Clones'], drawn: ['Outlines', 'Graffiti', 'Superpowers', 'Masks'] }[what], all = catalog.EFFECTS.filter((e) => GROUP.includes(e.group) && (!only.length || only.includes(e.id))), n = Math.ceil(all.length / of), list = all.slice((part - 1) * n, part * n);
const wFace = list.some((e) => needOf(e.id) === 'face') ? await find(face, 'eyeglow') : null, wHand = list.some((e) => needOf(e.id) === 'hands') ? await find(hand, 'handlight') : null, MOVES = new Set(['strobecopies', 'leftbehind', 'colourechoes', 'chalkline', 'crowd', 'sidebyside', 'copyfan', 'copyring']), rows = [];
for (const [i, e] of list.entries()) {
  const make = (id) => { const p = project([face, hand, fig, astro], 720, 900); p.files = [mFig, mAstro].filter(Boolean); const need = needOf(e.id), o = id ? { effect: id, effectAmount: +opt('amount', 0.7) } : {}; if (need === 'face') put(p, face, { fit: 'cover', scale: 1.15, worn: wFace, ...o }); else if (need === 'hands') put(p, hand, { fit: 'cover', worn: wHand, ...o }); else if (MOVES.has(e.id) || (e.group === 'Body' && i % 3 === 2)) put(p, fig, { fit: 'cover', scale: 1.2, matte: mFig.id, ...o }); else put(p, astro, { fit: 'cover', dur: 4, matte: mAstro.id, ...o }); return p; };
  const at = e.id === 'eyedive' ? [0.3, 1.7, 2.5] : e.id === 'leftbehind' || e.id === 'strobecopies' ? [2.6, 1.4, 2.6] : [1.3, 1.3, 2.4]; rows.push([e, [[make(''), at[0]], [make(e.id), at[1]], [make(e.id), at[2]]]]);
}
const gap = 6, head = 26, cw = 3 * (W + gap) + 18, ch = H + head + 12, R = Math.ceil(rows.length / cols);
await t.ev((w, h) => { const c = (globalThis.__sheet = document.createElement('canvas')); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#15171b'; x.fillRect(0, 0, w, h); }, cols * cw + 12, R * ch + 14);
for (const [i, [e, l]] of rows.entries()) {
  const X = 12 + (i % cols) * cw, Y = 10 + Math.floor(i / cols) * ch; await t.ev((s, x, y) => { const c = __sheet.getContext('2d'); c.fillStyle = '#f1f1f1'; c.font = '600 16px Poppins, sans-serif'; c.fillText(s, x, y + 17); }, e.name, X, Y);
  for (const [j, [p, at]] of l.entries()) await t.ev(async (p, at, w, h, x, y) => { epic.load(p); await T.flush(); const d = await T.pixels(at, w * 2, h * 2), c = new OffscreenCanvas(w * 2, h * 2); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.buffer ?? d), w * 2, h * 2), 0, 0); const g = __sheet.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, x, y, w, h); }, p, at, W, H, X + j * (W + gap), Y + head);
}
fs.writeFileSync(opt('out', '/root/work/worn.png'), Buffer.from(await t.ev(() => __sheet.toDataURL('image/png').split(',')[1]), 'base64')); void model;
const q = await t.probe(); console.log(rows.length, 'rows, WebGL errors:', q.glErrors.length, t.errors.filter((e) => !/WebSocket/.test(e)).slice(0, 3).join('\n')); await env.stop();
