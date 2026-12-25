// Flashes, colour blocks, frames and grounds, by the rules in docs/effects-from-videos.md: the sizes, colours and moments they are made for,
// clean ends in every way, far enough from their closest older relative, and the finished file the same as the preview.
import { execFileSync } from 'node:child_process';
import { exportTo, sleep } from '../lib.mjs';
import { add, catalog, imp, load, project, put } from '../build.mjs';
import { FRAME_FX_4, FRAME_TRANS_4 } from '../../fresh.ts';
const W = 272, H = 196, F = 1 / 30, RED = '#c61e00', R = [198, 30, 0], PALE = R.map((v) => v * 0.2 + 204), TWO = [RED, '#f1ebf4'];
const setup = async (t) => { const as = await imp(t, 'astro.png', 'big.jpg'); await t.ev(() => epic.player.resize(100, 100)); return as; };
const S = { fit: 'cover', dur: 2 }, pair = (as, trans) => { const p = project(as, 1088, 784); put(p, as[0], S); put(p, as[1], trans ? { ...S, trans } : S); return p; };
const over = (as, o) => { const p = project(as, 1088, 784); put(p, as[0], S); if (o) add(p, 'fx', { start: 0, dur: 1.5, effectAmount: 0.6, tones: TWO, ...o }); return p; };
const clean = async (t) => { const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length && q.lost === false, q.glErrors); const own = t.errors.filter((e) => !/WebSocket.*token=/.test(e)); t.check('no script errors', !own.length, own.slice(0, 3)); };
/** What there is of a colour in a picture: its share, where it begins and ends (shares of the picture); and how the rest follows from the picture without it. */
const see = async (t, name, p, at, rest) => { await load(t, p); return t.ev(async (name, at, rest, W, H, R, PALE) => {
  const K = (globalThis.__f ??= {}), out = []; K[name] = [];
  for (const [n, a] of at.entries()) {
    const d = await T.pixels(a, W, H); K[name].push(d); const o = { mean: [0, 0, 0] }; for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) o.mean[c] += d[i + c] / (d.length / 4);
    for (const [k, C] of [['red', R], ['pale', PALE]]) { const col = new Float32Array(W), row = new Float32Array(H); let s = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (Math.max(...C.map((v, c) => Math.abs(v - d[i + c]))) < 7) { s++; col[x] += 1 / H; row[y] += 1 / W; } } const on = (l) => { const a = [...l.keys()].filter((i) => l[i] > 0.12); return a.length ? [a[0] / l.length, (a.at(-1) + 1) / l.length] : [0, 0]; }; const mid = (l) => { let a = 0, b = 0; while (a < l.length && l[a] > 0.6) a++; while (b < l.length && l[l.length - 1 - b] > 0.6) b++; return [a / l.length, b / l.length]; }; o[k] = { share: s / (W * H), x: on(col), y: on(row), edge: [...mid(col), ...mid(row)] }; }
    if (rest) { const q = K[rest][Math.min(n, K[rest].length - 1)], fit = (u, v) => { let sx = 0, sy = 0, xx = 0, xy = 0, m = 0; for (let i = Math.floor(u * H) * W * 4; i < Math.floor(v * H) * W * 4; i += 4) for (let c = 0; c < 3; c++) { const a = q[i + c], b = d[i + c]; sx += a; sy += b; xx += a * a; xy += a * b; m++; } const k = (m * xy - sx * sy) / (m * xx - sx * sx); return [k, (sy - k * sx) / m]; }; o.fit = fit(0, 1); o.top = fit(0.03, 0.24); o.low = fit(0.78, 0.97); o.off = T.diff(d, q); }
    out.push(o);
  } return out; }, name, at, rest, W, H, R, PALE); };
const like = (a, b, tol) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= (Array.isArray(tol) ? tol[i] : tol)), r = (l) => l.map((v) => +v.toFixed(3)), veil = (f) => like(f, [0.2, 204], [0.01, 2]), neg = (f) => like(f, [-1, 255], [0.01, 2]);
const near = (n) => 2 + n * F + 0.0005; // the n-th picture from the cut

