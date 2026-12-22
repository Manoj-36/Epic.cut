// Makes the videos of known.mjs with the app's own exporter, into tests/media. EPIC_URL=… node tests/track/make.mjs
import fs from 'node:fs'; import path from 'node:path';
import { MEDIA, exportTo, open, start } from '../e2e/lib.mjs';
import { add, load, model, project, put } from '../e2e/build.mjs';
import { FPS, H, VIDEOS, W, paths } from './known.mjs';
const env = await start({ url: process.env.EPIC_URL || 'http://127.0.0.1:5215/' });
try {
  const t = await open(env, { editor: false });
  for (const [name, v] of Object.entries(VIDEOS)) {
    if (fs.existsSync(path.join(MEDIA, `${name}.mp4`)) && !process.argv.includes('--again')) continue;
    const [face, back] = await t.ev((b) => T.imp('astro.png', b), v.back), p = project([face, back], W, H, FPS);
    for (let at = 0; at < v.dur - 0.01; at += 2.5) { const c = put(p, back, { span: 2.5, fit: 'cover', muted: true, in: at ? 1 : 0 }); if (at) c.flipH = true; }
    for (const [who, a, b, flip] of v.on) {
      const kf = { x: [], y: [], scale: [], rotation: [] };
      for (let k = Math.round(a * FPS); k <= Math.round(b * FPS); k++) paths[who](k / FPS).forEach((q, i) => Object.values(kf)[i].push({ t: k / FPS - a, v: q, e: 'linear' }));
      const o = { start: a, dur: b - a, kf, flipH: !!flip, mask: { ...model.newClip('image').mask } };
      if (v.sticker) add(p, 'sticker', { ...o, sticker: v.sticker }); else { const c = put(p, face, {}, 'overlay', a); Object.assign(c, o, { fit: 'contain', scale: 1 }); }
    }
    await load(t, p);
    const r = await exportTo(t, null, { height: 720, fps: FPS, format: 'mp4', codec: 'avc', quality: 0.7 }, `${name}.mp4`);
    fs.copyFileSync(r.file, path.join(MEDIA, `${name}.mp4`)); console.log(name, fs.statSync(r.file).size);
  }
  if (t.errors.length) console.log(t.errors.slice(0, 5));
} finally { await env.stop(); }
