// Test kit: starts Chrome with a device profile, opens the real app through a small forwarding server
// (so every request can be counted and the network cut), and offers helpers to drive the store, the engine and the screen.
import { createRequire } from 'node:module';
import { spawn as run, execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as phones from '../phones/phone.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const MEDIA = process.env.EPIC_MEDIA || path.join(here, '..', 'media');
export const OUT = process.env.EPIC_OUT || path.join(here, '..', '..', 'scratch', 'out');
const CHROME = process.env.EPIC_CHROME || '/root/browser/chrome-headless-shell-linux64/chrome-headless-shell';
const MODULES = process.env.EPIC_PUPPETEER || '/root/work/node_modules';

export class Skip extends Error {}
const fail = (m) => { throw new Error(m); };
export const skip = (why) => { throw new Skip(why); };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
/** What each profile changes. docs/testing.md says what it cannot imitate. */
export const DEVICES = {
  high: { w: 1366, h: 860, dpr: 1, touch: false, cpu: 1, cores: 0, hide: [], hc: 8, mem: 8 },
  mid: { w: 412, h: 915, dpr: 2, touch: true, cpu: 2, cores: 3, hide: [], hc: 6, mem: 4 },
  low: { w: 360, h: 640, dpr: 1.5, touch: true, cpu: 5, cores: 2, hide: ['AudioDecoder', 'AudioEncoder'], hc: 2, mem: 1 },
  iphone: { w: 390, h: 844, dpr: 3, touch: true, cpu: 2, cores: 3, hide: ['AudioDecoder', 'AudioEncoder', 'ImageDecoder', 'showSaveFilePicker', 'showOpenFilePicker', 'showDirectoryPicker', 'createWritable'], hc: 4, mem: 0, ua: IPHONE_UA, noVibrate: true },
};

// Runs first in the page and in every worker. Plain function: it is sent as text.
const prelude = (d) => {
  const g = globalThis;
  for (const k of d.hide) { if (k === 'createWritable') { if (g.FileSystemFileHandle) delete FileSystemFileHandle.prototype.createWritable; } else { try { delete g[k]; } catch { /* stays */ } if (k in g) Object.defineProperty(g, k, { value: undefined, configurable: true }); } }
  const N = g.Navigator ?? g.WorkerNavigator;
  Object.defineProperty(N.prototype, 'hardwareConcurrency', { get: () => d.hc, configurable: true });
  if (d.mem) Object.defineProperty(N.prototype, 'deviceMemory', { get: () => d.mem, configurable: true }); else delete N.prototype.deviceMemory;
  if (d.noVibrate) delete N.prototype.vibrate;
  // Open decoders and pictures, to find leaks. Real phones allow only a few decoders at once.
  const c = (g.__count = { decoders: 0, maxDecoders: 0, frames: 0, maxFrames: 0, decodeErrors: 0 });
  if (g.VideoDecoder) {
    const D = g.VideoDecoder;
    g.VideoDecoder = class extends D {
      constructor(o) { super({ output: (f) => { c.frames++; c.maxFrames = Math.max(c.maxFrames, c.frames); o.output(f); }, error: (e) => { c.decodeErrors++; this.gone(); o.error(e); } }); c.decoders++; c.maxDecoders = Math.max(c.maxDecoders, c.decoders); }
      gone() { if (!this.closed_) { this.closed_ = true; c.decoders--; } }
      close() { this.gone(); super.close(); }
    };
    const fc = VideoFrame.prototype.close;
    VideoFrame.prototype.close = function () { if (this.format !== null || this.codedWidth) c.frames--; return fc.call(this); };
  }
  if (g.OffscreenCanvas) { const get = OffscreenCanvas.prototype.getContext; OffscreenCanvas.prototype.getContext = function (t, ...a) { const x = get.call(this, t, ...a); if (x && t === 'webgl2' && !g.__gl) { g.__gl = x; let home = true; const bf = x.bindFramebuffer, fs = x.fenceSync; x.bindFramebuffer = function (k, f) { home = f === null; return bf.call(this, k, f); }; /* one fence follows each finished picture, however many layers went straight onto the canvas */ x.fenceSync = function (...q) { if (home && g.__shown) g.__shown.push(performance.now()); return fs.apply(this, q); }; } return x; }; }
  // Uncompressed pictures still held. Closed or handed-over ones report a width of 0.
  if (g.createImageBitmap) { const mk = g.createImageBitmap.bind(g), refs = []; g.createImageBitmap = async (...a) => { const b = await mk(...a); refs.push(new WeakRef(b)); return b; }; g.__heldMB = () => refs.reduce((s, r) => { const b = r.deref(); return s + (b ? b.width * b.height * 4 : 0); }, 0) / 2 ** 20; }
  // Whoever says that a drawing may be forgotten must draw all of it anew. Phones and most graphics chips do forget it; this computer keeps it and hides the slip, so here it turns pink.
  if (g.WebGL2RenderingContext) WebGL2RenderingContext.prototype.invalidateFramebuffer = function () { const was = this.getParameter(this.COLOR_CLEAR_VALUE); this.clearColor(1, 0, 0.6, 1); this.clear(this.COLOR_BUFFER_BIT); this.clearColor(...was); };
  g.__shown = null; // set to [] to note when each finished picture is drawn
};
const pageOnly = () => {
  const W = globalThis.Worker, urls = new Map();
  // Workers get the same prelude: a tiny module loads it before the real worker file.
  globalThis.Worker = class extends W {
    constructor(u, o) {
      // Safari knows a worker's own first file under no address, so a later part that imports from that file runs it a second
      // time, and the second copy takes over the messages. Chrome does the same when the worker was started under another address.
      const at = new URL(u, document.baseURI); if (at.protocol !== 'blob:') at.searchParams.set('entry', '1'); const real = at.href;
      if (!urls.has(real)) { const p = URL.createObjectURL(new Blob([globalThis.__prelude], { type: 'text/javascript' })); urls.set(real, URL.createObjectURL(new Blob([`import ${JSON.stringify(p)}; import ${JSON.stringify(real)};`], { type: 'text/javascript' }))); }
      super(urls.get(real), { ...o, type: 'module' });
    }
  };
  // When each piece of sound was scheduled to play, to find gaps and late pieces.
  globalThis.__sound = [];
  const st = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when = 0, off = 0, ...r) { globalThis.__sound.push({ when, off, dur: this.buffer?.duration ?? 0, now: this.context.currentTime }); return st.call(this, when, off, ...r); };
  globalThis.__long = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) globalThis.__long.push({ at: Math.round(e.startTime), ms: Math.round(e.duration) }); }).observe({ type: 'longtask', buffered: true }); } catch { /* not there */ }
};