export default {
  async momentsBetweenShots(t) {
    const as = await setup(t), A = Array.from({ length: 8 }, (_, i) => near(i - 4)); await see(t, 'rest', pair(as), A);
    const run = (id, o = {}) => see(t, id, pair(as, { id, dur: catalog.TRANS_SETS[id].dur, tones: TWO, ...o }), A, 'rest');
    let l = await run('hardflash', { tones: undefined }); t.check('hard flash: one old and two new pictures under a veil that leaves a fifth', l.slice(3, 6).every((x) => veil(x.fit)) && [2, 6].every((i) => l[i].off < 0.5), l.map((x) => r(x.fit)));
    for (const [way, on] of [[0, [3]], [1, [4, 5]]]) { l = await run('negcut', { way }); t.check(`negative cut, way ${way}: only the pictures ${on} are negatives`, l.every((x, i) => (on.includes(i) ? neg(x.fit) : x.off < 1.5)), l.map((x) => r(x.fit))); }
    l = await run('colourblock'); t.check('colour block: the box stands where it should for three pictures', [2, 3, 4].every((i) => like([...l[i].red.x, ...l[i].red.y], [0.257, 0.739, 0.249, 0.746], 0.008)), l.map((x) => r([...x.red.x, ...x.red.y])));
    t.check('… goes pale, then drops to a band', l[5].red.share < 0.01 && l[5].pale.share > 0.22 && l[6].pale.share > 0.06 && l[6].pale.share < 0.14 && l[7].off < 0.5, l.map((x) => r([x.pale.share])));
    l = await run('colourblock', { way: 1, dur: 0.25 }); t.check('half a picture of colour stands for five pictures', l.slice(3).every((x) => like([x.red.share, ...x.red.x], [0.5, 0.5, 1], 0.01)), l.map((x) => r([x.red.share]))); await clean(t);
  },
  async momentsOfBlocksAndGrounds(t) {
    const as = await setup(t); let at = Array.from({ length: 15 }, (_, i) => near(i - 7)), l = await see(t, 'smash', pair(as, { id: 'coloursmash', dur: 0.5, tones: TWO }), at), s = l.map((x) => x.red.share);
    t.measure('smash covers', r(s).join(' ')); t.check('colour smash: more than half at once, stands, then fills in three steps', like(s.slice(0, 4), [0.54, 0.54, 0.54, 0.54], 0.05) && like(s.slice(4, 7), [0.81, 0.95, 1], [0.08, 0.05, 0.02]) && s.slice(8).every((v) => v > 0.999), r(s));
    at = Array.from({ length: 36 }, (_, i) => near(i - 18)); l = await see(t, 'ground', pair(as, { id: 'groundflip', dur: 1.2, tones: TWO }), at); const kind = l.map((x) => (like(x.mean, R, 3) ? 'c' : like(x.mean, [2, 0, 3], 3) ? 'b' : like(x.mean, [241, 235, 244], 3) ? 'w' : '?')).join('');
    t.check('colour, black, white: three flat grounds of twelve pictures, no fades', /^\??c{11,12}b{12}w{11,12}\??$/.test(kind), kind); await clean(t);
  },
  async momentsRoundAShot(t) {
    const as = await setup(t), at = [0, 0.1, 0.22, 0.7, ...Array.from({ length: 11 }, (_, i) => 1.5 - (10 - i) * F + 0.0005)]; await see(t, 'rest', over(as), at); const run = (id, o) => see(t, id, over(as, { effect: id, ...o }), at, 'rest');
    let l = await run('colourframe', { effectWay: 1 }); t.check('colour frame: there at once, even on all sides, then one pale picture, two of the full shot, clean', l.slice(0, 11).every((x) => like(x.red.edge, [0.072, 0.072, 0.072, 0.072], 0.006)) && l[11].pale.edge.every((v) => Math.abs(v - 0.072) < 0.006) && veil(l[12].fit) && veil(l[13].fit) && l[14].off < 0.5, l.map((x) => r([x.red.edge[0], ...x.fit])));
    l = await run('colourframe', { effectWay: 2, effectSize: 1.6 }); t.check('colour first: six pictures full of colour, then a wider frame', l[0].red.share > 0.999 && l[1].red.share > 0.999 && like(l[2].red.edge, [0.115, 0.115, 0.115, 0.1265], 0.008), l.slice(0, 3).map((x) => r(x.red.edge)));
    l = await run('colourbars', { effectWay: 1 }); t.check('colour bars: a good quarter above and below, the shot between them untouched', l.slice(0, 5).every((x) => like(x.red.edge.slice(2), [0.27, 0.27], 0.006) && Math.abs(x.red.share - 0.54) < 0.01), l.slice(0, 5).map((x) => r(x.red.edge)));
    t.check('… the lower one goes first, the upper one 0.2 s later, each with a flash', veil(l[6].low) && veil(l[7].low) && like(l[8].low, [1, 0], [0.01, 1]) && l[10].red.y[0] === 0 && Math.abs(l[10].red.y[1] - 0.27) < 0.01 && l[11].red.share < 0.01 && veil(l[13].top) && l[14].off < 0.5, l.slice(5).map((x) => r([x.red.share, ...x.top, ...x.low]))); await clean(t);
  },
  async cleanEndsAndApart(t) {
    const as = await setup(t), bad = [], badNear = [], d = {}, near = {}; await see(t, 'rest', pair(as), [1, 3]);
    for (const [id, old] of FRAME_TRANS_4) {
      for (const way of catalog.TRANS_SETS[id].ways?.keys() ?? [0]) for (const size of [1, 2.5]) { const e = Math.max(...(await see(t, 'ends', pair(as, { id, dur: 1, way, size }), [1.5005, 2.4995], 'rest')).map((x) => x.off)); d[id] = Math.max(d[id] ?? 0, e); if (e > 1.5) bad.push(`${id} ${way} ${e.toFixed(2)}`); }
      const mids = [1.7, 1.9, 2.1, 2.3]; await see(t, 'old', pair(as, { id: old, dur: 1 }), mids); near[id] = Math.max(...(await see(t, 'new', pair(as, { id, dur: 1 }), mids, 'old')).map((x) => x.off)); if (near[id] < 8) badNear.push(id);
    }
    for (const [id, old] of FRAME_FX_4) { const at = [0.3, 0.7, 1.2]; await see(t, 'old', over(as, { effect: old, effectAmount: 0.7, tones: undefined }), at); near[id] = Math.max(...(await see(t, 'new', over(as, { effect: id, effectAmount: 0.7 }), at, 'old')).map((x) => x.off)); if (near[id] < 8) badNear.push(id); }
    t.measure('largest step at an end', Math.max(...Object.values(d)).toFixed(2)); t.check('every way begins on the first picture and ends on the second', !bad.length, bad); t.measure('closest to an older one', Object.entries(near).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ')); t.check('each differs from its closest older relative', !badNear.length, badNear); await clean(t);
  },
  async inTheFile(t) {
    const as = await setup(t), p = project(as, 640, 480), at = [], w = 640, h = 480; let s = 0;
    for (const [id] of FRAME_TRANS_4) for (const way of catalog.TRANS_SETS[id].ways?.keys() ?? [0]) { put(p, as[at.length / 2 % 2], { fit: 'cover', dur: 0.6, ...(s ? { trans: { id, dur: 0.6, way } } : {}) }); if (s) at.push([`${id} ${way}`, s - 0.2], [`${id} ${way}`, s + 0.1]); else at.push(['first', 0.1], ['first', 0.2]); s += 0.6; }
    for (const [id] of FRAME_FX_4) for (const way of catalog.WAYS[id]?.keys() ?? [0]) { put(p, as[0], { fit: 'cover', dur: 0.8, effect: id, effectAmount: 0.6, effectWay: way }); at.push([`${id} ${way}`, s + 0.1], [`${id} ${way}`, s + 0.7]); s += 0.8; }
    await load(t, p); await sleep(600); const f = await exportTo(t, null, { height: h, fps: 10, codec: 'avc', format: 'mp4', quality: 1, audioOnly: false }, 'frames.mp4'), bad = [], d = {};
    for (const [id, x] of at) {
      const n = Math.round(x * 10), pic = await t.ev(async (q, a, b) => { const z = await T.pixels(q, a, b), o = []; for (let y = 0; y < b / 8; y++) for (let i = 0; i < a / 8; i++) for (let c = 0; c < 3; c++) { let v = 0; for (let j = 0; j < 8; j++) for (let k = 0; k < 8; k++) v += z[((y * 8 + j) * a + i * 8 + k) * 4 + c]; o.push(v / 64); } return o; }, (n + 0.02) / 10, w, h);
      const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f.file, '-vf', `select=eq(n\\,${n}),scale=${w / 8}:${h / 8}:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 }), e = pic.reduce((q, v, i) => q + Math.abs(v - b[i]), 0) / pic.length; d[id] = Math.max(d[id] ?? 0, e); if (e > 8) bad.push(`${id} ${e.toFixed(1)}`);
    }
    t.measure('file against preview, worst', Object.entries(d).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')); t.check(`${at.length / 2} are the same in the file`, !bad.length, bad); await clean(t);
  },
};
