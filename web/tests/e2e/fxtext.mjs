// Pictures of the titles and the layouts of details, on our own footage: node tests/e2e/fxtext.mjs --url=… --out=folder [--only=row,curve] [--device=high] [--at=0,0.5]
import fs from 'node:fs';
import { open, start } from './lib.mjs';
import { catalog, imp, ops, project, put, text, add } from './build.mjs';
import { bigTitle } from '../../src/core/titles.ts';
const opt = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, only = opt('only', '').split(',').filter(Boolean), out = opt('out', 'scratch/out');
fs.mkdirSync(out, { recursive: true });
const env = await start({ url: opt('url', 'http://127.0.0.1:5241/'), device: opt('device', 'high') }), t = await open(env), as = await imp(t, 'b_astro.mp4', 'b_coffee.mp4', 'b_moto.mp4', 'b_cat.mp4');
const W = 1000, H = 728, pre = (id) => catalog.TEXT_PRESETS.find((x) => x.id === id), base = (n = 0) => { const p = project(as, W, H); put(p, as[n], { span: 4, fit: 'cover' }); return p; }, wide = async (st) => t.ev((s) => { const x = new OffscreenCanvas(1, 1).getContext('2d'); x.font = `${s.weight} ${s.size}px "${s.font}"`; return x.measureText(s.upper ? s.text.toUpperCase() : s.text).width; }, st);
const JOBS = {
  row: () => { const p = base(); p.tracks[0].clips[0].effect = 'detailrow'; return [p, [0.5, 1.4, 1.55, 1.8, 2.5]]; },
  curve: () => { const p = base(1); p.tracks[0].clips[0].effect = 'detailcurve'; return [p, [0.5, 1.4, 1.55, 1.8, 2.5]]; },
  sign: () => { const p = base(2); p.tracks[0].clips[0].effect = 'squaresign'; return [p, [0.02, 0.15, 0.25, 0.4, 1]]; },
  letters: () => { const p = base(1), s = pre('detailword'); text(p, 'BLOOM', { dur: 3, animIn: s.animIn, animInDur: 1.6 }, s.style); return [p, [0.1, 0.5, 0.9, 1.3, 2]]; },
  title: async () => {
    const p = project(as, W, H); for (let i = 0; i < 4; i++) put(p, as[i], { span: [1.2, 0.8, 0.5, 0.8][i], fit: 'cover' });
    const sizes = new Map(), first = bigTitle(p, 0, () => ({ w: 1000, h: 200 })); for (const c of first) sizes.set(c.text.text, await wide({ ...c.text, size: 200 }) / 200);
    for (const c of bigTitle(p, 0, (s) => ({ w: sizes.get(s.text) * s.size, h: s.size }))) ops.place(p, c); return [p, [0.05, 1, 1.25, 2.1, 2.7]];
  },
};
for (const [name, job] of Object.entries(JOBS)) if (!only.length || only.includes(name)) {
  const [p, dflt] = await job(), at = opt('at', '') ? opt('at').split(',').map(Number) : dflt; await t.ev(async (q) => { epic.load(q); await T.flush(); }, p); await t.ev(() => T.flush());
  const png = await t.ev(async (l, w, h) => { const c = document.createElement('canvas'); c.width = w * l.length + 4 * (l.length - 1); c.height = h; const x = c.getContext('2d'); for (const [i, a] of l.entries()) { await T.pixels(a, w, h); const d = await T.pixels(a, w, h), o = new OffscreenCanvas(w, h); o.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d), w, h), 0, 0); x.drawImage(o, i * (w + 4), 0); } return c.toDataURL('image/png').split(',')[1]; }, at, +opt('w', 500), +opt('h', 364));
  fs.writeFileSync(`${out}/${name}.png`, Buffer.from(png, 'base64'));
}
const q = await t.probe(); console.log('WebGL errors:', q.glErrors.length, q.glErrors.slice(0, 2), t.errors.slice(0, 3).join('\n')); await env.stop();
