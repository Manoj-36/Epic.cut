import { imp, load, model, project, put, text } from '../build.mjs';
import { exportTo, skip, sleep } from '../lib.mjs';
const strip = async (t, file) => {
  await t.ev(() => epic.set({ view: 'home' })); await sleep(300); await t.ev(() => { epic.player.away(false); }); // a real timeline would ask for its own pictures and cancel ours; at home the preview rests, here it must not
  const [a] = await imp(t, file), step = a.duration / 20; const r = await t.ev(async (id, every) => { const got = []; const was = epic.player.onThumb; epic.player.onThumb = (x, s, i, img) => { got.push([i, img.width, img.height, Math.round(performance.now() - t0)]); img.close(); void x; void s; void was; }; const t0 = performance.now(); epic.player.remote.send({ type: 'thumbs', want: Array.from({ length: 20 }, (_, i) => ({ asset: id, step: every, i })) }); while (got.length < 20 && performance.now() - t0 < 8000) await new Promise((q) => setTimeout(q, 20)); return got; }, a.id, step); t.check(`${file}: all 20 arrive within 8 s`, r.length === 20, r.length); t.check(`${file}: right shape`, r.every((x) => x[2] >= 48 && Math.abs(x[1] / x[2] - 16 / 9) < 0.03), r[0]); t.measure(file, { firstMs: r[0]?.[3], lastMs: r.at(-1)?.[3], arrived: r.length }); };