const TYPES = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', wav: 'audio/wav', mp3: 'audio/mpeg', m4a: 'audio/mp4', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
export const typeOf = (n) => TYPES[n.split('.').pop()] ?? '';

/** Forwards to the app's server, serves test media, counts requests, and can be cut to imitate no network. */
const startFront = (target) => new Promise((ok) => {
  const front = { errs: [], beats: [], log: [], offline: false, fake: {} }; // `fake`: path to contents, served in place of the app's own file
  const s = http.createServer((q, r) => {
    if (phones.KIND) { // a virtual phone tells about its errors here, and starts from an empty page
      if (q.url === '/__err') { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { front.errs.push(b); r.writeHead(204).end(); }); return; }
      if (q.url === '/__beat') { front.beats.push(Date.now()); r.writeHead(204).end(); return; }
      if (q.url === '/__long') { r.writeHead(200, { 'content-type': 'text/html' }).end(`<!doctype html><meta name=viewport content="width=device-width"><script src="/__pre.js"></script><title>-</title><div id=b style="height:300px;overflow:auto">${'<p>line</p>'.repeat(200)}</div>${'<p>more</p>'.repeat(200)}`); return; }
      if (q.url === '/__blank') { r.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><meta name=viewport content="width=device-width"><title>-</title>'); return; }
      if (q.url === '/__pre.js') { r.writeHead(200, { 'content-type': 'text/javascript' }).end(`globalThis.__watch=${!!process.env.EPIC_WATCH};${phones.PRE}`); return; }
    }
    if (q.url.startsWith('/__media/')) { const f = path.join(MEDIA, path.normalize(decodeURIComponent(q.url.slice(9))).replace(/^(\.\.[/\\])+/, '')); if (!fs.existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'access-control-allow-origin': '*', 'content-type': typeOf(f) || 'application/octet-stream', 'content-length': fs.statSync(f).size }); fs.createReadStream(f).pipe(r); return; }
    front.log.push(q.url); if (front.block?.test(q.url)) { r.writeHead(404).end(); return; }
    if (front.offline) { q.socket.destroy(); return; }
    const own = front.fake[q.url.split('?')[0]]; if (own && front.slow && /\.bin$/.test(q.url.split('?')[0])) { r.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': own.length }); let at = 0; const n = Math.ceil(own.length / 20), h = setInterval(() => { r.write(own.subarray(at, at += n)); if (at >= own.length) { clearInterval(h); r.end(); } }, front.slow); r.on('close', () => clearInterval(h)); return; }
    if (own) { r.writeHead(200, { 'content-type': /\.js(\?|$)/.test(q.url) ? 'text/javascript' : 'application/octet-stream', 'content-length': own.length }).end(own); return; }
    const t = new URL(q.url, target);
    const up = http.request(t, { method: q.method, headers: { ...q.headers, host: t.host } }, (a) => {
      if (phones.KIND && /text\/html/.test(a.headers['content-type'] ?? '')) { let b = ''; a.setEncoding('utf8'); a.on('data', (d) => { b += d; }); a.on('end', () => { const h = { ...a.headers }; delete h['content-length']; r.writeHead(a.statusCode, h).end((phones.KIND === 'mac' ? b.replace(/<meta[^>]*Content-Security-Policy[^>]*>/, '') /* the tests' own scripts run in the page there, and the policy forbids that */ : b).replace('<head>', '<head><script src="/__pre.js"></script>')); }); return; }
      r.writeHead(a.statusCode, a.headers); a.pipe(r);
    });
    up.on('error', () => r.destroy());
    q.pipe(up);
  });
  s.listen(phones.KIND ? phones.PORT : 0, '127.0.0.1', () => { front.url = `http://127.0.0.1:${s.address().port}/`; front.stop = () => { s.closeAllConnections(); s.close(); }; ok(front); });
});

