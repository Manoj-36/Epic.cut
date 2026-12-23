// The cut-out against an outline that is known exactly: tests/track/figure.mjs draws a figure whose arms leave a gap to
// the body, swing and stretch out. What stays of it is worked out from two renderings, over black and over white.
// Talks to the tracking worker without the screens, so it needs the development server (it loads the app's own modules).
import { imp, load, project, put } from '../build.mjs';
import { OUT, exportTo, skip } from '../lib.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { H, W, inside, need, outline, pose } from '../../track/figure.mjs';
const SIZE = +(process.env.EPIC_SIZE || 0);
const has = async (t) => { need(); if (!(await t.ev(async () => { try { await import('/src/ui/track/track.ts'); } catch { return false; } const r = await fetch('models/cutout/768/constants.json'); return r.ok && (r.headers.get('content-type') ?? '').includes('json'); }))) skip('needs the development server and the files of tools/cutout-pack.mjs'); };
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
/** Gives the clip an outline that was made here, not by the model. */
const give = async (t, dur, edge) => { const b = (await outline(dur)).toString('base64'); return t.ev(async (s, edge) => { const S = await import('/src/ui/store.ts'), x = await S.addExtra('matte', new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], 'true')); S.editClip(epic.get().project.tracks[0].clips[0].id, (q) => { q.cutout = true; q.matte = x.id; if (edge) q.cutEdge = edge; }); await T.flush(); }, b, edge); };
const edges = (t, e) => t.ev(async (e) => { const S = await import('/src/ui/store.ts'); S.editClip(epic.get().project.tracks[0].clips[0].id, (q) => { q.cutEdge = e; }); await T.flush(); }, e);
export default {
  /** Only the drawing: a coarse but true outline must come out fine, the same in the export, and follow the edge settings. */
  async drawn(t) {
    await setup(t, { span: 0.72 }); await give(t, 0.72); const q = await judge(t, [0.01, 0.41, 0.68]); t.measure('time, overlap %, edge error px, arms %', q); t.check('finer than its cells of 9 pixels', mean(q, 1) > 96.5 && mean(q, 2) < 1, q);
    const size = async () => t.ev(async (w, h) => { const d = await T.pixels(0.68, w, h), p = epic.get().project, q = structuredClone(p); q.tracks[0].clips[0].opacity = 0; T.load(q); await T.flush(); const b = await T.pixels(0.68, w, h); let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - b[i]) + Math.abs(d[i + 1] - b[i + 1]) + Math.abs(d[i + 2] - b[i + 2]) > 40) n++; T.load(structuredClone(p)); await T.flush(); return n; }, 360, 640);
    const s = []; for (const grow of [-1, 0, 1]) { await edges(t, { soft: 0.15, grow, clean: 0.7 }); s.push(await size()); } t.measure('size when narrower, as it is, wider', s); t.check('narrower and wider do what they say', s[0] < s[1] * 0.95 && s[2] > s[1] * 1.05, s);
    await edges(t, { soft: 0.15, grow: 0, clean: 0.7 }); await t.ev(async () => { const p = structuredClone(epic.get().project); p.bg = { ...p.bg, type: 'color', color: '#e8e8e8' }; T.load(p); await T.flush(); });
    const e = await exportTo(t, null, { height: 1280, fps: 30, format: 'mp4', codec: 'avc', quality: 1 }, `line-${t.d.w}.mp4`), raw = execFileSync('ffmpeg', ['-v', 'error', '-i', e.file, '-vf', 'select=eq(n\\,20)', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e8 }), a = Buffer.from(await t.ev(async (w, h) => { const d = await T.pixels(40 / 60 + 0.002, w, h); let s = ''; for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192)); return btoa(s); }, W, H), 'base64'); if (!process.env.EPIC_SHOT) fs.rmSync(e.file, { force: true });
    if (process.env.EPIC_SHOT) for (const [n, d] of [['seen', a], ['exported', raw]]) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', '-', '-vf', 'scale=360:-1', path.join(OUT, `line-${n}.png`)], { input: d });
    let off = 0, n = 0; for (let i = 0; i < a.length; i += 4) { const y = (i / 4 / W) | 0; if (y < 250 || y > 1100) continue; n++; if (Math.abs(a[i + 1] - raw[i + 1]) > 40) off++; } t.measure('pixels that differ in the export, %', (off / n) * 100); t.check('the export looks like the preview', off / n < 0.002, off / n); t.check('no errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** What the finer edge costs while playing: the same clip without and with it. */
  async plays(t) { await setup(t, { span: 3 }); const pick = (r) => Object.fromEntries(Object.entries(r).filter(([k]) => /fps|worst|draw|late|pictures/i.test(k))); await t.watch(0, 800); t.measure('without', pick(await t.watch(0, 2800))); await give(t, 3); await t.ev(() => new Promise((r) => setTimeout(r, 900))); await t.watch(0, 800); t.measure('with', pick(await t.watch(0, 2800))); t.check('no errors', !t.errors.length, t.errors.slice(0, 3)); },
  async figure(t) {
    const B = +(process.env.EPIC_SPAN || 1.4); await setup(t, { span: B });
    const p = await cut(t, { type: 'peek', at: { t: 0, taps: frame(0) }, size: SIZE }), again = await cut(t, { type: 'peek', at: { t: 0, taps: [...frame(0), [360, 640, 1]] }, size: SIZE }); t.measure('ms for the first look, for one more point', [p.all, again.all]);
    const r = await cut(t, { type: 'cut', a: 0, b: B, marks: [{ t: 0, taps: frame(0) }], size: SIZE, every }); t.measure('cut', r);
    const q = await judge(t, [0.01, 0.21, 0.36, 0.51, 0.66, 0.81, 0.96, 1.11, 1.26, 1.38].filter((x) => x < B)); t.measure('time, overlap %, edge error px, arms %', q); t.measure('mean overlap, edge error', [mean(q, 1), mean(q, 2)]);
    t.check('the figure and nothing else, all the way', q.every((x) => x[1] > 85 && x[3] > 85) && mean(q, 1) > 92, q); t.check('small on disk', r.matte / B < 60000, r.matte / B);
    const kb = await t.ev(() => T.toasts()); t.check('no errors', !t.errors.length, [t.errors.slice(0, 3), kb]);
    const e = await exportTo(t, null, { height: 640, fps: 30, format: 'mp4', codec: 'avc', quality: 0.6 }, `line-${t.d.w}.mp4`).catch((x) => ({ error: String(x) })); t.check('it exports', !e.error, e.error);
  },
  /** A point on a later picture corrects what was followed: the head is taken away from there on, and back to the mark before. */
  async corrects(t) {
    const B = 0.7; await setup(t, { span: B }); const at = 0.4, [x, y] = pose(at).head, marks = [{ t: 0, taps: frame(0) }, { t: at, taps: [[x, y - 6, 0]] }]; const a = await cut(t, { type: 'cut', a: 0, b: B, marks: marks.slice(0, 1), size: SIZE, every: 4 });
    const heads = () => t.ev(async (times, w, h) => { const out = []; for (const [at, x, y] of times) { const p = epic.get().project, one = async (c) => { const q = structuredClone(p); q.bg = { ...q.bg, type: 'color', color: c }; T.load(q); await T.flush(); return T.pixels(at, w, h); }, k = await one('#000000'), l = await one('#ffffff'); T.load(p); const v = (X, Y) => { const i = (Math.round(Y) * w + Math.round(X)) * 4 + 1; return 255 - (l[i] - k[i]); }; out.push([at, v(x, y - 6), v(x, y + 230)]); } return out; }, [0.05, 0.3, 0.4, 0.6].map((s) => [s, ...pose(s).head]), W, H);
    const h0 = await heads(), p = await cut(t, { type: 'peek', at: marks[1], size: SIZE, prior: true }), b = await cut(t, { type: 'cut', a: 0, b: B, marks, size: SIZE, every: 4, keepBefore: at }), h1 = await heads(); t.measure('time, head, body: before, after', [h0, h1]); t.measure('ms', [a.all, p.all, b.all, a.weak, b.weak]);
    t.check('the head was there', h0.every((q) => q[1] > 200 && q[2] > 200), h0); t.check('one point takes it away, the body stays', h1.slice(1).every((q) => q[1] < 60 && q[2] > 200), h1); t.check('no errors', !t.errors.length, t.errors.slice(0, 3));
  },
};
