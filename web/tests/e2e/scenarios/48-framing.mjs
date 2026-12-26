// The two framing tools, used as a finger uses them: a close-up by tapping the picture, and a matched cut by dragging the next shot.
// SHOTS=folder keeps pictures.
import path from 'node:path';
import { imp, load, project, put } from '../build.mjs';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { frameDetail } from '../../../src/core/framing.ts';
import { MEDIA, Skip, exportTo, sleep } from '../lib.mjs';
/** Real footage, W by H, that was made smaller and is enlarged again by the tool, against the footage itself. In the page: S.of(real, shown) gives
 *  how steep the edges are (share of the real ones; one over their width, so contrast and halos do not raise it), the difference, and halos in %. */
const measure = () => { const W = 720, H = 1280, N = W * H, light = (q) => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = q[i * 4] * 0.299 + q[i * 4 + 1] * 0.587 + q[i * 4 + 2] * 0.114; return o; };
  const ext = (a, r, f) => { const m = new Float32Array(N), o = new Float32Array(N); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = a[y * W + x]; for (let d = Math.max(0, x - r); d <= Math.min(W - 1, x + r); d++) v = f(v, a[y * W + d]); m[y * W + x] = v; } for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = m[y * W + x]; for (let d = Math.max(0, y - r); d <= Math.min(H - 1, y + r); d++) v = f(v, m[d * W + x]); o[y * W + x] = v; } return o; }, min = (a, b) => (a < b ? a : b), max = (a, b) => (a > b ? a : b);
  const slope = (a) => { const o = new Float32Array(N); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = Math.min(W - 1, x + 1), x0 = Math.max(0, x - 1), Y = Math.min(H - 1, y + 1), y0 = Math.max(0, y - 1); o[y * W + x] = Math.hypot((a[y * W + X] - a[y * W + x0]) / (X - x0), (a[Y * W + x] - a[y0 * W + x]) / (Y - y0)); } return o; };
  const steep = (a, at) => { const lo = ext(a, 6, min), hi = ext(a, 6, max), g = ext(slope(a), 1, max), l = at.map((i) => g[i] / Math.max(4, hi[i] - lo[i])).sort((p, q) => p - q); return l[l.length >> 1]; };
  globalThis.S = { of(real, shown) { const F = light(real), A = light(shown), g = slope(F), cut = Float32Array.from(g).sort()[Math.floor(N * 0.95)], at = []; for (let i = 0; i < N; i++) if (g[i] >= cut) at.push(i); const lo = ext(F, 6, min), hi = ext(F, 6, max); let e = 0, halo = 0; for (let i = 0; i < N; i++) { e += (A[i] - F[i]) ** 2; if (A[i] > hi[i] + 8 || A[i] < lo[i] - 8) halo++; } return { sharp: +(steep(A, at) / steep(F, at)).toFixed(3), off: +Math.sqrt(e / N).toFixed(2), halo: +((100 * halo) / N).toFixed(2) }; },
    /** The middle w by h of a picture, enlarged with straight lines between its points, as the graphics chip does by itself. */
    plain(q, w, h) { const o = new Uint8ClampedArray(N * 4), X = (W - w) / 2, Y = (H - h) / 2, c = (v, n) => Math.min(n - 1, Math.max(0, v)); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = ((x + 0.5) * w) / W - 0.5, v = ((y + 0.5) * h) / H - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, P = (i, j, k) => q[((Y + c(j, h)) * W + X + c(i, w)) * 4 + k]; for (let k = 0; k < 4; k++) o[(y * W + x) * 4 + k] = (P(i, j, k) * (1 - a) + P(i + 1, j, k) * a) * (1 - b) + (P(i, j + 1, k) * (1 - a) + P(i + 1, j + 1, k) * a) * b; } return o; } }; };