export const start = async ({ url, device = 'high' }) => {
  if (phones.KIND) { const front = await startFront(url), p = await phones.phone(); return { front, device, d: { touch: phones.KIND !== 'mac' }, url, phone: p, stop: async () => { await p.stop(); front.stop(); } }; }
  const puppeteer = (process.env.EPIC_DRIVER === 'own' ? await import('../pc/browser.mjs') : await import(pathToFileURL(createRequire(path.join(MODULES, 'x.js')).resolve('puppeteer-core')).href)).default;
  const d = DEVICES[device];
  if (!d) throw new Error(`No device "${device}". Use ${Object.keys(DEVICES).join(', ')}.`);
  const front = await startFront(url);
  const args = [...(process.env.EPIC_ARGS?.split(' ') ?? []), ...(process.env.EPIC_GPU ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] : []), '--no-sandbox', ...(process.env.EPIC_ANGLE === 'own' ? [] : ['--use-gl=angle', `--use-angle=${process.env.EPIC_ANGLE || 'swiftshader'}`, '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']), '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--js-flags=--expose-gc', '--enable-precise-memory-info'];
  // Fewer cores slow the workers and the software GPU too, which CPU throttling alone does not.
  const first = +(process.env.EPIC_CORE || 0), cores = process.platform === 'linux' && d.cores && d.cores < os.cpus().length ? `${first}-${Math.min(first + d.cores, os.cpus().length) - 1}` : null; // EPIC_CORE: which one to start at, so two tests need not share
  let bin = CHROME;
  if (cores) { bin = path.join(os.tmpdir(), `epic-chrome-${cores}.sh`); fs.writeFileSync(bin, `#!/bin/bash\nexec taskset -c ${cores} ${JSON.stringify(CHROME)} "$@"\n`, { mode: 0o755 }); }
  const browser = await puppeteer.launch({ executablePath: bin, args, handleSIGTERM: false, handleSIGINT: false, protocolTimeout: +(process.env.EPIC_WAIT || 170000) });
  return { browser, front, device, d, url, stop: async () => { await browser.close().catch(() => {}); front.stop(); } };
};