export default {
  /** Import, play, remove, over and over: nothing may pile up. */
  async memory(t) {
    const heap = async () => { await t.cdp.send('HeapProfiler.collectGarbage'); const m = await t.ev(() => performance.memory.usedJSHeapSize), w = await t.worker().client.send('Runtime.getHeapUsage').then((x) => x.usedSize + (x.embedderHeapUsedSize ?? 0) + (x.backingStorageSize ?? 0), () => 0); return [m, w].map((x) => +(x / 2 ** 20).toFixed(1)); };
    const seen = [];
    for (let i = 0; i < 9; i++) {
      await t.ev(async () => { const as = await T.imp('hd.mp4', 'big.jpg', 'tone.mp3'); epic.addAssets(as.slice(0, 2), 'main', 0); epic.addAssets([as[2]], 'audio', 0); await T.flush(); epic.player.play(0); await new Promise((r) => setTimeout(r, 900)); epic.player.pause(); epic.edit((p) => { p.tracks.forEach((k) => { k.clips = []; }); p.assets = []; }); await T.flush(); for (const a of as) { await epic.player.remote.call('forget', [a.id]); epic.player.blobs.delete(a.id); } epic.set({ past: [], future: [], sound: {} }); await T.look(0); });
      if (i % 4 === 0) { const q = await t.probe(); seen.push({ round: i + 1, pageMB: (await heap())[0], workerMB: (await heap())[1], decoders: q.decoders, pictures: q.frames }); }
    }
    const b = seen.at(-1); for (let i = 0; i < 30 && b.decoders > 1; i++) { await sleep(200); b.decoders = (await t.probe()).decoders; } // the last thumbnails may still be on their way
    t.measure('rounds', seen); const a = seen[0];
    t.check('memory levels off', b.pageMB - a.pageMB < 12 && b.workerMB - a.workerMB < 25, [a, b]); t.check('no decoders left open', b.decoders <= 1, b.decoders); t.check('no pictures left open', b.pictures <= 12, b.pictures);
  },
  /** After loading, the app must work with the network gone, and must never have asked anyone else for anything. */
  async offline(t) {
    if (!(await t.ev(async () => (await fetch('sw.js')).headers.get('content-type')?.includes('javascript')))) skip('the dev server has no service worker: give --url of the built app');
    await sleep(1500); await t.ev(async () => { globalThis.__files = [await T.file('code.mp4'), await T.file('astro.png'), await T.file('tone.mp3')]; });
    const before = t.front.log.length; t.front.offline = true;
    try {
      const r = await t.ev(async () => { const as = await epic.importFiles(__files); epic.addAssets(as.slice(0, 2), 'main', 0); epic.addAssets([as[2]], 'audio', 0); epic.edit((p) => { const c = epic.ops.clipFromAsset(as[1]); void c; p.tracks[0].clips[0].filter = 'noir'; }); await T.flush(); return { n: as.length, look: await T.look(1), toasts: T.toasts() }; });
      t.check('imports and draws', r.n === 3 && r.look.sd > 4, r);
      const cut = await t.ev(async () => { epic.edit((p) => { p.tracks[0].clips.at(-1).cutout = true; }); await T.flush(); await T.look(epic.player.duration - 1); return T.toasts(); }); t.check('background removal works offline on first use', !cut.length, cut);
      const x = await Promise.race([sleep(9000).then(() => 'never answers'), exportTo(t, null, { height: 360, fps: 30, format: 'mp4', codec: 'avc', quality: 0.5, to: 1 }, 'offline.mp4').then((r2) => r2.frames, (e) => String(e.message).slice(0, 200))]); t.check('exports', x === 30, x);
      t.measure('requestsWhileOffline', [...new Set(t.front.log.slice(before))].slice(0, 12));
    } finally { t.front.offline = false; }
    t.check('nothing was ever asked of another site', !t.outside.length, t.outside);
  },
  /** Phones take the graphics chip away from pages in the background. */
  async graphicsLost(t) {
    const as = await imp(t, 'astro.png', 'hd.mp4'); const p = project(as); put(p, as[0], { dur: 3, cutout: true }); put(p, as[1]); text(p, 'Hello', { dur: 3 }); await load(t, p); const a = await t.ev(() => T.look(1)); await t.probe();
    const did = await t.worker().evaluate(async () => { const x = globalThis.__gl.getExtension('WEBGL_lose_context'); if (!x) return false; x.loseContext(); await new Promise((r) => setTimeout(r, 400)); x.restoreContext(); await new Promise((r) => setTimeout(r, 800)); return !globalThis.__gl.isContextLost(); });
    t.check('context came back', did); const n0 = await t.worker().evaluate(() => { globalThis.__shown = []; return new Promise((r) => setTimeout(() => { const n = globalThis.__shown.length; globalThis.__shown = null; r(n); }, 500)); }); void n0; await t.ev(() => epic.player.seek(0.5)); await sleep(500);
    const b = await t.ev(() => T.look(1)).catch((e) => ({ err: String(e.message).slice(0, 200) })); t.check('draws the same picture again', !b.err && Math.abs(b.mean - a.mean) < 3 && Math.abs(b.sd - a.sd) < 3, { before: [a.mean, a.sd], after: b.err ?? [b.mean, b.sd] }); const q = await t.probe(); t.check('no WebGL errors after it', !q.glErrors.length, q.glErrors);
    t.check('no trouble in the console', !t.errors.filter((e) => !/CONTEXT_LOST/.test(e)).length, t.errors.slice(0, 3));
  },
  async startup(t) { t.measure('bootMs', t.boot); await sleep(2500); const l = await t.long(); t.measure('longTasks', l); t.check('no page freeze over 400 ms while starting', l.every((x) => x.ms < 400), l); },
  async pageStaysFreeOnImport(t) { await sleep(1500); await t.long(); await t.ev(async () => { await T.imp('uhd.mp4', 'big.jpg', 'longgop.mp4', 'beat.wav'); await new Promise((r) => setTimeout(r, 1500)); }); const l = await t.long(); t.measure('longTasks', l); t.check('no page freeze over 100 ms while importing', l.every((x) => x.ms < 100), l); },
  /** The film strip: twenty small pictures from files with few and with many full frames. */
  async thumbnails(t) { for (const f of ['hd.mp4', 'code.mp4', 'longgop.mp4']) await strip(t, f); },
};
void model;
