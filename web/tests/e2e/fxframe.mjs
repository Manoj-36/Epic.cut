// Labelled contact sheet of flashes, colour blocks, frames and grounds on free test footage: node tests/e2e/fxframe.mjs --out=file.png [--ids=a,b] [--url=…]
import fs from 'node:fs';
import { open, start } from './lib.mjs';
import { add, catalog, imp, project, put, text } from './build.mjs';
const opt = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, only = opt('ids', '').split(',').filter(Boolean), W = +opt('cell', 186), H = Math.round(W * 0.72), F = 1 / 30;
const env = await start({ url: opt('url', 'http://127.0.0.1:5211/'), device: opt('device', 'high') }), t = await open(env), as = await imp(t, 'b_moto.mp4', 'b_cat.mp4', 'b_astro.mp4', 'b_coffee.mp4');
await t.ev(() => epic.player.resize(100, 100));
/** [id, way, what it is called on the sheet, times: pictures from the cut, or seconds from the start of an effect of 1.5 s] */
const ROWS = [
  ['hardflash', 0, '', [-2, -1, 0, 1, 2]], ['negcut', 0, 'old picture', [-2, -1, 0, 1, 2]], ['negcut', 1, 'new picture', [-2, -1, 0, 1, 2]],
  ['colourblock', 0, 'box and flash', [-3, -2, 0, 1, 2]], ['colourblock', 1, 'half the picture', [-3, -2, -1, 0, 3]], ['colourblock', 2, 'fills and opens, 0.6 s', [-7, -4, 0, 4, 7], 0.6],
  ['blocksin', 0, '', [-5, -2, 0, 3, 5]], ['coloursmash', 0, '', [-6, -2, -1, 1, 5]], ['coloursmash', 1, 'opens again', [-6, -2, 1, 5, 6]], ['groundflip', 0, 'under a title', [-19, -10, 0, 10, 19]],
  ['colourframe', 0, 'moves in and out', [0.1, 0.18, 0.7, 1.3, 1.4]], ['colourframe', 2, 'colour first, then flash', [0.1, 0.3, 1.2, 1.42, 1.45]], ['colourbars', 0, 'moves in and out', [0.1, 0.18, 0.7, 1.3, 1.4]], ['colourbars', 1, 'ends with a flash', [0.7, 1.21, 1.25, 1.34, 1.42]],
  ['colourground', 0, 'under a title', [0.1, 0.3, 0.5, 0.7, 1]],
].filter((r) => !only.length || only.includes(r[0])), names = new Map([...catalog.EFFECTS, ...catalog.TRANSITIONS].map((x) => [x.id, x.name]));
const cols = 2, n = 5, gap = 5, cw = n * (W + gap) + 14, ch = H + 36, R = Math.ceil(ROWS.length / cols), bg = (c, s, x, y) => { const g = __sheet.getContext('2d'); g.fillStyle = c; g.font = '600 16px Poppins, sans-serif'; g.fillText(s, x, y); };
await t.ev((w, h) => { const c = (globalThis.__sheet = document.createElement('canvas')); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#15171b'; x.fillRect(0, 0, w, h); }, cols * cw + 10, R * ch + 10);
for (const [i, [id, way, say, at, dur]] of ROWS.entries()) {
  const p = project(as, 1080, 780), tr = catalog.TRANS_SETS[id], S = { fit: 'cover', span: 1.5 }; p.fps = 30;
  put(p, as[i % 4], { ...S, in: 0.5 }); if (tr) put(p, as[(i + 1) % 4], { ...S, in: 1, trans: { id, dur: dur ?? tr.dur, ...(way ? { way } : {}) } }); else add(p, 'fx', { start: 0, dur: 1.5, effect: id, effectAmount: 0.6, ...(way ? { effectWay: way } : {}) });
  if (/ground/.test(id)) text(p, 'Morning light', { start: 0, dur: 3 }, { font: 'Poppins', weight: 800, size: 150, shadow: 0, color: '#17b3a3' });
  const X = 10 + (i % cols) * cw, Y = 8 + Math.floor(i / cols) * ch; await t.ev(bg, '#f1f1f1', `${names.get(id)}${say ? `  –  ${say}` : ''}`, X, Y + 17);
  for (const [j, a] of at.entries()) await t.ev(async (q, a, w, h, x, y) => { if (q) { epic.load(q); await T.flush(); } const d = await T.pixels(a, w * 2, h * 2), c = new OffscreenCanvas(w * 2, h * 2); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d), w * 2, h * 2), 0, 0); __sheet.getContext('2d').drawImage(c, x, y, w, h); }, j ? null : p, tr ? 1.5 + a * F + 0.001 : a, W, H, X + j * (W + gap), Y + 24);
}
const out = opt('out', '/root/work/vids/fxframe/sheet.png'); fs.writeFileSync(out, Buffer.from(await t.ev(() => __sheet.toDataURL('image/png').split(',')[1]), 'base64'));
const q = await t.probe(); console.log(out, ROWS.length, 'rows,', 'WebGL errors:', q.glErrors.length, JSON.stringify(q.glErrors.slice(0, 2)).slice(0, 600), t.errors.slice(0, 3).join('\n').slice(0, 600)); await env.stop();
