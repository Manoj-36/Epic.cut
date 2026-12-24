// The phone's timeline page: tools, lanes and switches stand where people who come from other editors look for them.
import { Skip, sleep } from '../lib.mjs';
import { imp, load, project, put } from '../build.mjs';
const names = (t) => t.ev(() => [...document.querySelectorAll('.dock-row button')].map((b) => b.innerText.trim()));
/** Where a row or lane lies on the screen, read from the timeline itself. */
const spot = (t, what) => t.ev((w) => { const v = epic.timeline, r = document.querySelector('.tl').getBoundingClientRect(), m = v.rows.find((q) => q.kind === 'main'), x0 = v.X(0); return w === 'mute' ? { x: r.left + x0 - 33, y: r.top + v.rowY(m) + m.h / 2 } : { x: r.left + x0 + 60, y: r.top + v.laneY(w) + 17 }; }, what);
export default {
  async tools(t) {
    if (!t.d.touch) throw new Skip('phones only');
    const [a] = await imp(t, 'b_coffee.mp4'), p = project([a], 1080, 1920), c = put(p, a, { span: 4 }); await load(t, p); await t.ev(() => epic.player.seek(0)); await sleep(500);
    t.check('the tools stand in the usual order', JSON.stringify((await names(t)).slice(0, 9)) === JSON.stringify(['Edit', 'Audio', 'Text', 'Effects', 'Overlay', 'Captions', 'Filters', 'Adjust', 'Stickers']), await names(t));
    await t.ev((id) => epic.set({ sel: [id] }), c.id); await sleep(300); const n = await names(t);
    t.check('a clip has its cuts, speed, moves, sound and delete first', JSON.stringify(n.filter((x) => x !== 'Volume').slice(0, 4)) === JSON.stringify(['Split', 'Speed', 'Animation', 'Delete']), n);
    t.check('every tool is there once', new Set(n).size === n.length, n);
    await t.ev(() => epic.set({ sel: [] })); await sleep(200);
  },
  async lanes(t) {
    if (!t.d.touch) throw new Skip('phones only');
    const [a, m] = await imp(t, 'b_coffee.mp4', 'beat.wav'), p = project([a, m], 1080, 1920); put(p, a, { span: 4 }); await load(t, p); await t.ev(() => epic.player.seek(0)); await sleep(500);
    for (const [i, id] of [[0, 'audio'], [1, 'text']]) { const q = await spot(t, i); await t.page.touchscreen.tap(q.x, q.y); await sleep(500); t.check(`the empty lane opens ${id}`, (await t.ev(() => epic.get().sheet)) === id); await t.ev(() => epic.set({ sheet: null })); await sleep(400); }
    let q = await spot(t, 'mute'); await t.page.touchscreen.tap(q.x, q.y); await sleep(300);
    const muted = () => t.ev(() => epic.get().project.tracks.find((k) => k.kind === 'main').muted);
    t.check('Mute clips takes the sound off the main clips', await muted()); q = await spot(t, 'mute'); await t.page.touchscreen.tap(q.x, q.y); await sleep(300); t.check('and gives it back', !(await muted()));
    await t.ev(() => epic.set({ sheet: 'rows' })); await sleep(500); await t.ui.press(/^Lock main video track/); t.check('a track can be locked in Timeline', await t.ev(() => epic.get().project.tracks.find((k) => k.kind === 'main').locked)); await t.ui.press(/^Unlock main video track/);
    put(p, m, { span: 4 }, 'audio'); await t.ev(() => epic.set({ sheet: null })); await load(t, p); await sleep(300);
    t.check('a lane goes once there is something of its kind', (await t.ev(() => epic.timeline.lanes.join())) === 'text');
  },
};
