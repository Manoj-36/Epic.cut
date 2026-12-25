// The first screen and the projects: carry on, swipe, every way to begin; choosing, renaming, deleting, which can be taken
// back at once or for 30 days, and gives the space back only when a project is deleted for good.
import path from 'node:path';
import { MEDIA, sleep } from '../lib.mjs';
const names = (t) => t.ev(() => [...document.querySelectorAll('.cards .card-foot strong')].map((x) => x.textContent));
const kept = (t) => t.ev(async () => { const D = await import('/src/ui/home/db.ts'); return { projects: (await D.keys('projects')).length, cards: (await D.keys('cards')).length, files: (await D.keys('files')).length }; });
const fill = async (t, list) => {
  await t.ev(async (list) => { const S = await import('/src/ui/home/storage.ts'); for (const [n, f] of list) { const p = await S.createProject('9:16', [await T.file(f)]); await S.renameProject(p.id, n); epic.set({ view: 'home' }); for (let i = 0; i < 60 && !S.getShelf().cards.find((c) => c.id === p.id)?.cover; i++) await new Promise((r) => setTimeout(r, 50)); } await S.flush(); epic.set({ view: 'home', toasts: [] }); }, list); await sleep(700);
};
const until = async (t, f, n = 200) => { for (let i = 0; i < n; i++) { if (await f()) return true; await sleep(100); } return false; };
const text = (t, q) => t.ev((q) => document.querySelector(q)?.innerText ?? '', q), projects = async (t) => { await t.ui.press(/^Projects$/); await sleep(400); };
const small = (t) => t.ev(() => [...document.querySelectorAll('.home button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 40); }).map((b) => b.getAttribute('aria-label') || b.innerText));
export default {
  firstStart: Object.assign(async (t) => {
    t.check('invites to a first video', /Your first video/.test(await text(t, '.hero')) && /They stay on this/.test(await text(t, '.hero')), await text(t, '.hero'));
    t.check('nothing sticks out at the side', await t.ev(() => document.querySelector('.home').scrollWidth <= innerWidth)); if (t.d.touch) t.check('large enough for a finger', !(await small(t)).length, await small(t));
    const [c] = await Promise.all([t.page.waitForFileChooser({ timeout: 20000 }), t.ui.press(/^Choose clips$/)]); await c.accept([path.join(MEDIA, 'astro.png')]);
    t.check('the clips open in the editor', await until(t, () => t.ev(() => epic.get().view === 'editor' && epic.get().project.tracks[0].clips.length === 1))); t.check('no complaints', !t.errors.length, t.errors);
  }, { open: { editor: false } }),
  async carryOn(t) {
    await fill(t, [['Alpha', 'astro.png'], ['Beta', 'pic.jpg'], ['Gamma', 'astro.png']]); const on = () => text(t, '.hero-names .on');
    t.check('the last project first', (await on()) === 'Gamma', await on()); t.check('with its picture', await t.ev(() => !!document.querySelector('.hero-pic img')?.src));
    t.check('says when', /edited just now/.test(await text(t, '.hero-facts')), await text(t, '.hero-facts'));
    await t.ev(() => { const r = document.querySelector('.hero-row'); r.scrollTo({ left: r.clientWidth, behavior: 'instant' }); }); await sleep(400); t.check('a swipe shows the one before', (await on()) === 'Beta', await on());
    const x = await t.ev(() => Math.round(document.querySelector('.hero-names .on').getBoundingClientRect().left - document.querySelector('.hero-go').getBoundingClientRect().left)); t.check('its name stands where the first stood', Math.abs(x) < 2, x);
    await t.ui.press(/^Show Alpha$/); await sleep(900); t.check('a tap on the next name goes there', (await on()) === 'Alpha', await on());
    await t.ui.press(/^Carry on/); t.check('Carry on opens the one shown', await until(t, () => t.ev(() => epic.get().view === 'editor' && epic.get().project.name === 'Alpha')));
    t.check('no complaints', !t.errors.length, t.errors);
  },
  // Each word leads to the real thing.
  async everyWay(t) {
    const pick = async (press, file) => { const [c] = await Promise.all([t.page.waitForFileChooser({ timeout: 20000 }), press()]); await c.accept([path.join(MEDIA, file)]); await until(t, () => t.ev(() => epic.get().view === 'editor' && epic.get().project.tracks.some((k) => k.clips.length))); await sleep(700); };
    const home = async () => { await t.ev(() => epic.set({ view: 'home', sheet: null, sel: [] })); await sleep(400); }, now = () => t.ev(() => { const s = epic.get(); return { panel: s.panel, sheet: s.sheet, inspect: s.inspect }; });
    await home(); await pick(() => t.ui.press(/^Edit clips$/), 'code.mp4'); t.check('Edit clips', (await t.ev(() => epic.get().view)) === 'editor'); await home();
    await t.ui.press(/^Copy the edit of a reel$/); await sleep(500); t.check('Copy the edit of a reel', !!(await text(t, '.ce'))); await t.page.keyboard.press('Escape'); await sleep(300);
    await t.ui.press(/^Edit a podcast$/); await sleep(500); t.check('Edit a podcast', /Podcast/.test(await text(t, '[aria-modal=true]'))); await t.page.keyboard.press('Escape'); await sleep(300);
    await t.ui.press(/^Templates$/); await sleep(500); t.check('Templates', /Templates/.test(await text(t, '[aria-modal=true]'))); await t.page.keyboard.press('Escape'); await sleep(300);
    await pick(() => t.ui.press(/^Add captions$/), 'code.mp4'); t.check('Add captions', (await now()).panel === 'captions', await now()); await home();
    for (const [name, want] of [['Remove background', 'cutout'], ['Effects', 'effects'], ['Filters', 'filters'], ['Text', 'text'], ['Adjust colours', 'adjust'], ['Speed', 'speed'], ['Follow something', 'track'], ['3D space', 'space']]) {
      await t.ui.press(/^All tools$/); await sleep(300); await pick(() => t.ui.press(new RegExp(`^${name}$`)), 'code.mp4');
      const s = await now(); t.check(name, want === 'space' ? await t.ev(() => /3D space/.test(document.body.innerText)) : s.panel === want || s.inspect === want, s); await home();
    }
    t.check('no complaints', !t.errors.length, t.errors);
  },
  async deleteAndUndo(t) {
    await fill(t, [['Alpha', 'astro.png'], ['Beta', 'pic.jpg'], ['Gamma', 'pic.jpg']]); await projects(t); t.check('the last edited first, under Today', (await names(t)).join() === 'Gamma,Beta,Alpha' && /Today/.test(await text(t, '.shelf-in')), await names(t)); const before = await kept(t);
    await t.ui.press(/^Select, order/); await sleep(200); await t.ui.press(/^Select$/); await sleep(200); await t.ui.press(/^Choose Alpha$/); await t.ui.press(/^Choose Beta$/); await sleep(200); t.check('counts what is chosen', /^2 selected/.test(await text(t, '.shelf-top .count')));
    if (t.d.touch) t.check('large enough for a finger', !(await small(t)).length, await small(t));
    await t.ui.press(/^Delete$/); await sleep(500); t.check('gone from the list', (await names(t)).join() === 'Gamma', await names(t));
    t.check('and it says so', await t.ev(() => /Deleted 2 projects/.test(document.body.textContent))); await t.ui.press(/^Undo$/); await sleep(500); t.check('Undo brings them back', (await names(t)).length === 3, await names(t));
    await t.ev(async () => { const S = await import('/src/ui/home/storage.ts'); await S.deleteProject(S.getShelf().cards.find((c) => c.name === 'Alpha').id); }); await sleep(10000); t.check('its files stay for 30 days', JSON.stringify(await kept(t)) === JSON.stringify(before), { before, after: await kept(t) });
    await t.ui.press(/^Recently deleted/); await sleep(400); t.check('stands under Recently deleted', (await names(t)).join() === 'Alpha' && /30 days left/.test(await text(t, '.cards')) && /They take/.test(await text(t, '.shelf-say')), await text(t, '.shelf-in'));
    await t.ui.press(/^Alpha, deleted/); await sleep(300); await t.ui.press(/^Bring back$/); await sleep(500); t.check('comes back', (await names(t)).includes('Alpha') && /Projects/.test(await text(t, '.shelf-top')), await names(t));
    await t.ev(async () => { const S = await import('/src/ui/home/storage.ts'); await S.deleteProject(S.getShelf().cards.find((c) => c.name === 'Alpha').id); epic.set({ toasts: [] }); }); await sleep(300); await t.ui.press(/^Recently deleted/); await sleep(400);
    await t.ui.press(/^Select, order/); await sleep(200); await t.ui.press(/^Delete all for good$/); await sleep(300); t.check('asks before what cannot be taken back', /cannot be taken back/.test(await text(t, '.ask'))); await t.ui.press(/^Delete for good$/);
    t.check('then its place is free', await until(t, async () => { const k = await kept(t); return k.projects === before.projects - 1 && k.cards === before.cards - 1 && k.files === before.files - 1; }), { before, after: await kept(t) }); t.check('no complaints', !t.errors.length, t.errors);
  },
  async holdAndRename(t) {
    await fill(t, [['Alpha', 'astro.png'], ['Beta', 'pic.jpg']]); await projects(t);
    const at = await t.ev(() => { const r = document.querySelector('.card-open').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    if (t.d.touch) { const s = await t.page.touchscreen.touchStart(...at); await sleep(650); await (s?.end?.() ?? t.page.touchscreen.touchEnd()); } else { await t.page.mouse.move(...at); await t.page.mouse.down(); await sleep(650); await t.page.mouse.up(); } await sleep(300);
    t.check('holding a project chooses it', /^1 selected/.test(await text(t, '.shelf-top .count')) && (await t.ev(() => epic.get().view)) === 'home', await text(t, '.shelf-top'));
    await t.ui.press(/^Rename$/); await sleep(300); await t.page.keyboard.type('Holiday'); await t.page.keyboard.press('Enter'); await sleep(500); t.check('has its new name', (await names(t)).join() === 'Holiday,Alpha', await names(t));
    await t.ui.press(/^Search projects$/); await sleep(300); await t.page.keyboard.type('alp'); await sleep(300); t.check('search finds by name', (await names(t)).join() === 'Alpha', await names(t)); await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape'); await sleep(300); t.check('Escape goes back to the first screen', !!(await text(t, '.hero')));
  },
  // What was deleted long ago goes by itself at a later start; what was deleted lately does not.
  async after30Days(t) {
    await fill(t, [['Old', 'astro.png'], ['Lately', 'pic.jpg'], ['Stays', 'pic.jpg']]);
    await t.ev(async () => { const D = await import('/src/ui/home/db.ts'); for (const c of await D.readAll('cards')) if (c.name !== 'Stays') await D.write('cards', c.id, { ...c, deleted: Date.now() - (c.name === 'Old' ? 31 : 29) * 864e5 }); });
    await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction('window.epic'); t.check('goes after 30 days', await until(t, async () => (await kept(t)).cards === 2), await kept(t)); await t.ev(() => epic.set({ view: 'home' })); await sleep(300); await projects(t); t.check('the other one is there', (await names(t)).join() === 'Stays', await names(t)); t.check('the late one can still be brought back', /Recently deleted\s*1/.test(await text(t, '.shelf-gone')), await text(t, '.shelf-gone'));
  },
};
