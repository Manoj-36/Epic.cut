// 3D space the way somebody does it: open the window, work out the camera, tap a place, add things, move them, go back. The film is
// made up (tests/space/film.ts), so where a place really is in every picture is known. Needs space-walk and space-cut in the media folder.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as space from '../../../src/core/space.ts';
import { imp, load, model, project, put } from '../build.mjs';
import { MEDIA, OUT, exportTo, skip, sleep } from '../lib.mjs';
const W = 720, H = 1281, FPS = 30, phone = (t) => t.d.w <= 860;
const shot = async (t, n) => { if (process.env.EPIC_SHOT) { await sleep(500); await t.page.screenshot({ path: path.join(OUT, `space-${t.d.w}-${n}.png`) }); } };
const proj = (t) => t.ev(() => epic.get().project), sel = (t) => t.ev(() => epic.get().sel.at(-1)), byId = (p, id) => model.findClip(p, id)?.clip;
const seek = async (t, s) => { await t.ev((x) => { epic.player.seek(x); return T.flush(); }, s); await sleep(150); };
const until = async (t, f, ms, what, ...a) => { const t0 = Date.now(); while (!(await t.ev(f, ...a))) { if (Date.now() - t0 > ms) throw new Error(`waited too long for ${what}`); await sleep(100); } return Date.now() - t0; };
const says = (t, s, ms = 60000) => until(t, (x) => document.body.textContent.includes(x), ms, s, s);
const spot = (t, x, y) => t.ev((x, y) => { const b = document.querySelector('.st-frame').getBoundingClientRect(); return { x: b.x + x * b.width, y: b.y + y * b.height }; }, x, y);
const scene = async (t, id) => space.readScene(await t.ev((x) => epic.player.blobs.get(x).text(), id));
const film = async (t, name) => { if (!fs.existsSync(path.join(MEDIA, `${name}.mp4`))) skip('make the film first: tests/space/film.ts'); const [a] = await imp(t, `${name}.mp4`), p = project([a], W, H), c = put(p, a, { fit: 'cover' }); await load(t, p); await seek(t, 1); return { c, truth: JSON.parse(fs.readFileSync(path.join(MEDIA, `${name}.json`), 'utf8')) }; };
const open = async (t) => { await t.ui.press(/^3D space$/, phone(t) ? 'button' : 'tab'); await sleep(400); };
const work = async (t) => { await t.ui.press(/^work out the camera$/i); await sleep(400); await shot(t, 'work'); const ms = await until(t, () => !!epic.get().project.tracks.find((k) => k.kind === 'main').clips[0].scene, 90000, 'the camera'); await sleep(300); return ms + 400; };
/** How far the middle of a thing is from the true place in every picture where that is to be seen, in points of 720. */
const miss = (p, f, c, q) => { const foot = model.mainTrack(p).clips[0], out = []; q.way.forEach((w, i) => { if (!w || w[0] < 0 || w[0] > 1 || w[1] < 0 || w[1] > 1) return; const s = (q.from + i) / FPS + 1e-3, m = space.sheetOf(p, f, c.space, foot, s), z = m && space.mapM(m, 0.5, 0.5); out.push(z ? Math.hypot((z[0] - w[0]) * W, (z[1] - w[1]) * H) : 99); }); return out; };
const share = (l) => +((100 * l.filter((v) => v <= 6).length) / l.length).toFixed(1);
/** Where a bright layer is in a drawn picture: the middle of what changes when it is switched off. */
const drawnAt = (t, id, s, w = 180, h = 320) => t.ev(async (id, s, w, h) => { const p = epic.get().project, a = await T.pixels(s, w, h), q = structuredClone(p); q.tracks = q.tracks.map((k) => ({ ...k, clips: k.clips.filter((c) => c.id !== id) })); T.load(q); const b = await T.pixels(s, w, h); T.load(p); let X = 0, Y = 0, n = 0; for (let i = 0; i < w * h; i++) { const d = Math.abs(a[i * 4] - b[i * 4]) + Math.abs(a[i * 4 + 1] - b[i * 4 + 1]) + Math.abs(a[i * 4 + 2] - b[i * 4 + 2]); if (d > 40) { X += i % w; Y += Math.floor(i / w); n++; } } return n ? [(X / n + 0.5) / w, (Y / n + 0.5) / h, n] : null; }, id, s, w, h);

