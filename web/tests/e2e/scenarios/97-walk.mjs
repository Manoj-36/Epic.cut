// Faults found by walking through the app by hand, so that they stay away.
import { imp, load, project, put } from '../build.mjs';
import { skip, sleep } from '../lib.mjs';
const ready = async (t) => { const [a] = await imp(t, 'code.mp4'), p = project([a], 1080, 1920); put(p, a); await load(t, p); await t.ev(() => epic.player.seek(2)); await sleep(500); };
const tool = async (t, n) => { await t.ev(() => epic.set({ sel: [], sheet: null })); await sleep(150); await t.ui.press(new RegExp(`^${n}$`, 'i')); await sleep(500); };
export default {
  /** A sticker or a title that flies in was not to be seen right after it was added, only its handles in one heap. */
  async addedIsSeen(t) {
    for (const [n, re] of [['Stickers', /^add curved arrow/i], ['Text', /^add headline/i]]) {
      await ready(t); const before = await t.ev(() => T.pixels(epic.player.now(), 90, 160).then((d) => [...d]));
      await tool(t, n); await t.ui.press(re); await sleep(700);
      const r = await t.ev(async (was) => { const c = epic.get().project.tracks.flatMap((k) => k.clips).find((x) => x.kind !== 'video'), d = await T.pixels(epic.player.now(), 90, 160); return { diff: T.diff(d, was), now: epic.player.now(), start: c.start, end: c.start + c.dur }; }, before);
      const still = await t.ev(async (x) => { const d = epic.get().project, bare = structuredClone(d); bare.tracks = bare.tracks.filter((k) => k.kind === 'main'); epic.load(bare); return T.diff(await T.pixels(x, 90, 160), await (epic.load(d), T.flush(), T.pixels(x, 90, 160))); }, r.now);
      t.check(`${n}: what was added is on the picture`, still > 0.8, { ...r, still }); t.check(`${n}: the playhead is still on it`, r.now >= r.start && r.now < r.end, r);
    }
  },
  /** The button on a cut covers the edges of both clips. Dragging there trims, a click still opens the transitions. */
  async edgeUnderCutButton(t) {
    if (t.d.touch) skip('on phones the button makes way for the chosen clip'); const [a] = await imp(t, 'code.mp4'), p = project([a], 1080, 1920), cs = [0, 1, 2].map((i) => put(p, a, { in: i, span: 3 })); await load(t, p); await sleep(500);
    const at = await t.ev((id) => { epic.set({ sel: [id] }); const r = epic.timeline.rect(id), h = document.querySelector('.tl').getBoundingClientRect(); return { x: h.x + r.x + r.w, y: h.y + r.y + r.h / 2, z: epic.timeline.zoom }; }, cs[1].id); await sleep(300);
    await t.ui.drag(at.x - 3, at.y, at.x - 3 - at.z, at.y, { steps: 14 }); await sleep(300); const s = await t.ev(() => [epic.get().project.tracks[0].clips.map((c) => +c.dur.toFixed(2)), epic.get().past.length]);
    t.check('the chosen clip got shorter by what was dragged', Math.abs(s[0][1] - 2) < 0.15 && s[0][0] === 3 && s[0][2] === 3, s); t.check('one step to undo', s[1] === 1, s);
    const cut = await t.ev((id) => { const r = epic.timeline.rect(id), h = document.querySelector('.tl').getBoundingClientRect(); return { x: h.x + r.x, y: h.y + r.y + r.h / 2 }; }, cs[1].id); await t.ui.tap(cut.x, cut.y); await sleep(400); t.check('a click on the button opens the transitions', (await t.ev(() => epic.get().panel)) === 'transitions', await t.ev(() => epic.get().panel));
  },
  async sidewaysBar(t) {
    if (!t.d.touch) skip('phones only'); await ready(t); await t.page.setViewport({ width: Math.max(640, t.d.h), height: t.d.w, deviceScaleFactor: t.d.dpr, hasTouch: true, isMobile: true }); await sleep(700);
    const over = await t.ev(() => { const box = (q) => document.querySelector(q)?.getBoundingClientRect(), a = box('.tp-time'), b = box('.tp-play'); return a && b ? Math.min(a.right - b.left, b.right - a.left, a.bottom - b.top, b.bottom - a.top) : null; }); t.check('the time stays clear of the play button', over !== null && over <= 0, over);
  },
  async leavingClosesThePanel(t) { if (!t.d.touch) skip('phones only'); await ready(t); await tool(t, 'Audio'); await t.ev(() => document.querySelector('[aria-label="All projects"]').click()); await sleep(300); t.check('no panel waits for the next visit', (await t.ev(() => epic.get().sheet)) === null); },
  /** With no room left the file works, the sign says it is not kept, and it is kept once there is room. */
  async noRoomLeft(t) {
    const origin = new URL(t.front.url).origin, quota = (quotaSize) => t.cdp.send('Storage.overrideQuotaForOrigin', { origin, ...(quotaSize ? { quotaSize } : {}) }), sign = () => t.ev(() => document.querySelector('.pstate')?.textContent);
    if (!(await t.ev(() => !!document.querySelector('.pstate')))) skip('no project bar'); await quota(900000);
    try {
      await t.ev(() => { window.__adding = T.imp('hd.mp4', 'code.mp4').then((as) => epic.addAssets(as, 'main', 0)); }); await t.page.waitForFunction(() => { const x = epic.get().toasts.find((q) => /keep|kept/.test(q.text)); if (!x) return false; window.__act = x.action; window.__said = [[x.text, x.action?.label]]; return true; }, { timeout: 40000 }); await t.page.waitForFunction(() => epic.get().project.tracks[0].clips.length > 1, { timeout: 40000 }); await sleep(500);
      const said = await t.ev(() => window.__said); t.check('says so and offers to make room', said.some(([a, b]) => /Not enough space/.test(a) && b === 'Free up space'), said); t.check('the sign does not claim everything is kept', /could not be kept/.test(await sign()), await sign());
      const l = await t.ev(() => T.look(1)); t.check('the clip can still be edited', l.sd > 4, l);
      await quota(0); await t.ev(() => window.__act.run()); // the note may be gone by now on a busy computer await t.page.waitForFunction(() => document.querySelector('.pstate')?.textContent === 'Saved on this device', { timeout: 60000 }).catch(() => {}); t.check('with room again it is kept', (await sign()) === 'Saved on this device', await sign());
    } finally { await quota(0); }
  },
};
