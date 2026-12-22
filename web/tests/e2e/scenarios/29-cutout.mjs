// Cutting out any object by tapping it. The red car of track-thing.mp4 drives over grey stones, so what belongs to it is
// known from its colour. Needs the files that tools/cutout-pack.mjs puts in.
import path from 'node:path';
import { imp, load, model, project, put } from '../build.mjs';
import { OUT, exportTo, skip, sleep } from '../lib.mjs';
import { H, W, paths } from '../../track/known.mjs';
const phone = (t) => t.d.w <= 860, shot = async (t, n) => { if (process.env.EPIC_SHOT) { await sleep(400); await t.page.screenshot({ path: path.join(OUT, `cut-${t.d.w}-${n}.png`) }); } };
const until = async (t, f, ms, what) => { const t0 = Date.now(); while (!(await t.ev(f))) { if (Date.now() - t0 > ms) throw new Error(`waited too long for ${what}: ${JSON.stringify(await t.ev(() => [T.toasts(), document.querySelector('.tk-job')?.textContent]))}`); await sleep(150); } return Date.now() - t0; };
const spot = (t, x, y) => t.ev((x, y, W, H) => { const b = document.querySelector('.st-frame').getBoundingClientRect(); return { x: b.x + (x / W) * b.width, y: b.y + (y / H) * b.height }; }, x, y, W, H);
const panel = async (t, id) => { await t.ev((x, p) => { epic.select(x); epic.set(p ? { sheet: 'i:cutout', inspect: 'cutout' } : { inspect: 'cutout' }); return T.flush(); }, id, phone(t)); await sleep(phone(t) ? 700 : 250); };
/** Per moment: how much of what is red stays, and how much else stays, in percent of the car's size. */
const judge = (t, was, times) => t.ev(async (was, times) => { const now = epic.get().project, out = [], w = 360, h = 640; for (const at of times) { T.load(was); const a = await T.pixels(at, w, h); T.load(now); const b = await T.pixels(at, w, h); let red = 0, kept = 0, more = 0; for (let i = 0; i < a.length; i += 4) { const r = a[i] - Math.max(a[i + 1], a[i + 2]) > 70, k = !(b[i + 1] > 200 && b[i] < 60 && b[i + 2] < 60); if (r) { red++; if (k) kept++; } else if (k) more++; } out.push([at, Math.round((kept / red) * 100), Math.round((more / red) * 100)]); } await T.flush(); return out; }, was, times);
export default {
  async object(t) {
    if (!(await t.ev(async () => { const r = await fetch('models/cutout/256/constants.json'); return r.ok && (r.headers.get('content-type') ?? '').includes('json'); }))) skip('no cut-out files here: node tools/cutout-pack.mjs --from=…');
    const [a] = await imp(t, 'track-thing.mp4'), p = project([a], W, H), c = put(p, a, { fit: 'cover', in: 1.9, span: 1.2 }); p.bg = { ...p.bg, type: 'color', color: '#00ff00' }; await load(t, p); await t.ev(() => epic.player.seek(0.3)); await panel(t, c.id);
    await t.ui.press(/^choose an object/i); await sleep(300); const [x, y, s] = paths.thing(2.2), at = await spot(t, (0.5 + x) * W, (0.5 + y + 0.004 * s) * H); await t.ui.tap(at.x, at.y); t.measure('ms to the first outline, tool included', await until(t, () => !!document.querySelector('.tk-kept'), 90000, 'the outline')); await shot(t, '1-tapped');
    const b = await spot(t, (0.5 + x) * W + 45 * s, (0.5 + y + 0.004 * s) * H); await t.ui.tap(b.x, b.y); await sleep(200); t.measure('ms for one more tap', await until(t, () => !document.body.textContent.includes('Looking…'), 60000, 'the second outline'));
    await t.ui.press(/^cut out through the clip/i); await sleep(300); t.measure('ms for 1.2 s of video', await until(t, () => !document.querySelector('.tk-job'), 160000, 'the cut-out')); await sleep(300); await shot(t, '2-done');
    const q = await t.ev(() => { const p = epic.get().project; return { c: p.tracks[0].clips[0], files: p.files, pace: localStorage.getItem('epic.track') }; }); t.measure('file', { bytes: q.files[0]?.size, pace: q.pace }); t.check('the clip has an outline of its own', q.c.cutout && q.c.matte === q.files[0]?.id && q.files[0].size < 60000, q);
    const r = await judge(t, p, [0.03, 0.3, 0.5, 0.75, 1.1]); t.measure('red kept, else kept (% of the car)', r); t.check('the car stays and the ground goes, also before the tap and after the cut', r.every(([, k, m]) => k > 82 && m < 75), r);
    const e = await exportTo(t, null, { height: 640, fps: 30, format: 'mp4', codec: 'avc', quality: 0.6 }, `cut-${t.d.w}.mp4`).catch((x) => ({ error: String(x) })); t.check('it exports', !e.error, e.error);
    await t.ui.press(/^undo/i); t.check('undo brings the ground back', !(await t.ev(() => epic.get().project.tracks[0].clips[0].matte))); void model; t.check('nothing went out, no errors', !t.outside.length && !t.errors.length, [t.outside, t.errors.slice(0, 3)]);
  },
};