/** Put into the page: what the tests need there. */
const TOOLS = () => { globalThis.T = tools(); function tools() {
    const E = window.epic, P = E.player;
    const file = async (n) => { const r = await fetch(`/__media/${n}`); if (!r.ok) throw new Error(`no test file ${n}: run tests/e2e/make-media.sh`); const b = await r.blob(); return new File([b], n, { type: b.type === 'application/octet-stream' ? '' : b.type }); };
    const flush = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))));
    return {
      file, flush,
      imp: async (...ns) => { const out = []; for (const n of ns) { const f = await file(n), got = await E.importFiles([f]); if (!got.length) throw new Error(`${n} (${f.size} bytes) was not taken in: ${E.get().toasts.map((t) => t.text).join(' | ')}`); out.push(...got); } await flush(); return out; },
      toasts: () => E.get().toasts.map((t) => t.text),
      load: async (p) => { E.load(p); await flush(); },
      pixels: async (t, w, h) => { await flush(); return P.remote.call('pixels', [t, w, h]); },
      /** Mean, spread and per-cell average of a frame. */
      look: async (t, w = 180, h = 320) => { const d = await T.pixels(t, w, h); return T.stat(d, w, h); },
      stat: (d, w, h) => { let s = 0, q = 0; const n = w * h, cell = new Array(27).fill(0), cn = new Array(9).fill(0); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, l = d[i] * 0.3 + d[i + 1] * 0.6 + d[i + 2] * 0.1, k = ((y * 3 / h) | 0) * 3 + ((x * 3 / w) | 0); s += l; q += l * l; cn[k]++; cell[k * 3] += d[i]; cell[k * 3 + 1] += d[i + 1]; cell[k * 3 + 2] += d[i + 2]; } return { mean: s / n, sd: Math.sqrt(Math.max(0, q / n - (s / n) ** 2)), cell: cell.map((v, i) => Math.round(v / cn[(i / 3) | 0])) }; },
      diff: (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4) / 3; },
      /** Frame number written in the top of code.mp4, read back from a 640 by 360 render. */
      code: (d, w = 640, h = 360) => { let v = 0; for (let b = 0; b < 10; b++) { const x = Math.round(((b + 0.5) * 64 * w) / 640), y = Math.round((20 * h) / 360), i = (y * w + x) * 4; if (d[i] + d[i + 1] + d[i + 2] > 380) v |= 1 << b; } return v; },
      rms: (x, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); },
      /** Strongest frequency between lo and hi, by correlation in 1 Hz steps, over a short window. */
      freq: (x, a, n, lo, hi, step = 2, rate = 48000) => { let best = 0, f = 0; for (let q = lo; q <= hi; q += step) { let c = 0, s = 0; for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n), p = (2 * Math.PI * q * i) / rate; c += x[a + i] * Math.cos(p) * w; s += x[a + i] * Math.sin(p) * w; } const m = c * c + s * s; if (m > best) { best = m; f = q; } } return f; },
    };
  } };

