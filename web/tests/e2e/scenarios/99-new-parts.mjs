// Faults found by going through everything that came in on 24 December as a beginner would, so that they stay away.
import { choose, imp, load, project, put } from '../build.mjs';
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
  nameFits: Object.assign(async (t) => { if (!phone(t)) skip('phones only'); await t.ev(() => epic.set({ view: 'editor', sheet: 'project' })); await t.page.waitForSelector('.proj-sheet input'); await sleep(400); const r = await t.ev(() => { const e = document.querySelector('.proj-sheet input'); return [e.value, e.scrollWidth, e.clientWidth]; }); t.check('the name of a new project is readable', r[1] <= r[2], r); }, { open: { editor: false } }),
  /** Of the ways of an effect only the first was to be seen, and the settings lay over the groups, with no way on. */
  async settingsMakeWay(t) {
    if (!phone(t)) skip('phones only'); await ready(t); await t.ui.press(/^effects$/i); await sleep(300); await t.ui.press(/^video effects$/i); await sleep(700); await t.ui.press(/^frames$/i); await sleep(400); await t.ui.press(/^colour frame$/i); await sleep(600); await t.ui.press(/^more settings$/i); await sleep(400);
    const w = await t.ev(() => { const b = document.querySelector('.fx-sets .chips'), l = [...b.children].map((x) => x.getBoundingClientRect()), r = b.getBoundingClientRect(); return { n: l.length, second: l[1].right <= r.right + 1, end: r.right }; }); t.check('the second way can be read whole', w.second, w);
    const top = await t.ev(() => { const bar = document.querySelector('.fx-bar'), on = document.querySelector('.fx-grid .tile.on').getBoundingClientRect(), y = bar.getBoundingClientRect().top, head = document.querySelector('.fx-top').getBoundingClientRect().bottom, name = document.querySelector('.fx-bar-top b').getBoundingClientRect().height; bar.scrollTop = 1e4; const l = [...document.querySelectorAll('.fx-sets .slider, .fx-sets .swatch')].at(-1).getBoundingClientRect(), r = { over: l.bottom - document.querySelector('.sheet').getBoundingClientRect().bottom, name, seen: (Math.min(on.bottom, y) - Math.max(on.top, head)) / on.height }; bar.scrollTop = 0; return r; });
    t.check('every setting can be reached, with the name of the effect', top.over <= 0 && top.name > 0, top); t.check('and the chosen picture stays in sight above them', top.seen > (t.d.h < 700 ? 0.6 : 0.97), top);
    await t.ui.press(/^fewer settings$/i); await sleep(500); const on = await t.ui.need(/^colour frame$/i); t.check('back at the list, at the chosen one', !on.covered, on.by); await t.ui.press(/^texture$/i); await sleep(400); const b = await t.ui.need(/^stained glass$/i); t.check('another group shows its effects', !b.covered || t.d.h < 700 /* the second row begins under the bar there */, b.by);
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
    if (!phone(t)) skip('phones only'); await t.page.waitForFunction(() => /New video/.test(document.body.textContent)); await sleep(500); await choose(t, () => t.ui.press(/^new video$/i), ['code.mp4']);
    await t.page.waitForFunction(() => epic.get().view === 'editor' && epic.get().project.tracks[0].clips.length && !epic.get().importing.length, { timeout: 60000 }); await sleep(700); for (const re of [/^audio$/i, /^text$/i, /^effects$/i, /^captions$/i]) t.check(`${re.source} is there`, !!(await t.ui.box(re))); t.check('no clip is chosen', (await t.ev(() => epic.get().sel.length)) === 0);
  }, { open: { editor: false } }),
  /** A caption without a word showed its four handles in one heap, and at a cut the handles of the first clip lay over the picture of the second. */
  async handlesOnlyWhereSeen(t) {
    const [a, b] = await ready(t, 2), dots = async (want) => { await t.page.waitForFunction((n) => document.querySelectorAll('.st-dot.show').length === n, { timeout: 15000 }, want).catch(() => 0); await sleep(150); return t.ev(() => document.querySelectorAll('.st-dot.show').length); };
    await t.ev((id) => { epic.select(id); epic.player.seek(1); }, a.id); t.check('a clip in the picture has handles', (await dots(4)) === 4); await t.ev(() => epic.player.seek(2)); t.check('none at the cut, where the next clip is seen', (await dots(0)) === 0); await t.ev((id) => epic.select(id), b.id); t.check('the next clip has them there', (await dots(4)) === 4); await t.ev(() => epic.player.seek(4)); t.check('and keeps them at the very end', (await dots(4)) === 4);
    await t.ev((id) => { epic.select(id); epic.player.play(3.2); }, a.id); await t.page.waitForFunction(() => !epic.player.playing && epic.player.now() > 3.9, { timeout: 60000 }); t.check('played to the end, the first clip has none', (await dots(0)) === 0);
    const id = await t.ev(async () => { const { DEFAULT_TEXT, newClip, newTrack } = await import('/src/core/model.ts'); const c = newClip('text', { dur: 2, text: { ...structuredClone(DEFAULT_TEXT), text: '' } }); epic.edit((p) => { const k = newTrack('text'); k.clips.push(c); p.tracks.push(k); }); epic.player.seek(0.5); epic.select(c.id); return c.id; }); t.check('a text without a word has none', (await dots(0)) === 0); await t.ev((q) => epic.editClip(q, (c) => { c.text.text = 'Hi'; }), id); t.check('they come with the first word', (await dots(4)) === 4);
  },
  /** A song longer than the film gave a black ending, and nothing said so. */
  async songLongerThanFilm(t) {
    await ready(t, 1); const [song] = await imp(t, 'beat.wav'); await t.ev((a) => { epic.player.seek(0); epic.addAssets([a], 'audio'); }, song); await t.page.waitForFunction(() => epic.player.duration > 2.5, { timeout: 5000 }).catch(() => {}); await sleep(200); const len = () => t.ev(() => epic.player.duration), was = await len(); t.check('nothing is cut by itself', was > 15, was); t.check('the way out is offered at once', /longer than your video/.test((await t.ev(() => T.toasts())).join()));
    await t.ui.press(/^export$/i); await sleep(500); const b = await t.ui.need(/^end at 0?0?:?/i); t.check('the button is large enough', b.h >= 44, b.h); const past = await t.ev(() => epic.get().past.length); await t.ui.press(/^end at/i); await sleep(400); t.check('the song ends with the film', Math.abs((await len()) - 2) < 0.02, await len()); t.check('one step', (await t.ev(() => epic.get().past.length)) === past + 1); t.check('the note is gone', !(await t.ui.box(/^end at/i))); 
    await t.ev(() => epic.set({ exportOpen: false })); await sleep(500); await t.ui.press(/^undo$/i); await sleep(300); t.check('undo brings the whole song back', Math.abs((await len()) - was) < 0.02);
  },
  /** An effect chosen while the film played kept a black tile, because moving tiles rest then. */
  async tileWhilePlaying(t) {
    await ready(t, 3); await t.ev(() => epic.set({ sheet: 'effects', panel: 'effects', fxBody: false })); await sleep(500); await t.ev(() => { epic.player.loop = true; epic.player.play(0); }); await t.page.waitForFunction(() => epic.player.playing); await t.ev(() => [...document.querySelectorAll('.fx-grid .tile')].find((b) => b.title && !(b.querySelector('canvas')?.dataset.ok || b.querySelector('img')?.naturalWidth) || b.title)?.click());
    const ok = await t.page.waitForFunction(() => { const c = document.querySelector('.fx-grid .tile.on canvas'); return c?.dataset.ok || document.querySelector('.fx-grid .tile.on img')?.naturalWidth; }, { timeout: 40000 }).then(() => true, () => false); t.check('the chosen tile has its picture although the film plays', ok); await t.ev(() => { epic.player.loop = false; epic.player.pause(); });
  },
  /** A slow phone showed a black screen for many seconds after an import, without a word. */
  async pictureIsComing(t) {
    await ready(t); await t.page.waitForFunction(() => !epic.player.waits, { timeout: 60000 }); t.check('gone once the picture is there', !(await t.ev(() => !!document.querySelector('.st-coming')))); await t.ev(() => { epic.player.came = () => {}; /* as if no picture came */ epic.player.waits = performance.now(); epic.player.emit(); }); await sleep(200); t.check('nothing flashes up on a quick device', !(await t.ev(() => !!document.querySelector('.st-coming')))); await sleep(900); t.check('a slow one is told', /coming/.test(await t.ev(() => document.querySelector('.st-coming')?.textContent ?? ''))); await t.ev(() => { delete epic.player.came; epic.player.seek(0.4); }); await t.page.waitForFunction(() => !document.querySelector('.st-coming'), { timeout: 60000 }); t.check('the next picture takes the note away', true);
  },
  /** A small file was in before the card "Getting your files" was due; then the card came and stayed. And after a whole edit was laid out, a phone showed only the lines above the film. */
  async quickFileAndWholeEdit(t) {
    await ready(t); await t.ui.press(/^audio$/i); await sleep(500); const f = await t.page.evaluateHandle(() => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'audio/*'; document.body.append(i); i.addEventListener('change', () => { epic.importFiles([...i.files]); }); return i; });
    const [c] = await Promise.all([t.page.waitForFileChooser({ timeout: 20000 }), f.evaluate((i) => i.click())]); await c.accept([path.join(MEDIA, 'beat.wav')]); await t.page.waitForFunction(() => epic.get().project.assets.length > 1 || epic.get().importing.length === 0, { timeout: 60000 }); await sleep(3500); t.check('no card is left', !(await t.ev(() => !!document.querySelector('.imp'))));
    if (!phone(t)) return; await t.ui.press(/^done$/i);
    await t.ev(async () => { const { DEFAULT_TEXT, newClip, newTrack, twin } = await import('/src/core/model.ts'), old = twin(epic.get().project); epic.edit((p) => { for (const k of p.tracks) k.clips = []; }); await new Promise((r) => setTimeout(r, 300)); epic.edit((p) => { p.tracks = old.tracks; for (let i = 0; i < 9; i++) { const k = newTrack('text'); k.clips.push(newClip('text', { start: 0.2 * i, dur: 1, text: structuredClone(DEFAULT_TEXT) })); p.tracks.push(k); } }); epic.select(null); }); await sleep(900);
    const r = await t.ev(() => { const c = epic.get().project.tracks.find((k) => k.kind === 'main').clips[0], b = epic.timeline.rect(c.id), h = document.querySelector('.tl').getBoundingClientRect(); return { y: b.y, end: b.y + b.h, h: h.height }; }); t.check('the film itself is in sight', r.y >= 0 && r.end <= r.h, r);
  },
  /** The window stood still for two seconds while the browser was asked 20 times what it can write, and left out sizes that a slightly taller picture has at once. */
  async exportOpensAtOnce(t) {
    const [a] = await imp(t, 'code.mp4'), p = project([a], 1080, 1922); put(p, a, { span: 2 }); await load(t, p); await sleep(1500); await t.ev(() => { __long.length = 0; }); await t.ui.press(/^export$/i); await sleep(5000); const l = await t.ev(() => __long.map((x) => x.ms)); t.measure('longest standstill, ms', Math.max(0, ...l)); t.check('no long standstill', Math.max(0, ...l) < (t.d.cpu > 1 ? 400 : 200), l);
    const s = await t.ev(() => document.querySelector('.stops-names').innerText.split(/\s+/)); t.check('the sizes between 480p and 4K are there for a tall picture', ['720P', '1080P', '2K'].every((x) => s.includes(x)), s);
  },
  /** One step back while a tool is open: the clip stays chosen and the tool stays open. */
  async undoKeepsTheTool(t) {
    const [a] = await ready(t, 2); await t.ev((id) => { epic.select(id); }, a.id); await sleep(300); await t.ev((id) => epic.editClip(id, (c) => { c.filter = 'mono'; }), a.id); if (phone(t)) await t.ui.press(/^filters$/i); await sleep(500); await t.ui.press(/^undo$/i); await sleep(400);
    const r = await t.ev((id) => { const s = epic.get(); return { sel: s.sel.join() === id, sheet: s.sheet, filter: s.project.tracks.flatMap((k) => k.clips).find((c) => c.id === id).filter }; }, a.id); t.check('undone, with the clip still chosen', r.sel && !r.filter, r); if (phone(t)) t.check('and the tool still open', !!r.sheet, r);
  },
};
