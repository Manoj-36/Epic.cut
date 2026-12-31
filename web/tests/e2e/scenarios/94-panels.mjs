// The computer's layout: one place to choose and one place to change. For every kind of clip, every panel on the left and every tab
// on the right, nothing may be offered on both sides. Also the heads of the tracks and the keys on the timeline, which once ran into each other.
// SHOTS=folder keeps pictures.
import path from 'node:path';
import { imp, load, model, project, put, text } from '../build.mjs';
import { skip, sleep } from '../lib.mjs';
import { EFFECTS, FILTERS } from '../../../src/core/catalog.ts';
const PANELS = ['media', 'audio', 'text', 'stickers', 'effects', 'transitions', 'captions', 'filters', 'adjust', 'templates'];
const keep = async (t, name) => { if (process.env.SHOTS) await t.page.screenshot({ path: path.join(process.env.SHOTS, `${name}.png`) }); };
/** What a side offers: tiles to choose from, by name, and sliders, by label. */
const offers = (t) => t.ev(() => { const see = (s) => { const box = document.querySelector(s), out = []; if (!box) return out;
  for (const e of box.querySelectorAll('.tile, .px-styles button, .px-stk button, .px-anims button')) { const n = (e.getAttribute('aria-label') ?? e.title ?? '').replace(/^Add | text$| style$/g, '').trim() || e.textContent.trim(); const kind = e.matches('.fx-tile') || e.querySelector('.fx-none') ? 'look' : e.closest('.px-presets, .px-styles') ? 'style' : e.closest('.px-stk') ? 'sticker' : 'tile'; if (n) out.push(`${kind} ${n}`); }
  for (const e of box.querySelectorAll('.slider')) out.push(`slider ${(e.querySelector('input[type=range]')?.getAttribute('aria-label') ?? e.textContent).trim()}`);
  for (const e of box.querySelectorAll('input[type=search], .fx-tabs')) out.push(e.matches('input') ? `search ${e.placeholder}` : `groups ${[...e.querySelectorAll('button')].map((b) => b.textContent.trim()).filter(Boolean).slice(0, 5).join(' ')}`); return out; };
  const l = see('.lib'), r = new Set(see('.insp')); return { l: l.length, r: r.size, both: [...new Set(l.filter((x) => r.has(x)))] }; });
