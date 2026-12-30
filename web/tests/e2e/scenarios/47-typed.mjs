// Typed edits on the real screen: sentences go into the field, the project is checked, and one undo takes each back.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { standIn } from './31-cut-points.mjs';
import os from 'node:os';
import path from 'node:path';
import { imp, load, model, project, put, text, tool } from '../build.mjs';
import { skip, sleep } from '../lib.mjs';
const web = path.resolve(import.meta.dirname, '../../..'), HOME = '/models/speech/', phone = (t) => t.d.w <= 860;

/** The clips as numbers, to compare before and after. */
const look = (t) => t.ev(() => { const s = epic.get(), p = s.project; return { w: p.width, h: p.height, past: s.past.length, sel: s.sel, bg: p.bg.type, markers: p.markers.length, tracks: JSON.stringify(p.tracks), main: p.tracks.find((k) => k.kind === 'main').clips.map((c) => ({ id: c.id, start: +c.start.toFixed(2), dur: +c.dur.toFixed(2), speed: c.speed, muted: c.muted, reverse: c.reverse, still: c.still, sat: c.adjust.saturation, exp: +c.adjust.exposure.toFixed(2), filter: c.filter, effect: c.effect, trans: c.trans?.id, fit: c.fit, vol: c.volume, keys: Object.keys(c.kf).join() })), over: p.tracks.filter((k) => k.kind !== 'main').flatMap((k) => k.clips.map((c) => ({ kind: c.kind, start: +c.start.toFixed(2), dur: +c.dur.toFixed(2), y: c.y, scale: c.scale, text: c.text?.text, color: c.text?.color, sticker: c.sticker, effect: c.effect, follow: !!c.follow, vol: c.volume, caption: !!c.caption, words: c.words?.length }))) }; });
const open = async (t) => { if (await t.page.$('.ty-line input')) return; if (phone(t)) await tool(t, 'Type to edit'); else { await t.page.keyboard.down('Control'); await t.page.keyboard.press('k'); await t.page.keyboard.up('Control'); } await t.page.waitForSelector('.ty-line input', { timeout: 8000 }); await sleep(250); };
const enter = async (t, s) => { await open(t); await t.page.focus('.ty-line input'); await t.ev(() => { const i = document.querySelector('.ty-line input'); i.select(); }); await t.page.keyboard.type(s); await t.page.keyboard.press('Enter'); };
const answer = (t) => t.ev(() => ({ text: document.querySelector('.ty-answer .ty-text')?.textContent ?? '', tone: document.querySelector('.ty-answer')?.className.split(' ')[1] ?? '', offers: [...document.querySelectorAll('.ty-offers button')].map((b) => b.textContent) }));
const settled = (t, s, ms = 45000) => t.page.waitForFunction((x) => !document.querySelector('.ty-busy') && (document.querySelector('.ty-check') || document.querySelector('.ty-said')?.textContent === x), { timeout: ms }, s);
const order = async (t, s, ms) => { await enter(t, s); await settled(t, s, ms); return answer(t); };
const undo = async (t) => { if (phone(t)) { await t.ev(() => document.querySelector('.ty-row .btn')?.click()); } else await t.ui.press(/^undo$/i, '.ty-row button'); await sleep(120); };
const base = async (t) => { const [talk, code] = await imp(t, 'talk.mp4', 'code.mp4'), p = project([talk, code], 640, 360); put(p, talk); put(p, code, { in: 1, span: 4 }); put(p, code, { in: 6, span: 3 }); text(p, 'Hello', { start: 1, dur: 2 }); await load(t, p); await t.ev(() => epic.player.seek(1)); await sleep(500); return { talk, p }; };
const many = (list) => async (t) => {
  await base(t); let ms = 0;
  for (const [s, ok] of list) {
    const was = await look(t), t0 = Date.now(), a = await order(t, s); ms += Date.now() - t0; const now = await look(t);
    t.check(s, a.tone === 'done' && ok(now, was, a.text), { a: a.text, main: now.main.map((c) => c.dur), over: now.over.length });
    t.check(`${s}: one step`, now.past === was.past + 1, [was.past, now.past]); await undo(t); const back = await look(t); t.check(`${s}: one undo puts everything back`, back.tracks === was.tracks && back.w === was.w && back.bg === was.bg && back.markers === was.markers, (await answer(t)).text);
  }
  t.measure('msEach', Math.round(ms / list.length)); const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length, q.glErrors);
};
const D = (m) => m.main.reduce((n, c) => n + c.dur, 0), last = (m) => m.over.at(-1);
/** Stand-in speech models that understand whistles, as in 45-captions. */
const speech = async (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'epic-ty-')); execFileSync(process.execPath, [path.join(web, 'tools/speech-pack.mjs'), path.join(web, 'tests/fixtures/speech/recipe.json'), `--dir=${d}`]); t.front.fake = {};
  for (const f of fs.readdirSync(d, { recursive: true })) if (fs.statSync(path.join(d, f)).isFile()) t.front.fake[HOME + f.replaceAll('\\', '/')] = fs.readFileSync(path.join(d, f)); fs.rmSync(d, { recursive: true });
};

