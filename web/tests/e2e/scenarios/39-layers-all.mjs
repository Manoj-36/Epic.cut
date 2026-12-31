// Layers with nothing chosen: every layer of the whole timeline, dragged with a real pointer. Seen in the list, in the picture and in the exported file.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { OUT, exportTo, sleep } from '../lib.mjs';
import { add, imp, load, model, ops, project, put, tool } from '../build.mjs';
const W = 180, H = 320, WHERE = { main: [20, 250, 60, 40], one: [15, 25, 60, 60], two: [105, 25, 60, 60] };
/** Two red clips on the main video, overlays that play at different times, two texts that never meet, and a black and white layer over all of it. */
const scene = async (t) => {
  const [a] = await imp(t, 'b_coffee.mp4'), p = project([a], 720, 1280); put(p, a, { id: 'm1', fit: 'cover', span: 4 }); put(p, a, { id: 'm2', fit: 'cover', span: 4 });
  const small = { fit: 'cover', scale: 0.42, y: -0.32 }; put(p, a, { id: 'one', ...small, x: -0.25, span: 3 }, 'overlay', 0.2); put(p, a, { id: 'two', ...small, x: 0.25, span: 3 }, 'overlay', 0.4); put(p, a, { id: 'later', ...small, x: 0.25, span: 2 }, 'overlay', 5);
  const say = (id, start, text) => add(p, 'text', { id, start, dur: 2, y: 0.05, text: { ...model.DEFAULT_TEXT, text, color: '#ffe000' } }); say('hello', 0.5, 'Hello'); say('bye', 5.5, 'Bye'); add(p, 'fx', { id: 'mono', start: 0, dur: 8, filter: 'mono', filterAmount: 1 }); add(p, 'fx', { id: 'glow', start: 4.5, dur: 2, effect: 'glow', effectAmount: 0.6 }); ops.normalize(p); await load(t, p); await sleep(500); return p;
};
const now = (t) => t.ev(() => epic.get().project), order = async (t) => ops.layersAll(await now(t)).map((l) => (['m1', 'm2', 'one', 'two', 'later', 'hello', 'bye', 'mono', 'glow'].includes(l.clip.id) ? l.clip.id : 'new')), rows = (t) => t.ev(() => [...document.querySelectorAll('.ly-row')].map((r) => ({ k: r.dataset.row, text: r.innerText.replace(/\s+/g, ' '), grip: !!r.querySelector('.ly-grip') })));
/** How colorful each of the three places is, 0 for black and white. */
const tones = (d) => Object.fromEntries(Object.entries(WHERE).map(([k, [x, y, w, h]]) => { let s = 0; for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { const q = (j * W + i) * 4; s += Math.max(d[q], d[q + 1], d[q + 2]) - Math.min(d[q], d[q + 1], d[q + 2]); } return [k, Math.round(s / w / h)]; }));
const seen = async (t, at = 1) => tones(await t.ev(async (s, w, h) => { await T.flush(); await T.pixels(s, w, h); await new Promise((r) => setTimeout(r, 120)); return Array.from(await T.pixels(s, w, h)); }, at, W, H));
const file = async (t, name, at = 1) => { const r = await exportTo(t, null, { height: 640, fps: 10, format: 'mp4', codec: 'avc', quality: 0.8 }, name); return tones(execFileSync('ffmpeg', ['-v', 'error', '-ss', String(at), '-i', r.file, '-frames:v', '1', '-vf', `scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e8 })); };
/** Drags a row by its grip onto the middle of another, or to just above or under it. In the short list of a phone a long way takes two drags, as it does by hand. */
const calm = (t) => t.ev(async () => { let was = '', n = 0; for (let i = 0; i < 60 && n < 3; i++) { const now = [...document.querySelectorAll('.ly-row')].map((e) => Math.round(e.getBoundingClientRect().top)).join(); n = now === was ? n + 1 : 0; was = now; await new Promise((r) => setTimeout(r, 120)); } }), done = [];
const drag = async (t, key, to, where, legs = 0) => {
  await calm(t);
  const q = await t.ev((k, to) => {
    const at = (x) => document.querySelector(`.ly-row[data-row="${x}"]`), g = at(k).querySelector('.ly-grip'), b = g.closest('.insp, .sheet-body'), m = b.getBoundingClientRect(), all = [...document.querySelectorAll('.ly-row')], i = all.indexOf(at(k)), j = all.indexOf(at(to)), room = m.height - 150; let n = j;
    if (!k.includes(':')) while (Math.abs(n - i) > 1 && Math.abs(all[n].getBoundingClientRect().top - all[i].getBoundingClientRect().top) > room) n += n > i ? -1 : 1;
    const z = all[n], c = () => [z.getBoundingClientRect(), g.getBoundingClientRect()], [r, s] = c(); b.scrollTop += (Math.min(r.top, s.top) + Math.max(r.bottom, s.bottom)) / 2 - (m.top + m.bottom) / 2; const [e, f] = c();
    return { list: `${m.top}-${m.bottom}`, x: f.x + f.width / 2, y: f.y + f.height / 2, top: e.top, h: e.height, part: n !== j, down: n > i };
  }, key, to), end = q.part ? (q.down ? 'under' : 'over') : where;
  await t.ui.drag(q.x, q.y, q.x, q.top + (end === 'on' ? q.h / 2 : end === 'over' ? 3 : q.h - 3), { steps: 8, wait: 16 }); await sleep(500); await calm(t); done.push([key, to, where, legs, Object.values(q).map((v) => (typeof v === 'number' ? Math.round(v) : v)).join(), (await order(t)).join()].join(' ')); if (q.part && legs < 6) await drag(t, key, to, where, legs + 1);
};
const grey = (v) => v <= 12, bright = (v) => v >= 40;

export default {
  async wholeTimeline(t) {
    const phone = t.d.w <= 860, shot = async (n) => { if (process.env.SHOTS || process.env.EPIC_PHONE || process.env.EPIC_PC) await t.page.screenshot({ path: path.join(process.env.SHOTS ?? OUT, `layers-all-${t.d.w}-${n}.png`) }).catch(() => {}); };
    await scene(t); await t.ev(() => epic.set({ sel: [], sheet: null, inspect: 'basic' })); await sleep(300); if (phone) await tool(t, 'Layers'); else await t.ev(() => document.querySelector('.cbar [data-tool=layer]').click()); await sleep(500);
    const l = await rows(t), first = await order(t), whole = async () => JSON.stringify((await now(t)).tracks.flatMap((k) => k.clips).map((c) => [c.id, c.filter ?? '', c.effect ?? '', c.start]).sort()), begun = await whole(); t.check('nothing chosen: every layer is there, the main video last', l.length === 9 && l.map((r) => r.k).join() === first.join() && first.slice(-2).join() === 'm1,m2' && l.every((r, i) => r.grip === i < 7), l); t.check('each says when it plays', l.every((r) => /\d:\d\d(\.\d)? to \d:\d\d/.test(r.text)), l.map((r) => r.text)); await shot(1);
    const a = await seen(t); t.check('at first all is black and white', grey(a.main) && grey(a.one) && grey(a.two), a);
    // On one clip only
    await drag(t, 'mono', 'one', 'on'); const c = (await now(t)).tracks.flatMap((k) => k.clips); t.check('dropped on an overlay the filter is on it alone', c.find((x) => x.id === 'one').filter === 'mono' && !c.some((x) => x.id === 'mono') && c.filter((x) => x.filter).length === 1, c.map((x) => [x.id, x.filter])); const b = await seen(t); t.check('and so in the picture', grey(b.one) && bright(b.main) && bright(b.two), b);
    t.check('it stands under its clip in the list', (await rows(t)).some((r) => r.k === 'one:filter' && /Only on this clip/.test(r.text)), await rows(t)); await shot(2); if (!t.phone) { const f = await file(t, `layers-all-${t.d.w}-1.mp4`); t.check('and in the exported file', grey(f.one) && bright(f.main) && bright(f.two), f); }
    // To another clip, then out again to the very back
    await drag(t, 'one:filter', 'two', 'on'); const e = await seen(t); t.check('from there on another overlay', grey(e.two) && bright(e.one) && bright(e.main), e);
    await drag(t, 'two:filter', 'm1', 'over'); const o = await order(t), g = await seen(t); t.check('between the rows it is a layer again, right over the main video', o.at(-3) === 'new' && grey(g.main) && bright(g.one) && bright(g.two), [o, g]); if (!t.phone) { const f = await file(t, `layers-all-${t.d.w}-2.mp4`); t.check('and in the exported file', grey(f.main) && bright(f.one) && bright(f.two), f); }
    // Layers that never meet keep the order they are given
    const was = await order(t), low = was.indexOf('bye') > was.indexOf('hello') ? ['hello', 'bye'] : ['bye', 'hello']; await drag(t, low[0], 'later', 'under'); const n = await order(t); t.check('a text goes under an overlay it never meets, and stays', n.indexOf(low[0]) > n.indexOf('later'), [n, done.slice(-4)]);
    await drag(t, 'glow', 'hello', 'on'); t.check('an effect goes on a text', (await now(t)).tracks.flatMap((k) => k.clips).find((x) => x.id === 'hello').effect === 'glow', done.slice(-4)); await shot(3);
    await t.ev(() => document.querySelector('.ly-row[data-row=later] .ly-name').click()); await sleep(400); t.check('a tap chooses it and goes to its time', await t.ev(() => epic.get().sel[0] === 'later' && epic.player.now() >= 5 && !!document.querySelector('.ly')), await t.ev(() => [epic.get().sel, epic.player.now()]));
    await t.ui.press(/^To front$/); await sleep(300); t.check('To front counts all of them', (await order(t))[0] === 'later', await order(t)); await t.ui.press(/^Down$/); await sleep(300); t.check('Down is one row', (await order(t))[1] === 'later', await order(t));
    await t.ev(() => epic.set({ sheet: null })); for (let i = 0; i < 16 && ((await order(t)).join() !== first.join() || (await whole()) !== begun); i++) await t.ui.press(/^undo/i); await sleep(400); if (process.env.DUMP) console.log(done.join('\n')); t.check('undo brings all of it back', (await order(t)).join() === first.join() && (await whole()) === begun, await order(t));
    if (phone) { await t.ev(() => epic.set({ sel: [], sheet: 'i:layer' })); await sleep(400); const s = await t.ev(() => [...document.querySelectorAll('.ly button, .ly-grip')].filter((x) => { const r = x.getBoundingClientRect(); return r.height < 44 || r.right > innerWidth + 0.5 || r.left < -0.5; }).length); t.check('large enough for a finger, nothing past the edge', !s, s); }
    t.check('no errors', !t.errors.length, t.errors.slice(0, 3));
  },
};
