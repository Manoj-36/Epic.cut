// Speed test for the preview, scrubbing and export. See docs/performance.md for how to read the numbers.
//
//   PUPPETEER=/path/to/node_modules/puppeteer-core CHROME=/path/to/chrome npm run bench
//
// Options (environment):
//   PUPPETEER  folder of an installed puppeteer-core. It is not a dependency of this project on purpose.
//   CHROME     path to a Chrome or chrome-headless-shell binary.
//   ROOT       folder with the app to test, default the one this file is in. Lets you bench an older checkout.
//   PORT       dev server port, default 5184.     RATES   slow-downs to test, default 1,4,6.
//   SCREENS    phone,desktop (default phone).     ONLY    play,heavy,scrub,export,memory to run a part.
//   LABEL      name for the row.
//
// Slowing down: as root on Linux with cgroup v1 the whole browser is held to a share of the machine, which slows
// decoding, drawing and the page alike. Elsewhere only the page's own thread is slowed, through the DevTools protocol.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const E = process.env, here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ROOT = path.resolve(E.ROOT ?? here), PORT = +(E.PORT ?? 5184), RATES = (E.RATES ?? '1,4,6').split(',').map(Number);
const SCREENS = { phone: { width: 390, height: 844, dpr: 2, view: [780, 438] }, desktop: { width: 1440, height: 860, dpr: 1, view: [960, 540] } };
const ONLY = new Set((E.ONLY ?? 'play,heavy,scrub,export,memory').split(','));
if (!E.PUPPETEER || !E.CHROME) { console.error('Set PUPPETEER (folder of puppeteer-core) and CHROME (browser binary). See the top of this file.'); process.exit(1); }
const req = createRequire(path.join(E.PUPPETEER, 'package.json'));
const puppeteer = (await import(pathToFileURL(req.resolve(path.resolve(E.PUPPETEER))).href)).default;

// ---- test video: 1080p, a keyframe only every 8 seconds, frame number drawn as ten light or dark blocks on top ----
const clip = path.join(here, 'tests/media/bench1080.mp4');
if (!fs.existsSync(clip)) {
  fs.mkdirSync(path.dirname(clip), { recursive: true });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', "color=c=black:s=640x2:r=30:d=20,format=gray,geq=lum='if(mod(floor(N/pow(2,floor(X/64))),2),255,0)',scale=1920:72:flags=neighbor,format=yuv420p", '-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:r=30:d=20,format=yuv420p', '-f', 'lavfi', '-i', 'sine=f=330:r=44100:d=20', '-filter_complex', '[1][0]overlay=0:0,noise=alls=6:allf=t', '-map', '2:a', '-c:v', 'libx264', '-preset', 'fast', '-g', '240', '-keyint_min', '240', '-sc_threshold', '0', '-bf', '3', '-b:v', '12M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', clip]);
}

const vite = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: ROOT, stdio: 'ignore' });
const stop = () => { try { vite.kill(); } catch { /* gone */ } };
process.on('exit', stop);
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/tests/harness.html`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 100)); }

// ---- slowing the whole browser down ----
const CG = `/sys/fs/cgroup/cpu/epic-bench-${process.pid}`;
let cg = false;
try { fs.mkdirSync(CG); fs.writeFileSync(`${CG}/cpu.cfs_period_us`, '10000'); cg = true; } catch { /* not root, or cgroup v2 */ }
const kids = (pid) => { const out = [pid]; for (const d of fs.readdirSync('/proc')) if (/^\d+$/.test(d)) try { if (+fs.readFileSync(`/proc/${d}/stat`, 'utf8').split(') ')[1].split(' ')[1] === pid) out.push(...kids(+d)); } catch { /* ended */ } return out; };
const rss = (pid) => kids(pid).reduce((a, p) => { try { return a + +/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${p}/status`, 'utf8'))[1] / 1024; } catch { return a; } }, 0);

