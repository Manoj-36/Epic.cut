// Cutting out any object by tapping it. The red car of track-thing.mp4 drives over grey stones, so what belongs to it is
// known from its colour. Needs the files that tools/cutout-pack.mjs puts in.
import path from 'node:path';
import { imp, load, project, put } from '../build.mjs';
import { OUT, exportTo, skip, sleep } from '../lib.mjs';
import { H, W, paths } from '../../track/known.mjs';
const phone = (t) => t.d.w <= 860, shot = async (t, n) => { if (process.env.EPIC_SHOT) { await sleep(400); await t.page.screenshot({ path: path.join(OUT, `cut-${t.d.w}-${n}.png`) }); } };
const until = async (t, f, ms, what) => { const t0 = Date.now(); while (!(await t.ev(f))) { if (Date.now() - t0 > ms) throw new Error(`waited too long for ${what}: ${JSON.stringify(await t.ev(() => [T.toasts(), document.querySelector('.tk-job')?.textContent, [...document.querySelectorAll('.hint')].map((e) => e.textContent.slice(0, 70)), document.querySelectorAll('.tk-dot').length]))}`); await sleep(150); } return Date.now() - t0; };
const spot = (t, x, y) => t.ev((x, y, W, H) => { const b = document.querySelector('.st-frame').getBoundingClientRect(); return { x: b.x + (x / W) * b.width, y: b.y + (y / H) * b.height }; }, x, y, W, H);
const panel = async (t, id) => { await t.ev((x, p) => { epic.select(x); epic.set(p ? { sheet: 'i:cutout', inspect: 'cutout' } : { inspect: 'cutout' }); return T.flush(); }, id, phone(t)); await sleep(phone(t) ? 700 : 250); };
/** Per moment: how much of what is red stays, and how much else stays, in percent of the car's size. */
const judge = (t, was, times) => t.ev(async (was, times) => { const now = epic.get().project, out = [], w = 360, h = 640; for (const at of times) { T.load(was); const a = await T.pixels(at, w, h); T.load(now); const b = await T.pixels(at, w, h); let red = 0, kept = 0, more = 0; for (let i = 0; i < a.length; i += 4) { const r = a[i] - Math.max(a[i + 1], a[i + 2]) > 70, k = !(b[i + 1] > 200 && b[i] < 60 && b[i + 2] < 60); if (r) { red++; if (k) kept++; } else if (k) more++; } out.push([at, Math.round((kept / red) * 100), Math.round((more / red) * 100)]); } await T.flush(); return out; }, was, times);
/** The software graphics here count as a weak device; the high profile is meant to be a strong one. */
const strong = async (t) => { if (t.env.device === 'high') await t.ev(async () => { while (!epic.player.device) await new Promise((r) => setTimeout(r, 100)); await new Promise((r) => setTimeout(r, 3000)); epic.player.device.tier = 'high'; }); };
export default {
  async object(t) {
    if (!(await t.ev(async () => { const r = await fetch('models/cutout/256/constants.json'); return r.ok && (r.headers.get('content-type') ?? '').includes('json'); }))) skip('no cut-out files here: node tools/cutout-pack.mjs --from=…');
    const [a] = await imp(t, 'track-thing.mp4'), p = project([a], W, H), c = put(p, a, { fit: 'cover', in: 1.9, span: 1.2 }); p.bg = { ...p.bg, type: 'color', color: '#00ff00' }; await load(t, p); await t.ev(() => epic.player.seek(0.3)); await panel(t, c.id);
    await strong(t);
    await t.ui.press(/^choose an object/i); await sleep(300); const [x, y, s] = paths.thing(2.2), at = await spot(t, (0.5 + x) * W, (0.5 + y + 0.004 * s) * H); await t.ui.tap(at.x, at.y); await sleep(1200); await shot(t, '0-looking'); t.measure('ms to the first outline, tool included', await until(t, () => !!document.querySelector('.tk-kept'), 60000, 'the outline')); await shot(t, '1-tapped');
    const b = await spot(t, (0.5 + x) * W + 78 * s, (0.5 + y + 0.004 * s) * H); await t.ui.tap(b.x, b.y); await sleep(200); t.measure('ms for one more tap', await until(t, () => !document.body.textContent.includes('Looking…'), 60000, 'the second outline'));
    await shot(t, '1b-more');
    // What is shown as kept lies on the car, not where it was a moment ago.
    const on = await t.ev(() => { const e = document.querySelector('.tk-kept'), b = e.getBoundingClientRect(), f = document.querySelector('.st-frame').getBoundingClientRect(), d = e.getContext('2d').getImageData(0, 0, e.width, e.height).data; let n = 0, x = 0, y = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 100) { n++; x += (i / 4) % e.width; y += Math.floor(i / 4 / e.width); } return [(b.x + ((x / n + 0.5) / e.width) * b.width - f.x) / f.width, (b.y + ((y / n + 0.5) / e.height) * b.height - f.y) / f.height]; });
    t.check('the kept part is shown on the car', Math.hypot((on[0] - 0.5 - x) * W, (on[1] - 0.5 - y) * H) < 30, [on, x, y]);
    await t.ui.press(/^cut out through the clip/i); await sleep(300); t.measure('ms for 1.2 s of video', await until(t, () => !document.querySelector('.tk-job'), 160000, 'the cut-out')); await sleep(300); await shot(t, '2-done');
    const q = await t.ev(() => { const p = epic.get().project; return { c: p.tracks[0].clips[0], files: p.files, pace: localStorage.getItem('epic.track') }; }); t.measure('file', { bytes: q.files[0]?.size, pace: q.pace }); t.check('the clip has an outline of its own', q.c.cutout && q.c.matte === q.files[0]?.id && q.files[0].size < 60000, q);
    await t.ui.press(/^undo/i); t.check('undo brings the ground back', !(await t.ev(() => epic.get().project.tracks[0].clips[0].matte))); await t.ui.press(/^redo/i);
    const r = await judge(t, p, [0.03, 0.3, 0.5, 0.75, 1.1]); t.measure('red kept, else kept (% of the car)', r); t.check('the car stays and the ground goes, also before the tap and after the cut', r.every(([, k, m]) => k > 82 && m < 95), r);
    const e = await exportTo(t, null, { height: 640, fps: 30, format: 'mp4', codec: 'avc', quality: 0.6 }, `cut-${t.d.w}.mp4`).catch((x) => ({ error: String(x) })); t.check('it exports', !e.error, e.error);
    t.check('nothing went out, no errors', !t.outside.length && !t.errors.length, [t.outside, t.errors.slice(0, 3)]);
  },
  async picture(t) {
    if (!(await t.ev(async () => { const r = await fetch('models/cutout/256/constants.json'); return r.ok && (r.headers.get('content-type') ?? '').includes('json'); }))) skip('no cut-out files here');
    const [a] = await imp(t, 'astro.png'), p = project([a], W, H), c = put(p, a, { fit: 'contain', dur: 3, flipH: true }); p.bg = { ...p.bg, type: 'color', color: '#00ff00' }; await load(t, p); await panel(t, c.id); await strong(t); await t.ui.press(/^choose an object/i); await sleep(300);
const on = (u, v) => spot(t, (1 - u / 512) * W, H / 2 + (v / 512 - 0.5) * W), from = await on(30, 8), to = await on(425, 508);
    await t.ui.drag(from.x, from.y, to.x, to.y); await until(t, () => !!document.querySelector('.tk-kept') && !document.body.textContent.includes('Looking…'), 90000, 'the outline'); await sleep(200); const arm = await on(330, 330); await t.ui.tap(arm.x, arm.y); await sleep(300); await until(t, () => !document.body.textContent.includes('Looking…'), 60000, 'the arm'); await sleep(300);
    await shot(t, '3-picture'); await t.ui.press(/^cut it out/i); await sleep(300); await until(t, () => !document.querySelector('.tk-job'), 60000, 'the cut-out'); await sleep(400); await shot(t, '4-picture-done');
    const solid = await t.ev(async () => { const d = await T.pixels(1, 360, 640); let n = 0, s = 0; for (let y = 60; y < 170; y += 5) for (let x = 0; x < 1; x++) { const i = (Math.round(320 + (y / 512 - 0.5) * 360) * 360 + Math.round((1 - 224 / 512) * 360)) * 4; n++; if (d[i + 1] < d[i] + 25) s++; } return s / n; }); t.check('the face is solid', solid > 0.9, solid);
    const g = await t.ev(async (stay, go) => { const d = await T.pixels(1, 360, 640), gone = ([u, v]) => { const x = Math.round((1 - u / 512) * 360), y = Math.round(320 + (v / 512 - 0.5) * 360), i = (y * 360 + x) * 4; return d[i + 1] > 200 && d[i] < 60; }; return { lost: stay.filter(gone), left: go.filter((q) => !gone(q)) }; }, [[224, 110], [224, 40], [190, 70], [230, 330], [120, 330], [330, 330], [230, 450], [140, 260], [300, 250]], [[330, 60], [60, 40], [430, 60], [330, 130], [470, 250], [140, 60], [490, 40]]);
    t.check('the whole person stays, the wall, the flag and the rocket go', g.lost.length <= (t.env.device === 'high' ? 0 : 2) && g.left.length <= 1, g); t.check('no errors', !t.errors.length, t.errors.slice(0, 3));
  },
};
