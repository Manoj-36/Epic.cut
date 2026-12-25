// Draws the filter cards' pictures with the app's own engine: photo, square crop, the real filter, one frame.
// From web/, with the development server running:
//   EPIC_MEDIA=folder-of-photos node tools/filter-tiles.mjs [--only=daybreak,noir | --missing | --bands] [--url=http://127.0.0.1:5291/]
// previews/tiles.json says which photo stands for which filter: photo, at = [x, y] of the face or subject as shares of the photo, size = side of the crop as a share of the photo's shorter side, amount of the filter (1), band (only where the worked out colour is not good).
// The photos are not in git; previews/sources.json says where each comes from. The finished tiles (previews/filter/ID.webp) and the colours of the bands (previews/bands.json) are.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { MEDIA, open, start } from '../tests/e2e/lib.mjs';
import { catalog, imp, project, put } from '../tests/e2e/build.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, read = (f, d) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d);
const S = 240, OUT = 'previews/filter', BANDS = 'previews/bands.json', ids = catalog.FILTERS.map((f) => f.id);
const tiles = read('previews/tiles.json', {}), only = arg('only', '').split(',').filter(Boolean);
const lost = Object.keys(tiles).filter((k) => !ids.includes(k)); if (lost.length) throw new Error(`no such filter: ${lost}`);

/** A square of the photo with its subject a little above the middle, twice the size of the tile. */
const crop = (id, { photo, at: [x, y] = [0.5, 0.4], size = 1 }) => {
  const from = path.join(MEDIA, `${photo}.jpg`), to = `crop-${id}.jpg`, [w, h] = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', from]).toString().trim().split(',').map(Number);
  const s = Math.round(Math.min(w, h) * size), l = (v, m) => Math.round(Math.max(0, Math.min(m - s, v)));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', from, '-vf', `crop=${s}:${s}:${l(x * w - s / 2, w)}:${l(y * h - s * 0.42, h)},scale=${S * 2}:${S * 2}:flags=lanczos`, '-q:v', '2', path.join(MEDIA, to)]);
  return to;
};

const light = (c) => { const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const rgb = (h, s, l) => { const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h * 12) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; };
/** The band under the photo: the strongest colour of the filtered picture, most of all of its lower part, dark enough for white letters (4.5 to 1) and darker under a dark picture. Skin counts for less, or every portrait would be brown. */
const bandOf = (px) => {
  const bins = Array.from({ length: 24 }, () => ({ w: 0, x: 0, y: 0, s: 0 })); let all = 0, gray = 0, sum = 0;
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255], hi = Math.max(r, g, b), lo = Math.min(r, g, b), c = hi - lo, row = Math.floor(i / 4 / S) / S; all++; gray += c; sum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (c < 0.04) continue;
    let h = (hi === r ? ((g - b) / c + 6) % 6 : hi === g ? (b - r) / c + 2 : (r - g) / c + 4) / 6; const skin = h > 0.02 && h < 0.11 && c < 0.5, w = c * (0.5 + row) * (skin ? 0.45 : 1), k = bins[Math.floor(h * 24) % 24];
    k.w += w; k.x += w * Math.cos(h * 6.2832); k.y += w * Math.sin(h * 6.2832); k.s += w * (c / Math.max(0.05, 1 - Math.abs(hi + lo - 1)));
  }
  const best = bins.reduce((a, b) => (b.w > a.w ? b : a)), h = ((Math.atan2(best.y, best.x) / 6.2832) + 1) % 1, soft = Math.min(1, gray / all / 0.09), s = Math.min(0.72, Math.max(0.34, (best.s / (best.w || 1)) * 0.95)) * soft;
  let l = Math.min(0.52, 0.2 + 0.62 * sum / all), c; do { c = rgb(h, s, l); l -= 0.005; } while (1.05 / (light(c) + 0.05) < 4.7);
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

const jobs = Object.entries(tiles).filter(([k]) => (only.length ? only.includes(k) : process.argv.includes('--bands') ? false : !process.argv.includes('--missing') || !fs.existsSync(`${OUT}/${k}.webp`)));
fs.mkdirSync(OUT, { recursive: true });
if (jobs.length) {
const env = await start({ url: arg('url', 'http://127.0.0.1:5291/'), device: 'high' }), t = await open(env);
await t.ev(() => epic.player.resize(100, 100));
for (const [id, j] of jobs) {
  const file = crop(id, j), [a] = await imp(t, file); fs.unlinkSync(path.join(MEDIA, file));
  const p = project([a], S * 2, S * 2); put(p, a, { fit: 'cover', filter: id, filterAmount: j.amount ?? 1 });
  const made = await t.ev(async (p, s) => {
    epic.load(p); await T.flush(); const d = await T.pixels(0.5, s * 2, s * 2), big = new OffscreenCanvas(s * 2, s * 2), c = new OffscreenCanvas(s, s), x = c.getContext('2d'); big.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.buffer ?? d), s * 2, s * 2), 0, 0);
    x.imageSmoothingQuality = 'high'; x.drawImage(big, 0, 0, s, s); let b; for (let q = 0.86; q > 0.2; q -= 0.08) { b = await c.convertToBlob({ type: 'image/webp', quality: q }); if (b.size <= 11 * 1024) break; }
    const u = new Uint8Array(await b.arrayBuffer()); let r = ''; for (let i = 0; i < u.length; i += 8192) r += String.fromCharCode(...u.subarray(i, i + 8192)); return { file: btoa(r) };
  }, p, S);
  fs.writeFileSync(`${OUT}/${id}.webp`, Buffer.from(made.file, 'base64'));
}
const q = await t.probe(); console.log('WebGL errors:', q.glErrors.length); await env.stop();
}
const has = ids.filter((k) => fs.existsSync(`${OUT}/${k}.webp`)), band = (k) => tiles[k]?.band ?? bandOf(execFileSync('ffmpeg', ['-v', 'error', '-i', `${OUT}/${k}.webp`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']));
fs.writeFileSync(BANDS, `${JSON.stringify(Object.fromEntries(has.map((k) => [k, band(k)])), null, 1)}\n`);
console.log(jobs.length, 'tiles drawn, still missing:', ids.length - has.length);
