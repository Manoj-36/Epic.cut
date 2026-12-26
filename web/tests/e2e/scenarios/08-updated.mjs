// Epic Cut is updated on the server while a page of it is still open: files that page was started with are gone.
// Needs the built page (EPIC_BUILT=1): the dev server has no such files and no service worker.
import { custom } from './31-cut-points.mjs';
import { exportTo, probeFile, skip, sleep } from '../lib.mjs';
import { imp } from '../build.mjs';
const until = async (t, f, ms, what) => { const t0 = Date.now(); while (!(await t.ev(f).catch((e) => { if (/context|navigat/i.test(e.message)) return false; throw e; }))) { if (Date.now() - t0 > ms) throw new Error(`waited too long for ${what}: ${(await t.ev(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 400)}`); await sleep(150); } };
const phone = (t) => t.d.w <= 860, built = () => { if (!process.env.EPIC_BUILT) skip('needs the built page'); };
const press = (t, re) => t.ev((q) => [...document.querySelectorAll('button')].find((b) => new RegExp(q).test(b.textContent.trim()) && b.offsetParent).click(), re);
/** A saved project with one clip, open in the editor. */
const make = async (t) => { const [a] = await imp(t, 'astro.png'); await t.ev((x) => { epic.addAssets([x], undefined, 0); }, a); await until(t, () => document.querySelector('.pstate .sr, .pstate')?.textContent === 'Saved on this device', 30000, 'the sign that it is saved'); await sleep(800); return t.ev(() => epic.get().project.id); };
const back = async (t) => { await t.page.waitForFunction(() => window.epic?.openProject, { timeout: 30000 }); await t.ev(() => epic.player.ready); await until(t, () => epic.get().view === 'editor' || !!document.querySelector('.row-open'), 30000, 'the app'); if (await t.ev(() => epic.get().view !== 'editor')) { await t.ev(() => document.querySelector('.row-open')?.click()); await sleep(1500); } await t.ev(() => !!T); };
/** Opens Cut out and points at the middle of the picture, as a person does when nothing was suggested. */
const cutout = async (t) => {
  await t.ev((p) => { epic.select(epic.get().project.tracks[0].clips[0].id); epic.set(p ? { sheet: 'i:cutout', inspect: 'cutout' } : { inspect: 'cutout' }); return T.flush(); }, phone(t)); await sleep(500); await custom(t);
  await until(t, () => /was updated while it was|could not be/.test(document.body.innerText) || (!!document.querySelector('.ct-stage') && !document.querySelector('.ct-busy')), 120000, 'the tool'); await sleep(500);
  if (await t.ev(() => !!document.querySelector('.ct-stage') && !document.querySelector('.ct-rim, .ct-stage [role=alert]'))) { const b = await t.ev(() => { const r = document.querySelector('.ct-stage').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * 0.55]; }); await t.ui.tap(...b); }
  await until(t, () => !!document.querySelector('.ct-rim') || /[1-9][0-9]*% of the picture is kept|was updated while it was|could not be/.test(document.body.innerText), 120000, 'the outline, or a word about it'); const s = await t.ev(() => document.body.innerText); return /was updated while it was/.test(s) ? 'updated' : /could not be/.test(s) ? 'failed' : 'works';
};
const whole = async (t, id) => { await until(t, () => epic.get().project.tracks[0].clips.length > 0, 20000, 'the project'); await sleep(800); const r = await t.ev(() => ({ id: epic.get().project.id, clips: epic.get().project.tracks[0].clips.length, have: epic.get().project.assets.every((a) => epic.player.blobs.has(a.id)), gone: !!document.querySelector('.st-gone') })); t.check('one press brings the project back whole', r.id === id && r.clips === 1 && r.have && !r.gone, r); };
const DROP = async () => { for (const x of (await navigator.serviceWorker?.getRegistrations?.()) ?? []) await x.unregister(); for (const x of await caches.keys().catch(() => [])) await caches.delete(x); };
/** The page runs without a copy of the app on the device, as inside a page of claude.ai, and the server has a new version. */
const bare = async (t) => { const id = await make(t); await t.ev(DROP); await t.page.reload({ waitUntil: 'load' }); await back(t); await sleep(1500); await t.ev(DROP); t.front.block = /\/assets\//; return id; };

export default {
  /** With a copy of the app on the device: only what was never used before is missing there, and it is gone from the server. */
  async withItsOwnCopy(t) {
    built(); await t.page.waitForFunction(() => navigator.serviceWorker.controller, { timeout: 30000 }); await sleep(1500); const id = await make(t), sw = await (await fetch(`${t.front.url}sw.js`)).text(), next = sw.replace(/const VERSION = '[^']*'/, "const VERSION = 'next'"); if (next === sw) throw new Error('the service worker says its version in another way now');
    t.front.fake['/sw.js'] = Buffer.from(next); t.front.block = /\/assets\/(ort-|worker-|[^/]*\.worker-|[^/]*\.wasm)/; const said = await cutout(t); t.measure('the first use of Cut out', said); t.check('it works from its own copy, or says that it was updated: it never says that the outline failed', said !== 'failed', said); if (said === 'works') return;
    t.front.block = undefined; await press(t, '^Open again$'); await sleep(2500); await back(t); t.measure('versions kept', await t.ev(async () => (await caches.keys()).filter((k) => k.startsWith('epic-cut-')))); t.check('the new version is open, not the old one once more', await t.ev(async () => (await caches.keys()).includes('epic-cut-next') && !(await navigator.serviceWorker.getRegistration()).waiting)); await whole(t, id); t.check('and now Cut out works', (await cutout(t)) === 'works');
  },
  async withoutACopy(t) {
    built(); const id = await bare(t), said = await cutout(t); t.check('it says that it was updated, not that the outline failed', said === 'updated', said);
    t.front.block = undefined; await press(t, '^Open again$'); await sleep(2000); await back(t); await whole(t, id); t.check('and now Cut out works', (await cutout(t)) === 'works');
  },
  /** The export runs in an engine of its own, which is a file too. */
  async exporting(t) {
    built(); await bare(t); const e = await exportTo(t, null, { height: 360, fps: 30, format: 'mp4', codec: 'avc', quality: 0.5 }, 'updated.mp4').catch((x) => ({ error: String(x?.message ?? x) })); t.measure('what happened', e.error ?? `${probeFile(e.file).streams.map((x) => x.codec_name)}`); if (!e.error) return;
    await t.ev((p) => { void p; epic.set({ exportOpen: true }); }, phone(t)); await sleep(1200); await t.ev(() => [...document.querySelectorAll('.xport button, [role=dialog] button')].find((b) => /^Export/.test(b.textContent.trim()) && !b.disabled)?.click()); await until(t, () => !!document.querySelector('.xerr') || /was updated while it was/.test(document.body.innerText), 30000, 'word that it failed');
    const s = await t.ev(() => [document.querySelector('.xerr')?.textContent ?? '', [...document.querySelectorAll('button')].some((b) => /^Open again$/.test(b.textContent.trim()))]); t.check('it says that Epic Cut was updated, and offers to open it again', /was updated while it was/.test(s[0]) && s[1], s);
  },
};
