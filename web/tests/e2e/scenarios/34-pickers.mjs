// The pickers with their pictures while the film plays: they open, scroll and take a choice without holding the preview up.
import os from 'node:os';
import { imp, load, project, put } from '../build.mjs';
import { skip, sleep } from '../lib.mjs';
const ready = async (t) => { const [a] = await imp(t, 'hd.mp4'), p = project([a], 1080, 1920); for (let i = 0; i < 3; i++) put(p, a, { fit: 'cover' }); await load(t, p); await sleep(900); };
const said = (r) => Object.fromEntries(['fps', 'p95Gap', 'worstGap', 'soundGaps', 'longTasks', 'longestTask', 'load'].map((k) => [k, r[k]]));
const through = async (t, kind, sheet, open) => {
  await ready(t); const alone = await t.watch(0, 3500); t.measure('film alone', said(alone));
  const r = await t.watch(0, 0, async () => {
    const drawn = () => t.page.workers()[0].evaluate(() => globalThis.__shown.length), t0 = Date.now(); await t.ev(open); await t.page.waitForFunction(() => [...document.querySelectorAll('.fx-grid .tile-pic img')].filter((i) => i.complete && i.naturalWidth).length >= 6, { timeout: 60000 }); const pictures = Date.now() - t0, first = await drawn();
    await sleep(800); await t.ev(async () => { const b = document.querySelector('.fx-grid').closest('.sheet-body, .lib'); for (let i = 0; i < 24; i++) { b.scrollTop += 60; await new Promise((q) => setTimeout(q, 60)); } });
    const scrolled = await drawn(), t1 = Date.now(); await t.ev((id) => { globalThis.__was = epic.get().project; [...document.querySelectorAll('.fx-grid .fx-tile')].filter((e) => { const q = e.getBoundingClientRect(); return q.top > 0 && q.bottom < innerHeight; }).at(-1).click(); }, kind); await t.page.waitForFunction(() => epic.get().project !== __was, { timeout: 20000 }); const picked = Date.now() - t1; await sleep(1500);
    return { pictures, picked, drawn: [first, scrolled, await drawn()], ms: Date.now() - t0, live: await t.ev(() => document.querySelectorAll('.fx-grid canvas').length), tiles: await t.ev(() => document.querySelectorAll('.fx-grid .fx-tile').length) };
  });
  t.measure(`with the ${kind} open`, { ...said(r), ...r.extra }); const busy = Math.max(1, os.loadavg()[0] / os.cpus().length);
  t.check('the film goes on', r.playing, r.playing); t.check('no gaps in the sound', r.soundGaps <= alone.soundGaps, r.soundGaps); t.check('pictures come at least half as often as without the sheet', r.fps >= alone.fps * 0.5, [alone.fps, r.fps]); t.check('the page never stands still for long', r.longestTask < 500 * busy, r.longestTask); t.check('no complaints', !t.errors.length, t.errors);
};
export default {
  async filters(t) { await through(t, 'filters', 'filters', () => epic.set({ sheet: 'filters', panel: 'filters' })); },
  async effects(t) { await through(t, 'effects', 'effects', () => epic.set({ sheet: 'effects', panel: 'effects', fxBody: false })); },
  /** A sideways swipe over the pictures goes to the tab beside it, both ways, and is no tap; up and down still scrolls. */
  async swipe(t) {
    if (!t.d.touch) skip('touch screens only'); await ready(t); const on = () => t.ev(() => document.querySelector('.fx-tabs .on')?.innerText ?? '*'), box = () => t.ev(() => { const r = document.querySelector('.sheet .fx-wall').getBoundingClientRect(); return [r.x, r.y, r.width]; });
    for (const id of ['effects', 'filters']) {
      await t.ev((id) => epic.set({ sheet: id, panel: id, fxBody: false }), id); await sleep(700); const names = await t.ev(() => [...document.querySelectorAll('.fx-tabs button')].map((b) => b.innerText)), i = names.indexOf(await on()), [x, y, w] = await box(), go = async (d) => { await t.ui.drag(x + w / 2 - d * 70, y + 60, x + w / 2 + d * 70, y + 66, { steps: 8, wait: 14 }); await sleep(450); return on(); }, was = await t.ev(() => JSON.stringify(epic.get().project.tracks.map((k) => k.clips.map((c) => [c.effect, c.filter]))));
      const next = await go(-1), more = await go(-1), back = await go(1); t.check(`${id}: a swipe to the left goes on, to the right goes back`, next === names[i + 1] && more === names[i + 2] && back === names[i + 1], [names.slice(0, 4), next, more, back]);
      t.check(`${id}: the pictures stand still afterwards`, await t.ev(() => { const e = document.querySelector('.fx-wall'); return !e.style.transform && !e.style.opacity; })); t.check(`${id}: nothing was chosen by it`, was === (await t.ev(() => JSON.stringify(epic.get().project.tracks.map((k) => k.clips.map((c) => [c.effect, c.filter]))))));
      const top = await t.ev(() => { const b = document.querySelector('.sheet-body'); b.scrollTop = 0; return b.scrollHeight - b.clientHeight; }); if (top > 60 && process.env.EPIC_PHONE !== 'ios') { /* under the tip of iOS 26 the finger is made up and scrolls nothing */ await t.ui.drag(x + w / 2, y + 120, x + w / 2 + 6, y + 20, { steps: 8, wait: 14 }); await sleep(400); t.check(`${id}: up and down still scrolls`, (await t.ev(() => document.querySelector('.sheet-body').scrollTop)) > 30); }
      const cut = await t.ev(() => [...document.querySelectorAll('.fx-tile .tile-name')].filter((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map((e) => e.innerText)); t.check(`${id}: every name is whole`, !cut.length, cut);
    }
  },
  /** One long hold-up, as when a sheet opens on a slow phone: the picture gets rougher, and must come back to its pace instead of staying slow for good. */
  async afterHoldUp(t) {
    await ready(t); const alone = await t.watch(0, 2500), w = t.page.workers()[0]; await t.ev(() => { epic.player.loop = true; epic.player.play(0); }); await sleep(800);
    await w.evaluate(() => { const e = performance.now() + 1500; while (performance.now() < e); }); await sleep(3500); const s = await t.ev(() => epic.player.stats); await t.ev(() => { epic.player.loop = false; epic.player.pause(); });
    t.measure('pictures a second before and after', [alone.fps, Math.round(s.fps)]); t.check('back to its pace after a hold-up', s.fps >= alone.fps * 0.8, [alone.fps, s.fps, s.scale]);
  },
};
