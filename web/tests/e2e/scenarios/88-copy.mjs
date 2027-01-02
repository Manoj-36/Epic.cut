// "Match edit" from the first screen to the timeline: a finished video, ticks, shots, swapping, a song, one undo.
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { template } from '../build.mjs';
import { MEDIA, OUT, sleep } from '../lib.mjs';
mkdirSync(OUT, { recursive: true });
const until = (t, f, ms = 60000, ...a) => t.page.waitForFunction(new Function("...a", `return !!(${f})(...a)`), { timeout: ms, polling: 200 }, ...a); // an element itself cannot be handed over by a phone
const choose = async (t, press, ...files) => { const [c] = await Promise.all([t.page.waitForFileChooser({ timeout: 20000 }), press()]); await c.accept(files.map((f) => path.join(MEDIA, f))); };
const shot = (t, n) => t.page.screenshot({ path: path.join(OUT, `copy-${t.d.w}-${n}.png`) });
const said = (t, q = '.ce') => t.ev((s) => document.querySelector(s)?.innerText ?? '', q), project = (t) => t.ev(() => epic.get().project);
const small = (t) => t.ev(() => [...document.querySelectorAll('.ce button, .ce label:has(input), .ce input[type=range]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 40); }).map((e) => (e.getAttribute('aria-label') ?? e.innerText ?? e.type).slice(0, 30)));
const wide = (t) => t.ev(() => { const b = document.querySelector('.ce .fx-over-in'); return b.scrollWidth - b.clientWidth; });
const files = (p) => template.placesOf(p).map((r) => p.assets.find((a) => a.id === r.assetId)?.name);

const study = async (t) => { await until(t, () => /Match edit/.test(document.body.innerText)); await t.ui.press(/^Match edit/); await sleep(300); await choose(t, () => t.ui.press(/^Choose a video/), 'reel.mp4'); await until(t, () => !!document.querySelector('.ce-what, .fx-stopped'), 170000).catch(async (e) => { await shot(t, 'stuck'); throw e; }); await until(t, () => !!document.querySelector('.ce-look canvas[data-ok], .fx-stopped')).catch(() => t.check('the edit is shown moving', false)); await sleep(300); };
const next = async (t, re) => { await t.ui.press(re); await sleep(500); };
const fingers = async (t, where) => { if (!t.d.touch) return; const s = await small(t); t.check(`${where}: everything is large enough for a finger`, s.length === 0, s); const w = await wide(t); t.check(`${where}: nothing sticks out at the side`, w <= 0, w); };

export default {
  wholeWay: Object.assign(async (t) => {
    await until(t, () => /Match edit/.test(document.body.innerText)); await shot(t, '0-home');
    await study(t); await shot(t, '1-what'); const what = await said(t); t.measure('breakdown', what.split('\n').filter(Boolean).slice(0, 40));
    t.check('the breakdown names cuts, layers and the sound', /shots in/.test(what) && /on top or side by side/.test(what) && /not copied/.test(what), what); await fingers(t, 'what to copy');
    await next(t, /^Next: my shots/); await until(t, () => document.querySelector('.ce-places')); await sleep(500); const places = await t.ev(() => [...document.querySelectorAll('.ce-places button')].map((b) => b.innerText.replace(/\s+/g, ' '))); t.measure('places', places);
    t.check('six places, each with its length and what stood there', places.length === 6 && places.every((x) => /\d s$/.test(x)) && places.some((x) => /shot/.test(x)), places); await shot(t, '2-places'); await fingers(t, 'places');
    await choose(t, () => t.ui.press(/^Choose your shots/), 'hd.mp4', 'astro.png', 'tiny.mp4', 'rot0.mp4'); await until(t, () => /shots for/.test(document.querySelector('.ce')?.innerText ?? '') && document.querySelectorAll('.ce-notes li').length); { const t0 = Date.now(); await until(t, () => [...document.querySelectorAll('.ce-places canvas')].every((c) => c.width > 8), 120000).catch(() => 0); t.measure('pictures of the places, s', (Date.now() - t0) / 1000); t.check('each place shows its shot', await t.ev(() => [...document.querySelectorAll('.ce-places canvas')].every((c) => c.width > 8))); }
    const notes = await said(t, '.ce-notes'); t.measure('notes', notes); t.check('says that shots come again and that one is too short', /come again/.test(notes) && /too short|slightly slower/.test(notes), notes); await shot(t, '3-shots'); await fingers(t, 'shots');
    const names = () => t.ev(() => [...document.querySelectorAll('.ce-places button')].map((b) => b.getAttribute('aria-label').split(', ')[2])); const was = await names(); t.check('they went in by order', was.slice(0, 4).join() === 'hd.mp4,astro.png,tiny.mp4,rot0.mp4', was);
    await t.ev(() => document.querySelector('[data-place="1"]').click()); await sleep(400); await t.ev(() => document.querySelector('.ce-choose').scrollIntoView({ block: 'end' })); await sleep(200); await shot(t, '4-place'); await fingers(t, 'one place');
    await t.ev(() => { const i = document.querySelector('.ce-choose input[type=range]'), set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, '2.5'); i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(300);
    await t.ui.press(/^Swap with another/); await t.ev(() => document.querySelector('[data-place="4"]').click()); await sleep(300); const now = await names(); t.check('two places are swapped by tapping', now[0] === 'rot0.mp4' && now[3] === 'hd.mp4' && now[1] === was[1], now);
    // The same with a mouse or a finger that holds and pulls.
    const spots = await t.ev(() => { const b = document.querySelector('.ce-places'); b.scrollIntoView({ block: 'center' }); b.scrollLeft = 0; return [1, 2].map((n) => { const r = document.querySelector(`[data-place="${n}"]`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + 50]; }); });
    if (t.d.touch) { const f = await t.page.touchscreen.touchStart(...spots[0]); await sleep(500); await f.move(spots[0][0] + 30, spots[0][1]); await f.move(...spots[1]); await sleep(100); await f.end(); } else { await t.page.mouse.move(...spots[0]); await t.page.mouse.down(); await t.page.mouse.move(spots[0][0] + 30, spots[0][1], { steps: 3 }); await t.page.mouse.move(...spots[1], { steps: 3 }); await t.page.mouse.up(); }
    await sleep(400); const third = await names(); t.check('and by dragging', third[0] === 'astro.png' && third[1] === 'rot0.mp4', third);
    await next(t, /^Next: sound/); await choose(t, () => t.ui.press(/^Add a song/), 'beat.wav'); await until(t, () => document.querySelector('.ce-fit'), 40000); await sleep(300); await shot(t, '5-sound'); await fingers(t, 'sound'); t.measure('song', (await said(t, '.ce-song')).split('\n').filter(Boolean));
    const past = await t.ev(() => epic.get().past.length); await t.ui.press(/^Make my edit/); await until(t, () => !document.querySelector('.ce') && epic.get().project.tracks.some((k) => k.kind === 'overlay')); await sleep(1200); await shot(t, '6-edit');
    const p = await project(t), rows = template.placesOf(p); t.check('every place is filled as shown', rows.length === 6 && files(p).join() === third.join(), [files(p), third]);
    t.check('the song is on the timeline and nothing of the video', p.tracks.some((k) => k.kind === 'audio' && k.clips.length === 1) && !p.assets.some((a) => /reel/.test(a.name)), p.assets.map((a) => a.name));
    t.check('one step to undo', (await t.ev(() => epic.get().past.length)) === past + 1); const len = rows.map((r) => r.dur); t.measure('lengths', len.map((x) => +x.toFixed(2)));
    const px = await t.ev(async (at) => { const o = []; for (const x of at) o.push(await T.look(x, 90, 160)); return o; }, [0.5, 2.2, 3.5]); t.check('the edit is drawn', px.every((q) => q.sd > 3), px.map((q) => q.sd));
    await t.ui.press(/^Undo/); await sleep(300); t.check('undo takes it away', (await project(t)).tracks.every((k) => !k.clips.length)); await t.ui.press(/^Redo/); t.check('no complaints', !(await t.ev(() => T.toasts())).some((x) => /could not|failed|did not work/i.test(x)), await t.ev(() => T.toasts()));
  }, { open: { editor: false } }),
  someParts: Object.assign(async (t) => {
    await study(t); const tick = (re) => t.ev((s) => { const l = [...document.querySelectorAll('.ce-part')].find((x) => new RegExp(s).test(x.innerText.trim())); l.querySelector('input').click(); }, re.source);
    await tick(/^Match everything/); await sleep(100); t.check('with nothing chosen there is no way on', await t.ev(() => document.querySelector('.ce > footer .btn').disabled)); await tick(/^Match everything/); await tick(/^Pictures on top/); await sleep(200);
    await next(t, /^Next: my shots/); await until(t, () => document.querySelector('.ce-places')); t.check('fewer places without the pictures on top', (await t.ev(() => document.querySelectorAll('.ce-places button').length)) < 6);
    await t.ui.press(/^One step back/); await sleep(200); await tick(/^Cuts/); await next(t, /^Next: my shots/); await choose(t, () => t.ui.press(/^Choose your shots/), 'hd.mp4', 'rot0.mp4', 'pic.jpg'); await until(t, () => document.querySelectorAll('.ce-places button canvas').length === 3);
    await next(t, /^Next: sound/); await t.ui.press(/^Make my edit/); await until(t, () => !document.querySelector('.ce')); const p = await project(t), cs = p.tracks.find((k) => k.kind === 'main').clips; t.check('without the cuts every shot plays whole, without any sound added', cs.length === 3 && Math.abs(cs[0].dur - 6) < 0.1 && Math.abs(cs[2].dur - 3) < 0.05 && !p.tracks.some((k) => k.kind === 'audio'), cs.map((c) => c.dur));
  }, { open: { editor: false } }),
  leaving: Object.assign(async (t) => {
    await t.ev(() => epic.set({ view: 'editor', panel: 'templates', sheet: 'templates' })); await sleep(500); await t.ui.press(/^Match an edit step/); await sleep(300); await choose(t, () => t.ui.press(/^Choose a video/), 'reel.mp4'); await until(t, () => document.querySelector('.fx-work')); await sleep(500);
    await t.ui.press(/^Close$/); await sleep(800); t.check('closing stops the study', !(await t.ev(() => !!document.querySelector('.ce, .fx-work'))));
    await t.ui.press(/^Match an edit step/); await sleep(200); await choose(t, () => t.ui.press(/^Choose a video/), 'noise.mp4'); await until(t, () => document.querySelector('.fx-stopped')); const m = await said(t, '.fx-stopped'); t.check('a broken file gets plain words and another try', /could not be studied/.test(m) && (await t.ev(() => /Choose/.test(document.querySelector('.ce .btn.primary').innerText))), m);
    await t.ui.press(/^Close$/); await sleep(200); t.check('the timeline is as it was', (await project(t)).tracks.every((k) => !k.clips.length));
  }),
};
