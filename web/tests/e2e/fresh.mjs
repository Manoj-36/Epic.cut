// Labelled contact sheets of the second batch: node tests/e2e/fresh.mjs transitions|effects|pictures|texts --out=file.png [--ids=a,b] [--part=1/2] [--ratio=9:16] [--cell=150] [--cols=2] [--url=…]
import fs from 'node:fs';
import { open, start } from './lib.mjs';
import { catalog, imp, project, put, text } from './build.mjs';
import { PIECE_IN, PIECE_LOOP } from '../../src/core/pieces.ts';
import * as fresh from '../fresh.ts';
const what = process.argv[2], opt = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, only = opt('ids', '').split(',').filter(Boolean), [part, of] = opt('part', '1/1').split('/').map(Number), [rw, rh] = opt('ratio', '4:5').split(':').map(Number), H = +opt('cell', 150), W = Math.round((H * rw) / rh), cols = +opt('cols', 2);
const env = await start({ url: opt('url', 'http://127.0.0.1:5273/'), device: opt('device', 'high') }), t = await open(env), files = opt('pics', 'b_moto.mp4,b_cat.mp4,b_rocket.mp4,b_astro.mp4,b_coffee.mp4').split(','), as = await imp(t, ...files);
await t.ev(() => epic.player.resize(100, 100));
const PW = rw >= rh ? 1280 : 720, base = () => project(as, PW, Math.round((PW * rh) / rw)), names = new Map([...catalog.EFFECTS, ...catalog.TRANSITIONS, ...catalog.ANIM_IN, ...catalog.ANIM_LOOP, ...PIECE_IN, ...PIECE_LOOP].map((x) => [x.id, x.name])), groups = new Map([...catalog.EFFECTS, ...catalog.TRANSITIONS].map((x) => [x.id, x.group]).concat([...catalog.MOVE_GROUPS.in, ...catalog.MOVE_GROUPS.loop.map(([n, l]) => [`Loop: ${n}`, l])].flatMap(([n, l]) => l.map((id) => [id, n]))));
/** Looks that need a certain picture to show what they do, by its place in the list of files. */
const BEST = { planet: 2, chrome: 3, ridges: 3, watercolour: 1, corridor: 4, trimirror: 0, 'm-pulled': 3, 'm-dust': 0, 'm-cloth': 0, 'm-boil': 1 };
const one = (i, o = {}, id = '') => { const p = base(), a = as[(BEST[id] ?? i) % as.length]; return [p, put(p, a, { ...(a.kind === 'video' ? { span: 4 } : { dur: 4 }), fit: 'cover', ...o })]; };
const pick = (l) => { const x = l.filter(([id]) => !only.length || only.includes(id)), n = Math.ceil(x.length / of); return x.slice((part - 1) * n, part * n); }, rows = [];
if (what === 'transitions') pick(fresh.TRANSITIONS_2).forEach(([id], i) => { const [p] = one(i); const b = as[(i + 1) % as.length]; put(p, b, { ...(b.kind === 'video' ? { in: 1, span: 4 } : { dur: 4 }), fit: 'cover', trans: { id, dur: 1 } }); rows.push([id, [3.5, 3.75, 4, 4.25, 4.4999].map((at) => [p, at])]); });
if (what === 'effects') pick(fresh.EFFECTS_2).forEach(([id], i) => { const k = +opt('amount', 0.7), [p] = one(i, {}, id), [q, c] = one(i, {}, id); Object.assign(c, { effect: id, effectAmount: k }); rows.push([id, [[p, 1.2], [q, 1.2], [q, 2.4]]]); });
const small = { fit: 'contain', scale: 0.8 };
if (what === 'pictures') { pick(fresh.PICTURE_IN_2).forEach(([id], i) => { const [p] = one(i, { ...small, animIn: id, animInDur: 1 }, id); p.bg.color = '#23272e'; rows.push([id, [0.12, 0.3, 0.5, 0.75, 1.1].map((x) => [p, x])]); }); pick(fresh.PICTURE_LOOP_2).forEach(([id], i) => { const [p] = one(i, { ...small, animLoop: id }, id); p.bg.color = '#23272e'; rows.push([id, [0.3, 0.8, 1.3, 1.8, 2.3].map((x) => [p, x])]); }); }
if (what === 'texts') { const S = { font: 'Poppins', weight: 800, size: 170, shadow: 0, highlight: '#ffb02e' }, make = (o) => { const p = base(); p.bg.color = '#2b3a55'; text(p, 'Morning light', { dur: 4, ...o }, S); return p; }; pick(fresh.TEXT_IN_2).forEach(([id]) => { const p = make({ animIn: id, animInDur: 1 }); rows.push([id, [0.15, 0.35, 0.55, 0.8, 1.1].map((x) => [p, x])]); }); pick(fresh.TEXT_LOOP_2).forEach(([id]) => { const p = make({ animLoop: id }); rows.push([id, [0.3, 0.8, 1.3, 1.8, 2.3].map((x) => [p, x])]); }); }
const n = rows[0][1].length, gap = 6, head = 26, cw = n * (W + gap) + 18, ch = H + head + 12, R = Math.ceil(rows.length / cols);
await t.ev((w, h) => { const c = (globalThis.__sheet = document.createElement('canvas')); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#15171b'; x.fillRect(0, 0, w, h); }, cols * cw + 12, R * ch + 14);
for (const [i, [id, shots]] of rows.entries()) {
  const X = 12 + (i % cols) * cw, Y = 10 + Math.floor(i / cols) * ch;
  await t.ev((s, g, x, y) => { const c = __sheet.getContext('2d'); c.fillStyle = '#f1f1f1'; c.font = '600 16px Poppins, sans-serif'; c.fillText(s, x, y + 17); const w = c.measureText(s).width; c.fillStyle = '#9aa1ab'; c.font = '400 13px Poppins, sans-serif'; c.fillText(g, x + w + 10, y + 17); }, names.get(id) ?? id, groups.get(id) ?? '', X, Y);
  let last = null; for (const [j, [p, at]] of shots.entries()) { const load = p !== last; last = p; await t.ev(async (q, load2, a, w, h, x, y) => { if (load2) { epic.load(q); await T.flush(); } const d = await T.pixels(a, w * 2, h * 2), c = new OffscreenCanvas(w * 2, h * 2); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d), w * 2, h * 2), 0, 0); const g = __sheet.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, x, y, w, h); }, p, load, at, W, H, X + j * (W + gap), Y + head); }
}
const out = opt('out', '/root/work/fx-sheet.png'); fs.writeFileSync(out, Buffer.from(await t.ev(() => __sheet.toDataURL('image/png').split(',')[1]), 'base64'));
const q = await t.probe(); console.log(out, rows.length, 'rows,', 'WebGL errors:', q.glErrors.length, q.glErrors.slice(0, 2), t.errors.slice(0, 3).join('\n')); await env.stop();