/** The same on a virtual phone, with its own browser and screen. */
const openPhone = async (env, { at, editor }) => {
  const { front } = env, { page, phone } = await phones.pageOf(front, Skip); front.errs.length = 0; front.fake = {}; front.offline = false; front.block = undefined;
  await page.goto(`${front.url}__blank`).catch(async () => { await phone.again(); await page.goto(`${front.url}__blank`); }); await phones.wipe(page); front.errs.length = 0;
  const t0 = Date.now(); await page.goto(front.url + at); await page.waitForFunction('!!(window.epic || window.player)', { timeout: 60000 }); await page.evaluate(() => (window.epic?.player ?? window.player).ready.then(() => 0)); const boot = Date.now() - t0;
  const s = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio, ua: navigator.userAgent, hc: navigator.hardwareConcurrency, mem: navigator.deviceMemory ?? 0 })), d = { ...s, touch: phones.KIND !== 'mac', cpu: 1, cores: 0, hide: [], phone: true };
  if (editor) await page.evaluate(() => { window.epic?.set({ view: 'editor' }); }); await page.evaluate(TOOLS); await page.evaluate(() => { const f = T.flush; T.flush = () => Promise.race([f(), new Promise((ok) => setTimeout(ok, 2500))]); });
  const hand = phones.hand(page, phone), no = (w) => async () => skip(`${w}: not on a virtual phone`);
  return { page, cdp: { send: no('browser internals') }, errors: front.errs, outside: [], boot, front, d, env, phone, ev: (f, ...a) => page.evaluate(f, ...a), probe: no('looking into the engine'), worker: () => page.workers(), watch: no('counting pictures'), long: async () => [], close: async () => {}, ui: { ...ui(page, d), ...hand, press: ui(page, d, hand.tap).press } };
};

