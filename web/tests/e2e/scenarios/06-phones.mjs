// Faults seen on virtual phones, acted out here: a video decoder that goes silent (Chrome on Android), and a browser that
// refuses files in its database and in its private folder (Safari on iOS 18, private tabs).
import { sleep } from '../lib.mjs';
import { model, ops, project, put, imp, load } from '../build.mjs';

/** Reset before its first picture has come out, a decoder never gives one again. First pictures take their time, as on a cheap phone. */
const silent = () => {
  const D = globalThis.VideoDecoder; if (!D) return;
  globalThis.__silenced = 0;
  globalThis.VideoDecoder = class extends D {
    constructor(o) { const own = {}; super({ output: (f) => own.me.pass(f), error: (e) => o.error(e) }); own.me = this; this.o = o; this.held = []; this.given = 0; this.came = 0; }
    pass(f) { if (this.mute) { f.close(); return; } if (this.came) { this.came++; this.o.output(f); return; } this.held.push(f); this.wait ||= setTimeout(() => { this.wait = 0; const l = this.held; this.held = []; this.came += l.length; for (const x of l) this.o.output(x); }, 350); }
    drop() { clearTimeout(this.wait); this.wait = 0; for (const f of this.held) f.close(); this.held = []; }
    decode(k) { this.given++; return super.decode(k); }
    reset() { this.drop(); if (this.given && !this.came) { this.mute = true; globalThis.__silenced++; } this.given = this.came = 0; return super.reset(); }
    close() { this.drop(); return super.close(); }
  };
};

const says = () => new DOMException('Error preparing Blob/File data to be stored in object store', 'UnknownError');
/** Safari on iOS 18 under test: no Blob in the database, no writing of private files. */
const noBlobs = `() => { const says = ${says};
  const has = (v, n = 0) => v instanceof Blob || (n < 4 && !!v && typeof v === 'object' && !ArrayBuffer.isView(v) && !(v instanceof ArrayBuffer) && Object.values(v).some((x) => has(x, n + 1)));
  if (globalThis.IDBObjectStore) { const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (v, ...k) { if (globalThis.__nothing || has(v)) throw says(); return put.call(this, v, ...k); }; }
  if (globalThis.FileSystemFileHandle) for (const k of ['createSyncAccessHandle', 'createWritable']) if (k in FileSystemFileHandle.prototype) FileSystemFileHandle.prototype[k] = () => Promise.reject(says());
}`;
/** A tab that takes nothing at all: the database opens and refuses every write. */
const nothing = `() => { globalThis.__nothing = true; (${noBlobs})(); }`;
const until = async (t, f, what, ms = 20000, a) => { const t0 = Date.now(); while (!(await t.ev(f, a))) { if (Date.now() - t0 > ms) throw new Error(`waited too long for ${what}`); await sleep(100); } };
const sign = (t) => t.ev(() => document.querySelector('.pstate .sr')?.textContent);
const table = (t, store) => t.ev(async (s) => { const d = await new Promise((ok) => { const q = indexedDB.open('epic-cut', 1); q.onsuccess = () => ok(q.result); }), o = () => d.transaction(s).objectStore(s), get = (q) => new Promise((ok) => { q.onsuccess = () => ok(q.result); }); const k = await get(o().getAllKeys()), v = await get(o().getAll()); d.close(); return k.map((x, i) => [x, v[i] instanceof Blob ? 'Blob' : v[i] instanceof ArrayBuffer ? v[i].byteLength : v[i].cover instanceof Blob ? 'Blob cover' : v[i].cover ? v[i].cover.bytes?.byteLength : v[i].where ?? null]); }, store);
const make = async (t, ...names) => { await t.ev(() => epic.set({ view: 'home' })); await t.ev(async (n) => { const fs = []; for (const x of n) fs.push(await T.file(x)); await epic.createProject('9:16', fs); }, names); await sleep(600); return t.ev(() => epic.get().project.id); };
const again = async (t) => { await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction(() => window.epic, { timeout: 30000 }); await t.ev(() => epic.player.ready); };
const look = (t) => t.ev(async () => { const d = await epic.player.remote.call('pixels', [0.5, 90, 160]); let lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); } return hi - lo; });

