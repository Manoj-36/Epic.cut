// The computer's editor: every tool of the chosen clip side by side over the timeline, its settings on the right, effects and filters on the left only.
import { Skip, sleep } from '../lib.mjs';
import { add, imp, load, project, put, text } from '../build.mjs';
const start = async (t) => {
  if (t.d.touch) throw new Skip('computers only'); const [a, m] = await imp(t, 'b_coffee.mp4', 'beat.wav'), p = project([a, m], 1080, 1920), c = put(p, a, { span: 4 }), s = put(p, m, { span: 4 }, 'audio'), x = text(p, 'Hello', { start: 0.5, dur: 2 }), f = add(p, 'fx', { effect: 'glow', start: 1, dur: 2 });
  await load(t, p); await sleep(500); return { c, s, x, f };
};
const pick = async (t, id) => { await t.ev((i) => epic.set({ sel: i ? [i] : [], inspect: 'basic' }), id); await sleep(250); }, names = (t) => t.ev(() => [...document.querySelectorAll('.cbar [data-tool]')].map((b) => b.getAttribute('aria-label').replace(/^(Split|Delete|Duplicate|Copy look|Copy|Switch off)( at the playhead)? \(.*/, '$1').replace(/ \(.*\)$/, ''))), press = async (t, id) => { await t.ev((i) => document.querySelector(`.cbar [data-tool=${i}]`).click(), id); await sleep(300); };
const head = (t) => t.ev(() => document.querySelector('.insp .px-head')?.textContent ?? document.querySelector('.insp h2')?.textContent);
export default {
  async toolsInARow(t) {
    const { c, s, x, f } = await start(t); await pick(t, c.id); const l = await names(t);
    t.check('Speed, Tracking and Remove BG stand over the timeline with the rest', ['Split', 'Delete left of the playhead', 'Delete right of the playhead', 'Delete', 'Duplicate', 'Copy', 'Freeze this frame', 'Reverse', 'Split at scene changes', 'Move to an overlay', 'Copy look', 'Switch off', 'Basic', 'Speed', 'Tracking', 'Remove BG', 'Animations', 'Sound', 'Adjust', 'Mask', 'Chroma key', 'Retouch', 'Video quality', 'Relight', 'Keyframes', 'Layers'].every((n) => l.includes(n)), l);
    t.check('no three dots and no second row of signs on the right', !(await t.ev(() => !!document.querySelector('.tbar [title^=More], .insp [role=tab][aria-label], .px-tabs')))); t.check('effects and filters only on the left', !l.some((n) => /^(Effects?|Filters?)$/.test(n)) && (await t.ev(() => ['Effects', 'Filters'].every((n) => [...document.querySelectorAll('.rail button')].some((b) => b.textContent === n)))));
    // Everything a right click offers for the clip is there as a button too.
    const r = await t.ev((id) => { const b = epic.timeline.rect(id), q = document.querySelector('.tl').getBoundingClientRect(); return { x: q.x + b.x + b.w / 2, y: q.y + b.y + b.h / 2 }; }, c.id); await t.ev(({ x, y }) => { document.elementFromPoint(x, y).dispatchEvent(new PointerEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 })); }, r); await sleep(300);
    const menu = await t.ev(() => [...document.querySelectorAll('.tl-menu button span')].map((b) => b.textContent)), same = { 'Trim start to playhead': 'Delete left of the playhead', 'Trim end to playhead': 'Delete right of the playhead' }; await t.page.keyboard.press('Escape'); t.check('the menu of a right click has nothing the row lacks', menu.length > 8 && menu.every((n) => l.includes(same[n] ?? n)), menu.filter((n) => !l.includes(same[n] ?? n)));
    for (const [id, name] of [['speed', 'Speed'], ['track', 'Tracking'], ['cutout', 'Remove BG'], ['kf', 'Keyframes'], ['basic', 'Basic']]) { await press(t, id); t.check(`${name} opens on the right`, (await head(t)) === name && (await t.ev((i) => document.querySelector(`.cbar [data-tool=${i}]`).getAttribute('aria-pressed') === 'true', id)), await head(t)); }
    await pick(t, x.id); const lt = await names(t); t.check('and none for videos', lt.includes('Text') && !lt.includes('Speed') && !lt.includes('Freeze this frame'), lt);
    await pick(t, s.id); const la = await names(t); t.check('a sound too', la.includes('Sound') && la.includes('Speed') && !la.includes('Mask'), la);
    await pick(t, f.id); const lf = await names(t); t.check('an effect on the timeline opens on its settings', lf.includes('Effect') && (await head(t)) === 'Effect', [await head(t), lf]);
    t.check('no complaints', !t.errors.length, t.errors);
  },
  async roomForAll(t) {
    const { c } = await start(t); if (!t.page.setViewport || !t.page.viewport) throw new Skip('a window of a real computer keeps its size'); const was = t.page.viewport();
    for (const [w, h, all] of [[1917, 860, true], [1680, 900, true], [1536, 730, true], [1440, 760, true], [1366, 640, true], [1280, 640, true], [1024, 700, false]]) {
      await t.page.setViewport({ ...was, width: w, height: h, deviceScaleFactor: 1 }); await sleep(350); await pick(t, c.id);
      const q = await t.ev(() => { const r = document.querySelector('.cbar-row'), b = document.querySelector('.tbar'), seen = [...r.querySelectorAll('button')].filter((e) => { const x = e.getBoundingClientRect(), y = r.getBoundingClientRect(); return x.left >= y.left - 1 && x.right <= y.right + 1; }).length; return { seen, of: r.querySelectorAll('button').length, out: b.scrollWidth - b.clientWidth, names: !!r.querySelector('.named'), high: b.offsetHeight }; });
      t.check(`${w} wide: ${all ? 'every tool in sight' : 'the rest is scrolled to'}`, (all ? q.seen === q.of : q.seen > 14) && q.out <= 0, q); if (w > 1600) t.check(`${w} wide: with their names`, q.names, q);
      if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}/desk-${w}.png` });
      if (!all) { for (let k = 0; k < 6 && (await t.ev(() => !!document.querySelector('.cbar-go.end'))); k++) { await t.ev(() => document.querySelector('.cbar-go.end').click()); await sleep(600); } t.check('the arrow reaches the last one', await t.ev(() => { const r = document.querySelector('.cbar-row').getBoundingClientRect(), e = [...document.querySelectorAll('.cbar-row button')].at(-1).getBoundingClientRect(); return e.right <= r.right + 1; })); }
    }
    await t.page.setViewport(was);
  },
  /** Without choosing a clip first: the tool takes the one under the playhead. An effect or a filter shows its strength on the right. */
  async underTheLine(t) {
    const { c } = await start(t); await pick(t, null); await t.ev(() => epic.player.seek(1)); await press(t, 'speed'); t.check('the clip under the playhead is chosen and Speed opens', (await t.ev(() => epic.get().sel[0])) === c.id && (await head(t)) === 'Speed', await head(t));
    await t.ev((i) => epic.edit((p) => { const q = p.tracks.flatMap((k) => k.clips).find((k) => k.id === i); q.effect = 'glow'; q.filter = 'mono'; }), c.id); await press(t, 'basic'); const worn = await t.ev(() => [...document.querySelectorAll('.px-worn button')].map((b) => b.textContent)); t.check('what it wears stands on top', worn.length === 2 && /Glow/.test(worn[0]) && /Mono/.test(worn[1]), worn);
    await t.ev(() => document.querySelector('.px-worn button').click()); await sleep(250); t.check('one press from its strength', (await head(t)) === 'Effect' && (await t.ev(() => /Strength/.test(document.querySelector('.insp').textContent) && document.querySelector('.rail .on').textContent === 'Effects')));
    await t.ev(() => [...document.querySelectorAll('.rail button')].find((b) => b.textContent === 'Filters').click()); await sleep(250); t.check('Filters on the left opens the strength of the one it wears', (await head(t)) === 'Filter', await head(t));
    await t.ev(() => epic.edit((p) => { for (const k of p.tracks) for (const q of k.clips) q.filter = ''; })); await sleep(250); t.check('taken off: back to the first settings', (await head(t)) === 'Basic', await head(t)); t.check('no complaints', !t.errors.length, t.errors);
  },
};
