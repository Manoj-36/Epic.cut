// Draws the picker pictures of the effects and transitions (previews/effect/ID.webp, previews/transition/ID.webp, 240 by 240) with the app's own engine.
// From web/, with the development server running:
//   EPIC_MEDIA=folder-of-shots node tools/tiles.mjs [--only=aura,crowd | --kind=effect] [--new: only what has none yet] [--part=1/2] [--url=http://127.0.0.1:5190/]
// With --loops (`from`: where it starts, on a clip of 6 seconds, for what happens at the end of one) it draws the moving ones instead, for every transition and every effect that moves by itself; `loop`: seconds between two of 16 frames, false: none (previews/KIND/ID.loop.webp, frames of 160 by 160, and beside it ID.loop.json, which tools/cards.mjs reads). One in which hardly anything moves is left out.
// The shots are not in git: previews/sources.json says which photos they are and where they come from. NAME.jpg (or .mp4) is the
// picture, NAME.cells its outline (512 by 512, one byte each; with NAME.path.json, [second, left, top, right, bottom] in pixels of the picture, beside it the outline moves along that path),
// NAME.face.json where eyes and face or hands are. What is drawn on which shot, how strongly and at which moment `t`: tools/tiles.json.
// `area`: only in this part of the picture, [middle x, middle y, width, height] from -0.5 to 0.5 round the middle, for effects that lie on one thing.
// `mix`: laid over the moments that much later, so a movement shows. `bands`: upright strips of these moments side by side. `half`: the left half without the effect, for those that are only seen beside the picture as it was. `by`: go there in steps of so many seconds, for effects that keep copies of earlier moments. `look`: tries 24 moments so far apart and takes one of the strongest. `sharp`: more contrast in the small picture.
import fs from 'node:fs';
import path from 'node:path';
import { MEDIA, open, start } from '../tests/e2e/lib.mjs';
import { add, imp, project, put } from '../tests/e2e/build.mjs';
import { packCells, packMatte } from '../src/engine/matte.ts';
import { effectSets } from '../src/core/catalog.ts';
import { LIKES_CUT, needOf } from '../src/core/wear.ts';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const S = 240, OUT = 'previews', MOST = 11 * 1024, only = arg('only', '').split(',').filter(Boolean), kind = arg('kind', ''), fresh = process.argv.includes('--new'), loops = process.argv.includes('--loops'), [part, of] = arg('part', '1/1').split('/').map(Number);
/** [kind, id, shot, settings] and for a transition [kind, id, first shot, next shot, settings]. */
const all = JSON.parse(fs.readFileSync(new URL('./tiles.json', import.meta.url), 'utf8')).filter(([k, id, ...o]) => (!only.length || only.includes(id)) && (!kind || k === kind) && !(fresh && fs.existsSync(`${OUT}/${k}/${id}${loops ? '.loop' : ''}.webp`)) && (!loops || (o.at(-1)?.loop ?? (k === 'transition' || (k === 'effect' && effectSets(id).speed))))), n = Math.ceil(all.length / of), jobs = all.slice((part - 1) * n, part * n);
const bare = (p) => { const q = structuredClone(p); for (const t of q.tracks) for (const c of t.clips) c.effect = ''; return q; };
const env = await start({ url: arg('url', 'http://127.0.0.1:5190/'), device: 'high' }), t = await open(env), shots = new Map(), at = (f) => path.join(MEDIA, f);
await t.ev(() => epic.player.resize(100, 100));
const shot = async (name) => {
  if (shots.has(name)) return shots.get(name);
  const [asset] = await imp(t, fs.existsSync(at(`${name}.mp4`)) ? `${name}.mp4` : `${name}.jpg`), s = { asset };
  if (fs.existsSync(at(`${name}.cells`))) {
    const bytes = packCells(new Uint8Array(fs.readFileSync(at(`${name}.cells`))), 512, 512), way = fs.existsSync(at(`${name}.path.json`)) ? JSON.parse(fs.readFileSync(at(`${name}.path.json`), 'utf8')) : [[0, 0, 0, asset.width, asset.height]];
    const pack = Buffer.from(await packMatte(asset.width, asset.height, way.map(([t, l, o, r, b]) => ({ t, rect: [l, o, r - l, b - o], w: 512, h: 512, bytes }))).arrayBuffer()).toString('base64');
    s.matte = await t.ev(async (b) => (await import('/src/ui/store.ts')).addExtra('matte', new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], 'true')), pack);
  }
  if (fs.existsSync(at(`${name}.face.json`))) s.worn = JSON.parse(fs.readFileSync(at(`${name}.face.json`), 'utf8'));
  shots.set(name, s); return s;
};
for (const [k, id, a, ...rest] of jobs) {
  const o = rest.at(-1) && typeof rest.at(-1) === 'object' ? rest.at(-1) : {}, { t: when, sharp, by, look, mix, bands, half, area, loop, from, ...set } = o, one = await shot(a), two = k === 'transition' ? await shot(rest[0]) : null;
  const p = project([one.asset, ...(two && two !== one ? [two.asset] : [])], 720, 720), long = one.asset.kind === 'video' ? {} : { dur: loops && from === undefined ? 12 : 6 };
  const c = put(p, one.asset, { fit: 'cover', ...long, ...(two ? { dur: 3 } : { effect: id, effectAmount: 0.8, ...set }) });
  if (area) { c.effect = ''; add(p, 'fx', { start: 0, dur: c.dur, effect: id, effectAmount: 0.8, ...set, mask: { shape: 'rect', x: area[0], y: area[1], w: area[2], h: area[3], rotation: 0, feather: 0.03, invert: false, round: 0.2 } }); }
  if (!two && one.matte && (needOf(id) === 'cut' || LIKES_CUT.has(id))) { p.files = [one.matte]; c.matte = one.matte.id; }
  if (!two && one.worn && needOf(id) && needOf(id) !== 'cut') c.worn = one.worn;
  if (two) put(p, two.asset, { fit: 'cover', dur: 3, trans: { id, dur: 1, ...set } });
  if (loops) {
    const got = await t.ev(async (p, at, step, n, cols, most, by) => {
      epic.load(p); await T.flush(); const s = 160, o = new OffscreenCanvas(s * cols, s * Math.ceil(n / cols)), x = o.getContext('2d'), c = new OffscreenCanvas(s * 2, s * 2); x.imageSmoothingQuality = 'high'; let was = null, moved = 0;
      if (by) for (let q = 0; q < at; q += by) await T.pixels(Math.ceil(q * p.fps - 0.01) / p.fps, s * 2, s * 2);
      for (let i = 0; i < n; i++) { const d = await T.pixels(at + i * step, s * 2, s * 2), v = d.buffer ?? d; if (was) moved = Math.max(moved, T.diff(was, d)); else was = d; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(v), s * 2, s * 2), 0, 0); x.drawImage(c, (i % cols) * s, Math.floor(i / cols) * s, s, s); }
      let b; for (let q = 0.8; q > 0.08; q -= 0.06) { b = await o.convertToBlob({ type: 'image/webp', quality: q }); if (b.size <= most) break; }
      const u = new Uint8Array(await b.arrayBuffer()); let r = ''; for (let i = 0; i < u.length; i += 8192) r += String.fromCharCode(...u.subarray(i, i + 8192)); return [btoa(r), +moved.toFixed(2)];
    }, p, two ? 2.4 : from ?? when ?? 0.5, loop || (two ? 0.08 : 0.1), 16, 4, 28 * 1024, by), [film, moved] = got, base = `${OUT}/${k}/${id}.loop`;
    if (moved < 1.5) { for (const e of ['.webp', '.json']) fs.rmSync(base + e, { force: true }); console.log(k, id, 'stands still', moved); continue; }
    fs.writeFileSync(`${base}.webp`, Buffer.from(film, 'base64')); fs.writeFileSync(`${base}.json`, `${JSON.stringify({ n: 16, cols: 4, fps: 12 })}\n`);
    console.log(k, id, 'moving', moved, Math.round(film.length * 0.075) / 100, 'KB'); continue;
  }
  const got = await t.ev(async (p, at, s, most, sharp, by, look, bare, mix, bands, half) => {
    if (look) { epic.load(bare); await T.flush(); const was = await T.pixels(0.5, 80, 80); epic.load(p); await T.flush(); const l = []; for (let i = 1; i <= 24; i++) { const x = i * look; l.push([T.diff(was, await T.pixels(x, 80, 80)), x]); } l.sort((a, b) => b[0] - a[0]); at = l[1][1]; }
    epic.load(p); await T.flush(); if (by) for (let x = 0; x < at; x += by) await T.pixels(Math.ceil(x * p.fps - 0.01) / p.fps, s * 3, s * 3); const d = await T.pixels(at, s * 3, s * 3); if (bands) for (const [i, m] of bands.entries()) { const e = await T.pixels(m, s * 3, s * 3), w = s * 3; for (let y = 0; y < w; y++) for (let x = Math.round((i * w) / bands.length); x < Math.round(((i + 1) * w) / bands.length); x++) for (let c = 0; c < 4; c++) d[(y * w + x) * 4 + c] = e[(y * w + x) * 4 + c]; } if (mix) { const l = [d]; for (const m of mix) l.push(await T.pixels(at + m, s * 3, s * 3)); for (let i = 0; i < d.length; i++) { let v = 0; for (const x of l) v += x[i]; d[i] = v / l.length; } } if (half) { epic.load(bare); await T.flush(); const e = await T.pixels(at, s * 3, s * 3), w = s * 3; for (let y = 0; y < w; y++) for (let x = 0; x < w / 2 + 5; x++) for (let c = 0; c < 4; c++) d[(y * w + x) * 4 + c] = x > w / 2 - 5 ? 255 : e[(y * w + x) * 4 + c]; } const c = new OffscreenCanvas(s * 3, s * 3), o = new OffscreenCanvas(s, s), x = o.getContext('2d');
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.buffer ?? d), s * 3, s * 3), 0, 0); x.imageSmoothingQuality = 'high'; if (sharp) x.filter = `contrast(${sharp})`; x.drawImage(c, 0, 0, s, s);
    let b; for (let q = 0.86; q > 0.2; q -= 0.06) { b = await o.convertToBlob({ type: 'image/webp', quality: q }); if (b.size <= most) break; }
    const u = new Uint8Array(await b.arrayBuffer()); let r = ''; for (let i = 0; i < u.length; i += 8192) r += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(r);
  }, p, when ?? (two ? 3 : 1.3), S, MOST, sharp, by, look, (look || half) && bare(p), mix, bands, half);
  fs.mkdirSync(`${OUT}/${k}`, { recursive: true }); fs.writeFileSync(`${OUT}/${k}/${id}.webp`, Buffer.from(got, 'base64')); console.log(k, id, Math.round(got.length * 0.075) / 100, 'KB');
}
const q = await t.probe(); console.log(jobs.length, 'tiles, WebGL errors:', q.glErrors.length, t.errors.filter((e) => !/WebSocket/.test(e)).slice(0, 2).join('\n')); await env.stop();
