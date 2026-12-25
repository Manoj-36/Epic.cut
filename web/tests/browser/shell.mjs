// The web side of the Android app, in Chrome on this computer: the site comes out of the built APK through the app's own
// Site.java, and a stand-in plays the phone at the other end of the line. It does not test Android itself.
//   APK=/tmp/epic-cut-android/epic-cut-test.apk KEY=/tmp/epic-cut-android/debug.keystore PUPPETEER=... CHROME=... node tests/browser/shell.mjs
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, watch } from './lib.mjs';
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), app = path.join(web, '../android'), media = process.env.EPIC_MEDIA ?? path.join(web, 'tests/media');
const HOME = 'https://appassets.androidplatform.net', PORT = String(process.env.PORT ?? 5297), t = mkdtempSync(path.join(tmpdir(), 'shell-'));
execFileSync('javac', ['-nowarn', '-d', t, path.join(app, 'src/app/epiccut/Site.java'), path.join(app, 'test/app/epiccut/SiteServer.java')], { stdio: 'pipe' });
const srv = spawn('java', ['-cp', t, 'app.epiccut.SiteServer', process.env.APK, PORT, process.env.KEY], { stdio: ['ignore', 'pipe', 'inherit'] });
process.on('exit', () => { srv.kill(); rmSync(t, { recursive: true, force: true }); });
await new Promise((ok) => srv.stdout.once('data', ok));
for (const k of Object.keys(process.env)) if (/^(https?|all)_proxy$/i.test(k)) delete process.env[k]; // everything this test talks to is on this computer
const b = await launch([`--host-resolver-rules=MAP ${new URL(HOME).host}:443 127.0.0.1:${PORT}, MAP * ~NOTFOUND`, '--ignore-certificate-errors']), errors = []; let failed = 0;
const check = (name, ok, more = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, more); };
const p = await b.newPage(); await p.setViewport({ width: 412, height: 915, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); watch(p, errors);
const asked = []; p.on('request', (r) => asked.push(r.url()));
const press = (name) => p.evaluate((n) => { const e = [...document.querySelectorAll('button')].filter((x) => x.offsetParent && (x.getAttribute('aria-label') ?? x.title ?? '') === n || x.textContent.trim() === n).at(-1); if (!e) throw new Error(`no button ${n}`); e.click(); }, name);
const until = (f, ...a) => p.waitForFunction(f, { timeout: 45000 }, ...a);
const back = async () => { await p.evaluate(() => { phone.port.postMessage('0|back|'); }); await new Promise((r) => setTimeout(r, 450)); };

await p.goto(`${HOME}/`, { waitUntil: 'load' }); await until(() => window.epic && document.querySelector('.start-go .btn'));
check('opens from the package', true);
check('WebCodecs and private files allowed', await p.evaluate(async () => isSecureContext && 'VideoEncoder' in window && !!await navigator.storage.getDirectory()));
check('no service worker', await p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length === 0));
check('no way out', await p.evaluate(() => fetch('https://example.com/').then(() => false, () => true)));
check('a piece of a file', await p.evaluate(async () => { const r = await fetch('./licences.txt', { headers: { Range: 'bytes=5-14' } }), all = await (await fetch('./licences.txt')).text(); return r.status === 206 && await r.text() === all.slice(5, 15); }));

// A frame inside the page says hello first: it must be ignored.
await p.evaluate(() => new Promise((ok) => { const f = document.createElement('iframe'); f.src = './link.html'; f.id = 'other'; f.onload = ok; document.body.append(f); }));
await p.frames().at(-1).evaluate(() => { const c = new MessageChannel(); parent.postMessage('epic-cut-shell-1', '*', [c.port2]); });
await new Promise((r) => setTimeout(r, 200)); check('a frame gets no line', await p.evaluate(() => { document.querySelector('#other').remove(); return !window.EpicNative; }));

// The stand-in for Bridge.java.
await p.evaluate(() => {
  const c = new MessageChannel(), ph = window.phone = { port: c.port1, files: [], awake: [], shared: 0, left: 0, sizes: [], full: false, now: null };
  c.port1.onmessage = async (e) => {
    const [, id, word, rest] = e.data.match(/^(\d+)\|(\w+)\|([^]*)$/), ok = () => c.port1.postMessage(`${id}|ok|`);
    if (word === 'leave') { ph.left++; return; }
    if (word === 'awake') ph.awake.push(rest); else if (word === 'share') ph.shared++;
    else if (word === 'begin') ph.now = { ...JSON.parse(rest), parts: [] };
    else if (word === 'piece') { if (ph.full) { c.port1.postMessage(`${id}|no|There is not enough free space on this phone.`); return; } ph.sizes.push(rest.length); ph.now.parts.push(await (await fetch(`data:application/octet-stream;base64,${rest}`)).blob()); }
    else if (word === 'end') { const f = new Blob(ph.now.parts); ph.files.push({ name: ph.now.name, mime: ph.now.mime, told: ph.now.size, size: f.size, hash: [...new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()))].join() }); }
    ok();
  };
  window.postMessage('epic-cut-shell-1', location.origin, [c.port2]);
});
await until(() => !!window.EpicNative); check('the page takes its own line', true);

