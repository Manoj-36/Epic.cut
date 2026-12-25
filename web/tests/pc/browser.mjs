// Drives an installed Chrome or Edge with nothing to install: the few calls the test kit makes, spoken to the browser's own
// debugging port. Named and shaped like puppeteer-core, which the kit uses where that is there (lib.mjs picks).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FLAGS = ['--headless=new', '--hide-scrollbars', '--allow-pre-commit-input', '--disable-background-networking', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-breakpad', '--disable-component-extensions-with-background-pages', '--disable-default-apps', '--disable-dev-shm-usage', '--disable-hang-monitor', '--disable-infobars', '--disable-ipc-flooding-protection', '--disable-popup-blocking', '--disable-prompt-on-repost', '--disable-renderer-backgrounding', '--disable-search-engine-choice-screen', '--disable-sync', '--enable-automation', '--force-color-profile=srgb', '--metrics-recording-only', '--no-first-run', '--no-default-browser-check', '--password-store=basic', '--disable-features=Translate,AcceptCHFrame,MediaRouter,OptimizationHints,ProcessPerSiteUpToMainFrameThreshold,IsolateSandboxedIframes,msEdgeFRE,msSmartScreenProtection'];
/** The page moved on while a question was open. Worth asking again. */
const MOVED = /context was destroyed|Cannot find (default execution )?context|navigated or closed|Cannot find context/i;

