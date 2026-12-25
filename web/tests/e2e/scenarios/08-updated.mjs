// Epic Cut is updated on the server while a page of it is still open: the files that page was started with are gone.
// Needs the built page (EPIC_BUILT=1): the dev server has no such files and no service worker.
import { custom } from './31-cut-points.mjs';
import { exportTo, probeFile, skip, sleep } from '../lib.mjs';
import { imp } from '../build.mjs';
const until = async (t, f, ms, what) => { const t0 = Date.now(); while (!(await t.ev(f))) { if (Date.now() - t0 > ms) throw new Error(`waited too long for ${what}: ${await t.ev(() => document.body.innerText.slice(0, 300))}`); await sleep(150); } };
const phone = (t) => t.d.w <= 860, built = () => { if (!process.env.EPIC_BUILT) skip('needs the built page'); };
const ready = (t) => t.page.waitForFunction(() => window.epic?.openProject, { timeout: 30000 }).then(() => t.ev(() => epic.player.ready));
/** A saved project with one clip, open in the editor. */
const make = async (t) => { const [a] = await imp(t, 'track-thing.mp4'); await t.ev((x) => { epic.addAssets([x], undefined, 0); }, a); await until(t, () => document.querySelector('.pstate .sr, .pstate')?.textContent === 'Saved on this device', 30000, 'the sign that it is saved'); await sleep(800); return t.ev(() => epic.get().project.id); };
const back = async (t) => { await ready(t); await until(t, () => epic.get().view === 'editor' || !!document.querySelector('.row-open'), 30000, 'the app'); if (await t.ev(() => epic.get().view !== 'editor')) { await t.ev(() => document.querySelector('.row-open').click()); await sleep(1500); } };
const cutout = async (t) => { await t.ev((p) => { epic.select(epic.get().project.tracks[0].clips[0].id); epic.set(p ? { sheet: 'i:cutout', inspect: 'cutout' } : { inspect: 'cutout' }); return T.flush(); }, phone(t)); await sleep(500); await custom(t); };
const DROP = async () => { for (const x of (await navigator.serviceWorker?.getRegistrations?.()) ?? []) await x.unregister(); for (const x of await caches.keys().catch(() => [])) await caches.delete(x); };

export default {
  /** The app keeps a copy of itself on the device, so an open page goes on as if nothing had happened. */
  async withItsOwnCopy(t) {
    built(); await t.page.waitForFunction(() => navigator.serviceWorker.controller, { timeout: 30000 }); await sleep(1500); await make(t); t.front.block = /\/assets\//; t.front.log.length = 0;
    await cutout(t); await until(t, () => /was updated while it was|could not be/.test(document.body.innerText) || (!!document.querySelector('.ct-stage') && !document.querySelector('.ct-busy') && !!document.querySelector('.ct-rim, .ct-say, .ct-dot')), 120000, 'the tool'); const s = await t.ev(() => document.body.innerText); t.measure('asked the server for', [...new Set(t.front.log)].slice(0, 12));
    t.measure('what happened', /was updated while it was/.test(s) ? 'it says that it was updated' : /could not be/.test(s) ? 'it failed' : 'it goes on'); t.check('it goes on, or says what is the matter', !/could not be/.test(s), s.slice(0, 500));
    await t.page.reload({ waitUntil: 'load' }); await back(t); t.check('the page opens again from its own copy, with the project', await t.ev(() => epic.get().project.tracks[0].clips.length === 1 && !document.querySelector('.st-gone')));
  },
  /** No copy on the device, as inside a page of claude.ai: the next tool finds nothing. It says so, and one press brings everything back. */
  async withoutACopy(t) {
    built(); const id = await make(t); await t.ev(DROP); await t.page.reload({ waitUntil: 'load' }); await back(t); await sleep(1500); await t.ev(DROP); t.front.block = /\/assets\//; await cutout(t);
    await until(t, () => /was updated while it was|could not be worked/.test(document.body.innerText), 60000, 'a word about the update'); const s = await t.ev(() => ({ all: document.body.innerText, again: [...document.querySelectorAll('button')].filter((b) => /^Open again$/.test(b.textContent.trim())).length })); t.check('it says that it was updated, not that the outline failed', /was updated while it was/.test(s.all) && !/could not be worked/.test(s.all) && s.again > 0, s.all.slice(0, 400));
    t.front.block = undefined; await t.ui.press(/^Open again$/); await sleep(1500); await back(t); await until(t, () => epic.get().project.tracks[0].clips.length > 0, 20000, 'the project'); await sleep(800);
    const r = await t.ev(() => ({ id: epic.get().project.id, clips: epic.get().project.tracks[0].clips.length, have: epic.get().project.assets.every((a) => epic.player.blobs.has(a.id)), gone: !!document.querySelector('.st-gone') })); t.check('one press brings the project back whole', r.id === id && r.clips === 1 && r.have && !r.gone, r);
    await cutout(t); await until(t, () => /could not be/.test(document.body.innerText) || (!!document.querySelector('.ct-stage') && !document.querySelector('.ct-busy') && !!document.querySelector('.ct-rim, .ct-say, .ct-dot')), 120000, 'the tool'); t.check('and now Cut out starts', !(await t.ev(() => /could not be|was updated while it was/.test(document.body.innerText))));
  },
  /** Export must not depend on anything that is no longer there. */
  async exporting(t) {
    built(); await make(t); await t.ev(DROP); await t.page.reload({ waitUntil: 'load' }); await back(t); await sleep(1500); await t.ev(DROP); t.front.block = /\/assets\//;
    const e = await exportTo(t, null, { height: 360, fps: 30, format: 'mp4', codec: 'avc', quality: 0.5 }, 'updated.mp4').catch((x) => ({ error: String(x?.message ?? x) })); const s = await t.ev(() => T.toasts().join(' ')); t.measure('what happened', e.error ?? `${probeFile(e.file).streams.map((x) => x.codec_name)}`); t.measure('said', s); t.check('it exports, or says that Epic Cut was updated', !e.error || /updated while it was/.test(`${s} ${e.error}`), [e.error, s]);
  },
};
