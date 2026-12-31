// Runs the same tests on a virtual phone: Chrome on an Android emulator, or Safari on an iOS Simulator. Both are driven
// from this computer, with nothing to install: Chrome through its own debugging port, Safari through Apple's safaridriver.
// EPIC_PHONE=android (emulator running, adb on the path) or EPIC_PHONE=ios (EPIC_UDID names a booted Simulator).
// EPIC_PHONE=mac is Safari on this Mac itself, with a mouse: not a phone, but driven the same way.
import { execFile, execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const KIND = process.env.EPIC_PHONE, PORT = 5290, CALL = +(process.env.EPIC_WAIT || 420000);
const code = (f, args) => `(${typeof f === 'string' ? `()=>(${f})` : f})(...${JSON.stringify(args.map((a) => a ?? null))})`;
const wrap = (c) => `(async()=>{try{const v=await ${c};return JSON.stringify({v:v===undefined?null:v})}catch(e){return JSON.stringify({e:String(e&&e.stack?e.message+'\\n'+e.stack:e).slice(0,900)})}})()`;
const open = (s) => { const r = JSON.parse(s); if (r.e) throw new Error(r.e); return r.v; };
const late = (p, ms, what) => { let k; return Promise.race([p, new Promise((_, no) => { k = setTimeout(() => no(new Error(`no answer from the phone in ${Math.round(ms / 1000)} s: ${what}`)), ms); })]).finally(() => clearTimeout(k)); };

// ---------- Chrome on Android ----------
const android = async () => {
  const adb = async (...a) => { for (let i = 0; ; i++) { try { return (await run('adb', a, { maxBuffer: 1e8, encoding: 'buffer', timeout: 60000 })).stdout; } catch (e) { if (i > 5 || !/offline|not found|no devices|timed|SIGTERM/i.test(String(e.message) + e.signal)) throw e; await sleep(5000); } } }, DEV = 'http://127.0.0.1:9222';
  let ws, no = 0, wait = new Map();
  const cdp = (method, params = {}) => new Promise((ok, bad) => { if (ws?.readyState !== 1) { bad(new Error('the phone browser is gone')); return; } const id = ++no; wait.set(id, [ok, bad]); ws.send(JSON.stringify({ id, method, params })); });
  const connect = async () => {
    ws = null; for (let i = 0; i < 60; i++) { try { const l = await (await fetch(`${DEV}/json`)).json(), p = l.find((x) => x.type === 'page' && x.webSocketDebuggerUrl); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; }); break; } } catch { /* not up yet */ } await sleep(1000); }
    if (ws?.readyState !== 1) throw new Error('Chrome on the phone does not answer');
    ws.onmessage = (m) => { const d = JSON.parse(m.data), w = wait.get(d.id); if (!w) return; wait.delete(d.id); if (d.error) w[1](new Error(d.error.message)); else w[0](d.result); };
    ws.onclose = () => { for (const [, bad] of wait.values()) bad(new Error('the page on the phone went away')); wait = new Map(); };
    await cdp('Page.enable'); await cdp('Runtime.enable');
  };
  const launch = async () => { if (!(await run('adb', ['get-state'], { timeout: 15000 }).catch(() => null))) { console.log('    the virtual phone itself was gone and is started again'); await run('bash', [new URL('./emu.sh', import.meta.url).pathname], { timeout: 400000 }); } await adb('shell', 'input', 'keyevent', 'KEYCODE_HOME'); await sleep(2500); await adb('shell', 'am', 'force-stop', 'com.android.chrome'); await sleep(500); /* as a person does: leave it, then close it */ await adb('reverse', `tcp:${PORT}`, `tcp:${PORT}`); await adb('forward', 'tcp:9222', 'localabstract:chrome_devtools_remote'); await adb('shell', 'am', 'start', '-n', 'com.android.chrome/com.google.android.apps.chrome.Main', '-a', 'android.intent.action.VIEW', '-d', `http://127.0.0.1:${PORT}/__blank`); await sleep(2500); await connect(); };
  await launch();
  const still = async (e) => { if (/no answer/.test(e.message)) console.log(`    the page stands still; what the phone is busy with:\n${String(await adb('shell', 'top -b -n 1 -m 8').catch(() => '')).slice(0, 1500)}`); throw e; };
  const touch = (type, pts) => late(cdp('Input.dispatchTouchEvent', { type, touchPoints: pts }), 90000, 'a finger').catch(still);
  return {
    async eval(c, ms) { const r = await late(cdp('Runtime.evaluate', { expression: wrap(c), awaitPromise: true, returnByValue: true, userGesture: false }), Math.min(ms, 300000), 'script').catch(still); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return open(r.result.value); },
    go: (u) => cdp('Page.navigate', { url: u }), reload: () => cdp('Page.reload'),
    async fingers(steps) { for (const [k, s] of steps.entries()) { await touch(k === 0 ? 'touchStart' : k === steps.length - 1 && !s.pts ? 'touchEnd' : 'touchMove', (s.pts ?? []).map(([x, y], id) => ({ x, y, id }))); if (s.wait) await sleep(s.wait); } },
    type: (s) => cdp('Input.insertText', { text: s }),
    async key(k) { const code = { Enter: 13, Escape: 27, Backspace: 8 }[k]; await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: code, ...(k === 'Enter' ? { text: '\r' } : {}) }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: code }); },
    picture: async (f) => fs.writeFileSync(f, await adb('exec-out', 'screencap', '-p')), again: launch, adb, stop: async () => { ws?.close(); },
  };
};

