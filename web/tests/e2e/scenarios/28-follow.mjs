// Following a face, a person or an object the way somebody does it: point at it, let it run, put things on it. The
// videos have paths that are known exactly (tests/track/known.mjs), so every place is checked in pixels.
import path from 'node:path';
import { imp, load, model, project, put, text } from '../build.mjs';
import { OUT, sleep } from '../lib.mjs';
import { H, W, paths, toPicture } from '../../track/known.mjs';
import { TIP, hands } from '../../track/hands.mjs';
const phone = (t) => t.d.w <= 860;
const shot = async (t, n) => { if (process.env.EPIC_SHOT) { await sleep(400); await t.page.screenshot({ path: path.join(OUT, `follow-${t.d.w}-${n}.png`) }); } };
const seek = async (t, s) => { await t.ev((x) => { epic.player.seek(x); return T.flush(); }, s); await sleep(120); };
const proj = (t) => t.ev(() => epic.get().project), sel = (t) => t.ev(() => epic.get().sel.at(-1)), byId = (p, id) => model.findClip(p, id)?.clip;
const panel = async (t, id) => { await t.ev((x, p) => { epic.select(x); epic.set(p ? { sheet: 'i:track', inspect: 'track' } : { inspect: 'track' }); return T.flush(); }, id, phone(t)); await sleep(phone(t) ? 700 : 250); for (let y, i = 0; i < 30; i++) { const n = await t.ev(() => document.querySelector('.sheet')?.getBoundingClientRect().top ?? 0); if (n === y) break; y = n; await sleep(120); } /* a tap on a sheet that still slides misses */ };
const until = async (t, f, ms, what, ...a) => { const t0 = Date.now(); while (!(await t.ev(f, ...a))) { if (Date.now() - t0 > ms) throw new Error(`waited too long for ${what}: ${JSON.stringify(await t.ev(() => [T.toasts(), document.querySelector('.tk-job, .wk, .wk-chip')?.textContent, [...document.querySelectorAll('.hint')].map((e) => e.textContent.slice(0, 60))]))}`); await sleep(120); } return Date.now() - t0; };
const says = (t, s, ms = 60000) => until(t, (x) => document.body.textContent.includes(x), ms, s, s);
const ran = async (t) => { await sleep(150); for (let i = 0; i < 25 && t.d.cpu > 4 && !(await t.ev(() => !!document.querySelector('.tk-job, .wk, .wk-chip'))); i++) await sleep(100); /* a slow phone takes a while to begin */ const ms = await until(t, () => !document.querySelector('.tk-job, .wk, .wk-chip'), 150000, 'the run'); await sleep(t.d.cpu > 4 ? 900 : 200); return ms; };
/** A video over the whole canvas, its Follow panel open at a moment. */
const film = async (t, name, at = 0.5) => { const [a] = await imp(t, name), p = project([a], W, H), c = put(p, a, { fit: 'cover' }); await load(t, p); await seek(t, at); await panel(t, c.id); return c; };
/** Where a place of the canvas is on the screen. */
const spot = (t, x, y) => t.ev((x, y, W, H) => { const b = document.querySelector('.st-frame').getBoundingClientRect(); return { x: b.x + (x / W) * b.width, y: b.y + (y / H) * b.height }; }, x, y, W, H);
/** How far something drifts on the moving picture it was put on: pixels of the 720 x 1280 canvas, typical and worst. */
const drift = (q, truth, from, to, mask) => {
  const [kx, ky] = mask ? ['maskX', 'maskY'] : ['x', 'y'], at = (t) => toPicture(truth, t, (model.keyed(q, kx, t - q.start) + 0.5) * W, (model.keyed(q, ky, t - q.start) + 0.5) * H), all = []; for (let k = Math.ceil(from * 30); k < to * 30; k++) all.push(at(k / 30));
  const mid = [0, 1].map((i) => all.map((v) => v[i]).sort((a, b) => a - b)[all.length >> 1]), off = all.map((v, i) => Math.hypot(v[0] - mid[0], v[1] - mid[1]) * (W / 512) * truth((Math.ceil(from * 30) + i) / 30)[2]).sort((a, b) => a - b);
  return { typical: +off[off.length >> 1].toFixed(1), worst: +off.at(-1).toFixed(1), on: mid.map(Math.round) };
};
export default {
  async face(t) {
    const c = await film(t, 'track-face.mp4'); await says(t, 'Found one face'); await shot(t, '1-found');
    await t.ui.press(/^follow through the clip/i); await sleep(500); await shot(t, '2-running'); t.measure('ms for 5 s of video, all in', await ran(t)); await says(t, 'Seen all the way through'); await shot(t, '3-tools');
    await t.ui.press(/^sunglasses/i); await sleep(300); const id = await sel(t), p = await proj(t), q = byId(p, id); await shot(t, '4-glasses');
    const d = drift(q, paths.one, 0, 5); t.measure('sunglasses', { ...d, keys: q.kf.x.length }); t.check('the sunglasses stay on the eyes', d.typical < 5 && d.worst < 22, d); t.check('as few ordinary keys', q.kf.x.length > 4 && q.kf.x.length < 110 && q.kf.scale.length === q.kf.x.length, q.kf.x.length);
    t.check('they sit between the eyes', Math.hypot(d.on[0] - 224, d.on[1] - 113) < 14, d.on);
    await t.ui.press(/^undo/i); t.check('one undo takes them away', !byId(await proj(t), id)); await t.ui.press(/^redo/i); t.check('nothing went out', !t.outside.length, t.outside);
    await panel(t, c.id); await t.ui.press(/^spotlight/i); await sleep(300); const lit = await t.ev(async () => { const d = await T.pixels(1, 180, 320); let s = 0; for (let i = 0; i < 180 * 40 * 4; i += 4) s += d[i + 1]; const now = epic.get().project; return { top: s / 7200, fx: now.tracks.flatMap((k) => k.clips).find((k) => k.kind === 'fx')?.follow }; }); await t.ui.press(/^undo/i); const plain = await t.ev(async () => { const d = await T.pixels(1, 180, 320); let s = 0; for (let i = 0; i < 180 * 40 * 4; i += 4) s += d[i + 1]; return s / 7200; }); t.check('the spotlight darkens what is around', lit.top < plain * 0.8 && !!lit.fx, [lit, plain]);
    await panel(t, c.id); await t.ui.press(/^keep in the middle/i); await sleep(200); const v = byId(await proj(t), c.id); t.check('the clip itself gets keys', v.kf.x.length > 1 && v.kf.x.length < 60, v.kf.x?.length);
    t.check('no errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** Two faces, a cut, and one that leaves and comes back. */
  async several(t) {
    const c = await film(t, 'track-two.mp4', 1); await says(t, 'Tap the one to follow'); const [x, y, s] = paths.right(1), at = await spot(t, (0.5 + x) * W, (0.5 + y - 0.12 * s) * H); await shot(t, '5-two');
    await t.ui.tap(at.x, at.y); await sleep(150); await t.ui.press(/^follow through the clip/i); await ran(t); await says(t, 'Not seen'); await shot(t, '6-gap');
    await t.ui.press(/^sunglasses/i); await sleep(300); const q = byId(await proj(t), await sel(t)), d = drift(q, paths.right, 0, 2.45), e = drift(q, paths.gone, 2.55, 2.95); t.measure('the tapped face, then after the cut', { d, e, keys: q.kf.x.length });
    t.check('it is on the face that was tapped', d.typical < 5 && d.worst < 16, d); t.check('and on the one after the cut', e.typical < 5, e); t.check('hidden while nobody is there', model.keyed(q, 'opacity', 3.6) === 0 && model.keyed(q, 'opacity', 1) === 1 && model.keyed(q, 'opacity', 4.7) === 1, q.kf.opacity);
    await panel(t, c.id); const p0 = await proj(t); await t.ui.press(/^every face/i, 'switch'); await t.ui.press(/^pixels/i); await sleep(400); const p = await proj(t), fx = p.tracks.flatMap((k) => k.clips).filter((k) => k.kind === 'fx'); t.check('a patch for each person', fx.length >= 3 && fx.length <= 5, fx.length); await shot(t, '7-patches');
    // The faces are changed, the ground is not.
    const diff = await t.ev(async (a, b, W, H) => { const q = epic.get().project, out = []; for (const at of [0.4, 1.3, 2.3, 2.7, 4.6]) { T.load(b); const x = await T.pixels(at, 180, 320); T.load(q); const y = await T.pixels(at, 180, 320); let n = 0; for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 45) n++; out.push([at, +((n / (180 * 320)) * 100).toFixed(1)]); } return out; }, 0, p0, W, H);
    t.check('every face is covered in every part', diff.every(([, v]) => v > 1.2 && v < 40), diff); t.check('no errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** Any spot: placed under the glass, judged, followed, corrected; and two spots that also tell size and turn. */
  async point(t) {
    const c = await film(t, 'track-thing.mp4', 0.5); await t.ui.press(/^custom point$/i); const at = async (s, dx, dy) => { const [x, y, z] = paths.thing(s); return spot(t, (0.5 + x) * W + dx * z, (0.5 + y) * H + dy * z); };
    await t.check('nothing to follow yet', await t.ev(() => [...document.querySelectorAll('button')].find((b) => /^Follow through the clip/.test(b.textContent)).disabled));
    const a = await at(0.5, 20, 15); await t.ui.drag(a.x - 60, a.y - 50, a.x, a.y); await sleep(600); await shot(t, 'point-1');
    t.check('the target stands where the finger left it', await t.ev((a) => { const b = document.querySelector('.tk-target:not(.faint)').getBoundingClientRect(); return Math.hypot(b.x - a.x, b.y - a.y) < 2.5; }, a));
    await t.ui.press(/^follow through the clip/i); t.measure('ms for the clip', await ran(t)); await t.ui.press(/^a star/i); await sleep(300); let q = byId(await proj(t), await sel(t)), d = drift(q, paths.thing, 0, 2.45); t.measure('star on the point', { ...d, keys: q.kf.x.length }); if (process.env.EPIC_WHERE) for (let i = 0; i < 74; i += 3) { const o = toPicture(paths.thing, i / 30, (model.keyed(q, 'x', i / 30 - q.start) + 0.5) * W, (model.keyed(q, 'y', i / 30 - q.start) + 0.5) * H); console.log((i / 30).toFixed(2), o.map(Math.round).join(), paths.thing(i / 30)[2].toFixed(2)); } await shot(t, 'point-2');
    t.check('it stays on the spot', d.typical < 5 && d.worst < 16, d); t.check('one point sets place only', !q.kf.scale?.length && !q.kf.rotation?.length, Object.keys(q.kf));
    // Two points: the star grows with the thing.
    await panel(t, c.id); await t.ui.press(/^follow another/i); await sleep(200); await t.ui.press(/^two points/i); await seek(t, 0.5); const l = await at(0.5, -35, 10), r = await at(0.5, 35, 10);
    await t.ui.tap(l.x, l.y); await sleep(300); await says(t, 'Now tap the second point'); await t.ui.tap(r.x, r.y); await sleep(500); await shot(t, 'point-3'); t.check('both targets show', (await t.ev(() => document.querySelectorAll('.tk-target:not(.faint)').length)) === 2);
    await t.ui.press(/^follow through the clip/i); await ran(t); await t.ui.press(/^a star/i); await sleep(300); q = byId(await proj(t), await sel(t)); d = drift(q, paths.thing, 0, 2.45); const z = (s) => model.keyed(q, 'scale', s - q.start), want = paths.thing(2)[2] / paths.thing(0.5)[2]; t.measure('two points', { ...d, grows: +(z(2) / z(0.5)).toFixed(3), want: +want.toFixed(3) });
    t.check('two points stay on as well', d.typical < 5 && d.worst < 18, d); t.check('and tell the size', Math.abs(z(2) / z(0.5) / want - 1) < 0.05, [z(2) / z(0.5), want]); t.check('no errors', !t.errors.length, t.errors.slice(0, 3)); t.check('nothing went out', !t.outside.length, t.outside);
  },
  /** Drawn by hand, stopped, started again, corrected, and followed on from there. */
  async object(t) {
    const told = []; t.page.on('console', (m) => { if (/^(follow|cut-out):/.test(m.text())) told.push(m.text().slice(0, 200)); });
    await film(t, 'track-thing.mp4', 0.5); t.measure('cuts in it', await t.ev(() => { const a = epic.get().project.assets[0]; return epic.player.remote.call('cuts', [a.id, 0, a.duration]).catch((e) => String(e)); })); await t.ui.press(/^object$/i); const [x, y, s] = paths.thing(0.5), z = 108 * s, a = await spot(t, (0.5 + x) * W - z, (0.5 + y) * H - z * 0.8), b = await spot(t, (0.5 + x) * W + z, (0.5 + y) * H + z * 0.8);
    await t.ui.drag(a.x, a.y, b.x, b.y); await sleep(200); await shot(t, '8-drawn'); await until(t, () => [...document.querySelectorAll('button')].some((b) => /^Follow through/.test(b.textContent) && !b.disabled), 5000, 'the frame is taken');
    await t.ui.press(/^follow through the clip/i); await sleep(700); if (await t.ui.box(/^stop$/i)) { await t.ev(() => document.querySelector('.wk-x, .ct-wear button, .tk-job .btn').click()); await sleep(200); t.check('Stop ends it', !(await t.ev(() => !!document.querySelector('.tk-job, .wk, .wk-chip')))); await until(t, () => [...document.querySelectorAll('button')].some((b) => /^Follow through/.test(b.textContent) && !b.disabled), 10000, 'the same frame, ready to start again'); await t.ui.press(/^follow through the clip/i); }
    await ran(t); await t.ui.press(/^a star/i); await sleep(300); const id = await sel(t); let q = byId(await proj(t), id), d = drift(q, paths.thing, 0, 2.45); t.measure('star on the car', { ...d, keys: q.kf.x.length }); t.check('the star stays on the car', d.typical < 9 && d.worst < 25, d); t.measure('told', told); t.check('hidden after the cut, where it was not marked', model.keyed(q, 'opacity', 3) === 0, q.kf.opacity);
    // Moved by hand at 2 s, it goes on from there with the new place and the keys before stay.
    const was = q.kf.x.filter((k) => k.t < 1.9); await seek(t, 2); await panel(t, id); await shot(t, '9-item'); await t.ui.press(/^follow again from here/i); await ran(t); q = byId(await proj(t), id); const e = drift(q, paths.thing, 2.05, 2.45); t.measure('after following again from 2 s', e);
    t.check('keys before stay', JSON.stringify(q.kf.x.filter((k) => k.t < 1.9)) === JSON.stringify(was)); t.check('and it still stays on', e.typical < 9 && e.worst < 25, e);
    // Marked again after the cut: one press puts the star on it there too.
    const v = (await proj(t)).tracks[0].clips[0].id; await seek(t, 3); await panel(t, v); await says(t, 'marked again'); await t.ui.press(/^wrong or lost/i); await sleep(300); const [x3, y3, s3] = paths.thing(3), z3 = 108 * s3, a3 = await spot(t, (0.5 + x3) * W - z3, (0.5 + y3) * H - z3 * 0.8), b3 = await spot(t, (0.5 + x3) * W + z3, (0.5 + y3) * H + z3 * 0.8);
    await t.ui.drag(a3.x, a3.y, b3.x, b3.y); await sleep(200); await t.ui.press(/^go on from here/i); await ran(t); await t.ui.press(/^a star/i); await sleep(300); q = byId(await proj(t), await sel(t)); const g = drift(q, paths.thing, 2.55, 3.9); t.measure('after the cut', g); t.check('seen in both parts', g.typical < 12 && g.worst < 30 && model.keyed(q, 'opacity', 3) === 1, [g, q.kf.opacity]); t.check('no errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** Blur Object: tapped among the effects, a frame drawn round the car, and the layer that hides it stays on it. */
  async hide(t) {
    const [a] = await imp(t, 'track-thing.mp4'), p = project([a], W, H), c = put(p, a, { fit: 'cover' }); await load(t, p); await seek(t, 0.5); await t.ev((id) => { epic.select(id); epic.set({ sheet: 'effects', panel: 'effects', fxBody: true }); return T.flush(); }, c.id); await sleep(700);
    await t.ui.press(/^tracking$/i); await sleep(400); await shot(t, 'hide-0'); await t.ev(() => { const b = [...document.querySelectorAll('.fx-tile')].find((e) => e.title === 'Blur Object'); b.scrollIntoView({ block: 'center' }); }); await sleep(300); await t.ui.press(/^blur object/i); await says(t, 'What should be hidden?', 5000); t.check('nothing is changed yet', JSON.stringify((await proj(t)).tracks) === JSON.stringify(p.tracks)); await sleep(700);
    const [x, y, s] = paths.thing(0.5), z = 108 * s, u = await spot(t, (0.5 + x) * W - z, (0.5 + y) * H - z * 0.8), v = await spot(t, (0.5 + x) * W + z, (0.5 + y) * H + z * 0.8); await t.ui.drag(u.x, u.y, v.x, v.y); await sleep(200); await shot(t, 'hide-1');
    await until(t, () => [...document.querySelectorAll('button')].some((b) => /^Follow through/.test(b.textContent) && !b.disabled), 5000, 'the frame is taken'); await t.ui.press(/^follow through the clip/i); await ran(t); await sleep(300);
    const q = byId(await proj(t), await sel(t)); t.check('a layer with the effect is there and chosen', q?.kind === 'fx' && q.effect === 'blurobject' && q.follow?.what === 'object', [q?.kind, q?.effect]); await shot(t, 'hide-2');
    // What the screen itself shows, at the moment it was marked and after moving: none of the car's bright red is left.
    const red = async () => { const b = await t.ev(() => { const r = document.querySelector('.st-frame').getBoundingClientRect(); return { x: r.x + 4, y: r.y + 4, width: r.width - 8, height: r.height - 8 }; }), pic = await t.page.screenshot({ clip: b, encoding: 'base64' }); return t.ev(async (b) => { const m = await createImageBitmap(await (await fetch(`data:image/png;base64,${b}`)).blob()), c = new OffscreenCanvas(m.width, m.height), x = c.getContext('2d'); x.drawImage(m, 0, 0); const d = x.getImageData(0, 0, m.width, m.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] - Math.max(d[i + 1], d[i + 2]) > 90) n++; return +((1e4 * n) / (m.width * m.height)).toFixed(1); }, Buffer.isBuffer(pic) ? pic.toString('base64') : pic); };
    const left = []; for (const ms of [0, 700, 1500, 3000]) { await sleep(ms); left.push(await red()); } const late = []; for (const at of [1.2, 2, 0.5]) { await seek(t, at); /* until its own picture is ready, the closest one stands in, and in that one the car is elsewhere */ const t0 = Date.now(); let n; do { await sleep(250); n = await red(); } while (n >= 1 && Date.now() - t0 < 5000); left.push(n); late.push(Date.now() - t0); } t.measure('red still seen on the screen, of 10,000 points: waiting, then at 1.2, 2 and 0.5 s', left); t.measure('ms until a new moment shows none', late); t.check('the screen shows none of it', left.slice(3).every((v) => v < 1), left); await shot(t, 'hide-3');
    let hit = 0, all = 0; const gone = []; for (let i = 0; i < 73; i++) { const at = i / 30, [X, Y, S] = paths.thing(at), k = (n) => model.keyed(q, n, at - q.start), ok = [-1, 1].every((e) => Math.abs((X - k('maskX')) * W + e * 108 * S) < (k('maskW') * W) / 2 && Math.abs((Y - k('maskY')) * H + e * 80 * S) < (k('maskH') * H) / 2); all++; if (ok) hit++; else gone.push(at.toFixed(2)); }
    t.measure('moments at which it is covered', `${((100 * hit) / all).toFixed(1)}% of ${all}`); t.check('covered at 95% of the moments or more', hit / all >= 0.95, gone.slice(0, 8));
    const d = await t.ev(async (q) => { const now = epic.get().project, out = []; for (const at of [0.4, 1.4, 2.3]) { const x = await T.pixels(at, 180, 320); T.load({ ...now, tracks: now.tracks.map((k) => ({ ...k, clips: k.clips.filter((c) => c.id !== q) })) }); const y = await T.pixels(at, 180, 320); T.load(now); let n = 0; for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 30) n++; out.push(+((n / 57600) * 100).toFixed(1)); } return out; }, q.id); t.measure('of the picture changed, per cent', d); t.check('only that part of the picture changes', d.every((v) => v > 1 && v < 35), d);
    t.check('no errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** Two hands that cross, one that leaves and comes back, a fingertip, and changing over to the other hand without a new run. */
  async hands(t) {
    const c = await film(t, 'track-hands.mp4', 0.5); await t.ui.press(/^hands$/i); await says(t, 'Tap the one to follow'); const [x, y] = hands.left(0.5), at = await spot(t, (0.5 + x) * W, (0.53 + y) * H); await shot(t, '11-hands');
    await t.ui.tap(at.x, at.y); await sleep(150); await t.ui.press(/^follow through the clip/i); await ran(t); t.check('it tells that the hand was away', await says(t, 'Not seen', 8000).then(() => true, () => false), await t.ev(() => document.querySelector('.px, .insp')?.innerText.replace(/\s+/g, ' ').slice(0, 300))); await shot(t, '12-hand');
    const star = async () => { await panel(t, c.id); await t.ui.press(/^a star/i); await sleep(300); return byId(await proj(t), await sel(t)); }; let q = await star(); const d = drift(q, hands.left, 0, 3.9), e = drift(q, hands.left, 5.3, 5.9);
    t.measure('star on the left hand, and when it is back', { d, e, keys: q.kf.x.length }); t.measure('seen and not seen', q.kf.opacity?.map((k) => [+k.t.toFixed(2), k.v])); t.check('the star stays on the hand while the hands cross', d.typical < 9 && d.worst < 36, d); t.check('and is on it again after it was away', e.worst < 36 && Math.hypot(e.on[0] - d.on[0], e.on[1] - d.on[1]) < 30, e);
    t.check('hidden while the hand is away', model.keyed(q, 'opacity', 4.6) === 0 && model.keyed(q, 'opacity', 5.6) === 1, q.kf.opacity);
    await panel(t, c.id); await t.ui.press(/^first finger/i); q = await star(); const f = drift(q, hands.left, 0, 3.9); t.measure('star on the first finger', f); t.check('it stays on the fingertip', f.typical < 9 && f.worst < 40 && Math.hypot(f.on[0] - TIP[0], f.on[1] - TIP[1]) < 24, [f, TIP]);
    await panel(t, c.id); await t.ui.press(/^whole hand/i); await t.ui.press(/^right hand/i); await sleep(150); await shot(t, '13-other'); q = await star(); const g = drift(q, hands.right, 0, 5.9); t.measure('the other hand', g); t.check('the other hand needs no new run', g.typical < 9 && g.worst < 36, g);
    await panel(t, c.id); await t.ui.press(/^blur/i); await sleep(300); const p = await proj(t); t.check('a blur follows it too', byId(p, await sel(t))?.kf.maskX?.length > 3); t.check('nothing went out', !t.outside.length, t.outside); t.check('no errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** From the text's own panel: it keeps its place against the face. */
  async textFollows(t) {
    const [a] = await imp(t, 'track-face.mp4'), p = project([a], W, H); put(p, a, { fit: 'cover' }); const w = text(p, 'HELLO', { start: 1, dur: 3, y: -0.3, x: 0 }, { size: 60 }); await load(t, p); await seek(t, 1.5); await panel(t, w.id); await says(t, 'Found one face'); await shot(t, '10-text');
    await t.ui.press(/^follow through the clip/i); await ran(t); const q = byId(await proj(t), w.id), d = drift(q, paths.one, 1, 4); t.measure('text', { ...d, keys: q.kf.x?.length }); t.check('the text stays above the face', q.kf.x?.length > 3 && d.typical < 9 && d.worst < 35, d);
    t.check('it stands where it was put', Math.abs(model.keyed(q, 'y', 0.5) + 0.3) < 0.006 && Math.abs(model.keyed(q, 'x', 0.5)) < 0.01, [model.keyed(q, 'x', 0.5), model.keyed(q, 'y', 0.5)]);
    await t.ui.press(/^stop following/i); const z = byId(await proj(t), w.id); t.check('Stop following leaves it in place', !z.kf.x && !z.follow, z.kf); t.check('no errors', !t.errors.length, t.errors.slice(0, 3));
  },
};
