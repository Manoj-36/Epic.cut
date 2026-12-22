// Makes the test videos of the study: lays each recipe out with the app's own templates, exports it with the app's own exporter in
// headless Chrome, then packs it again the way a reel site does. Usage: EPIC_MEDIA=pool node make.mjs OUT SET KIND:SEED,…
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { exportTo, open, start } from '../e2e/lib.mjs';
import { load, project, template } from '../e2e/build.mjs';
import { recipe, rng } from './recipes.mjs';
const [out, set, list] = process.argv.slice(2), pool = fs.readdirSync(process.env.EPIC_MEDIA).filter((f) => f.endsWith('.mp4')).sort();
fs.mkdirSync(out, { recursive: true });
const env = await start({ url: process.env.EPIC_URL || 'http://127.0.0.1:5186/' });
try {
  const t = await open(env, { editor: false }), have = set === 'held' ? pool.slice(8) : pool.slice(0, 18); // the held-out set has pictures the tuning never saw
  const as = await t.ev((x) => T.imp(...x), have);
  for (const item of list.split(',')) {
    const [kind, s] = item.split(':'), seed = +s, name = `${set}-${kind}-${seed}`, r = rng(seed * 977 + kind.length), done = path.join(out, `${name}.mp4`);
    if (fs.existsSync(done)) continue;
    const tpl = recipe(kind, seed), p = project([]); p.tracks = p.tracks.slice(0, 1);
    // Each place gets its own file, then the list starts over at another moment.
    const order = as.map((a) => [r(), a]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    template.applyTemplate(p, tpl, order); p.fps = 30;
    const fps = r() < 0.35 ? 60 : 30, t0 = Date.now();
    await load(t, p);
    const x = await exportTo(t, null, { height: 400, fps, format: 'mp4', codec: 'avc', quality: 0.8 }, `raw-${name}.mp4`);
    const rate = (1 + r() * 2).toFixed(2), short = [540, 720, 720][Math.floor(r() * 3)], wide = p.width > p.height, crf = r() < 0.2;
    const sound = tpl.bpm ? ['-f', 'lavfi', '-i', `aevalsrc='0.8*sin(2*PI*150*mod(t,${60 / tpl.bpm}))*exp(-28*mod(t,${60 / tpl.bpm}))+0.03*sin(2*PI*330*t)':s=44100:d=${tpl.duration}`, '-c:a', 'aac'] : [];
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', x.file, ...sound, '-vf', `scale=${wide ? -2 : short}:${wide ? short : -2}`, '-c:v', 'libx264', '-preset', 'veryfast', ...(crf ? ['-crf', '26'] : ['-b:v', `${rate}M`, '-maxrate', `${rate * 1.5}M`, '-bufsize', `${rate * 2}M`]), '-pix_fmt', 'yuv420p', '-g', '250', done]);
    fs.unlinkSync(x.file);
    fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify({ template: tpl, fps, rate: crf ? 'crf 26' : `${rate} Mbit` }));
    console.log(name, `${tpl.duration.toFixed(1)}s ${fps}fps, export ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  }
  if (t.errors.length) console.log('page said', t.errors.slice(0, 5));
} finally { await env.stop(); }
