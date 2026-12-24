// Contact sheet and measures of the effects on the whole picture (engine/shaders.lens.ts):
//   node tests/e2e/lens.mjs sheet --out=file.png [--ids=a,b] [--url=…]     what each looks like at three moments, on our own test pictures
//   node tests/e2e/lens.mjs frames --ids=a --at=0,0.1,1 --media=b_moto.mp4 --out=file.png    chosen moments large
import fs from 'node:fs';
import { open, start } from './lib.mjs';
import { catalog, imp, project, put } from './build.mjs';
import { outline } from '../track/figure.mjs';
import { LENS } from '../../src/engine/shaders.lens.ts';
const what = process.argv[2], opt = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, ids = opt('ids', '').split(',').filter(Boolean), list = ids.length ? ids : Object.keys(LENS);
const env = await start({ url: opt('url', 'http://127.0.0.1:5221/'), device: opt('device', 'high') }), t = await open(env); await t.ev(() => epic.player.resize(100, 100));
// The picture that shows an effect best, where it starts in the file, and the moments shown.
const SHOW = { openshutter: ['figure.mp4', 0.4, [0.4, 1.2, 2]], dragshutter: ['b_moto.mp4', 0, [0, 0.045, 1]], macrodash: ['track-face.mp4', 0, [0.4, 0.6, 1.2]], sidemelt: ['track-face.mp4', 0, [0.5, 2.6, 3]], upsmear: ['b_moto.mp4', 0, [0.5, 1, 2]], tintneg: ['track-face.mp4', 0, [0.5, 1.5, 2.5]], filmneg: ['b_moto.mp4', 0, [0.5, 1, 2]], boldink: ['astro.png', 0, [0.02, 0.1, 1]], colourband: ['astro.png', 0, [0.06, 0.2, 1]], backlit: ['figure.mp4', 0, [0.5, 1.2, 2]], whitebloom: ['track-face.mp4', 0, [0.5, 1.5, 2.5]] };
const land = what === 'frames' ? opt('size', '1280x720') : '960x720', [PW, PH] = land.split('x').map(Number), names = [...new Set(what === 'frames' ? [opt('media', 'b_moto.mp4')] : list.map((i) => SHOW[i][0]))], as = await imp(t, ...names), by = Object.fromEntries(names.map((n, i) => [n, as[i]]));
// The drawn figure comes with its known outline.
const line = names.includes('figure.mp4') ? await t.ev(async (s) => { const S = await import('/src/ui/store.ts'); return S.addExtra('matte', new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], 'true')); }, (await outline(3)).toString('base64')) : null;
const make = (id, n, from) => { const p = project([by[n]], PW, PH), pic = !/mp4$/.test(n); p.fps = 30; if (line) p.files = [line]; put(p, by[n], { fit: 'cover', ...(pic ? { dur: 4 } : { in: from }), ...(id === 'backlit' && line && n === 'figure.mp4' ? { matte: line.id } : {}), ...(id ? { effect: id, effectAmount: +opt('amount', 0.6), ...(opt('tones', '') ? { tones: opt('tones').split('/') } : {}) } : {}) }); return p; };
const rows = what === 'frames' ? list.map((id) => [id, opt('media', 'b_moto.mp4'), +opt('from', 0), opt('at', '1').split(',').map(Number)]) : list.map((id) => [id, ...SHOW[id]]);
const shots = Math.max(...rows.map((r) => r[3].length)) + 1, W = +opt('w', 250), H = Math.round((W * PH) / PW), cols = what === 'frames' ? 1 : 1, sheet = await t.ev((w, h) => { const c = (globalThis.__sheet = document.createElement('canvas')); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#15171b'; x.fillRect(0, 0, w, h); return [w, h]; }, (W + 6) * shots * cols + 6, rows.length * (H + 28) + 8); void sheet;
for (const [i, [id, n, from, at]] of rows.entries()) {
  const y = 8 + i * (H + 28); await t.ev((s, y) => { const c = __sheet.getContext('2d'); c.fillStyle = '#f1f1f1'; c.font = '600 16px Poppins, sans-serif'; c.fillText(s, 8, y + 14); }, catalog.EFFECTS.find((e) => e.id === id)?.name ?? 'Without', y);
  for (const [j, [e, x]] of [['', at.at(-1)], ...at.map((x) => [id, x])].entries()) await t.ev(async (p, at, w, h, x, y, W, H) => { epic.load(p); await T.flush(); const d = await T.pixels(at + 1e-4, w, h), c = new OffscreenCanvas(w, h); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.buffer ?? d), w, h), 0, 0); const g = __sheet.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, x, y, W, H); }, make(e, n, from), x, opt('full', '') ? PW : W * 2, opt('full', '') ? PH : H * 2, 6 + j * (W + 6), y + 20, W, H);
}
fs.writeFileSync(opt('out', '/tmp/lens.png'), Buffer.from(await t.ev(() => __sheet.toDataURL('image/png').split(',')[1]), 'base64'));
const q = await t.probe(); console.log(rows.length, 'rows, WebGL errors:', q.glErrors.length, q.glErrors.slice(0, 2), t.errors.filter((e) => !/WebSocket/.test(e)).slice(0, 3).join('\n')); await env.stop();
