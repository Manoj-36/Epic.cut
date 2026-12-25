// The list of projects: the last edited first, renaming, and deleting, which says so, can be taken back, and then frees its space.
import { sleep } from '../lib.mjs';
const names = (t) => t.ev(() => [...document.querySelectorAll('.cards .card-foot strong')].map((x) => x.textContent));
const kept = (t) => t.ev(async () => { const D = await import('/src/ui/home/db.ts'); return { projects: (await D.keys('projects')).length, cards: (await D.keys('cards')).length, files: (await D.keys('files')).length }; });
const fill = async (t, list) => {
  await t.ev(async (list) => { const S = await import('/src/ui/home/storage.ts'); for (const [n, f] of list) { const p = await S.createProject('9:16', [await T.file(f)]); await S.renameProject(p.id, n); } await S.flush(); epic.set({ view: 'home', toasts: [] }); }, list); await sleep(700);
};
const act = async (t, on, re) => { await t.ui.press(on); await sleep(400); await t.ui.press(re); await sleep(400); };
const until = async (t, f, n = 200) => { for (let i = 0; i < n; i++) { if (await f()) return true; await sleep(100); } return false; };
export default {
  async deleteAndUndo(t) {
    await fill(t, [['Alpha', 'astro.png'], ['Beta', 'pic.jpg']]); t.check('the last edited first', (await names(t)).join() === 'Beta,Alpha', await names(t)); const before = await kept(t);
    await act(t, /^Actions for Alpha/, /^Delete$/); t.check('gone from the list', (await names(t)).join() === 'Beta', await names(t));
    t.check('and it says so', await t.ev(() => /Deleted "Alpha"/.test(document.body.textContent))); await t.ui.press(/^Undo$/); await sleep(400); t.check('Undo brings it back', (await names(t)).includes('Alpha'), await names(t));
    await sleep(9500); t.check('and it stays', (await names(t)).includes('Alpha'));
    await act(t, /^Actions for Alpha/, /^Delete$/); t.check('its place is free after a while', await until(t, async () => { const k = await kept(t); return k.projects === before.projects - 1 && k.cards === before.cards - 1 && k.files === before.files - 1; }), { before, after: await kept(t) });
    t.check('no complaints', !t.errors.length, t.errors);
  },
  // The page was closed while the message still stood, and what a trial version kept as deleted for longer.
  async closedInBetween(t) {
    await fill(t, [['Old', 'astro.png'], ['Stays', 'pic.jpg']]);
    await t.ev(async () => { const D = await import('/src/ui/home/db.ts'); for (const c of await D.readAll('cards')) if (c.name === 'Old') await D.write('cards', c.id, { ...c, deleted: Date.now() - 6e4 }); });
    await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction('window.epic'); t.check('goes at the next start', await until(t, async () => (await kept(t)).cards === 1), await kept(t)); await t.ev(() => epic.set({ view: 'home' })); await sleep(300); t.check('the other one is there', (await names(t)).join() === 'Stays', await names(t));
  },
};