/** Opens a fresh copy of the app. Returns helpers bound to that page. */
export const open = async (env, { path: at = '', editor = true, before, ctx: same } = {}) => {
  if (env.phone) return openPhone(env, { at, editor });
  const { browser, front, d } = env; if (!same) { front.block = undefined; front.offline = false; front.slow = 0; front.fake = {}; } // a test that stopped half way leaves nothing behind for the next
  const ctx = same ?? await browser.createBrowserContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warn') && !/WebGPU Context Provider|No available adapters/.test(m.text()) /* asked for a graphics chip, and this browser has none */) errors.push(m.text().slice(0, 500)); });
  page.on('pageerror', (e) => errors.push(`page: ${String(e?.stack ?? e).slice(0, 500)}`));
  const outside = [];
  page.on('request', (q) => { const u = q.url(); if (!u.startsWith(front.url) && !/^(data|blob):/.test(u)) outside.push(u); });
  const seed = `(${prelude})(${JSON.stringify(d)});${before ? `(${before})();` : ''}`; // `before`: one more fault of some phone, in the page and every worker
  await page.evaluateOnNewDocument(`globalThis.__prelude=${JSON.stringify(seed)};${seed}(${pageOnly})();`);
  // How the app treats a weaker or a stronger device than this one, on every visit; with EPIC_TIER_ONCE only until the page is closed, as a device may be judged otherwise the next time.
  if (process.env.EPIC_TIER && !(same && process.env.EPIC_TIER_ONCE)) await page.evaluateOnNewDocument(`{ const k = setInterval(() => { const P = globalThis.epic?.player; if (!P) return; clearInterval(k); let d = P.device; Object.defineProperty(P, 'device', { get: () => d && { ...d, tier: ${JSON.stringify(process.env.EPIC_TIER)} }, set: (v) => { d = v; }, configurable: true }); }, 5); }`);
  if (d.ua) await page.setUserAgent({ userAgent: d.ua });
  // 0: as the browser was told, for a PC whose screen is set to 125 or 150%.
  await page.setViewport({ width: d.w, height: d.h, deviceScaleFactor: /force-device-scale/.test(process.env.EPIC_ARGS ?? '') ? 0 : d.dpr, hasTouch: d.touch, isMobile: d.touch });
  const cdp = await page.createCDPSession();
  if (d.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: d.cpu });
  const t0 = Date.now();
  await page.goto(front.url + at, { waitUntil: 'load' });
  await page.waitForFunction('window.epic || window.player', { timeout: 40000 });
  await page.evaluate(() => (window.epic?.player ?? window.player).ready);
  const boot = Date.now() - t0;
  if (editor) await page.evaluate(() => window.epic?.set({ view: 'editor' }));
  const kit = () => page.evaluate(TOOLS);
  await kit();
  const engine = () => page.workers()[0];
  return {
    page, cdp, errors, outside, boot, front, d, env,
    ev: (f, ...a) => page.evaluate(f, ...a).catch(async (e) => { if (!/T is not defined/.test(e.message)) throw e; await kit(); return page.evaluate(f, ...a); }), // the kit goes with a reload
    /** Counters and WebGL state inside the first engine worker. */
    probe: async (n = 0) => { const w = page.workers()[n]; return w ? w.evaluate(() => { const e = []; const g = globalThis.__gl; for (let i = 0; g && i < 8; i++) { const x = g.getError(); if (!x) break; e.push(x); } return { ...globalThis.__count, heldMB: Math.round(globalThis.__heldMB?.() ?? 0), glErrors: e, lost: g?.isContextLost() ?? null }; }) : null; },
    worker: engine,
    /** Plays for a while and reports what a viewer would notice. `during` runs in Node while it plays. */
    watch: async (from, ms, during) => {
      const w = page.workers()[0];
      await page.evaluate(() => { __sound.length = 0; __long.length = 0; });
      const begin = await page.evaluate((x) => new Promise((ok) => { const P = epic.player, t0 = performance.now(); P.play(x); const f = () => { if (P.now() > x + 0.001) ok(performance.now() - t0); else if (performance.now() - t0 > 15000) ok(-1); else requestAnimationFrame(f); }; f(); }), from);
      await w.evaluate(() => { globalThis.__shown = []; }); await page.evaluate(() => { globalThis.__stats = []; const k = setInterval(() => { const s = epic.player.stats; if (s && __stats.at(-1) !== s) __stats.push(s); }, 200); globalThis.__stop = () => clearInterval(k); });
      const extra = during ? await during() : void await sleep(ms);
      const shown = await w.evaluate(() => { const s = globalThis.__shown; globalThis.__shown = null; return s; });
      const r = await page.evaluate(() => { __stop(); const P = epic.player; const o = { playing: P.playing, at: P.now(), stats: __stats.map((s) => ({ fps: Math.round(s.fps), late: s.late, scale: +s.scale.toFixed(2) })), sound: __sound.slice(), long: __long.slice() }; P.pause(); return o; });
      const gap = shown.slice(1).map((x, i) => x - shown[i]).sort((a, b) => a - b), span = (shown.at(-1) - shown[0]) / 1000 || 1, sd = r.sound; let gaps = 0, late = 0;
      for (let i = 1; i < sd.length; i++) { if (sd[i].when - (sd[i - 1].when + sd[i - 1].dur - sd[i - 1].off) > 0.002) gaps++; if (sd[i].off > 0.001) late++; }
      return { startMs: Math.round(begin), fps: +((shown.length - 1) / span).toFixed(1), medianGap: Math.round(gap[gap.length >> 1] ?? 0), p95Gap: Math.round(gap[(gap.length * 0.95) | 0] ?? 0), worstGap: Math.round(gap.at(-1) ?? 0), over50ms: gap.filter((x) => x > 50).length, undecoded: r.stats.reduce((a, s) => a + s.late, 0), scale: r.stats.at(-1)?.scale ?? 1, soundGaps: gaps, soundLate: late, longTasks: r.long.length, longestTask: Math.max(0, ...r.long.map((l) => l.ms)), playing: r.playing, at: +r.at.toFixed(2), load: +os.loadavg()[0].toFixed(1), extra };
    },
    long: () => page.evaluate(() => globalThis.__long.splice(0)),
    close: () => ctx.close().catch(() => {}),
    /** The browser closes the page by itself, as an iPhone does when memory runs out. Returns the next visit. */
    crash: async () => { void cdp.send('Page.crash').catch(() => {}); await sleep(800); void page.close().catch(() => {}); return open(env, { before, ctx, editor: false }); },
    ui: ui(page, d),
  };
};

