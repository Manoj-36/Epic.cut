// The list of all texts: read, jump, change, undo; words that flicker through looks are one row; longer words stay in their place.
import path from 'node:path';
import { imp, load, project, put, template, tool } from '../build.mjs';
import { OUT, skip, sleep } from '../lib.mjs';
import { mkdirSync } from 'node:fs';
mkdirSync(OUT, { recursive: true });
const words = (text, start, end, o = {}, style = {}) => ({ text, start, end, x: 0.5, y: 0.5, style: { size: 120, weight: 700, ...style }, ...o });
const many = Array.from({ length: 18 }, (_, i) => words(`line ${i + 1}`, 5 + i * 0.3, 5.3 + i * 0.3, { y: 0.8 }));
const TEXTS = [words('OPENING', 0.5, 0.6), words('OPENING', 0.6, 0.7, {}, { font: 'Anton', weight: 400 }), words('OPENING', 0.7, 0.8, {}, { italic: true }), words('OPENING', 0.8, 2), words('one two\nthree', 1, 4, { y: 0.25 }), words('small', 2.5, 4, { x: 0.3, y: 0.7 }, { size: 60 }), ...many];
const slot = { dur: 11, trans: null, kf: {}, effect: '', effectAmount: 0, animLoop: '', flash: false };
const setUp = async (t) => {
  const [a] = await imp(t, 'hd.mp4'), p = project([a], 1080, 1920); put(p, a, { span: 3 });
  template.applyTemplate(p, { v: 1, id: 'x', name: 'x', ratio: '9:16', duration: 11, bpm: 0, filter: '', adjust: {}, clipCount: 1, slots: [slot], texts: TEXTS }, [a], {}); await load(t, p); await sleep(400);
};
const list = async (t) => { if (t.d.touch) { await t.ev(() => epic.set({ sheet: null })); await sleep(300); await tool(t, 'Text'); await sleep(400); await tool(t, 'All texts'); } else { await t.ev(() => epic.set({ panel: 'text' })); await t.page.waitForFunction(() => [...document.querySelectorAll('.px button')].some((b) => /^All texts/.test(b.textContent)), { timeout: 20000 }); await sleep(900); await t.ui.press(/^All texts/); } await t.page.waitForSelector('.px-text textarea', { timeout: 20000 }); await sleep(250); };
const texts = (t) => t.ev(() => epic.get().project.tracks.flatMap((k) => k.clips).filter((c) => c.text).map((c) => ({ id: c.id, text: c.text.text, start: c.start, x: c.x, y: c.y })));
const type = async (t, i, s) => { await t.ev((i) => { const e = document.querySelectorAll('.px-text textarea')[i]; e.focus(); e.select(); }, i); await t.page.keyboard.type(s); await sleep(250); };
/** Width in project pixels and lines of what a text shows. */
const size = (t, i) => t.ev(async (i) => { const { layoutText } = await import('/src/engine/text.ts'), id = document.querySelectorAll('.px-text textarea')[i].dataset.text, c = epic.get().project.tracks.flatMap((k) => k.clips).find((q) => q.id === id), L = layoutText(c.text, 1080); return { w: Math.max(...L.lines.map((l) => l.w)), n: L.lines.length, em: L.em }; }, i);

