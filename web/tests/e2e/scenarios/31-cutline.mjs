// The cut-out against an outline that is known exactly: tests/track/figure.mjs draws a figure whose arms leave a gap to
// the body, swing and stretch out. What stays of it is worked out from two renderings, over black and over white.
// Talks to the tracking worker without the screens, so it needs the development server (it loads the app's own modules).
import { imp, load, project, put } from '../build.mjs';
import { exportTo, skip } from '../lib.mjs';
import { H, W, inside, need, pose } from '../../track/figure.mjs';
const has = async (t) => { need(); if (!(await t.ev(async () => { try { await import('/src/ui/track/track.ts'); } catch { return false; } const r = await fetch('models/cutout/512/constants.json'); return r.ok && (r.headers.get('content-type') ?? '').includes('json'); }))) skip('needs the development server and the files of tools/cutout-pack.mjs'); };
const cut = (t, m, name = 'cut') => t.ev(async (m, name) => {
  const { ask, footage } = await import('/src/ui/track/track.ts'), S = await import('/src/ui/store.ts'), from = footage(epic.get().project.assets[0]), t0 = performance.now(); let first = 0;
  const r = await ask({ ...m, from, ...(m.keepBefore ? { keepBefore: { t: m.keepBefore, matte: globalThis.__cut.matte } } : {}), ...(m.prior ? { prior: { matte: globalThis.__cut.matte } } : {}) }, (s) => { if (s.stage === 'track') first ||= performance.now(); });
  const now = performance.now(); if (r.type !== 'cut') return { ...r, cells: undefined, all: Math.round(now - t0) };
  globalThis.__cut = r; const x = await S.addExtra('matte', new File([r.matte], name)); S.editClip(epic.get().project.tracks[0].clips[0].id, (q) => { q.cutout = true; q.matte = x.id; }); await T.flush(); return { ...r, matte: r.matte.size, all: Math.round(now - t0), run: Math.round(now - first) };
}, m, name);
/** Per moment: overlap with the true figure in percent, mean distance of a wrong pixel band (wrong area by length of the outline, in pixels), and how much of the arms is there. */
const judge = async (t, times) => {
  const out = []; for (const at of times) {
    const d = await t.ev(async (at, w, h) => { const p = epic.get().project, one = async (c) => { const q = structuredClone(p); q.bg = { ...q.bg, type: 'color', color: c }; T.load(q); await T.flush(); return T.pixels(at, w, h); }, k = await one('#000000'), l = await one('#ffffff'); T.load(p); let s = ''; const a = new Uint8Array(w * h); for (let i = 0; i < a.length; i++) a[i] = Math.max(0, Math.min(255, 255 - (l[4 * i + 1] - k[4 * i + 1]))); for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); }, at, W, H);
    // The picture that shows at this moment, not the moment itself.
    const a = Buffer.from(d, 'base64'), q = pose(Math.floor(at * 60 + 0.01) / 60), limb = { parts: q.parts.filter((c) => c[0] !== 'cloth' && c[0] !== 'shoe').slice(0, 6), head: [-999, -999, 1, 1] }; let both = 0, any = 0, off = 0, line = 0, arm = 0, armed = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = inside(q, x + 0.5, y + 0.5), v = Math.max(0, Math.min(1, 0.5 - s)), g = a[y * W + x] / 255; both += Math.min(v, g); any += Math.max(v, g); off += Math.abs(v - g); if (Math.abs(s) < 0.5) line++; if (v > 0.5 && inside(limb, x + 0.5, y + 0.5) < 0) { armed++; arm += g; } }
    out.push([at, +((both / any) * 100).toFixed(1), +(off / line).toFixed(2), Math.round((arm / armed) * 100)]);
  }
  return out;
};
const setup = async (t, o = {}) => { await has(t); const [a] = await imp(t, 'figure.mp4'), p = project([a], W, H), c = put(p, a, { fit: 'cover', ...o }); await load(t, p); return c; };
const frame = (t) => { const [x, y] = pose(t).head; return [[x - 150, y - 60, 2], [x + 150, y + 660, 3]]; }, every = +(process.env.EPIC_EVERY || 0), mean = (r, k) => +(r.reduce((n, q) => n + q[k], 0) / r.length).toFixed(2);
export default {
  async figure(t) {
    const B = +(process.env.EPIC_SPAN || 1.4); await setup(t, { span: B });
    const p = await cut(t, { type: 'peek', at: { t: 0, taps: frame(0) }, size: 512 }), again = await cut(t, { type: 'peek', at: { t: 0, taps: [...frame(0), [360, 640, 1]] }, size: 512 }); t.measure('ms for the first look, for one more point', [p.all, again.all]);
    const r = await cut(t, { type: 'cut', a: 0, b: B, marks: [{ t: 0, taps: frame(0) }], size: 512, every }); t.measure('cut', r);
    const q = await judge(t, [0.01, 0.21, 0.36, 0.51, 0.66, 0.81, 0.96, 1.11, 1.26, 1.38].filter((x) => x < B)); t.measure('time, overlap %, edge error px, arms %', q); t.measure('mean overlap, edge error', [mean(q, 1), mean(q, 2)]);
    t.check('the figure and nothing else, all the way', q.every((x) => x[1] > 85 && x[3] > 85) && mean(q, 1) > 92, q); t.check('small on disk', r.matte / B < 60000, r.matte / B);
    const kb = await t.ev(() => T.toasts()); t.check('no errors', !t.errors.length, [t.errors.slice(0, 3), kb]);
    const e = await exportTo(t, null, { height: 640, fps: 30, format: 'mp4', codec: 'avc', quality: 0.6 }, `line-${t.d.w}.mp4`).catch((x) => ({ error: String(x) })); t.check('it exports', !e.error, e.error);
  },
};
