// Puts everything the study saw into one description of the edit: shots, layers, looks, moves, fades. Pure numbers in,
// plain data out, so the same code runs in the app and in the tests.
import type { Grading, Study, StudyLayer, StudyShot, FxSlot } from '../core/template.ts';
import type { Big, Moment, Size } from './frames.ts';
import { type Layer, type Rect, areaOf, boxOf, findLayers, overlap } from './layers.ts';
import { type Tone, crispOf, dotsIn, fadeOf, sameShapes, toneOf } from './looks.ts';
import { innerOf } from './surround.ts';
import { pilesOf, printLayers } from './pile.ts';
import { layersOf, nestOf, pathOf, rowLayers, stripOf, travels } from './travel.ts';
import { type Bars, type Cut, type Move, align, dist, findShots, gradeOf, motionOf, nearestLook } from './shots.ts';

export interface Seen { f: Moment[]; big: Big[]; z: Size; width: number; height: number; duration: number; bars: Bars; soft?: number } // soft: below this a picture counts as blurred, worked out here
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const median = (v: number[]) => { const w = [...v].sort((a, b) => a - b); return w[w.length >> 1] ?? 0; };
const hex = (c: number[]) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');

interface Base { a: number; b: number; at: number; cut: Cut | null; solid?: string; lead?: number; anim?: string }
/** A stretch explained as a whole: what lies on what, on a ground of one colour. `ground` null: on the picture that is there. */
interface Whole { kind: 'zoom' | 'row' | 'pile'; a: number; b: number; ground: string | null; on: { start: number; end: number; box: StudyLayer['box']; keys?: StudyLayer['keys']; layer: number; e: number; rot?: number; hole?: { w: number; h: number }; solid?: string; fade?: number }[] }
interface Skin { effect?: string; effectAmount?: number; tones?: [string, string]; look?: Grading; name: string }

/** The look of a stretch, from the colours and the surface. */
const skinOf = (s: Seen, a: number, b: number, r: Rect, skip: { r: Rect; on: (k: number) => boolean }[], whole: boolean): Skin => {
  const { f, z, big } = s, ks = [0.2, 0.5, 0.8].map((k) => Math.min(f.length - 1, a + Math.floor((b - a) * k))), dots = whole ? dotsIn(big, f[a].t, f[Math.min(f.length - 1, b)].t) : 0, ts: Tone[] = [...new Set(ks)].map((k) => toneOf(f[k], z, r, skip.filter((q) => q.on(k)).map((q) => q.r), dots > 0.5)), kind = median(ts.map((t) => (t.kind === 'duo' ? 2 : t.kind === 'mono' ? 1 : 0))), t = ts.find((q) => q.kind === (kind === 2 ? 'duo' : 'mono')) ?? ts[0];
  const soft = areaOf(r) > z.w * z.h * 0.1 ? median(ks.map((k) => crispOf(f[k], z, r, skip.filter((q) => q.on(k)).map((q) => q.r)))) : 1;
  if (whole && f[Math.min(f.length - 1, b)].t - f[a].t < 0.25) return { name: '' }; // a glimpse says little about its colours
  const tones: [string, string] = [t.dark, t.light];
  if (dots > 0.55) return { effect: 'halftone', effectAmount: 0.9, ...(kind === 2 ? { tones } : {}), name: 'dots' + (kind === 2 ? tones.join() : '') };
  if (kind === 2) return { effect: 'duotone', effectAmount: 0.9, tones, name: 'duo' };
  if (soft < s.soft!) return { effect: 'blur', effectAmount: Math.round(clamp(0.98 - soft, 0.5, 0.9) * 100) / 100, name: 'blur', ...(kind === 1 ? { look: { filter: 'ink', adjust: {}, amount: 1 } } : {}) };
  if (kind === 1) return { look: { filter: 'charcoal', adjust: {}, amount: 1 }, name: 'mono' };
  return { name: '' };
};

