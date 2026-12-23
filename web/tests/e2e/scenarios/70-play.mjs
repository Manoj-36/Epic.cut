// Smoothness. On a software GPU the frame rates are far under a real phone's; compare runs with each other, not with 60.
import os from 'node:os';
import { add, catalog, imp, load, model, ops, project, put, text } from '../build.mjs';
import { sleep } from '../lib.mjs';
const report = (t, name, r) => { t.measure(name, Object.fromEntries(Object.entries(r).filter(([k, v]) => v !== undefined && !['extra', 'playing', 'at'].includes(k)))); return r; };
/** How much longer things may take because other work wants the same processor. 1 on a quiet machine. */
const busy = () => Math.max(1, os.loadavg()[0] / os.cpus().length);
const steady = (t, r, { sound = true, end = 5.9 } = {}) => { t.check('it started', r.startMs >= 0 && r.startMs < 3000 * busy(), r.startMs); t.check('it is still playing', r.playing || r.at >= end, r.at); if (sound) { t.check('no gaps in the sound', r.soundGaps === 0, r.soundGaps); t.check('no sound came late', r.soundLate === 0, r.soundLate); } };
const seekable = (t) => t.ev(() => { globalThis.__drawn = []; epic.player.remote.w.addEventListener('message', (e) => { if (e.data.type === 'drawn') __drawn.push([performance.now(), e.data.t]); }); });
export default {
  async oneClipHd(t) { const [a] = await imp(t, 'hd.mp4'); const p = project([a], 1080, 1920); put(p, a, { fit: 'cover' }); await load(t, p); await sleep(700); steady(t, report(t, '1080p', await t.watch(0, 4500))); },
  async typicalEdit(t) {
    const [a, b, m] = await imp(t, 'hd.mp4', 'pic.jpg', 'tone.mp3'); const p = project([a, b, m], 1080, 1920); p.bg.type = 'blur';
    put(p, a, { span: 2, filter: 'golden' }); put(p, b, { dur: 1.5, animLoop: 'drift', trans: { id: 'zoomin', dur: 0.5 } }); put(p, a, { in: 2, span: 3, effect: 'glow', effectAmount: 0.5, trans: { id: 'whipL', dur: 0.4 } }); put(p, m, { volume: 0.5 }, 'audio', 0); text(p, 'One day in Mysuru', { start: 0.2, dur: 3, animIn: 'lrise' }); text(p, 'subtitle words here', { start: 0.5, dur: 4, animLoop: 'karaoke', y: 0.3 });
    await load(t, p); await sleep(900); steady(t, report(t, 'typical', await t.watch(0, 5000)));
  },
  async tenOverlays(t) { const [a, b] = await imp(t, 'code.mp4', 'hd.mp4'); const p = project([a, b], 1080, 1920); put(p, b); for (let i = 0; i < 10; i++) Object.assign(put(p, a, { in: i * 0.5, span: 4, muted: i > 0 }, 'overlay', 0), { scale: 0.4, x: (i % 3) * 0.3 - 0.3, y: Math.floor(i / 3) * 0.2 - 0.3 }); await load(t, p); await sleep(700); const r = report(t, 'tenOverlays', await t.watch(0, 3500)); steady(t, r); const q = await t.probe(); t.measure('decodersAtOnce', q.maxDecoders); t.measure('picturesHeld', q.maxFrames); },
  async sixtyClips(t) { const [a] = await imp(t, 'code.mp4'); const p = project([a]); for (let i = 0; i < 60; i++) put(p, a, { in: (i * 1.7) % 9, span: 0.4, trans: i % 4 === 3 ? { id: catalog.TRANSITIONS[i % 32].id, dur: 0.2 } : null }); await load(t, p); await sleep(500); const r = report(t, 'sixtyCuts', await t.watch(0, 6000)); steady(t, r); const q = await t.probe(); t.check('decoders are closed behind the playhead', q.decoders <= 6, q); t.measure('decodersAtOnce', q.maxDecoders); },
  async uhd(t) { const [a] = await imp(t, 'uhd.mp4'); const p = project([a], 1920, 1080); put(p, a); await load(t, p); await sleep(700); report(t, '4K', await t.watch(0, 2400)); const q = await t.probe(); t.measure('picturesHeld', q.maxFrames); t.measure('MBinPictures', Math.round((q.maxFrames * 3840 * 2160 * 1.5) / 2 ** 20)); },
  async fps120(t) { const [a] = await imp(t, 'fps120.mp4'); const p = project([a]); put(p, a); await load(t, p); await sleep(500); steady(t, report(t, '120fps', await t.watch(0, 3000)), { end: 3.9 }); },
  async reversedAndFast(t) { const [a] = await imp(t, 'hd.mp4'); const p = project([a]); put(p, a, { reverse: true, span: 3 }); put(p, a, { speed: 3 }); await load(t, p); await sleep(700); steady(t, report(t, 'reverse then 3x', await t.watch(0, 4400))); },
  async cutoutPlaying(t) { const [a] = await imp(t, 'hd.mp4'); const p = project([a]); put(p, a, { cutout: true }); await load(t, p); await sleep(1500); report(t, 'cutout', await t.watch(0, 3500)); },
  async editWhilePlaying(t) {
    const [a] = await imp(t, 'code.mp4'); const p = project([a]); for (let i = 0; i < 4; i++) put(p, a, { in: i, span: 3 }); await load(t, p); await sleep(400);
    const r = report(t, 'editing', await t.watch(0.5, 0, async () => { const id = model.mainTrack(p).clips[0].id; for (const f of [
      () => epic.act.split(), (x) => epic.edit((q) => { q.tracks[0].clips[0].filter = 'noir'; void x; }), (x) => epic.edit((q) => epic.ops.trim(q, x, 'r', -0.1)), () => epic.edit((q) => { q.tracks[0].clips.at(-1).effect = 'glitch'; }), () => epic.act.duplicate(), () => epic.edit((q) => { q.tracks[0].clips[1].speed = 2; q.tracks[0].clips[1].dur /= 2; })]) { await t.ev(f, id); await sleep(450); } }));
    t.check('keeps playing through six edits', r.playing, r); t.check('sound has no gaps', r.soundGaps === 0, r.soundGaps); t.check('nothing went wrong in the console', !t.errors.length, t.errors);
  },
  async seekWhilePlaying(t) {
    const [a] = await imp(t, 'code.mp4'); const p = project([a]); put(p, a); await load(t, p);
    const r = await t.watch(0, 0, async () => { const o = []; for (const s of [7, 1, 4.5, 4.6, 9, 0.2]) o.push(await t.ev(async (x) => { const t0 = performance.now(); epic.player.seek(x); for (;;) { await new Promise(requestAnimationFrame); const n = epic.player.now(); if (n > x + 0.005 && n < x + 2) return Math.round(performance.now() - t0); if (performance.now() - t0 > 6000) return -1; } }, s)); for (let i = 0; i < 25; i++) { await t.ev((x) => epic.player.seek(x), (i * 0.37) % 9); await sleep(16); } await sleep(700); return o; });
    t.measure('msToCarryOn', r.extra); t.check('carries on within half a second each time', r.extra.every((x) => x >= 0 && x < 500 * busy()), r.extra); t.check('still playing after 25 quick seeks', r.playing, r); t.check('clean console', !t.errors.length, t.errors);
  },
  async playPauseHammer(t) { const [a] = await imp(t, 'code.mp4'); const p = project([a]); put(p, a); await load(t, p); await t.ev(async () => { for (let i = 0; i < 40; i++) { epic.player.toggle(); await new Promise((r) => setTimeout(r, i % 7 * 9)); } if (epic.player.playing) epic.player.pause(); }); await sleep(500); const r = await t.ev(async () => ({ playing: epic.player.playing, look: await Promise.race([T.look(3), new Promise((q) => setTimeout(() => q('hang'), 5000))]) })); t.check('ends paused and answers', !r.playing && r.look !== 'hang' && r.look.sd > 4, r); const q = await t.probe(); t.check('no decoders left behind', q.decoders <= 3, q); },
  /** Dragging along the timeline: how fast does the picture follow? */
  async scrub(t) {
    for (const f of ['hd.mp4', 'longgop.mp4']) {
      const [a] = await imp(t, f); const p = project([a], 1080, 1920); put(p, a); await load(t, p); await seekable(t); await sleep(900);
      const one = await t.ev(async (d) => { const o = []; for (const k of [0.8, 0.1, 0.55, 0.3, 0.95, 0.05, 0.6, 0.4]) { __drawn.length = 0; const t0 = performance.now(); epic.player.seek(k * d); while (!__drawn.some((x) => Math.abs(x[1] - k * d) < 1e-6)) { await new Promise((r) => setTimeout(r, 2)); if (performance.now() - t0 > 8000) break; } o.push(Math.round(performance.now() - t0)); } return o.sort((x, y) => x - y); }, a.duration);
      await t.worker().evaluate(() => { globalThis.__shown = []; }); const run = await t.ev(async (d) => { __drawn.length = 0; const n = 90, t0 = performance.now(); for (let i = 0; i <= n; i++) { epic.player.seek((d * 0.9 * i) / n); await new Promise(requestAnimationFrame); } const t1 = performance.now(), end = d * 0.9; while (!__drawn.some((x) => Math.abs(x[1] - end) < 1e-6)) { await new Promise((r) => setTimeout(r, 2)); if (performance.now() - t1 > 8000) break; } return { ms: performance.now() - t0, settleMs: Math.round(performance.now() - t1) }; }, a.duration);
      const seen = await t.worker().evaluate(() => { const x = globalThis.__shown; globalThis.__shown = null; return x; }); run.picturesPerSecond = +((seen.length * 1000) / run.ms).toFixed(1); run.worstWait = Math.round(Math.max(0, ...seen.slice(1).map((x, i) => x - seen[i]))); run.ms = Math.round(run.ms);
      t.measure(f, { jumpMedian: one[4], jumpWorst: one.at(-1), ...run });
      /* One keyframe in 20 s: up to 570 pictures have to be decoded on the way. A nearby one stands in meanwhile, and a light copy ends the wait after a rest. */ const far = f === 'longgop.mp4'; t.check(`${f}: a jump shows within a second`, one[4] < 1000 * busy() && one.at(-1) < (far ? 2500 : 1000) * busy(), one); t.check(`${f}: settles within half a second`, run.settleMs < 500 * busy(), run);
    }
  },
};
void add; void ops;
