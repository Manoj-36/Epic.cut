// Captions from speech, from the button to the timeline, with the stand-in models that understand whistles. They prove
// the way from the sound of a video to timed words, not how well a real model hears people.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { imp } from '../build.mjs';
import { skip, sleep } from '../lib.mjs';
const web = path.resolve(import.meta.dirname, '../../..'), HOME = '/models/speech/';

/** Serves a stand-in model as if it came with the app. */
const serve = async (t, ...recipes) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'epic-sp-'));
  for (const r of recipes) execFileSync(process.execPath, [path.join(web, 'tools/speech-pack.mjs'), path.join(web, `tests/fixtures/speech/${r}.json`), `--dir=${d}`]);
  t.front.fake = {};
  for (const f of fs.readdirSync(d, { recursive: true })) if (fs.statSync(path.join(d, f)).isFile()) t.front.fake[HOME + f.replaceAll('\\', '/')] = fs.readFileSync(path.join(d, f));
  fs.rmSync(d, { recursive: true });
  await list(t);
};
/** In the built app the service worker already keeps the app's own, empty list. */
const list = (t) => t.ev(async (m) => { await Promise.race([navigator.serviceWorker?.ready, new Promise((ok) => setTimeout(ok, 1500))]); const u = new URL('models/speech/manifest.json', document.baseURI).href; for (const k of await caches.keys()) { const c = await caches.open(k); if (k.startsWith('epic-cut-') || await c.match(u)) await c.put(u, new Response(m)); } }, t.front.fake[`${HOME}manifest.json`].toString());
const show = async (t) => { await t.ev(() => epic.set({ sel: [], panel: 'captions', sheet: 'captions' })); await sleep(300); };
const ready = async (t, file, ...recipes) => { if (recipes.length) await serve(t, ...recipes); t.front.offline = false; const [a] = await imp(t, file); await t.ev((x) => epic.addAssets([x]), a); await show(t); await t.page.waitForFunction(() => document.querySelector('.px-langs')?.dataset.known === 'true', { timeout: 15000 }); };
const caps = (t) => t.ev(() => epic.get().project.tracks.flatMap((x) => x.clips).filter((c) => c.caption).sort((a, b) => a.start - b.start).map((c) => ({ id: c.id, start: c.start, dur: c.dur, text: c.text.text, words: (c.words ?? []).map((w) => ({ text: w.text, at: c.start + w.start, p: w.p })) })));
/** Chooses a language, once the sheet has stopped sliding: a tap on the way hits a neighbour. */
const pick = async (t, name) => {
  const re = new RegExp(name), role = '[role=radio]', seen = [];
  for (let i = 0; i < 40; i++) { seen.push((await t.ui.box(re, role))?.top); if (seen.length > 2 && seen.at(-1) === seen.at(-2) && seen.at(-2) === seen.at(-3)) break; await sleep(100); }
  await t.ui.press(re, role); await sleep(100);
  const on = await t.ev(() => document.querySelector('.px-langs [aria-checked=true]')?.textContent); if (!re.test(on)) throw new Error(`tapped ${name}, got ${on}; places ${seen}`);
};
/** Fails, and does not skip, when the button is missing: there is a model, so it must be there. */
const make = async (t, wait = 40000) => { if (!await t.ui.box(/generate/i)) throw new Error(`no Generate button: ${await t.ev(() => document.querySelector('.px')?.textContent.slice(0, 260))}`); await t.ui.press(/generate/i); await t.page.waitForFunction(() => !document.querySelector('.px-live'), { timeout: wait, polling: 100 }); await sleep(200); };
const SAID = 'ನಮಸ್ಕಾರ ಮೈಸೂರು ನೀರು ಕನ್ನಡ', AT = [0.5, 1.5, 2.5, 4.2];

