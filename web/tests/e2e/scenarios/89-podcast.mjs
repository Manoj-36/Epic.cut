// Podcast from the first screen to the timeline, with a small made folder (tests/e2e/make-podcast.mjs) whose truth is known.
import fs from 'node:fs';
import path from 'node:path';
import { MEDIA, OUT, skip, sleep } from '../lib.mjs';
fs.mkdirSync(OUT, { recursive: true });
const DIR = path.join(MEDIA, 'podcast'), need = () => { if (!fs.existsSync(path.join(DIR, 'truth.json'))) skip('no test folder: run tests/e2e/make-media.sh'); return JSON.parse(fs.readFileSync(path.join(DIR, 'truth.json'), 'utf8')); };
const until = (t, f, ms = 60000, ...a) => t.page.waitForFunction(f, { timeout: ms, polling: 200 }, ...a), shot = (t, n) => t.page.screenshot({ path: path.join(OUT, `podcast-${t.d.w}-${n}.png`) });
const FILES = ['cam-wide.mp4', 'cam1-asha.mp4', 'cam2-ravi.mp4', 'logo.png', 'mic-asha.wav', 'mic-ravi.wav'];
/** Stands in for the system's folder window: a real folder handle, only in the browser's own storage. */
const folder = (t) => t.ev(async (names) => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('test-podcast', { create: true }); for (const n of names) { const b = await (await fetch(`/__media/podcast/${n}`)).blob(), w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(b); await w.close(); } window.showDirectoryPicker = async () => d; }, FILES);
const toTable = async (t) => { await until(t, () => /Podcast/.test(document.body.innerText)); await t.ui.press(/^Podcast/); await until(t, () => document.querySelector('.pod')); await sleep(300); await shot(t, '1-folder'); await t.ui.press(/^Choose a folder/); await until(t, () => document.querySelectorAll('.pod-rows li').length === 6); await sleep(300); };

