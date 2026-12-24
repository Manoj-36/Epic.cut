// A drawn figure whose outline is known exactly at every moment: arms that hang with a gap to the body, swing and stretch
// out, legs that walk. It stands before filmed grass or gravel. node tests/track/figure.mjs [--again] makes
// tests/media/figure.mp4 (60 pictures a second, 3 seconds); the browser test compares cut-outs with inside().
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
export const W = 720, H = 1280, FPS = 60, DUR = 3;
const cap = (x, y, ax, ay, bx, by, r0, r1) => { const dx = bx - ax, dy = by - ay, u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - ax - u * dx, y - ay - u * dy) - (r0 + (r1 - r0) * u); };
const ell = (x, y, cx, cy, a, b) => { const k = Math.hypot((x - cx) / a, (y - cy) / b); return (k - 1) * Math.min(a, b); };
/** Where its parts are at a moment. Sizes in pixels. */
export const pose = (t) => {
  const s = 1 - 0.1 * t, cx = 360 + 60 * Math.sin(t * 1.6), cy = 640 + 20 * Math.sin(t * 2), lift = 0.5 - 0.5 * Math.cos((Math.PI * 2 * t) / 2.2), step = Math.sin(t * 6), L = [];
  const p = (x, y) => [cx + x * s, cy + y * s], arm = (side) => { const a = 0.32 + 1.28 * lift + 0.08 * Math.sin(t * 7 + side), b = a - 0.25 * (1 - lift), sx = side * 72, sy = -120, ex = sx + side * Math.sin(a) * 100, ey = sy + Math.cos(a) * 100, hx = ex + side * Math.sin(b) * 95, hy = ey + Math.cos(b) * 95; L.push(['shirt', ...p(sx, sy), ...p(ex, ey), 25 * s, 20 * s], ['shirt', ...p(ex, ey), ...p(hx, hy), 20 * s, 15 * s], ['skin', ...p(hx + side * Math.sin(b) * 14, hy + Math.cos(b) * 14), ...p(hx + side * Math.sin(b) * 34, hy + Math.cos(b) * 34), 15 * s, 9 * s]); };
  for (const side of [-1, 1]) { const f = side * step * 26; L.push(['cloth', ...p(side * 32, 90), ...p(side * 40 + f * 0.4, 215), 33 * s, 24 * s], ['cloth', ...p(side * 40 + f * 0.4, 215), ...p(side * 42 + f, 330), 24 * s, 19 * s], ['shoe', ...p(side * 40 + f, 346), ...p(side * 58 + f, 350), 15 * s, 12 * s]); }
  arm(-1); arm(1); L.push(['shirt', ...p(0, -90), ...p(0, 70), 74 * s, 62 * s], ['skin', ...p(0, -190), ...p(0, -150), 24 * s, 26 * s]);
  return { parts: L, head: [...p(0, -232), 42 * s, 52 * s] };
};
/** Signed distance to the outline: below 0 is inside. */
export const inside = (q, x, y) => { let d = ell(x, y, ...q.head); for (const c of q.parts) d = Math.min(d, cap(x, y, c[1], c[2], c[3], c[4], c[5], c[6])); return d; };
const COLOUR = { shirt: [38, 42, 66], cloth: [62, 74, 104], skin: [186, 132, 102], shoe: [214, 210, 202], hair: [36, 28, 26] };
const make = (out, back) => {
  const bg = execFileSync('ffmpeg', ['-v', 'error', '-stream_loop', '-1', '-i', back, '-t', String(DUR), '-vf', `scale=${W + 40}:${H + 40}:force_original_aspect_ratio=increase,crop=${W + 40}:${H + 40},fps=${FPS}`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e9 }), BW = W + 40, n = DUR * FPS, all = Buffer.alloc(W * H * 3 * 30), tmp = [];
  for (let k = 0; k < n; k++) {
    const t = k / FPS, q = pose(t), ox = Math.round(20 + 18 * Math.sin(t * 1.3)), oy = Math.round(20 + 15 * Math.sin(t * 1.9)), at = (k % 30) * W * H * 3;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = at + (y * W + x) * 3, b = ((y + oy) * BW + x + ox) * 3; let r = bg[b], g = bg[b + 1], v = bg[b + 2];
      const put = (d, c, u) => { const a = Math.max(0, Math.min(1, 0.5 - d)); if (!a) return; const s = 0.82 + 0.3 * u + 0.07 * Math.sin(x * 0.9 + y * 0.31) * Math.sin(y * 0.47); r += (c[0] * s - r) * a; g += (c[1] * s - g) * a; v += (c[2] * s - v) * a; };
      if (y > 250 && y < 1080) { for (const c of q.parts) { const m = c[5] + 2; if (x < Math.min(c[1], c[3]) - m || x > Math.max(c[1], c[3]) + m || y < Math.min(c[2], c[4]) - m || y > Math.max(c[2], c[4]) + m) continue; const d = cap(x + 0.5, y + 0.5, c[1], c[2], c[3], c[4], c[5], c[6]); if (d < 1) put(d, COLOUR[c[0]], Math.min(1, -d / c[5])); } if (y < 560) { const h = ell(x + 0.5, y + 0.5, ...q.head); if (h < 1) put(h, y < q.head[1] - 8 ? COLOUR.hair : COLOUR.skin, Math.min(1, -h / 40)); } }
      all[o] = r; all[o + 1] = g; all[o + 2] = v;
    }
    if (k % 30 === 29 || k === n - 1) { const f = `${out}.${tmp.length}.raw`; fs.writeFileSync(f, all.subarray(0, ((k % 30) + 1) * W * H * 3)); tmp.push(f); }
  }
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', String(FPS), '-i', `concat:${tmp.join('|')}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=out_color_matrix=bt709', '-crf', '20', '-bf', '0', '-g', '60', out]); for (const f of tmp) fs.unlinkSync(f);
};
const here = path.dirname(fileURLToPath(import.meta.url));
export const file = path.join(process.env.EPIC_MEDIA || path.join(here, '../media'), 'figure.mp4');
export const need = (again = false) => { if (again || !fs.existsSync(file)) make(file, path.join(here, '../media/b_gravel.mp4')); return file; };
if (process.argv[1] === fileURLToPath(import.meta.url)) { need(process.argv.includes('--again')); console.log(file, fs.statSync(file).size); }
/** The true outline as a file, on cells of `cell` pixels, for tests that need no model. */
export const outline = async (dur = DUR, cell = 9, fps = 30, view = null) => {
  const { packCells, packMatte } = await import('../../src/engine/matte.ts'), pics = [], w = Math.ceil(690 / cell), h = Math.ceil(780 / cell);
  for (let k = 0; k <= dur * fps; k++) { const t = k / fps, q = pose(t), c = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c[y * w + x] = Math.max(0, Math.min(255, (0.5 - inside(q, 15 + (x + 0.5) * cell, 280 + (y + 0.5) * cell) / (2 * cell)) * 255)); pics.push({ t, rect: [15, 280, w * cell, h * cell], w, h, bytes: packCells(c, w, h) }); }
  // For a film that shows only the part `view` (left, top, width, height) of it, each outline cut close, as the ones that are found are.
  if (view) return Buffer.from(await packMatte(view[2], view[3], pics.map((p) => { const q = pose(p.t), b = [1e9, 1e9, 0, 0]; for (const c of [...q.parts.map((c) => [Math.min(c[1], c[3]), Math.min(c[2], c[4]), Math.max(c[1], c[3]), Math.max(c[2], c[4]), Math.max(c[5], c[6])]), [q.head[0], q.head[1], q.head[0], q.head[1], q.head[3]]]) { b[0] = Math.min(b[0], c[0] - c[4]); b[1] = Math.min(b[1], c[1] - c[4]); b[2] = Math.max(b[2], c[2] + c[4]); b[3] = Math.max(b[3], c[3] + c[4]); }
    const X = Math.floor(b[0]) - cell, Y = Math.floor(b[1]) - cell, n = Math.ceil((b[2] - b[0]) / cell) + 2, m = Math.ceil((b[3] - b[1]) / cell) + 2, k = new Uint8Array(n * m); for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) k[y * n + x] = Math.max(0, Math.min(255, (0.5 - inside(q, X + (x + 0.5) * cell, Y + (y + 0.5) * cell) / (2 * cell)) * 255));
    return { t: p.t, rect: [X - view[0], Y - view[1], n * cell, m * cell], w: n, h: m, bytes: packCells(k, n, m) }; })).arrayBuffer());
  return Buffer.from(await packMatte(W, H, pics).arrayBuffer());
};
