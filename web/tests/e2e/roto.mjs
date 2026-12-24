// Contact sheet and measured pictures of the staged effects: node tests/e2e/roto.mjs [--ids=a,b] [--shape=wide|tall] [--out=file.png] [--raw=folder] [--device=high|low|iphone]
// Needs figure-wide.mp4 in the media folder for the wide shape: the middle of figure.mp4 with its sides mirrored outwards.
// The drawn figure with its true outline, so nothing has to be found. A row is one effect at the moments of its row in AT.
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
import { MEDIA, open, start } from './lib.mjs';
import { catalog, imp, project, put } from './build.mjs';
import { outline } from '../track/figure.mjs';
const opt = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, ids = opt('ids', '').split(',').filter(Boolean), wide = opt('shape', 'wide') === 'wide', raw = opt('raw', ''), [PW, PH] = wide ? [1120, 830] : [720, 1280], H = +opt('h', wide ? 190 : 250), W = Math.round((H * PW) / PH), up = 2;
const AT = { plainground: [0.1, 0.33, 0.45, 0.8, 2], measured: [0.1, 0.4, 0.8, 1.45, 2.2], closeupbox: [0.02, 0.1, 0.25, 0.4, 0.55, 1], detailloops: [0.05, 0.6, 1.2, 1.8, 2.4], detailboxes: [0.05, 0.6, 1.2, 1.8, 2.4], whitefigure: [0.2, 0.55, 1.2, 2.2], halfworld: [0.05, 0.3, 1, 2.2], oneafterother: [0.02, 0.2, 0.36, 0.6, 2], quickposes: [0.03, 0.2, 0.3, 0.45, 0.65, 0.85, 1.4], lightdisc: [0.01, 0.06, 0.15, 0.18, 0.25, 1] };
if (wide && !fs.existsSync(`${MEDIA}/figure-wide.mp4`)) execFileSync('ffmpeg', ['-v', 'error', '-i', `${MEDIA}/figure.mp4`, '-vf', 'crop=720:830:0:250,pad=1120:830:200:0,fillborders=200:200:0:0:mirror', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-bf', '0', `${MEDIA}/figure-wide.mp4`]);
const env = await start({ url: opt('url', 'http://127.0.0.1:5231/'), device: opt('device', 'high') }), t = await open(env), film = opt('film', wide ? 'figure-wide.mp4' : 'figure.mp4'), [fig] = await imp(t, film);
const b = (await outline(3, 9, 30, wide ? [-200, 250, 1120, 830] : [0, 0, 720, 1280])).toString('base64'), m = await t.ev(async (s) => { const S = await import('/src/ui/store.ts'); return S.addExtra('matte', new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], 'true')); }, b);
await t.ev(async () => { epic.player.resize(100, 100); await new Promise((r) => setTimeout(r, +(new URLSearchParams(location.search).get('w') ?? 7000))); });
const list = catalog.EFFECTS.filter((e) => AT[e.id] && (!ids.length || ids.includes(e.id))), most = Math.max(...list.map((e) => AT[e.id].length)), gap = 6, ch = H + 34;
await t.ev((w, h) => { const c = (globalThis.__sheet = document.createElement('canvas')); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#15171b'; x.fillRect(0, 0, w, h); }, most * (W + gap) + 14, list.length * ch + 8);
const ms = {};
for (const [i, e] of list.entries()) {
  const p = project([fig], PW, PH); p.files = [m]; put(p, fig, { fit: 'cover', span: 2.8, scale: +opt('scale', 1), ...(e.id.startsWith('detail') ? {} : { matte: m.id }), effect: e.id, effectAmount: 0.7 });
  const got = await t.ev(async (p, name, at, w, h, up, y, raw) => {
    epic.load(p); await T.flush(); const g = __sheet.getContext('2d'); g.fillStyle = '#f1f1f1'; g.font = '600 15px Geist, sans-serif'; g.fillText(name, 10, y + 17); g.imageSmoothingQuality = 'high'; const out = [];
    for (const [j, x] of at.entries()) { const d = await T.pixels(x, w * up, h * up), c = new OffscreenCanvas(w * up, h * up); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.buffer ?? d), w * up, h * up), 0, 0); g.drawImage(c, 10 + j * (w + 6), y + 24, w, h); if (raw) { const b = new Uint8Array(await (await c.convertToBlob()).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); out.push(btoa(s)); } }
    return out;
  }, p, e.name, AT[e.id], W, H, up, 4 + i * ch, !!raw);
  got.forEach((s, j) => fs.writeFileSync(`${raw}/${e.id}-${AT[e.id][j]}.png`, Buffer.from(s, 'base64')));
}
fs.writeFileSync(opt('out', '/root/work/vids/fxroto/sheet.png'), Buffer.from(await t.ev(() => __sheet.toDataURL('image/png').split(',')[1]), 'base64')); void ms;
const q = await t.probe(); console.log(list.length, 'rows, WebGL errors:', q.glErrors.length, JSON.stringify(q.glErrors.slice(0, 2)).slice(0, 600), t.errors.filter((e) => !/WebSocket/.test(e)).slice(0, 3).join('\n').slice(0, 900)); await env.stop();
