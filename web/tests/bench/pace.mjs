// What smoothness costs, in processor time as well as in pictures a second: node tests/bench/pace.mjs [filter] [--device=low] [--url=…]
// Only good for comparing two versions on the same quiet machine, because the processor does the graphics chip's work here.
import fs from 'node:fs';
import { imp, load, project, put, text, add, catalog } from '../e2e/build.mjs';
import { exportTo, open, sleep, start } from '../e2e/lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const device = arg('device', 'low'), url = arg('url', 'http://127.0.0.1:5217/'), filter = new RegExp(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? '.');
const env = await start({ url, device });
/** Processor seconds used so far by the browser and everything it started. */
const used = () => { const kids = new Map(); for (const d of fs.readdirSync('/proc')) if (/^\d+$/.test(d)) try { const s = fs.readFileSync(`/proc/${d}/stat`, 'utf8'), q = s.slice(s.lastIndexOf(')') + 2).split(' '); (kids.get(+q[1]) ?? kids.set(+q[1], []).get(+q[1])).push([+d, (+q[11] + +q[12]) / 100]); } catch { /* gone */ } let sum = 0; const go = (p) => { for (const [k, s] of kids.get(p) ?? []) { sum += s; go(k); } }; go(process.pid); return sum; };
/** The same by thread, to see where it goes. */
const threads = () => { const kids = new Map(), all = {}; for (const d of fs.readdirSync('/proc')) if (/^\d+$/.test(d)) try { const s = fs.readFileSync(`/proc/${d}/stat`, 'utf8'); (kids.get(+s.slice(s.lastIndexOf(')') + 2).split(' ')[1]) ?? kids.set(+s.slice(s.lastIndexOf(')') + 2).split(' ')[1], []).get(+s.slice(s.lastIndexOf(')') + 2).split(' ')[1])).push(+d); } catch { /* gone */ } const go = (p) => { for (const k of kids.get(p) ?? []) { try { const kind = /--type=([\w-]+)/.exec(fs.readFileSync(`/proc/${k}/cmdline`, 'utf8').replaceAll('\0', ' '))?.[1] ?? 'browser'; for (const t of fs.readdirSync(`/proc/${k}/task`)) { const s = fs.readFileSync(`/proc/${k}/task/${t}/stat`, 'utf8'), i = s.lastIndexOf(')'), q = s.slice(i + 2).split(' '), n = `${kind}/${s.slice(s.indexOf('(') + 1, i).replace(/[\d#]+$/, '')}`; all[n] = (all[n] ?? 0) + (+q[11] + +q[12]) * 10; } } catch { /* gone */ } go(k); } }; go(process.pid); return all; };
const spent = (a, b, n) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, +((v - (a[k] ?? 0)) / n).toFixed(1)]).filter(([, v]) => v >= 0.8).sort((x, y) => y[1] - x[1]));
const kf = (n, d, lo, hi) => Array.from({ length: n }, (_, i) => ({ t: (i * d) / (n - 1), v: i % 2 ? hi : lo, e: ['ease', 'backOut', 'spring', 'ease', 'bounceOut'][i % 5] }));
const long = (as, blur) => {
  const [a, b, m] = as, p = project(as, 1080, 1920);
  for (let i = 0; i < 36; i++) put(p, i % 3 === 2 ? b : a, { ...(i % 3 === 2 ? { dur: 1 } : { in: (i * 1.3) % 8, span: 1 }), fit: 'cover', ...(blur && i % 2 ? { motion: 0.6 } : {}), kf: { scale: kf(3, 1, 1, 1.4), x: kf(3, 1, -0.1, 0.1), ...(i % 4 ? {} : { rotation: kf(2, 1, -8, 8) }) }, trans: i % 6 === 5 ? { id: 'slideU', dur: 0.3, ...(blur ? { blur: 0.8 } : {}) } : null });
  for (let i = 0; i < 6; i++) text(p, `Words ${i}`, { start: i * 5, dur: 4 }, { size: 90 }).kf = { y: kf(4, 4, -0.3, 0.3) };
  put(p, m, { span: 8 }, 'audio', 0); return p;
};
const hundred = async (t) => { const [a, b] = await imp(t, 'code.mp4', 'pic.jpg'), p = project([a, b], 1080, 1920); for (let i = 0; i < 100; i++) put(p, i % 4 === 3 ? b : a, i % 4 === 3 ? { dur: 1.2 } : { in: i % 8, span: 1.5 }); for (let i = 0; i < 40; i++) text(p, `Caption ${i}`, { start: i * 2, dur: 1.6 }); await load(t, p); await sleep(2500); };
const playing = async (t, p, ms = 6000) => { await load(t, p); await sleep(1500); const a = used(), h = threads(); let e; const r = await t.watch(0, 0, async () => { await sleep(ms); e = threads(); }), cpu = used() - a, n = p.fps * r.at; return { fps: r.fps, median: r.medianGap, p95: r.p95Gap, worst: r.worstGap, scale: r.scale, soundGaps: r.soundGaps, undecoded: r.undecoded, startMs: r.startMs, cpuMsPerFrame: Math.round((cpu * 1000) / n), cpuMsPerDrawn: Math.round((cpu * 1000) / Math.max(1, r.fps * (ms / 1000))), longest: r.longestTask, ...(process.env.THREADS ? { threads: spent(h, e, n) } : {}) }; };
/** Page frames while `f` runs: how even they are, and how long the page itself was busy. */
const frames = async (t, f) => { await t.long(); await t.ev(() => { globalThis.__g = []; globalThis.__on = true; let l = performance.now(); const f = () => { const n = performance.now(); __g.push(n - l); l = n; if (__on) requestAnimationFrame(f); }; requestAnimationFrame(f); }); const a = used(); await f(); const cpu = used() - a, g = await t.ev(() => { __on = false; return __g.slice(1).sort((x, y) => x - y); }), l = await t.long(); return { frames: g.length, median: Math.round(g[g.length >> 1]), p95: Math.round(g[(g.length * 0.95) | 0]), worst: Math.round(g.at(-1)), longTasks: l.length, longest: Math.max(0, ...l.map((x) => x.ms)), cpuMsPerFrame: Math.round((cpu * 1000) / g.length) }; };
const box = (t) => t.ev(() => { const r = document.querySelector('.tl').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
const MB = async (t) => { await t.cdp.send('HeapProfiler.collectGarbage'); const w = await t.worker().client.send('Runtime.getHeapUsage').then((x) => x.usedSize + (x.embedderHeapUsedSize ?? 0) + (x.backingStorageSize ?? 0), () => 0), q = await t.probe(); return { page: Math.round((await t.ev(() => performance.memory.usedJSHeapSize)) / 2 ** 20), engine: Math.round(w / 2 ** 20), decoders: q.decoders, pictures: q.frames, held: q.heldMB }; };
const all = {
  async keys(t) { return playing(t, long(await imp(t, 'code.mp4', 'pic.jpg', 'beat.wav'), false)); },
  async keysBlur(t) { return playing(t, long(await imp(t, 'code.mp4', 'pic.jpg', 'beat.wav'), true)); },
  async looks(t) { const [a] = await imp(t, 'hd.mp4'), p = project([a], 1080, 1920); put(p, a, { fit: 'cover', filter: catalog.FILTERS[3].id }); text(p, 'One day in Mysuru', { start: 0, dur: 6, animIn: 'lrise' }); add(p, 'sticker', { start: 0, dur: 6, sticker: catalog.STICKERS?.[0]?.id ?? '🔥', scale: 0.8, y: 0.25, animLoop: 'pulse' }); return playing(t, p, 5000); },
  async plain(t) { const [a] = await imp(t, 'hd.mp4'), p = project([a], 1080, 1920); put(p, a, { fit: 'cover' }); return playing(t, p, 5000); },
  async scrub(t) {
    const out = {};
    for (const f of ['hd.mp4', 'longgop.mp4']) {
      const [a] = await imp(t, f), p = project([a], 1080, 1920); put(p, a); await load(t, p); await sleep(900);
      await t.ev(() => { globalThis.__drawn = []; epic.player.remote.w.addEventListener('message', (e) => { if (e.data.type === 'drawn') __drawn.push([performance.now(), e.data.t]); }); });
      const d = a.duration, wait = `const until=async(x,t0)=>{while(!__drawn.some((q)=>Math.abs(q[1]-x)<1e-6)&&performance.now()-t0<9000)await new Promise((r)=>setTimeout(r,2));return Math.round(performance.now()-t0)};`;
      const jumps = await t.ev(`(async()=>{${wait}const o=[];for(const k of [.8,.1,.55,.3,.95,.05,.6,.4]){__drawn.length=0;const t0=performance.now();epic.player.seek(k*${d});o.push(await until(k*${d},t0));}return o.sort((x,y)=>x-y)})()`);
      await t.worker().evaluate(() => { globalThis.__shown = []; }); const c = used();
      const run = await t.ev(`(async()=>{${wait}__drawn.length=0;const t0=performance.now();let i=0;while(performance.now()-t0<2500){epic.player.seek(${d}*.9*Math.min(1,(performance.now()-t0)/2500));i++;await new Promise(requestAnimationFrame);}const t1=performance.now();epic.player.seek(${d}*.9);return {ms:t1-t0,settle:await until(${d}*.9,t1)}})()`);
      const seen = await t.worker().evaluate(() => { const x = globalThis.__shown; globalThis.__shown = null; return x; });
      out[f] = { jumpMedian: jumps[4], jumpWorst: jumps.at(-1), picturesPerSecond: +((seen.length * 1000) / (run.ms + run.settle)).toFixed(1), settle: run.settle, cpu: +(used() - c).toFixed(1) };
    }
    return out;
  },
  async timeline(t) { await hundred(t); const b = await box(t), y = b.y + b.h - 14; const drag = await frames(t, async () => { for (let i = 0; i < 4; i++) await t.ui.drag(b.x + b.w * 0.85, y, b.x + b.w * 0.1, y, { steps: 25, wait: 6 }); }); const pinch = t.d.touch ? await frames(t, async () => { for (let i = 0; i < 3; i++) { await t.ui.pinch(t.cdp, b.x + b.w / 2, b.y + b.h / 2, 30, 130, 20); await t.ui.pinch(t.cdp, b.x + b.w / 2, b.y + b.h / 2, 130, 30, 20); } }) : null; return { drag, pinch }; },
  async panels(t) {
    await hundred(t); const out = {};
    for (const n of ['Effects', 'Filters', 'Text', 'Stickers', 'Transitions']) for (const w of ['first', 'again']) {
      await t.ev(() => epic.set({ sel: [], sheet: null })); await sleep(500); await t.long();
      const b = await t.ui.need(new RegExp(`^${n}$`, 'i')); await t.ev(() => { globalThis.__t0 = 0; addEventListener('click', () => { __t0 = performance.now(); }, { once: true, capture: true }); }); await t.ui.tap(b.x, b.y);
      const ms = await t.ev(async () => { while (!__t0 || !document.querySelector('.sheet-body button,.lib button')) await new Promise((r) => setTimeout(r, 1)); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); return Math.round(performance.now() - __t0); });
      await sleep(2500); const l = await t.long(); (out[n] ??= {})[w] = [ms, Math.max(0, ...l.map((x) => x.ms)), l.reduce((s, x) => s + x.ms, 0)];
    }
    return { 'ms to first paint, longest task, all long tasks': out };
  },
  async first(t) {
    const out = {};
    for (const f of ['hd.mp4', 'code.mp4', 'hd.mp4']) {
      await t.ev(() => { epic.load({ ...epic.get().project, id: 'x' + Math.random(), assets: [], tracks: epic.get().project.tracks.map((k) => ({ ...k, clips: [] })) }); }); await sleep(600);
      const r = await t.ev(async (n) => { const file = await T.file(n); let n0 = 0, pic = 0, thumb = 0; const h = (e) => { if (e.data.type === 'drawn' && n0) pic ||= performance.now() - n0; if (e.data.type === 'thumb' && n0) thumb = performance.now() - n0; }; epic.player.remote.w.addEventListener('message', h); n0 = performance.now(); const as = await epic.importFiles([file]); const imported = performance.now() - n0; pic = 0; epic.addAssets(as, 'main', 0); const t0 = performance.now(); while ((!pic || performance.now() - n0 < thumb + 700) && performance.now() - t0 < 6000) await new Promise((r) => setTimeout(r, 5)); epic.player.remote.w.removeEventListener('message', h); return { imported: Math.round(imported), picture: Math.round(pic), lastThumb: Math.round(thumb) }; }, f);
      (out[f] ??= []).push(r);
    }
    return out;
  },
  async imports(t) {
    const seen = [await MB(t)];
    for (let i = 0; i < 30; i++) { await t.ev(async (i) => { const as = await T.imp(i % 2 ? 'code.mp4' : 'hd.mp4'); epic.addAssets(as, 'main', epic.player.duration); await T.flush(); epic.player.seek(epic.player.duration - 0.5); await new Promise((r) => setTimeout(r, 250)); }, i); if (i % 10 === 9) { await sleep(1500); seen.push(await MB(t)); } }
    return { seen };
  },
  /** Files as big as a phone's own, played one after the other. Needs tests/media/big20.mp4 (20 s, 1080p, 24 Mbit/s). */
  async bigFiles(t) {
    const seen = [await MB(t)], sound = async () => { const w = t.page.workers()[1]; return Math.round((await w.client.send('Runtime.getHeapUsage').then((x) => x.usedSize + (x.embedderHeapUsedSize ?? 0) + (x.backingStorageSize ?? 0), () => 0)) / 2 ** 20); };
    // One step at a time: Chrome drops the answer to a long one when it tidies its memory in the middle.
    const f = await t.ev(async () => { globalThis.__big = await T.file('big20.mp4'); globalThis.__as = []; return __big.size / 2 ** 20; });
    for (let i = 0; i < 10; i++) await t.ev(async (i) => { __as.push(...await epic.importFiles([new File([__big], `v${i}.mp4`, { type: 'video/mp4' })])); }, i);
    await t.ev(() => { epic.addAssets(__as, 'main', 0); });
    for (let i = 0; i < 10; i++) { await t.ev(async (i) => { epic.player.play(i * 20 + 2); await new Promise((r) => setTimeout(r, 1500)); epic.player.pause(); for (const k of [6, 12, 17]) { epic.player.seek(i * 20 + k); await new Promise((r) => setTimeout(r, 350)); } }, i); if (i % 3 === 0) seen.push({ ...(await MB(t)), sound: await sound() }); }
    return { fileMB: Math.round(f), seen };
  },
  async exports(t) {
    const [a] = await imp(t, 'code.mp4'), p = project([a]); put(p, a, { span: 1, filter: catalog.FILTERS[3].id }); await load(t, p); await sleep(500); const seen = [await MB(t)], ms = [];
    for (let i = 0; i < 10; i++) { const n = Date.now(); await exportTo(t, null, { height: 360, fps: 30, format: 'mp4', codec: 'avc', quality: 0.5 }, 'pace.mp4'); ms.push(Date.now() - n); if (i === 0 || i === 9) { await sleep(600); seen.push(await MB(t)); } }
    return { seen, ms, workers: t.page.workers().length };
  },
};
for (const [n, f] of Object.entries(all)) if (filter.test(n)) { const t = await open(env); try { console.log(`${device} ${n} ${JSON.stringify(await f(t))}${t.errors.length ? ` console: ${t.errors.slice(0, 2).join(' | ').slice(0, 300)}` : ''}`); } catch (e) { console.log(`${device} ${n} failed: ${String(e.stack).slice(0, 300)}`); } await t.close(); }
await env.stop();