export default {
  wholeWay: Object.assign(async (t) => {
    const truth = need(); await folder(t); await until(t, () => /Podcast/.test(document.body.innerText)); await shot(t, '0-home'); await toTable(t); await shot(t, '2-table');
    const rows = await t.ev(() => [...document.querySelectorAll('.pod-rows li')].map((l) => `${l.querySelector('b').innerText}: ${l.querySelector('select').selectedOptions[0].text} ${l.querySelector('input')?.value ?? ''}`.trim())); t.measure('table', rows);
    t.check('the table understands the names', rows.join('|') === 'cam-wide.mp4: Camera on everyone|cam1-asha.mp4: Camera on one person Asha|cam2-ravi.mp4: Camera on one person Ravi|logo.png: Picture on top|mic-asha.wav: Microphone Asha|mic-ravi.wav: Microphone Ravi', rows);
    await t.page.type('.pod-long .num', '1.2'); const at = Date.now(); await t.ui.press(/^Make the first cut/); await sleep(150); await shot(t, '3-work'); await until(t, () => document.querySelector('.pod-done'), 80000); t.measure('seconds', (Date.now() - at) / 1000); await sleep(300); await shot(t, '4-done');
    t.measure('said', await t.ev(() => document.querySelector('.pod-done').innerText)); await t.ui.press(/^Open the timeline/); await sleep(1200); await shot(t, '5-timeline');
    const p = await t.ev(() => epic.get().project), main = p.tracks.find((x) => x.kind === 'main').clips, dev = (id) => truth.devices.find((d) => d.name === p.assets.find((a) => a.id === id)?.name), real = (c, s) => { const d = dev(c.assetId); return d.at + s * d.k; };
    const len = main.reduce((s, c) => s + c.dur, 0); t.measure('length', len); t.check('as long as wished', Math.abs(len / 72 - 1) < 0.05, len);
    t.check('starts where the talk starts', Math.abs(real(main[0], main[0].in) - truth.start) < 2, real(main[0], main[0].in) - truth.start); t.check('no shot under 2 s', main.reduce((l, c) => { const q = l.at(-1); if (q && q.id === c.assetId) q.d += c.dur; else l.push({ id: c.assetId, d: c.dur }); return l; }, []).every((x) => x.d >= 1.999));
    let apart = 0, right = 0, all = 0; for (const c of main) { for (const tr of p.tracks) if (tr.kind === 'audio') for (const a of tr.clips) if (a.group === c.group) apart = Math.max(apart, Math.abs(real(a, a.in) - a.start - real(c, c.in) + c.start)); for (let x = 0.05; x < c.dur; x += 0.1) { const now = real(c, c.in + x), on = new Set(truth.says.filter((y) => y.kind === 'talk' && y.a <= now && y.b > now).map((y) => y.who)); if (on.size !== 1) continue; all++; const d = dev(c.assetId); if (d.who < 0 || on.has(d.who)) right++; } }
    t.measure('pictureAndSoundApartMs', apart * 1000); t.check('picture and sound within 20 ms', apart < 0.02, apart); t.measure('rightPerson', right / all); t.check('the right person', right / all > 0.9, right / all);
    // Another camera for one shot, in time, and one step to undo it.
    const id = main[2].id; await t.ev((x) => { epic.select(x); epic.set({ inspect: 'basic' }); }, id); await sleep(400); const cams = await t.ev(() => [...document.querySelectorAll('.chips button')].map((b) => b.innerText).filter((x) => /Asha|Ravi|Everyone/.test(x))); t.check('the shot offers all cameras', cams.length === 3, cams); await shot(t, '6-camera');
    const to = cams.find((n) => n !== { '-1': 'Everyone', 0: 'Asha', 1: 'Ravi' }[dev(main[2].assetId).who]); await t.ui.press(new RegExp(`^${to}$`)); await sleep(300); const c = await t.ev((x) => epic.get().project.tracks.flatMap((k) => k.clips).find((k) => k.id === x), id); t.check('another camera, the same moment', c.assetId !== main[2].assetId && Math.abs(real(c, c.in) - real(main[2], main[2].in)) < 0.02, [c.assetId, real(c, c.in) - real(main[2], main[2].in)]);
    const px = await t.ev(async () => { const q = await T.pixels(3, 32, 18); return q ? [...(q.data ?? q)].slice(0, 4) : null; }); t.measure('pixel', px);
  }, { open: { editor: false } }),
  /** The files stay where they are: only a note of the place is kept, and the project opens again with it. */
  comesBack: Object.assign(async (t) => {
    need(); await folder(t); await toTable(t); await until(t, async () => { const r = await new Promise((ok) => { const q = indexedDB.open('epic-cut'); q.onsuccess = () => { const g = q.result.transaction('files').objectStore('files').getAll(); g.onsuccess = () => { q.result.close(); ok(g.result); }; }; }); return r.filter((x) => x.where === 'folder').length === 6; }, 20000);
    const kept = await t.ev(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('media').catch(() => null); let n = 0; if (d) for await (const _ of d.keys()) n++; return n; }); t.check('nothing was copied', kept === 0, kept);
  }, { open: { editor: false } }),
  cancelled: Object.assign(async (t) => { if (t.d.w < 860) skip('made for laptops'); need(); await folder(t); await toTable(t); await t.ui.press(/^Make the first cut/); await t.ui.press(/^Cancel/); await until(t, () => document.querySelector('.pod-rows'), 5000); t.check('back at the table, nothing on the timeline', (await t.ev(() => epic.get().project.tracks.flatMap((x) => x.clips).length)) === 0); await t.ui.press(/^Close/); await sleep(600); t.check('back on the first screen', (await t.ev(() => epic.get().view)) === 'home'); }, { open: { editor: false } }),
  phone: Object.assign(async (t) => { if (t.d.w > 860) skip('for phones'); await until(t, () => /Podcast/.test(document.body.innerText)); await t.ui.press(/^Podcast/); await sleep(300); await shot(t, 'phone'); t.check('says that it needs a laptop', /laptop/.test(await t.ev(() => document.querySelector('.pod').innerText))); }, { open: { editor: false } }),
};
