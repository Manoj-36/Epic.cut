// The built app as an installed one: a video comes in through the phone's share menu, is studied, and leaves nothing behind.
//   npm run build   then   PUPPETEER=... CHROME=... node tests/browser/share.mjs VIDEO.mp4
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { launch, watch } from './lib.mjs';
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), PORT = +(process.env.PORT ?? 5187), base = `http://127.0.0.1:${PORT}/`;
const srv = spawn(process.execPath, [path.join(web, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: web, stdio: 'ignore' });
process.on('exit', () => srv.kill());
for (let i = 0; i < 80; i++) { try { if ((await fetch(base)).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 100)); }
const b = await launch(), errors = []; let failed = 0; const check = (name, ok, more = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, more); };
try {
  const p = await b.newPage(); await p.setViewport({ width: 390, height: 844 }); watch(p, errors);
  await p.goto(base, { waitUntil: 'load' }); await p.waitForFunction(() => navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(() => true), { timeout: 60000 });
  console.log('     kept for use without internet'); await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => navigator.serviceWorker.controller, { timeout: 60000 });
  const data = fs.readFileSync(process.argv[2]).toString('base64');
  // The share menu opens the address from outside the app. The app's own policy forbids forms, so an empty page stands in for the phone.
  await p.goto('about:blank');
  await Promise.all([p.waitForNavigation({ timeout: 60000 }), p.evaluate((d, to) => {
    const f = document.createElement('form'), i = document.createElement('input'), t = new DataTransfer(); f.method = 'post'; f.enctype = 'multipart/form-data'; f.action = to; i.type = 'file'; i.name = 'video';
    t.items.add(new File([Uint8Array.from(atob(d), (c) => c.charCodeAt(0))], 'my reel.mp4', { type: 'video/mp4' })); i.files = t.files; f.append(i); document.body.append(f); f.submit();
  }, data, `${base}share`)]);
  await p.waitForFunction(() => document.querySelector('.fx-found'), { timeout: 90000 }); check('a shared video is studied', true, await p.evaluate(() => document.querySelector('.fx-found li')?.textContent));
  check('its copy is gone', !(await p.evaluate(() => caches.has('epic-share')))); check('no errors', !errors.length, errors.slice(0, 3).join(' | '));
} catch (e) { check('ran to the end', false, `${e.message} ${await b.pages().then((l) => l.at(-1).evaluate(() => `${location.href} ${document.body.innerText.slice(0, 300)}`)).catch(() => '')} ${errors.slice(0, 3)}`); } finally { await b.close(); srv.kill(); }
process.exit(failed ? 1 : 0);
