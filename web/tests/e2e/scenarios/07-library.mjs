// The list of projects: search, order, choosing several, the Trash and its 30 days, and deleting for good only after a question.
import { sleep } from '../lib.mjs';
const cards = (t) => t.ev(async () => (await import('/src/ui/home/storage.ts')).getShelf().cards.map((c) => [c.name, !!c.deleted]));
const rows = (t) => t.ev(() => [...document.querySelectorAll('.rows .row-text strong')].map((x) => x.textContent));
const fill = async (t, names) => {
  await t.ev(async (names) => { const S = await import('/src/ui/home/storage.ts'); for (const n of names) { const p = await S.createProject('9:16', [await T.file('astro.png')]); await S.renameProject(p.id, n); } epic.set({ view: 'home', toasts: [] }); }, names);
  await sleep(600); if (t.d.touch) await t.ui.press(/^Library$/); await sleep(300);
};
/** Opens a list of actions and waits until it stands still. */
const open = async (t, re) => { await t.ui.press(re); await sleep(400); };
const forget = (t) => t.ev(() => epic.set({ toasts: [] }));
const until = async (t, f, ...a) => { for (let i = 0; i < 60; i++) { if (await t.ev(f, ...a)) return true; await sleep(100); } return false; };
export default {
  async trashAndBack(t) {
    await fill(t, ['Alpha', 'Beta', 'Gamma']); t.check('three rows, the last edited on top', (await rows(t)).join() === 'Gamma,Beta,Alpha', await rows(t));
    await open(t, /^Actions for Beta/); await t.ui.press(/^Delete$/); await sleep(300); await forget(t); t.check('gone from the list', (await rows(t)).join() === 'Gamma,Alpha', await rows(t));
    await t.ui.press(/^Trash$/); await sleep(200); t.check('is in the Trash', (await rows(t)).join() === 'Beta'); t.check('says how long', await t.ev(() => /30 days left/.test(document.querySelector('.rows').textContent)));
    await open(t, /^Actions for Beta/); await t.ui.press(/^Bring back$/); await sleep(300); t.check('comes back', !(await cards(t)).some((c) => c[1]), await cards(t));
    await t.ui.press(/^Projects$/); await open(t, /^Actions for Alpha/); await t.ui.press(/^Delete$/); await sleep(300); await forget(t); await t.ui.press(/^Trash$/); await open(t, /^Actions for Alpha/); await t.ui.press(/^Delete for good$/);
    t.check('asks first', await t.ev(() => !!document.querySelector('[role=alertdialog]')) && (await cards(t)).length === 3); await t.ui.press(/^Keep$/); t.check('Keep keeps it', (await cards(t)).length === 3);
    await open(t, /^Actions for Alpha/); await t.ui.press(/^Delete for good$/); await t.ev(() => document.querySelector('.ask .btn.danger').click()); await sleep(600); t.check('then it goes for good', (await cards(t)).map((c) => c[0]).sort().join() === 'Beta,Gamma', await cards(t));
    t.check('no complaints', !t.errors.length, t.errors);
  },
  async findOrderChoose(t) {
    await fill(t, ['Beach', 'Market', 'Bus ride']);
    await open(t, /^Order$/); await t.ui.press(/^Name$/); await sleep(200); t.check('by name', (await rows(t)).join() === 'Beach,Bus ride,Market', await rows(t));
    await t.ui.press(/^Search projects$/); await t.page.keyboard.type('bus'); await sleep(200); t.check('finds by name', (await rows(t)).join() === 'Bus ride', await rows(t)); await t.ui.press(/^Search projects$/);
    await t.ui.press(/^Podcast$/); t.check('a kind without any says so', await t.ev(() => /No podcasts yet/.test(document.querySelector('.shelf').textContent))); await t.ui.press(/^All$/);
    await t.ui.press(/^Select$/); await t.ui.press(/^Choose Beach/); await t.ui.press(/^Choose Market/); await t.ui.press(/^Delete$/); await sleep(500); t.check('two at once', (await cards(t)).filter((c) => c[1]).length === 2, await cards(t));
    await t.ui.press(/^Undo$/); await sleep(500); t.check('Undo brings both back', !(await cards(t)).some((c) => c[1]), await cards(t));
  },
  // Kept through a reload; what is older than 30 days goes by itself.
  async thirtyDays(t) {
    await fill(t, ['Old', 'Recent']); await t.ev(async () => {
      const S = await import('/src/ui/home/storage.ts'), D = await import('/src/ui/home/db.ts'); await S.flush(); for (const c of [...S.getShelf().cards]) await S.deleteProject(c.id, true);
      for (const c of await D.readAll('cards')) await D.write('cards', c.id, { ...c, deleted: Date.now() - (c.name === 'Old' ? 31 : 29) * 864e5 });
    });
    await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction('window.epic'); const gone = await until(t, async () => (await import('/src/ui/home/storage.ts')).getShelf().cards.length === 1);
    await sleep(300); const l = await cards(t); t.check('only the older one went', l.length === 1 && l[0][0] === 'Recent' && l[0][1], { gone, l });
  },
};