/** Finds and presses things the way a person would, by role and accessible name. */
const ui = (page, d, finger) => {
  const ROLES = { button: 'button,[role=button],[role=tab],[role=menuitem],a[href]', tab: '[role=tab]', slider: 'input[type=range],[role=slider]', textbox: 'input:not([type]),input[type=text],textarea,[contenteditable=true]', switch: 'input[type=checkbox],[role=switch]', any: '*' };
  const box = (re, role = 'button', nth = 0) => page.evaluate((src, flags, sel, n) => {
    const name = (e) => { const l=e.getAttribute('aria-labelledby'),lab=e.labels&&e.labels[0];return (e.getAttribute('aria-label')||(l&&document.getElementById(l)?.textContent)||(lab&&lab.textContent)||e.textContent||e.title||e.placeholder||'').trim().replace(/\s+/g,' '); }, r = new RegExp(src, flags);
    const hits = [...document.querySelectorAll(sel)].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== 'hidden' && r.test(name(e)); });
    const e = hits[n]; if (!e) return null;
    e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, top = document.elementFromPoint(x, y);
    return { x, y, w: b.width, h: b.height, left: b.x, top: b.y, name: name(e), disabled: !!e.disabled || e.getAttribute('aria-disabled') === 'true', covered: !(top && (e.contains(top) || top.contains(e))), by: top ? `${top.tagName}.${top.className?.baseVal ?? top.className}`.slice(0, 60) : 'nothing', count: hits.length };
  }, re.source, re.flags, ROLES[role] ?? role, nth);
  const need = async (re, role, nth) => { const b = await box(re, role, nth); if (!b) fail(`no ${role ?? 'button'} named ${re} on this screen yet`); return b; };
  const tap = (x, y) => finger ? finger(x, y) : (d.touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  return {
    box, need, tap,
    names: (role = 'button') => page.evaluate((s) => { const name = (e) => { const l=e.getAttribute('aria-labelledby'),lab=e.labels&&e.labels[0];return (e.getAttribute('aria-label')||(l&&document.getElementById(l)?.textContent)||(lab&&lab.textContent)||e.textContent||e.title||e.placeholder||'').trim().replace(/\s+/g,' '); }; return [...document.querySelectorAll(s)].filter((e) => e.getBoundingClientRect().width > 0).map(name); }, ROLES[role] ?? role),
    /** On a phone a tool that is not in the bottom bar is looked for in More, as a person would. */
    press: async (re, role = 'button', nth = 0) => {
      if (d.touch && role === 'button') { const r = [re.source, re.flags]; if (await page.evaluate(([q, f]) => { const e = [...document.querySelectorAll('.dock-row button')].find((x) => new RegExp(q, f).test(x.innerText.trim())); if (!e) return 0; const g = e.getBoundingClientRect(), w = e.parentElement.getBoundingClientRect(); if (g.left >= w.left && g.right <= w.right) return 0; e.scrollIntoView({ inline: 'center', block: 'nearest' }); return 1; }, r)) await sleep(80); }
      let b = await need(re, role, nth); for (let i = 0; i < 12; i++) { await sleep(60); const c = await need(re, role, nth); const same = Math.abs(c.x - b.x) + Math.abs(c.y - b.y) < 1; b = c; if (same) break; } /* a panel still slides in */ if (b.covered) throw new Error(`"${b.name}" is covered by ${b.by}`); if (b.disabled) throw new Error(`"${b.name}" is switched off`); await tap(b.x, b.y); await page.evaluate(() => T.flush()); return b; },
    /** One finger or mouse drag in small steps. */
    drag: async (x0, y0, x1, y1, { steps = 12, hold = 0, wait = 8 } = {}) => {
      const at = (i) => [x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps];
      if (d.touch) { const t = await page.touchscreen.touchStart(x0, y0); if (hold) await sleep(hold); for (let i = 1; i <= steps; i++) { await page.touchscreen.touchMove(...at(i)); await sleep(wait); } await page.touchscreen.touchEnd(); void t; }
      else { await page.mouse.move(x0, y0); await page.mouse.down(); if (hold) await sleep(hold); for (let i = 1; i <= steps; i++) { await page.mouse.move(...at(i)); await sleep(wait); } await page.mouse.up(); }
      await page.evaluate(() => T.flush());
    },
    /** Along these places without letting go. */
    path: async (l, wait = 8) => { if (d.touch) { await page.touchscreen.touchStart(...l[0]); for (const q of l.slice(1)) { await page.touchscreen.touchMove(...q); await sleep(wait); } await page.touchscreen.touchEnd(); } else { await page.mouse.move(...l[0]); await page.mouse.down(); for (const q of l.slice(1)) { await page.mouse.move(...q); await sleep(wait); } await page.mouse.up(); } },
    /** Two fingers moving apart or together around a point. */
    pinch: async (cdp, x, y, from, to, steps = 10) => {
      const p = (r) => [{ x: x - r, y, id: 0 }, { x: x + r, y, id: 1 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: p(from) });
      for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: p(from + ((to - from) * i) / steps) }); await sleep(10); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.evaluate(() => T.flush());
    },
  };
};

