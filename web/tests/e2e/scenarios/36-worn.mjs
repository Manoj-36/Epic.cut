// Effects that sit on somebody, measured by the rule in docs/looks.md on footage whose truth is known: a portrait moved along a
// known path, drawn hands, and a drawn figure. Needs the development server, because it calls the app's own modules.
import { execFileSync } from 'node:child_process';
import { exportTo, sleep } from '../lib.mjs';
import { add, imp, load, model, project, put } from '../build.mjs';
import * as fresh from '../../fresh.ts';
import { needOf } from '../../../src/core/wear.ts';
import { inside, outline, pose } from '../../track/figure.mjs';
import { paths } from '../../track/known.mjs';
import { TIP, hands } from '../../track/hands.mjs';
const W = 288, H = 512, near = new Map(fresh.WORN_3.map((x) => [x[0], x[1]])), CUT = fresh.WORN_3.map((x) => x[0]).filter((id) => needOf(id) === 'cut'), FACE = [...near.keys()].filter((id) => needOf(id) === 'face'), HANDS = ['handlight', 'handsparks'];
const clean = async (t) => { const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length && q.lost === false, q.glErrors); const own = t.errors.filter((e) => !/WebSocket.*token=/.test(e)); t.check('no script errors', !own.length, own.slice(0, 3)); };
const low = (t, name, o, bad) => { const l = Object.entries(o).sort((a, b) => a[1] - b[1]); t.measure(name, l.slice(0, 6).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')); t.check(`${name}: ${l.length}`, !bad.length, bad); };
/** Draws moments and gives them back as bytes. */
const shots = async (t, p, at, w = W, h = H) => { await load(t, p); const s = await t.ev(async (at, w, h) => { const out = []; for (const x of at) { const d = await T.pixels(x, w, h); let s = ''; for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192)); out.push(btoa(s)); } return out; }, at, w, h); return s.map((x) => Buffer.from(x, 'base64')); };
const diff = (a, b, box) => { let s = 0, n = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (box && (x < box[0] || x > box[2] || y < box[1] || y > box[3])) continue; const i = (y * W + x) * 4; s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); n += 3; } return s / n; };
/** The figure before gravel with its true outline. */
const figure = async (t, span = 2.8) => { const [a] = await imp(t, 'figure.mp4'), b = (await outline(3)).toString('base64'), x = await t.ev(async (s) => { const S = await import('/src/ui/store.ts'); return S.addExtra('matte', new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], 'true')); }, b); return { a, x, make: (id, o = {}) => { const p = project([a], 720, 1280); p.files = [x]; put(p, a, { fit: 'cover', span, matte: x.id, ...(id ? { effect: id, effectAmount: 0.7 } : {}), ...o }); return p; } }; };
const mod = (t, id, name) => t.ev(async (id, name) => { const M = await import('/src/ui/track/wear.ts'), c = epic.get().project.tracks[0].clips[0], t0 = performance.now(); const ok = await M.putOn(c, name, 0.7); await T.flush(); return { ok, ms: Math.round(performance.now() - t0), clip: epic.get().project.tracks[0].clips[0], toasts: T.toasts() }; }, id, name);
const film = async (t, name, o = {}) => { const [a] = await imp(t, name), p = project([a], 720, 1280); put(p, a, { fit: 'cover', ...o }); await load(t, p); return a; };
/** Where a point of the 512 pixel portrait is on the canvas of 720 by 1280. */
const onCanvas = (path, t, px, py) => { const [x, y, s, r] = path(t), a = (r * Math.PI) / 180, k = (720 / 512) * s, u = (px - 256) * k, v = (py - 256) * k; return [(0.5 + x) * 720 + u * Math.cos(a) - v * Math.sin(a), (0.5 + y) * 1280 + u * Math.sin(a) + v * Math.cos(a)]; };
const wornAt = (l, t) => { for (const s of l ?? []) for (let i = 0; i + 7 < s.length; i += 7) if (t >= s[i] - 1e-3 && t <= s[i + 7] + 1e-3) { const u = (t - s[i]) / (s[i + 7] - s[i] || 1); return [1, 2, 3, 4, 5, 6].map((k) => s[i + k] + (s[i + 7 + k] - s[i + k]) * u); } return null; };
const pct = (l, k) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * k))];

