// The two framing tools, used as a finger uses them: a close-up by tapping the picture, and a matched cut by dragging the next shot.
// SHOTS=folder keeps pictures.
import path from 'node:path';
import { imp, load, project, put } from '../build.mjs';
import { sleep } from '../lib.mjs';
const keep = async (t, name) => { if (process.env.SHOTS) await t.page.screenshot({ path: path.join(process.env.SHOTS, `${name}-${t.d.w}.png`) }); };
const box = (t) => t.ev(() => { const r = document.querySelector('.fr-stage').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
const clips = (t) => t.ev(() => epic.get().project.tracks[0].clips.map((c) => ({ id: c.id, start: c.start, dur: c.dur, x: c.x, y: c.y, scale: c.scale, crop: { ...c.crop } })));
const past = (t) => t.ev(() => epic.get().past.length);
/** The bar lies whole on the screen, does not cover the picture, and on a phone everything in it is large enough for a finger. */
const fits = async (t, what) => { const a = await t.ev(() => { const b = document.querySelector('.fr-bar').getBoundingClientRect(), s = document.querySelector('.fr-stage').getBoundingClientRect(), l = [...document.querySelectorAll('.fr-bar button')].map((e) => { const r = e.getBoundingClientRect(); return { n: e.textContent || e.title, h: Math.round(r.height), out: r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 }; }); return { out: b.left < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1, over: s.bottom - b.top > 2 && s.top < b.bottom, l, wide: document.documentElement.scrollWidth > innerWidth, tall: s.height }; });
  t.check(`${what}: the bar fits and the picture is free`, !a.out && !a.over && !a.wide && a.l.every((b) => !b.out) && a.tall > 240, a); if (t.d.w <= 860) t.check(`${what}: large enough for a finger`, a.l.every((b) => b.h >= 44), a.l.filter((b) => b.h < 44)); };
const slide = (t, label, v) => t.ev((l, x) => { const e = [...document.querySelectorAll('.fr-bar input[type=range]')].find((q) => q.getAttribute('aria-label') === l); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, x); e.dispatchEvent(new Event('input', { bubbles: true })); }, label, v);

export default {
  async closeup(t) {
    const as = await imp(t, 'uhd.mp4', 'tiny.mp4'), p = project(as, 1080, 1920), a = put(p, as[0], { span: 3, fit: 'cover' }), b = put(p, as[1], { span: 1, fit: 'cover' }); await load(t, p);
    await t.ev((id) => { epic.select(id); epic.player.seek(1); }, a.id); await sleep(500); await t.ui.press(/^Close-up$/); await sleep(300); await fits(t, 'before the tap'); const n = await past(t), r = await box(t);
    const was = await t.ev(() => T.pixels(1, 540, 960)); await t.ui.tap(r.x + r.w * 0.35, r.y + r.h * 0.6); await sleep(500); await fits(t, 'after the tap'); await slide(t, 'How close', 1.8); await sleep(300); await keep(t, 'closeup');
    t.check('says that it is sharp', /Sharp/.test(await t.ev(() => document.querySelector('.fr-bar').textContent))); t.check('nothing is written before Done', (await past(t)) === n && (await clips(t)).length === 2);
    await t.ui.press(/^Done$/); await sleep(400); const c = await clips(t); t.check('a second of close-up in the middle, one step to undo', c.length === 4 && Math.abs(c[1].start - 1) < 0.04 && Math.abs(c[1].dur - 1) < 0.04 && (await past(t)) === n + 1, c);
    // The picture is what lay around the tapped place, twice as large: compared with the picture before, enlarged by the test.
    const d = await t.ev(async (w, fx, fy) => { const W = 540, H = 960, now = await T.pixels(1.02, W, H), of = (q, x, y) => { let s = 0; for (let j = -4; j < 4; j++) for (let i = -4; i < 4; i++) s += q[(Math.min(H - 1, Math.max(0, y + j)) * W + Math.min(W - 1, Math.max(0, x + i))) * 4 + 1]; return s / 64; }; let e = 0, plain = 0, m = 0;
      for (let y = 40; y < H - 40; y += 40) for (let x = 40; x < W - 40; x += 40) { const X = Math.round(fx * W + (x - W / 2) / 1.8), Y = Math.round(fy * H + (y - H / 2) / 1.8); if (X < 4 || Y < 4 || X > W - 4 || Y > H - 4) continue; e += Math.abs(of(now, x, y) - of(w, X, Y)); plain += Math.abs(of(now, x, y) - of(w, x, y)); m++; } return { e: e / m, plain: plain / m, m }; }, was, 0.35, 0.6);
    t.measure('difference to the same place enlarged', d); t.check('shows the tapped place in the middle, 1.8 times as large', d.e < 12 && d.e < d.plain * 0.6, d);
    await t.ui.press(/^undo/i); await sleep(200); const u = await clips(t); t.check('one undo brings the shot back', u.length === 2 && u[0].crop.l === 0 && Math.abs(u[0].dur - 3) < 0.05, u);
    await t.ev((id) => { epic.select(id); }, b.id); await sleep(300); await t.ui.press(/^Close-up$/); await sleep(300); const q = await box(t); await t.ui.tap(q.x + q.w / 2, q.y + q.h / 2); await sleep(400);
    const said = await t.ev(() => document.querySelector('.fr-warn')?.textContent ?? ''); t.check('says plainly that the video is too small', /too small/.test(said), said); await keep(t, 'closeup-small'); await t.ui.press(/^Cancel$/); await sleep(200); t.check('Cancel changes nothing', (await clips(t)).length === 2 && (await t.ev(() => epic.get().mode)) === 'none');
  },
  async match(t) {
    const as = await imp(t, 'b_coffee.mp4'), p = project(as, 1080, 1920), a = put(p, as[0], { span: 2, still: true, fit: 'cover' }), b = put(p, as[0], { span: 2, still: true, fit: 'cover', x: 0.2, y: -0.1, scale: 1.25 }); await load(t, p); void a;
    const apart = () => t.ev(async () => { const at = epic.get().project.tracks[0].clips[1].start; return T.diff(await T.pixels(at - 0.05, 270, 480), await T.pixels(at + 0.05, 270, 480)); }), before = await apart();
    await t.ev((id) => { epic.select(id); epic.set({ panel: 'transitions', sheet: 'transitions' }); }, b.id); await sleep(600); await t.ui.press(/^Match the two shots$/); await sleep(1500); t.check('the tool opens', (await t.ev(() => epic.get().mode)) === 'match', await t.ev(() => [T.toasts(), epic.get().sel, epic.get().project.tracks[0].clips.map((c) => [c.kind, c.start, c.dur])])); await keep(t, 'match-start'); await fits(t, 'match'); const n = await past(t), r = await box(t), v = (await clips(t))[1];
    const cx = r.x + r.w * 0.6, cy = r.y + r.h * 0.4; await slide(t, 'Next shot size', 0.8); await sleep(150);
    await t.ui.drag(cx, cy, cx - v.x * 0.8 * r.w, cy - v.y * 0.8 * r.h); await sleep(300); await keep(t, 'match-end'); t.check('nothing is written before Done', (await past(t)) === n);
    await t.ui.press(/^Done$/); await sleep(400); const c = (await clips(t))[1], after = await apart(); t.measure('difference across the cut, before and after', [before, after]);
    t.check('the subject keeps its place within 1% and its size', Math.abs(c.x) < 0.01 && Math.abs(c.y) < 0.01 && Math.abs(c.scale - 1) < 0.01, c); t.check('the picture stands still across the cut', after < before * 0.25, [before, after]); t.check('one step', (await past(t)) === n + 1);
    await t.ui.press(/^undo/i); const u = (await clips(t))[1]; t.check('one undo', u.x === v.x && u.scale === v.scale, u);
  },
  /** The person is found by itself in both pictures. */
  async matchFace(t) {
    const as = await imp(t, 'b_astro.mp4'), p = project(as, 1080, 1920), b = (put(p, as[0], { span: 1, still: true, fit: 'cover' }), put(p, as[0], { span: 1, still: true, fit: 'cover', x: 0.12, y: 0.05, scale: 1.2 })); await load(t, p);
    await t.ev((id) => { epic.select(id); epic.set({ panel: 'transitions', sheet: 'transitions' }); }, b.id); await sleep(600); await t.ui.press(/^Match the two shots$/); await sleep(300); await t.ui.press(/^Find person$/);
    for (let i = 0; i < 100 && (await t.ev(() => /Looking/.test(document.querySelector('.fr-bar')?.textContent ?? ''))); i++) await sleep(300); await keep(t, 'match-face'); await t.ui.press(/^Done$/); await sleep(300); const c = (await clips(t))[1];
    t.measure('left over after finding', c); t.check('within 3% of the place and 10% of the size', Math.abs(c.x) < 0.03 && Math.abs(c.y) < 0.03 && Math.abs(c.scale - 1) < 0.1, [c, await t.ev(() => T.toasts())]);
  },
};