/** The last one was not looked at while the drawing was tuned. */
const REAL = ['b_rocket', 'b_gravel', 'track-face', 'b_astro', 'b_coffee', 'b_grass', 'b_moto', 'b_cat', 'figure'];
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
  /** A quick run of shots, each with the person elsewhere and of another size, lined up with one press; then Cancel half way. */
  async run(t) {
    // The same footage, filmed as it were from further away: at .6 and .4 of its size in the middle of the picture. So the true place and size are known, and the finder has to find the face anew.
    if (!fs.existsSync(path.join(MEDIA, 'near-b_astro-288.mp4'))) throw new Skip('no near-*.mp4, run make-media.sh');
    const as = await imp(t, 'near-b_astro-full.mp4', 'track-face.mp4', 'near-b_astro-432.mp4', 'near-b_astro-288.mp4'), p = project(as, 1080, 1920), at = [[0, 0, 1, 0, 1], [0.1, 0.04, 1.2, 2, 0.6], [-0.08, 0.06, 1.3, 1, 1], [0.06, -0.05, 1.7, 3, 0.4], [-0.05, 0.02, 1.4, 0, 1]], cs = at.map(([x, y, scale, a]) => put(p, as[a], { span: 0.25, fit: 'cover', x, y, scale, in: 0.2 }));
    put(p, as[0], { span: 2, fit: 'cover', x: 0.2 }); await load(t, p); const old = await clips(t), n = await past(t);
    const open = async () => { await t.ev((id) => { epic.select(id); epic.set({ panel: 'transitions', sheet: 'transitions' }); }, cs[2].id); await sleep(600); await t.ui.press(/^Match several shots$/); for (let i = 0; i < 40 && !(await t.ev(() => !!document.querySelector('.fr-bar'))); i++) await sleep(150); await sleep(300); };
    await open(); const word = await t.ev(() => document.querySelector('.fr-bar')?.textContent ?? `no bar: ${JSON.stringify([epic.get().mode, epic.get().sheet, T.toasts()])}`); t.check('takes the quick run, not the long shot after it', /Line up 5 shots/.test(word), word); await fits(t, 'a run'); await keep(t, 'run');
    await t.ui.press(/^Line up 5 shots$/); let seen = ''; for (let i = 0; i < 100 && !(seen = await t.ev(() => /shot (\d) of 5/.exec(document.querySelector('.fr-bar')?.textContent ?? '')?.[0] ?? '')); i++) await sleep(30); t.check('says which shot it looks at', !!seen, seen); await keep(t, 'run-busy');
    await t.ui.press(/^Cancel$/); await sleep(300); t.check('Cancel stops it and changes nothing', (await past(t)) === n && /Line up 5 shots/.test(await t.ev(() => document.querySelector('.fr-bar')?.textContent ?? ''))); await sleep(2500);
    const t0 = Date.now(); await t.ui.press(/^Line up 5 shots$/); for (let i = 0; i < 250 && (await t.ev(() => epic.get().mode)) === 'match'; i++) await sleep(200); t.measure('seconds for 5 shots', (Date.now() - t0) / 1000);
    const c = await clips(t), said = await t.ev(() => T.toasts()); t.check('one step, and it says how many', (await past(t)) === n + 1 && JSON.stringify(said).includes('All 5'), said); t.check('the shot after the run is as it was', c[5].x === old[5].x && c[5].scale === old[5].scale);
    // The face lies .075 left of the middle and .29 above it in the footage, as measured by hand.
    const on = (i) => { const k = c[i].scale * at[i][4]; return { x: c[i].x - 0.075 * k, y: c[i].y - 0.29 * k, k }; }, off = [1, 3, 4].map((i) => ({ x: +((on(i).x - on(0).x) / on(0).k).toFixed(4), y: +((on(i).y - on(0).y) / on(0).k).toFixed(4), size: +(on(i).k / on(0).k).toFixed(4) })); t.measure('left over against the first shot', off); t.measure('all enlarged by', c[0].scale);
    t.check('within 3% of the place and 10% of the size at every cut', off.every((q) => Math.abs(q.x) < 0.03 && Math.abs(q.y) < 0.03 && Math.abs(q.size - 1) < 0.1), off);
    t.check('no edge shows', c.slice(0, 5).every((q) => q.scale / 2 - Math.abs(q.x) > 0.499 && q.scale / 2 - Math.abs(q.y) > 0.499), c.slice(0, 5)); await keep(t, 'run-done');
    await t.ui.press(/^undo/i); await sleep(200); const u = await clips(t); t.check('one undo brings all back', u.every((q, i) => q.x === old[i].x && q.y === old[i].y && q.scale === old[i].scale), u);
  },
  /** What the file loses against the preview, picture by picture: the first second is the hardest for the program that packs it. */
  async steady(t) {
    const [a] = await imp(t, 'track-face.mp4'), p = project([a], 720, 1280); put(p, a, { span: 3, fit: 'cover' }); await load(t, p); const at = [2, 8, 15, 31, 45, 61, 75, 88], all = [];
    for (const quality of [1, 0.6]) { const x = await exportTo(t, null, { height: 720, fps: 30, format: 'mp4', codec: 'avc', quality }, `steady-${quality}.mp4`), off = [];
      for (const n of at) { const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', x.file, '-vf', `select=eq(n\\,${n}),scale=360:640`, '-frames:v', '1', '-pix_fmt', 'rgba', '-f', 'rawvideo', '-'], { maxBuffer: 1e8 }); off.push(await t.ev(async (b, s) => { const f = new Uint8Array(await (await fetch(`data:application/octet-stream;base64,${b}`)).arrayBuffer()), q = await T.pixels(s, 720, 1280); let d = 0; for (let y = 0; y < 640; y++) for (let x = 0; x < 360; x++) for (let c = 0; c < 3; c++) { const i = y * 2880 * 2 + x * 8 + c; d += Math.abs((q[i] + q[i + 4] + q[i + 2880] + q[i + 2884]) / 4 - f[(y * 360 + x) * 4 + c]); } return +(d / 691200).toFixed(2); }, raw.toString('base64'), n / 30)); }
      all.push(off); t.measure(`quality ${quality}: off by, at pictures ${at}`, [off, `${Math.round(fs.statSync(x.file).size * 8 / 3e3)} kbit/s`]); }
    t.check('the first second is no worse than the rest', all.every((o) => Math.max(...o.slice(0, 4)) < Math.max(...o.slice(4)) + 0.6), all);
  },
  /** Full HD video 2.5 times closer: as sharp as the limit the tool always had, 1.67 times drawn plainly, and nearer to the real picture than plain drawing. */
  async sharp(t) {
    const names = REAL.filter((n) => (t.d.cpu === 1 || /cat|rocket/.test(n)) && fs.existsSync(path.join(MEDIA, `near-${n}-288.mp4`))); if (!names.length) throw new Skip('no near-*.mp4, run make-media.sh'); await t.ev(measure);
    for (const n of names) {
      const as = await imp(t, `near-${n}-full.mp4`, `near-${n}-288.mp4`, `near-${n}-432.mp4`), one = async (a, zoom) => { const p = project([a], 720, 1280), c = put(p, a, { span: 0.9, fit: 'cover' }); if (zoom) frameDetail(p, c, [360, 640], zoom); await load(t, p); }, keepIt = (k) => t.ev(async (q) => { (globalThis.K ??= {})[q] = await T.pixels(0.5, 720, 1280); }, k);
      await one(as[0]); await keepIt('real'); await one(as[1]); await keepIt('small'); await one(as[2]); await keepIt('mid'); await one(as[1], 2.5); await keepIt('tool');
      const m = await t.ev(() => ({ limit: S.of(K.real, S.plain(K.mid, 432, 768)), plain: S.of(K.real, S.plain(K.small, 288, 512)), tool: S.of(K.real, K.tool) })); t.measure(n, m);
      t.check(`${n}: sharp at 2.5 times`, m.tool.sharp >= m.limit.sharp, m); t.check(`${n}: nearer to the real picture than plain drawing, no halos`, m.tool.off <= m.plain.off && m.tool.halo <= 2, m);
      if (n === names[0] && /rocket|gravel/.test(n)) { // a face from a small, noisy file loses more than its own footage on every computer, so only with these two. The file shows what the preview shows: compressing takes no more from it than from the footage itself
        const filed = async (k) => { const x = await exportTo(t, null, { height: 720, fps: 30, format: 'mp4', codec: 'avc', quality: 1 }, `sharp-${t.d.w}.mp4`), raw = execFileSync('ffmpeg', ['-v', 'error', '-i', x.file, '-vf', 'select=eq(n\\,15)', '-frames:v', '1', '-pix_fmt', 'rgba', '-f', 'rawvideo', '-'], { maxBuffer: 1e8 }); return t.ev(async (b, q) => { const f = new Uint8Array(await (await fetch(`data:application/octet-stream;base64,${b}`)).arrayBuffer()); return { file: S.of(K.real, f), apart: S.of(K[q], f) }; }, raw.toString('base64'), k); };
        const e = await filed('tool'); await one(as[0]); const own = await filed('real'); t.measure('the export, and that of the footage itself', [e, own.apart]); t.check('the export shows the preview', e.apart.off <= own.apart.off + 0.5 && e.apart.sharp >= own.apart.sharp - 0.05, [e, own.apart]);
      }
    }
  },
  /** The person is found by itself in both pictures. */
  async matchFace(t) {
    const as = await imp(t, 'b_astro.mp4'), p = project(as, 1080, 1920), b = (put(p, as[0], { span: 1, still: true, fit: 'cover' }), put(p, as[0], { span: 1, still: true, fit: 'cover', x: 0.12, y: 0.05, scale: 1.2 })); await load(t, p);
    await t.ev((id) => { epic.select(id); epic.set({ panel: 'transitions', sheet: 'transitions' }); }, b.id); await sleep(600); await t.ui.press(/^Match the two shots$/); await sleep(300); await t.ui.press(/^Find person$/);
    for (let i = 0; i < 100 && (await t.ev(() => /Looking/.test(document.querySelector('.fr-bar')?.textContent ?? ''))); i++) await sleep(300); await keep(t, 'match-face'); await t.ui.press(/^Done$/); await sleep(300); const c = (await clips(t))[1];
    t.measure('left over after finding', c); t.check('within 3% of the place and 10% of the size', Math.abs(c.x) < 0.03 && Math.abs(c.y) < 0.03 && Math.abs(c.scale - 1) < 0.1, [c, await t.ev(() => T.toasts())]);
  },
};
