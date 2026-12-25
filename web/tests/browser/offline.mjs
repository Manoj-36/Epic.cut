// The built app without a network: opens, imports, edits, saves, comes back after a reload, exports. And proves that
// after the first load not one request leaves the page.
//   npm run build   then   PUPPETEER=... CHROME=... node tests/browser/offline.mjs
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, watch } from './lib.mjs';
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), PORT = +(process.env.PORT ?? 5187), base = `http://127.0.0.1:${PORT}/`;
const srv = spawn(process.execPath, [path.join(web, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: web, stdio: 'ignore' });
process.on('exit', () => srv.kill());
for (let i = 0; i < 80; i++) { try { if ((await fetch(base)).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 100)); }
const b = await launch(); const errors = []; let failed = 0;
const check = (name, ok, more = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, more); };
const p = await b.newPage(); await p.setViewport({ width: 1200, height: 800 }); watch(p, errors);
// Every request of the whole browser that reaches the network, workers and service worker included.
const out = []; const see = async (t) => { try { const s = await t.createCDPSession(); await s.send('Network.enable'); s.on('Network.requestWillBeSent', (e) => { if (/^(https?|wss?):/.test(e.request.url)) out.push([t.type(), e.request.method, e.request.url]); }); s.on('Network.responseReceived', (e) => { const r = out.find((x) => x[2] === e.response.url && x[3] === undefined); if (r) r[3] = e.response.fromServiceWorker ? 'kept' : 'net'; }); } catch { /* gone */ } };
b.on('targetcreated', see); await see(p.target());
await p.goto(base + (process.env.QUERY ?? ''), { waitUntil: 'load' });
await p.waitForFunction(() => document.querySelector('.ways'), { timeout: 60000 });
await p.waitForFunction(() => { const m = document.querySelector('.hero-top .menu'); if (!m) return false; if (!m.querySelector('.menu-list')) m.querySelector('button').click(); const ok = /without internet/.test(m.textContent); if (ok) m.querySelector('button').click(); return ok; }, { timeout: 60000 });
check('keeps itself on the device', true);
const cached = await p.evaluate(async () => { const k = (await caches.keys())[0], c = await (await caches.open(k)).keys(); return c.length; });
console.log('     files kept:', cached);
srv.kill(); // stronger than pretending: the server is gone
await (await p.createCDPSession()).send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
await p.reload({ waitUntil: 'load' });
await p.waitForFunction(() => document.querySelector('.ways') && navigator.serviceWorker.controller, { timeout: 60000 });
check('opens with no network', true);
out.length = 0;
const pick = async (file) => { const [c] = await Promise.all([p.waitForFileChooser(), p.evaluate(() => { [...document.querySelectorAll('.ways button')][0].click(); })]); await c.accept([file]); };
await pick(path.join(web, 'tests/media/hd.mp4'));
await p.waitForFunction(() => epic.get().view === 'editor' && epic.get().project.tracks[0].clips.length === 1, { timeout: 60000 });
check('imports a video', true);
await p.evaluate(() => { epic.player.seek(2); epic.act.split(); epic.act.remove(); });
const dur = await p.evaluate(() => epic.player.duration || 0);
await p.waitForFunction(() => { const s = document.querySelector('.pstate .sr'); return s && s.textContent === 'Saved on this device'; }, { timeout: 60000 });
const before = await p.evaluate(() => JSON.stringify(epic.get().project.tracks));
await p.reload({ waitUntil: 'load' });
await p.waitForFunction(() => window.epic?.get().view === 'editor' && epic.player.blobs.size === 1, { timeout: 60000 });
const same = await p.evaluate((x) => JSON.stringify(epic.get().project.tracks) === x, before);
check('is back after a reload, still offline', same, `${dur}`);
const px = await p.evaluate(async () => { let n = 0; for (let i = 0; i < 40 && n < 20; i++) { n = new Set(await epic.player.remote.call('pixels', [1, 90, 160])).size; await new Promise((r) => setTimeout(r, 100)); } return n; });
check('shows a picture from the kept file', px > 20, `${px} shades`);
await p.evaluate(() => epic.set({ exportOpen: true })); await p.waitForSelector('.xport .stops-names button');
await p.evaluate(() => { [...document.querySelectorAll('.xport .stops-names button')].find((x) => x.textContent === '480P').click(); });
await p.evaluate(() => document.querySelector('.xgo .btn').click());
await p.waitForSelector('.xport.is-done, .xport .xerr', { timeout: 100000 });
const facts = await p.evaluate(async () => { const v = document.querySelector('.xport video'); if (!v) return { err: document.querySelector('.xerr')?.textContent }; if (v.readyState < 1) await new Promise((r) => { v.onloadedmetadata = r; setTimeout(r, 8000); }); return { w: v.videoWidth, h: v.videoHeight, d: v.duration, text: document.querySelector('.xfacts').textContent }; });
if (process.env.QUERY) check('has sound', await p.evaluate(async () => { const v = document.querySelector('.xport video'), b = await (await fetch(v.src)).arrayBuffer(); return (await new OfflineAudioContext(2, 1, 48000).decodeAudioData(b)).duration > 1.5; }));
check('exports', facts.w === 480 || facts.h === 480, JSON.stringify(facts));
const tries = await p.evaluate(async () => { const r = {}; for (const [k, f] of Object.entries({ post: () => fetch('./sw.js', { method: 'POST', body: 'x' }), away: () => fetch('https://example.com/x'), beacon: () => (navigator.sendBeacon('https://example.com/b', 'x') ? Promise.resolve() : Promise.reject(new Error('no'))), socket: () => new Promise((ok, no) => { const w = new WebSocket('wss://example.com'); w.onopen = ok; w.onerror = no; }) })) try { await f(); r[k] = 'went through'; } catch { r[k] = 'refused'; } return r; });
check('refuses to send anything', tries.post === 'refused' && tries.away === 'refused' && tries.socket === 'refused', JSON.stringify(tries));
const net = out.filter((x) => x[3] === 'net' || (x[3] === undefined && !x[2].startsWith(base) && !x[2].includes('example.com')));
check('no request reached the network after the first load', net.length === 0, JSON.stringify(net.slice(0, 5)));
const bad = errors.filter((e) => !/^font |example\.com|sw\.js|ERR_FAILED|Content Security Policy/.test(e)); check('no errors', bad.length === 0, bad.slice(0, 3).join(' | '));
await b.close(); console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