// ---------- Safari on an iOS Simulator ----------
const ios = async () => {
  const udid = process.env.EPIC_UDID, D = 'http://127.0.0.1:4455', log = fs.openSync(process.env.EPIC_DRIVER_LOG || '/dev/null', 'w'), drv = spawn('safaridriver', ['-p', '4455'], { stdio: ['ignore', log, log] }); await sleep(1500);
  const call = async (m, p, b) => { const r = await fetch(D + p, { method: m, headers: { 'content-type': 'application/json' }, ...(b ? { body: JSON.stringify(b) } : {}) }), j = await r.json().catch(() => ({})); if (!r.ok || j.value?.error) throw new Error(`${p.split('/').slice(3).join('/')}: ${j.value?.error ?? r.status} ${j.value?.message ?? ''}`.slice(0, 500)); return j.value; };
  let S, caps;
  const begin = async () => { let err; for (let i = 0; i < 6; i++) { try { const v = await call('POST', '/session', { capabilities: { alwaysMatch: KIND === 'mac' ? { browserName: 'safari' } : { browserName: 'Safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': udid } } }); S = `/session/${v.sessionId}`; caps = v.capabilities; await call('POST', `${S}/timeouts`, { script: CALL, pageLoad: 90000, implicit: 0 }); if (KIND === 'mac') await call('POST', `${S}/window/rect`, { x: 0, y: 0, width: 1400, height: 960 }).catch(() => {}); return; } catch (e) { err = e; console.log(`    Safari did not start: ${String(e.message).slice(0, 300)}`); await sleep(6000); } } throw err; };
  await begin();
  return {
    async eval(c, ms) { return open(await late(call('POST', `${S}/execute/async`, { script: `const cb=arguments[arguments.length-1];${wrap(c)}.then(cb)`, args: [] }), ms, 'script')); },
    go: (u) => call('POST', `${S}/url`, { url: u }), reload: () => call('POST', `${S}/refresh`, {}),
    async fingers(steps) {
      const n = steps[0].pts.length, actions = Array.from({ length: n }, (_, f) => {
        const a = []; steps.forEach((s, k) => { if (s.pts) a.push({ type: 'pointerMove', duration: k ? steps[k - 1].wait ?? 8 : 0, x: Math.round(s.pts[f][0]), y: Math.round(s.pts[f][1]), origin: 'viewport' }); if (k === 0) { a.push({ type: 'pointerDown', button: 0 }); if (s.wait) a.push({ type: 'pause', duration: s.wait }); } });
        a.push({ type: 'pointerUp', button: 0 }); return { type: 'pointer', id: `finger${f}`, parameters: { pointerType: KIND === 'mac' ? 'mouse' : 'touch' }, actions: a }; });
      await late(call('POST', `${S}/actions`, { actions }), 45000, 'a finger'); await call('DELETE', `${S}/actions`).catch(() => {});
    },
    async type(s) { const e = await call('GET', `${S}/element/active`); await call('POST', `${S}/element/${Object.values(e)[0]}/value`, { text: s }); },
    async key(k) { await this.type({ Enter: '\uE007', Escape: '\uE00C', Backspace: '\uE003' }[k] ?? k); },
    picture: async (f) => (KIND === 'mac' ? fs.writeFileSync(f, Buffer.from(await call('GET', `${S}/screenshot`), 'base64')) : run('xcrun', ['simctl', 'io', udid, 'screenshot', f])), /** A person closes the tab and opens the app again. A new session of the driver forgets everything, like a private tab, so the old tab is closed and a new one opened. */
    again: async () => { try { const old = await call('GET', `${S}/window`), w = await call('POST', `${S}/window/new`, { type: 'tab' }); await call('DELETE', `${S}/window`); void old; await call('POST', `${S}/window`, { handle: w.handle }); } catch (e) { console.log('    no new tab from the driver, so Safari starts anew:', String(e.message).slice(0, 160)); await call('DELETE', S).catch(() => {}); await sleep(1000); await begin(); } }, stop: async () => { await call('DELETE', S).catch(() => {}); drv.kill(); },
  };
};

