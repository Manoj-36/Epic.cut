// The web side of the iPhone app, in Chrome on this computer. The page comes out of the folder ios/build.sh prepares; the script
// Phone.swift puts beside the page is taken out of that file and runs in a world of its own, as on the phone; a stand-in plays the
// Swift side. Chrome cannot open epiccut://, so the address is http://localhost and that one word is changed while serving.
// It tests neither iOS nor WebKit nor any Swift.
//   APP=/tmp/epic-cut-ios/app PUPPETEER=... CHROME=... node tests/browser/shell-ios.mjs
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, watch } from './lib.mjs';
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), ios = path.join(web, '../ios/Sources'), media = process.env.EPIC_MEDIA ?? path.join(web, 'tests/media'), site = path.join(process.env.APP, 'web');
const PORT = Number(process.env.PORT ?? 5298), HOME = 'http://localhost', script = readFileSync(path.join(ios, 'EpicCut/Phone.swift'), 'utf8').match(/static let script = """\n([^]*?)\n\s*"""/)[1];
const policy = [...readFileSync(path.join(ios, 'Shell/Site.swift'), 'utf8').match(/static let policy = ([^]*?)\n\n/)[1].matchAll(/"([^"]*)"/g)].map((m) => m[1]).join('');
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', wasm: 'application/wasm', json: 'application/json', webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2' };
let changed = 0;
const srv = createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, HOME).pathname), f = path.join(site, p === '/' ? 'index.html' : p), kind = path.extname(f).slice(1);
  try { if (!statSync(f).isFile()) throw 0; } catch { r.writeHead(404).end(); return; }
  let d = readFileSync(f); if (kind === 'js') { const s = d.toString(); if (/["'`]epiccut:["'`]/.test(s)) { changed++; d = Buffer.from(s.replace(/["'`]epiccut:["'`]/, '"http:"')); } }
  r.writeHead(200, { 'content-type': TYPE[kind] ?? 'application/octet-stream', ...(p === '/' && { 'content-security-policy': policy }) }).end(d);
}); await new Promise((ok) => srv.listen(PORT, '127.0.0.1', ok));
for (const k of Object.keys(process.env)) if (/^(https?|all)_proxy$/i.test(k)) delete process.env[k];
const b = await launch([`--host-resolver-rules=MAP localhost:80 127.0.0.1:${PORT}, MAP * ~NOTFOUND`]), errors = []; let failed = 0;
const check = (name, ok, more = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, more); };
const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); watch(p, errors);

// The stand-in for Phone.swift and Saver.swift.
const c = await p.createCDPSession(), ph = { got: [], files: [], awake: [], taps: 0, shared: 0, full: false, now: null, last: null, most: 0 }; let world = 0;
const inside = (expression) => c.send('Runtime.evaluate', { expression, contextId: world });
c.on('Runtime.executionContextCreated', (e) => { if (e.context.name === 'epic-cut' && e.context.auxData.frameId === p.mainFrame()._id) world = e.context.id; });
c.on('Runtime.bindingCalled', ({ payload: s }) => {
  const [, id, word, rest] = s.match(/^(\d+)\|(\w+)\|([^]*)$/), say = (t) => inside(`epicSay(${JSON.stringify(t)})`), ok = () => say(`${id}|ok|`); ph.got.push(word === 'piece' ? word : `${word}|${rest}`);
  if (word === 'pick' || word === 'leave') return; if (word === 'tap') { ph.taps++; return; }
  if (word === 'begin') { ph.last = null; ph.now = { ...JSON.parse(rest), parts: [] }; }
  else if (word === 'piece') { if (ph.full) { say(`${id}|no|There is not enough free space on this iPhone.`); return; } ph.most = Math.max(ph.most, rest.length); ph.now.parts.push(Buffer.from(rest, 'base64')); }
  else if (word === 'end') { const f = Buffer.concat(ph.now.parts), done = { name: ph.now.name, mime: ph.now.mime, told: ph.now.size, share: ph.now.share, size: f.length, hash: createHash('sha256').update(f).digest('hex') }; ph.now = null; if (done.share) ph.last = done; else ph.files.push(done); }
  else if (word === 'share') { if (!ph.last) { say(`${id}|no|There is nothing to share yet.`); return; } ph.shared++; }
  else if (word === 'awake') ph.awake.push(rest);
  ok();
});
await c.send('Runtime.enable'); await c.send('Page.enable'); await c.send('Runtime.addBinding', { name: 'hand', executionContextName: 'epic-cut' });
await c.send('Page.addScriptToEvaluateOnNewDocument', { worldName: 'epic-cut', source: `if (self === top) { globalThis.webkit = { messageHandlers: { phone: { postMessage: (s) => hand(s) } } };\n${script}\n}` });
const until = (f, ...a) => p.waitForFunction(f, { timeout: 45000 }, ...a), nap = (ms) => new Promise((r) => setTimeout(r, ms)), soon = async (f) => { for (let i = 0; i < 200 && !f(); i++) await nap(50); return f(); };
const press = (name) => p.evaluate((n) => { const e = [...document.querySelectorAll('button')].filter((x) => x.offsetParent && (x.getAttribute('aria-label') ?? x.title ?? '') === n || x.textContent.trim() === n).at(-1); if (!e) throw new Error(`no button ${n}`); e.click(); }, name);
const print = (url) => p.evaluate(async (u) => { const f = await (await fetch(u)).blob(); return [f.size, [...new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()))].map((x) => x.toString(16).padStart(2, '0')).join('')]; }, url);

