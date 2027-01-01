import path from 'node:path';
import { imp, template } from '../build.mjs';
import { MEDIA, OUT, sleep } from '../lib.mjs';
import { mkdirSync } from 'node:fs';
/** Every name in every storage of the page, and how many bytes the private files take. */
const stored = (t) => t.ev(async () => {
  const out = { files: [], bytes: 0, caches: [], records: {}, local: Object.keys(localStorage).filter((k) => k !== 'epic.device').sort() };
  const walk = async (d, p) => { for await (const [n, h] of d.entries()) if (h.kind === 'directory') { if (n !== 'lists') await walk(h, `${p}${n}/`); /* the list of projects lies here a second time */ } else { const f = await h.getFile(); out.files.push(p + n); out.bytes += f.size; } };
  try { await walk(await navigator.storage.getDirectory(), ''); } catch { /* none here */ }
  for (const k of await caches.keys()) if (!k.startsWith('epic-cut-')) out.caches.push(k);
  for (const { name } of await indexedDB.databases()) { const db = await new Promise((r) => { const q = indexedDB.open(name); q.onsuccess = () => r(q.result); }); for (const s of db.objectStoreNames) out.records[`${name}/${s}`] = await new Promise((r) => { const q = db.transaction(s).objectStore(s).getAllKeys(); q.onsuccess = () => r(q.result.map(String).filter((k) => !/^open(ing)?-now$/.test(k))); /* which project is open, noted for the next visit */ }); db.close(); }
  return out;
});
const choose = async (t, press, file) => { const [c] = await Promise.all([t.page.waitForFileChooser({ timeout: 20000 }), press()]); await c.accept([path.join(MEDIA, file)]); };
const until = (t, f, ms = 170000, ...a) => t.page.waitForFunction(f, { timeout: ms, polling: 200 }, ...a);
mkdirSync(OUT, { recursive: true });
const shot = (t, n) => t.page.screenshot({ path: path.join(OUT, `tpl-${t.d.w}-${n}.png`) });
const settled = async (t) => { await sleep(1200); return stored(t); };

const fromHome = async (t) => {
  await until(t, () => /Templates/.test(document.body.textContent));
  const before = await settled(t); await shot(t, '1-home');
  await t.ui.press(/^Templates/); await sleep(400);
  await choose(t, () => t.ui.press(/^Choose a video/), 'reel.mp4');
  await until(t, () => !!document.querySelector('.fx-found, .fx-stopped')); await sleep(600);
  const said = await t.ev(() => document.querySelector('.fx-found, .fx-stopped').innerText); t.measure('found', said.split('\n').filter(Boolean).slice(0, 12)); await shot(t, '2-found');
  t.check('says what was found', /4 shots|3 shots/.test(said) && /2 panels/.test(said) && /1 picture on top/.test(said), said);
  t.check('nothing of the video is stored after the study', JSON.stringify(await settled(t)) === JSON.stringify(before), { before, now: await stored(t) });
  t.check('the project has no such file', (await t.ev(() => epic.get().project.assets.length)) === 0);
  return before;
};
const useIt = async (t) => { await t.ui.press(/^Use it now/); await until(t, () => window.epic.get().view === 'editor' && window.epic.get().project.tracks.some((k) => k.clips.some((c) => c.place))); await sleep(900); };

