// Projects on this device: saved while editing, back after a crash, copied, deleted and brought back, backed up to one file.
//   URL=http://127.0.0.1:5186 PUPPETEER=... CHROME=... node tests/browser/home.mjs
import { URL0, launch, watch } from './lib.mjs';
const b = await launch(), errors = []; let failed = 0, p;
const check = (name, ok, more = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, more); };
const fresh = async (q = '') => { p = await b.newPage(); await p.setViewport({ width: 1200, height: 800 }); watch(p, errors); await p.goto(`${URL0}/${q}`, { waitUntil: 'load' }); await p.waitForFunction(() => window.epic && document.querySelector('.home, .desk'), { timeout: 60000 }); await p.evaluate(async () => { window.S = await import('/src/ui/home/storage.ts'); await S.startStorage(); window.sleep = (ms) => new Promise((r) => setTimeout(r, ms)); }); };
await fresh();
await p.evaluate(async () => {
  const f = async (n, name) => new File([await (await fetch(`/tests/media/${n}`)).blob()], name, { type: 'video/mp4' });
  await S.createProject('16:9', [await f('code.mp4', 'one.mp4'), await f('rot.mp4', 'two.mp4')]);
});
const names = await p.evaluate(() => epic.get().project.assets.map((a) => [a.name, a.width, a.height]));
check('starts from picked files', names.length === 2, JSON.stringify(names));
await p.waitForFunction(() => !S.getShelf().copying && S.getShelf().usage > 3e5, { timeout: 30000 }).catch(() => {});
// Edit, wait less than the page needs to feel idle, then crash the tab.
await p.evaluate(async () => { epic.player.seek(3); epic.act.split(); await sleep(700); epic.edit((q) => { q.tracks[0].clips[0].opacity = 0.5; }); await sleep(900); });
const want = await p.evaluate(() => JSON.stringify(epic.get().project.tracks));
const cdp = await p.createCDPSession(); cdp.send('Page.crash').catch(() => {}); await new Promise((r) => setTimeout(r, 1200)); await p.close().catch(() => {});
await fresh();
await p.waitForFunction(() => epic.get().view === 'editor' && !S.getShelf().opening, { timeout: 60000 });
check('comes back after a crash with the last edit', await p.evaluate((w) => JSON.stringify(epic.get().project.tracks) === w, want));
check('has its files', await p.evaluate(async () => { const d = await epic.player.remote.call('pixels', [4, 160, 90]); return new Set(d).size > 20; }));
check('keeps the waveform', await p.evaluate(async () => { for (let i = 0; i < 80; i++) { const v = Object.values(epic.get().sound); if (v.some((s) => s.peaks.length > 450)) return true; await sleep(100); } return false; }));
const id = await p.evaluate(() => epic.get().project.id);
await p.evaluate(async (id) => { await S.renameProject(id, 'Holiday'); epic.set({ view: 'home' }); await sleep(1500); }, id);
check('makes a cover', await p.evaluate((id) => S.getShelf().cards.find((c) => c.id === id)?.cover?.size > 500, id));
const copy = await p.evaluate((id) => S.duplicateProject(id), id);
check('makes a copy', await p.evaluate(() => S.getShelf().cards.map((c) => c.name).join() === 'Holiday copy,Holiday'));
await p.evaluate(async (id) => { await S.deleteProject(id); await sleep(300); [...document.querySelectorAll('.toast button')].at(-1).click(); await sleep(300); }, id);
check('brings a deleted project back', await p.evaluate((id) => !S.getShelf().cards.find((c) => c.id === id).deleted, id));
// One-file backup, there and back.
const back = await p.evaluate(async (id) => { const f = await S.makeBackup(id); const g = new File([await f.arrayBuffer()], f.name); await S.openBackup(g); await sleep(600); const q = epic.get().project; return { size: f.size, name: q.name, clips: q.tracks[0].clips.length, shades: new Set(await epic.player.remote.call('pixels', [4, 160, 90])).size, id: q.id }; }, id);
check('opens its own backup', back.clips === 3 && back.shades > 20 && back.id !== id, JSON.stringify(back));
check('says no to other files', await p.evaluate(async () => { await S.openBackup(new File(['hello there, this is not it'], 'x.epiccut')); return epic.get().toasts.some((t) => t.text.includes('not an Epic Cut backup')); }));
// Delete for good: files stay while another project uses them, and go with the last one.
const count = () => p.evaluate(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('media'); let n = 0; for await (const _ of d.keys()) n++; return n; });
await p.evaluate(async () => { for (let i = 0; i < 60 && S.getShelf().copying; i++) await sleep(100); await sleep(500); });
const n0 = await count();
await p.evaluate(async (ids) => { epic.set({ view: 'home' }); for (const i of ids) await S.deleteProject(i); }, [id, copy]);
await p.evaluate(() => sleep(1500)); check('keeps the files of what was deleted lately', (await count()) === n0);
await p.evaluate(async (ids) => { for (const i of ids) await S.purge(i); await sleep(1500); }, [id, copy]); const n1 = await count();
check('deletes files nobody uses', n0 === 4 && n1 === 2, `${n0} then ${n1}`);
await p.evaluate(() => S.freeSpace());
await p.close(); await fresh();
check('starts at home when left at home', await p.evaluate(() => epic.get().view === 'home' && S.getShelf().cards.length === 1));
// Without any storage, as in a sandboxed frame.
await p.close();
p = await b.newPage(); await p.evaluateOnNewDocument(() => { Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('no', 'SecurityError'); } }); Object.defineProperty(Navigator.prototype, 'storage', { get: () => undefined }); Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }); });
watch(p, errors); await p.goto(URL0, { waitUntil: 'load' }); await p.waitForFunction(() => document.querySelector('.note'), { timeout: 60000 }).catch(() => {});
check('works without storage and says so', await p.evaluate(async () => { const S = await import('/src/ui/home/storage.ts'); await S.createProject('9:16'); epic.edit((q) => { q.bg.color = '#123456'; }); await new Promise((r) => setTimeout(r, 900)); epic.set({ view: 'home' }); await new Promise((r) => setTimeout(r, 300)); return /cannot keep your projects/.test(document.body.innerText) && S.getShelf().cards.length === 1; }));
check('no errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await b.close(); console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
