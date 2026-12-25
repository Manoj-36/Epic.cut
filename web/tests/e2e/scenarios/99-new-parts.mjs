// Faults found by going through everything that came in on 24 December as a beginner would, so that they stay away.
import { imp, load, project, put } from '../build.mjs';
import path from 'node:path';
import { MEDIA, skip, sleep } from '../lib.mjs';
const phone = (t) => t.d.w <= 860;
const ready = async (t, n = 1) => { const [a] = await imp(t, 'code.mp4'), p = project([a], 1080, 1920), cs = Array.from({ length: n }, (_, i) => put(p, a, { in: i * 2, span: 2 })); await load(t, p); await t.ev(() => epic.player.seek(1)); await sleep(400); return cs; };
/** Which part of a thing on the screen can be seen, in its scrolling row: 1 is all of it. */
const seenOf = (t, sel) => t.ev((q) => { const e = document.querySelector(q); if (!e) return 0; const b = e.getBoundingClientRect(), r = e.parentElement.getBoundingClientRect(); return (Math.min(b.right, r.right) - Math.max(b.left, r.left)) / b.width; }, sel);
export default {
  /** The slider for the strength was 77 points wide on a phone, and the chosen group slid out of its row with the first pick. */
  async effectBar(t) {
    if (!phone(t)) skip('phones only'); await ready(t); await t.ev(() => localStorage.clear()); await t.ui.press(/^effects$/i); await sleep(300); const two = await t.ui.names(); t.check('effects for the picture and for people have a way each', two.includes('Video effects') && two.includes('Body effects'), two); await t.ui.press(/^body effects$/i); await sleep(500);
    const tabs = () => t.ev(() => [...document.querySelectorAll('.fx-tabs button')].map((b) => b.textContent)), body = await tabs(); t.check('those for people have tabs of their own', body.includes('Clone') && body.includes('Eyes') && !body.includes('Frames'), body);
    await t.ev(() => epic.set({ sheet: 'fx' })); await sleep(300); await t.ui.press(/^video effects$/i); await sleep(500);
    const four = await t.ev(() => { const l = [...document.querySelectorAll('.fx-grid .tile')].slice(0, 5).map((e) => e.getBoundingClientRect()); return { row: l.filter((r) => r.top === l[0].top).length, wide: l[0].width / innerWidth, line: document.querySelector('.sheet .btn[title=Done]').getBoundingClientRect().top }; }); t.check('four pictures to a row, each a fifth of the screen', four.row === 4 && four.wide > 0.185 && four.wide < 0.215, four);
    await t.ui.press(/^frames$/i); await sleep(300); await t.ui.press(/^colour frame$/i); await sleep(700);
    const s = await t.ui.need(/^strength$/i, 'slider'); t.measure('points for the slider', Math.round(s.w)); t.check('the slider has room for a thumb', s.w >= (t.d.w < 380 ? 105 : 135), s.w); t.check('the chosen group stays in sight', (await seenOf(t, '.fx-tabs .on')) > 0.98, await seenOf(t, '.fx-tabs .on'));
  },
  /** Stop, in the note while a face is looked for, ran against the round edge. */
  async stopFits(t) {
    await ready(t); await t.ev(async () => { const { put } = await import('/src/ui/track/track.ts'); put({ wear: { id: 'x', say: 'Finding the person first, once for this clip' } }); }); await sleep(300);
    const r = await t.ev(() => { const p = document.querySelector('.ct-wear').getBoundingClientRect(), b = document.querySelector('.ct-wear button'), q = document.createRange(); q.selectNodeContents(b); return { left: p.right - q.getBoundingClientRect().right, w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height }; });
    t.check('Stop keeps clear of the edge', r.left >= 12, r); t.check('and is large enough for a thumb', r.w >= 44 && r.h >= 44, r);
  },
  /** The close-up said 1.7× is sharp and, beside it, that only 1.6× is. The same went for "As close as stays sharp". */
  async closeUpNumber(t) {
    const [c] = await ready(t); await t.ev((id) => epic.select(id), c.id); await sleep(300); if (phone(t)) await t.ui.press(/^close-up$/i); else await t.ev(async (id) => { const { startDetail } = await import('/src/ui/stage/framing.ts'); startDetail(epic.get().project.tracks.flatMap((k) => k.clips).find((q) => q.id === id)); }, c.id); await sleep(500);
    const at = await t.ev(() => { const b = document.querySelector('.st-frame').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }); await t.ui.tap(at.x, at.y); await sleep(500); const read = () => t.ev(() => { const w = document.querySelector('.fr-bar [role=status]').textContent; return { now: parseFloat(document.querySelector('.fr-bar .num').value), most: parseFloat(w.match(/([\d.]+)×/)?.[1]), sharp: w.startsWith('Sharp'), w }; });
    let r = await read(); t.check('what is called sharp is not above the most', !r.sharp || r.now <= r.most, r); const b = await t.ui.box(/^as close as stays sharp$/i); if (b) { await t.ui.press(/^as close as stays sharp$/i); await sleep(300); r = await read(); t.check('the button goes to exactly that number', r.sharp && r.now === r.most, r); } await t.ui.press(/^cancel$/i);
  },
  /** Two rows of buttons above the transitions left half a row of them in sight. */
  async transitionsInSight(t) {
    if (!phone(t)) skip('phones only'); await ready(t, 3); await t.ui.press(/^transitions$/i); await sleep(700); const r = await t.ev(() => { const l = [...document.querySelectorAll('.fx-grid .tile')], b = l[1].getBoundingClientRect(), m = [...document.querySelectorAll('.fx-match .btn')].map((e) => ({ w: e.scrollWidth - e.clientWidth, h: e.getBoundingClientRect().height, y: e.getBoundingClientRect().y })); return { tile: b.bottom, end: document.querySelector('.sheet').getBoundingClientRect().bottom, m }; });
    const short = t.d.h < 700; t.measure('a tile reaches below the edge by', Math.round(r.tile - r.end)); t.check(short ? 'the pictures of a row can be seen, on a very short screen without all of their names' : 'a whole row of transitions can be seen', r.tile <= r.end + (short ? 40 : 1), r); t.check('both ways to match stand in one row, uncut', r.m.length === 2 && r.m[0].y === r.m[1].y && r.m.every((b) => b.w <= 0 && b.h >= 40), r.m);
  },
  /** "Project 1" was shown as "Projec…" on every phone. */
  nameFits: Object.assign(async (t) => { if (!phone(t)) skip('phones only'); await t.ui.press(/^start empty$/i); await t.page.waitForFunction(() => document.querySelector('.pname')); await sleep(400); const r = await t.ev(() => { const e = document.querySelector('.pname'); return [e.textContent, e.scrollWidth, e.clientWidth]; }); t.check('the name of a new project is readable', r[1] <= r[2] || t.d.w < 380, r); }, { open: { editor: false } }),
  /** Of the ways of an effect only the first was to be seen, and the settings lay over the groups, with no way on. */
  async settingsMakeWay(t) {
    if (!phone(t)) skip('phones only'); await ready(t); await t.ui.press(/^effects$/i); await sleep(300); await t.ui.press(/^video effects$/i); await sleep(700); await t.ui.press(/^frames$/i); await sleep(400); await t.ui.press(/^colour frame$/i); await sleep(600); await t.ui.press(/^more settings$/i); await sleep(400);
    const w = await t.ev(() => { const b = document.querySelector('.fx-sets .chips'), l = [...b.children].map((x) => x.getBoundingClientRect()), r = b.getBoundingClientRect(); return { n: l.length, second: l[1].right <= r.right + 1, end: r.right }; }); t.check('the second way can be read whole', w.second, w);
    const top = await t.ev(() => { const bar = document.querySelector('.fx-bar'), on = document.querySelector('.fx-grid .tile.on').getBoundingClientRect(), y = bar.getBoundingClientRect().top, head = document.querySelector('.fx-top').getBoundingClientRect().bottom, name = document.querySelector('.fx-bar-top b').getBoundingClientRect().height; bar.scrollTop = 1e4; const l = [...document.querySelectorAll('.fx-sets .slider, .fx-sets .swatch')].at(-1).getBoundingClientRect(), r = { over: l.bottom - document.querySelector('.sheet').getBoundingClientRect().bottom, name, seen: (Math.min(on.bottom, y) - Math.max(on.top, head)) / on.height }; bar.scrollTop = 0; return r; });
    t.check('every setting can be reached, with the name of the effect', top.over <= 0 && top.name > 0, top); t.check('and the chosen picture stays in sight above them', top.seen > (t.d.h < 700 ? 0.6 : 0.97), top);
    await t.ui.press(/^fewer settings$/i); await sleep(500); const on = await t.ui.need(/^colour frame$/i); t.check('back at the list, at the chosen one', !on.covered, on.by); await t.ui.press(/^texture$/i); await sleep(400); const b = await t.ui.need(/^stained glass$/i); t.check('another group shows its effects', !b.covered, b.by);
  },
  /** From a layer over everything onto the clip in the picture and back, each one step to undo. */
  async effectMoves(t) {
    if (!phone(t)) skip('phones only'); const [a] = await ready(t); await t.ev(() => epic.player.seek(0.5)); await t.ui.press(/^effects$/i); await sleep(400); await t.ui.press(/^video effects$/i); await sleep(900); await t.ui.press(/^glow$/i); await sleep(600);
    const now = () => t.ev((id) => { const c = epic.get().project.tracks.flatMap((k) => k.clips); return { layers: c.filter((q) => q.kind === 'fx').map((q) => q.effect), clip: c.find((q) => q.id === id).effect, steps: epic.get().past.length }; }, a.id);
    const one = await now(); t.check('it starts as a layer', one.layers[0] === 'glow' && !one.clip, one); await t.ev(() => [...document.querySelectorAll('.fx-tile')].find((e) => e.title === 'Glow').click()); await sleep(500);
    await t.ui.press(/^this clip$/i); await sleep(600); const two = await now(); t.check('then it is on the clip, in one step', !two.layers.length && two.clip === 'glow' && two.steps === one.steps + 1, two);
    if (!(await t.ui.box(/^over everything$/i))) await t.ui.press(/^more settings$/i); await sleep(400); await t.ui.press(/^over everything$/i); await sleep(600); const three = await now(); t.check('and back', three.layers[0] === 'glow' && !three.clip && three.steps === two.steps + 1, three);
  },
  /** The tools of a chosen clip opened while the picture showed another one, so nothing seemed to happen. */
  async showsWhatIsEdited(t) {
    if (!phone(t)) skip('phones only'); const [a, b] = await ready(t, 2); void b; await t.ev((id) => { epic.player.seek(3); epic.select(id); }, a.id); await sleep(400); await t.ui.press(/^effects$/i); await sleep(500); const r = await t.ev((id) => { const c = epic.get().project.tracks.flatMap((k) => k.clips).find((q) => q.id === id); return [epic.player.now(), c.start, c.start + c.dur]; }, a.id); t.check('the playhead went to the chosen clip', r[0] >= r[1] && r[0] < r[2], r);
  },
  /** After choosing the first videos a phone showed the tools of one clip, and Audio, Text and Captions were out of sight. */
  allToolsAfterImport: Object.assign(async (t) => {
    if (!phone(t)) skip('phones only'); await t.page.waitForFunction(() => /Choose clips/.test(document.body.textContent)); await sleep(500); const [c] = await Promise.all([t.page.waitForFileChooser({ timeout: 20000 }), t.ui.press(/^choose clips$/i)]); await c.accept([path.join(MEDIA, 'code.mp4')]);
    await t.page.waitForFunction(() => epic.get().view === 'editor' && epic.get().project.tracks[0].clips.length && !epic.get().importing.length, { timeout: 60000 }); await sleep(700); for (const re of [/^audio$/i, /^text$/i, /^effects$/i, /^captions$/i]) t.check(`${re.source} is there`, !!(await t.ui.box(re))); t.check('no clip is chosen', (await t.ev(() => epic.get().sel.length)) === 0);
  }, { open: { editor: false } }),
};
