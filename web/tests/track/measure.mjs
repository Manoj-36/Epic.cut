// How exact following is, against paths that are known (known.mjs), and what it costs. Needs the development server.
// EPIC_URL=… node tests/track/measure.mjs [--device=low] [face two thing body]
import { open, start } from '../e2e/lib.mjs';
import { load, model, project, put } from '../e2e/build.mjs';
import * as F from '../../src/core/follow.ts';
import { H, W, paths, toPicture } from './known.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d, only = process.argv.slice(2).filter((a) => !a.startsWith('--')), want = (n) => !only.length || only.includes(n);
const env = await start({ url: process.env.EPIC_URL || 'http://127.0.0.1:5215/', device: arg('device', 'high') });
const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], p95 = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)], r1 = (v) => Math.round(v * 100) / 100;
const run = async (t, c, what, marks = []) => { const t0 = Date.now(); const r = await t.ev(async (c, what, marks) => { const m = await import('/src/ui/track/track.ts'); m.put({ what }); const r = await m.follow(c, marks); return r && { r, ms: +JSON.parse(localStorage.getItem('epic.track') ?? '{}')[what], toast: T.toasts() }; }, c, what, marks); if (!r) throw new Error(JSON.stringify(await t.ev(() => T.toasts()))); return { ...r, all: Date.now() - t0 }; };
/** A video laid over the whole canvas, so that picture and canvas have the same pixels. */
const clip = async (t, name) => { const [a] = await t.ev((n) => T.imp(n), name), p = project([a], W, H, 30), c = put(p, a, { fit: 'cover' }); await load(t, p); return { p, c, a }; };
/** Off by how many pixels of the 720 x 1280 canvas an attached thing is, against a point of the moved picture. */
const against = (p, c, path, truth, from, to) => {
  const item = model.newClip('sticker', { sticker: '⭐', start: c.start + from, dur: to - from }), rows = F.rowsOf(p, c, path, from, to), s = rows.find((r) => r.s); item.x = s.s[0] / W - 0.5; item.y = s.s[1] / H - 0.5; item.scale = 0.4;
  const n = F.attach(p, item, c, path, { what: 'face', part: 'face', size: true, turn: true, hide: false }, s.t), one = toPicture(truth, s.t, s.s[0], s.s[1]), [, , s0] = truth(s.t), off = [], grow = [], raw = [];
  for (const r of rows) { const l = r.t - item.start, X = (model.keyed(item, 'x', l) + 0.5) * W, Y = (model.keyed(item, 'y', l) + 0.5) * H, k = truth(r.t)[2], q = toPicture(truth, r.t, X, Y), u = (W / 512) * k; off.push(Math.hypot(q[0] - one[0], q[1] - one[1]) * u); grow.push(Math.abs(model.keyed(item, 'scale', l) / 0.4 / (k / s0) - 1) * 100); if (r.s) { const z = toPicture(truth, r.t, r.s[0], r.s[1]); raw.push(Math.hypot(z[0] - one[0], z[1] - one[1]) * u); } }
  return { frames: rows.length, keys: n, 'px typical': r1(mid(off)), 'px 95%': r1(p95(off)), 'px worst': r1(Math.max(...off)), 'before thinning 95%': r1(p95(raw)), 'size off % typical': r1(mid(grow)), 'worst': r1(Math.max(...grow)) };
};
try {
  const t = await open(env);
  if (want('face')) {
    const { p, c } = await clip(t, 'track-face.mp4'), { r, ms, all } = await run(t, c, 'face'); console.log('face', { shots: r.found.shots, people: r.found.people.length, ms, all });
    for (const part of F.FACE_PARTS) console.log(' ', part, JSON.stringify(against(p, c, F.pathOf(r.found, r.picks, part), paths.one, 0, 5)));
  }
  if (want('two')) {
    const { p, c } = await clip(t, 'track-two.mp4'), { r, ms, all } = await run(t, c, 'face'), path = F.pathOf(r.found, r.picks, 'eyes');
    console.log('two faces, a cut at 2.5, one gone from 3.0 to 4.1', { shots: r.found.shots.map((i) => r.found.t[i]), people: r.found.people.map((q) => [q.shot, q.from, q.parts.face.filter(Boolean).length]), unsure: r.unsure, gaps: F.gaps(path), ms, all });
    const who = (truth) => { const s = truth(1), X = (0.5 + s[0]) * W, Y = (0.5 + s[1] - 0.1 * s[2]) * H; return { t: 1, box: [X - 60, Y - 60, X + 60, Y + 60] }; };
    for (const n of ['left', 'right']) { const k = F.choose(r.found, [who(paths[n])]), q = F.pathOf(r.found, k.picks, 'eyes'); const flip = n === 'left' ? (x) => { const v = paths.left(x); return v; } : paths.right; console.log(' ', n, JSON.stringify(against(p, c, q, flip, 0, 2.45))); }
  }
  if (want('thing')) {
    const { p, c } = await clip(t, 'track-thing.mp4'), b = (at) => { const [x, y, s] = paths.thing(at), z = 216 * s * 0.5; return { t: at, box: [(0.5 + x) * W - z, (0.5 + y) * H - z * 0.8, (0.5 + x) * W + z, (0.5 + y) * H + z * 0.8] }; };
    // The ground changes at 2.5 s, which is a cut: an object has to be marked again after one.
    for (const marks of [[b(0.5)], [b(0.5), b(3.5)]]) { const { r, ms, all } = await run(t, c, 'object', marks), path = F.pathOf(r.found, r.picks, 'object'); console.log('object', marks.length, 'marks', { ms, all, gaps: F.gaps(path), weak: r.found.weak?.length }, JSON.stringify(against(p, c, path, paths.thing, 0, marks.length > 1 ? 3.95 : 2.45))); }
  }
  if (want('body')) {
const { p, c } = await clip(t, 'track-face.mp4'), { r, ms, all } = await run(t, c, 'body'); console.log('body (a half figure)', { ms, all, seen: r.found.people[0].parts.body.filter(Boolean).length }); for (const part of ['body', 'head']) console.log(' ', part, JSON.stringify(against(p, c, F.pathOf(r.found, r.picks, part), paths.one, 0, 5)));
  }
  const mem = await t.page.evaluate(async () => { const m = performance.measureUserAgentSpecificMemory; return m && crossOriginIsolated ? (await m.call(performance)).bytes / 1e6 : null; }).catch(() => null); console.log('memory', mem, 'errors', t.errors.slice(0, 4), 'outside', t.outside.length);
} finally { await env.stop(); }
