// What a person added must still be there tomorrow. And when the browser did throw a copy away, one pick brings it all back.
import { sleep } from '../lib.mjs';
const until = async (t, f, what, ms = 20000, a) => { const t0 = Date.now(); while (!(await t.ev(f, a))) { if (Date.now() - t0 > ms) throw new Error(`waited too long for ${what}`); await sleep(100); } };
const db = (t, store, how) => t.ev(async ([s, h]) => { const d = await new Promise((ok, no) => { const q = indexedDB.open('epic-cut', 1); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); const r = await new Promise((ok, no) => { const o = d.transaction(s, 'readwrite').objectStore(s), q = h === 'clear' ? o.clear() : o.getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); d.close(); return h === 'clear' ? 0 : r.map((x) => ({ ...x, cover: undefined, peaks: undefined })); }, [store, how]);
/** A project made the way a person makes one, with its files copied to the device. */
const make = async (t, ...names) => {
  await t.ev(() => epic.set({ view: 'home' }));
  await t.ev(async (n) => { const fs = []; for (const x of n) fs.push(await T.file(x)); globalThis.__made = await epic.createProject('9:16', fs); }, names).catch(async (e) => { throw e; });
  for (let i = 0; i < 100; i++) { const f = await db(t, 'files'); if (f.length >= names.length) break; await sleep(100); }
  await sleep(700); return t.ev(() => epic.get().project.id);
};
const again = async (t) => { await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction(() => window.epic, { timeout: 30000 }); await t.ev(() => epic.player.ready); await until(t, () => epic.get().view === 'editor' && epic.get().project.assets.length > 0, 'the project'); await sleep(900); };
const wipe = (t) => t.ev(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('media'); for await (const n of d.keys()) await d.removeEntry(n); });
/** The next file field that opens gets this file under another name and with another size, as phones hand them out. */
const choose = (t, name, as) => t.ev(async ([n, a]) => { const b = await (await fetch(`/__media/${n}`)).blob(), f = new File([b, new Uint8Array([0, 0, 0, 16, 102, 114, 101, 101, 0, 0, 0, 0, 0, 0, 0, 0])], a, { type: b.type || 'video/mp4' }); HTMLInputElement.prototype.click = function () { if (this.type !== 'file') return; const d = new DataTransfer(); d.items.add(f); this.files = d.files; this.dispatchEvent(new Event('change')); }; }, [name, as]);

export default {
  async reload(t) {
    await make(t, 'hd.mp4', 'big.jpg'); await again(t);
    const r = await t.ev(() => ({ have: epic.get().project.assets.map((a) => epic.player.blobs.has(a.id)), gone: !!document.querySelector('.st-gone') }));
    t.check('all files are there after a reload', r.have.length === 2 && r.have.every(Boolean) && !r.gone, r);
  },
  /** The list of projects could not be read, or another page's list was older: nothing may be deleted for that. */
  async nothingIsSwept(t) {
    await make(t, 'hd.mp4'); await db(t, 'cards', 'clear'); await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction(() => window.epic, { timeout: 30000 }); await sleep(8500);
    const f = await db(t, 'files'), n = await t.ev(async () => { let k = 0; for await (const x of (await (await navigator.storage.getDirectory()).getDirectoryHandle('media')).keys()) k += x ? 1 : 0; return k; });
    t.check('the video is still kept', f.length === 1 && n === 1, { listed: f.length, stored: n });
  },
  async chooseAgain(t) {
    await make(t, 'hd.mp4'); await t.ev(() => { epic.edit((p) => { const c = p.tracks[0].clips[0]; c.span = c.dur = Math.min(1, c.dur); c.adjust.exposure = 0.3; }); epic.settle?.(); }); await sleep(900); await wipe(t); await again(t);
    const said = await t.ev(() => document.querySelector('.st-gone')?.innerText ?? ''); t.check('it says that only the copy is gone', /copy of this file is gone/.test(said) && /should still be/.test(said), said);
    await choose(t, 'code.mp4', 'IMG_1.MOV'); await t.ev(() => document.querySelector('.st-gone button').click()); await sleep(2500);
    const other = await t.ev(() => !!document.querySelector('.st-gone')); t.measure('another video refused', other);
    if (other) { await choose(t, 'hd.mp4', 'trim.ABCD.MOV'); await t.ev(() => document.querySelector('.st-gone button').click()); await until(t, () => !document.querySelector('.st-gone'), 'the picture back'); }
    const r = await t.ev(() => { const p = epic.get().project, c = p.tracks[0].clips[0]; return { span: c.span, exposure: c.adjust.exposure, have: epic.player.blobs.has(p.assets[0].id), assets: p.assets.length }; });
    t.check('the picked video is in place with all edits', r.have && r.span === 1 && r.exposure === 0.3 && r.assets === 1, r);
    await sleep(1500); await again(t); t.check('and it stays', !(await t.ev(() => !!document.querySelector('.st-gone'))));
  },
};