export default {
  fromHome: Object.assign(fromHome, { open: { editor: false } }),
  fill: Object.assign(async (t) => {
    await fromHome(t); await useIt(t); await shot(t, '3-places');
    const p = await t.ev(() => epic.get().project), rows = template.placesOf(p); t.measure('places', rows.map((r) => [r.n, +r.dur.toFixed(2), r.box]));
    t.check('six places', rows.length === 6, rows.length);
    const px = await t.ev(async (at) => { const o = []; for (const x of at) o.push((await T.look(x, 90, 160))); return o; }, [0.5, 2.2, 3.5]); t.check('open places are drawn', px.every((q) => q.sd > 3), px.map((q) => q.sd));
    const txt = JSON.stringify(p.template); t.check('the template holds numbers and names only', !/data:|blob:/.test(txt) && txt.length < 20000, txt.length);
    // Too few files, then the rest, then one place on its own.
    await choose(t, () => t.ui.press(/^Choose clips/), 'astro.png'); await until(t, () => epic.get().project.tracks.flatMap((k) => k.clips).some((c) => c.place && c.assetId)); await sleep(700);
    let r = template.placesOf(await t.ev(() => epic.get().project)); t.check('one file goes into the first place', r[0].assetId && r.slice(1).every((x) => !x.assetId), r);
    await t.ui.press(/^Repeat mine/); await sleep(400); r = template.placesOf(await t.ev(() => epic.get().project)); t.check('repeat fills the rest', r.every((x) => x.assetId), r); await shot(t, '4-filled');
    await t.ev(() => epic.act && document.querySelector('[aria-label^="Place 3"]').click()); await sleep(300);
    await choose(t, () => t.ui.press(/^From this device/), 'hd.mp4'); await until(t, () => { const c = epic.get().project.tracks.flatMap((k) => k.clips).find((x) => x.place?.n === 3); return c && epic.get().project.assets.find((a) => a.id === c.assetId)?.name === 'hd.mp4'; });
    const c = (await t.ev(() => epic.get().project)).tracks.flatMap((k) => k.clips).find((x) => x.place?.n === 3), a = (await t.ev(() => epic.get().project)).assets.find((x) => x.name === 'hd.mp4'), w = a.width * (1 - c.crop.l - c.crop.r), h = a.height * (1 - c.crop.t - c.crop.b);
    t.check('the file is cropped to the shape of its place', Math.abs(w / h - c.place.aspect) < 0.01, [w / h, c.place.aspect]); t.check('it keeps its time', Math.abs(c.dur - rows[2].dur) < 0.01, c.dur);
    await shot(t, '5-one'); t.check('no complaints', !(await t.ev(() => T.toasts())).some((x) => /could not|failed/i.test(x)), await t.ev(() => T.toasts()));
  }, { open: { editor: false } }),
  /** The file in a place: where it starts, which part of it shows, and its sound. The place keeps its length. */
  async adjust(t) {
    await imp(t, 'hd.mp4'); const tpl = { v: 1, id: 't', name: 'Two', ratio: '9:16', duration: 4, bpm: 0, filter: '', adjust: {}, clipCount: 2, slots: [1, 2].map(() => ({ dur: 2, trans: null, kf: {}, effect: '', effectAmount: 0.5, animLoop: '', flash: false })) };
    const p = await t.ev(() => epic.get().project); template.applyTemplate(p, template.readTemplate(JSON.stringify(tpl)), []); template.fillPlace(p, 1, p.assets[0]); await t.ev((q) => { epic.load(q); epic.set({ view: 'editor', panel: 'templates', sheet: 'templates' }); }, p); await sleep(700);
    await t.ev(() => document.querySelector('[aria-label^="Place 1"]').click()); await sleep(400);
    const clip = () => t.ev(() => epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.place?.n === 1)), slide = (name, v) => t.ev((n, x) => { const i = [...document.querySelectorAll('.fx-look input[type=range]')].find((q) => (q.getAttribute('aria-label') ?? q.closest('label,div')?.textContent ?? '').includes(n)); if (!i) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, x); i.dispatchEvent(new Event('input', { bubbles: true })); return true; }, name, v);
    const a = await clip(), before = await t.ev(() => T.look(0.5, 90, 160)); t.check('the start can be moved', await slide('Starts at', 3)); t.check('so can the framing', await slide('Left or right', 0)); await sleep(500);
    const b = await clip(); t.check('starts later, as long as before', Math.abs(b.in - 3) < 0.06 && Math.abs(b.dur - a.dur) < 1e-6, [b.in, b.dur]); t.check('shows the left end', b.crop.l < 0.001 && b.crop.r > 0.5, b.crop); t.check('the picture changed', JSON.stringify(await t.ev(() => T.look(0.5, 90, 160))) !== JSON.stringify(before));
    await t.ev(() => document.querySelector('.fx-look input[role=switch]').click()); await sleep(200); t.check('its sound is on', (await clip()).muted === false); await t.ev(() => document.querySelector('.fx-look').scrollIntoView({ block: 'end' })); await sleep(200); await shot(t, '6-adjust');
  },
  async stopAndErrors(t) {
    await t.ev(() => epic.set({ view: 'editor', panel: 'templates', sheet: 'templates' })); await sleep(500); const before = await settled(t);
    await choose(t, () => t.ui.press(/^Choose a video/), 'long.mp4'); await until(t, () => !!document.querySelector('.fx-work')); await sleep(700); await t.ui.press(/^Stop$/); await sleep(1500);
    t.check('stops', !(await t.ev(() => !!document.querySelector('.fx-work')))); t.check('nothing left after stopping', JSON.stringify(await settled(t)) === JSON.stringify(before));
    await choose(t, () => t.ui.press(/^Choose a video/), 'noise.mp4'); await until(t, () => !!document.querySelector('.fx-stopped')); t.measure('broken file', await t.ev(() => document.querySelector('.fx-stopped').innerText)); t.check('nothing left after an error', JSON.stringify(await settled(t)) === JSON.stringify(before));
  },
  async ownVideoStays(t) {
    const [a] = await imp(t, 'reel.mp4'); await t.ev(() => epic.set({ view: 'editor', panel: 'templates', sheet: 'templates' })); await sleep(2500); const before = await settled(t);
    await t.ui.press(/^Study reel/); await until(t, () => !!document.querySelector('.fx-found')); await t.ui.press(/^Discard/); const now = await settled(t); for (const x of [before, now]) x.caches = x.caches.filter((c) => !/^epic-speech/.test(c)) /* a tool that was fetched, not a clip */;
    t.check('the person\'s own copy is untouched', JSON.stringify(now) === JSON.stringify(before) && (await t.ev((id) => epic.get().project.assets.some((x) => x.id === id), a.id)), { before, now });
  },
  async links(t) {
    await t.ev(() => Promise.race([navigator.serviceWorker?.ready, new Promise((ok) => setTimeout(ok, 8000))])); // the app's own copy is fetched first
    await t.ev(() => epic.set({ view: 'editor', panel: 'templates', sheet: 'templates' })); await sleep(400);
    const paste = async (u) => { await t.ev((v) => { const i = document.querySelector('.fx-link input'), set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); }, u); await sleep(150); await t.ui.press(/^Read it/); };
    const n = t.outside.length, seen = t.front.log.length;
    await paste('https://www.instagram.com/reels/abc123/?igsh=who_shared_it'); await until(t, () => !!document.querySelector('.fx-away')); const ig = await t.ev(() => ({ text: document.querySelector('.fx-away').innerText, href: document.querySelector('.fx-away a').href, rel: document.querySelector('.fx-away a').rel, tall: [...document.querySelectorAll('.fx-away .btn')].map((x) => x.offsetHeight) })); if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}-${t.env.device}-reel.png` });
    t.check('opens the reel in its own app, without who shared it', ig.href === 'https://www.instagram.com/reel/abc123/' && /noreferrer/.test(ig.rel) && /Share, then Download/.test(ig.text) && ig.tall.every((h) => h >= 44), ig); t.check('asks the network for nothing', t.outside.length === n && !t.front.log.slice(seen).some((x) => /link\.html/.test(x)));
    await t.ui.press(/^Back$/); await sleep(200);
    await paste('https://youtu.be/abc12345'); await until(t, () => !!document.querySelector('.fx-stopped')); t.check('other sites say to save it first', (t.d.touch ? /Save the video to your phone first/ : /Save the video to your computer first/).test(await t.ev(() => document.querySelector('.fx-stopped').innerText)));
    await paste(`${t.front.url}__media/reel.mp4`); await until(t, () => document.querySelector('.fx-found, .fx-stopped') && !document.querySelector('.fx-work')); t.check('a link to a video file is read and studied', await t.ev(() => !!document.querySelector('.fx-found')), await t.ev(() => document.querySelector('.fx-stopped')?.innerText)); await t.ui.press(/^Discard/);
    await paste(`${t.front.url}index.html`); await until(t, () => !!document.querySelector('.fx-stopped')); t.measure('page link', await t.ev(() => document.querySelector('.fx-stopped').innerText));
    t.check('the frame is gone', !(await t.ev(() => !!document.querySelector('iframe'))));
  },
  async reloadWhileAway(t) { // phones may drop the page while the person is in the other app
    await t.ev(() => epic.set({ view: 'editor', panel: 'templates', sheet: 'templates' })); await sleep(400);
    await t.ev(() => { const i = document.querySelector('.fx-link input'), set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'https://www.instagram.com/reel/abc123/'); i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(150); await t.ui.press(/^Read it/); await until(t, () => !!document.querySelector('.fx-away'));
    await t.ev(() => { const a = document.querySelector('.fx-away a'); a.addEventListener('click', (e) => e.preventDefault()); a.click(); }); await t.page.reload({ waitUntil: 'load' }); await until(t, () => !!document.querySelector('.fx-over .fx-away')); await sleep(500);
    if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}-${t.env.device}-back.png` });
    t.check('the same screen is back, one tap from choosing', await t.ev(() => /^Saved it/.test(document.querySelector('.fx-away h3').innerText) && document.querySelector('.fx-away .btn.primary').innerText.trim() === 'Choose the saved video'));
    await t.ev(() => document.querySelector('.fx-away .btn.ghost').click()); await sleep(200); await t.page.reload({ waitUntil: 'load' }); await sleep(1200); t.check('and it does not come back again', !(await t.ev(() => !!document.querySelector('.fx-away'))));
  },
  shared: Object.assign(async (t) => {
    // The service worker only runs in the built app, so what it leaves is put there by hand (tests/browser/offline.mjs covers the worker).
    const before = await settled(t);
    await t.ev(async () => { const b = await (await fetch('/__media/reel.mp4')).blob(), c = await caches.open('epic-share'); await c.put(new URL('shared-video', document.baseURI).href, new Response(b, { headers: { 'content-type': 'video/mp4', 'x-name': 'my%20reel.mp4', 'x-text': '' } })); });
    await t.page.goto(`${t.front.url}?shared`, { waitUntil: 'load' }); await until(t, () => !!document.querySelector('.fx-work, .fx-found')); t.check('the shared copy is gone as soon as the study starts', !(await t.ev(() => caches.has('epic-share'))));
    await until(t, () => !!document.querySelector('.fx-found')); await t.page.keyboard.press('Escape'); t.check('nothing left', JSON.stringify(await settled(t)) === JSON.stringify(before), await stored(t));
    // A page closed in between leaves the copy behind; the next start clears it.
    await t.ev(async () => { const c = await caches.open('epic-share'); await c.put(new URL('shared-video', document.baseURI).href, new Response('x')); }); await t.page.goto(t.front.url, { waitUntil: 'load' }); await sleep(1500); t.check('the next start clears a left copy', !(await t.ev(() => caches.has('epic-share'))));
  }, { open: { editor: false } }),
};