// ---------- checking exported files outside the browser ----------
export const probeFile = (f) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'format=duration,size,format_name:stream=codec_name,codec_type,width,height,nb_read_frames,avg_frame_rate,sample_rate,channels,duration,start_time', '-of', 'json', f], { maxBuffer: 1e8 }));
/** Average brightness of each frame, 0..255. */
export const lumaOf = (f) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-map', '0:v:0', '-vf', 'scale=32:32,format=gray', '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'], { maxBuffer: 1e9 }); const out = []; for (let i = 0; i + 1024 <= b.length; i += 1024) { let s = 0; for (let j = 0; j < 1024; j++) s += b[i + j]; out.push(s / 1024); } return out; };
export const frameTimes = (f) => execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', f], { maxBuffer: 1e8 }).toString().trim().split('\n').map(parseFloat);
export const soundOf = (f, rate = 48000) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-map', '0:a:0', '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'], { maxBuffer: 1e9 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))); };
/** Frame numbers read from an export of code.mp4 (any size with the same shape). */
export const codesOf = (f, cropTop = 0, picH = 360) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-map', '0:v:0', '-vf', `scale=640:-2,crop=640:${picH}:0:${cropTop},format=gray`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'], { maxBuffer: 2e9 }); const n = 640 * picH, out = []; for (let i = 0; i + n <= b.length; i += n) { let v = 0; for (let k = 0; k < 10; k++) if (b[i + 20 * 640 + k * 64 + 32] > 128) v |= 1 << k; out.push(v); } return out; };

/** Saves an export result from the page to disk and returns its path. */
export const exportTo = async (t, project, o, name, { toDisk = false } = {}) => {
  fs.mkdirSync(OUT, { recursive: true });
  const r = await t.ev(async (p, opt, disk) => {
    const E = window.epic, job = E.player.export(p ?? E.get().project, opt, disk, (v) => { globalThis.__prog = v; });
    const x = await job.done;
    let blob = x.blob;
    if (!blob && x.path) blob = await (async () => { const n = x.path.split('/'), f = n.pop(); let d = await navigator.storage.getDirectory(); for (const q of n) d = await d.getDirectoryHandle(q); return (await d.getFileHandle(f)).getFile(); })();
    globalThis.__file = blob;
    return { ...x, blob: undefined, size: blob.size };
  }, project, o, toDisk);
  const f = path.join(OUT, name), fd = fs.openSync(f, 'w');
  for (let at = 0; at < r.size; at += 3e6) { const s = await t.ev(async (a) => { const u = new Uint8Array(await __file.slice(a, a + 3e6).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }, at); fs.writeSync(fd, Buffer.from(s, 'base64')); }
  fs.closeSync(fd);
  return { ...r, file: f };
};
void run;
