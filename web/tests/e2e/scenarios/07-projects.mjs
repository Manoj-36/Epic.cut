// The first screen and the projects on it: open, order, every way to begin; choosing, renaming, deleting, which can be taken
// back at once or for 30 days, and gives the space back only when a project is deleted for good.
import path from 'node:path';
import { MEDIA, skip, sleep } from '../lib.mjs';
import { choose, imp } from '../build.mjs';
const names = (t) => t.ev(() => [...document.querySelectorAll('.rows .row-text strong')].map((x) => x.textContent));
const kept = (t) => t.ev(async () => { const D = await import('/src/ui/home/db.ts'); return { projects: (await D.keys('projects')).length, cards: (await D.keys('cards')).length, files: (await D.keys('files')).length }; });
const fill = async (t, list) => {
  await t.ev(async (list) => { const S = await import('/src/ui/home/storage.ts'); for (const [n, f] of list) { const p = await S.createProject('9:16', [await T.file(f)]); await S.renameProject(p.id, n); epic.set({ view: 'home' }); for (let i = 0; i < 60 && !S.getShelf().cards.find((c) => c.id === p.id)?.cover; i++) await new Promise((r) => setTimeout(r, 50)); } await S.flush(); epic.set({ view: 'home', toasts: [] }); }, list); await sleep(700);
};
const until = async (t, f, n = 200) => { for (let i = 0; i < n; i++) { if (await f()) return true; await sleep(100); } return false; };
const text = (t, q) => t.ev((q) => document.querySelector(q)?.innerText ?? '', q);
const small = (t) => t.ev(() => [...document.querySelectorAll('.home button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 40); }).map((b) => b.getAttribute('aria-label') || b.innerText));
export default {
  firstStart: Object.assign(async (t) => {
    await until(t, async () => /No projects yet/.test(await text(t, '.shelf')), 5000).catch(() => {}); t.check('invites to a first video', /No projects yet/.test(await text(t, '.shelf')) && /kept here, on this/.test(await text(t, '.shelf')) && /Try a sample/.test(await text(t, '.shelf')), await text(t, '.shelf'));
    t.check('nothing sticks out at the side', await t.ev(() => document.querySelector('.home').scrollWidth <= innerWidth)); if (t.d.touch) t.check('large enough for a finger', !(await small(t)).length, await small(t));
    await choose(t, () => t.ui.press(/^New video$/), ['astro.png']);
    t.check('the clips open in the editor', await until(t, () => t.ev(() => epic.get().view === 'editor' && epic.get().project.tracks[0].clips.length === 1))); t.check('no complaints', !t.errors.length, t.errors);
  }, { open: { editor: false } }),
  async openAndOrder(t) {
    await fill(t, [['Alpha', 'astro.png'], ['Beta', 'pic.jpg'], ['Gamma', 'astro.png']]);
    t.check('the last project first', (await names(t)).join() === 'Gamma,Beta,Alpha', await names(t)); t.check('each with its picture', await until(t, () => t.ev(() => document.querySelectorAll('.row .cover img').length === 3), 60));
    t.check('says how long and when', /^0:0\d · Today, /.test(await text(t, '.row small')), await text(t, '.row small')); t.check('nothing sticks out at the side', await t.ev(() => document.querySelector('.home').scrollWidth <= innerWidth)); if (t.d.touch) t.check('large enough for a finger', !(await small(t)).length, await small(t));
    await t.ui.press(/^More$/); await sleep(200); await t.ui.press(/^Order projects by/); await sleep(300); await t.ui.press(/^More$/); await sleep(200); await t.ui.press(/^Order projects by/); await sleep(300); t.check('ordered by name', (await names(t)).join() === 'Alpha,Beta,Gamma', await names(t)); for (let i = 0; i < 3; i++) { await t.ui.press(/^More$/); await sleep(150); await t.ui.press(/^Order projects by/); await sleep(200); }
    if (t.d.touch) { await t.page.setViewport({ width: 390, height: 330, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await sleep(300); await t.ev(() => { document.querySelector('.rows').style.minHeight = '1200px'; document.querySelector('.home').scrollTo(0, 700); }); await sleep(500); const r = await t.ev(() => { const h = document.querySelector('.shelf-top').getBoundingClientRect(), p = document.querySelector('.shelf-plus').getBoundingClientRect(); return { top: h.top, plus: p.width, under: document.elementFromPoint(p.left + 20, p.top + 20)?.closest('button')?.className }; }); t.check('scrolled down, the line above the list stays, with a plus', Math.abs(r.top) < 1 && r.plus >= 44 && r.under === 'shelf-plus', r); await t.ev(() => { document.querySelector('.rows').style.minHeight = ''; document.querySelector('.home').scrollTo(0, 0); }); await t.page.setViewport({ width: t.d.w, height: t.d.h, deviceScaleFactor: t.d.dpr, isMobile: true, hasTouch: true }); await sleep(400); }
    await t.ui.press(/^Open Alpha/); t.check('a tap opens it', await until(t, () => t.ev(() => epic.get().view === 'editor' && epic.get().project.name === 'Alpha')));
    t.check('no complaints', !t.errors.length, t.errors);
  },
  /** A project whose clips are gone says so on its row and shows what it was. */
  async lostClips(t) {
    await fill(t, [['Alpha', 'code.mp4'], ['Beta', 'pic.jpg']]); await sleep(3500); await t.ev(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('media'); for await (const n of d.keys()) await d.removeEntry(n); const D = await import('/src/ui/home/db.ts'); for (const k of await D.keys('blobs')) if (!k.startsWith('pic-')) await D.erase('blobs', k); for (const c of await D.readAll('cards')) await D.write('cards', c.id, { ...c, cover: null }); localStorage.clear(); });
    await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction('window.epic'); await t.ev(() => { epic.set({ view: 'home' }); }); t.check('both rows say it', await until(t, () => t.ev(() => [...document.querySelectorAll('.row small')].filter((x) => /1 clip missing/.test(x.innerText)).length === 2), 60), await text(t, '.rows')); t.check('and still have their pictures', await until(t, () => t.ev(() => document.querySelectorAll('.row .cover img').length === 2), 40));
  },
  // Each word leads to the real thing.
  async everyWay(t) {
    const pick = async (press, file) => { await choose(t, press, [file]); await until(t, () => t.ev(() => epic.get().view === 'editor' && epic.get().project.tracks.some((k) => k.clips.length))); await sleep(700); };
    const home = async () => { await t.ev(() => epic.set({ view: 'home', sheet: null, sel: [] })); await sleep(400); }, now = () => t.ev(() => { const s = epic.get(); return { panel: s.panel, sheet: s.sheet, inspect: s.inspect }; });
    await home(); await pick(() => t.ui.press(/^New video$/), 'code.mp4'); t.check('New video', (await t.ev(() => epic.get().view)) === 'editor'); await home();
    const tap = (name, inAll) => (inAll ? t.ev((n) => [...document.querySelectorAll('.tools-list button')].find((b) => b.innerText.trim() === n).click(), name) : t.ui.press(new RegExp(`^${name}$`)));
    const ways = [['Captions', 'captions'], ['Remove BG', 'cutout'], ['Effects', 'effects'], ['Filters', 'filters'], ['Text', 'text']], more = [...ways, ['Adjust colors', 'adjust'], ['Speed', 'speed'], ['Tracking', 'track'], ['Retouch', 'retouch'], ['Stabilize', 'steady'], ['Relight', 'relight'], ['Voiceover', 'audio'], ['3D text', 'space']];
    for (const [list, inAll] of [[ways, false], [more, true]]) {
      const open = async () => { if (inAll) { await t.ui.press(/^All tools$/); await sleep(300); } };
      for (const [name, look] of [['Match edit', () => text(t, '.ce')], ['Podcast', async () => (/Podcast/.test(await text(t, '[aria-modal=true]')) ? 'yes' : '')], ['Templates', async () => (/Templates/.test(await text(t, '[aria-modal=true]')) ? 'yes' : '')]]) { await open(); await tap(name, inAll); await sleep(500); t.check(`${name}${inAll ? ', under All tools' : ''}`, !!(await look())); await t.page.keyboard.press('Escape'); await sleep(300); }
      for (const [name, want] of list) { await open(); await pick(() => tap(name, inAll), 'code.mp4'); const s = await now(); t.check(`${name}${inAll ? ', under All tools' : ''}`, want === 'space' ? await t.ev(() => /3D text/.test(document.body.innerText)) : s.panel === want || s.inspect === want, s); await home(); }
    }
    await t.ui.press(/^All tools$/); await sleep(300); await pick(() => tap('Extract audio', true), 'talk.mp4'); const own = await t.ev(() => epic.get().project.tracks.flatMap((k) => k.clips).map((c) => [c.kind, !!c.muted])); t.check('Extract audio lays the sound under the video', own.some(([k]) => k === 'audio') && own.some(([k, m]) => k === 'video' && m), own); await home();
    await t.ui.press(/^All tools$/); await sleep(300); await pick(() => tap('AutoCut', true), 'code.mp4'); t.check('AutoCut opens Make a reel with the clips chosen', await t.ev(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Make the reel$/.test(x.textContent.trim())); return !!b && !b.disabled; })); await home();
    await t.ui.press(/^All tools$/); await sleep(300); await pick(() => tap('Frame capture', true), 'code.mp4'); t.check('Frame capture opens the export', await t.ev(() => epic.get().exportOpen)); await t.ev(() => epic.set({ exportOpen: false }));
    t.check('no complaints', !t.errors.length, t.errors);
  },
  /** One photo: the frame takes its shape, Export makes a picture, and the list tells photos from videos. */
  async editPhoto(t) {
    const home = async () => { await t.ev(() => epic.set({ view: 'home', sheet: null, sel: [], exportOpen: false })); await sleep(700); }, there = () => until(t, () => t.ev(() => epic.get().view === 'editor' && epic.get().project.tracks.some((k) => k.clips.length)));
    await home(); await choose(t, () => t.ui.press(/^New video$/), ['code.mp4']); await there(); await sleep(500); await home(); t.check('no choice of kinds with videos alone', !(await t.ev(() => !!document.querySelector('.shelf-kinds'))));
    await t.ui.press(/^All tools$/); await sleep(300); await choose(t, () => t.ev(() => [...document.querySelectorAll('.tools-list button')].find((b) => b.innerText.trim() === 'Edit photo').click()), ['pic.jpg']); await until(t, () => t.ev(() => !!epic.get().project.photo)); await sleep(700);
    const p = await t.ev(() => { const q = epic.get().project, a = q.assets.find((x) => x.kind === 'image'); return { w: q.width, h: q.height, a: [a.width, a.height], sel: epic.get().sel.length }; }); t.check('the frame has the shape of the photo', Math.abs(p.w / p.h - p.a[0] / p.a[1]) < 0.01 && Math.max(p.w, p.h) <= 1920, p);
    if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}/${t.d.w}-photo.png` });
    await t.ev(() => epic.set({ exportOpen: true })); await sleep(900); t.check('Export says Photo', await t.ev(() => [...document.querySelectorAll('.xport [aria-checked=true],.xport [aria-pressed=true],.xport .on')].some((b) => b.textContent.trim() === 'Photo')), await text(t, '.xport'));
    if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}/${t.d.w}-photo-x.png` });
    await t.ev(() => [...document.querySelectorAll('button')].filter((b) => b.offsetParent && /^(Make the picture|Export)$/.test(b.textContent.trim())).at(-1).click()); await until(t, () => t.ev(() => !!document.querySelector('.xport.is-done img')?.naturalWidth)); const out = await t.ev(() => { const i = document.querySelector('.xport.is-done img'); return { w: i.naturalWidth, h: i.naturalHeight, name: document.querySelector('.xname').textContent }; });
    t.check('a picture in its own shape and at least its own size', /\.png$/.test(out.name) && Math.abs(out.w / out.h - p.a[0] / p.a[1]) < 0.01 && Math.min(out.w, out.h) >= Math.min(...p.a, 2160) * 0.99, { out, p });
    await home(); await until(t, () => t.ev(() => !!document.querySelector('.shelf-kinds'))); const n = () => t.ev(() => document.querySelectorAll('.rows .row').length), only = (w) => t.ev((w) => [...document.querySelectorAll('.shelf-kinds button')].find((b) => b.textContent === w).click(), w); const all = await n(); await only('Photos'); await sleep(200); const ph = await n(), says = await text(t, '.rows'); await only('Videos'); await sleep(200); const vi = await n(); await only('All');
    t.check('All, Videos and Photos', all === ph + vi && ph === 1 && vi >= 1 && /^\s*[^\n]*\n*\s*Photo · /.test(says), { all, ph, vi, says }); if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}/${t.d.w}-photo-home.png` });
    t.check('no complaints', !t.errors.length, t.errors);
  },
  /** The phone's own camera, from Home and from the page for choosing clips. */
  async camera(t) {
    if (!t.d.touch) return skip('a computer has no camera button'); await t.ev(() => { epic.set({ view: 'home', sheet: null, sel: [] }); window.__cap = []; const f = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type === 'file') window.__cap.push([this.capture, this.accept, this.multiple]); return f.call(this); }; }); await sleep(400);
    const shot = async (press, file) => { const c = t.page.waitForFileChooser({ timeout: 20000 }); c.catch(() => {}); await press(); await (await c).accept([path.join(MEDIA, file)]); };
    await t.ui.press(/^All tools$/); await sleep(300); await shot(() => t.ev(() => [...document.querySelectorAll('.tools-list button')].find((b) => b.innerText.trim() === 'Camera').click()), 'code.mp4'); await until(t, () => t.ev(() => !!document.querySelector('.pk-strip button')));
    t.check('asks for the camera, one video', JSON.stringify((await t.ev(() => window.__cap))[0]) === '["environment","video/*",false]', await t.ev(() => window.__cap)); await shot(() => t.ui.press(/^Camera$/), 'code.mp4'); await until(t, () => t.ev(() => document.querySelectorAll('.pk-strip button').length === 2));
    if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}/${t.d.w}-camera.png` });
    await t.ev(() => document.querySelector('.pk-go .pk-add').click()); await until(t, () => t.ev(() => epic.get().view === 'editor' && epic.get().project.tracks.flatMap((k) => k.clips).length >= 2)); t.check('both takes start a project', true); t.check('no complaints', !t.errors.length, t.errors);
  },
  async deleteAndUndo(t) {
    await fill(t, [['Alpha', 'astro.png'], ['Beta', 'pic.jpg'], ['Gamma', 'pic.jpg']]); t.check('the last edited first', (await names(t)).join() === 'Gamma,Beta,Alpha', await names(t)); const before = await kept(t);
    await t.ui.press(/^Actions for Gamma$/); await sleep(200); await t.ui.press(/^Select$/); await sleep(200); await t.ui.press(/^Choose Gamma$/); await sleep(200); await t.ui.press(/^Choose Alpha$/); await t.ui.press(/^Choose Beta$/); await sleep(200); t.check('counts what is chosen', /^2 selected/.test(await text(t, '.shelf-top .count')));
    if (t.d.touch) t.check('large enough for a finger', !(await small(t)).length, await small(t));
    await t.ui.press(/^Delete$/); await sleep(500); t.check('gone from the list', (await names(t)).join() === 'Gamma', await names(t));
    t.check('and it says so', await t.ev(() => /Deleted 2 projects/.test(document.body.textContent))); await t.ui.press(/^Undo$/); await sleep(500); t.check('Undo brings them back', (await names(t)).length === 3, await names(t));
    await t.ev(async () => { const S = await import('/src/ui/home/storage.ts'); await S.deleteProject(S.getShelf().cards.find((c) => c.name === 'Alpha').id); }); await sleep(10000); t.check('its files stay for 30 days', JSON.stringify(await kept(t)) === JSON.stringify(before), { before, after: await kept(t) });
    await t.ui.press(/^Recently deleted/); await sleep(400); t.check('stands under Recently deleted', (await names(t)).join() === 'Alpha' && /30 days left/.test(await text(t, '.rows')) && /They take/.test(await text(t, '.shelf-say')), await text(t, '.shelf'));
    await t.ui.press(/^Alpha, deleted/); await sleep(300); await t.ui.press(/^Bring back$/); await sleep(500); t.check('comes back', (await names(t)).includes('Alpha') && /Projects/.test(await text(t, '.shelf-top')), await names(t));
    await t.ev(async () => { const S = await import('/src/ui/home/storage.ts'); await S.deleteProject(S.getShelf().cards.find((c) => c.name === 'Alpha').id); epic.set({ toasts: [] }); }); await sleep(300); await t.ui.press(/^Recently deleted/); await sleep(400);
    await t.ui.press(/^Select or delete/); await sleep(200); await t.ui.press(/^Delete all for good$/); await sleep(300); t.check('asks before what cannot be taken back', /cannot be taken back/.test(await text(t, '.ask'))); await t.ui.press(/^Delete for good$/);
    t.check('then its place is free', await until(t, async () => { const k = await kept(t); return k.projects === before.projects - 1 && k.cards === before.cards - 1 && k.files === before.files - 1; }), { before, after: await kept(t) }); t.check('no complaints', !t.errors.length, t.errors);
  },
  async holdAndRename(t) {
    await fill(t, [['Alpha', 'astro.png'], ['Beta', 'pic.jpg']]);  await sleep(600); // the rows are in their place
    const at = await t.ev(() => { const r = document.querySelector('.row-open').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    if (t.d.touch) { const s = await t.page.touchscreen.touchStart(...at); await sleep(1100); await (s?.end?.() ?? t.page.touchscreen.touchEnd()); } else { await t.page.mouse.move(...at); await t.page.mouse.down(); await sleep(650); await t.page.mouse.up(); } await sleep(300);
    t.check('holding a project chooses it', /^1 selected/.test(await text(t, '.shelf-top .count')) && (await t.ev(() => epic.get().view)) === 'home', await text(t, '.shelf-top'));
    await t.ui.press(/^Rename$/); await sleep(300); await t.page.keyboard.type('Holiday'); await t.page.keyboard.press('Enter'); await sleep(500); t.check('has its new name', (await names(t)).join() === 'Holiday,Alpha', await names(t));
    await t.ui.press(/^Search projects$/); await sleep(300); await t.page.keyboard.type('alp'); await sleep(300); t.check('search finds by name', (await names(t)).join() === 'Alpha', await names(t)); await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape'); await sleep(300); t.check('Escape closes the search', (await names(t)).length === 2 && !(await t.ev(() => !!document.querySelector('.shelf-find'))));
  },
  // What was deleted long ago goes by itself at a later start; what was deleted lately does not.
  async after30Days(t) {
    await fill(t, [['Old', 'astro.png'], ['Lately', 'pic.jpg'], ['Stays', 'pic.jpg']]);
    await t.ev(async () => { const D = await import('/src/ui/home/db.ts'); for (const c of await D.readAll('cards')) if (c.name !== 'Stays') await D.write('cards', c.id, { ...c, deleted: Date.now() - (c.name === 'Old' ? 31 : 29) * 864e5 }); });
    await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction('window.epic'); await t.ev(() => !!T); t.check('goes after 30 days', await until(t, async () => (await kept(t)).cards === 2), await kept(t)); await t.ev(() => epic.set({ view: 'home' })); await sleep(300); t.check('the other one is there', (await names(t)).join() === 'Stays', await names(t)); t.check('the late one can still be brought back', /Recently deleted\s*1/.test(await text(t, '.shelf-gone')), await text(t, '.shelf-gone'));
  },
  /** Dec 26, a real iPhone: home said "1 clip missing" although the project opened with its clip. A file that is still being copied, or that the phone will not hand out for a moment, is not missing. */
  async notMissing(t) {
    const [a] = await imp(t, 'hd.mp4'); await t.ev((x) => { epic.addAssets([x], undefined, 0); epic.set({ view: 'home' }); }, a); await sleep(2500);
    const rows = () => t.ev(() => [...document.querySelectorAll('.row-text')].map((r) => r.textContent).join(' | '));
    await t.ev(() => { const F = FileSystemFileHandle.prototype, D = FileSystemDirectoryHandle.prototype; globalThis.__F = [F.getFile, D.getFileHandle]; F.getFile = async () => { throw new DOMException('busy', 'UnknownError'); }; D.getFileHandle = async () => { throw new DOMException('busy', 'UnknownError'); }; void epic.createProject('9:16').then(() => { globalThis.__made = 1; epic.set({ view: 'home' }); }); }); await sleep(4500); t.check('a new project opens although the files are refused', await t.ev(() => globalThis.__made === 1));
    t.check('refused for a moment is not called missing', !/missing/.test(await rows()), await rows()); await t.ev(() => { [FileSystemFileHandle.prototype.getFile, FileSystemDirectoryHandle.prototype.getFileHandle] = globalThis.__F; });
    await t.ev(() => { void epic.createProject('1:1').then(() => epic.set({ view: 'home' })); }); await sleep(2000); const names = (await rows()).match(/Project \d+/g) ?? []; t.check('no two projects get the same name', new Set(names).size === names.length, names);
  },
};