export default {
  async background(t) { // with a stand-in for the model; without one that finds anything, the quick finder does it
    await standIn(t, {}); await base(t); await open(t); await order(t, 'remove the background', 60000); const c = await t.ev(() => epic.get().project.tracks.flatMap((k) => k.clips).filter((k) => k.cutout).map((k) => ({ matte: !!k.matte, marks: k.cutMarks?.length }))); t.check('the good tool did it, points included', c.length > 0 && c.every((k) => k.matte && k.marks === 1), c); t.check('and says where to correct it', await t.ev(() => /Remove BG you can correct/.test(document.body.textContent)));
    await undo(t); t.check('one undo takes it back', await t.ev(() => !epic.get().project.tracks.flatMap((k) => k.clips).some((k) => k.cutout || k.matte)));
  },
  async backgroundQuick(t) {
    await standIn(t, { nobody: true }); await base(t); await open(t); await order(t, 'remove the background', 60000); t.check('done with the quick finder, and said so', await t.ev(() => /quick finder for people/.test(document.body.textContent) && epic.get().project.tracks.flatMap((k) => k.clips).some((k) => k.cutout && !k.matte)));
  },
  async opens(t) {
    await base(t); await open(t); await sleep(300);
    const r = await t.ev(() => ({ focus: document.activeElement === document.querySelector('.ty-line input'), list: [...document.querySelectorAll('.ty-list button')].map((b) => b.textContent), small: [...document.querySelectorAll('.ty-line button,.ty-list button,.ty-line input')].filter((b) => b.getBoundingClientRect().height < 43.5).length, wide: document.documentElement.scrollWidth - innerWidth, stage: document.querySelector('.stage canvas, .stage')?.getBoundingClientRect().height ?? 0 }));
    t.check('the field is ready to type in', r.focus); t.check('offers something for this video', r.list.length >= 4 && r.list.some((x) => /silent/i.test(x)), r.list); t.check('nothing smaller than a finger', !r.small && r.wide <= 0, r);
    await t.page.keyboard.type('brig'); await sleep(200); const l = await t.ev(() => [...document.querySelectorAll('.ty-list button')].map((b) => b.textContent)); t.check('suggestions follow the letters', /brighter/i.test(l[0]), l);
    await t.ev(() => [...document.querySelectorAll('.ty-list button')][0].click()); await settled(t, 'make it brighter'); const m = await look(t); t.check('a tap on a suggestion does it', m.main.every((c) => c.exp === 0.2), m.main);
    if (!phone(t)) { await t.page.keyboard.press('Escape'); await sleep(200); t.check('Escape closes it', !await t.page.$('.ty-card')); }
  },
  twentyA: many([
    ['cut the silent parts', (m, w, a) => D(m) < D(w) - 0.5 && /silent part/.test(a)], ['cut from 0:01 to 0:02', (m, w) => Math.abs(D(w) - D(m) - 1) < 0.02], ['split here', (m, w) => m.main.length === w.main.length + 1], ['delete the last clip', (m, w) => m.main.length === w.main.length - 1], ['move the last clip to the start', (m, w) => m.main[0].id === w.main.at(-1).id],
    ['make it 2x speed', (m, w) => Math.abs(D(m) - D(w) / 2) < 0.05], ['revrese the second clip', (m) => m.main[1].reverse && !m.main[0].reverse], ['freeze this frame for 2 seconds', (m, w) => m.main.some((c) => c.still && c.dur === 2) && Math.abs(D(m) - D(w) - 2) < 0.05], ['mute the video', (m) => m.main.every((c) => c.muted)], ['set the volume of the first clip to 40%', (m) => m.main[0].vol === 0.4 && m.main[1].vol === 1],
  ]),
  twentyB: many([
    ['make it cinematic', (m) => m.main.every((c) => c.filter === 'tealfire')], ['black and white', (m) => m.main.every((c) => c.sat === -1)], ['add the glitch effect from 0:02 to 0:04', (m) => last(m).effect === 'glitch' || m.over.some((c) => c.effect === 'glitch' && c.start === 2 && c.dur === 2)], ['add smooth transitions everywhere', (m) => m.main.slice(1).every((c) => c.trans === 'mix')], ['make it vertical and fill the screen', (m) => m.w === 1080 && m.h === 1920 && m.main.every((c) => c.fit === 'cover')],
    ['add text "Mysore" at the top in yellow', (m) => m.over.some((c) => c.text === 'Mysore' && c.y < -0.25 && c.color === '#ffd23f')], ['make the text bigger', (m) => m.over.find((c) => c.kind === 'text').scale > 1.4], ['add a heart sticker', (m) => m.over.some((c) => c.sticker === '❤️')], ['slowly zoom in', (m) => m.main.every((c) => c.keys === 'scale')], ['ವಿಡಿಯೋ ನಿಧಾನ ಮಾಡಿ', (m, w) => D(m) > D(w) * 1.9],
  ]),
  async music(t) {
    await base(t); const was = await look(t), a = await order(t, 'add happy music, then lower the music when someone speaks'), m = await look(t), d = D(m), songs = m.over.filter((c) => c.kind === 'audio');
    t.check('the song is as long as the video', songs.length > 0 && Math.abs(Math.max(...songs.map((c) => c.start + c.dur)) - d) < 0.05, { songs, d }); t.check('and goes down under the voice', /goes down/.test(a.text), a.text); t.check('one step', m.past === was.past + 1);
    await undo(t); t.check('one undo takes both back', (await look(t)).tracks === was.tracks);
    const b = await order(t, 'add a whoosh sound at 0:02'); t.check('a sound at its moment', (await look(t)).over.some((c) => c.kind === 'audio' && c.start === 2), b.text);
  },
  async beat(t) { const [a, s] = await imp(t, 'code.mp4', 'beat.wav'), p = project([a, s]); put(p, a, { in: 0, span: 2.3 }); put(p, a, { in: 3, span: 2.2 }); put(p, a, { in: 6, span: 2 }); put(p, s, {}, 'audio'); await load(t, p); const r = await order(t, 'cut to the beat'), m = await look(t); t.check('cuts lie on the beat', r.tone === 'done' && m.main.slice(1).every((c) => Math.abs(c.start * 2 - Math.round(c.start * 2)) < 0.12), { r, m: m.main.map((c) => c.start) }); },
  /** A large cut is shown first; what is unticked stays. */
  async asksFirst(t) {
    await speech(t); const { talk } = await base(t); void talk; const p = project([talk], 640, 360); for (let i = 0; i < 9; i++) put(p, talk); await load(t, p); const was = await look(t);
    await enter(t, 'cut the silent parts'); await t.page.waitForSelector('.ty-check', { timeout: 30000 }); const n = await t.ev(() => ({ rows: document.querySelectorAll('.ty-check li').length, go: document.querySelector('.ty-go .primary').textContent, small: [...document.querySelectorAll('.ty-check li label,.ty-check .btn')].filter((b) => b.getBoundingClientRect().height < 43.5).length }));
    t.check('lists every part', n.rows > 9 && !n.small, n); t.check('nothing is cut yet', (await look(t)).tracks === was.tracks);
    await t.ev(() => document.querySelector('.ty-check input').click()); await sleep(100); const go = await t.ev(() => document.querySelector('.ty-go .primary').textContent); t.check('leaving one out is counted', go !== n.go, [n.go, go]);
    await t.ev(() => document.querySelector('.ty-go .primary').click()); await settled(t, 'cut the silent parts'); const m = await look(t), a = await answer(t); t.check('cuts the rest', new RegExp(`Cut ${n.rows - 1} silent parts`).test(a.text) && D(m) < D(was), a.text); await undo(t); t.check('one undo', (await look(t)).tracks === was.tracks);
    await enter(t, 'cut the silent parts'); await t.page.waitForSelector('.ty-check'); await t.ev(() => document.querySelector('.ty-go .btn').click()); await sleep(200); t.check('Cancel changes nothing', (await look(t)).tracks === was.tracks && /Nothing was changed/.test((await answer(t)).text), await answer(t));
  },
  /** Two orders, one of them a long one, are one step to undo; then a word is found and cut. */
  async captions(t) {
    await speech(t); t.front.offline = false; const [a] = await imp(t, 'talk.mp4'), p = project([a], 640, 360); put(p, a); await load(t, p); await t.ev(async (m) => { await Promise.race([navigator.serviceWorker?.ready, new Promise((ok) => setTimeout(ok, 1500))]); for (const k of await caches.keys()) { const c = await caches.open(k), u = new URL('models/speech/manifest.json', document.baseURI).href; if (await c.match(u)) await c.put(u, new Response(m)); } }, String(t.front.fake[`${HOME}manifest.json`]));
    const was = await look(t), r = await order(t, 'add Kannada captions and make it vertical', 60000), m = await look(t), caps = m.over.filter((c) => c.caption); t.check('captions and the shape', caps.length > 0 && m.w === 1080 && m.h === 1920, { r, caps }); t.check('one step', m.past === was.past + 1, [was.past, m.past]);
    if (!caps.length) return;
    const g = await order(t, 'go to where I say "ಕನ್ನಡ"'), at = await t.ev(() => epic.player.now()); t.check('finds a said word', Math.abs(at - 4.2) < 0.15, { g, at });
    await enter(t, 'cut the word "ಮೈಸೂರು"'); await t.page.waitForSelector('.ty-check', { timeout: 10000 }); t.check('shows the word first', /ಮೈಸೂರು/.test(await t.ev(() => document.querySelector('.ty-check li').textContent))); await t.ev(() => document.querySelector('.ty-go .primary').click()); await sleep(600);
    const c = await look(t), words = c.over.filter((x) => x.caption).map((x) => x.text).join(' '); t.check('cuts it out of the video and out of the caption', D(c) < D(m) - 0.1 && !/ಮೈಸೂರು/.test(words) && /ನೀರು/.test(words), { words, d: D(c) });
  },
  async face(t) {
    const [a] = await imp(t, 'track-face.mp4').catch(() => []); if (!a) skip('no track-face.mp4'); const p = project([a], 640, 360); put(p, a, { span: Math.min(3, a.duration) }); await load(t, p); const was = await look(t);
    const r = await order(t, 'blur my face', 80000), m = await look(t); t.check('a blur follows the face', m.over.some((c) => c.kind === 'fx' && c.effect === 'blur' && c.follow), r); t.check('one step', m.past === was.past + 1); await undo(t); t.check('one undo', (await look(t)).tracks === was.tracks);
    const s = await order(t, 'put sunglasses on my face', 80000); t.check('glasses follow the eyes', (await look(t)).over.some((c) => c.kind === 'sticker' && c.follow), s);
  },
  async followUps(t) {
    await base(t); const was = await look(t); await order(t, 'make it brighter'); let a = await order(t, 'a bit less'), m = await look(t); t.check('less of the same, not on top', m.main.every((c) => c.exp === 0.14) && m.past === was.past + 1, { a, m: m.main.map((c) => c.exp) });
    a = await order(t, 'only on the second clip'); m = await look(t); t.check('only there', m.main.map((c) => c.exp).join() === '0,0.14,0', { a, m: m.main.map((c) => c.exp) }); a = await order(t, 'undo that'); t.check('undo that', (await look(t)).tracks === was.tracks, a.text);
  },
  async notUnderstood(t) {
    await base(t); const was = await look(t); let a = await order(t, 'frobnicate the wibble'); t.check('says so and offers others', /Did not understand/.test(a.text) && a.offers.length >= 2, a);
    a = await order(t, 'delete the frobnicated second clip'); t.check('a half-read order that deletes is asked first', (await look(t)).tracks === was.tracks && a.tone === 'ask' && a.offers.length > 0, a);
    a = await order(t, 'remove the watermark'); t.check('says what it cannot do', /cannot/.test(a.text) && a.offers.length > 0, a); a = await order(t, 'delete the ninth clip'); t.check('says why not', /only 3 clips/.test(a.text), a); t.check('and nothing was changed', (await look(t)).tracks === was.tracks);
  },
  /** Speech, three seconds of hiss, speech: only the hiss is found. */
  async noise(t) {
    const [a] = await imp(t, 'noisy.mp4'), p = project([a], 360, 640); put(p, a); await load(t, p); const was = await look(t); await enter(t, 'cut the noisy parts'); await t.page.waitForSelector('.ty-check', { timeout: 30000 });
    const rows = await t.ev(() => [...document.querySelectorAll('.ty-check li b')].map((b) => b.textContent)); t.check('one noisy part is shown', rows.length === 1, rows); await t.ev(() => document.querySelector('.ty-go .primary').click()); await sleep(600);
    const m = await look(t); t.measure('cut', +(D(was) - D(m)).toFixed(2)); t.check('about the three seconds go', Math.abs(D(was) - D(m) - 3) < 0.5, m.main); t.check('at the right place', Math.abs(m.main[0].dur - 5) < 0.4, m.main);
  },
  /** How long the page is busy with one letter and with one sentence. */
  async quick(t) {
    await base(t); await open(t); await t.page.keyboard.type('m'); await sleep(400);
    const r = await t.ev(async () => { const i = document.querySelector('.ty-line input'), set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set, ms = []; for (const x of 'ake it brighter and add snow') { const t0 = performance.now(); set.call(i, i.value + x); i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((ok) => setTimeout(ok)); ms.push(performance.now() - t0); } ms.sort((a, b) => a - b); return { middle: ms[ms.length >> 1], worst: ms.at(-1) }; });
    t.measure('letterMs', +r.middle.toFixed(1)); t.measure('worstLetterMs', +r.worst.toFixed(1)); t.check('a letter never holds up the page', r.middle < 80, r);
  },
  async stops(t) { const [a] = await imp(t, 'track-face.mp4'), p = project([a], 640, 360); put(p, a); await load(t, p); const was = await look(t); await enter(t, 'blur my face and make it vertical'); await t.page.waitForSelector('.ty-busy .btn', { timeout: 10000 }); await sleep(500); await t.ev(() => document.querySelector('.ty-busy .btn')?.click()); await settled(t, 'blur my face and make it vertical', 15000); await sleep(300); const m = await look(t), r = await answer(t); t.check('Stop ends it and nothing after it is done', m.tracks === was.tracks && m.w === was.w && /Stopped/.test(r.text), r); },
};