/** Whether two moments show one scene, the camera a little further on. `moves`: a change that looked like a slide or a wipe. */
const sameScene = (m: Move, far: number, sd: number, moves: boolean) => m.base < sd * 0.16 || (m.err < sd * 0.18 && far < 0.2 && Math.abs(m.x) + Math.abs(m.y) < 0.04) || (moves && m.err < sd * 0.28 && Math.abs(m.x) + Math.abs(m.y) < 0.6 && far < 0.55)
  // A camera that swings and pulls back at once: moved and scaled, most of the one picture is in the other.
  || (moves && m.err < m.base * 0.42 && m.base > 12 && Math.abs(m.x) + Math.abs(m.y) < 0.8 && far < 0.5);

/** Whether the camera only swung or pulled back from `a` to `b`: every picture is the one before it, moved a little, and it did not travel a whole picture far, as a picture that pushes the other out does. */
const swung = (f: Moment[], a: number, b: number, asp: number) => { let x = 0, y = 0, z = 1; for (let k = a; k < b; k++) { const m = align(f[k], f[k + 1], asp, true); if (m.err > (Math.min(f[k].sd, f[k + 1].sd) + 4) * 0.08) return false; x = x * m.z + m.x; y = y * m.z + m.y; z *= m.z; } return Math.max(Math.abs(x), Math.abs(y)) < 0.85 && Math.abs(x) + Math.abs(y) + Math.abs(Math.log(z)) > 0.15; };

const times = (l: Layer) => ({ r: l.r, on: (k: number) => k >= l.a && k < l.b });

/** Average colour of the parts of the picture that no layer covers. */
const plainColour = (s: Seen, a: number, b: number, on: Layer[]): string => {
  const { f, z } = s, c = [0, 0, 0], k = (a + b) >> 1; let n = 0;
  for (let i = 0; i < z.cols * z.rows; i++) { const x = (i % z.cols) * 5, y = ((i / z.cols) | 0) * 5; if (on.some((l) => k >= l.a && k < l.b && x + 5 > l.r.x0 - 1 && x < l.r.x1 + 1 && y + 5 > l.r.y0 - 1 && y < l.r.y1 + 1)) continue; for (let j = 0; j < 3; j++) c[j] += f[k].hue[i * 3 + j]; n++; }
  if (!n) return '#000000';
  const v = c.map((q) => q / n), l = v[0] * 0.3 + v[1] * 0.6 + v[2] * 0.1;
  return l < 18 ? '#000000' : l > 240 ? '#ffffff' : hex(v);
};

/** Whether the picture in a box is the same one that fills the frame at another moment. */
const samePicture = (s: Seen, a: number, r: Rect, b: number, q: Rect) => {
  const { f, z } = s, N = 16, take = (k: number, R: Rect) => { const o: number[] = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const x0 = R.x0 + ((x + 0.5) / N) * (R.x1 - R.x0), y0 = R.y0 + ((y + 0.5) / N) * (R.y1 - R.y0); let v = 0, n = 0; for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) { v += f[k].m[clamp(Math.floor(y0 + dy), 0, z.h - 1) * z.w + clamp(Math.floor(x0 + dx), 0, z.w - 1)]; n++; } o.push(v / n); } return o; };
  const u = take(a, r), v = take(b, q), mu = u.reduce((p, x) => p + x, 0) / u.length, mv = v.reduce((p, x) => p + x, 0) / v.length; let uv = 0, uu = 0, vv = 0; for (let i = 0; i < u.length; i++) { uv += (u[i] - mu) * (v[i] - mv); uu += (u[i] - mu) ** 2; vv += (v[i] - mv) ** 2; }
  return uv / Math.sqrt(uu * vv + 1) > 0.8;
};

