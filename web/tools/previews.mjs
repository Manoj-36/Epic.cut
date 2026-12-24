// Draws the ready-made picker pictures (public/previews) with the app's own engine and the real effect, filter or transition.
// From web/, with the development server running:
//   EPIC_MEDIA=folder-of-shots node tools/previews.mjs [--only=effect-aura,filter-chai] [--url=http://127.0.0.1:5190/] [--frames=folder]
// The shots are not in git; docs/preview-footage.md says what they are, where they come from and how to exchange one.
// Each loop: 22 pictures of 144 by 180 at 12 a second (1.8 s) in one WebP, 6 in a row, and one still.
import fs from 'node:fs';
import path from 'node:path';
import { MEDIA, open, start } from '../tests/e2e/lib.mjs';
import { imp, project, put } from '../tests/e2e/build.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const W = 144, H = 180, FPS = 12, N = 22, COLS = 6, OUT = 'public/previews', LIST = 'src/ui/panels/fx/loops.json';
/** What is drawn on which shot. `amount`, `still` (which picture stands for it) and `from` (second of the clip at which it starts) only where the plain choice is not the clearest. `grow`: the effect comes on and goes again, where a still look would not say what it does. `cut`: the shot comes with its outline. `scale`: the clip stands closer, and what the effect does to it with it. `split`: drawn across the plain picture, as filters are. */
const E = (id, shot, o = {}) => ({ kind: 'effect', id, shot, ...o }), T = (id, a, b, o = {}) => ({ kind: 'transition', id, shot: a, next: b, still: 10, ...o }), F = (id, shot, o = {}) => ({ kind: 'filter', id, shot, ...o });
export const JOBS = JSON.parse(fs.readFileSync(new URL('./previews.json', import.meta.url), 'utf8')).map(([k, ...a]) => ({ effect: E, transition: T, filter: F })[k](...a));

