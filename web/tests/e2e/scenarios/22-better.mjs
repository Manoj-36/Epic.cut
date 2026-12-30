// The picture itself made better: held steady, light kept even, less noise, retouched, relit. Measured in the picture against what is known of the test files.
import { imp, load, project, put, tool } from '../build.mjs';
import { sleep } from '../lib.mjs';
const keep = async (t, name) => { if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}/${t.d.w}-${name}.png` }); };
const clip = (t) => t.ev(() => epic.get().project.tracks.find((k) => k.kind === 'main').clips[0]);
const one = async (t, file, o = {}, W = 360, H = 640) => { const [a] = await imp(t, file), p = project([a], W, H); p.bg.color = '#ff00ff'; const c = put(p, a, { fit: 'cover', ...o }); await load(t, p); await sleep(300); await t.ev((id) => epic.set({ sel: [id] }), c.id); await sleep(200); return { a, p, c }; };
const open = async (t, name, tab) => { if (t.d.touch) await tool(t, name); else await t.ev((x) => epic.set({ inspect: x }), tab); await sleep(500); };
const done = async (t, f, ms = 120000) => { for (let i = 0; i < ms / 250; i++) { if (await t.ev(f)) return true; await sleep(250); } return false; };
/** How the picture moves from one frame to the next, in points of a copy 180 wide: least squares on its slopes. Also whether the background shows, and how bright it is. */
const moves = (t, from, n) => t.ev(async (from, n) => {
  await T.flush(); const W = 180, H = 320, out = []; let was = null;
  for (let i = 0; i < n; i++) {
    const d = await T.pixels(from + i / 30 + 0.004, W, H), g = new Float32Array(W * H); let sum = 0, pink = 0; for (let k = 0; k < g.length; k++) { g[k] = d[k * 4] * 0.3 + d[k * 4 + 1] * 0.59 + d[k * 4 + 2] * 0.11; sum += g[k]; if (d[k * 4] > 225 && d[k * 4 + 1] < 45 && d[k * 4 + 2] > 225) pink++; }
    let x = 0, y = 0; if (was) for (let it = 0; it < 12; it++) {
      let a = 0, b = 0, c = 0, p = 0, q = 0; for (let v = 24; v < H - 24; v += 2) for (let u = 24; u < W - 24; u += 2) { const X = u + x, Y = v + y, i0 = Math.floor(X), j0 = Math.floor(Y), fx = X - i0, fy = Y - j0, o = j0 * W + i0, s = (g[o] * (1 - fx) + g[o + 1] * fx) * (1 - fy) + (g[o + W] * (1 - fx) + g[o + W + 1] * fx) * fy, k = v * W + u, gx = (was[k + 1] - was[k - 1]) / 2, gy = (was[k + W] - was[k - W]) / 2, e = was[k] - s; a += gx * gx; b += gx * gy; c += gy * gy; p += gx * e; q += gy * e; }
      const det = a * c - b * b, dx = (c * p - b * q) / det, dy = (a * q - b * p) / det; x = Math.max(-12, Math.min(12, x + dx)); y = Math.max(-12, Math.min(12, y + dy)); if (Math.abs(dx) + Math.abs(dy) < 0.002) break; }
    was = g; out.push([x, y, sum / g.length, pink]);
  } return out.slice(1); }, from, n);
const shake = (m) => { const v = (k) => { let s = 0; for (let i = 1; i < m.length; i++) s += (m[i][k] - m[i - 1][k]) ** 2; return s / (m.length - 1); }; return Math.sqrt(v(0) + v(1)); };
const psnr = (a, b) => { let s = 0, n = 0; for (let i = 0; i < a.length; i++) if (i % 4 < 3) { s += (a[i] - b[i]) ** 2; n++; } return 10 * Math.log10(65025 / (s / n)); };

export default {
  /** A shaking hand: what was measured is what was done to the file, and each level takes more of the shaking away, without an edge in sight. */
  async steady(t) {
    await one(t, 'shaky.mp4', { dur: 6, span: 6 }); const raw = await moves(t, 0.5, 120), was = shake(raw); await open(t, 'Stabilize', 'quality'); await keep(t, 'steady'); const left = {}, t0 = Date.now(); let took = 0;
    for (const [name, level] of [['Recommended', 2], ['Minimal cropping', 1], ['Most stable', 3]]) {
      await t.ui.press(new RegExp(`^${name}$`), 'any').catch(() => t.ev((n) => [...document.querySelectorAll('.px-levels button')].find((b) => b.textContent === n).click(), name)); if (!(await done(t, `epic.get().project.tracks.find((k) => k.kind === 'main').clips[0].steady?.level === ${level}`))) return void t.check(`${name} is set`, false); took ||= Date.now() - t0; await sleep(500);
      const m = await moves(t, 0.5, 120); left[name] = { left: +((100 * shake(m)) / was).toFixed(1), edge: m.reduce((s, q) => s + q[3], 0) };
    }
    const f = await t.ev(() => { const c = epic.get().project.tracks.find((k) => k.kind === 'main').clips[0]; return epic.player.blobs.get(c.steady.id).text(); }).then(JSON.parse); let e = 0, n = 0; const S = (s) => [9 * Math.sin(2 * Math.PI * 2.3 * s) + 6 * Math.sin(2 * Math.PI * 4.1 * s + 1) + 3 * Math.sin(2 * Math.PI * 7.7 * s + 2) - (s - 3) * 30, 8 * Math.sin(2 * Math.PI * 1.9 * s + 0.5) + 5 * Math.sin(2 * Math.PI * 5.3 * s)];
    for (let i = 1; i < f.t.length; i++) { const a = S(f.t[i]), b = S(f.t[i - 1]); e += Math.hypot((f.way[i * 4] - f.way[i * 4 - 4]) * 1280 - (a[0] - b[0]), (f.way[i * 4 + 1] - f.way[i * 4 - 3]) * 1280 - (a[1] - b[1])); n++; }
    const say = { 'shaking left, percent': left, 'measured off by, points of 1280': +(e / n).toFixed(2), 'seconds for 6 s': +(took / 1000).toFixed(1) }; console.log(JSON.stringify(say));
    t.check('minimal cropping takes most of it away', left['Minimal cropping'].left < 40, left); t.check('recommended takes nine tenths away', left.Recommended.left < 10, left); t.check('most stable even more', left['Most stable'].left < 8, left); t.check('no edge comes into sight', Object.values(left).every((v) => v.edge === 0), left); t.check('measured as it was', e / n < 0.6, e / n); t.check('no script errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** Lamps that flicker: the brightness of the pictures stops jumping. */
  async flicker(t) {
    await one(t, 'flicker.mp4', { dur: 4, span: 4 }); const jump = (m) => { let s = 0; for (let i = 1; i < m.length; i++) s += (m[i][2] - m[i - 1][2]) ** 2; return Math.sqrt(s / (m.length - 1)); }, was = jump(await moves(t, 0.4, 90));
    await open(t, 'Video quality', 'quality'); await keep(t, 'quality'); await t.ev(() => [...document.querySelectorAll('.toggle')].find((x) => /^Remove flickers/.test(x.textContent)).querySelector('input').click()); if (!(await done(t, `!!epic.get().project.tracks.find((k) => k.kind === 'main').clips[0].steady?.calm`))) return void t.check('it is set', false); await sleep(500);
    const now = jump(await moves(t, 0.4, 90)); console.log(JSON.stringify({ 'jumps of brightness, of 255': [+was.toFixed(2), +now.toFixed(2)] })); t.check('the light stays even', now < was * 0.15, [was, now]); t.check('no script errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** A noisy picture comes closer to the clean one, at every strength, and a clean one is hardly touched. */
  async noise(t) {
    const px = async (file, mend) => { const { p, c } = await one(t, file, { dur: 2, ...(mend ? { mend } : {}) }, 720, 1280); void p; void c; await sleep(200); return t.ev(async () => { await T.flush(); return Array.from(await T.pixels(0.5, 720, 1280)); }); };
    const clean = await px('dark.png'), noisy = await px('noisy.png'), out = { none: +psnr(noisy, clean).toFixed(1) }; for (const k of [0.25, 0.5, 1]) out[k] = +psnr(await px('noisy.png', { noise: k }), clean).toFixed(1); out.clean = +psnr(await px('dark.png', { noise: 0.5 }), clean).toFixed(1); console.log(JSON.stringify({ 'dB to the clean picture': out }));
    t.check('closer to the clean picture', out[0.5] > out.none + 4 && out[1] > out.none + 4 && out[0.25] > out.none + 2, out); t.check('a clean picture stays itself', out.clean > 36, out);
  },
  /** Fifteen lamps by finger: each changes the picture, each differs from the others, strength 0 is nothing. */
  async relight(t) {
    await one(t, 'b_astro.mp4', { dur: 2, span: 2 }, 360, 640); const look = () => t.ev(async () => { await T.flush(); return Array.from(await T.pixels(0.5, 90, 160)); }), dry = await look(), all = {}; await open(t, 'Relight', 'relight'); await keep(t, 'relight');
    for (const g of ['Facial', 'Ambient', 'Creative']) { await t.ui.press(new RegExp(`^${g}$`)); await sleep(150); const names = await t.ev(() => [...document.querySelectorAll('.px-lights button b')].slice(1).map((b) => b.textContent)); for (const n of names) { await t.ev((n) => [...document.querySelectorAll('.px-lights button')].find((b) => b.textContent === n).click(), n); await sleep(120); all[n] = await look(); } await keep(t, `relight-${g}`); }
    const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) if (i % 4 < 3) s += Math.abs(a[i] - b[i]); return s / (a.length * 0.75); }, names = Object.keys(all); let close = [1e9, '']; for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const d = diff(all[names[i]], all[names[j]]); if (d < close[0]) close = [+d.toFixed(1), `${names[i]}, ${names[j]}`]; }
    const least = names.map((n) => [diff(all[n], dry), n]).sort((a, b) => a[0] - b[0])[0]; console.log(JSON.stringify({ lamps: names.length, closest: close, 'shows least': [+least[0].toFixed(1), least[1]] })); t.check('fifteen', names.length === 15, names); t.check('each shows', least[0] > 2, least); t.check('no two alike', close[0] > 4, close);
    await t.ui.press(/^None$/); await sleep(150); t.check('None is the picture as it was', diff(await look(), dry) < 0.6); t.check('no script errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** Retouch finds the face by itself, changes the face and leaves the rest alone. */
  async retouch(t) {
    const { a } = await one(t, 'b_astro.mp4', { dur: 2, span: 2 }, 720, 1280); void a; const look = () => t.ev(async () => { await T.flush(); return Array.from(await T.pixels(0.5, 360, 640)); }), dry = await look(); await open(t, 'Retouch', 'retouch'); await t.ui.press(/^Retouch the face$/); if (!(await done(t, `!!epic.get().project.tracks.find((k) => k.kind === 'main').clips[0].mend?.smooth`))) return void t.check('the face was found', false); await sleep(600); await keep(t, 'retouch'); const now = await look(), c = await clip(t), w = c.worn.face[0], [x, y] = [w[1] * 360, w[2] * 640], r = w[3] * 360;
    let inn = 0, ni = 0, out = 0, no = 0; for (let v = 0; v < 640; v += 2) for (let u = 0; u < 360; u += 2) { const o = (v * 360 + u) * 4, d = (Math.abs(now[o] - dry[o]) + Math.abs(now[o + 1] - dry[o + 1]) + Math.abs(now[o + 2] - dry[o + 2])) / 3, q = Math.hypot(u - x, v - y); if (q < r * 0.35) { inn += d; ni++; } else if (q > r * 1.1) { out += d; no++; } }
    console.log(JSON.stringify({ 'on the face, beside it': [+(inn / ni).toFixed(2), +(out / no).toFixed(2)] })); t.check('the face changes', inn / ni > 3, inn / ni); t.check('the rest does not', out / no < 0.5, out / no); t.check('no script errors', !t.errors.length, t.errors.slice(0, 3));
  },
};