/** In front of a worker when a test sets \`__watch\`: what the worker says, and small copies of the pictures it reads. */
const SEE = `const B=new BroadcastChannel('epic-see');for(const k of['info','warn','error']){const o=console[k];console[k]=(...a)=>{B.postMessage(k+': '+a.map(String).join(' ').slice(0,400));o.apply(console,a)}}
let n=0;const P=OffscreenCanvasRenderingContext2D.prototype,g=P.getImageData;P.getImageData=function(x,y,w,h,...r){const d=g.call(this,x,y,w,h,...r);if(w===h&&w>=256&&w<=1100&&n<90){n++;const s=n<6?w:n<10?256:96,q=new Uint8Array(s*s*3);for(let i=0;i<s;i++)for(let j=0;j<s;j++){const a=(((i*h/s)|0)*w+((j*w/s)|0))*4,b=(i*s+j)*3;q[b]=d.data[a];q[b+1]=d.data[a+1];q[b+2]=d.data[a+2]}B.postMessage({w,s,q})}return d};`;
/** Loaded before the app: tells the front server about every error, and hands files to the app's own file fields. */
export const PRE = `(()=>{const say=(s)=>{try{navigator.sendBeacon('/__err',String(s).slice(0,600))}catch{}};
addEventListener('error',(e)=>say('page: '+(e.error&&e.error.stack?e.message+' '+e.error.stack:e.message||'could not load '+(e.target&&(e.target.src||e.target.href)))),true);addEventListener('unhandledrejection',(e)=>say('promise: '+(e.reason&&e.reason.stack?e.reason.message+' '+e.reason.stack:e.reason)));
for(const k of['error','warn']){const o=console[k];console[k]=(...a)=>{say(k+': '+a.map((x)=>x&&x.stack?x.message+' '+x.stack:typeof x==='object'?JSON.stringify(x):x).join(' '));o.apply(console,a)}}
globalThis.__said=[];globalThis.__sights=[];new BroadcastChannel('epic-see').onmessage=(e)=>{if(typeof e.data==='string')__said.push(e.data);else __sights.push(e.data)};const PRE2=${JSON.stringify(SEE)};const W=Worker,urls=new Map();globalThis.Worker=class extends W{constructor(u,o){const at=new URL(u,document.baseURI);if(at.protocol!=='blob:'&&(o||{}).type==='module'&&globalThis.__watch){at.searchParams.set('entry','1');const real=at.href;if(!urls.has(real)){const p=URL.createObjectURL(new Blob([PRE2],{type:'text/javascript'}));urls.set(real,URL.createObjectURL(new Blob(['import '+JSON.stringify(p)+';import '+JSON.stringify(real)+';'],{type:'text/javascript'})))}super(urls.get(real),o)}else super(u,o);this.addEventListener('error',(e)=>say('worker '+String(u).split('/').pop()+': '+(e.message||'could not start')))}};
globalThis.__sound=[];globalThis.__long=[];globalThis.__count={};setInterval(()=>{fetch('/__beat',{method:'POST',keepalive:true}).catch(()=>{})},1000);const c=HTMLInputElement.prototype.click;HTMLInputElement.prototype.click=function(){if(this.type==='file'&&globalThis.__choose){globalThis.__chooser=this;return}return c.call(this)};})();`;