export default {
  /** All of it once: how long, how exact, and that the picture shows it where the sums say. */
  async walk(t) {
    const { truth } = await film(t, 'space-walk'); await open(t); await says(t, 'Put things into the scene'); await shot(t, '1-open'); t.measure('ms to work out 5 s', await work(t)); await says(t, 'Tap a place in the picture');
    const p0 = await proj(t), f = await scene(t, model.mainTrack(p0).clips[0].scene); t.measure('scene', { kind: f.shots.map((s) => s.kind), lens: f.shots.map((s) => s.lens.toFixed(2)), left: f.shots.map((s) => s.left) }); t.check('one shot that moves', f.shots.length === 1 && f.shots[0].kind === 'moves', f.shots.length);
    await seek(t, truth[0].picture / FPS + 1e-3); const all = [], each = []; let last = '';
    for (const q of truth.filter((_, i) => i % 3 === 1)) { // straight through the engine's way of placing
      const at = await spot(t, q.x, q.y); await t.ui.tap(at.x, at.y); await sleep(120); if (!(await t.ev(() => !!document.querySelector('.sp-add button[aria-pressed=true]')))) await t.ui.press(/^sticker or shape$/i); await sleep(150); await t.ui.press(/^shapes$/i, 'tab'); await sleep(200); await t.ui.press(/^add (circle|heart|star)/i); await sleep(1800); last = await sel(t); const c = byId(await proj(t), last); t.check('it stands in the scene', !!c.space && c.start < 0.1 && c.dur > 4.5, [c.start, c.dur]);
      await t.ev(() => { const i = document.querySelector('input[type=range][aria-label^="Size"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '0.35'); i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(300); const here = byId(await proj(t), last), off0 = miss(await proj(t), f, here, q)[truth[0].picture - q.from]; if (off0 > 6) { await t.ui.press(/^on the ground$/i); await sleep(1500); } // on the ground a thing stands on the tapped spot, so its middle is above it; lying down, its middle is on it
      const m1 = miss(await proj(t), f, byId(await proj(t), last), q), n0 = truth[0].picture - q.from; each.push([share(m1), +(m1[Math.min(n0, m1.length - 1)] ?? -1).toFixed(1), +Math.max(...m1).toFixed(1), byId(await proj(t), last).space.stand, +(await t.ev(() => epic.player.time)).toFixed(2)]); all.push(...m1); await t.ui.press(/^add another$/i); await sleep(150);
    }
    t.measure('within 6 of 720', share(all)); t.check('at least 90% within 6', share(all) >= 90, { all: share(all), each });
    const p = await proj(t), c = byId(p, last), foot = model.mainTrack(p).clips[0], off = []; for (const s of [0.5, 2, 3.5, 4.8]) { const m = space.sheetOf(p, f, c.space, foot, s + 1e-3), z = m && space.mapM(m, 0.5, 0.5), g = await drawnAt(t, last, s + 1e-3); if (z && g && z[0] > 0.15 && z[0] < 0.85 && z[1] > 0.15 && z[1] < 0.85) off.push(Math.hypot((g[0] - z[0]) * W, (g[1] - z[1]) * H)); }
    t.measure('drawn against worked out', off.map((v) => +v.toFixed(1))); t.check('the engine draws it there', off.length > 1 && Math.max(...off) < 9, off); t.check('nothing went out', !t.outside.length, t.outside); t.check('no errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** Text on the ground and a picture upright; fingers; undo; back to the editor; saved and opened again; the export shows the same. */
  async things(t) {
    await film(t, 'space-walk'); await open(t); await work(t); await seek(t, 1.2); let at = await spot(t, 0.5, 0.82); await t.ui.tap(at.x, at.y); await sleep(200); await shot(t, '2-grid'); await t.ui.press(/^text$/i); await sleep(1800); const id = await sel(t); await shot(t, '3-text');
    await t.ui.press(/^on the ground$/i); await sleep(1500); for (let q = '', i = 0; i < 20; i++) { const n = byId(await proj(t), id).space.at.join(); if (n === q) break; q = n; await sleep(700); } /* on a slow phone its place is worked out for a while */ let c = byId(await proj(t), id); t.check('it lies on the ground', c.space.stand === 'ground'); await shot(t, '4-ground');
    at = await t.ev(async (x) => { const { seat } = await import('/src/ui/space/SpaceStage.tsx'); return seat(epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === x)).mid; }, id).catch(() => null);
    if (at) { const a = await spot(t, ...at), b = await spot(t, at[0] + 0.12, at[1] - 0.06), was = c.space.at.join(), n0 = await t.ev(() => epic.get().past.length); await t.ui.drag(a.x, a.y, b.x, b.y); await sleep(300); c = byId(await proj(t), id); t.check('a finger moves it', c.space.at.join() !== was); const now = await t.ev(async (x) => { const { seat } = await import('/src/ui/space/SpaceStage.tsx'); return seat(epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === x)).mid; }, id); t.check('to where the finger went', Math.hypot(now[0] - at[0] - 0.12, now[1] - at[1] + 0.06) < 0.02, now); await t.ev(async () => { (await import('/src/ui/store.ts')).undo(); }); await sleep(150); t.check('one undo takes the move back', byId(await proj(t), id).space.at.join() === was, [was, byId(await proj(t), id).space.at.join(), n0, await t.ev((x) => [epic.get().past.length, ...epic.get().past.slice(-3).map((p) => p.tracks.flatMap((k) => k.clips).find((c) => c.id === x)?.space?.at.join())], id)]); }
    t.check('the camera stays known after undo', !!model.mainTrack(await proj(t)).clips[0].scene);
    const small = await t.ev(() => [...document.querySelectorAll('.sp button, .sp input[type=range]')].filter((b) => b.getClientRects().length).map((b) => { const r = b.getBoundingClientRect(), q = getComputedStyle(b, '::before'), more = q.content !== 'none' && q.position === 'absolute' ? -2 * parseFloat(q.top || 0) : 0; return [b.textContent || b.getAttribute('aria-label'), Math.round(r.height + more), Math.round(r.right)]; })); if (phone(t)) t.check('large enough for a finger, nothing past the edge', small.every(([n, h]) => h >= 40 || /size|turn|swing|nearer/i.test(n)) && (await t.ev(() => document.documentElement.scrollWidth <= innerWidth)), small.filter(([, h]) => h < 40));
    await t.ui.press(/^done$/i); await sleep(400); t.check('back in the editor', !(await t.ev(() => epic.get().space))); await shot(t, '5-editor');
    const p = await proj(t), frames = {}; for (const s of [0.5, 2.5, 4]) frames[s] = await t.ev(async (s) => Array.from(await T.pixels(s, 180, 320)), s + 1e-3);
    const r = await exportTo(t, null, { height: 640, fps: 30, format: 'mp4', codec: 'avc', quality: 0.8 }, 'space.mp4'); const diff = Object.entries(frames).map(([s, a]) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(+s), '-i', r.file, '-frames:v', '1', '-vf', 'scale=180:320:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e8 }); let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i + 1] - b[i + 1]); return +(d / (a.length / 4)).toFixed(1); });
    t.measure('export against preview, steps of 255', diff); t.check('the export shows the same', Math.max(...diff) < 9, diff); t.check('it is still a layer of the scene', !!byId(p, id).space); t.check('no errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** Playing with two things in the scene, one with people in front. */
  async play(t) {
    await film(t, 'space-walk'); await open(t); await work(t); for (const [x, y] of [[0.4, 0.7], [0.6, 0.4]]) { const at = await spot(t, x, y); await t.ui.tap(at.x, at.y); await sleep(150); await t.ui.press(/^text$/i); await sleep(900); await t.ui.press(/^add another$/i); await sleep(150); }
    const two = await t.watch(0, 4000); t.measure('two texts in the scene', two); const p = await proj(t), flat = structuredClone(p); for (const k of flat.tracks) for (const c of k.clips) delete c.space; await load(t, flat); await sleep(500); const one = await t.watch(0, 4000); t.measure('the same texts flat', one); t.check('it plays', two.playing || two.at > 3.5, two);
  },
  /** Two shots in one file: each has a camera of its own, and a thing is seen only in its own. */
  async cut(t) {
    const { truth } = await film(t, 'space-cut'); await open(t); await work(t); const p0 = await proj(t), f = await scene(t, model.mainTrack(p0).clips[0].scene); t.check('two shots', f.shots.length === 2, f.shots.map((s) => s.t.length)); const q = truth.find((x) => x.from === 75 && x.x === 0.5), at = await spot(t, q.x, q.y); await seek(t, q.picture / FPS + 1e-3); await t.ui.tap(at.x, at.y); await sleep(150); await t.ui.press(/^text$/i); await sleep(1500);
    const id = await sel(t), c = byId(await proj(t), id); t.check('it lives in the second shot only', c.start > 2.4 && c.start < 2.6 && c.space.shot === 1, [c.start, c.space.shot]); await t.ui.press(/^free$/i); await sleep(1500); const m = miss(await proj(t), f, byId(await proj(t), id), q); t.measure('within 6 of 720', share(m)); t.check('at least 90% within 6', share(m) >= 90, share(m));
  },
  /** Cancel, and a clip that cannot carry it. */
  async stops(t) {
    await film(t, 'space-walk'); await open(t); await t.ui.press(/^work out the camera$/i); await says(t, 'Working out the camera', 5000); await sleep(600); await t.ui.press(/^cancel$/i); await sleep(400); t.check('cancelled without a word', await t.ev(() => !epic.get().toasts.length && !!document.querySelector('.sp-work .btn.primary'))); t.check('nothing was kept', !model.mainTrack(await proj(t)).clips[0].scene);
    const [a] = await imp(t, 'tiny.mp4'), p = project([a], W, H); put(p, a); await t.ui.press(/^done$/i); await load(t, p); await open(t); await t.ui.press(/^work out the camera$/i); await says(t, 'too short', 30000); await shot(t, '6-short'); t.check('says why in plain words', true);
  },
};