const KEYS = { Enter: [13, '\r'], Escape: [27], Backspace: [8], Tab: [9], Delete: [46], ' ': [32, ' ', 'Space'], ArrowLeft: [37], ArrowUp: [38], ArrowRight: [39], ArrowDown: [40], Home: [36], End: [35], PageUp: [33], PageDown: [34], Shift: [16, '', 'ShiftLeft'], Control: [17, '', 'ControlLeft'], Alt: [18, '', 'AltLeft'], Meta: [91, '', 'MetaLeft'] };
const SIGNS = { '-': [189, 'Minus'], '=': [187, 'Equal'], '[': [219, 'BracketLeft'], ']': [221, 'BracketRight'], '\\': [220, 'Backslash'], ';': [186, 'Semicolon'], "'": [222, 'Quote'], ',': [188, 'Comma'], '.': [190, 'Period'], '/': [191, 'Slash'], '`': [192, 'Backquote'] };
const UPPER = { '_': '-', '+': '=', '{': '[', '}': ']', '|': '\\', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/', '~': '`', '!': '1', '@': '2', '#': '3', $: '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0' };
const BITS = { Alt: 1, Control: 2, Meta: 4, Shift: 8 };
const keyOf = (k, held = 0) => {
  if (/^Key[A-Z]$/.test(k)) k = held & 8 ? k[3] : k[3].toLowerCase(); else if (/^Digit\d$/.test(k)) k = k[5];
  if (KEYS[k]) return { key: k, code: KEYS[k][2] ?? k, vk: KEYS[k][0], text: KEYS[k][1] ?? '' };
  const low = UPPER[k] ?? k.toLowerCase();
  if (/^[a-z]$/.test(low)) return { key: k, code: `Key${low.toUpperCase()}`, vk: low.toUpperCase().charCodeAt(0), text: k };
  if (/^\d$/.test(low)) return { key: k, code: `Digit${low}`, vk: low.charCodeAt(0), text: k };
  if (SIGNS[low]) return { key: k, code: SIGNS[low][1], vk: SIGNS[low][0], text: k };
  return null;
};

class Wire {
  constructor(ws, ms) { this.ws = ws; this.ms = ms; this.no = 0; this.open = new Map(); this.ears = new Map(); ws.onmessage = (m) => this.got(JSON.parse(m.data)); ws.onclose = () => { this.gone = true; for (const o of this.open.values()) o.bad(new Error('the browser went away')); this.open.clear(); }; }
  got(d) {
    if (d.id) { const o = this.open.get(d.id); if (!o) return; this.open.delete(d.id); clearTimeout(o.k); if (d.error) o.bad(new Error(`${o.what}: ${d.error.message}`)); else o.ok(d.result); return; }
    if (d.method === 'Target.detachedFromTarget') this.drop(d.params.sessionId);
    this.ears.get(d.sessionId ?? '')?.(d.method, d.params);
  }
  drop(sid) { for (const [id, o] of this.open) if (o.sid === sid) { this.open.delete(id); clearTimeout(o.k); o.bad(new Error(`${o.what}: the page or worker was closed`)); } }
  send(method, params = {}, sid, ms = this.ms) {
    if (this.gone) return Promise.reject(new Error('the browser went away'));
    return new Promise((ok, bad) => { const id = ++this.no; this.open.set(id, { ok, bad, sid, what: method, k: setTimeout(() => { this.open.delete(id); bad(new Error(`${method}: no answer in ${Math.round(ms / 1000)} s`)); }, ms) }); this.ws.send(JSON.stringify({ id, method, params, ...(sid ? { sessionId: sid } : {}) })); });
  }
}

const asText = (a) => (a.unserializableValue ?? ('value' in a ? (typeof a.value === 'object' ? JSON.stringify(a.value) : String(a.value)) : a.description ?? a.type));
const thrown = (x) => { const e = x.exception, m = e?.description ?? (e && 'value' in e ? String(e.value) : x.text); const err = new Error(m.split('\n    at ')[0].replace(/^(Error|TypeError|RangeError|DOMException|ReferenceError|SyntaxError): /, (q) => (q === 'Error: ' ? '' : q))); err.stack = m; return err; };
const source = (f, args) => (typeof f === 'string' ? f : `(${f})(${args.map((a) => (a === undefined ? 'undefined' : JSON.stringify(a))).join(',')})`);

/** Something that runs scripts: a page, or one of its workers. */
class Place {
  constructor(wire, sid) { this.wire = wire; this.sid = sid; this.client = { send: (m, p) => wire.send(m, p, sid) }; }
  async run(expression, more = {}) { const r = await this.wire.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true, ...more }, this.sid); if (r.exceptionDetails) throw thrown(r.exceptionDetails); return r.result; }
  async evaluate(f, ...a) { const r = await this.run(source(f, a)); if (r.unserializableValue) return r.unserializableValue === '-0' ? -0 : Number(r.unserializableValue); return r.value; }
}
class Hand extends Place { constructor(page, id) { super(page.wire, page.sid); this.id = id; } async evaluate(f, ...a) { const r = await this.wire.send('Runtime.callFunctionOn', { functionDeclaration: `async function(...a){return (${f})(this,...a)}`, objectId: this.id, arguments: a.map((value) => ({ value })), awaitPromise: true, returnByValue: true, userGesture: true }, this.sid); if (r.exceptionDetails) throw thrown(r.exceptionDetails); return r.result.value; } }
class WebWorker extends Place { constructor(wire, sid, at) { super(wire, sid); this.at = at; } url() { return this.at; } }

class Page extends Place {
  constructor(ctx, sid, target) {
    super(ctx.wire, sid); this.ctx = ctx; this.target = target; this.own = []; this.say = { console: [], pageerror: [], request: [], worker: [] }; this.at = 'about:blank'; this.loads = new Set(); this.held = 0; this.mx = 0; this.my = 0; this.down = 0;
    this.wire.ears.set(sid, (m, p) => this.heard(m, p, this)); const page = this;
    this.keyboard = {
      async down(k) { const d = keyOf(k, page.held); if (!d) throw new Error(`no key ${k}`); page.held |= BITS[k] ?? 0; const text = page.held & ~8 ? '' : d.text; await page.client.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', modifiers: page.held, windowsVirtualKeyCode: d.vk, code: d.code, key: d.key, text, unmodifiedText: text }); },
      async up(k) { const d = keyOf(k, page.held); page.held &= ~(BITS[k] ?? 0); await page.client.send('Input.dispatchKeyEvent', { type: 'keyUp', modifiers: page.held, windowsVirtualKeyCode: d.vk, code: d.code, key: d.key }); },
      async press(k) { await this.down(k); await this.up(k); },
      async type(s) { for (const c of s) { if (keyOf(c)) await this.press(c); else await page.client.send('Input.insertText', { text: c }); } },
    };
    const mouse = (type, more) => page.client.send('Input.dispatchMouseEvent', { type, x: page.mx, y: page.my, modifiers: page.held, buttons: page.down, pointerType: 'mouse', ...more });
    this.mouse = {
      async move(x, y, { steps = 1 } = {}) { const a = page.mx, b = page.my; for (let i = 1; i <= steps; i++) { page.mx = a + ((x - a) * i) / steps; page.my = b + ((y - b) * i) / steps; await mouse('mouseMoved', { button: page.down ? 'left' : 'none' }); } },
      async down({ clickCount = 1 } = {}) { page.down = 1; await mouse('mousePressed', { button: 'left', clickCount }); },
      async up({ clickCount = 1 } = {}) { page.down = 0; await mouse('mouseReleased', { button: 'left', clickCount }); },
      async click(x, y, { count = 1 } = {}) { await this.move(x, y); for (let i = 1; i <= count; i++) { await this.down({ clickCount: i }); await this.up({ clickCount: i }); } },
      wheel: ({ deltaX = 0, deltaY = 0 } = {}) => mouse('mouseWheel', { deltaX, deltaY }),
    };
    const touch = (type, pts) => page.client.send('Input.dispatchTouchEvent', { type, touchPoints: pts, modifiers: page.held });
    this.touchscreen = { touchStart: (x, y) => touch('touchStart', [{ x: Math.round(x), y: Math.round(y), radiusX: 0.5, radiusY: 0.5, force: 0.5, id: 1 }]), touchMove: (x, y) => touch('touchMove', [{ x: Math.round(x), y: Math.round(y), radiusX: 0.5, radiusY: 0.5, force: 0.5, id: 1 }]), touchEnd: () => touch('touchEnd', []), async tap(x, y) { await this.touchStart(x, y); await this.touchEnd(); } };
  }
  async begin() { const s = this.client.send; await Promise.all([s('Page.enable'), s('Runtime.enable'), s('Log.enable'), s('Network.enable'), s('Page.setLifecycleEventsEnabled', { enabled: true }), s('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true })]); this.main = (await s('Page.getFrameTree')).frameTree.frame.id; return this; }
  tell(k, v) { for (const f of this.say[k]) f(v); }
  on(k, f) { (this.say[k] ??= []).push(f); return this; }
  heard(m, p, from) {
    if (m === 'Runtime.consoleAPICalled') { const type = p.type === 'warning' ? 'warn' : p.type, text = p.args.map(asText).join(' '); this.tell('console', { type: () => type, text: () => text }); }
    else if (m === 'Log.entryAdded') { if (p.entry.source !== 'worker') { const type = p.entry.level === 'warning' ? 'warn' : p.entry.level; this.tell('console', { type: () => type, text: () => p.entry.text }); } }
    else if (m === 'Runtime.exceptionThrown') this.tell('pageerror', thrown(p.exceptionDetails));
    else if (m === 'Network.requestWillBeSent') this.tell('request', { url: () => p.request.url });
    else if (m === 'Target.attachedToTarget') {
      const { sessionId: sid, targetInfo: i } = p, w = i.type === 'worker' ? new WebWorker(this.wire, sid, i.url) : null; if (w) { this.own.push(w); this.wire.ears.set(sid, (a, b) => this.heard(a, b, w)); }
      const s = (a, b) => this.wire.send(a, b, sid).catch(() => {}); if (w) { void s('Runtime.enable'); void s('Network.enable'); void s('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }); } void s('Runtime.runIfWaitingForDebugger');
    } else if (m === 'Target.detachedFromTarget') { this.own = this.own.filter((w) => w.sid !== p.sessionId); this.wire.ears.delete(p.sessionId); }
    else if (from !== this) return;
    else if (m === 'Page.frameNavigated') { if (!p.frame.parentId) { this.at = p.frame.url + (p.frame.urlFragment ?? ''); this.main = p.frame.id; } }
    else if (m === 'Page.navigatedWithinDocument') { if (p.frameId === this.main) this.at = p.url; }
    else if (m === 'Page.lifecycleEvent') { if (p.frameId === this.main && p.name === 'load') { this.loads.add(p.loaderId); this.last = p.loaderId; } }
    else if (m === 'Page.fileChooserOpened') { this.chooser?.(p); }
    else if (m === 'Inspector.targetCrashed') { this.wire.drop(this.sid); }
  }
  url() { return this.at; } workers() { return this.own.slice(); } browserContext() { return this.ctx; }
  async arrive(done, ms, what) { const t0 = Date.now(); while (!done()) { if (Date.now() - t0 > ms) throw new Error(`Navigation timeout of ${ms} ms exceeded: ${what}`); await sleep(5); } }
  async goto(url, { timeout = 30000 } = {}) { const r = await this.client.send('Page.navigate', { url }); if (r.errorText) throw new Error(`${r.errorText} at ${url}`); if (r.loaderId) await this.arrive(() => this.loads.has(r.loaderId), timeout, url); }
  async reload({ timeout = 30000 } = {}) { const was = this.last; await this.client.send('Page.reload'); await this.arrive(() => this.last !== was, timeout, 'reload'); }
  async waitForFunction(f, { timeout = 30000, polling = 'raf' } = {}, ...a) {
    const t0 = Date.now(), each = Math.max(5, +polling || 16), code = `(async()=>!!(await ${typeof f === 'string' ? `(${f})` : source(f, a)}))()`;
    for (;;) { try { if (await this.evaluate(code)) return true; } catch (e) { if (!MOVED.test(e.message)) throw e; } if (Date.now() - t0 > timeout) throw new Error(`Waiting failed: ${timeout}ms exceeded: ${String(f).replace(/\s+/g, ' ').slice(0, 200)}`); await sleep(each); }
  }
  waitForSelector(s, o) { return this.waitForFunction((q) => !!document.querySelector(q), o, s); }
  async evaluateHandle(f, ...a) { return new Hand(this, (await this.run(source(f, a), { returnByValue: false })).objectId); }
  async $(s) { const r = await this.run(`document.querySelector(${JSON.stringify(s)})`, { returnByValue: false }); if (!r.objectId) return null; const h = new Hand(this, r.objectId); h.uploadFile = (...files) => this.client.send('DOM.setFileInputFiles', { files: files.map((x) => path.resolve(x)), objectId: r.objectId }); h.screenshot = async (o) => { const b = await h.evaluate((e) => { e.scrollIntoView({ block: 'nearest' }); const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, width: q.width, height: q.height }; }); return this.screenshot({ ...o, clip: b }); }; h.boundingBox = () => h.evaluate((e) => { const q = e.getBoundingClientRect(); return q.width || q.height ? { x: q.x, y: q.y, width: q.width, height: q.height } : null; }); h.click = () => this.click(s); return h; }
  focus(s) { return this.evaluate((q) => document.querySelector(q).focus(), s); }
  async click(s) { const b = await this.evaluate((q) => { const e = document.querySelector(q); if (!e) return null; e.scrollIntoView({ block: 'center', inline: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, s); if (!b) throw new Error(`No element found for selector: ${s}`); await this.mouse.click(...b); }
  async type(s, x) { await this.focus(s); await this.keyboard.type(x); }
  async waitForFileChooser({ timeout = 30000 } = {}) { let k; const got = new Promise((ok, bad) => { this.chooser = ok; k = setTimeout(() => bad(new Error(`Waiting for FileChooser failed: ${timeout}ms exceeded`)), timeout); }); got.catch(() => {}); await this.client.send('Page.setInterceptFileChooserDialog', { enabled: true }); const p = await got.finally(() => { clearTimeout(k); this.chooser = null; void this.client.send('Page.setInterceptFileChooserDialog', { enabled: false }).catch(() => {}); }); return { accept: (files) => this.client.send('DOM.setFileInputFiles', { files: files.map((f) => path.resolve(f)), backendNodeId: p.backendNodeId }) }; }
  async setViewport({ width, height, deviceScaleFactor = 1, isMobile = false, hasTouch = false }) { await this.client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: isMobile, screenOrientation: { angle: 0, type: 'portraitPrimary' } }); await this.client.send('Emulation.setTouchEmulationEnabled', { enabled: hasTouch }); }
  setUserAgent({ userAgent }) { return this.client.send('Network.setUserAgentOverride', { userAgent }); }
  evaluateOnNewDocument(f, ...a) { return this.client.send('Page.addScriptToEvaluateOnNewDocument', { source: source(f, a) }); }
  createCDPSession() { return Promise.resolve(this.client); }
  async screenshot({ path: f, clip } = {}) { const r = await this.client.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }), b = Buffer.from(r.data, 'base64'); if (f) fs.writeFileSync(f, b); return b; }
  async close() { await this.wire.send('Target.closeTarget', { targetId: this.target }).catch(() => {}); }
}

export const launch = async ({ executablePath, args = [], protocolTimeout = 180000 }) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'epic-pc-')), p = spawn(executablePath, [...FLAGS, ...args, '--remote-debugging-port=0', `--user-data-dir=${dir}`, 'about:blank'], { stdio: 'ignore' }), port = path.join(dir, 'DevToolsActivePort'); let at = null, over = false; p.on('exit', () => { over = true; }); p.on('error', () => { over = true; });
  for (let i = 0; i < 600 && !at && !over; i++) { try { const [n, u] = fs.readFileSync(port, 'utf8').trim().split('\n'); if (u) at = `ws://127.0.0.1:${n.trim()}${u.trim()}`; } catch { /* not up yet */ } await sleep(100); }
  if (!at) { p.kill(); throw new Error(`the browser did not start: ${executablePath}`); }
  const ws = new WebSocket(at); await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = () => bad(new Error('the browser does not answer')); }); const wire = new Wire(ws, protocolTimeout), version = await wire.send('Browser.getVersion');
  return {
    process: () => p, version: () => version.product, agent: () => version.userAgent,
    async createBrowserContext() {
      const { browserContextId } = await wire.send('Target.createBrowserContext', { disposeOnDetach: true });
      const ctx = { wire, async newPage() { const { targetId } = await wire.send('Target.createTarget', { url: 'about:blank', browserContextId }), { sessionId } = await wire.send('Target.attachToTarget', { targetId, flatten: true }); return new Page(ctx, sessionId, targetId).begin(); }, close: () => wire.send('Target.disposeBrowserContext', { browserContextId }) };
      return ctx;
    },
    async close() { await wire.send('Browser.close', {}, undefined, 8000).catch(() => {}); for (let i = 0; i < 50 && !over; i++) await sleep(100); if (!over) p.kill('SIGKILL'); await sleep(200); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); },
  };
};
export default { launch };
