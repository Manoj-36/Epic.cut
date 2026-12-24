// Effects that take somebody out of the picture and set them on a stage, on the drawn figure whose outline is known.
import { execFileSync } from 'node:child_process';
import { exportTo, sleep } from '../lib.mjs';
import { imp, load, model, project, put } from '../build.mjs';
import { STAGE_FX } from '../../../src/core/wear.ts';
import { inside, outline, pose } from '../../track/figure.mjs';
const W = 288, H = 512, ALL = ['detailboxes', 'detailloops', ...STAGE_FX];
const clean = async (t) => { const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length && q.lost === false, q.glErrors); const own = t.errors.filter((e) => !/WebSocket.*token=/.test(e)); t.check('no script errors', !own.length, own.slice(0, 3)); };
const shots = async (t, p, at, w = W, h = H) => { await load(t, p); const s = await t.ev(async (at, w, h) => { const out = []; for (const x of at) { const d = await T.pixels(x, w, h); let s = ''; for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192)); out.push(btoa(s)); } return out; }, at, w, h); return s.map((x) => Buffer.from(x, 'base64')); };
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length * 0.75); };
const figure = async (t) => { const [a] = await imp(t, 'figure.mp4'), b = (await outline(3, 9, 30, [0, 0, 720, 1280])).toString('base64'), x = await t.ev(async (s) => { const S = await import('/src/ui/store.ts'); return S.addExtra('matte', new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], 'true')); }, b); await sleep(1500); return { a, x, make: (id, o = {}) => { const p = project([a], 720, 1280); p.files = [x]; put(p, a, { fit: 'cover', span: 2.8, matte: x.id, ...(id ? { effect: id, effectAmount: 0.7 } : {}), ...o }); return p; } }; };
export default {
  async draws(t) {
    const F = await figure(t), at = [0.25, 1.6], plain = await shots(t, F.make(''), at), weak = []; for (const id of ALL) { const on = await shots(t, F.make(id), at), d = Math.min(...on.map((x, i) => diff(x, plain[i]))); if (d < (id.startsWith('detail') ? 2.5 : 4)) weak.push(`${id} ${d.toFixed(1)}`); }
    /* Boxes on details leave the rest of the picture as it is, so they change less of it. */ t.check('every one is seen', !weak.length, weak);
    for (const id of ['measured', 'closeupbox', 'whitefigure']) { const [a] = await shots(t, F.make(id), [1.8]), [b] = await shots(t, F.make(id, { effectLabel: 'MYSURU' }), [1.8]); t.check(`${id}: the words can be changed`, diff(a, b) > 0.05, diff(a, b)); }
    await clean(t);
  },
  /** The figure stays itself in front of the half world, and one moment is the same after a jump and played up to. */
  async sits(t) {
    const F = await figure(t), at = 1.4, [on] = await shots(t, F.make('halfworld'), [at]), [off] = await shots(t, F.make(''), [at]), q = pose(Math.floor(at * 60 + 0.01) / 60), k = 720 / W; let inn = 0, kept = 0, left = 0, same = 0, right = 0, other = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, d = inside(q, (x + 0.5) * k, (y + 0.5) * k) / k, e = (Math.abs(on[i] - off[i]) + Math.abs(on[i + 1] - off[i + 1]) + Math.abs(on[i + 2] - off[i + 2])) / 3; if (d < -1.5) { inn++; kept += e; } else if (d > 3 && x < W * 0.3) { left++; same += e; } else if (d > 3 && x > W * 0.7) { right++; if (e > 10) other++; } }
    t.measure('figure / left half changed by, right half another', `${(kept / inn).toFixed(1)} / ${(same / left).toFixed(1)} / ${((other / right) * 100).toFixed(0)}%`); t.check('the figure and the left stay', kept / inn < 2 && same / left < 2); t.check('the right is another place', other / right > 0.9);
    const bad = []; for (const id of ['detailboxes', 'lightdisc', 'oneafterother']) { const [jump] = await shots(t, F.make(id), [2]), l = await shots(t, F.make(id), [0, 0.5, 1, 1.5, 1.9, 2]); if (diff(jump, l[5]) > 1.5) bad.push(`${id} ${diff(jump, l[5]).toFixed(1)}`); } t.check('a jump changes nothing', !bad.length, bad); await clean(t);
  },
  ...Object.fromEntries([0, 1].map((n) => [`export${n + 1}`, async (t) => {
    const F = await figure(t), p = F.make(''), at = [], len = 1.2; model.mainTrack(p).clips.length = 0; ALL.filter((_, i) => i % 2 === n).forEach((id, i) => { put(p, F.a, { fit: 'cover', in: 0.4, span: len, matte: F.x.id, effect: id, effectAmount: 0.7 }); at.push([id, i * len + 0.9]); });
    await load(t, p); await sleep(500); const f = await exportTo(t, null, { height: 720, fps: 10, codec: 'avc', format: 'mp4', quality: 1, audioOnly: false }, `staged${n}.mp4`), w = 720, h = 1280, bad = [], d = {};
    for (const [id, x] of at) { const k = Math.round(x * 10), [pic] = await shots(t, p, [(k + 0.02) / 10], w, h), b = execFileSync('ffmpeg', ['-v', 'error', '-i', f.file, '-vf', `select=eq(n\\,${k}),scale=${w / 8}:${h / 8}:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 }); let e = 0; for (let y = 0; y < h / 8; y++) for (let i = 0; i < w / 8; i++) for (let c = 0; c < 3; c++) { let v = 0; for (let j = 0; j < 8; j++) for (let q = 0; q < 8; q++) v += pic[((y * 8 + j) * w + i * 8 + q) * 4 + c]; e += Math.abs(v / 64 - b[(y * (w / 8) + i) * 3 + c]); } d[id] = e / b.length; if (d[id] > 8) bad.push(`${id} ${d[id].toFixed(1)}`); }
    t.measure('file against preview', Object.entries(d).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')); t.check(`${at.length} are the same in the file`, !bad.length, bad); await clean(t);
  }])),
};