export const describe = (s: Seen, trace?: (...x: unknown[]) => void): Omit<Study, 'bpm' | 'beats' | 'full'> => {
  const { f, z, bars } = s, n = f.length, asp = z.w / z.h, whole: Rect = { x0: 0, y0: 0, x1: z.w, y1: z.h }, fps = (n - 1) / Math.max(1e-3, f[n - 1].t - f[0].t), notes: string[] = [], spans: FxSlot[] = [];
  const tAt = (i: number) => (i >= n ? s.duration : i <= 0 ? 0 : f[i].t);
  // A video that is crisp elsewhere makes it easier to say that a part of it was blurred on purpose.
  s.soft = median(f.filter((_, i) => i % 15 === 7).map((q) => crispOf(q, z, whole))) > 0.85 ? 0.42 : 0.33;
  const inn = fadeOf(f, false), out = fadeOf(f, true);
  let cuts = findShots(f, asp).filter((c) => !(inn && c.at <= f[inn.b].t + 0.05) && !(out && c.b > out.a + 1 && (c.b - c.a > 1 || c.b >= out.b || dist(f[c.a], f[c.b]) < 0.3)));

  // A picture that only changes its look is still the same shot.
  const looks: number[] = [];
  cuts = cuts.filter((c) => {
    if (c.lead) return true;
    const a = f[Math.max(0, c.a)], b = f[Math.min(n - 1, c.b)];
    // Words that appear change some of the picture, a new shot changes most of what can be seen.
    if (moved(a, b) < 0.4) return false;
    const q = sameShapes(a, b, z);
    if (q < 0.68) return true;
    const ta = toneOf(a, z, whole), tb = toneOf(b, z, whole), other = ta.kind !== tb.kind || Math.abs(crispOf(a, z, whole) - crispOf(b, z, whole)) > 0.5 || Math.abs(dotsIn(s.big, a.t - 0.3, a.t) - dotsIn(s.big, b.t, b.t + 0.3)) > 0.4;
    trace?.('same shapes', b.t, q, other); if (other) looks.push(c.b);
    return !other && dist(a, b) > 0.22 && c.b - c.a < 3;
  });
  // A picture that comes out of white was lit up, not faded in. The camera that swings over to another part of the same scene has not cut.
  cuts = cuts.map((c) => (c.lead && (c.anim ?? 'fade') === 'fade' && f[c.b].luma > 170 ? { ...c, id: 'flashcut', dur: Math.max(0.1, f[Math.min(n - 1, c.lead)].t - f[c.a].t), at: f[c.b].t, lead: undefined, anim: undefined } : c));
  // After a blink of black the first picture may come out of a flash of light: far brighter than the same picture a moment later, and falling all the way.
  const lit = f.findIndex((q) => q.luma > 12), calm = f.filter((q) => lit >= 0 && q.t > f[lit].t + 0.28 && q.t < f[lit].t + 0.5).map((q) => q.luma);
  if (lit > 0 && f[lit].t < 0.15 && calm.length > 2) {
    const low = median(calm), end = f.findIndex((q, i) => i > lit && q.luma < low * 1.15 + 3), fall = end > 0 && f.slice(lit, end).every((q, i) => q.luma <= f[lit + Math.max(0, i - 1)].luma + 2);
    if (fall && f[lit].luma > low * 1.5 && f[lit].luma > low + 35 && !cuts.some((c) => c.b > lit + 1 && c.b <= end + 1)) { const id = 'flashcut', dur = Math.max(0.1, f[end].t - f[lit].t); cuts = [{ a: Math.max(0, lit - 1), b: Math.max(1, lit), at: f[Math.max(1, lit)].t, dur, id }, ...cuts.filter((c) => c.b > lit + 1)]; }
  }
  cuts = cuts.filter((c) => {
    if (c.lead || !/^(|slide.|wipe.|cover.|uncover.|whip.*)$/.test(c.id)) return true;
    if (c.id && c.b - c.a > 2 && swung(f, Math.max(0, c.a - 1), Math.min(n - 1, c.b + 1), asp)) { trace?.('swung', c.at, c.id); return false; }
    const i = Math.max(0, c.a - 2), j = Math.min(n - 1, c.b + 2), m = align(f[i], f[j], asp, true), far = dist(f[i], f[j]); trace?.('scene', c.at, c.id, +m.err.toFixed(2), +m.base.toFixed(2), +far.toFixed(3), +m.x.toFixed(2), +m.y.toFixed(2), f[i].sd);
    return !sameScene(m, far, Math.min(f[i].sd, f[j].sd), !!c.id);
  });
  const went = travels(f, z), st = findLayers(f, s.big, z, cuts.map((c) => ({ a: c.a, b: c.b, soft: c.b - c.a > 1 })), trace, (a, b) => bars.kind === 'blur' || went.some((t) => { const x = Math.max(a, t.a), y = Math.min(b, t.b); let l = 0; for (let i = x; i < y; i++) l += Math.log(t.steps[i - t.a].s); return y - x > (b - a) * 0.7 && Math.abs(l) > 0.04; }));
  for (const { a, b } of st.joined) if (!cuts.some((c) => Math.abs(c.b - b) < 3)) cuts = [...cuts, { a, b, at: f[b].t, dur: 0, id: '' }].sort((p, q) => p.a - q.a); else for (const c of cuts) if (Math.abs(c.b - b) < 3) st.drop.delete(c.b);
  // Strips that follow each other within a blink and fill the frame in order are one wipe, not panels.
  for (const up of [true, false]) {
    const strips = st.layers.filter((l) => (up ? l.r.x1 - l.r.x0 > z.w * 0.96 : l.r.y1 - l.r.y0 > z.h * 0.96)), lo = (l: { r: Rect }) => (up ? l.r.y0 : l.r.x0), side = (l: { r: Rect }) => (up ? l.r.y1 - l.r.y0 : l.r.x1 - l.r.x0);
    for (let i = 0; i < strips.length; i++) {
      const run = [strips[i]]; while (i + 1 < strips.length && strips[i + 1].a > strips[i].a && (strips[i + 1].a - strips[i].a) / fps < 0.14) run.push(strips[++i]);
      if (run.length > 2 && median(run.slice(1).map((l, k) => l.a - run[k].a)) / fps >= 0.09) continue;
      const way = Math.sign(lo(run[run.length - 1]) - lo(run[0]));
      if (run.length < 3 || run.some((l, k) => k && Math.sign(lo(l) - lo(run[k - 1])) !== way) || Math.max(...run.map((l) => lo(l) + side(l))) - Math.min(...run.map(lo)) < (up ? z.h : z.w) * 0.7) continue;
      const a = run[0].a - 1, b = run[run.length - 1].a; st.layers = st.layers.filter((l) => !run.includes(l)); trace?.('wipe', f[a].t, f[b].t);
      cuts = [...cuts.filter((c) => c.b <= a || c.a >= b), { a, b, at: (f[a].t + f[b].t) / 2, dur: f[b].t - f[a].t, id: up ? (way > 0 ? 'wipeD' : 'wipeU') : way > 0 ? 'wipeR' : 'wipeL' }].sort((p, q) => p.a - q.a); st.drop.delete(b);
    }
  }
  if (out) { st.layers = st.layers.filter((l) => l.a < out.b - 1); for (const l of st.layers) if (l.b > out.a) l.b = Math.max(l.b, n); }

  // One view that travels over pictures: nothing is cut there, so whatever looked like a cut or a panel was the travel.
  // The same goes for prints thrown one over the other.
  const nests: Whole[] = [];
  for (const t of went) { const q = nestOf(t, f, s.big, z); if (q) { nests.push({ kind: 'zoom', a: q.a, b: q.b, ground: '#000000', on: layersOf(q, f, z) }); continue; } const r = stripOf(t, f, s.big, z); if (r) nests.push({ kind: 'row', a: r.a, b: r.b, ground: (bars.kind === 'color' && bars.color) || (r.ground ?? '#000000'), on: rowLayers(r, f, z) }); }
  for (const p of pilesOf(f, z)) if (!nests.some((q) => q.a < p.b && q.b > p.a)) nests.push({ kind: 'pile', a: p.a, b: p.b, ground: p.ground, on: printLayers(p, f, z) });
  const inside = (i: number) => nests.some((q) => i > q.a && i < q.b);
  if (nests.length) { cuts = cuts.filter((c) => !inside(c.a) && !inside(c.b)); st.layers = st.layers.filter((l) => !inside((l.a + l.b) >> 1)); st.cuts = st.cuts.filter((c) => !inside(c.i)); st.solid = st.solid.filter((q) => !inside((q.a + q.b) >> 1)); for (let i = looks.length; i--;) if (inside(looks[i])) looks.splice(i, 1); }

  // The track behind the layers.
  let base: Base[] = [{ a: 0, b: n, at: 0, cut: null }];
  const split = (i: number, at: number, cut: Cut | null, more: Partial<Base> = {}) => { const k = base.findIndex((q) => i > q.a && i < q.b); if (k < 0) return; const q = base[k]; base.splice(k, 1, { ...q, b: i }, { ...q, a: i, at, cut, lead: undefined, anim: undefined, ...more }); };
  for (const c of cuts) if (!st.drop.has(c.b)) split(c.id && c.b - c.a > 1 ? Math.round((c.a + c.b) / 2) : c.b, c.id ? c.at : f[c.b].t, c, c.lead ? { lead: c.lead, anim: c.anim } : {});
  for (const c of st.cuts) split(c.i, f[c.i].t, null);
  const covered = (i: number) => st.layers.filter((l) => i >= l.a && i < l.b);
  for (const q of st.solid) {
    if (inn && q.b <= inn.a + 3) continue; if (out && q.a >= out.b - 2) continue;
    const on = covered((q.a + q.b) >> 1).length > 0;
    if (!on && (q.b - q.a) / fps < 0.07) continue;
    // Black before a shot rushes in belongs to that shot.
    if (!on && base.some((b) => b.lead !== undefined && q.a >= b.a - 1 && q.b <= b.lead + 1)) continue;
    const near = (i: number) => base.some((b) => Math.abs(b.a - i) <= 2);
    if (q.a > 1 && !near(q.a)) split(q.a, f[q.a].t, null);
    if (q.b < n - 1 && !near(q.b)) split(q.b, f[q.b].t, null);
    for (const b of base) { const mid = (b.a + b.b) >> 1; if (mid >= q.a && mid < q.b && Math.min(b.b, q.b) - Math.max(b.a, q.a) > (b.b - b.a) * 0.7) b.solid = plainColour(s, b.a, b.b, st.layers); }
  }
  for (const q of nests) { for (const i of [q.a, q.b]) if (i > 1 && i < n - 2 && !base.some((b) => Math.abs(b.a - i) <= 2)) split(i, f[i].t, null); for (const b of base) if (inside((b.a + b.b) >> 1)) { b.solid = q.ground ?? undefined; b.cut = null; } }
  base = base.filter((q) => q.b > q.a);
  // Two stretches of the same colour are one, unless something happens between them.
  for (let i = base.length - 1; i > 0; i--) if (base[i].solid && base[i].solid === base[i - 1].solid && !base[i].cut?.id) { base[i - 1].b = base[i].b; base.splice(i, 1); }
  if (out && base.length > 1 && base[base.length - 1].solid && base[base.length - 1].a >= out.a) { base[base.length - 2].b = n; base.pop(); }

  // Colours that belong to the edit are the same in every picture. When two halves of the pictures do not agree on them, they came with the footage.
  const parts = [...base.filter((q) => !q.solid && !nests.some((r) => inside((q.a + q.b) >> 1))).map((q) => [q.a, q.b]), ...nests.flatMap((q) => q.on.map((l) => [l.e, l.e + 3]))], every = Math.max(1, Math.floor(n / 120)), of = (on: (i: number) => boolean) => nearestLook(gradeOf(f.filter((q, i) => i % every === 0 && q.luma > 12 && on(i)).map((q) => q.rgb))), many = parts.length + st.layers.length >= 4, half = (k: number) => of((i) => (parts.length < 4 ? i * 2 < n : parts.findIndex(([x, y]) => i >= x && i < y) % 2 === 1) === (k === 1));
  const alike = (p: Grading, q: Grading) => p.filter === q.filter && Object.keys({ ...p.adjust, ...q.adjust }).every((k) => Math.abs((p.adjust[k as 'fade'] ?? 0) - (q.adjust[k as 'fade'] ?? 0)) < 0.1), overall = of(() => true), piled = nests.some((q) => q.on.some((l) => l.rot !== undefined) && q.b - q.a > n / 2), grade = piled ? { filter: '', adjust: {} } : !many || (alike(half(0), overall) && alike(half(1), overall)) ? overall : { filter: '', adjust: {} };
  const shots: StudyShot[] = [], ids: { id: number; a: number; b: number; r: Rect }[] = [];
  let id = 1, vague = 0, light = 0;
  base.forEach((q, i) => {
    const next = base[i + 1], start = q.at, end = next ? next.at : s.duration, pre = q.cut, post = next?.cut;
    const a = Math.max(q.lead ?? q.a, pre?.id ? pre.b : 0), b = Math.min(n, post?.id ? post.a + 1 : q.b), ta = tAt(a), tb = tAt(b - 1);
    const o: StudyShot = { dur: end - start, trans: pre?.id ?? '', transDur: pre?.dur ?? 0, zoom: 1, dx: 0, dy: 0, shaky: false, still: false, flashes: 0, luma: 0, contrast: 0, sat: 0, warm: 0, tint: 0, id: id++ };
    shots.push(o);
    if (q.solid) { o.solid = q.solid; return; }
    if (q.lead !== undefined) { o.animIn = q.anim ?? 'fade'; o.animInDur = Math.max(0.08, f[q.lead].t - f[q.a].t + 0.02); }
    const on = st.layers.filter((l) => l.a < b && l.b > a), hidden = on.reduce((v, l) => Math.max(v, areaOf(l.r)), 0) / (z.w * z.h);
    if (hidden < 0.3 && tb - ta > 0.25) {
      const last = out && b > out.a ? f[out.a].t : tb - 0.02, m = motionOf(f, ta + (pre && /flash|leak|flare/.test(pre.id) ? pre.dur / 2 : 0), last, asp), stop = freezeOf(f, a, b);
      Object.assign(o, { zoom: Math.exp(Math.log(m.zoom) * (m.ramp ? 1 : clamp((end - start) / Math.max(0.1, last - ta), 1, 1.6))), dx: m.dx, dy: m.dy, shaky: m.shaky, still: m.still, flashes: m.flashes.length, flashAt: m.flashes.map((t) => t + ta - start), ramp: stop ? '' : m.ramp });
      if (stop) o.freeze = Math.max(0.1, end - f[stop].t);
      const path = o.shaky || stop ? null : pathOf(went, f, z, a, b); trace?.('path', start, m.ramp, m.zoom, path); if (path) Object.assign(o, { path: path.map((k) => ({ ...k, t: k.t + ta - start })), ramp: '' });
    }
    // Looks that change inside the shot are laid over it; on a picture behind layers they belong to the picture itself.
    const marks = [a, ...looks.filter((k) => k > a + 1 && k < b - 1), b], parts = marks.slice(1).map((to, k) => ({ a: marks[k], b: to, skin: skinOf(s, marks[k], to, whole, on.map(times), hidden < 0.35 || on.length > 0) }));
    const all = parts.every((p) => p.skin.name === parts[0].skin.name);
    if (all || on.length) {
      const one = all ? parts[0].skin : null;
      if (one) { Object.assign(o, one.name ? { effect: one.effect, effectAmount: one.effectAmount, tones: one.tones, look: one.look } : {}); }
      else {
        // Split where the look changes; both halves show the same picture.
        let at = start; parts.forEach((p, k) => { const e = k === parts.length - 1 ? end : tAt(p.b), half = k ? { ...o, trans: '', transDur: 0, animIn: undefined, id: id++, same: o.id, flashes: 0, flashAt: [] } : o; half.dur = e - at; Object.assign(half, { effect: p.skin.effect, effectAmount: p.skin.effectAmount, tones: p.skin.tones, look: p.skin.look }); if (k) shots.push(half); at = e; });
      }
    } else for (const p of parts) { const x = p.skin; if (x.effect) spans.push({ start: p.a === a ? start : tAt(p.a), dur: (p.b === b ? end : tAt(p.b)) - (p.a === a ? start : tAt(p.a)), effect: x.effect, amount: x.effectAmount ?? 0.8, ...(x.tones ? { tones: x.tones } : {}) }); else if (x.look) o.look = x.look; }
    ids.push({ id: o.id!, a, b, r: whole });
    if (pre?.id && (/^(mosaic|glitch)$/.test(pre.id) || (pre.err ?? 0) > 0.25)) vague++;
    if (pre?.id === 'leak' || (pre?.id === 'flashcut' && pre.dur > 0.12)) light++;
  });

  // Layers, with the picture they show, their look and how they come in.
  const layers: StudyLayer[] = st.layers.filter((l) => tAt(l.b) - tAt(l.a) > 0.03).map((l) => {
    const skin = skinOf(s, l.settled, l.b, l.r, st.layers.filter((q) => q !== l && q.a >= l.a && q.a < l.b && overlap(q.r, l.r) > 0).map(times), false), box = boxOf(l.r, z), start = tAt(l.a), dur = tAt(l.b) - start;
    const o: StudyLayer = {
      start, dur, box: snapBox(box), round: l.round, trans: '', transDur: 0, zoom: 1, dx: 0, dy: 0, shaky: false, still: false, flashes: 0, luma: 0, contrast: 0, sat: 0, warm: 0, tint: 0, id: id++,
      ...(l.anim ? { animIn: l.anim, animInDur: clamp(f[l.settled].t - f[l.a].t + 0.04, 0.1, 1) } : {}), ...(skin.name ? { effect: skin.effect, effectAmount: skin.effectAmount, tones: skin.tones, look: skin.look } : {}),
      ...(l.keys ? { keys: thin(l.keys.map((k) => ({ t: f[k.i].t - start, box: boxOf(k.r, z) }))) } : {}),
    };
    const k = Math.min(n - 1, Math.max(l.settled, l.b - 2)), twin = ids.find((q) => q.a <= l.b + 2 && q.b >= l.b - 1 && q.a >= l.a && samePicture(s, k, l.r, Math.min(n - 1, Math.max(q.a, l.b)), q.r)); if (twin) o.same = twin.id;
    return o;
  });
  const panels = layers.length;
  for (const q of nests) for (const l of q.on) {
    const skin = l.solid || l.rot !== undefined ? { name: '' } as Skin : skinOf(s, l.e, l.e + 1, whole, [], false);
    layers.push({ start: l.start, dur: Math.min(s.duration, l.end) - l.start, box: l.box, ...(l.keys ? { keys: l.keys } : {}), ...(l.rot ? { rot: l.rot } : {}), ...(l.solid ? { solid: l.solid } : {}), ...(l.hole ? { hole: l.hole } : {}), ...(l.fade ? { shows: l.fade } : {}), layer: l.layer, round: 0, trans: '', transDur: 0, zoom: 1, dx: 0, dy: 0, shaky: false, still: false, flashes: 0, luma: 0, contrast: 0, sat: 0, warm: 0, tint: 0, id: id++, ...(skin.name && skin.effect !== 'blur' ? { effect: skin.effect, effectAmount: skin.effectAmount, tones: skin.tones, look: skin.look } : {}) });
  }
  // Corners of one frame that keeps changing its picture are measured each time; the middle value is the best guess.
  for (const l of layers.slice(0, panels)) { const mates = layers.filter((q) => Math.abs(q.box.x - l.box.x) < 0.04 && Math.abs(q.box.y - l.box.y) < 0.04 && Math.abs(q.start - l.start) < 2.5 && q.round > 0); const v = layers.filter((q) => Math.abs(q.box.x - l.box.x) < 0.04 && Math.abs(q.start - l.start) < 2.5); l.round = mates.length > v.length / 2 ? median(mates.map((q) => q.round)) : 0; }

  if (inn) spans.push({ start: 0, dur: f[inn.b].t, effect: 'blackout', amount: 1, keys: [{ t: 0, v: 1 }, ...(inn.a > 1 ? [{ t: f[inn.a].t, v: 1 }] : []), { t: f[inn.b].t, v: 0 }] });
  if (out) { const a = f[out.a].t, b = f[out.b].t; spans.push({ start: a, dur: s.duration - a, effect: 'blackout', amount: 1, keys: [{ t: 0, v: 0 }, { t: b - a, v: 1 }, ...(s.duration - b > 0.05 ? [{ t: s.duration - a, v: 1 }] : [])] }); }
  if (vague) notes.push(`${vague === 1 ? 'One transition was' : `${vague} transitions were`} not quite like any of ours. The closest one was used.`);
  if (light) notes.push(`${light === 1 ? 'Light over a cut has' : `Light over ${light} cuts has`} a color and shape of its own. Our own light is used instead.`);
  // Boxes were measured inside the bars; put them back into the whole picture.
  if (bars.kind !== 'none') { const r = innerOf(bars), kx = r.x1 - r.x0, ky = r.y1 - r.y0; for (const l of layers) for (const b of [l.box, ...(l.keys ?? []).map((k) => k.box)]) { b.x = r.x0 + b.x * kx; b.w *= kx; b.y = r.y0 + b.y * ky; b.h *= ky; } }
  return { duration: s.duration, width: s.width, height: s.height, shots, layers, spans, bars, look: grade, notes, ...(nests.length ? { runs: nests.map((q) => ({ kind: q.kind, pics: q.on.filter((l) => !l.solid).length, start: tAt(q.a), end: q.b >= n - 2 ? s.duration : tAt(q.b) })) } : {}) };
};

