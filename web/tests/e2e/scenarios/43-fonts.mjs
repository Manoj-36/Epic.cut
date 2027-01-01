// The fonts that are fetched when wanted: none before that, each really used by the engine, and Kannada with its joined letters whole, in the preview and in the file.
import { execFileSync } from 'node:child_process';
import { catalog, load as put_, model, project, text } from '../build.mjs';
import { exportTo, sleep } from '../lib.mjs';
import fs from 'node:fs';
const load = async (t, p) => { await t.ev(() => epic.player.resize(120, 120)); await put_(t, p); };
const dirs = fs.readdirSync(new URL('../../../src/fonts/', import.meta.url)).filter((x) => x !== 'packs'), slug = (n) => n.toLowerCase().replaceAll(' ', '-');
const ALL = catalog.FONTS.map((f) => f.id).filter((n) => dirs.includes(slug(n))), KN = ALL.filter((n) => catalog.HAS_KANNADA.test(n)), JOINED = 'ಕ್ಷ ಸ್ತ್ರೀ ಕ್ಕೆ ಜ್ಞ ರ್ಕ';
const scene = (font, words, more = {}, W = 640, H = 200) => { const p = project([], W, H); p.bg.color = '#204060'; const c = text(p, words, { dur: 3, ...more }, { font, size: 64, shadow: 0 }); return [p, c]; };
const asked = (t) => t.ev(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /more-[^/]*woff2$/.test(n)).length);
/** How far the engine's picture is from the same words drawn by the page with this font alone, and from Geist, on points with ink. Waits for the font. */
const near = (t, font, words) => t.ev(async (font, words) => {
  const own = (list) => { const c = new OffscreenCanvas(640, 200), x = c.getContext('2d'); x.fillStyle = '#204060'; x.fillRect(0, 0, 640, 200); x.textRendering = 'geometricPrecision'; x.font = `700 64px ${list}`; const m = x.measureText('Hg'); x.fillStyle = '#fff'; x.fillText(words, 320 - x.measureText(words).width / 2, 100 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); return x.getImageData(0, 0, 640, 200).data; };
  const off = (a, b) => { let s = 0, n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] > 40 || b[i] > 40) { s += Math.abs(a[i] - b[i]); n++; } return s / Math.max(1, n) / 2.55; };
  let d = 100, g = 0; for (let i = 0; i < 40; i++) { await document.fonts.ready; const a = await T.pixels(1, 640, 200); d = off(a, own(`"${font}", "Geist", "Noto Sans Kannada", "Nothing ${i}"`)); g = off(a, own(`"Geist", "Noto Sans Kannada", "Nothing ${i}"`)); if (d < 6 && g > 8) break; await new Promise((r) => setTimeout(r, 150)); }
  return { off: +d.toFixed(1), geist: +g.toFixed(1) };
}, font, words);

const own = (list) => async (t) => {
    const got = {}; for (const f of list()) { const say = KN.includes(f) ? JOINED : 'Hill 25'; const [q, c] = scene(f, say); await load(t, q); await t.ev((id) => epic.select(id), c.id); got[f] = await near(t, f, say); }
    const bad = Object.entries(got).filter(([, v]) => v.off > 6 || v.geist < 8); t.check(`${list().length} fonts are drawn with their own letters`, !bad.length, bad); t.measure('off', Math.max(...Object.values(got).map((v) => v.off)));
};
const LATIN = ALL.filter((n) => !KN.includes(n));
export default {
  latin1: own(() => LATIN.slice(0, 9)), latin2: own(() => LATIN.slice(9, 18)), latin3: own(() => LATIN.slice(18, 32)), latin4: own(() => LATIN.slice(32)), kannada: own(() => KN),
  async wanted(t) {
    t.check('every folder of fonts is in the list', dirs.length === ALL.length, [dirs.length, ALL.length]);
    const [p] = scene('Geist', 'Hello'); await load(t, p); await sleep(500); t.check('nothing is fetched before it is wanted', (await asked(t)) === 0, await asked(t));
  },
  async joined(t) {
    const bad = []; for (const f of KN) { const [p, c] = scene(f, JOINED); await load(t, p); await near(t, f, JOINED); await t.ev(async () => { globalThis.__r = await T.pixels(1, 640, 200); });
      for (const by of ['letter', 'word']) { const q = structuredClone(p); Object.assign(model.findClip(q, c.id).clip, { animLoop: 'p-ripple', pieces: { loop: { strength: 0, by } } }); await load(t, q); const d = await t.ev(async () => +T.diff(await T.pixels(1, 640, 200), __r).toFixed(3)); if (d > 0.4) bad.push([f, by, d]); } }
    t.check('Kannada is the same in pieces, in every font', !bad.length, bad);
  },
  async file(t) {
    const W = 640, H = 200, p = project([], W, H); p.bg.color = '#204060'; KN.forEach((f, i) => text(p, JOINED, { start: i, dur: 1 }, { font: f, size: 64, shadow: 0 }));
    await load(t, p); const f = await exportTo(t, null, { height: 200, fps: 30, codec: 'avc', format: 'mp4', quality: 1, audioOnly: false }, 'fonts.mp4'), off = [];
    for (let i = 0; i < KN.length; i++) { const pic = await t.ev(async (x) => Array.from(await T.pixels(x, 640, 200)).filter((_, k) => k % 4 === 1), i + 0.5 + 1e-4), b = execFileSync('ffmpeg', ['-v', 'error', '-i', f.file, '-vf', `select=eq(n\\,${i * 30 + 15}),scale=640:200`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 }); let d = 0, n = 0; pic.forEach((v, k) => { if (Math.max(v, b[k * 3 + 1]) > 90) { d += Math.abs(v - b[k * 3 + 1]); n++; } }); off.push(+(d / Math.max(1, n)).toFixed(1)); }
    t.check('the file has the same letters', Math.max(...off) < 20, off); t.measure('off', off);
  },
};
