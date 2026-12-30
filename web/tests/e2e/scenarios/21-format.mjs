// The shape of the frame, what shows around a clip, and cropping: set by finger, measured in the picture, and the same in the file.
import { imp, load, model, project, put, tool } from '../build.mjs';
import { sleep } from '../lib.mjs';
const at = (d, W, x, y) => [...d.slice((Math.round(y) * W + Math.round(x)) * 4, (Math.round(y) * W + Math.round(x)) * 4 + 3)];
const near = (a, b, by = 6) => a.every((v, i) => Math.abs(v - b[i]) <= by);
const px = async (t, time, W, H) => { await sleep(150); return t.ev(async (time, W, H) => { await T.flush(); return Array.from(await T.pixels(time, W, H)); }, time, W, H); };
const keep = async (t, name) => { if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}/${t.d.w}-${name}.png` }); };
const first = (t) => t.ev(() => epic.get().project.tracks.find((k) => k.kind === 'main').clips.map((c) => ({ bg: c.bg, crop: c.crop })));
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const open = async (t, name) => { if (t.d.touch) await tool(t, name); else await t.ev((n) => epic.set({ sheet: n }), name === 'Background' ? 'background' : 'canvas'); await sleep(450); };
const two = async (t) => { const [a, b] = await imp(t, 'b_moto.mp4', 'b_cat.mp4'), p = project([a, b], 720, 1280); put(p, a, { fit: 'contain', dur: 2, span: 2, scale: 0.6 }); put(p, b, { fit: 'contain', dur: 2, span: 2, scale: 0.6 }); await load(t, p); await sleep(500); return p; };

export default {
  /** All thirteen shapes and the clip's own, by tap: short side 1080 and exactly that shape. */
  async shapes(t) {
    if (!t.d.touch) return void t.check('a phone has the sheet', true); await two(t); await open(t, 'Aspect ratio'); await keep(t, 'ratio'); const bad = [];
    for (const r of model.RATIOS) { await t.ui.press(new RegExp(`^${r.id.replace('.', '\\.')}`)); await sleep(t.phone ? 250 : 0); const [w, h] = await t.ev(() => { const p = epic.get().project; return [p.width, p.height]; }), [x, y] = r.id === '5.8"' ? [6, 13] : r.id.split(':').map(Number); if (Math.abs(w / h - x / y) > 0.01 || Math.min(w, h) !== 1080 || w % 2 || h % 2) bad.push([r.id, w, h]); }
    t.check('twelve shapes and the clip’s own', model.RATIOS.length === 12 && !bad.length, bad);
    const over = await t.ev(() => document.documentElement.scrollWidth > innerWidth); t.check('nothing sticks out at the side', !over); t.check('no script errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** A background belongs to one clip; Apply to all gives it to every clip; the file shows the same. */
  async around(t) {
    if (!t.d.touch) return void t.check('a phone has the sheet', true); await two(t); await t.ev(() => epic.player.seek(1)); await open(t, 'Background'); await keep(t, 'back');
    const W = 180, H = 320, top = (d) => at(d, W, 90, 12); const n = await t.ev(() => document.querySelectorAll('.back-dabs button[style]').length); t.check('53 colors', n === 53, n);
    const tone = await t.ev(() => { const b = document.querySelectorAll('.back-dabs button[style]')[24]; const l = b.getAttribute('aria-label').split(' ')[1]; b.click(); return l; }); await sleep(250);
    let a = await px(t, 1, W, H), b = await px(t, 3, W, H); t.check('the color is around this clip', near(top(a), rgb(tone)), [top(a), tone]); t.check('and not around the next', near(top(b), [0, 0, 0]), top(b));
    await t.ui.press(/^Blur$/); await sleep(300); await keep(t, 'back-blur'); const soft = [], took = []; for (const k of [1, 2, 3, 4]) { for (let i = 0; i < 3; i++) { await t.ui.press(new RegExp(`^Blur ${k} of 4$`)); await sleep(250); if ((await first(t))[0].bg?.soft === k) break; /* the Simulator held its finger for two seconds: no tap */ } took.push((await first(t))[0].bg?.soft); const edges = async () => { const d = await px(t, 1, W, H); let e = 0; for (let y = 4; y < 80; y++) for (let x = 4; x < W - 5; x++) e += Math.abs(d[(y * W + x) * 4] - d[(y * W + x + 1) * 4]); return e; }; let e = await edges(); for (let i = 0; i < 6 && t.phone && (e < 1 || (soft.length && e >= soft.at(-1) * 0.97)); i++) { await sleep(400); e = await edges(); } /* a slow phone draws it a moment later */ soft.push(e); }
    t.check('four strengths, each softer than the one before', soft.every((v, i) => !i || v < soft[i - 1] * 0.97), [soft.map(Math.round), took]);
    await t.ui.press(/^Gradient$/); await sleep(150); await t.ev(() => document.querySelector('.back-dabs button').click()); a = await px(t, 1, W, H); const lo = at(a, W, 90, 308); t.check('two colors, one above and one below', !near(top(a), lo, 20) && lo.some((v) => v > 30), [top(a), lo]);
    await t.ui.press(/^Apply to all$/); await sleep(200); b = await px(t, 3, W, H); t.check('Apply to all', near(top(a), top(b), 3) && (await first(t)).every((c) => !c.bg), [top(a), top(b)]);
    t.check('no script errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** The sign of the dropper takes the color under the finger, and the sheet comes back. */
  async dropper(t) {
    if (!t.d.touch) return void t.check('a phone has the sheet', true); await two(t); await t.ev(() => epic.player.seek(1)); await open(t, 'Background'); await t.ui.press(/^Pick a color from the picture$/); await sleep(2500); await keep(t, 'dropper');
    const f = await t.ev(() => { const r = document.querySelector('.st-frame').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }); await t.ui.tap(f[0] + f[2] * 0.5, f[1] + f[3] * 0.5); for (let i = 0; i < 40 && (await t.ev(() => epic.get().sheet !== 'background')); i++) await sleep(150);
    const W = 180, H = 320, d = await px(t, 1, W, H), want = at(d, W, 90, 160), got = (await first(t))[0].bg; t.check('the color of that place', got?.type === 'color' && near(rgb(got.color), want, 28), [got, want]); t.check('the sheet is back', await t.ev(() => epic.get().sheet === 'background' && epic.get().mode === 'none'));
  },
  /** Straighten: the picture turns by just that angle, no empty corner shows, and the file is the same. */
  async straight(t) {
    const [a] = await imp(t, 'big.jpg'), W = 480, H = Math.round((480 * a.height) / a.width / 2) * 2, bad = [], off = [];
    for (const [deg, crop] of [[8, {}], [-20, {}], [45, {}], [12, { l: 0.2, r: 0.1, t: 0.1, b: 0.3 }]]) {
      const p = project([a], W, H); p.bg.color = '#ff00ff'; put(p, a, { fit: 'cover', dur: 2 }); await load(t, p); await sleep(200); const flat = await px(t, 0.5, W, H);
      const q = structuredClone(p), c = q.tracks.find((k) => k.kind === 'main').clips[0], box = { l: 0, t: 0, r: 0, b: 0, ...crop }; c.crop = { ...box, a: deg }; await load(t, q); await sleep(200); const now = await px(t, 0.5, W, H);
      // The same, worked out here from the flat picture.
      const r = (deg * Math.PI) / 180, co = Math.cos(r), si = Math.sin(r), w = (1 - box.l - box.r) * W, h = (1 - box.t - box.b) * H, z = Math.min(w / (w * co + h * Math.abs(si)), h / (w * Math.abs(si) + h * co)), cx = (box.l + (1 - box.r)) / 2 * W, cy = (box.t + (1 - box.b)) / 2 * H, k = Math.max(W / w, H / h); let s = 0, n = 0, pink = 0;
      for (let y = 6; y < H - 6; y += 5) for (let x = 6; x < W - 6; x += 5) { const u = (x + 0.5 - W / 2) / k * z, v = (y + 0.5 - H / 2) / k * z, X = cx + co * u + si * v, Y = cy - si * u + co * v, e = at(now, W, x, y), f = at(flat, W, X - 0.5, Y - 0.5); s += (Math.abs(e[0] - f[0]) + Math.abs(e[1] - f[1]) + Math.abs(e[2] - f[2])) / 3; n++; if (near(e, [255, 0, 255], 40) && !near(f, [255, 0, 255], 60)) pink++; }
      off.push(+(s / n).toFixed(2)); if (s / n > 9 || pink > 4) bad.push([deg, s / n, pink]);
    }
    t.check('turned by just that, and filled to the corners', !bad.length, [off, bad]); console.log(JSON.stringify({ 'off, of 255': off }));
  },
  /** The page for cropping by finger: moment, ruler, shapes, flips, reset. */
  async page(t) {
    if (!t.d.touch) return void t.check('a phone has the page', true); await two(t); await t.ev(() => { const c = epic.get().project.tracks.find((k) => k.kind === 'main').clips[0]; epic.set({ sel: [c.id] }); }); await sleep(300); await tool(t, 'Crop'); await sleep(700); await keep(t, 'crop');
    const n = await t.ev(() => [...document.querySelectorAll('.crop-bar .chips button')].map((b) => b.textContent)); t.check('every shape', ['Custom', 'Original', '9:16', '16:9', '1:1', '4:3', '2:1', '5.8"', '2.35:1', '3:4', '1.85:1'].every((x) => n.includes(x)), n);
    const r = await t.ev(() => { const b = document.querySelector('.lean-rule').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }); await t.ui.drag(r[0], r[1], r[0] - 60, r[1], { steps: 10, wait: 16 }); await sleep(400);
    let c = (await first(t))[0]; t.check('the ruler turns it', Math.abs(c.crop.a - 10) < 0.6, c.crop); await keep(t, 'crop-turned'); await t.ui.press(/^1:1$/); await sleep(200); await keep(t, 'crop-square'); c = (await first(t))[0]; t.check('a square, still turned', c.crop.l + c.crop.t > 0 && Math.abs(c.crop.a - 10) < 0.6, c.crop);
    await t.ui.press(/^Turned/); c = (await first(t))[0]; t.check('a tap on the number sets it straight', c.crop.a === undefined, c.crop); await t.ui.press(/^Reset$|^Reset the crop$/); c = (await first(t))[0]; t.check('Reset takes it all back', c.crop.l + c.crop.r + c.crop.t + c.crop.b === 0, c.crop); await t.ui.press(/^Done$/); t.check('Done closes the page', (await t.ev(() => epic.get().mode)) === 'none'); t.check('no script errors', !t.errors.length, t.errors.slice(0, 3));
  },
};