const [c] = await Promise.all([p.waitForFileChooser(), p.evaluate(() => document.querySelector('.start-go .btn').click())]);
check('the chooser offers several', c.isMultiple()); await c.accept([path.join(media, 'code.mp4'), path.join(media, 'alpha.png')]);
await until(() => epic.get().view === 'editor' && epic.get().project.assets.length === 2); check('takes a video and a picture at once', true);
await until(() => !epic.get().importing.some((x) => !x.done));

// Back, step by step.
await p.evaluate(() => { epic.select(null); epic.set({ sheet: 'filters' }); }); await until(() => document.querySelector('.sheet'));
await back(); check('back closes a sheet', await p.evaluate(() => !epic.get().sheet && epic.get().view === 'editor' && !document.querySelector('.sheet')));
await p.evaluate(() => epic.select(epic.get().project.tracks[0].clips[0].id)); await back(); check('back lets go of a clip', await p.evaluate(() => !epic.get().sel.length && epic.get().view === 'editor'));
await press('Export size'); await until(() => document.querySelector('[role=menu]')); await back(); check('back closes a menu', await p.evaluate(() => !document.querySelector('[role=menu]') && epic.get().view === 'editor'));

// Export, save in pieces, share.
await p.evaluate(() => { localStorage.setItem('epic.export', '{"height":480,"fps":24}'); epic.player.seek(1.5); epic.act.split(); epic.edit((x) => { x.tracks[0].clips = x.tracks[0].clips.slice(0, 1); }); epic.set({ exportOpen: true }); });
await until(() => document.querySelector('.xport')); await back(); check('back closes the export window', await p.evaluate(() => !epic.get().exportOpen));
await p.evaluate(() => epic.set({ exportOpen: true })); await until(() => document.querySelector('.xport .xgo .btn')); await new Promise((r) => setTimeout(r, 600));
await p.evaluate(() => [...document.querySelectorAll('.xport .btn')].filter((x) => /^Export/.test(x.textContent.trim())).at(-1).click());
await until(() => document.querySelector('.xbar') || document.querySelector('.is-done')); const live = await p.evaluate(() => !!document.querySelector('.xbar')); await back();
if (live) check('back does not break an export', await p.evaluate(() => epic.get().exportOpen)); else console.log('skip back during an export: it was done too soon');
await until(() => document.querySelector('.xport.is-done') || document.querySelector('.xerr'));
check('exports', await p.evaluate(() => !document.querySelector('.xerr')), await p.evaluate(() => document.querySelector('.xfacts')?.textContent ?? document.querySelector('.xerr')?.textContent));
check('screen stays on, then may go off', await p.evaluate(() => phone.awake.join() === '1,0'), await p.evaluate(() => phone.awake.join()));
const hash = await p.evaluate(async () => { const f = await (await fetch(document.querySelector('.xshow video').src)).blob(); return [f.size, [...new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()))].join()]; });
await p.evaluate(() => { phone.full = true; }); await press('Save'); await until(() => document.querySelector('.xport [role=alert]'));
check('says when the phone is full', await p.evaluate(() => /free space/.test(document.querySelector('.xport [role=alert]').textContent) && !phone.files.length)); await p.evaluate(() => { phone.full = false; });
await press('Save'); await until(() => phone.files.length === 1); const f = await p.evaluate(() => phone.files[0]);
check('saves the very same file in pieces', f.size === hash[0] && f.told === f.size && f.hash === hash[1] && f.mime === 'video/mp4', `${f.name}, ${f.size} bytes, ${await p.evaluate(() => phone.sizes.length)} pieces`);
await until(() => /Saved/.test(document.querySelector('.xport [role=status]').textContent));
await press('Share'); await until(() => phone.shared === 1); check('shares without saving twice', await p.evaluate(() => phone.files.length === 1));
await back(); check('back closes the finished export', await p.evaluate(() => !epic.get().exportOpen));

// A large file, to see that pieces join and what they cost.
const big = await p.evaluate(async () => { const n = 50e6 + 1, a = new Uint8Array(n); for (let i = 0; i < n; i += 997) a[i] = i; const b = new Blob([a], { type: 'video/webm' }), t = performance.now(); await navigator.share({ files: [new File([b], 'big.webm', { type: b.type })] }); const ms = performance.now() - t, h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', a))].join(), g = phone.files.at(-1); return { ok: g.hash === h && g.size === n, ms: Math.round(ms), most: Math.max(...phone.sizes) }; });
check('50 MB arrive whole', big.ok && big.most <= 1048576, `${big.ms} ms, largest piece ${big.most} letters`);

await back(); check('back goes to the projects', await p.evaluate(() => epic.get().view === 'home' && !phone.left)); await back(); check('back leaves at last', await p.evaluate(() => phone.left === 1));
check('asked nobody else', !asked.some((u) => /^https?:/.test(u) && !u.startsWith(`${HOME}/`) && u !== 'https://example.com/'), `${asked.length} requests`);
await b.close(); console.log(failed ? `${failed} failed` : 'all passed', `${errors.length} messages`); process.exit(failed ? 1 : 0);
