// The phone's editor: five tools that follow what is chosen, More, the blue Add piece, folded layers and the scissors on the playhead.
import { Skip, sleep } from '../lib.mjs';
import { add, imp, load, project, put, text, tools } from '../build.mjs';
/** Panels slide in: a tap waits until they stand. */
const press = async (t, re, role) => { await t.ui.press(re, role); await sleep(450); await t.ev(() => Promise.all(document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime < 1000).map((a) => a.finished)).then(() => 0)); };
const lens = (t) => t.ev(() => epic.get().project.tracks.map((k) => [k.kind, k.clips.map((c) => +c.dur.toFixed(2))]));
const main = async (t) => (await lens(t)).find((k) => k[0] === 'main')[1];
const place = (t) => t.ev(() => { const r = document.querySelector('.dock-add').getBoundingClientRect(); return [r.x, r.y, r.width].map(Math.round).join(); });
const at = (t, id) => t.ev((i) => { const r = epic.timeline.rect(i), b = document.querySelector('.tl').getBoundingClientRect(); return { x: b.x + r.x, y: b.y + r.y, w: r.w, h: r.h }; }, id);
const full = async (t) => { const [a, m] = await imp(t, 'b_coffee.mp4', 'beat.wav'), p = project([a, m], 1080, 1920), c = put(p, a, { span: 4 }), s = put(p, m, { span: 4 }, 'audio'), x = text(p, 'Hello', { start: 0.5, dur: 2 }), f = add(p, 'fx', { effect: 'glow', start: 1, dur: 2 }); await load(t, p); await t.ev(() => epic.player.seek(1.5)); await sleep(700); return { p, c, s, x, f }; };
const phones = (t) => { if (!t.d.touch) throw new Skip('phones only'); };
export default {
  async tools(t) {
    phones(t); const { c, s, x, f } = await full(t), here = await place(t);
    let n = await tools(t); t.check('five signs in the row while nothing is chosen', n.row.join() === 'Captions,Filters,Adjust,Format,More', n.row); t.check('every tool is there once', new Set(n.all).size === n.all.length, n.all);
    for (const [k, id, want] of [['clip without sound', c.id, 'Split,Speed,Filters,Animate,Delete,More'], ['text', x.id, 'Edit text,Animate,Split,Duplicate,Delete,More'], ['sound', s.id, 'Volume,Speed,Split,Duplicate,Delete,More'], ['effect', f.id, 'Effect,Filter,Adjust,Mask,Delete,More']]) {
      await t.ev((i) => epic.set({ sel: [i] }), id); await sleep(400); n = await tools(t); t.check(`the row follows a ${k}`, n.row.join() === want, n.row); t.check(`every tool of a ${k} is there once`, new Set(n.all).size === n.all.length, n.all); t.check('Add stays where it is', (await place(t)) === here);
      const out = await t.ev(() => [...document.querySelectorAll('.dock-row button span')].filter((e) => { const r = e.getBoundingClientRect(), q = document.querySelector('.dock-add').getBoundingClientRect(); return e.scrollWidth > e.parentElement.clientWidth + 5 || r.right > q.left + 8 || r.left < 0; }).map((e) => e.textContent)); t.check('every name has room', !out.length, out);
    }
  },
  async layers(t) {
    phones(t); const { x, p } = await full(t), folded = () => t.ev(() => epic.timeline.fold), pic = () => t.ev(() => Math.round(document.querySelector('.st-frame').getBoundingClientRect().height));
    t.check('starts folded', (await folded()) === 1); const big = await pic(), thin = await at(t, x.id); t.check('a text is a thin line', thin.h < 8, thin);
    await press(t, /^Layers$/); await sleep(400); t.check('Layers opens the rows', (await folded()) === 0 && (await at(t, x.id)).h > 30, await at(t, x.id)); t.check('the picture makes room', (await pic()) < big, [big, await pic()]);
    await press(t, /^Fold layers$/); await sleep(400); t.check('and folds them again', (await folded()) === 1 && (await pic()) === big);
    const q = await at(t, x.id); await t.ui.tap(q.x + q.w * 0.3, q.y + 3); await sleep(900); t.check('a tap on the line opens it and chooses the text', (await folded()) === 0 && (await t.ev(() => epic.get().sel[0])) === x.id, await t.ev(() => epic.get().sel));
    const r = await at(t, x.id); await t.ui.drag(r.x + r.w + 7, r.y + r.h / 2, r.x + r.w - 33, r.y + r.h / 2, { steps: 14 }); await sleep(300); const dur = await t.ev((i) => epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === i).dur, x.id); t.check('its edge trims it there', dur < 1.7 && dur > 0.9, dur);
    await press(t, /^undo/i); t.check('one undo brings it back', (await t.ev((i) => epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === i).dur, x.id)) === 2);
    await press(t, /^Done$/); t.check('Done chooses nothing', (await t.ev(() => epic.get().sel.length)) === 0); await load(t, p); await sleep(400); t.check('the project remembers its open layers', (await folded()) === 0);
    await press(t, /^Fold layers$/); await t.ev((i) => epic.select(i), x.id); await sleep(700); t.check('choosing a text opens the rows', (await folded()) === 0); await t.ev(() => epic.select(null)); await sleep(700); t.check('and they fold when it is left', (await folded()) === 1);
  },
  async scissors(t) {
    phones(t); const { x } = await full(t); await press(t, /^Cut here$/); t.check('with nothing chosen the clip is cut', (await main(t)).join() === '1.5,2.5', await main(t)); t.check('and nothing is chosen after it', (await t.ev(() => epic.get().sel.length)) === 0);
    await press(t, /^undo/i); t.check('one undo', (await main(t)).join() === '4', await main(t)); await t.ev((i) => epic.select(i), x.id); await sleep(600); await press(t, /^Cut here$/);
    const l = await lens(t); t.check('a chosen text is cut, the clip is not', l.find((k) => k[0] === 'text')[1].length === 2 && l.find((k) => k[0] === 'main')[1].length === 1, l); await press(t, /^undo/i); t.check('one undo', (await lens(t)).find((k) => k[0] === 'text')[1].join() === '2');
  },
  async moreAndAdd(t) {
    phones(t); await full(t); const muted = () => t.ev(() => epic.get().project.tracks.find((k) => k.kind === 'main').muted);
    await press(t, /^Mute clips$/); t.check('Mute clips takes the sound off the main clips', await muted()); await press(t, /^undo/i); t.check('undo gives it back', !(await muted()));
    await press(t, /^Hide, lock$/); await t.ui.press(/^Lock main video track/); t.check('a track can be locked', await t.ev(() => epic.get().project.tracks.find((k) => k.kind === 'main').locked)); await t.ui.press(/^Unlock main video track/); await t.ev(() => epic.set({ sheet: null })); await sleep(300);
    await press(t, /^Add$/); const n = await t.ev(() => [...document.querySelectorAll('.add-sheet button')].map((b) => b.innerText.trim())); t.check('Add offers all there is to put in', ['Video or photo', 'Sound', 'Text', 'Your voice', 'Effect', 'Sticker', 'Picture on top', 'Template'].every((w) => n.includes(w)), n);
    await press(t, /^Close$/); t.check('the same piece closes it', !(await t.ev(() => !!document.querySelector('.add-sheet'))));
    for (const [name, id] of [['Text', 'text'], ['Sound', 'audio'], ['Effect', 'effects'], ['Sticker', 'stickers']]) { await press(t, /^Add$/); await press(t, new RegExp(`^${name}$`), '.add-sheet button'); t.check(`${name} opens its panel`, (await t.ev(() => epic.get().sheet)) === id); await t.ev(() => epic.set({ sheet: null })); await sleep(350); }
  },
};
