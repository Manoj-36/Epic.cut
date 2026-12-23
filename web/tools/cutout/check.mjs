// node check.mjs FOLDER EXPECTED.json [threads] : runs the browser's loop (cutout.js) on the made-up clip of expect.py and compares.
import { readFile } from 'node:fs/promises';
import * as ort from 'onnxruntime-web';
import { Cutout } from '../../src/ai/track/lib/cutout.js';
const [dir, want, threads = '1'] = process.argv.slice(2);
ort.env.wasm.numThreads = +threads; ort.env.logLevel = 'error';
const picture = (i, S) => {
  const px = new Uint8Array(S * S * 3), k = S / 512, cx = (200 + 12 * i) * k, cy = (240 + 4 * i) * k;
  for (let y = 0, o = 0; y < S; y++) for (let x = 0; x < S; x++, o += 3) {
    const on = (x - cx) ** 2 + (y - cy) ** 2 < (80 * k) ** 2 || (Math.abs(x - cx) < 12 * k && y > cy && y < cy + 170 * k), v = (y - cy) / k * 0.3;
    const c = on ? [200 + v, 60 + v, 40 + v] : [(x / k * 0.3 + y / k * 0.2) % 256, (y / k * 0.5) % 256, ((x + y) / k * 0.25 + 60) % 256];
    for (let j = 0; j < 3; j++) px[o + j] = Math.floor(Math.min(255, Math.max(0, c[j])));
  }
  return px;
};
const exp = JSON.parse(await readFile(want)), S = exp.size, k = S / 512;
const c = await Cutout.create(ort, async (n) => new Uint8Array(await readFile(`${dir}/${n}`)), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
const got = [], ms = { see: [], tap: [], next: [], keep: [] }, time = async (n, f) => { const t = performance.now(), r = await f(); ms[n].push(performance.now() - t); return r; };
let f = await time('see', () => c.see(picture(0, S), 3));
let r = await time('tap', () => c.tap(f, [[120 * k, 160 * k], [280 * k, 410 * k]], [2, 3])); got.push(r);
r = await time('tap', () => c.tap(f, [[120 * k, 160 * k], [280 * k, 410 * k], [200 * k, 380 * k], [250 * k, 380 * k]], [2, 3, 1, 0], r.mask)); got.push(r);
await c.keep(f, r, 0, true);
for (let i = 1; i < exp.steps.length - 1; i++) { f = await time('see', () => c.see(picture(i, S), 3)); r = await time('next', () => c.next(f)); got.push(r); await time('keep', () => c.keep(f, r, i)); }
let bad = 0;
exp.steps.forEach((e, i) => {
  const cells = got[i].mask.reduce((a, v) => a + (v > 0), 0), step = Math.floor(S / 24), some = [];
  for (let a = 8; a < S / 4; a += step) for (let b = 8; b < S / 4; b += step) some.push(got[i].mask[a * S / 4 + b]);
  const off = Math.max(...some.map((v, j) => Math.abs(v - e.some[j])));
  if (Math.abs(cells - e.cells) > 0.01 * e.cells + 4 || off > 0.6) bad++;
  console.log(i, 'cells', cells, 'want', e.cells, 'largest difference', off.toFixed(3), 'sure', got[i].sure.toFixed(3), 'score', got[i].score.toFixed(2));
});
console.log(bad ? `${bad} steps differ` : 'same', Object.entries(ms).map(([n, v]) => `${n} ${Math.round([...v].sort((a, b) => a - b)[v.length >> 1])} ms`).join(', '), 'memory', Math.round(process.memoryUsage().rss / 1e6), 'MB');
process.exit(bad ? 1 : 0);