const TYPES = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', wav: 'audio/wav', mp3: 'audio/mpeg', m4a: 'audio/mp4', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
let the;
const TRACE = process.env.EPIC_OUT && KIND ? path.join(process.env.EPIC_OUT, 'trace.txt') : null, T0 = Date.now();
/** What Safari is doing when it does not answer: where its programs stand, three seconds long. */
let taken = 0;
const samples = (t) => { if (taken++ > 1) return; execFile('sh', ['-c', `ps -axo pid,pcpu,rss,comm | grep -iE 'WebContent|WebKit.GPU|MobileSafari|safaridriver' | grep -v grep; for p in $(pgrep -f 'WebKit.WebContent|WebKit.GPU' | head -6); do echo "== $p"; sample $p 3 -mayDie 2>/dev/null | head -160 | cut -c1-200; done`], { timeout: 60000, maxBuffer: 2e7 }, (_, o) => fs.writeFileSync(path.join(process.env.EPIC_OUT, `stuck-${((t - T0) / 1000).toFixed(0)}.txt`), String(o))); };
/** Writes down what was asked of the phone and how long it took. */
const traced = (p) => { if (!TRACE) return p; for (const k of ['eval', 'go', 'reload', 'fingers', 'type', 'key', 'again', 'picture']) { const f = p[k].bind(p); p[k] = async (...a) => { const t = Date.now(), note = (s) => fs.appendFileSync(TRACE, `${((t - T0) / 1000).toFixed(1)} ${k} ${Date.now() - t} ms ${s} ${JSON.stringify(a[0] ?? '').slice(0, 150)}\n`); const stuck = process.platform === 'darwin' && k !== 'picture' ? setTimeout(() => samples(t), 50000) : 0; try { const r = await f(...a); if (Date.now() - t > 1500) note('slow'); return r; } catch (e) { note(`FAILED ${e.message.slice(0, 200)}`); throw e; } finally { clearTimeout(stuck); } }; } return p; };
/** The phone, started once. */
export const phone = async () => (the ??= traced(await (KIND === 'android' ? android() : ios())));
/** A page that looks to the tests like the one they know from the computer. */
export const pageOf = async (front, Skip) => {
  const p = await phone(), later = (what) => { throw new Skip(`${what}: not on a virtual phone`); };
  const page = {
    evaluate: (f, ...a) => p.eval(code(f, a), CALL),
    async load() { const t0 = Date.now(); for (;;) { const s = await p.eval('({r:document.readyState,u:location.href})', 20000).catch(() => null); if (s?.r === 'complete' && !s.u.startsWith('about:')) return; if (Date.now() - t0 > 90000) throw new Error('the page did not finish loading'); await sleep(150); } },
    async goto(u) { await p.go(u); await sleep(250); await this.load(); }, async reload() { await p.eval('(globalThis.__old=1)', 20000).catch(() => {}); await p.reload(); for (let i = 0; i < 60; i++) { if (!(await p.eval('globalThis.__old??0', 20000).catch(() => 1))) break; await sleep(200); } await this.load(); },
    async waitForFunction(f, { timeout = 30000, polling = 150 } = {}, ...a) { const t0 = Date.now(); for (;;) { if (await this.evaluate(f, ...a).catch((e) => { if (/gone|went away/.test(e.message)) throw e; return false; })) return true; if (Date.now() - t0 > timeout) throw new Error(`waited ${timeout / 1000} s for ${String(f).slice(0, 160)}`); await sleep(+polling || 100); } },
    waitForSelector(s, o) { return this.waitForFunction((q) => !!document.querySelector(q), o, s); },
    screenshot: ({ path: f }) => p.picture(f), workers: () => later('looking into the workers'), setViewport: () => later('another screen size'), createCDPSession: () => later('browser internals'), focus: (s) => p.eval(code((q) => document.querySelector(q).focus(), [s]), CALL),
    keyboard: { type: (s) => p.type(s), press: (k) => (['Enter', 'Escape', 'Backspace'].includes(k) ? p.key(k) : later(`the ${k} key`)), down: () => later('held keys'), up: () => later('held keys') },
    mouse: { move: () => later('a mouse'), down: () => later('a mouse'), up: () => later('a mouse'), wheel: () => later('a mouse') },
    waitForFileChooser(o) { const c = this.chooser(o); c.catch(() => {}); return c; }, // who asks for it may stop before it comes
    async chooser({ timeout = 20000 } = {}) {
      await this.evaluate(() => { globalThis.__choose = true; globalThis.__chooser = null; }); await this.waitForFunction(() => !!globalThis.__chooser, { timeout });
      return { accept: (fs) => this.evaluate(async (names, types) => { const d = new DataTransfer(), i = globalThis.__chooser; for (const n of names) { const b = await (await fetch(`/__media/${n}`)).blob(); d.items.add(new File([b], n, { type: types[n.split('.').pop()] ?? '' })); } globalThis.__choose = false; i.files = d.files; i.dispatchEvent(new Event('change', { bubbles: true })); }, fs.map((f) => path.basename(f)), TYPES) };
    },
  };
  const env = p; return { page, phone: env };
};
/** Forgets what the last test left on the phone. The AI files stay, as they would for a person. */
export const wipe = (page) => page.evaluate(() => Promise.race([new Promise((ok) => setTimeout(ok, 15000)), (async () => {
  localStorage.clear(); sessionStorage.clear(); for (const n of ['epic-lists', 'epic-files', 'epic-speech-1']) await caches.delete(n).catch(() => {}); for (const n of await caches.keys()) { const c = await caches.open(n); for (const q of await c.keys()) if (/models\/speech\/manifest/.test(q.url)) await c.delete(q); } // or the last test's project opens again, without its files
  for (const n of ['epic-cut', ...((await indexedDB.databases?.()) ?? []).map((d) => d.name)]) await new Promise((ok) => { const q = indexedDB.deleteDatabase(n); q.onsuccess = q.onerror = q.onblocked = ok; });
  try { const r = await navigator.storage.getDirectory(); for await (const n of r.keys()) await r.removeEntry(n, { recursive: true }).catch(() => {}); } catch { /* nothing kept */ }
})()]).then(() => 0));
let tip;
/** Taps and drags with one or two fingers. */
export const hand = (page, p) => ({
  /** Safari 26 lays a tip of its own over the lower half of the page for a first-time user, and it swallows the finger. There the page is told directly. */
  tap: async (x, y) => { if (KIND === 'ios' && (tip ??= await page.evaluate(() => +(navigator.userAgent.match(/Version\/(\d+)/)?.[1] ?? 0) >= 26))) return page.evaluate((x, y) => { const e = document.elementFromPoint(x, y), o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, pointerId: 5, pointerType: 'touch', isPrimary: true }; e.dispatchEvent(new PointerEvent('pointerdown', { ...o, buttons: 1 })); e.dispatchEvent(new PointerEvent('pointerup', o)); const q = e.closest('button,a,label,input,[role]') ?? e; if (q.click) q.click(); else q.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }, x, y); return p.fingers([{ pts: [[x, y]], wait: 50 }, {}]); },
  async drag(x0, y0, x1, y1, { steps = 12, hold = 0, wait = 8 } = {}) {
    if (KIND === 'ios' && (tip ??= await page.evaluate(() => +(navigator.userAgent.match(/Version\/(\d+)/)?.[1] ?? 0) >= 26)) && y0 > (await page.evaluate(() => innerHeight)) - 330) { // under the tip of iOS 26 a real finger does not reach the page
      await page.evaluate(async (x0, y0, x1, y1, steps, hold, wait) => {
        const E = Element.prototype; if (!E.__cap) { const set = E.setPointerCapture; E.__cap = set; E.setPointerCapture = function (id) { if (id === 5) window.__held = this; else set.call(this, id); }; }
        window.__held = null; const e = document.elementFromPoint(x0, y0); if (e?.type === 'range') { const r = e.getBoundingClientRect(), u = Math.min(1, Math.max(0, (x1 - r.x - 10) / (r.width - 20))), v = +e.min + u * (+e.max - +e.min); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, String(v)); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); await T.flush(); return; } const ev = (n, x, y, b) => (window.__held ?? e).dispatchEvent(new PointerEvent(n, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, pointerId: 5, pointerType: 'touch', isPrimary: true, buttons: b })), nap = (ms) => new Promise((r) => setTimeout(r, ms));
        ev('pointerdown', x0, y0, 1); await nap(hold || 16); for (let i = 1; i <= steps; i++) { ev('pointermove', x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, 1); await nap(wait); } ev('pointerup', x1, y1, 0); window.__held = null; await T.flush();
      }, x0, y0, x1, y1, steps, hold, wait); return;
    }
    const at = (i) => [x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps]; await p.fingers([{ pts: [at(0)], wait: hold || 16 }, ...Array.from({ length: steps }, (_, i) => ({ pts: [at(i + 1)], wait })), {}]); await page.evaluate(() => T.flush()); },
  /** Along these places without letting go. */
  async path(l, wait = 16) { await p.fingers([...l.map((q) => ({ pts: [q], wait })), {}]); await page.evaluate(() => T.flush()); },
  async pinch(_c, x, y, from, to, steps = 10) { const q = (r) => [[x - r, y], [x + r, y]]; await p.fingers([{ pts: q(from), wait: 16 }, ...Array.from({ length: steps }, (_, i) => ({ pts: q(from + ((to - from) * (i + 1)) / steps), wait: 16 })), {}]); await page.evaluate(() => T.flush()); },
});
void execFileSync;