const scene = async (t) => {
  if (t.d.w <= 860) skip('the computer layout only'); await t.page.setViewport({ width: 1913, height: 858 });
  const [a, s] = await imp(t, 'hd.mp4', 'tone.mp3'), p = project([a, s], 1080, 1920), v = put(p, a, { span: 3, effect: 'glow', effectAmount: 0.6, filter: 'none' }), w = put(p, a, { span: 3 });
  const ids = { f: FILTERS[3].id, e: EFFECTS[2].id };
  v.filter = ids.f; v.effect = ids.e;
  const x = text(p, 'Morning hills', { start: 0, dur: 2.5 }), y = text(p, 'A caption', { start: 3, dur: 2 }); y.caption = true;
  const over = (kind, c) => { const k = model.newTrack(kind); k.clips.push(c); p.tracks.push(k); return c; };
  const fx = over('fx', model.newClip('fx', { start: 3, dur: 2.5, effect: ids.e, effectAmount: 0.6 })), st = over('text', model.newClip('sticker', { start: 0, dur: 2.8, sticker: '⭐' })), au = over('audio', model.newClip('audio', { assetId: s.id, start: 0, dur: 3, span: 3 }));
  st.kf.x = Array.from({ length: 70 }, (_, i) => ({ t: i * 0.04, v: Math.sin(i / 9) * 0.2, e: 'linear' })); w.kf.x = Array.from({ length: 60 }, (_, i) => ({ t: i * 0.05, v: 0.001 * i, e: 'linear' })); void y;
  await load(t, p); await sleep(700); return { p, v, w, x, y, fx, st, au };
};
export default {
  async onceOnly(t) {
    const s = await scene(t), bad = []; let most = 0;
    for (const [name, c] of [['nothing', null], ['video', s.v], ['second video', s.w], ['text', s.x], ['caption', s.y], ['effect layer', s.fx], ['sticker', s.st], ['sound', s.au]]) {
      await t.ev((id) => epic.set({ sel: id ? [id] : [] }), c?.id); const tabs = await t.ev(() => Math.max(1, document.querySelectorAll('.cbar [data-tool].named, .cbar i ~ [data-tool]').length));
      for (let i = 0; i < tabs; i++) {
        const tab = await t.ev((n) => { const b = document.querySelectorAll('.cbar i ~ [data-tool]')[n]; b?.click(); return b?.getAttribute('aria-label') ?? ''; }, i);
        for (const panel of PANELS) { await t.ev((x) => epic.set({ panel: x }), panel); await sleep(30); const o = await offers(t); most = Math.max(most, Math.min(o.l, o.r)); if (o.both.length) bad.push(`${name}/${tab} beside ${panel}: ${o.both.slice(0, 3).join(', ')} (${o.both.length})`); }
      }
    }
    t.check('both sides were there to compare', most > 3, most); t.check('nothing is offered on both sides', !bad.length, { n: bad.length, some: bad.slice(0, 8) });
  },
  /** The way through: choose on the left, change on the right, choose another. */
  async chooseAndChange(t) {
    const s = await scene(t); await t.ev((id) => epic.set({ sel: [id], panel: 'effects', inspect: 'effect' }), s.fx.id); await sleep(2500); await keep(t, 'effect');
    const tiles = await t.ev(() => document.querySelectorAll('.lib .fx-tile').length), shown = await t.ev(() => { const b = document.querySelector('.lib').getBoundingClientRect(); return new Set([...document.querySelectorAll('.lib .fx-tile .tile-name')].map((e) => e.getBoundingClientRect()).filter((r) => r.bottom <= b.bottom).map((r) => Math.round(r.top))).size; });
    t.check('the library is on the left, with two whole rows in sight', tiles > 8 && shown >= 2, { tiles, shown }); t.check('and not on the right', !(await t.ev(() => document.querySelector('.insp .fx-tile'))));
    await t.ev(() => [...document.querySelectorAll('.lib .fx-tabs button')].find((e) => e.textContent === 'Blur').click()); await sleep(900);
    await t.ev(() => [...document.querySelectorAll('.lib .fx-tile')].find((e) => /Tilt Shift/.test(e.textContent)).click()); await sleep(200);
    const r = await t.ev((id) => ({ name: document.querySelector('.insp .fx-chosen b')?.textContent, id: epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === id)?.effect, strength: !!document.querySelector('.insp .fx-chosen .slider') }), s.fx.id);
    t.check('a tap on the left changes the layer, its settings are on the right', r.name === 'Tilt Shift' && r.strength && !!r.id, r);
    await t.ev((id) => epic.set({ sel: [id], panel: 'effects', inspect: 'basic' }), s.w.id); await sleep(300); await t.ui.press(/^selected clip$/i); await sleep(200);
    await t.ev(() => document.querySelectorAll('.lib .fx-tile')[4].click()); await sleep(150);
    const w = await t.ev((id) => { const q = epic.get(); return { on: !!q.project.tracks.flatMap((k) => k.clips).find((c) => c.id === id)?.effect, layers: q.project.tracks.flatMap((k) => k.clips).filter((c) => c.kind === 'fx').length, sel: q.sel }; }, s.w.id);
    t.check('asked for on a clip, it goes onto that clip', w.on && w.layers === 1 && w.sel[0] === s.w.id, w); await keep(t, 'clip');
    await t.ui.press(/^remove this effect/i); await sleep(100); t.check('and off again', !(await t.ev((id) => epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === id)?.effect, s.w.id)));
    await t.ev((id) => epic.set({ sel: [id], panel: 'filters', inspect: 'filter' }), s.v.id); await sleep(700); await keep(t, 'filter');
    await t.ev((id) => epic.set({ sel: [id], panel: 'media', inspect: 'text' }), s.x.id); await sleep(200); await t.ui.press(/^styles$/i); await sleep(400);
    const before = await t.ev((id) => JSON.stringify(epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === id).text), s.x.id), n = await t.ev(() => epic.get().project.tracks.flatMap((k) => k.clips).length);
    await t.ev(() => document.querySelectorAll('.insp .tx-ready button')[4].click()); await sleep(200); await keep(t, 'text');
    const after = await t.ev((id) => JSON.stringify(epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === id).text), s.x.id), m = await t.ev(() => epic.get().project.tracks.flatMap((k) => k.clips).length);
    t.check('a ready style goes onto the chosen text, words kept, nothing added', before !== after && JSON.parse(after).text === 'Morning hills' && n === m, { n, m }); await t.ui.press(/^undo/i); await sleep(100); t.check('one step back undoes it', (await t.ev((id) => { return JSON.stringify(epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === id).text); }, s.x.id)) === before);
    t.check('no script errors', !t.errors.length, t.errors.slice(0, 3));
  },
  async trackHeads(t) {
    await scene(t); const r = await t.ev(() => [...document.querySelectorAll('.tl-headrow')].map((e) => { const b = e.getBoundingClientRect(), kids = [...e.querySelectorAll('button, svg')].map((k) => k.getBoundingClientRect()); return { row: e.className, out: kids.filter((k) => k.top < b.top - 3 || k.bottom > b.bottom + 3 || k.right > b.right + 1).length, lines: new Set(kids.map((k) => Math.round((k.top + k.bottom) / 2 / 3))).size, eye: Math.round(e.querySelectorAll('button')[e.querySelectorAll('button').length - 1]?.getBoundingClientRect().left) }; }));
    t.check('every track has its signs in one line inside its row', r.length >= 5 && r.every((x) => !x.out && x.lines === 1), r); t.check('and the locks stand below each other', new Set(r.map((x) => x.eye)).size === 1, r.map((x) => x.eye));
  },
};