await p.goto(`${HOME}/`, { waitUntil: 'load' }); await until(() => window.epic && document.querySelector('button'));
check('the page knows the address of the iPhone app', changed === 1, `${changed} file changed`);
check('nothing before the app says hello', await p.evaluate(() => !window.EpicNative));
await inside('epicOpen()'); await until(() => !!window.EpicNative); check('the line crosses from the app\'s world to the page', true);
check('the page sees none of the app\'s own things', await p.evaluate(() => !('epicOpen' in window) && !('epicSay' in window) && !('hand' in window)));
await p.evaluate(() => navigator.vibrate(8)); check('a tick is felt', await soon(() => ph.taps === 1));

const [ch] = await Promise.all([p.waitForFileChooser(), p.evaluate(() => { const i = Object.assign(document.createElement('input'), { type: 'file', multiple: true, accept: 'video/*,image/*' }); i.id = 'probe'; i.style.display = 'none'; document.body.append(i); i.click(); })]);
check('the app hears what a file field wants before it opens', ph.got.includes('pick|video/*,image/*')); await ch.accept([path.join(media, 'code.mp4')]);

// A real export, saved and shared.
await p.evaluate(async () => { localStorage.setItem('epic.export', '{"height":480,"fps":24}'); });
const go = await p.evaluateHandle(() => [...document.querySelectorAll('button')].filter((x) => x.offsetParent && /new|start|create/i.test(x.textContent + (x.getAttribute('aria-label') ?? '')))[0]);
const [c2] = await Promise.all([p.waitForFileChooser({ timeout: 15000 }), go.evaluate((e) => e.click())]); await c2.accept([path.join(media, 'code.mp4')]);
await until(() => epic.get().view === 'editor' && epic.get().project.assets.length === 1); await until(() => !epic.get().importing.some((x) => !x.done)); check('takes a video', true);
await p.evaluate(() => { epic.player.seek(1.5); epic.act.split(); epic.edit((x) => { x.tracks[0].clips = x.tracks[0].clips.slice(0, 1); }); epic.set({ exportOpen: true }); });
await until(() => document.querySelector('.xport .xgo .btn')); await nap(600); await p.evaluate(() => [...document.querySelectorAll('.xport .btn')].filter((x) => /^Export/.test(x.textContent.trim())).at(-1).click());
await until(() => document.querySelector('.xport.is-done') || document.querySelector('.xerr')); check('exports', await p.evaluate(() => !document.querySelector('.xerr')));
check('screen stays on, then may go off', await soon(() => ph.awake.join() === '1,0'), ph.awake.join());
const [size, hash] = await print(await p.evaluate(() => document.querySelector('.xshow video').src));
await press('Share'); await soon(() => ph.shared === 1); check('share goes to the sheet and not to Photos', ph.shared === 1 && !ph.files.length && ph.last.hash === hash);
await press('Share'); await soon(() => ph.shared === 2); check('a second share sends nothing again', ph.shared === 2 && ph.got.filter((x) => x.startsWith('begin')).length === 1);
ph.full = true; await press('Save'); await until(() => document.querySelector('.xport [role=alert]')); check('says when the phone is full', await p.evaluate(() => /free space/.test(document.querySelector('.xport [role=alert]').textContent)) && !ph.files.length); ph.full = false;
await press('Save'); await soon(() => ph.files.length === 1); const f = ph.files[0]; check('saves the very same file in pieces', f?.size === size && f.told === size && f.hash === hash && f.mime === 'video/mp4' && !f.share, `${size} bytes`);
await soon(() => false || ph.got.at(-1).startsWith('end')); await nap(300); await press('Share'); await soon(() => ph.shared === 3); check('share after save works, though the saved file has moved', ph.shared === 3 && ph.last?.hash === hash);
const big = await p.evaluate(async () => { const n = 50e6 + 1, a = new Uint8Array(n); for (let i = 0; i < n; i += 997) a[i] = i; const t = performance.now(); await navigator.share({ files: [new File([a], 'big.webm', { type: 'video/webm' })] }); return { ms: Math.round(performance.now() - t), hash: [...new Uint8Array(await crypto.subtle.digest('SHA-256', a))].map((x) => x.toString(16).padStart(2, '0')).join('') }; });
check('50 MB arrive whole', ph.last.hash === big.hash && ph.most <= 1048576, `${big.ms} ms, largest piece ${ph.most} letters`);

// iOS ended the page: a page loaded anew gets a new line.
await p.reload({ waitUntil: 'load' }); await until(() => window.epic); check('a new page has no line yet', await p.evaluate(() => !window.EpicNative)); await inside('epicOpen()'); await until(() => !!window.EpicNative); const n = ph.taps; await p.evaluate(() => navigator.vibrate(8)); check('and gets its own', await soon(() => ph.taps === n + 1));
await b.close(); srv.close(); console.log(failed ? `${failed} failed` : 'all passed', `${errors.length} messages`); process.exit(failed ? 1 : 0);