const only = arg('only', '').split(',').filter(Boolean), jobs = JOBS.filter((j) => !only.length || only.includes(`${j.kind}-${j.id}`));
const env = await start({ url: arg('url', 'http://127.0.0.1:5190/'), device: 'high' }), t = await open(env), kb = {};
await t.ev(() => epic.player.resize(100, 100));
const have = new Map(), shot = async (n) => { if (!have.has(n)) have.set(n, (await imp(t, `${n}.mp4`))[0]); return have.get(n); };
const cuts = new Map(), outline = async (n) => { if (!cuts.has(n)) cuts.set(n, await t.ev(async (s) => (await import('/src/ui/store.ts')).addExtra('matte', new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], 'true')), fs.readFileSync(path.join(MEDIA, `${n}.matte`)).toString('base64'))); return cuts.get(n); };
const list = JSON.parse(fs.readFileSync(LIST, 'utf8')); Object.assign(list, { w: W, h: H, fps: FPS, cols: COLS }); fs.mkdirSync(OUT, { recursive: true });
for (const j of jobs) {
  const name = `${j.kind}-${j.id}`, a = await shot(j.shot), b = j.next && await shot(j.next), full = { fit: 'cover', ...(j.scale ? { scale: j.scale } : {}) };
  const make = (on, amount = j.amount) => {
    const p = project(b ? [a, b] : [a], 576, 720), c = put(p, a, { ...full, span: b ? 2 : Math.min(3.6, a.duration), ...(on && j.kind === 'effect' ? { effect: j.id, effectAmount: amount ?? 0.7, ...(j.size ? { effectSize: j.size } : {}), ...(j.speed ? { effectSpeed: j.speed } : {}) } : on && j.kind === 'filter' ? { filter: j.id, filterAmount: j.amount ?? 1 } : {}) });
    if (j.cut) { const f = cuts.get(j.shot); p.files = [f].filter(Boolean); c.matte = f.id; }
    if (b) put(p, b, { ...full, span: 2, trans: { id: j.id, dur: 1 } });
    return p;
  };
  if (j.cut) await outline(j.shot);
  // A transition rests on the first shot, plays in a second, rests on the second. A filter (and an effect with `split`) is drawn across the plain picture and back again; its still is half plain, half with it.
  const at = Array.from({ length: N }, (_, i) => (b ? 2 - 0.5 + (i - 5) / FPS : (j.from ?? 0) + i / FPS)), plain = j.kind === 'filter' || !!j.split;
  const grab = (p, l) => t.ev(async (p, l, w, h) => { epic.load(p); await T.flush(); const out = []; for (const x of l) { const d = await T.pixels(x, w * 2, h * 2), c = new OffscreenCanvas(w * 2, h * 2); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.buffer ?? d), w * 2, h * 2), 0, 0); out.push(c); } (globalThis.__got ??= []).push(out); return out.length; }, p, l, W, H);
  await t.ev(() => { globalThis.__got = []; }); if (j.grow) { for (let i = 0; i < N; i++) { const e = Math.min(1, Math.max(0, i < 12 ? (i - 2) / 7 : (N - i) / 5)); await grab(make(true, (j.amount ?? 0.7) * e * e * (3 - 2 * e)), [at[i]]); } await t.ev(() => { __got = [__got.flat()]; }); } else await grab(make(true), at); if (plain) await grab(make(false), at);
  const made = await t.ev(async (w, h, n, cols, still, q, compare) => {
    const [on, off] = __got, s = new OffscreenCanvas(w * cols, h * Math.ceil(n / cols)), x = s.getContext('2d'), one = new OffscreenCanvas(w, h), y = one.getContext('2d'); x.imageSmoothingQuality = y.imageSmoothingQuality = 'high';
    const b64 = async (b) => { const u = new Uint8Array(await b.arrayBuffer()); let r = ''; for (let i = 0; i < u.length; i += 8192) r += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(r); }, single = [];
    /** The plain picture from column k on, and the line between. */
    const half = (x, pic, X, Y, k) => { if (k >= w) return; x.drawImage(pic, k * 2, 0, (w - k) * 2, h * 2, X + k, Y, w - k, h); if (k) { x.fillStyle = '#fff'; x.fillRect(X + k - 1, Y, 2, h); } };
    for (let i = 0; i < n; i++) {
      const X = (i % cols) * w, Y = Math.floor(i / cols) * h; x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.drawImage(on[i], X, Y, w, h);
      if (off?.[i]) { const e = Math.max(0, Math.min(1, i < 13 ? (i - 2) / 7 : (n - 1 - i) / 6)); half(x, off[i], X, Y, Math.round(w * e * e * (3 - 2 * e))); } x.restore();
      if (compare) { y.drawImage(s, X, Y, w, h, 0, 0, w, h); single.push(await b64(await one.convertToBlob({ type: 'image/png' }))); }
    }
    // How far the held picture is from the plain one, at the size of the tile: 0 to 255.
    let apart = 0; if (off) { const px = (p) => { y.drawImage(p, 0, 0, w, h); return y.getImageData(0, 0, w, h).data; }, a = px(on[11]), b = px(off[11]); for (let i = 0; i < a.length; i++) apart += Math.abs(a[i] - b[i]) / (w * h * 3); /* both opaque */ }
    y.drawImage(on[still], 0, 0, w, h); if (off) half(y, off[still], 0, 0, w / 2); let best = null; for (let k = q; k > 0.15; k -= 0.07) { best = await s.convertToBlob({ type: 'image/webp', quality: k }); if (best.size <= 40 * 1024) break; } /* busy pictures (spray, leaves) take a coarser grain rather than more weight */
    return { loop: await b64(best), still: await b64(await one.convertToBlob({ type: 'image/webp', quality: 0.8 })), single, apart };
  }, W, H, N, COLS, j.still ?? 14, j.q ?? 0.62, !!arg('frames', ''));
  for (const k of ['loop', 'still']) fs.writeFileSync(`${OUT}/${name}.${k}.webp`, Buffer.from(made[k], 'base64'));
  if (arg('frames', '')) { const d = `${arg('frames')}/${name}`; fs.mkdirSync(d, { recursive: true }); made.single.forEach((s, i) => fs.writeFileSync(`${d}/${String(i).padStart(2, '0')}.png`, Buffer.from(s, 'base64'))); }
  list.items[name] = N; kb[name] = `${Math.round(fs.statSync(`${OUT}/${name}.loop.webp`).size / 102.4) / 10} + ${Math.round(fs.statSync(`${OUT}/${name}.still.webp`).size / 102.4) / 10} KB`; console.log(name, kb[name], plain ? `differs by ${made.apart.toFixed(1)} of 255${made.apart < 14 ? ': TOO LITTLE, choose another shot' : ''}` : '');
}
const names = new Set(JOBS.map((j) => `${j.kind}-${j.id}`)); list.items = Object.fromEntries(Object.entries(list.items).filter(([k]) => names.has(k)).sort());
fs.writeFileSync(LIST, `${JSON.stringify(list)}\n`);
const q = await t.probe(); console.log('WebGL errors:', q.glErrors.length); await env.stop();
