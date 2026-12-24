// Effects on the whole picture from creators' videos (engine/shaders.lens.ts), by the rules of docs/looks.md: apart from their closest
// relative, the same after a jump, and the finished file the same as the preview.
import { execFileSync } from 'node:child_process';
import { exportTo, sleep } from '../lib.mjs';
import { imp, load as put_, project, put } from '../build.mjs';
import { LENS_4 } from '../../fresh.ts';
const load = async (t, p) => { await t.ev(() => epic.player.resize(120, 120)); await put_(t, p); }, W = 288, H = 512;
const shots = async (t, p, at, w = W, h = H) => { await load(t, p); const l = []; for (const x of at) l.push(Buffer.from(await t.ev(async (x, w, h) => { const d = await T.pixels(x, w, h); let s = ''; for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192)); return btoa(s); }, x, w, h), 'base64')); return l; };
const diff = (a, b) => { let s = 0, n = 0; for (let i = 0; i < a.length; i += 4) for (let c = 0; c < 3; c++) { s += Math.abs(a[i + c] - b[i + c]); n++; } return s / n; };
const spread = (d) => { let m = 0, q = 0, n = 0; for (let i = 0; i < d.length; i += 4) { m += d[i]; q += d[i] ** 2; n++; } return Math.sqrt(q / n - (m / n) ** 2); };
const clean = async (t) => { const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length && q.lost === false, q.glErrors); const own = t.errors.filter((e) => !/WebSocket.*token=/.test(e)); t.check('no script errors', !own.length, own.slice(0, 3)); };
const low = (t, name, o, bad) => { t.measure(name, Object.entries(o).sort((a, b) => a[1] - b[1]).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')); t.check(`${name}: ${Object.keys(o).length} effects`, !bad.length, bad); };

export default {
  async apart(t) {
    const [a] = await imp(t, 'figure.mp4'), out = {}, bad = [], blank = [], at = [0.2, 0.9, 2];
    for (const [id, old] of LENS_4) { const make = (e) => { const p = project([a], 720, 1280); put(p, a, { fit: 'cover', effect: e, effectAmount: 0.7 }); return p; }, x = await shots(t, make(id), at), y = await shots(t, make(old), at); out[id] = Math.max(...x.map((d, i) => diff(d, y[i]))); if (out[id] < 8) bad.push(`${id} ${out[id].toFixed(1)}`); if (Math.min(...x.map(spread)) < 8) blank.push(id); }
    t.check('none is blank', !blank.length, blank); low(t, 'apart from the closest', out, bad); await clean(t);
  },
  /** The open shutter reads earlier pictures: a jump, playing up to it and coming from later on give the same. */
  async jump(t) {
    const [a] = await imp(t, 'figure.mp4'), p = project([a], 720, 1280); put(p, a, { fit: 'cover', effect: 'openshutter', effectAmount: 0.7 }); const [jump] = await shots(t, p, [1.5]), [back] = (await shots(t, p, [2.6, 1.5])).slice(-1), steps = []; for (let x = 0.8; x < 1.5; x += 1 / 30) steps.push(+x.toFixed(4)); const [played] = (await shots(t, p, [...steps, 1.5])).slice(-1);
    const q = structuredClone(p); q.tracks[0].clips[0].effect = ''; const [none] = await shots(t, q, [1.5]); t.measure('played, from later, against none', [played, back, none].map((d) => diff(jump, d).toFixed(2)).join(' / ')); t.check('the same however it was reached', diff(jump, played) < 1.5 && diff(jump, back) < 1.5); t.check('it shows', diff(jump, none) > 1.5); await clean(t);
  },
  ...Object.fromEntries([0, 1].map((n) => [`export${n + 1}`, async (t) => {
    const [a] = await imp(t, 'figure.mp4'), p = project([a], 720, 1280), at = [], d = {}, bad = [], w = 720, h = 1280; let s = 0; for (const [id] of LENS_4.filter((_, i) => i % 2 === n)) { put(p, a, { fit: 'cover', in: 0.4, span: 1, effect: id, effectAmount: 0.7 }); at.push([id, s + 0.85]); s += 1; }
    await load(t, p); await sleep(800); const f = await exportTo(t, null, { height: 720, fps: 10, codec: 'avc', format: 'mp4', quality: 1, audioOnly: false }, `lens${n}.mp4`);
    for (const [id, x] of at) { const k = Math.round(x * 10), [pic] = await shots(t, p, [(k + 0.02) / 10], w, h), b = execFileSync('ffmpeg', ['-v', 'error', '-i', f.file, '-vf', `select=eq(n\\,${k}),scale=${w / 8}:${h / 8}:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 }); let e = 0; for (let y = 0; y < h / 8; y++) for (let i = 0; i < w / 8; i++) for (let c = 0; c < 3; c++) { let v = 0; for (let j = 0; j < 8; j++) for (let q = 0; q < 8; q++) v += pic[((y * 8 + j) * w + i * 8 + q) * 4 + c]; e += Math.abs(v / 64 - b[(y * (w / 8) + i) * 3 + c]); } d[id] = e / b.length; if (d[id] > 8) bad.push(`${id} ${d[id].toFixed(1)}`); }
    low(t, 'file against preview', d, bad); await clean(t);
  }])),
};