/** Point 2 for one body effect: [share of the true outline's area that is matched, or what the rule for lines says]. */
const FILLS = new Set(['dotbody', 'nightfigure']), KEEPSIN = new Set(['greyworld', 'paperfigure']), LINES = new Set(['aura', 'chalkline', 'livewire', 'smoulder', 'colourechoes']);
const judge = (id, on, off, at) => {
  const q = pose(Math.floor(at * 60 + 0.01) / 60), k = 720 / W, ch = (i) => Math.abs(on[i] - off[i]) + Math.abs(on[i + 1] - off[i + 1]) + Math.abs(on[i + 2] - off[i + 2]); let both = 0, any = 0, edge = 0, hit = 0, all = 0, close = 0, inn = 0, kept = 0;
  const d = new Float32Array(W * H), c = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { d[y * W + x] = inside(q, (x + 0.5) * k, (y + 0.5) * k) / k; c[y * W + x] = ch((y * W + x) * 4); }
  for (let i = 0; i < d.length; i++) { const a = d[i] < 0, b = FILLS.has(id) ? c[i] > 24 : c[i] <= 24; if (a && b) both++; if (a || b) any++; if (d[i] < -1.5) { inn++; kept += c[i] / 3; } all += c[i]; if (Math.abs(d[i]) < 0.12 * H) close += c[i]; }
  if (LINES.has(id)) { const R = Math.round(0.03 * H); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { if (Math.abs(d[y * W + x]) > 0.5) continue; edge++; let m = 0; for (let v = -R; v <= R && m < 24; v += 2) for (let u = -R; u <= R; u += 2) { const X = x + u, Y = y + v; if (X >= 0 && Y >= 0 && X < W && Y < H) m = Math.max(m, c[Y * W + X]); } if (m >= 24) hit++; } }
  return { overlap: (both / any) * 100, line: (hit / Math.max(1, edge)) * 100, close: (close / Math.max(1, all)) * 100, kept: kept / Math.max(1, inn), more: (c.reduce((n, v, i) => n + (d[i] > 2 && v > 24 ? 1 : 0), 0) / d.length) * 100 };
};
const half = (l, i, n = 3) => l.filter((_, k) => k % n === i);
export default {
  /** Body and clones on the drawn figure: sits right, differs from the closest older one, no errors. */
  ...Object.fromEntries([0, 1, 2].map((n) => [`body${n + 1}`, async (t) => {
    const F = await figure(t), at = [0.6, 1.4, 2.3], plain = await shots(t, F.make(''), at), sits = {}, bad = [], apart = {}, same = [];
    for (const id of half(CUT, n)) {
      const on = await shots(t, F.make(id), at), old = near.get(id), o = needOf(old) ? F.make(old) : F.make('', { effect: old, effectAmount: 0.7 }), was = await shots(t, o, at); apart[id] = Math.max(...on.map((d, i) => diff(d, was[i]))); if (apart[id] < 8) same.push(`${id} ${apart[id].toFixed(1)}`);
      const j = on.map((d, i) => judge(id, d, plain[i], at[i])), mean = (k) => j.reduce((s, x) => s + x[k], 0) / j.length; let ok, v;
      if (FILLS.has(id)) { v = mean('overlap'); ok = v >= 90; } else if (KEEPSIN.has(id)) { v = id === 'greyworld' ? 100 - mean('kept') : 100 - mean('kept'); ok = mean('kept') <= (id === 'greyworld' ? 14 : 2) && mean('more') > 40; } else if (LINES.has(id)) { v = Math.min(mean('line'), mean('close')); ok = v >= 90; } else if (id === 'bodyscan') { v = mean('close'); ok = v >= 90; } else { v = 100 - mean('kept'); ok = mean('kept') <= 2 && mean('more') > 2; }
      sits[id] = v; if (!ok) bad.push(`${id} ${JSON.stringify(Object.fromEntries(Object.entries(j[1]).map(([k, x]) => [k, +x.toFixed(1)])))}`);
    }
    low(t, 'sits on the outline', sits, bad); low(t, 'apart from the closest', apart, same); await clean(t);
  }])),
  /** The eyes: found once, in the right place, small enough to keep, and one step to undo. */
  async face(t) {
    const a = await film(t, 'track-face.mp4'), r = await mod(t, a.id, 'eyeglow'); t.check('it is on', r.ok && r.clip.effect === 'eyeglow' && r.clip.worn?.eyes?.length > 0, r.toasts); t.measure('ms to find the face in 5 s', r.ms); t.measure('letters it adds to the project', JSON.stringify(r.clip.worn).length);
    const off = []; for (let f = 0; f < 150; f++) { const at = f / 30, w = wornAt(r.clip.worn.eyes, at), face = wornAt(r.clip.worn.face, at); if (!w || !face) { off.push(1); continue; } const d = (w[2] / 1.35) * 0.34 * 720, two = [-1, 1].map((s) => [w[0] * 720 + s * Math.cos(w[4]) * d, w[1] * 1280 + s * Math.sin(w[4]) * d]), T1 = onCanvas(paths.one, at, 203.3, 101), T2 = onCanvas(paths.one, at, 246.7, 103.3); off.push(Math.max(Math.hypot(two[0][0] - T1[0], two[0][1] - T1[1]), Math.hypot(two[1][0] - T2[0], two[1][1] - T2[1])) / (face[2] * 720)); }
    t.measure('eyes off, share of the face, typical / 95% / worst', [0.5, 0.95, 1].map((k) => (pct(off, k) * 100).toFixed(1) + '%')); t.check('within 5% of the face at 95% of the moments', pct(off, 0.95) <= 0.05, pct(off, 0.95));
    const p = await t.ev(() => epic.get().project), on = (id, o = {}) => { const q = structuredClone(p); Object.assign(model.mainTrack(q).clips[0], { effect: id, effectAmount: 0.7, ...o }); return q; }, at = [1, 2.1, 3.4], apart = {}, same = [];
    for (const id of FACE) { const x = await shots(t, on(id), at), y = await shots(t, on(near.get(id)), at); apart[id] = Math.max(...x.map((d, i) => { const w = wornAt(r.clip.worn.face, at[i]), k = [w[0] * W, w[1] * H, w[2] * W * 0.7, w[3] * W * 0.7]; return diff(d, y[i], [k[0] - k[2], k[1] - k[3], k[0] + k[2], k[1] + k[3]]); })); if (apart[id] < 8) same.push(`${id} ${apart[id].toFixed(1)}`); }
    low(t, 'apart from the closest', apart, same); const two = await mod(t, a.id, 'eyestars'); t.check('the next one needs no new look', two.ok && two.ms < 1500, two.ms);
    await load(t, p); await t.ev(async () => { const c = epic.get().project.tracks[0].clips[0]; epic.edit((q) => { delete q.tracks[0].clips[0].worn; q.tracks[0].clips[0].effect = ''; }); void c; }); await mod(t, a.id, 'bigeyes'); await t.ev(async () => { const S = await import('/src/ui/store.ts'); S.undo(); await T.flush(); }); const back = await t.ev(() => epic.get().project.tracks[0].clips[0]); t.check('one undo takes effect and places away', !back.effect && !back.worn, back.effect); await clean(t);
  },
  async hands(t) {
    const a = await film(t, 'track-hands.mp4'), r = await mod(t, a.id, 'handlight'); t.check('it is on', r.ok && r.clip.worn, r.toasts); t.measure('ms to find the hands', r.ms); const w = r.clip.worn, end = Math.min(w.to, a.duration) - 0.1, off = [];
    for (let at = 0.1; at < end; at += 1 / 15) for (const side of ['left', 'right']) { const q = wornAt(w[side], at); if (!q) continue; const all = Object.values(hands).map((h) => (typeof h === 'function' ? h : null)).filter(Boolean).map((h) => onCanvas(h, at, 256, 256)); off.push(Math.min(...all.map((x) => Math.hypot(q[0] * 720 - x[0], q[1] * 1280 - x[1]))) / 720); }
    const rel = off.map((v) => Math.abs(v - pct(off, 0.5))); t.measure('distance to the middle of the drawn hand, typical / 95%', [0.5, 0.95].map((k) => (pct(off, k) * 100).toFixed(1) + '%')); t.measure('trembling about that', (pct(rel, 0.95) * 100).toFixed(1) + '%'); t.check('on the hand', pct(off, 0.95) <= 0.05 || pct(rel, 0.95) <= 0.05, [pct(off, 0.95), pct(rel, 0.95)]); void TIP;
    const p = await t.ev(() => epic.get().project), on = (id) => { const q = structuredClone(p); Object.assign(model.mainTrack(q).clips[0], { effect: id, effectAmount: 0.7 }); return q; }, at = [1, 2, 3], apart = {}, same = []; for (const id of HANDS) { const x = await shots(t, on(id), at), y = await shots(t, on(near.get(id)), at); apart[id] = Math.max(...x.map((d, i) => diff(d, y[i]))); if (apart[id] < 8) same.push(`${id} ${apart[id].toFixed(1)}`); } low(t, 'apart from the closest', apart, same); await clean(t);
  },
  /** Nobody there, stopped half way, and the panel itself. */
  async flow(t) {
    const a = await film(t, 'b_grass.mp4', { span: 2 }), was = await t.ev(() => JSON.stringify(epic.get().project.tracks)); for (const id of ['eyeglow', 'handsparks']) { const r = await mod(t, a.id, id); t.check(`${id}: says that nobody was found`, !r.ok && r.toasts.some((x) => /was found|were found/.test(x) && /nothing was changed/.test(x)), r.toasts); } t.check('nothing was changed', (await t.ev(() => JSON.stringify(epic.get().project.tracks))) === was);
    const b = await film(t, 'track-face.mp4'); void b; await t.ev(async () => { const S = await import('/src/ui/store.ts'); S.set({ toasts: [] }); const M = await import('/src/ui/track/wear.ts'); globalThis.__run = M.putOn(epic.get().project.tracks[0].clips[0], 'eyefire', 0.7); }); await sleep(900); const pill = await t.ev(() => document.querySelector('.ct-wear')?.textContent ?? ''); t.check('says what it is doing', /Finding the face first, once for this clip/.test(pill), pill);
    await t.ui.press(/^stop$/i); const ok = await t.ev(async () => { const ok = await __run; await T.flush(); return [ok, epic.get().project.tracks[0].clips[0].effect, T.toasts(), !!document.querySelector('.ct-wear')]; }); t.check('stopping changes nothing and says nothing wrong', !ok[0] && !ok[1] && !ok[3] && !ok[2].some((x) => /found in this clip|did not work/.test(x)), ok); await clean(t);
  },
  /** One moment looks the same after a jump, played up to, and coming from later on. */
  async jump(t) {
    const F = await figure(t), out = {}, bad = []; for (const id of ['strobecopies', 'leftbehind', 'colourechoes', 'livewire']) {
      const p = F.make(id), [jump] = await shots(t, p, [2.5]), steps = []; for (let x = 0; x < 2.5; x += 1 / 15) steps.push(+x.toFixed(4)); await load(t, p); const d = await t.ev(async (at, w, h) => { let d; for (const x of [...at, 2.5]) d = await T.pixels(x, w, h); let s = ''; for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192)); return btoa(s); }, steps, W, H);
      out[id] = diff(jump, Buffer.from(d, 'base64')); if (out[id] > 1.5) bad.push(`${id} ${out[id].toFixed(1)}`); const [none] = await shots(t, F.make('', { effect: '' }), [2.5]); if (diff(jump, none) < 1.5) bad.push(`${id} shows nothing`);
    } low(t, 'jumped to against played up to', out, bad); await clean(t);
  },
  /** A finished file against what the engine draws for the same moments. */
  ...Object.fromEntries([0, 1, 2].map((n) => [`export${n + 1}`, async (t) => {
    const F = await figure(t), p = F.make(''), at = []; model.mainTrack(p).clips.length = 0; let s = 0; for (const id of half(CUT, n)) { put(p, F.a, { fit: 'cover', in: 0.4, span: 1.6, matte: F.x.id, effect: id, effectAmount: 0.7 }); at.push([id, s + 1.4]); s += 1.6; }
    await load(t, p); await sleep(800); const f = await exportTo(t, null, { height: 720, fps: 10, codec: 'avc', format: 'mp4', quality: 1, audioOnly: false }, `worn${n}.mp4`), w = 720, h = 1280, bad = [], d = {};
    for (const [id, x] of at) { const k = Math.round(x * 10), [pic] = await shots(t, p, [(k + 0.02) / 10], w, h), b = execFileSync('ffmpeg', ['-v', 'error', '-i', f.file, '-vf', `select=eq(n\\,${k}),scale=${w / 8}:${h / 8}:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 }); let e = 0; for (let y = 0; y < h / 8; y++) for (let i = 0; i < w / 8; i++) for (let c = 0; c < 3; c++) { let v = 0; for (let j = 0; j < 8; j++) for (let q = 0; q < 8; q++) v += pic[((y * 8 + j) * w + i * 8 + q) * 4 + c]; e += Math.abs(v / 64 - b[(y * (w / 8) + i) * 3 + c]); } d[id] = e / b.length; if (d[id] > 8) bad.push(`${id} ${d[id].toFixed(1)}`); }
    const l = Object.entries(d).sort((a, b) => b[1] - a[1]); t.measure('file against preview, worst', l.slice(0, 4).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')); t.check(`${l.length} are the same in the file`, !bad.length, bad); await clean(t);
  }])),
  async exportFace(t) {
    const a = await film(t, 'track-face.mp4', { span: 1.6 }), r = await mod(t, a.id, 'eyeglow'), p = project([a], 720, 1280), at = []; let s = 0; for (const id of FACE) { put(p, a, { fit: 'cover', in: 0.3, span: 0.6, worn: r.clip.worn, effect: id, effectAmount: 0.7 }); at.push([id, s + 0.4]); s += 0.6; }
    await load(t, p); await sleep(800); const f = await exportTo(t, null, { height: 720, fps: 10, codec: 'avc', format: 'mp4', quality: 1, audioOnly: false }, 'wornface.mp4'), w = 720, h = 1280, bad = [], d = {};
    for (const [id, x] of at) { const k = Math.round(x * 10), [pic] = await shots(t, p, [(k + 0.02) / 10], w, h), b = execFileSync('ffmpeg', ['-v', 'error', '-i', f.file, '-vf', `select=eq(n\\,${k}),scale=${w / 8}:${h / 8}:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 }); let e = 0; for (let y = 0; y < h / 8; y++) for (let i = 0; i < w / 8; i++) for (let c = 0; c < 3; c++) { let v = 0; for (let j = 0; j < 8; j++) for (let q = 0; q < 8; q++) v += pic[((y * 8 + j) * w + i * 8 + q) * 4 + c]; e += Math.abs(v / 64 - b[(y * (w / 8) + i) * 3 + c]); } d[id] = e / b.length; if (d[id] > 8) bad.push(`${id} ${d[id].toFixed(1)}`); }
    const l = Object.entries(d).sort((a, b) => b[1] - a[1]); t.measure('file against preview, worst', l.slice(0, 4).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')); t.check(`${l.length} are the same in the file`, !bad.length, bad); await clean(t);
  },
};
void add;
