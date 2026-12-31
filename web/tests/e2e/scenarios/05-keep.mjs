// What a person added must still be there tomorrow. And when the browser did throw a copy away, one pick brings it all back.
import { skip, sleep } from '../lib.mjs';
const until = async (t, f, what, ms = 20000, a) => { const t0 = Date.now(); while (!(await t.ev(f, a))) { if (Date.now() - t0 > ms) throw new Error(`waited too long for ${what}`); await sleep(100); } };
const db = (t, store, how) => t.ev(async ([s, h]) => { const d = await new Promise((ok, no) => { const q = indexedDB.open('epic-cut', 1); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); const r = await new Promise((ok, no) => { const o = d.transaction(s, 'readwrite').objectStore(s), q = h === 'clear' ? o.clear() : o.getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); d.close(); return h === 'clear' ? 0 : r.map((x) => ({ ...x, cover: undefined, peaks: undefined })); }, [store, how]);
/** A project made the way a person makes one, with its files copied to the device. */
const make = async (t, ...names) => {
  await t.ev(() => epic.set({ view: 'home' }));
  await t.ev(async (n) => { const fs = []; for (const x of n) fs.push(await T.file(x)); globalThis.__made = await epic.createProject('9:16', fs); }, names).catch(async (e) => { throw e; });
  for (let i = 0; i < 100; i++) { const f = await db(t, 'files'); if (f.length >= names.length) break; await sleep(100); }
  await sleep(700); return t.ev(() => epic.get().project.id);
};
const again = async (t) => { await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction(() => !!window.epic, { timeout: 30000 }); await t.ev(() => epic.player.ready); await until(t, () => epic.get().view === 'editor' && epic.get().project.assets.length > 0, 'the project'); await sleep(900); };
/** Some older iPhones have no file area that works: there the app keeps files in the database, and that is what has to hold. */
const area = (t) => t.ev(async () => { try { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('media'); for await (const n of d.keys()) void n; return true; } catch { return false; } });
const wipe = async (t) => { if (await area(t)) await t.ev(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('media'); for await (const n of d.keys()) await d.removeEntry(n); }); };
const wipeAll = async (t) => { await wipe(t); await t.ev(async () => { const d = await new Promise((ok) => { const q = indexedDB.open('epic-cut', 1); q.onsuccess = () => ok(q.result); }); await new Promise((ok) => { const x = d.transaction('blobs', 'readwrite'), o = x.objectStore('blobs'), q = o.getAllKeys(); q.onsuccess = () => { for (const k of q.result) if (!String(k).startsWith('pic-')) o.delete(k); }; x.oncomplete = ok; }); d.close(); }); };
/** Safari on a Mac without a graphics chip, as the rented ones are, can make no picture at all ("Buffer has no frame"). */
const paints = (t) => t.ev(async () => { try { const c = new OffscreenCanvas(8, 8); c.getContext('2d').fillRect(0, 0, 8, 8); const b = await createImageBitmap(c); b.close(); return (await c.convertToBlob({ type: 'image/jpeg' })).size > 0; } catch { return false; } });
const kept = (t) => t.ev(async () => { const d = await new Promise((ok) => { const q = indexedDB.open('epic-cut', 1); q.onsuccess = () => ok(q.result); }), l = await new Promise((ok) => { const q = d.transaction('blobs').objectStore('blobs').getAllKeys(); q.onsuccess = () => ok(q.result); }); d.close(); return l.some((k) => String(k).startsWith('pic-')); });
const files = (t) => t.ev(async () => { const l = []; for await (const [n, h] of (await (await navigator.storage.getDirectory()).getDirectoryHandle('media')).entries()) l.push([n, (await h.getFile()).size]); return l; });
/** The next file field that opens gets this file under another name and with another size, as phones hand them out. */
const choose = (t, name, as) => t.ev(async ([n, a]) => { const b = await (await fetch(`/__media/${n}`)).blob(), f = new File([b, new Uint8Array([0, 0, 0, 16, 102, 114, 101, 101, 0, 0, 0, 0, 0, 0, 0, 0])], a, { type: b.type || 'video/mp4' }); HTMLInputElement.prototype.click = function () { if (this.type !== 'file') return; const d = new DataTransfer(); d.items.add(f); this.files = d.files; this.dispatchEvent(new Event('change')); }; }, [name, as]);

const all = {
  async reload(t) {
    await make(t, 'hd.mp4', 'big.jpg'); await again(t); const t0 = Date.now(); await until(t, () => document.querySelector('.st-gone') || epic.get().project.assets.every((a) => epic.player.blobs.has(a.id)), 'the files', 15000); t.measure('files after, ms', [Date.now() - t0, await t.ev(() => epic.tries ?? [])]); // a weak phone takes a moment for a large photo
    const r = await t.ev(() => ({ have: epic.get().project.assets.map((a) => epic.player.blobs.has(a.id)), gone: !!document.querySelector('.st-gone') }));
    t.check('all files are there after a reload', r.have.length === 2 && r.have.every(Boolean) && !r.gone, r);
  },
  /** One project opened, and at once another one: what could not be read of the first is not missing in the second. */
  async quickChange(t) {
    const a = await make(t, 'hd.mp4'), b = await make(t, 'code.mp4'), r = await t.ev(async ([a, b]) => {
      const P = epic.player, was = P.restore, out = []; for (const ms of [20, 80, 140]) { epic.set({ view: 'home' }); P.restore = async function (q, f) { if (epic.get().project.id !== a) return was.call(this, q, f); await new Promise((r) => setTimeout(r, 400)); throw new Error('refused just now'); }; // a phone that is slow to hand out a file, and then does not
        const p = epic.openProject(a).catch(() => {}); for (let i = 0; i < 200 && epic.get().project.id !== a; i++) await new Promise((r) => setTimeout(r, 10)); await new Promise((r) => setTimeout(r, ms)); const early = epic.get().project.id === a; await epic.openProject(b); epic.set({ view: 'editor' }); await p; await new Promise((r) => setTimeout(r, 700)); out.push({ early, right: epic.get().project.id === b, gone: document.querySelector('.st-gone')?.innerText.slice(0, 60) ?? '', have: epic.get().project.assets.map((q) => P.blobs.has(q.id)) }); }
      P.restore = was; return out; }, [a, b]);
    t.check('the first was still being read', r.some((x) => x.early), r); t.check('no clip is called missing', r.every((x) => x.right && !x.gone && x.have.every(Boolean)), r);
  },
  /** The list of projects could not be read, or another page's list was older: nothing may be deleted for that. */
  async nothingIsSwept(t) {
    await make(t, 'hd.mp4'); await db(t, 'cards', 'clear'); await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction(() => !!window.epic, { timeout: 30000 }); await sleep(8500);
    const f = await db(t, 'files'), n = (await area(t)) ? await t.ev(async () => { let k = 0; for await (const x of (await (await navigator.storage.getDirectory()).getDirectoryHandle('media')).keys()) k += x ? 1 : 0; return k; }) : await t.ev(async () => { const d = await new Promise((ok) => { const q = indexedDB.open('epic-cut', 1); q.onsuccess = () => ok(q.result); }), l = await new Promise((ok) => { const q = d.transaction('blobs').objectStore('blobs').getAllKeys(); q.onsuccess = () => ok(q.result); }); d.close(); return l.some((k) => !String(k).startsWith('pic-')) ? 1 : 0; });
    t.check('the video is still kept', f.length === 1 && n === 1, { listed: f.length, stored: n });
  },
  async chooseAgain(t) {
    await make(t, 'hd.mp4'); await t.ev(() => { epic.edit((p) => { const c = p.tracks[0].clips[0]; c.span = c.dur = Math.min(1, c.dur); c.adjust.exposure = 0.3; }); epic.settle?.(); }); await sleep(4200); for (let i = 0; i < 40 && !(await kept(t)); i++) await sleep(500); /* its small picture, which takes Safari longer */ await wipeAll(t); await again(t); await until(t, () => !!document.querySelector('.st-lost img'), 'the picture of the lost clip').catch(() => {});
    const said = await t.ev(() => [document.querySelector('.st-gone')?.innerText ?? '', !!document.querySelector('.st-lost img')]); t.check('it says that only the copy is gone, and shows which clip it was', /not kept in Epic Cut any more/.test(said[0]) && /edits are all here/.test(said[0]) && (said[1] || !(await paints(t))), said);
    await choose(t, 'code.mp4', 'IMG_1.MOV'); await t.ev(() => document.querySelector('.st-gone button').click()); for (let i = 0; i < 80 && (await t.ev(() => !!document.querySelector('.st-gone') && !epic.get().toasts.some((x) => /You chose/.test(x.text)))); i++) await sleep(250);
    const other = await t.ev(() => !!document.querySelector('.st-gone')); t.check('another video is refused, and it says what is needed', other && /You chose a video of .*Still missing: a video of/.test(await t.ev(() => epic.get().toasts.map((x) => x.text).join(' '))), await t.ev(() => epic.get().toasts.map((x) => x.text)));
    if (other) { await choose(t, 'hd.mp4', 'trim.ABCD.MOV'); await t.ev(() => document.querySelector('.st-gone button').click()); await until(t, () => !document.querySelector('.st-gone'), 'the picture back'); }
    const r = await t.ev(() => { const p = epic.get().project, c = p.tracks[0].clips[0]; return { span: c.span, exposure: c.adjust.exposure, have: epic.player.blobs.has(p.assets[0].id), assets: p.assets.length }; });
    t.check('the picked video is in place with all edits', r.have && r.span === 1 && r.exposure === 0.3 && r.assets === 1, r);
    await sleep(1500); await again(t); t.check('and it stays', !(await t.ev(() => !!document.querySelector('.st-gone'))));
  },
  /** One of two is enough to go on with that one, and it says which is left. */
  async oneOfTwo(t) {
    await make(t, 'hd.mp4', 'code.mp4'); await sleep(1500); await wipeAll(t); await again(t); t.check('both are missing', /2 clips are/.test(await t.ev(() => document.querySelector('.st-gone')?.innerText ?? '')));
    await choose(t, 'code.mp4', 'IMG_7.MOV'); await t.ev(() => document.querySelector('.st-gone button').click()); await until(t, () => /This clip is/.test(document.querySelector('.st-gone')?.innerText ?? ''), 'one of them back'); await sleep(300);
    const r = await t.ev(() => ({ have: epic.get().project.assets.map((a) => [a.name, epic.player.blobs.has(a.id)]), said: epic.get().toasts.map((x) => x.text).join(' ') })); t.check('the chosen one is back, and only that one', r.have.find((x) => x[0] === 'code.mp4')[1] && !r.have.find((x) => x[0] === 'hd.mp4')[1], r.have); t.check('it says what is still missing', /One clip is back\. Still missing: a video of \d/.test(r.said), r.said);
    await sleep(1500); await again(t); t.check('it stays over a restart', (await t.ev(() => epic.get().project.assets.filter((a) => epic.player.blobs.has(a.id)).map((a) => a.name).join())) === 'code.mp4');
  },
  /** On phones by Apple a second copy lies in the database: whole files went missing there. */
  async secondCopy(t) {
    if (t.env.device !== 'iphone') skip('phones by Apple only'); await make(t, 'hd.mp4', 'big.jpg'); await sleep(1500); t.check('two copies of each', (await db(t, 'files')).every((f) => f.twin && f.path), await db(t, 'files'));
    await wipe(t); await again(t); t.check('the clips are there although the file area was emptied', await t.ev(() => !document.querySelector('.st-gone') && epic.get().project.assets.every((a) => epic.player.blobs.has(a.id)))); await sleep(3000); const f = await files(t), l = await db(t, 'files'); t.check('and the first copies are made again', f.length === 2 && l.every((x) => f.some((y) => y[0] === x.path && y[1] === x.size)), [f, l]);
  },
  /** A page inside another page loses its database when the app around it closes, but not its files. */
  async listsComeBack(t) {
    await make(t, 'hd.mp4', 'big.jpg'); if (!(await area(t))) skip('no file area on this phone, everything is in its database'); await sleep(1200); await t.ev(() => { document.dispatchEvent(new Event('visibilitychange')); dispatchEvent(new Event('pagehide')); }); await sleep(1500); for (const s of ['projects', 'cards', 'files', 'sounds', 'blobs']) await db(t, s, 'clear'); await t.ev(() => localStorage.clear());
    await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction(() => !!window.epic?.openProject, { timeout: 30000 }); await until(t, () => /back/.test(epic.get().toasts.map((x) => x.text).join(' ')) || document.querySelector('.row'), 'the project in the list'); const id = (await db(t, 'projects'))[0]?.id; t.check('the project is in the list again', !!id); await t.ev((x) => epic.openProject(x), id); await sleep(1500);
    t.check('with its files', await t.ev(() => epic.get().project.assets.length === 2 && epic.get().project.assets.every((a) => epic.player.blobs.has(a.id)) && !document.querySelector('.st-gone')));
  },
  /** The page for choosing clips: a picture on every one, and nothing to tick that is not here. */
  async pictures(t) { if (!(await paints(t))) skip('this computer makes no pictures at all');
    await make(t, 'hd.mp4', 'code.mp4'); await sleep(4500); await make(t, 'big.jpg'); await sleep(3500); const gone = (await db(t, 'files')).find((f) => f.name === 'code.mp4'); await t.ev(async ([p, id]) => { await (await (await navigator.storage.getDirectory()).getDirectoryHandle('media')).removeEntry(p); const d = await new Promise((ok) => { const q = indexedDB.open('epic-cut', 1); q.onsuccess = () => ok(q.result); }); await new Promise((ok) => { const x = d.transaction('blobs', 'readwrite'); x.objectStore('blobs').delete(`${id}~2`); x.oncomplete = ok; }); d.close(); }, [gone.path, gone.id]);
    await sleep(6500); await t.ev(() => document.querySelector('[aria-label="Add clips"]').click()); await until(t, () => document.querySelectorAll('.pk-tile img').length >= 2, 'the pictures'); const r = await t.ev(() => ({ tiles: [...document.querySelectorAll('.pk-tile:not(.pk-more)')].map((b) => [b.getAttribute('aria-label'), !!b.querySelector('img')]), said: document.querySelector('.pk-gone')?.innerText ?? '' }));
    t.check('two clips, each with its picture', r.tiles.length === 2 && r.tiles.every((x) => x[1]), r.tiles); t.check('the lost one is told, not offered', /One clip of an earlier video/.test(r.said), r.said);
  },
  /** What the version before kept (one copy, under the name of the clip) is read by this one, and on phones by Apple gets its second copy. */
  async fromBefore(t) {
    await make(t, 'hd.mp4', 'big.jpg'); await sleep(1500); await t.page.goto(new URL('/licences.txt', await t.ev(() => location.href)).href);
    await t.page.evaluate(async () => { await caches.delete('epic-lists'); const m = await (await navigator.storage.getDirectory()).getDirectoryHandle('media'), d = await new Promise((ok) => { const q = indexedDB.open('epic-cut', 1); q.onsuccess = () => ok(q.result); }), all = await new Promise((ok) => { const q = d.transaction('files').objectStore('files').getAll(); q.onsuccess = () => ok(q.result); });
      for (const r of all) { const h = await m.getFileHandle(r.path); await h.move(r.id).catch(() => h.move(m, r.id)); } // Safari wants the folder as well
      await new Promise((ok) => { const x = d.transaction(['files', 'blobs', 'sounds'], 'readwrite'); for (const r of all) { x.objectStore('files').put({ id: r.id, name: r.name, type: r.type, size: r.size, where: 'opfs' }, r.id); x.objectStore('blobs').delete(`${r.id}~2`); } x.objectStore('sounds').delete('~visits'); x.oncomplete = ok; }); d.close(); });
    await t.page.goto(new URL('/', await t.ev(() => location.href)).href, { waitUntil: 'load' }); await t.page.waitForFunction(() => !!window.epic, { timeout: 30000 }); await until(t, () => epic.get().view === 'editor' && epic.get().project.assets.length === 2, 'the project'); await sleep(900); await until(t, () => epic.get().project.assets.every((a) => epic.player.blobs.has(a.id)), 'the clips').catch(() => {});
    t.check('all clips are there', await t.ev(() => !document.querySelector('.st-gone') && epic.get().project.assets.every((a) => epic.player.blobs.has(a.id)))); for (let i = 0; i < 25; i++) { await sleep(1000); if (i > 8 && (t.env.device !== 'iphone' || (await db(t, 'files')).every((r) => r.twin))) break; } const l = await db(t, 'files'), f = await files(t); t.check('and still kept after the clean-up', l.length === 2 && l.every((r) => f.some((x) => x[0] === (r.path ?? r.id) && x[1] === r.size)), [l, f]); if (t.env.device === 'iphone') t.check('with a second copy now', l.every((r) => r.twin), l);
  },  /** A video picked before a slow device has opened its store. It was edited and saved with its project, but never kept itself. */
  async early(t) {
    await t.ev(() => epic.set({ view: 'home' })); await t.ev(async () => { await epic.createProject('9:16', [await T.file('hd.mp4')]); }); await sleep(4500); await t.ev(() => epic.edit((p) => { p.name = 'Picked early'; })); await sleep(2000);
    const kept = (await db(t, 'files')).map((f) => f.name); await again(t); await sleep(3500);
    t.check('the video was kept', kept.includes('hd.mp4'), kept); t.check('and is there after a reload', await t.ev(() => epic.get().project.name === 'Picked early' && !document.querySelector('.st-gone') && epic.get().project.assets.length === 1 && epic.get().project.assets.every((a) => epic.player.blobs.has(a.id))), await t.ev(() => [epic.get().project.name, epic.get().project.assets.length, document.querySelector('.st-gone')?.innerText.slice(0, 50) ?? '']));
  },
};
all.early.open = { before: () => { if (typeof document === 'undefined') return; const S = StorageManager.prototype, was = S.getDirectory, t0 = performance.now(); S.getDirectory = async function () { const left = 3000 - (performance.now() - t0); if (left > 0) await new Promise((ok) => setTimeout(ok, left)); return was.call(this); }; } };
export default all;