export default {
  async withoutModel(t) {
    t.front.fake = { [`${HOME}manifest.json`]: Buffer.from('{"v":1,"models":[]}') }; await list(t);
    const [a] = await imp(t, 'talk.mp4'); await t.ev((x) => epic.addAssets([x]), a);
    // The runtime alone may be there already: Remove BG brings its tool by itself while a project is open.
    const cut = t.front.log.some((u) => /models\/cutout/.test(u));
    t.check('nothing for captions is loaded before they are opened', !t.front.log.filter((u) => !cut || !/ort/.test(u)).some((u) => /speech\/.*\.bin|\/ort\.|ort-wasm(?!.*url$)/.test(u)), t.front.log.filter((u) => /speech\/.*\.bin|\/ort\.|ort-wasm(?!.*url$)/.test(u)));
    await show(t); await t.page.waitForFunction(() => /Not yet/.test(document.querySelector('.px-langs')?.textContent ?? ''), { timeout: 15000 });
    const s = await t.ev(() => ({ langs: [...document.querySelectorAll('.px-langs b')].map((b) => b.lang), note: document.querySelector('.px-note')?.textContent ?? '', go: [...document.querySelectorAll('button')].some((b) => /generate/i.test(b.textContent)) }));
    t.check('Kannada comes first, then its neighbours, Hindi and English', s.langs.join() === 'kn,ta,te,ml,hi,en', s.langs);
    t.check('says plainly that it cannot and offers no button', /cannot write Kannada captions/.test(s.note) && !s.go, s);
    t.check('the runtime stays away', cut || !t.front.log.some((u) => /ort-wasm.*\.(wasm|bin)(?!.*url)/.test(u)));
  },
  async makeAndCorrect(t) {
    await ready(t, 'talk.mp4', 'recipe'); await pick(t, 'ಕನ್ನಡ'); const t0 = Date.now(); await make(t); t.measure('seconds', (Date.now() - t0) / 1000);
    let c = await caps(t); const ws = c.flatMap((x) => x.words);
    t.check('writes what was said', c.map((x) => x.text).join(' ') === SAID, c); t.check('each word at its moment', ws.length === 4 && ws.every((w, i) => Math.abs(w.at - AT[i]) < 0.08), ws);
    t.check('asks no other site', !t.outside.length, t.outside); await t.page.waitForSelector('.px-word');
    await t.ui.press(/^ಮೈಸೂರು/); if (t.phone && !/Android/.test(t.d.ua)) { await sleep(500); await t.ev(() => { const e = document.activeElement; if (!e?.matches('input.px-word')) throw new Error('the word does not open'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, 'ಬೆಂಗಳೂರು'); e.dispatchEvent(new Event('input', { bubbles: true })); }); } // Apple's driver types no Kannada
    else await t.page.keyboard.type('ಬೆಂಗಳೂರು'); await t.page.keyboard.press('Enter'); await sleep(400);
    c = await caps(t); const w = c.flatMap((x) => x.words); t.check('a tapped word is corrected and keeps its time', w[1]?.text === 'ಬೆಂಗಳೂರು' && w[1].at === ws[1].at && w[1].p === undefined && c.map((x) => x.text).join(' ').includes('ಬೆಂಗಳೂರು'), w);
    t.check('and the next word is open', await t.ev(() => document.activeElement?.getAttribute('aria-label')?.includes('ನೀರು')), await t.ev(() => document.activeElement?.outerHTML.slice(0, 200))); await t.page.keyboard.press('Escape'); if (t.phone) await sleep(3000); // its keyboard goes down and everything moves
    await t.ui.press(/^undo/i); await sleep(t.phone ? 600 : 100); t.check('undo brings the word back', (await caps(t)).map((x) => x.text).join(' ') === SAID); await t.ui.press(/^undo/i); await sleep(t.phone ? 600 : 100); t.check('undo once more takes all captions away', !(await caps(t)).length);
    // The model is on the device now.
    t.front.log.length = 0; await show(t); await t.page.waitForFunction(() => /Generate captions/.test(document.body.textContent), { timeout: 15000 }); await make(t);
    t.check('works again without downloading anything', (await caps(t)).map((x) => x.text).join(' ') === SAID && !t.front.log.some((u) => /\.(bin|wasm)(?!.*url)/.test(u)), t.front.log.slice(0, 5));
  },
  async offlineBuilt(t) {
    // Only the built app has the service worker that answers without a network.
    const sw = await t.ev(async () => { const r = await Promise.race([navigator.serviceWorker?.ready, new Promise((ok) => setTimeout(ok, 6000))]); return !!r; }); if (!sw) skip('only in the built app (vite preview)');
    await t.page.waitForFunction(() => navigator.serviceWorker.controller, { timeout: 20000 });
    const probe = async (n) => console.log('   PROBE', n, 'errors', JSON.stringify(t.errors), JSON.stringify(await t.ev(async () => { const o = {}, go = async (k, f) => { const t0 = performance.now(); o[k] = await Promise.race([f().then((v) => `${v} in ${Math.round(performance.now() - t0)}`, (e) => `${e}`), new Promise((ok) => setTimeout(ok, 4000, 'STUCK'))]); }; await go('keys', async () => (await caches.keys()).join()); for (const k of ['epic-speech-1']) { let c, ks = []; await go('open', async () => { c = await caches.open(k); return 1; }); await go('list', async () => { ks = await c.keys(); return ks.length; }); for (const q of ks.slice(0, 8)) await go(q.url.slice(-14), async () => (await (await c.match(q)).blob()).size); } await go('idb', async () => (await indexedDB.databases()).length); for (const q of epic.get().project.assets) { await go('piece ' + q.id.slice(0, 5), async () => { const r = await epic.player.piece(q.id, 0, 2); return r?.x?.length ?? 'nothing'; }); await go('blob ' + q.id.slice(0, 5), async () => { const b = epic.player.blobs.get(q.id); return b ? (await b.slice(0, 5000).arrayBuffer()).byteLength + ' of ' + b.size : 'none'; }); } { const all = (await Promise.all((await caches.keys()).filter((k) => k.startsWith('epic-cut-')).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat(), u = all.find((x) => /sound\.worker/.test(x)), e = all.filter((x) => /\/worker-/.test(x)); await go('sound says', async () => `${await epic.player.sound.call('forget', ['none'])}`); await go('sound seek', async () => `${await epic.player.sound.call('peaks', ['none', 1]).then((v) => v.bpm)}`); await go('engine says', async () => `${(await epic.player.remote.call('snapshot', [0, 120])).size}`); await go('fetch sound', async () => (await (await fetch(u)).text()).length); const w = (url) => async () => { const k = new Worker(url, { type: 'module' }); try { return await new Promise((ok, no) => { k.onerror = (x) => no(new Error('error ' + (x.message ?? ''))); k.onmessage = (m) => m.data.type === 'reply' && ok('answers'); k.postMessage({ type: 'init', base: document.baseURI, device: null }); k.postMessage({ type: 'rpc', id: 1, call: 'forget', args: ['none'] }); }); } finally { k.terminate(); } }; await go('new one', w(u)); await go('new one, other address', w(u + '?2')); await go('new one from a blob', async () => w(URL.createObjectURL(new Blob([await (await fetch(u)).text()], { type: 'text/javascript' })))()); o.files = [all.length, e.length]; } o.workers = [...(globalThis.__workers ?? [])]; o.stage = document.querySelector('.px-from')?.textContent?.slice(0, 120); o.toasts = epic.get().toasts.map((x) => x.text); return o; }))); await ready(t, 'talk.mp4', 'recipe'); await pick(t, 'ಕನ್ನಡ'); await make(t); t.check('makes captions behind the policy', (await caps(t)).map((x) => x.text).join(' ') === SAID);
    await probe('online'); t.front.offline = true; await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction(() => !!window.epic, { timeout: 30000 }); await t.ev(() => epic.player.ready);
    await t.ev(async () => { epic.set({ view: 'editor' }); const [a] = await epic.importFiles([new File([await (await fetch('/__media/talk.mp4')).blob()], 'talk.mp4', { type: 'video/mp4' })]); epic.addAssets([a]); epic.set({ sel: [], panel: 'captions', sheet: 'captions' }); globalThis.T = { flush: () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))) }; });
    await probe('after the restart'); await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction(() => !!window.epic, { timeout: 30000 }); await t.ev(() => epic.player.ready); await t.ev(async () => { epic.set({ view: 'editor' }); const [a] = await epic.importFiles([new File([await (await fetch('/__media/talk.mp4')).blob()], 'talk.mp4', { type: 'video/mp4' })]); epic.addAssets([a]); }); await sleep(1500); await probe('a second restart'); t.front.offline = false; await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction(() => !!window.epic, { timeout: 30000 }); await t.ev(() => epic.player.ready); await t.ev(async () => { epic.set({ view: 'editor' }); const [a] = await epic.importFiles([new File([await (await fetch('/__media/talk.mp4')).blob()], 'talk.mp4', { type: 'video/mp4' })]); epic.addAssets([a]); }); await sleep(1500); await probe('restart with internet'); return; await sleep(300); if (await t.ui.box(/^Make$/)) await t.ui.press(/^Make$/); // the captions from before are listed first
    await t.page.waitForFunction(() => /Generate captions/.test(document.body.textContent), { timeout: 20000 }); await make(t).catch(async (e) => { await probe('stuck'); t.front.offline = false; await sleep(3000); await probe('online again'); throw e; }); t.front.offline = false;
    t.check('and again after a restart without a network', (await caps(t)).map((x) => x.text).join(' ') === `${SAID} ${SAID}`, await t.ev(() => epic.get().toasts.map((x) => x.text))); // the project from before the restart, with a second clip
  },
  async speedAndCuts(t) {
    await ready(t, 'talk.mp4', 'recipe');
    await t.ev(() => { const c = epic.get().project.tracks.flatMap((x) => x.clips)[0]; epic.edit((p) => { epic.ops.split(p, c.id, 3.4); const [, b] = p.tracks.find((x) => x.clips.some((q) => q.id === c.id)).clips; epic.ops.remove(p, [c.id]); void b; }); });
    await show(t); await pick(t, 'ಕನ್ನಡ'); await make(t); const c = await caps(t), start = await t.ev(() => epic.get().project.tracks.flatMap((x) => x.clips).find((x) => !x.caption).in);
    t.check('only what is left of the video is written, where it plays now', c.length === 1 && c[0].text === 'ಕನ್ನಡ' && Math.abs(c[0].words[0].at - (4.2 - start)) < 0.1, { c, start });
  },
  /** What the person sees from the button to the captions: one bar that only goes forward, and not a word about files. */
  async oneBar(t) {
    await ready(t, 'talk.mp4', 'recipe'); await pick(t, 'ಕನ್ನಡ'); const TALK = /\b(MB|KB)\b|download|only once/i, words = () => t.ev(() => document.querySelector('.px-from')?.textContent ?? '');
    t.check('nothing about files before', !TALK.test(await words()), await words()); if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}-${t.env.device}-before.png` }); t.front.slow = 130;
    const watch = async () => { await t.ev(() => { globalThis.__bar = []; const f = () => { const b = document.querySelector('.px-smooth'), p = globalThis.__bar.at(-1); if (b) { const v = +b.getAttribute('aria-valuenow'), w = new DOMMatrix(getComputedStyle(b.firstElementChild).transform).a, s = document.querySelector('.px-from').textContent; if (!p || p.w !== w || p.s !== s) globalThis.__bar.push({ t: performance.now(), v, w, s }); } if (b || !globalThis.__bar.length) requestAnimationFrame(f); else globalThis.__bar.end = performance.now(); }; f(); }); await t.ui.press(/generate/i); if (process.env.SHOTS) { await sleep(2200); await t.page.screenshot({ path: `${process.env.SHOTS}-${t.env.device}-bar.png` }); } await t.page.waitForFunction(() => globalThis.__bar.end, { timeout: 60000, polling: 100 }); return t.ev(() => [...globalThis.__bar]); };
    const a = await watch(), back = a.filter((x, i) => i && x.w < a[i - 1].w - 1e-6).length, still = Math.max(...a.map((x, i) => (i ? x.t - a[i - 1].t : 0))), pre = a.filter((x) => /Preparing Kannada captions/.test(x.s));
    t.measure('steps', a.length); t.measure('longest without moving, ms', Math.round(still)); { const i = a.findIndex((x, k) => k && x.t - a[k - 1].t === still); t.measure('where', i > 0 ? { from: a[i - 1].v, to: a[i].v, after: Math.round(a[i - 1].t - a[0].t), says: a[i - 1].s.slice(0, 60) } : null); } t.measure('where the first part ends', a.find((x) => /Writing/.test(x.s))?.v);
    t.check('starts at the left end', a[0].v <= 3, a[0].v); t.check('never goes back', !back, back); t.check('keeps moving', still < 900, still); t.check('it says that it prepares, and moves meanwhile', pre.length > 10, pre.length); t.check('nothing about files on the way', !a.some((x) => TALK.test(x.s)), a.find((x) => TALK.test(x.s))?.s.slice(0, 200)); t.check('and the captions are there', (await caps(t)).map((x) => x.text).join(' ') === SAID);
    t.front.slow = 0; await t.ui.press(/^undo/i); await show(t); await t.page.waitForFunction(() => /Generate captions/.test(document.body.textContent), { timeout: 15000 }); t.front.log.length = 0; const b = await watch(); t.check('the second time brings nothing in', !t.front.log.some((u) => /\.bin/.test(u)) && b[0].v <= 3, t.front.log.slice(0, 3));
    // A connection that is gone for a moment goes unnoticed.
    await t.ev(async () => { for (const k of await caches.keys()) if (/speech/.test(k)) await caches.delete(k); }); await t.ui.press(/^undo/i); await show(t); t.front.slow = 100; const wait = watch(); await sleep(1500); t.front.block = /\.bin/; await sleep(300); delete t.front.block; const c = await wait; t.front.slow = 0; t.check('the captions come in the end', (await caps(t)).length > 0 && c.every((x, i) => !i || x.w >= c[i - 1].w - 1e-6), await t.ev(() => T.toasts()));
  },
  async longAndStop(t) {
    await ready(t, 'talks.mp4', 'recipe'); await pick(t, 'ಕನ್ನಡ'); await t.ui.press(/generate/i);
    await t.page.waitForFunction(() => document.querySelectorAll('.px-live p').length >= 4, { timeout: 60000, polling: 50 }); t.check('lines arrive while it listens', true);
    const at = await t.ev(() => document.querySelector('.px-whole')?.textContent); await t.ui.press(/^stop$/i); await sleep(400);
    const c = await caps(t); t.check('what was heard before Stop is kept', c.length >= 4 && c.at(-1).start < 140, { n: c.length, at });
    await t.ui.press(/^undo/i); await show(t); await t.page.waitForFunction(() => /Generate captions/.test(document.body.textContent), { timeout: 15000 });
    await t.long(); const t0 = Date.now(); await make(t, 100000); const all = (await caps(t)).flatMap((x) => x.words); t.measure('secondsFor144', (Date.now() - t0) / 1000); t.measure('longestTaskMs', Math.max(0, ...(await t.long()).map((l) => l.ms)));
    const want = Array.from({ length: 24 }, (_, i) => AT.map((x) => x + i * 6)).flat(); t.check('nothing is lost or doubled in two and a half minutes', all.length === 96 && all.every((w, i) => Math.abs(w.at - want[i]) < 0.12), { n: all.length, off: all.findIndex((w, i) => Math.abs(w.at - want[i]) >= 0.12) });
  },
  async whisperKind(t) {
    await ready(t, 'talk.mp4', 'recipe-whisper'); await pick(t, 'ಕನ್ನಡ'); await make(t, 60000);
    const c = await caps(t), ws = c.flatMap((x) => x.words); t.check('words with times from where it listened', ws.length > 2 && ws.every((w, i) => !i || w.at >= ws[i - 1].at) && /ಕನ್ನಡ/.test(c.map((x) => x.text).join(' ')), ws);
  },
  async oneLineAgain(t) {
    await ready(t, 'talk.mp4', 'recipe'); await pick(t, 'ಕನ್ನಡ'); await make(t);
    await t.ev(() => { const c = epic.get().project.tracks.flatMap((x) => x.clips).filter((x) => x.caption)[0]; epic.edit((p) => { const q = p.tracks.flatMap((x) => x.clips).find((x) => x.id === c.id); q.text.text = 'wrong words'; delete q.words; }); epic.set({ sel: [c.id] }); }); await sleep(300);
    const was = (await caps(t))[0]; await t.ui.press(/^listen to this caption again/i); await t.page.waitForFunction(() => epic.get().toasts.some((x) => /Heard/.test(x.text)), { timeout: 30000 });
    const c = (await caps(t))[0]; t.check('the line is heard anew and stays where it was', c.text !== 'wrong words' && SAID.startsWith(c.text) && c.words.length > 0 && c.start === was.start && c.dur === was.dur, c);
  },
  async badDownloads(t) {
    await ready(t, 'talk.mp4', 'recipe'); await pick(t, 'ಕನ್ನಡ'); const k = Object.keys(t.front.fake).find((x) => /model\.0/.test(x)), good = t.front.fake[k], said = async (re) => { await t.ui.press(/generate|^try again/i); await t.page.waitForFunction((r) => new RegExp(r).test(document.querySelector('.px-note[role=alert]')?.textContent ?? ''), { timeout: 30000 }, re); await sleep(200); };
    t.front.fake[k] = Buffer.concat([good.subarray(0, -1), Buffer.from([good.at(-1) ^ 1])]); await said('damaged'); t.check('a damaged part is refused', !(await caps(t)).length);
    await t.ev(() => epic.set({ toasts: [] })); await sleep(100); if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}-bad.png` });
    t.front.offline = true; await said('connection dropped'); t.front.offline = false; t.check('a cut connection is said plainly', true);
    t.front.fake[k] = good; await t.ev(() => epic.set({ toasts: [] })); await sleep(100); await t.ui.press(/^try again/i); await t.page.waitForFunction(() => !document.querySelector('.px-live'), { timeout: 40000, polling: 100 }); await sleep(200); t.check('the next try works', (await caps(t)).map((x) => x.text).join(' ') === SAID, await t.ev(() => T.toasts()));
  },
  /** Real models and a computer voice: EPIC_MODELS=folder that speech-pack.mjs wrote to, EPIC_SPEAK=en or kn. */
  async realModel(t) {
    const d = process.env.EPIC_MODELS; if (!d) skip('set EPIC_MODELS to try real models');
    t.front.fake = {}; for (const f of fs.readdirSync(d, { recursive: true })) if (fs.statSync(path.join(d, f)).isFile()) t.front.fake[HOME + f.replaceAll('\\', '/')] = fs.readFileSync(path.join(d, f));
    if (process.env.EPIC_WRAPPED) for (const [u, f] of Object.entries(JSON.parse(fs.readFileSync(process.env.EPIC_WRAPPED, 'utf8')))) t.front.fake[u] = fs.readFileSync(f); // parts that lie at addresses of their own, as text
    await list(t); await ready(t, 'say.mp4'); const kn = process.env.EPIC_SPEAK === 'kn'; await pick(t, kn ? 'ಕನ್ನಡ' : 'English'); const t0 = Date.now(); await t.ui.press(/generate/i); await t.long(); let hear = 0;
    while (await t.ev(() => !!document.querySelector('.px-live'))) { if (!hear && await t.ev(() => /Writing/.test(document.body.textContent))) hear = Date.now(); await sleep(200); }
    const c = await caps(t); t.measure('downloadAndOpen', (hear - t0) / 1000); t.measure('hear', (Date.now() - hear) / 1000); t.measure('longestTaskMs', Math.max(0, ...(await t.long()).map((l) => l.ms))); t.measure('text', c.map((x) => x.text).join(' | ')); t.measure('toasts', await t.ev(() => epic.get().toasts.map((x) => x.text)));
    if (!kn) t.check('writes the sentence', /visit the palace in the middle of the city/i.test(c.map((x) => x.text).join(' ')));
  },
  /** Real people, three sentences a language (FLEURS, CC BY 4.0; tests/media/speak-*.mp4 and speak.json), through the models that come with the app. EPIC_SPEAK=kn,ta picks some. */
  async realPeople(t) {
    const site = await t.ev(async () => { const m = await (await fetch(new URL('models/speech/manifest.json', document.baseURI))).json(); return m.models.filter((x) => x.type === 'tinyasr').flatMap((x) => x.languages); });
    const f = path.join(web, 'tests/media/speak.json'); if (!fs.existsSync(f) || !site.length) skip('needs the speech files and tests/media/speak.json');
    const all = JSON.parse(fs.readFileSync(f, 'utf8')), NAME = { kn: 'ಕನ್ನಡ', ta: 'தமிழ்', te: 'తెలుగు', ml: 'മലയാളം', hi: 'हिन्दी', en: 'English' }, few = process.env.EPIC_SPEAK?.split(','), scores = {};
    const words = (s) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}' ]/gu, ' ').split(/\s+/).filter(Boolean);
    const right = (want, got) => { let row = got.map((_, j) => j + 1); row.unshift(0); for (const [i, w] of want.entries()) { const next = [i + 1]; for (const [j, g] of got.entries()) next.push(Math.min(row[j] + (w === g ? 0 : 1), row[j + 1] + 1, next[j] + 1)); row = next; } return Math.round((1 - row.at(-1) / want.length) * 1000) / 10; };
    for (const l of few ?? Object.keys(all)) {
      await t.ev(() => { const p = epic.get().project; if (p.tracks.some((x) => x.clips.length)) epic.edit((q) => epic.ops.remove(q, q.tracks.flatMap((x) => x.clips.map((c) => c.id)))); });
      await ready(t, `speak-${l}.mp4`); await sleep(900); await pick(t, NAME[l]); const t0 = Date.now(); await t.ui.press(/generate/i); let hear = 0;
      for (;;) { const s = await t.ev(() => ({ live: !!document.querySelector('.px-live'), hears: /Writing/.test(document.querySelector('.px-from')?.textContent ?? ''), toasts: epic.get().toasts.map((x) => x.text), note: document.querySelector('.px-note[role=alert]')?.textContent })); if (s.hears && !hear) hear = Date.now(); if (!s.live) { if (s.note) t.check(`${l}: no trouble`, false, s); break; } if (Date.now() - t0 > 400000) { t.check(`${l}: comes to an end`, false, s); break; } await sleep(250); }
      const c = await caps(t), got = words(c.map((x) => x.text).join(' ')), len = await t.ev(() => epic.get().project.tracks.flatMap((x) => x.clips).find((x) => !x.caption)?.dur ?? 0), ws = c.flatMap((x) => x.words);
      scores[l] = right(all[l].flatMap(words), got); t.measure(`${l} words right`, scores[l]); t.measure(`${l} ready, listening, s`, [((hear || Date.now()) - t0) / 1000, hear ? (Date.now() - hear) / 1000 : 0]); t.measure(`${l} text`, c.map((x) => x.text).join(' | '));
      t.check(`${l}: most words are right`, scores[l] > 50, got.join(' ')); t.check(`${l}: in order and inside the video`, ws.length > 5 && ws.every((w, i) => w.at >= 0 && w.at < len && (!i || w.at >= ws[i - 1].at - 0.05)), ws.slice(0, 4));
    }
    t.check('asks no other site', !t.outside?.length, t.outside);
  },
  async pictures(t) {
    if (!process.env.SHOTS) return; const f = (n) => t.page.screenshot({ path: `${process.env.SHOTS}-${t.env.device}-${n}.png` });
    await ready(t, 'talk.mp4', 'recipe'); await pick(t, 'ಕನ್ನಡ'); await f('make'); await make(t); await t.page.waitForSelector('.px-word'); await t.ui.press(/^ಮೈಸೂರು/); await sleep(2500); await f('lines');
  },
};
