// The ready-made loops in the pickers: they show, they move, nothing out of sight is fetched, and a weak phone stays smooth.
import { imp, load, project, put } from '../build.mjs';
import fs from 'node:fs';

const LIST = JSON.parse(fs.readFileSync(new URL('../../../src/ui/panels/fx/loops.json', import.meta.url), 'utf8')), ALL = Object.keys(LIST.items);
export default {
  async loops(t) {
    const got = []; t.page.on('request', (r) => { const m = /previews\/([\w-]+)\.(still|loop)\.webp/.exec(r.url()); if (m) got.push([m[1], m[2]]); });
    const [a, b] = await imp(t, 'b_coffee.mp4', 'b_bikes.mp4'), p = project([a, b], 720, 1280), c = put(p, a, { span: 3, fit: 'cover' }), e = put(p, b, { span: 3, fit: 'cover' }); await load(t, p);
    // A computer without a screen reports no mouse: say that there is one, as every PC does.
    if (!t.d.touch) await t.ev(() => { const was = matchMedia.bind(globalThis); globalThis.matchMedia = (q) => (q.includes('hover') ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : was(q)); });
    const phone = t.d.w < 700, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const motion = (value) => t.page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value }]);
    const show = async (tab, panel, group) => {
      await t.ev(({ id, tab, panel, phone }) => epic.set(phone ? { sel: [id], sheet: panel, panel, inspect: tab } : { sel: [id], panel, inspect: tab }), { id: tab === 'trans' ? e.id : c.id, tab, panel, phone });
      await t.page.waitForSelector('.fx-tile'); await t.ev((g) => [...document.querySelectorAll('.fx-chips button')].find((x) => x.textContent.trim() === g)?.click(), group); await t.page.waitForFunction((names) => { const l = [...document.querySelectorAll('.fx-tile canvas')].filter((c) => { const r = c.getBoundingClientRect(); return names.includes(c.dataset.loop) && c.closest('.fx-tile').contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }); return l.length && l.every((c) => c.dataset.ok === '1'); }, { timeout: 25000 }, ALL).catch(() => 0); await wait(1200);
    };
    /** The ready-made tiles: which one, whether it is in sight, whether it shows its picture, and the step it plays. */
    const tiles = () => t.ev((names) => [...document.querySelectorAll('.fx-tile')].flatMap((x) => { const cv = x.querySelector('canvas'), r = x.getBoundingClientRect(), id = cv?.dataset.loop; return names.includes(id) ? [{ id, ok: cv.dataset.ok === '1', step: cv.dataset.step ?? '', on: x.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)), x: r.x + r.width / 2, y: r.y + r.height / 2 }] : []; }), ALL);
    await show('effect', 'effects', 'Clones'); let l = await tiles();
    t.check('ready-made pictures show', l.length >= 2 && l.filter((x) => x.on).every((x) => x.ok), l);
    const seen = new Set(l.map((x) => x.id)); t.check('only what the list shows was fetched', got.every(([n]) => seen.has(n)), got);
    if (t.d.touch) { const x = (await tiles()).filter((y) => y.step); t.check('on a touch screen the ones in sight play, a few at once', x.length >= 1 && x.length <= (t.d.hc <= 2 ? 2 : 4), l); }
    else {
      t.check('with a mouse nothing plays or loads by itself', !got.some(([, k]) => k === 'loop') && l.every((x) => !x.step), got);
      await t.page.mouse.move(l[0].x, l[0].y); await t.page.waitForFunction(() => document.querySelector('.fx-tile canvas[data-step]'), { timeout: 8000 }); l = await tiles(); t.check('the one under the mouse plays, alone', l.filter((x) => x.step).length === 1 && new Set(got.filter(([, k]) => k === 'loop').map(([n]) => n)).size === 1, l);
      await t.page.mouse.move(2, 2); await wait(400); t.check('it stops when the mouse leaves', (await tiles()).every((x) => !x.step));
    }
    // What the loops cost: time spent on drawing their steps, and the pace of the screen with them against the same screen when they rest.
    const pace = (ms) => t.ev(async (ms) => { const d = []; let last = performance.now(); const end = last + ms; while (last < end) { await new Promise(requestAnimationFrame); const n = performance.now(); d.push(n - last); last = n; } d.sort((x, y) => x - y); return { mid: d[d.length >> 1], late: d[Math.floor(d.length * 0.95)], frames: d.length }; }, ms);
    await t.ev(() => { const P = CanvasRenderingContext2D.prototype, was = P.putImageData; globalThis.__draws = []; P.putImageData = function (...a) { if (!this.canvas.dataset?.loop) return was.apply(this, a); const n = performance.now(); was.apply(this, a); __draws.push(performance.now() - n); }; });
    // The live pictures of the other tiles are drawn first, and that takes a weak phone some seconds: wait for quiet, then measure without, with, and without the loops.
    await motion('reduce'); let off = await pace(1500); for (let i = 0; i < 20 && off.late > 60; i++) off = await pace(1500);
    off = await pace(3000); await t.ev(() => { __draws.length = 0; }); await motion('no-preference'); if (!t.d.touch) await t.page.mouse.move(l[0].x, l[0].y);
    await wait(2000); const on = await pace(4000), draws = await t.ev(() => __draws.splice(0).sort((x, y) => x - y)); await motion('reduce'); await t.page.mouse.move(2, 2); await wait(500); const after = await pace(3000);
    // The least that anything moving can cost here: a plain square in the same place that changes colour as often.
    await t.ev(() => { const b = document.querySelector('.fx-tile canvas').getBoundingClientRect(), d = document.createElement('div'); let i = 0; d.id = 'plain'; d.style.cssText = `position:fixed;z-index:99999;left:${b.x}px;top:${b.y}px;width:${b.width}px;height:${b.height}px`; document.body.append(d); globalThis.__plain = setInterval(() => { d.style.background = i++ % 2 ? '#345' : '#543'; }, 1000 / 12); });
    await wait(1000); const plain = await pace(4000); await t.ev(() => { clearInterval(__plain); document.getElementById('plain').remove(); });
    t.measure('pace', { off, on, after, plain, steps: draws.length, stepMs: draws[draws.length >> 1] }); t.check('a step of a loop costs next to nothing', draws.length > 3 && draws[draws.length >> 1] < 4, draws.slice(-5)); t.check('the screen moves as well as without them', on.mid <= Math.max(off.mid, after.mid, plain.mid) * 1.5 + 17 && on.late <= Math.max(off.late, after.late, plain.late) * 2 + 100, { off, on, after, plain });
    got.length = 0;
    await show('trans', 'transitions', 'Camera'); await wait(500); l = await tiles(); t.check('with less motion asked for only stills show', l.length >= 1 && l.every((x) => !x.step) && !got.some(([, k]) => k === 'loop'), { l, got });
  },
};