export default {
  async change(t) { if (process.env.EPIC_BUILT || process.env.EPIC_PHONE) skip('needs the source');
    await setUp(t); await list(t); const n0 = (await texts(t)).length;
    const rows = await t.ev(() => [...document.querySelectorAll('.px-text textarea')].map((e) => e.value)); t.check('one row for each text, in order, the flicker as one', rows.length === 21 && rows[0] === 'OPENING' && rows[1] === 'one two\nthree' && rows[2] === 'small', rows.slice(0, 4));
    const small = await t.ev(() => [...document.querySelectorAll('.px-text button, .px-text textarea, .px-top button')].map((e) => e.getBoundingClientRect()).filter((r) => r.height < 43.5 || r.width < 40).length); if (t.d.touch) t.check('everything is large enough for a finger', !small, small);
    await t.page.screenshot({ path: path.join(OUT, `texts-${t.d.w}.png`) });
    const was = await size(t, 0); await type(t, 0, 'A much longer opening than before'); let now = await size(t, 0);
    t.check('all looks of the word changed together', (await texts(t)).filter((c) => c.text === 'A much longer opening than before').length === 4);
    t.check('longer words stay as wide and on as many lines as the old ones', now.n <= was.n && now.w <= was.w * 1.02 && now.em < was.em * 0.6, { was, now });
    const at = await t.ev(() => ({ t: epic.player.time, sel: epic.get().sel.length })); t.check('the row shows its moment and is chosen', at.t > 0.8 && at.t < 2 && at.sel === 1, at);
    await type(t, 0, 'Go'); now = await size(t, 0); t.check('shorter words keep the size', Math.abs(now.em - was.em) < 0.5, { was, now });
    await type(t, 0, 'ನಮ್ಮ ಮೈಸೂರಿನ ದಸರಾ ಹಬ್ಬ'); await sleep(1200); now = await size(t, 0); t.check('Kannada fits too', now.n === 1 && now.w <= was.w * 1.05, { was, now });
    const w2 = await size(t, 1); await type(t, 1, 'four and five and six and seven'); now = await size(t, 1); t.check('two lines stay two lines', now.n <= 2 && now.w <= w2.w * 1.02, { w2, now });
    await t.ev(() => document.activeElement.blur()); for (let i = 0; i < 4; i++) { await t.ev(() => document.querySelector('.top button[aria-label="Undo"], button[title^="Undo"], button[aria-label^="Undo"]').click()); await sleep(120); }
    t.check('undo goes back through the changes', (await texts(t)).filter((c) => c.text === 'OPENING').length === 4, (await texts(t)).slice(0, 5).map((c) => c.text)); t.check('no clip came or went', (await texts(t)).length === n0);
  },
  async addAndFree(t) {
    await setUp(t); await list(t); const n = (await texts(t)).length; await t.ev(() => { epic.player.pause(); epic.player.seek(3); }); await sleep(200);
    await t.ui.press(/^Add one here/); await sleep(500); const c = (await texts(t)).find((q) => q.text === 'New words'); t.check('a new text at the playhead, not on top of another', !!c && Math.abs(c.start - 3) < 0.05 && (await texts(t)).length === n + 1 && ![0.25 - 0.5, 0.7 - 0.5].some((y) => Math.abs(y - c.y) < 0.02), c);
    t.check('its field is ready to type in', await t.ev(() => document.activeElement?.value === 'New words'));
    const w = await size(t, 0); await type(t, 0, 'OPENING TITLE HERE'); await t.ev(() => { const id = document.querySelector('.px-text textarea').dataset.text; epic.edit((p) => { for (const k of p.tracks) for (const c of k.clips) if (c.id === id) c.text.keep = ''; }); }); await sleep(200); const f = await size(t, 0); t.check('set free, the words get their full size', f.em > w.em - 0.5 && f.w > w.w, { w, f });
    await t.ev(() => document.querySelector('.px-text button[title^="Delete"], .px-text button[aria-label^="Delete"]').click()); await sleep(200); t.check('deleting a row takes all its looks', (await texts(t)).length === n + 1 - 4, (await texts(t)).length);
  },
  async afterUse(t) {
    await setUp(t); await t.ev(() => epic.set(epic.phone?.() ? { sheet: 'templates' } : { panel: 'templates', sheet: 'templates' })); await t.page.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Change the texts/.test(x.innerText)), y = b ? b.getBoundingClientRect().top : -1, w = window; if (y !== w.__y) { w.__y = y; w.__n = 0; return false; } return y > 0 && ++w.__n > 4; }, { polling: 120, timeout: 20000 }); await t.ui.press(/^Change the texts/); await sleep(400);
    t.check('the template offers its texts', (await t.ev(() => document.querySelectorAll('.px-text').length)) === 21);
    if (t.d.touch) { await t.page.setViewport({ width: 360, height: 640, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await sleep(600); const r = await t.ev(() => { const b = document.querySelector('.sheet-body'), wide = b.scrollWidth > b.clientWidth + 1; b.scrollTop = 1e6; const e = [...document.querySelectorAll('.px-text')].at(-1).getBoundingClientRect(); return { wide, end: e.bottom <= innerHeight + 1 }; }); t.check('360 pixels wide: nothing sticks out and the end can be reached', !r.wide && r.end, r); await t.page.screenshot({ path: path.join(OUT, 'texts-360.png') }); }
  },
};