const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? -1); };
const rows = [];
for (const screen of (E.SCREENS ?? 'phone').split(',')) for (const rate of RATES) {
  const S = SCREENS[screen];
  const b = await puppeteer.launch({ executablePath: E.CHROME, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'], protocolTimeout: 170000 });
  const pid = b.process().pid;
  const row = { label: E.LABEL ?? 'now', screen, slow: `${rate}x` };
  try {
    const p = await b.newPage();
    await p.setViewport({ width: S.width, height: S.height, deviceScaleFactor: S.dpr });
    await p.goto(`http://127.0.0.1:${PORT}/tests/harness.html`);
    await p.waitForFunction('window.ok||window.failed', { timeout: 60000 });
    if (cg) { fs.writeFileSync(`${CG}/cpu.cfs_quota_us`, String(rate === 1 ? -1 : Math.round((os.cpus().length * 10000) / rate))); for (const k of kids(pid)) try { fs.writeFileSync(`${CG}/cgroup.procs`, String(k)); } catch { /* ended */ } }
    else if (rate > 1) await (await p.createCDPSession()).send('Emulation.setCPUThrottlingRate', { rate });
    await p.evaluate(async (view) => {
      const f = await (await fetch('/tests/media/bench1080.mp4')).blob();
      const a = await player.importFile('b', new File([f], 'b.mp4', { type: 'video/mp4' }), 'b.mp4');
      player.canvas.style.width = `${view[0] / devicePixelRatio}px`;
      player.resize(...view);
      window.show = (pr) => { ops.normalize(pr); player.setProject(pr, model.projectDuration(pr)); };
      window.build = (heavy) => {
        const q = model.newProject('b', '16:9'); q.assets.push({ ...a, id: 'b' });
        ops.addAsset(q, { ...a, id: 'b' }, 0); const m = model.mainTrack(q);
        ops.split(q, m.clips[0].id, 4); ops.split(q, m.clips[1].id, 10); ops.remove(q, [m.clips[1].id]); // 0-4, then 10-20
        if (heavy) {
          m.clips[1].trans = { id: 'mix', dur: 1 };
          const x = model.newClip('fx', { start: 0, dur: 14, effect: 'blur', effectAmount: 0.4 }); ops.place(q, x);
          const t = model.newClip('text', { start: 0, dur: 14, text: { ...model.DEFAULT_TEXT, text: 'Bench title' }, animIn: 'fade' }); ops.place(q, t);
          m.clips[0].filter = catalog.FILTERS[1].id;
        }
        show(q); return q;
      };
      const c = document.createElement('canvas'); c.width = 20; c.height = 15; const x = c.getContext('2d', { willReadFrequently: true });
      // The frame number on screen, and a fingerprint of the whole picture.
      window.look = () => { x.drawImage(player.canvas, 0, 0, 20, 15); const d = x.getImageData(0, 0, 20, 15).data; let n = 0, h = 0; for (let i = 0; i < 10; i++) if (d[(i * 2) * 4 + 1] + d[(i * 2 + 1) * 4 + 1] > 256) n += 2 ** i; for (let i = 80; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] * 7 + d[i + 2] * 13) | 0; return [n, h]; };
      window.frameAt = (t) => Math.floor((t < 4 ? t : t + 6) * 30 + 1e-3);
      window.raf = () => new Promise(requestAnimationFrame);
      window.watch = async (secs) => {
        let last = null, fresh = 0, off = [], blocked = 0, prev = 0, frames = 0; player.play(0);
        const t0 = performance.now(); while (player.now() < 0.05 && performance.now() - t0 < 20000) await raf();
        const begin = performance.now(), wait = begin - t0; prev = begin;
        while (player.now() < secs && performance.now() - begin < secs * 2500) { await raf(); const n = performance.now(); blocked = Math.max(blocked, n - prev); prev = n; frames++; const [k, h] = look(); if (h !== last) fresh++; last = h; off.push(Math.abs(k - frameAt(player.now()))); }
        const took = (performance.now() - begin) / 1000; player.pause(); off.sort((a, b) => a - b);
        return { fps: +(fresh / took).toFixed(1), start: Math.round(wait), offMid: off[off.length >> 1], offBad: off[Math.floor(off.length * 0.95)], blocked: Math.round(blocked) };
      };
    }, S.view);
    const run = async (name, f) => { if (!ONLY.has(name)) return; try { Object.assign(row, await f()); } catch (e) { row[name] = String(e.message ?? e).slice(0, 60); } };
    await run('play', async () => { const r = await p.evaluate(async () => { build(false); await new Promise((r) => setTimeout(r, 400)); return watch(7); }); return { 'play fps': r.fps, 'late %': Math.max(0, Math.round((1 - r.fps / 30) * 100)), 'behind p95 (frames)': r.offBad, 'press to play ms': r.start, 'page gap ms': r.blocked }; });
    await run('heavy', async () => { const r = await p.evaluate(async () => { build(true); await new Promise((r) => setTimeout(r, 400)); return watch(6); }); return { 'heavy fps': r.fps }; });
    await run('scrub', async () => {
      const r = await p.evaluate(async () => {
        build(false); await new Promise((r) => setTimeout(r, 500));
        let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
        const near = [], exact = [];
        for (let i = 0; i < 12; i++) {
          const t = rnd() * 13.5, want = frameAt(t), [, h0] = look(), a = performance.now(); let first = 0;
          player.seek(t);
          for (;;) { await raf(); const [k, h] = look(), d = performance.now() - a; if (!first && h !== h0) first = d; if (k === want || d > 3000) { near.push(first || d); exact.push(d); break; } }
        }
        // A finger dragging: a new position every frame, back and forth over ten seconds of film.
        let pics = 0, last = 0; const a = performance.now();
        while (performance.now() - a < 3000) { const u = (performance.now() - a) / 1500; player.seek(13 * (u < 1 ? u : 2 - u)); await raf(); const [, h] = look(); if (h !== last) pics++; last = h; }
        return { near, exact, drag: +(pics / 3).toFixed(1) };
      });
      return { 'first picture p50': pct(r.near, 0.5), 'p95': pct(r.near, 0.95), 'exact p50': pct(r.exact, 0.5), 'exact p95': pct(r.exact, 0.95), 'drag pics/s': r.drag };
    });
    if (ONLY.has('memory')) row['memory MB'] = Math.round(rss(pid));
    await run('export', async () => { const r = await p.evaluate(async () => { const q = build(true), a = performance.now(); const x = await player.export(q, { height: 480, fps: 30, format: 'mp4', codec: 'avc', quality: 0.5, from: 3, to: 5 }, false, () => {}).done; return { f: x.frames, s: (performance.now() - a) / 1000 }; }); return { 'export fps': +(r.f / r.s).toFixed(1) }; });
  } catch (e) { row.failed = String(e.message ?? e).slice(0, 120); }
  if (cg) fs.writeFileSync(`${CG}/cpu.cfs_quota_us`, '-1');
  await b.close();
  rows.push(row); console.log(JSON.stringify(row));
}
if (cg) try { fs.rmdirSync(CG); } catch { /* leftovers end with the machine */ }
stop();
const heads = [...new Set(rows.flatMap((r) => Object.keys(r)))];
console.log(`\n| ${heads.join(' | ')} |\n| ${heads.map(() => '---').join(' | ')} |\n${rows.map((r) => `| ${heads.map((h) => r[h] ?? '').join(' | ')} |`).join('\n')}`);
process.exit(0);
