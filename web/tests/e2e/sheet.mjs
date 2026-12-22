// Contact sheets to look over by eye: node tests/e2e/sheet.mjs effects|filters|transitions|text|stickers [--url=…]
// Writes scratch/out/sheet-<name>.png, in catalogue order, left to right.
// Also: --ids=a,b,c or --part=2/4 for some of them, --pic=file from the test media, --cell=pixels, --cols=n, --at=seconds, --amount=0..1.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { OUT, open, start } from './lib.mjs';
import { add, catalog, imp, model, project, put, text } from './build.mjs';
const what = process.argv[2] ?? 'effects', url = process.argv.find((a) => a.startsWith('--url='))?.slice(6) ?? 'http://127.0.0.1:5190/';
const opt = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, only = opt('ids', '').split(',').filter(Boolean), [part, of] = opt('part', '1/1').split('/').map(Number), cols = +opt('cols', 8), at0 = +opt('at', 1.3), amount = +opt('amount', what === 'filters' ? 1 : 0.6);
const some = (l) => { const x = only.length ? l.filter((e) => only.includes(e.id)) : l, n = Math.ceil(x.length / of); return x.slice((part - 1) * n, part * n); };
const env = await start({ url }), t = await open(env), [a, b] = await imp(t, opt('pic', 'astro.png'), 'pic.jpg');
const W = +opt('cell', 200), H = W, shots = [];
await t.ev(() => epic.player.resize(100, 100));
const shot = async (p, at) => shots.push(await t.ev(async (q, x, w, h) => { epic.load(q); await T.flush(); const d = await T.pixels(x, w, h); let s = ''; for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192)); return btoa(s); }, p, at, W, H));
const still = () => { const p = project([a, b], 600, 600); return [p, put(p, a, { dur: 4, fit: 'cover' })]; };
if (what === 'effects') for (const e of some(catalog.EFFECTS)) { const [p, c] = still(); Object.assign(c, { effect: e.id, effectAmount: amount }); await shot(p, at0); }
if (what === 'filters') for (const e of some(catalog.FILTERS)) { const [p, c] = still(); c.filter = e.id; c.filterAmount = amount; await shot(p, 1); }
if (what === 'transitions') for (const e of some(catalog.TRANSITIONS)) { const [p] = still(); put(p, b, { dur: 4, fit: 'cover', trans: { id: e.id, dur: 1 } }); await shot(p, 3.9); }
if (what === 'text') for (const e of catalog.TEXT_PRESETS) { const p = project([], 600, 600); p.bg.color = '#406080'; text(p, e.id === 'kannada' ? 'ನಮಸ್ಕಾರ ಮೈಸೂರು' : 'Epic Cut 2026 🎬', { dur: 4, animLoop: e.animLoop ?? '' }, { ...e.style, size: e.style.size * 0.55, text: e.id === 'kannada' ? 'ನಮಸ್ಕಾರ ಮೈಸೂರು' : 'Epic Cut two words 🎬' }); await shot(p, 2.2); }
if (what === 'stickers') for (const e of [...catalog.STICKERS.flatMap((g) => g.items.slice(0, 2).map((x) => x[0])), ...catalog.SHAPES.map((s) => `shape:${s.id}:#ffcc00`)]) { const p = project([], 600, 600); p.bg.color = '#406080'; add(p, 'sticker', { sticker: e, scale: 2, dur: 4 }); await shot(p, 1); }
fs.mkdirSync(OUT, { recursive: true });
const raw = path.join(OUT, 'sheet.rgba'), out = path.join(OUT, `sheet-${what}.png`);
fs.writeFileSync(raw, Buffer.concat(shots.map((s) => Buffer.from(s, 'base64'))));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', '1', '-i', raw, '-vf', `tile=${cols}x${Math.ceil(shots.length / cols)}:padding=4`, '-frames:v', '1', out]);
fs.rmSync(raw); console.log(out, t.errors.join('\n')); await env.stop(); void model;