const blobsRefused = async (t) => {
  const id = await make(t, 'hd.mp4', 'big.jpg', 'tone.mp3'); await until(t, () => document.querySelector('.pstate .sr')?.textContent === 'Saved on this device', 'the sign that it is saved'); await sleep(500);
  const said = await t.ev(() => epic.get().toasts.filter((x) => x.bad).map((x) => x.text)); t.check('nothing is said, because all is kept', !said.length, said);
  const files = await table(t, 'files'), blobs = (await table(t, 'blobs')).filter((x) => !/-now$/.test(x[0])); t.check('three files, kept as numbers in pieces', files.length === 3 && files.every((x) => x[1] === 'db') && blobs.length >= 3 && blobs.every((x) => x[1] > 0 && x[1] <= 4194304), { files, blobs });
  await t.ev(() => epic.set({ view: 'home' })); let cards; for (let i = 0; i < 30; i++) { await sleep(500); cards = await table(t, 'cards'); if (cards[0]?.[1] > 500) break; } t.check('the cover is kept too', cards.length === 1 && cards[0][1] > 500, cards);
  await again(t); await until(t, () => !!document.querySelector('.card img, .pcard img, main img'), 'the cover at Home', 8000).catch(() => {}); t.check('Home shows the project and its cover', await t.ev(() => document.querySelectorAll('img[src^="blob:"]').length >= 1));
  await t.ev((x) => epic.openProject(x), id); await until(t, () => epic.get().project.assets.length === 3 && epic.get().project.assets.every((a) => epic.player.blobs.has(a.id)), 'every file'); const r = await look(t);
  t.check('opened again with its pictures', r > 20 && !(await t.ev(() => !!document.querySelector('.st-gone'))), r);
  const same = await t.ev(async () => { const o = []; for (const a of epic.get().project.assets) { const [x, y] = await Promise.all([epic.player.blobs.get(a.id).arrayBuffer(), fetch(`/__media/${a.name}`).then((q) => q.arrayBuffer())]), h = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].join(); o.push((await h(x)) === (await h(y))); } return o; }); t.check('every byte is the same', same.every(Boolean), same);
};
const nothingKept = async (t) => {
  await t.ev(() => epic.set({ view: 'home' })); await sleep(300); const note = await t.ev(() => document.querySelector('.note')?.innerText ?? ''); t.check('Home says so before any work, and what to do', /cannot keep your projects/.test(note) && /ordinary tab/.test(note) && /backup/.test(note), note);
  await make(t, 'hd.mp4', 'big.jpg'); await sleep(6500); const bad = await t.ev(() => epic.get().toasts.filter((x) => x.bad).map((x) => x.text)); t.check('no message on top of it', !bad.length, bad);
  t.check('the sign is honest', /until you close this page/.test(await sign(t)), await sign(t)); const r = await look(t); t.check('and people can carry on', r > 20, r);
  const id = await t.ev(() => epic.get().project.id); await t.ev(() => epic.set({ view: 'home' })); await sleep(300); await t.ev((x) => epic.openProject(x), id); t.check('the project opens again in this tab', await t.ev(() => epic.get().project.assets.length === 2 && epic.get().view === 'editor'));
};
/** The database stops taking anything in the middle of the work. */
const stopsKeeping = async (t) => {
  await make(t, 'hd.mp4'); await until(t, () => document.querySelector('.pstate .sr')?.textContent === 'Saved on this device', 'the first save'); await t.ev(() => { globalThis.__nothing = true; globalThis.__said = []; let was = epic.get().toasts; setInterval(() => { const now = epic.get().toasts; for (const x of now) if (x.bad && !was.some((y) => y.id === x.id)) __said.push(x.text); was = now; }, 50); });
  for (let i = 0; i < 3; i++) { await t.ev((v) => epic.edit((p) => { p.tracks[0].clips[0].opacity = v; }), 0.5 + i / 10); await sleep(2300); }
  const said = await t.ev(() => __said); t.check('said once, in plain words', said.length === 1 && /ordinary tab/.test(said[0]) && !/Error|Blob/.test(said[0]), said); t.check('the sign says it', (await sign(t)) === 'Not saved', await sign(t));
  await t.ev(() => { globalThis.__nothing = false; }); await until(t, () => document.querySelector('.pstate .sr')?.textContent === 'Saved on this device', 'saving again', 9000); t.check('saved as soon as it is possible', true);
};
/** What older versions kept as Blobs still opens. */
const oldKeeping = async (t) => {
  const id = await make(t, 'hd.mp4'); await until(t, () => document.querySelector('.pstate .sr')?.textContent === 'Saved on this device', 'the first save'); await sleep(500);
  await t.ev(async () => { const d = await new Promise((ok) => { const q = indexedDB.open('epic-cut', 1); q.onsuccess = () => ok(q.result); }), f = await T.file('hd.mp4'), a = epic.get().project.assets[0], x = d.transaction(['files', 'blobs', 'cards'], 'readwrite'); x.objectStore('files').put({ id: a.id, name: a.name, type: f.type, size: f.size, where: 'db' }, a.id); x.objectStore('blobs').put(f, a.id); const c = x.objectStore('cards'), q = c.getAll(); q.onsuccess = () => { for (const k of q.result) c.put({ ...k, cover: new Blob([new Uint8Array(900)], { type: 'image/jpeg' }) }, k.id); }; await new Promise((ok) => { x.oncomplete = ok; }); d.close(); await (await navigator.storage.getDirectory()).removeEntry('media', { recursive: true }); });
  await again(t); await t.ev((x) => epic.openProject(x), id); await until(t, () => epic.get().project.assets.every((a) => epic.player.blobs.has(a.id)) && epic.get().project.assets.length === 1, 'the file'); const r = await look(t); t.check('an older project opens with its file', r > 20, r);
  await t.ev(() => epic.edit((p) => { p.tracks[0].clips[0].opacity = 0.9; })); await sleep(1200); let c = await table(t, 'cards'); for (let i = 0; i < 40 && !(c[0][1] >= 500); i++) { await sleep(250); c = await table(t, 'cards'); } t.check('its cover is kept the new way from then on', c[0][1] === 900 || c[0][1] > 500, c);
};
/** Left while the project was still opening, the next visit opens it again. After a crash it stays at Home. */
const leftWhileOpening = async (t) => {
  await make(t, 'hd.mp4', 'big.jpg'); await until(t, () => document.querySelector('.pstate .sr')?.textContent === 'Saved on this device', 'the first save'); await sleep(400);
  await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction(() => localStorage.getItem('epic.opening'), { timeout: 15000, polling: 5 }); await again(t);
  await until(t, () => epic.get().view === 'editor' && epic.get().project.assets.length === 2, 'the project', 8000).catch(() => {}); t.check('left while opening: the project opens', await t.ev(() => epic.get().view === 'editor'));
  await until(t, () => !localStorage.getItem('epic.opening'), 'the end of opening');
  await t.ev(async () => { const d = await new Promise((r) => { const q = indexedDB.open('epic-cut', 1); q.onsuccess = () => r(q.result); }), x = d.transaction('blobs', 'readwrite'); x.objectStore('blobs').put({ id: epic.get().project.id }, 'opening-now'); await new Promise((r) => { x.oncomplete = r; }); d.close(); localStorage.setItem('epic.opening', epic.get().project.id); }); // killed while opening
  const u = await t.crash(); await u.page.waitForFunction(() => !!window.epic, { timeout: 30000 }); await sleep(1500);
  t.check('after a crash: Home, with the project in the list', await u.page.evaluate(() => epic.get().view === 'home' && !!document.querySelector('.row')));
};
blobsRefused.open = stopsKeeping.open = { before: noBlobs }; nothingKept.open = { before: nothing };