/** Share of the cells that differ, leaving out those that are black in both. */
const moved = (a: Moment, b: Moment) => { let n = 0, on = 0; for (let i = 0; i < a.hue.length; i += 3) { const m = Math.max(a.hue[i], a.hue[i + 1], a.hue[i + 2], b.hue[i], b.hue[i + 1], b.hue[i + 2]); if (m < 20) continue; n++; if (Math.max(Math.abs(a.hue[i] - b.hue[i]), Math.abs(a.hue[i + 1] - b.hue[i + 1]), Math.abs(a.hue[i + 2] - b.hue[i + 2])) > 6) on++; } return n ? on / n : 0; };

/** Where the picture stops moving for good before the shot ends. */
const freezeOf = (f: Moment[], a: number, b: number): number | null => {
  const fps = (f.length - 1) / Math.max(1e-3, f[f.length - 1].t - f[0].t), move = (i: number) => { let s = 0; for (const v of f[i].ch) s += v; return s / f[i].ch.length; };
  let k = b - 1; while (k > a + 1 && move(k) < 0.35) k--;
  if ((b - 1 - k) / fps < 0.28 || (k - a) / fps < 0.3) return null;
  const before: number[] = []; for (let i = Math.max(a + 1, k - Math.round(fps * 0.5)); i <= k; i++) before.push(move(i));
  return median(before) > 0.8 ? k + 1 : null;
};
/** Edges that all but touch a half, a third or a quarter of the screen were meant to. */
const snapBox = (b: { x: number; y: number; w: number; h: number }) => {
  const near = (v: number) => { for (const g of [0, 0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1]) if (Math.abs(v - g) < 0.013) return g; return v; };
  const x0 = near(b.x - b.w / 2), x1 = near(b.x + b.w / 2), y0 = near(b.y - b.h / 2), y1 = near(b.y + b.h / 2);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
};
type K = { t: number; box: { x: number; y: number; w: number; h: number } };
/** Leaves out keys that lie on the straight line between their neighbours. */
const thin = (ks: K[]): K[] => {
  if (ks.length < 3) return ks;
  const a = ks[0], b = ks[ks.length - 1]; let far = 0, at = 0;
  ks.forEach((k, i) => { const u = (k.t - a.t) / (b.t - a.t || 1), d = (['x', 'y', 'w', 'h'] as const).reduce((m, p) => Math.max(m, Math.abs(k.box[p] - a.box[p] - (b.box[p] - a.box[p]) * u)), 0); if (d > far) { far = d; at = i; } });
  return far < 0.02 ? [a, b] : [...thin(ks.slice(0, at + 1)), ...thin(ks.slice(at)).slice(1)];
};
