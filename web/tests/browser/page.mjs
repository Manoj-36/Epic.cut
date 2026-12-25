// The page build where it will live: inside a sandboxed frame whose host sets the rules. No service worker, code, workers
// and fonts only from its own files, media only as blob: and data:, and no downloads started by the page.
// Imports a video and a photo, edits, cuts out a person, exports and plays the result.
//   npx vite build --mode page --outDir DIR   then   PAGE=DIR PUPPETEER=... CHROME=... node tests/browser/page.mjs
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, watch } from './lib.mjs';
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), dir = path.resolve(process.env.PAGE ?? path.join(web, 'dist')), PORT = +(process.env.PORT ?? 5188);
const POLICY = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; connect-src 'self' blob: data:; img-src 'self' blob: data:; media-src blob: data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'";
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', wasm: 'application/wasm', woff2: 'font/woff2', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', json: 'application/json' };
const asked = [];
const inner = http.createServer((q, r) => {
  const name = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1) || 'index.html', file = path.join(dir, name);
  asked.push([q.method, name]);
  if (!file.startsWith(dir) || !fs.existsSync(file)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[name.split('.').pop()] ?? 'application/octet-stream', 'content-security-policy': POLICY, 'x-content-type-options': 'nosniff' }); fs.createReadStream(file).pipe(r);
}).listen(PORT + 1, '127.0.0.1');
const outer = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(`<!doctype html><title>Host</title><body style="margin:0"><iframe sandbox="allow-scripts allow-same-origin allow-forms" src="http://localhost:${PORT + 1}/index.html" style="border:0;width:100vw;height:100vh;display:block"></iframe>`); }).listen(PORT, '127.0.0.1');
const b = await launch(), errors = []; let failed = 0;
const check = (name, ok, more = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, more); };
const p = await b.newPage(); watch(p, errors);
if (process.env.PHONE) await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); else await p.setViewport({ width: 1200, height: 800 });
await p.evaluateOnNewDocument(() => { window.__broken = []; addEventListener('securitypolicyviolation', (e) => __broken.push(`${e.violatedDirective} ${e.blockedURI}`)); window.__left = []; const c = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) __left.push(this.download); return c.call(this); }; });
await p.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
const f = await (await p.waitForSelector('iframe')).contentFrame();
await f.waitForFunction(() => document.querySelector('.frames'), { timeout: 60000 });
check('opens in the frame', await f.evaluate(() => window.top !== window));
check('its own fonts are there', await f.evaluate(async () => { await document.fonts.ready; return [...document.fonts].some((x) => x.status === 'loaded'); }));
check('no service worker', await f.evaluate(async () => !(await navigator.serviceWorker?.getRegistrations().catch(() => []) ?? []).length));
const [c] = await Promise.all([p.waitForFileChooser(), f.evaluate(() => { document.querySelector('.start-go .btn').click(); })]);
await c.accept(['hd.mp4', 'astro.png'].map((n) => path.join(web, 'tests/media', n)));
await f.waitForFunction(() => window.epic?.get().view === 'editor' && epic.get().project.tracks[0].clips.length === 2, { timeout: 60000 });
check('imports a video and a photo', true);
await f.evaluate(() => { epic.player.seek(1); epic.set({ sel: [] }); epic.act.split(); epic.set({ sel: [epic.get().project.tracks[0].clips[1].id] }); epic.act.remove(); epic.edit((q) => { q.tracks[0].clips[1].dur = 1; q.tracks[0].clips[1].fit = 'cover'; epic.ops.normalize(q); }); });
const len = await f.evaluate(() => epic.get().project.tracks[0].clips.map((x) => [x.kind, +x.start.toFixed(2), x.dur])); check('edits', len.length === 2 && len[1][1] === 1, JSON.stringify(len));
/** Share of the picture that is not black, in the top corners and everywhere. */
const shot = () => f.evaluate(async () => { const d = await epic.player.remote.call('pixels', [1.5, 64, 112]); let all = 0, corners = 0; for (let i = 0; i < 64 * 112; i++) if (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2] > 24) { all++; if (i < 64 * 8 && (i % 64 < 8 || i % 64 > 55)) corners++; } return { all: +(all / 7168).toFixed(2), corners: +(corners / 128).toFixed(2) }; });
const was = await shot(); await f.evaluate(() => { epic.edit((q) => { q.bg.color = '#000000'; q.tracks[0].clips[1].cutout = true; }); });
let now = was; for (let i = 0; i < 60 && now.all > 0.85; i++) { now = await shot(); await new Promise((r) => setTimeout(r, 250)); }
check('cuts out the background and keeps the person', was.all > 0.85 && was.corners > 0.8 && now.corners < 0.05 && now.all > 0.2 && now.all < 0.85, JSON.stringify([was, now]));
if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
await f.evaluate(() => epic.set({ exportOpen: true })); await f.waitForSelector('.xport .stops-names button');
await f.evaluate(() => { [...document.querySelectorAll('.xport .stops-names button')].find((x) => x.textContent.includes('480')).click(); }); await new Promise((r) => setTimeout(r, 300));
await f.evaluate(() => { document.querySelector('.xgo .btn').click(); });
await f.waitForSelector('.xport.is-done, .xport .xerr', { timeout: 100000 });
const facts = await f.evaluate(async () => { const v = document.querySelector('.xport video'); if (!v) return { err: document.querySelector('.xerr')?.textContent }; if (v.readyState < 2) await new Promise((r) => { v.onloadeddata = r; setTimeout(r, 8000); }); return { w: v.videoWidth, h: v.videoHeight, d: +v.duration.toFixed(2), src: v.src.slice(0, 5), text: document.querySelector('.xfacts')?.textContent }; });
check('exports and shows the video', Math.min(facts.w, facts.h) === 480 && Math.abs(facts.d - 2) < 0.15 && facts.src === 'blob:', JSON.stringify(facts));
if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT.replace('.png', '-done.png') });
await f.evaluate(() => { [...document.querySelectorAll('.xport button, .xport a')].find((x) => /save|download/i.test(x.textContent))?.click(); }); await new Promise((r) => setTimeout(r, 1500));
const said = await f.evaluate(() => ({ words: [...document.querySelectorAll('.toast, [role=status], [role=alert], .xport')].map((x) => x.textContent).join(' | ').slice(-400), tried: __left }));
check('saving says what to do when the host refuses downloads', /Nothing there\?/.test(said.words), JSON.stringify(said));
// With the host's own way of saving, the file goes through that.
const given = await f.evaluate(async () => { let got = null; window.claude = { use: async () => ({ save: async (o) => { got = [o.filename, o.data.size, o.data.type]; } }) }; [...document.querySelectorAll('.xport button')].find((x) => /save/i.test(x.textContent)).click(); for (let i = 0; i < 40 && !got; i++) await new Promise((r) => setTimeout(r, 100)); return got; });
check('saves through the host where it offers that', given?.[1] > 1000 && given[2] === 'video/mp4', JSON.stringify(given));
const broken = await f.evaluate(() => __broken); check('nothing broke the rules of the host', broken.length === 0, broken.slice(0, 4).join(' | '));
check('asked only for its own files, and only to read them', asked.every(([m, n]) => m === 'GET' && fs.existsSync(path.join(dir, n))), JSON.stringify(asked.filter(([m, n]) => m !== 'GET' || !fs.existsSync(path.join(dir, n))).slice(0, 5)));
const bad = errors.filter((e) => !/download|screen-wake-lock/i.test(e)); check('no errors', !bad.length, bad.slice(0, 3).join(' | '));
await b.close(); inner.close(); outer.close(); console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
