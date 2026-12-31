// The phone's editor: one row of tools that follows what is chosen and scrolls sideways, the blue plus on the clips, folded layers and Split at the playhead.
import { Skip, sleep } from '../lib.mjs';
import { add, choose, imp, load, project, put, text, tool, tools } from '../build.mjs';
/** Panels slide in: a tap waits until they stand. */
const press = async (t, re, role) => { await t.ui.press(re, role); await sleep(450); await t.ev(() => Promise.all(document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime < 1000).map((a) => a.finished)).then(() => 0)); };
const lens = (t) => t.ev(() => epic.get().project.tracks.map((k) => [k.kind, k.clips.map((c) => +c.dur.toFixed(2))]));
const main = async (t) => (await lens(t)).find((k) => k[0] === 'main')[1];
const at = (t, id) => t.ev((i) => { const r = epic.timeline.rect(i), b = document.querySelector('.tl').getBoundingClientRect(); return { x: b.x + r.x, y: b.y + r.y, w: r.w, h: r.h }; }, id);
const full = async (t) => { const [a, m] = await imp(t, 'b_coffee.mp4', 'beat.wav'), p = project([a, m], 1080, 1920), c = put(p, a, { span: 4 }), s = put(p, m, { span: 4 }, 'audio'), x = text(p, 'Hello', { start: 0.5, dur: 2 }), f = add(p, 'fx', { effect: 'glow', start: 1, dur: 2 }); await load(t, p); await t.ev(() => epic.player.seek(1.5)); await sleep(700); return { p, c, s, x, f }; };
const phones = (t) => { if (!t.d.touch) throw new Skip('phones only'); };
export default {
  async tools(t) {
    phones(t); const { c, s, x, f } = await full(t);
    let n = await tools(t); t.check('the most used first while nothing is chosen', n.all.slice(0, 5).join() === 'Split,Captions,Filters,Adjust,Aspect ratio', n.all); t.check('the next sign is half in sight, so the row shows that it scrolls', n.half.length === 1, n); t.check('every tool is there once', new Set(n.all).size === n.all.length, n.all);
    for (const [k, id, want] of [['clip without sound', c.id, 'Split,Speed,Delete,Filters,Animations'], ['text', x.id, 'Add text,Style,Animations,Delete,Split'], ['sound', s.id, 'Volume,Fade,Delete,Split,Speed'], ['effect', f.id, 'Effect,Layers,Delete,Filter,Adjust']]) {
      await t.ev((i) => epic.set({ sel: [i] }), id); await sleep(400); n = await tools(t); t.check(`the row follows a ${k}`, n.all.slice(0, 5).join() === want, n.all); t.check(`the row of a ${k} shows that it scrolls`, (n.half.length === 1 && n.half[0] !== 'Delete') || n.all.length === n.row.length, n); t.check(`Delete of a ${k} is whole`, n.row.includes('Delete'), n.row); t.check(`every tool of a ${k} is there once`, new Set(n.all).size === n.all.length, n.all);
const out = await t.ev(() => [...document.querySelectorAll('.dock-row button')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().width < 44).map((e) => e.innerText)); t.check('every name has room', !out.length, out);
      const end = await t.ev(async () => { const r = document.querySelector('.dock-row'); r.scrollLeft = 1e5; await new Promise((f) => setTimeout(f, 100)); const e = r.lastElementChild.getBoundingClientRect(), q = document.querySelector('.dock-row').getBoundingClientRect(); return [e.right, q.right]; }); t.check('the last sign comes into sight whole', end[0] <= end[1] + 1, end);
    }
  },
  /** A clip larger than the picture: its handles stay clear of the way back and of Export. */
  async cornersAreFree(t) {
    phones(t); const { p, c } = await full(t); for (const z of [1.05, 1.25, 2]) { p.tracks.find((k) => k.kind === 'main').clips[0].scale = z; p.id += 'x'; await load(t, p); await t.ev((i) => epic.set({ sel: [i] }), c.id); await t.page.waitForFunction(() => document.querySelectorAll('.st-dot.show').length === 4, { timeout: 15000 }).catch(() => 0); await sleep(300);
      const r = await t.ev(() => { const box = (e) => { const q = e.getBoundingClientRect(); return [q.x, q.y, q.right, q.bottom]; }, tops = [document.querySelector('.top .btn'), document.querySelector('.top .go')].map(box), dots = [...document.querySelectorAll('.st-dot.show')].map(box); return { n: dots.length, hits: dots.flatMap((a) => tops.filter((b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3])), dots, tops }; });
      t.check(`at ${z} no handle lies on a button`, r.n === 4 && !r.hits.length, r); }
  },
  /** The blue handles and the clip they belong to are one piece: no dark corner between them. */
  async handlesJoin(t) {
    phones(t); const { c } = await full(t); await t.ev((i) => epic.select(i), c.id); await t.ev(() => epic.set({ zoom: 40 })); await sleep(1500); const q = await at(t, c.id);
    const r = await t.ev((x0, x1, y, h) => { const v = [...document.querySelectorAll('.tl canvas')][0], b = v.getBoundingClientRect(), k = v.width / b.width, g = v.getContext('2d'), dark = []; for (const [name, x] of [['left', x0], ['right', x1]]) for (let j = 1; j < h - 1; j += 0.5) for (let i = -5; i <= 5; i += 0.5) { const p = g.getImageData(Math.round((x + i - b.x) * k), Math.round((y + j - b.y) * k), 1, 1).data; if (p[0] < 12 && p[1] < 12 && p[2] < 12) dark.push([name, i, j]); } return { n: dark.length, some: dark.slice(0, 4) }; }, q.x, q.x + q.w, q.y, q.h);
    t.check("no gap between the handles and the clip", r.n === 0, [r, q]); if (process.env.EPIC_SHOT) await t.page.screenshot({ path: process.env.EPIC_SHOT });
  },
  async layers(t) {
    phones(t); const { x, p } = await full(t), folded = () => t.ev(() => epic.timeline.fold), rests = (v) => t.page.waitForFunction((n) => epic.timeline.fold === n, { timeout: 8000 }, v).then(() => true, () => false), pic = () => t.ev(() => Math.round(document.querySelector('.st-frame').getBoundingClientRect().height));
    t.check('starts folded', (await folded()) === 1); const big = await pic(), thin = await at(t, x.id); t.check('a text is a thin line', thin.h < 8, thin);
    await press(t, /^Layers$/); t.check('Layers opens the rows', (await rests(0)) && (await at(t, x.id)).h > 30, await at(t, x.id)); t.check('the picture makes room', (await pic()) < big, [big, await pic()]);
    await press(t, /^Fold layers$/); const again = await rests(1); await sleep(400); t.check('and folds them again', again && (await pic()) === big);
    const q = await at(t, x.id); await t.ui.tap(q.x + q.w * 0.3, q.y + 3); t.check('a tap on the line opens it and chooses the text', (await rests(0)) && (await t.ev(() => epic.get().sel[0])) === x.id, await t.ev(() => epic.get().sel));
    const r = await at(t, x.id); await t.ui.drag(r.x + r.w + 7, r.y + r.h / 2, r.x + r.w - 33, r.y + r.h / 2, { steps: 14 }); await sleep(300); const dur = await t.ev((i) => epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === i).dur, x.id); t.check('its edge trims it there', dur < 1.7 && dur > 0.9, dur);
    await press(t, /^undo/i); t.check('one undo brings it back', (await t.ev((i) => epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === i).dur, x.id)) === 2);
    const box = await t.ev(() => { const r = document.querySelector('.tl').getBoundingClientRect(); return [r.x + r.width * 0.3, r.bottom - 6]; }); await t.ev(() => epic.player.seek(0)); /* left of the first clip is nothing */ await sleep(500); await t.ui.tap(...box); t.check('a tap beside the clips chooses nothing', await t.page.waitForFunction(() => epic.get().sel.length === 0, { timeout: 3000 }).then(() => true, () => false), await t.ev((x, y) => { const e = document.elementFromPoint(x, y); return [epic.get().sel, x, y, e?.className]; }, ...box)); await load(t, p); await sleep(400); t.check('the project remembers its open layers', (await folded()) === 0);
    await press(t, /^Fold layers$/); await t.ev((i) => epic.select(i), x.id); t.check('choosing a text opens the rows', await rests(0)); await t.ev(() => epic.select(null)); t.check('and they fold when it is left', await rests(1));
  },
  async split(t) {
    phones(t); const { x, c } = await full(t); t.check('no row and no scissors between the timeline and the tools', !(await t.ev(() => document.querySelector('.under, .cut')))); t.check('Split is there with nothing chosen', (await tools(t)).row[0] === 'Split');
    await press(t, /^Split$/); t.check('with nothing chosen the clip is cut', (await main(t)).join() === '1.5,2.5', await main(t)); t.check('and nothing is chosen after it', (await t.ev(() => epic.get().sel.length)) === 0);
    await press(t, /^undo/i); t.check('one undo', (await main(t)).join() === '4', await main(t)); await t.ev((i) => epic.select(i), x.id); await sleep(600); await press(t, /^Split$/);
    const l = await lens(t); t.check('a chosen text is cut, the clip is not', l.find((k) => k[0] === 'text')[1].length === 2 && l.find((k) => k[0] === 'main')[1].length === 1, l); await press(t, /^undo/i); t.check('one undo', (await lens(t)).find((k) => k[0] === 'text')[1].join() === '2');
    await t.ev((i) => epic.select(i), c.id); await sleep(400); await press(t, /^Done$/, '.dock-back'); t.check('the arrow beside the tools leaves the clip', (await t.ev(() => epic.get().sel.length)) === 0);
  },
  async restAndAdd(t) {
    phones(t); await full(t); const muted = () => t.ev(() => epic.get().project.tracks.find((k) => k.kind === 'main').muted);
    await tool(t, 'Mute clips'); await sleep(300); t.check('Mute clips takes the sound off the main clips', await muted()); await press(t, /^undo/i); t.check('undo gives it back', !(await muted()));
    await tool(t, 'Hide, lock'); await sleep(500); await t.ui.press(/^Lock main video track/); t.check('a track can be locked', await t.ev(() => epic.get().project.tracks.find((k) => k.kind === 'main').locked)); await t.ui.press(/^Unlock main video track/); await t.ev(() => epic.set({ sheet: null })); await sleep(300);
    // The plus on the clips opens the page for choosing: what is on this device already, and the phone's own chooser. The strip shows what is chosen, in order.
    const before = (await main(t)).length; await choose(t, () => press(t, /^Add clips$/), ['astro.png', 'code.mp4'], false); const q = await t.ev(() => ({ strip: document.querySelectorAll('.pk-strip button').length, ticks: [...document.querySelectorAll('.pk-tile.on .pk-tick')].map((b) => b.textContent).sort().join(), all: document.querySelectorAll('.pk-tile').length, fits: document.querySelector('.pk').scrollWidth <= innerWidth })); t.check('what is chosen stands in the strip and is numbered', q.strip === 2 && q.ticks === '1,2' && q.all >= 4 && q.fits, q);
    await press(t, /^Videos$/, 'tab'); t.check('Videos shows no photos', await t.ev(() => ![...document.querySelectorAll('.pk-tile')].some((b) => /^astro/.test(b.getAttribute('aria-label') ?? '')))); await t.ev(() => document.querySelector('.pk-strip button').click()); await sleep(200); t.check('a tap in the strip takes one out', (await t.ev(() => document.querySelectorAll('.pk-strip button').length)) === 1);
    await press(t, /^Add \d$/); await sleep(600); t.check('Add puts it on the timeline', (await main(t)).length === before + 2 || (await main(t)).length === before + 1, await main(t)); t.check('and the page is gone', !(await t.ev(() => !!document.querySelector('.pk'))));
  },
  /** The quiet "Add audio" and "Add text" under the clips: a tap opens the panel, a drag that begins there still moves the time, and each goes once there is one. */
  async quietAdds(t) {
    phones(t); const [a, m] = await imp(t, 'b_coffee.mp4', 'beat.wav'), p = project([a, m], 1080, 1920); put(p, a, { span: 4 }); await load(t, p); await sleep(900); const box = (n) => t.ev((n) => { const e = [...document.querySelectorAll('.tl-add:not([hidden]) button:not([hidden])')].find((b) => b.textContent === n); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, n), sheet = () => t.ev(() => [epic.get().sheet, epic.get().project.tracks.flatMap((k) => k.clips).length]);
    const x = await box('Add audio'); t.check('both are there', !!x && !!(await box('Add text')), x); await t.ui.drag(x[0], x[1], x[0] - 60, x[1], { steps: 8, wait: 16 }); await sleep(700); t.check('a drag there moves the time', (await t.ev(() => epic.player.now())) > 0.3 && (await sheet())[0] === null, await sheet());
    await t.ui.tap(...(await box('Add audio'))); await sleep(700); t.check('Add audio opens the sounds', (await sheet()).join() === 'audio,1', await sheet()); await t.ev(() => epic.set({ sheet: null })); await sleep(700);
    await t.ui.tap(...(await box('Add text'))); await sleep(700); t.check('Add text opens the texts, and nothing more', (await sheet()).join() === 'text,1', await sheet()); await t.ev(() => epic.set({ sheet: null }));
    put(p, m, { span: 4 }, 'audio'); await load(t, p); await sleep(900); t.check('with a sound that one is gone', !(await box('Add audio')));
  },
  /** Text opens a short row, in the order people know: a new one, captions, stickers, templates. */
  async textRow(t) {
    if (!t.d.touch) throw new Skip('the row of a phone'); const [a] = await imp(t, 'pic.jpg'), p = project([a], 360, 640); put(p, a, { dur: 4 }); await load(t, p); await t.ev(() => epic.set({ sel: [], sheet: null })); await sleep(300);
    const names = () => t.ev(() => [...document.querySelectorAll('.dock-row button')].map((b) => b.innerText.trim())); await tool(t, 'Text'); await sleep(400); t.check('the row', (await names()).join() === 'Add text,Captions,Stickers,Text templates,3D text', await names()); if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}/${t.d.w}-textrow.png` });
    await tool(t, 'Add text'); await sleep(900); t.check('Add text puts one on the timeline', await t.ev(() => epic.get().project.tracks.some((k) => k.kind === 'text' && k.clips.length)));
    await t.ev(() => epic.set({ sel: [], sheet: null })); await sleep(300); await tool(t, 'Text'); await sleep(300); t.check('All texts, once there is one', (await names()).includes('All texts'), await names()); await tool(t, 'Text templates'); await sleep(500); t.check('templates open', (await t.ev(() => epic.get().sheet)) === 'text'); await t.ev(() => epic.set({ sheet: null })); await sleep(300); await tool(t, 'Text'); await sleep(300); await t.ui.press(/^Back to all tools$/); await sleep(300); t.check('and back', (await names()).includes('Split'), await names());
  },
};
