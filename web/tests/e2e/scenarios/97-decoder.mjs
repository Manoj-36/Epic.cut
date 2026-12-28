// Chrome's own video reader without the app: which way of letting one go makes the page on Android close itself? Runs when EPIC_LAB is set.
import fs from 'node:fs';
import { sleep } from '../lib.mjs'; import { imp, load, project, put } from '../build.mjs';
const CLIP = JSON.parse(fs.readFileSync(new URL('../decoder-clip.json', import.meta.url), 'utf8'));
const inside = async (clip, mode, ms) => {
  const src = `onmessage = async ({ data: [clip, mode, ms] }) => {
    const un = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), cfg = { codec: clip.codec, codedWidth: 720, codedHeight: 1280, description: un(clip.description), optimizeForLatency: true };
    const chunks = clip.chunks.map(([t, k, b]) => new EncodedVideoChunk({ type: k ? 'key' : 'delta', timestamp: t, data: un(b) })), sleep = (n) => new Promise((r) => setTimeout(r, n)), rnd = (n) => Math.random() * n | 0;
    let rounds = 0, came = 0, errs = 0; const t0 = performance.now(), cv = new OffscreenCanvas(720, 1280), x = cv.getContext('2d');
    const make = (keep) => { const o = { held: [] }; o.d = new VideoDecoder({ output: (f) => { came++; if (keep) o.held.push(f); else f.close(); }, error: () => { errs++; } }); o.d.configure(cfg); return o; };
    const feed = (o, n) => { for (let i = 0; i < n && o.d.state === 'configured'; i++) o.d.decode(chunks[i % chunks.length === i ? i : 0]); }, free = (o) => { for (const f of o.held) f.close(); o.held.length = 0; }, shut = (o) => { if (o.d.state !== 'closed') o.d.close(); };
    const say = setInterval(() => postMessage({ rounds, came, errs, s: (performance.now() - t0) / 1000 | 0 }), 1000);
    const M = {
      calm: async () => { const o = make(true); feed(o, 12); await o.d.flush().catch(() => {}); free(o); shut(o); },
      close: async () => { const o = make(false); feed(o, 1 + rnd(12)); await sleep(rnd(250)); shut(o); },
      held: async () => { const o = make(true); feed(o, 12); await sleep(rnd(400)); shut(o); await sleep(rnd(200)); free(o); },
      copied: async () => { const o = make(true); feed(o, 12); await sleep(rnd(400)); shut(o); for (const f of o.held) { x.drawImage(f, 0, 0); f.close(); } o.held.length = 0; },
      reset: async () => { const o = make(false); for (let i = 0; i < 6; i++) { feed(o, 1 + rnd(12)); await sleep(rnd(250)); if (o.d.state === 'closed') break; o.d.reset(); o.d.configure(cfg); } await o.d.flush().catch(() => {}); shut(o); },
      renewed: async () => { let o = make(false); for (let i = 0; i < 6; i++) { feed(o, 1 + rnd(12)); await sleep(rnd(250)); shut(o); o = make(false); } await o.d.flush().catch(() => {}); shut(o); },
      idle: async () => { const o = make(false); for (let i = 0; i < 6; i++) { feed(o, 1 + rnd(12)); await o.d.flush().catch(() => {}); await sleep(rnd(60)); if (o.d.state === 'closed') break; o.d.reset(); o.d.configure(cfg); } shut(o); },
      flushed: async () => { const o = make(false); feed(o, 8); const f = o.d.flush().catch(() => {}); await sleep(rnd(200)); shut(o); await f; },
      many: async () => { await Promise.all([0, 1, 2, 3].map(async () => { const o = make(true); feed(o, 1 + rnd(14)); await sleep(rnd(500)); if (rnd(2)) { free(o); shut(o); } else { shut(o); await sleep(rnd(100)); free(o); } })); },
    };
    while (performance.now() - t0 < ms) { await M[mode](); rounds++; await sleep(5); }
    clearInterval(say); postMessage({ rounds, came, errs, end: true });
  }`;
  const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  return new Promise((ok, bad) => { w.onmessage = (e) => { globalThis.__at = e.data; if (e.data.end) { w.terminate(); ok(e.data); } }; w.onerror = (e) => bad(new Error(e.message)); w.postMessage([clip, mode, ms]); });
};
const ms = +(process.env.EPIC_DEC_MS || 45000);
const T = (mode) => async (t) => {
  if (!process.env.EPIC_LAB) throw new t.Skip('only when asked for');
  let k; const r = await Promise.race([t.ev(inside, CLIP, mode, ms), new Promise((_, no) => { k = setTimeout(() => no(new Error(`the page closed itself: ${mode}`)), ms + 25000); })]).finally(() => clearTimeout(k));
  t.measure(mode, JSON.stringify(r)); console.log(`    ${mode}: ${JSON.stringify(r)}`);
};
/** The app itself: one project after another is opened, looked at in several places and played for a moment, as somebody does who cannot decide. */
const again = async (t) => {
  const A = await imp(t, 'figure.mp4', 'b_moto.mp4', 'b_bikes.mp4', 'b_cat.mp4'), many = +(process.env.EPIC_AGAIN || 24);
  for (let i = 0; i < many; i++) {
    const p = project(A, 720, 1280); for (let k = 0; k < 3; k++) put(p, A[(i + k) % 4], { fit: 'cover', dur: 1.5 }); await load(t, p);
    for (const at of [3.1, 0.4, 2.2]) { await t.ev((s) => epic.player.seek(s), at); await sleep(120); }
    await t.ev(() => epic.player.play()); await sleep(400); await t.ev(() => epic.player.pause());
  }
  const d = await t.ev(() => T.pixels(1, 180, 320).then((x) => x.length)); t.check(`${many} projects one after another`, d > 0); t.measure('projects opened', many);
};
export default { again, ...Object.fromEntries(['calm', 'close', 'held', 'copied', 'reset', 'renewed', 'idle', 'flushed', 'many'].map((m) => [m, T(m)])) };