const jump = async (t) => {
  const [a] = await imp(t, 'code.mp4'), p = project([a]); put(p, a, {}); await load(t, p);
  const q = structuredClone(p), c = model.mainTrack(q).clips[0]; c.in = 5; c.span = c.dur = 3; ops.normalize(q); await load(t, q); // trimmed before anything was shown
  const r = await t.ev(async () => { const t0 = performance.now(), n = T.code(await T.pixels(0.01, 640, 360)); return { n, ms: Math.round(performance.now() - t0) }; });
  t.check('the picture is there without Play', r.n === 150, r); t.measure('ms', r.ms);
  const more = await t.ev(async () => { const o = []; for (const x of [2.5, 0.2, 1.8]) { epic.player.seek(x); await new Promise((ok) => setTimeout(ok, 60)); o.push(T.code(await T.pixels(x + 0.005, 640, 360))); } return o; });
  t.check('and after jumps in a row', String(more) === '225,156,204', more);
  const n = await t.probe(); t.check('no decoders pile up', n.maxDecoders <= 4 && !n.decodeErrors, { most: n.maxDecoders, errors: n.decodeErrors });
};
jump.open = { before: silent };
export default { jump, blobsRefused, nothingKept, stopsKeeping, oldKeeping, leftWhileOpening };
