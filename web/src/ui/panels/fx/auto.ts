// The automatic tools: cut to the beat, make a reel, fix colours, follow the person into a new shape.
// The number work is in small pure functions, so it can be tested without a browser.
import { type Adjust, type Asset, type Clip, type Key, type Project, RATIOS, clamp, clipEnd, findClip, isTimed, mainTrack, newTrack, retime, sourceTime, stretch } from '../../../core/model.ts';
import { clipFromAsset, normalize } from '../../../core/ops.ts';
import { fitted } from '../../../core/geometry.ts';
import { type Sound, edit, get, player } from '../../store.ts';

/** What the engine noticed in a clip, at a set of moments. cx and cy are the middle of the person, 0..1. */
export interface Scan { t: number[]; sharp: number[]; motion: number[]; luma: number[]; people: number[]; cx: number[]; cy: number[] }
export const scan = (a: Asset, on?: (v: number) => void) => player.remote.call<Scan>('scan', [a.id], on as never);

// ---------- beats ----------

/** Beats of the music on the timeline, in timeline seconds. */
export const timelineBeats = (p: Project, sound: Record<string, Sound>): number[] => {
  const cs = p.tracks.filter((t) => t.kind === 'audio').flatMap((t) => t.clips).filter((c) => !c.muted && (sound[c.assetId!]?.beats.length ?? 0) > 3);
  const c = cs.sort((a, b) => b.dur - a.dur)[0] ?? mainTrack(p).clips.find((x) => !x.muted && (sound[x.assetId ?? '']?.beats.length ?? 0) > 7);
  if (!c || c.curve || c.reverse) return [];
  return sound[c.assetId!].beats.map((b) => c.start + (b - c.in) / c.speed).filter((t) => t >= c.start - 1e-3 && t <= clipEnd(c) + 1e-3);
};
/** Moves the end of each clip to the nearest of the given beats, without running past the end of its file. */
export const snapCuts = (p: Project, beats: number[], every: number) => {
  const pts = beats.filter((_, i) => i % every === 0), cs = mainTrack(p).clips;
  let t = 0;
  cs.forEach((c, i) => {
    if (i < cs.length - 1) {
      const k = isTimed(c) ? stretch(c) : 1, len = p.assets.find((a) => a.id === c.assetId)?.duration ?? c.in + c.span, most = isTimed(c) ? (c.reverse ? c.in + c.span : len - c.in) * k : Infinity;
      const to = pts.filter((b) => b > t + 0.3 && b <= t + most + 1e-3).sort((a, b) => Math.abs(a - t - c.dur) - Math.abs(b - t - c.dur))[0];
      if (to !== undefined) { if (isTimed(c)) { const span = Math.min((to - t) / k, most / k); if (c.reverse) c.in += c.span - span; c.span = span; retime(c); } else c.dur = to - t; }
    }
    t += c.dur;
  });
};
/** Moves every cut on the main track to a beat. Returns how many cuts moved, or a reason why not. */
export const autoBeat = (every = 2): number | string => {
  const s = get(), beats = timelineBeats(s.project, s.sound), cs = mainTrack(s.project).clips;
  if (cs.length < 2) return 'Add at least two clips first.';
  if (!beats.length) return Object.values(s.sound).some((x) => !x.peaks.length) ? 'Still listening to the music. Try again in a moment.' : 'Add a song with a clear beat first.';
  edit((p) => snapCuts(p, beats, every));
  const now = mainTrack(get().project).clips; return now.filter((c, i) => i && beats.some((b) => Math.abs(b - c.start) < 0.04)).length;
};

// ---------- reel ----------

const norm = (v: number[]) => { const s = [...v].sort((a, b) => a - b), lo = s[Math.floor(s.length * 0.1)] ?? 0, hi = s[Math.floor(s.length * 0.9)] ?? 1; return v.map((x) => (hi - lo < 1e-6 ? 0.5 : clamp((x - lo) / (hi - lo), 0, 1))); };
export interface Pick { asset: number; at: number; score: number }
/** The best moments of a set of clips, best first, spread out so that none overlap. */
export const bestMoments = (scans: (Scan | null)[], durations: number[], len: number): Pick[] => {
  const all: Pick[] = [];
  const sharp = norm(scans.flatMap((s) => s?.sharp ?? [])), motion = norm(scans.flatMap((s) => s?.motion ?? []));
  let k = 0;
  scans.forEach((s, asset) => {
    if (!s) { all.push({ asset, at: 0, score: 0.5 }); return; } // a picture is always usable once
    s.t.forEach((t, i) => {
      const dim = s.luma[i] < 0.12 ? 0.5 : s.luma[i] > 0.93 ? 0.35 : 0, edge = t < 0.4 || t > durations[asset] - 0.4 ? 0.1 : 0;
      // A little movement is lively; a great deal is usually the phone being put away.
      const lively = motion[k] > 0.92 ? 0.35 : motion[k];
      all.push({ asset, at: t, score: 0.4 * sharp[k] + 0.3 * lively + 0.45 * Math.min(1, s.people[i] * 3) - dim - edge }); k++;
    });
  });
  all.sort((a, b) => b.score - a.score);
  const out: Pick[] = [];
  for (const p of all) if (!out.some((q) => q.asset === p.asset && Math.abs(q.at - p.at) < len)) out.push(p);
  return out;
};
const PATTERN = [4, 2, 2, 1, 1, 2, 2, 4, 2, 1, 1, 2];
const JOINS = ['', '', 'zoomin', '', '', 'whipL', '', 'flashcut', '', '', '', 'whipR'];
/** Where each shot of the reel starts and ends, on the beats. */
export const reelTimes = (beats: number[], bpm: number, total: number): number[] => {
  const step = 60 / (bpm || 116), grid = beats.length > 8 ? beats.map((b) => b - beats[0]) : Array.from({ length: Math.ceil(total / step) + 8 }, (_, i) => i * step);
  // Very quick songs would make cuts too short to see.
  const every = step < 0.4 ? 2 : 1, g = grid.filter((_, i) => i % every === 0), cuts = [0];
  for (let i = 0, k = 0; cuts[cuts.length - 1] < total - 0.4 && i < g.length - 1; k++) { i = Math.min(g.length - 1, i + PATTERN[k % PATTERN.length]); if (g[i] > cuts[cuts.length - 1] + 0.3) cuts.push(g[i]); else break; }
  return cuts;
};
export const autoReel = async (assets: Asset[], music: Asset | null, seconds: number, on: (v: number) => void) => {
  const vis = assets.filter((a) => a.kind !== 'audio');
  if (!vis.length) throw new Error('Choose some videos or pictures first.');
  const scans: (Scan | null)[] = [];
  for (const [i, a] of vis.entries()) { scans.push(a.kind === 'video' ? await scan(a, (v) => on((i + v) / vis.length)) : null); on((i + 1) / vis.length); }
  const snd = music && get().sound[music.id], beats = snd?.beats ?? [], times = reelTimes(beats, snd?.bpm ?? 0, music ? Math.min(seconds, music.duration - (beats[0] ?? 0)) : seconds);
  const moments = bestMoments(scans, vis.map((a) => a.duration), 1.4), n = times.length - 1;
  // Best shots first and last, then keep neighbours from different clips.
  const pool = moments.slice(0, Math.max(n, 1)), order: Pick[] = [];
  while (order.length < n) { const last = order[order.length - 1]; let i = pool.findIndex((p) => p.asset !== last?.asset); if (i < 0) i = 0; const [p] = pool.splice(i, 1); order.push(p); if (!pool.length) pool.push(...moments.slice(0, n).map((m) => ({ ...m, at: m.at + 0.7 }))); }
  edit((p) => {
    const main = mainTrack(p);
    main.clips = order.map((m, i) => {
      const a = vis[m.asset], c = clipFromAsset(a), dur = times[i + 1] - times[i], join = JOINS[i % JOINS.length];
      c.fit = 'cover'; c.muted = !!music;
      if (isTimed(c)) { c.span = Math.min(dur, a.duration); c.in = clamp(m.at - c.span / 2, 0, a.duration - c.span); if (c.span < dur) c.speed = clamp(c.span / dur, 0.1, 1); retime(c); } else c.dur = dur;
      if (!isTimed(c) || (scans[m.asset]?.motion.reduce((q, v) => q + v, 0) ?? 0) === 0) c.kf.scale = i % 2 ? [{ t: 0, v: 1.12, e: 'linear' }, { t: dur, v: 1, e: 'linear' }] : [{ t: 0, v: 1, e: 'linear' }, { t: dur, v: 1.12, e: 'linear' }];
      if (i && join) c.trans = { id: join, dur: Math.min(0.4, dur * 0.7) };
      return c;
    });
    p.tracks = p.tracks.filter((t) => t.kind === 'main' || (t.kind === 'audio' && !music));
    if (music) { const m = clipFromAsset(music), end = times[n]; m.kind = 'audio'; m.in = beats[0] ?? 0; m.span = Math.min(end, music.duration - m.in); m.fadeOut = 0.8; retime(m); const t = newTrack('audio'); t.clips.push(m); p.tracks.push(t); }
    normalize(p);
  });
  return n;
};

// ---------- colour ----------

/** Levels and white balance worked out from a few pictures. */
export const colourFor = (px: ArrayLike<number>): Partial<Adjust> => {
  const ys: number[] = []; let r = 0, g = 0, b = 0, w = 0, sat = 0, n = 0;
  for (let i = 0; i + 3 < px.length; i += 4) {
    const R = px[i] / 255, G = px[i + 1] / 255, B = px[i + 2] / 255, y = R * 0.2126 + G * 0.7152 + B * 0.0722, s = Math.max(R, G, B) - Math.min(R, G, B);
    ys.push(y); sat += s; n++;
    // Greys and near-greys tell what colour the light was.
    if (y > 0.12 && y < 0.95) { const k = Math.max(0, 1 - s / Math.max(0.12, y * 0.6)) ** 2; r += R * k; g += G * k; b += B * k; w += k; }
  }
  if (!n) return {};
  ys.sort((a, c) => a - c);
  const q = (k: number) => ys[Math.min(ys.length - 1, Math.floor(ys.length * k))], lo = q(0.02), mid = q(0.5), hi = q(0.98), out: Partial<Adjust> = {}, round = (v: number, m: number) => Math.round(clamp(v, -m, m) * 100) / 100;
  const ex = Math.log2(0.45 / Math.max(0.06, mid)) * 0.42; // a night shot should stay a night shot
  out.exposure = round(Math.min(ex, Math.log2(1.08 / Math.max(0.2, hi)) * 0.9 + 0.12) / 1.6, 0.4);
  const spread = (hi - lo) * 2 ** (out.exposure * 1.6);
  out.contrast = round((0.86 - spread) * 0.7, 0.3);
  if (lo < 0.03 && mid < 0.3) out.shadows = round((0.3 - mid) * 0.9, 0.25);
  if (w > n * 0.02) {
    const m = (r + g + b) / 3;
    out.temp = round((-(r - b) / m / 0.46) * 0.75, 0.45);
    out.tint = round((-((r + b) / 2 - g) / m / 0.22) * 0.6, 0.3);
  }
  const s = sat / n; if (s > 0.02) out.saturation = round((0.24 - s) * 0.5, 0.15);
  return out;
};
/** Puts what a clip's own picture asks for on it, apart from the sliders (`Clip.auto`): all of it, or only the colours. */
export const autoColour = async (ids: string[], only: 'all' | 'color' = 'all') => {
  const p = get().project, found = new Map<string, Partial<Adjust>>();
  for (const id of ids) {
    const c = findClip(p, id)?.clip;
    if (!c?.assetId || (c.kind !== 'video' && c.kind !== 'image')) continue;
    const parts: number[] = [];
    for (const k of c.kind === 'image' ? [0.5] : [0.15, 0.5, 0.85]) {
      const b = await player.remote.call<ImageBitmap | null>('frame', [c.assetId, c.in + c.span * k, 72]);
      if (!b) continue;
      const cv = document.createElement('canvas'); cv.width = b.width; cv.height = b.height; const x = cv.getContext('2d', { willReadFrequently: true })!; x.drawImage(b, 0, 0); b.close();
      const d = x.getImageData(0, 0, cv.width, cv.height).data; for (let i = 0; i < d.length; i++) parts.push(d[i]);
    }
    if (parts.length) found.set(id, colourFor(parts));
  }
  if (found.size) edit((q) => { for (const [id, a] of found) { const c = findClip(q, id)?.clip; if (c) c.auto = { all: c.auto?.all, color: c.auto?.color, by: a, [only]: 1 }; } });
  return found.size;
};

// ---------- reframe ----------

/** A calm camera path: follows only real moves, then drops the keyframes that a straight line already covers. */
export const calmPath = (t: number[], v: number[], dead = 0.035): Key[] => {
  if (!t.length) return [];
  const sm = v.map((_, i) => { let s = 0, w = 0; for (let k = -2; k <= 2; k++) if (v[i + k] !== undefined) { const g = 3 - Math.abs(k); s += v[i + k] * g; w += g; } return s / w; });
  let hold = sm[0]; const path = sm.map((x) => { if (Math.abs(x - hold) > dead) hold += (x - hold) * 0.75; return hold; });
  const keep = new Set([0, t.length - 1]);
  const cut = (a: number, b: number) => { let m = 0, at = -1; for (let i = a + 1; i < b; i++) { const e = Math.abs(path[i] - (path[a] + ((path[b] - path[a]) * (t[i] - t[a])) / (t[b] - t[a]))); if (e > m) { m = e; at = i; } } if (m > 0.008) { keep.add(at); cut(a, at); cut(at, b); } };
  if (t.length > 2) cut(0, t.length - 1);
  const ks = [...keep].sort((a, b) => a - b).map((i): Key => ({ t: t[i], v: Math.round(path[i] * 1e4) / 1e4, e: 'linear' }));
  return ks.every((k) => Math.abs(k.v - ks[0].v) < 0.004) ? [ks[0]] : ks;
};
/** Keyframes that keep the person in the middle of a frame of another shape. */
export const reframeClip = (c: Clip, a: Asset, s: Scan, W: number, H: number) => {
  c.fit = 'cover'; c.scale = 1; delete c.kf.scale; delete c.kf.x; delete c.kf.y; c.x = c.y = 0;
  const [w, h] = fitted(c, a.width, a.height, W, H), ox = Math.max(0, (w / W - 1) / 2), oy = Math.max(0, (h / H - 1) / 2);
  const seen = s.t.map((_, i) => i).filter((i) => s.people[i] > 0.015);
  if (!seen.length) return false;
  const near = (src: number, of: number[]) => { let k = 0; while (k < seen.length - 1 && s.t[seen[k + 1]] <= src) k++; const i = seen[k], j = seen[Math.min(seen.length - 1, k + 1)], u = j === i ? 0 : clamp((src - s.t[i]) / (s.t[j] - s.t[i]), 0, 1); return of[i] + (of[j] - of[i]) * u; };
  const n = Math.max(2, Math.ceil(c.dur / 0.4) + 1), t = Array.from({ length: n }, (_, i) => (i * c.dur) / (n - 1));
  const run = (prop: 'x' | 'y', room: number, size: number, of: number[]) => {
    if (room < 0.004) return;
    const ks = calmPath(t, t.map((q) => clamp((c[prop === 'x' ? 'flipH' : 'flipV'] ? 1 : -1) * (near(sourceTime(c, c.start + q), of) - 0.5) * size, -room, room)));
    if (ks.length === 1) c[prop] = ks[0].v; else c.kf[prop] = ks;
  };
  run('x', ox, w / W, s.cx); run('y', oy, h / H, s.cy.map((v) => v - 0.06)); // a little room above the head
  return true;
};
export const autoReframe = async (ratio: string, on: (v: number) => void) => {
  const p = get().project, r = RATIOS.find((x) => x.id === ratio)!, cs = mainTrack(p).clips.filter((c) => c.assetId), scans = new Map<string, Scan>();
  const as = [...new Set(cs.map((c) => c.assetId!))].map((id) => p.assets.find((a) => a.id === id)).filter((a): a is Asset => !!a);
  for (const [i, a] of as.entries()) { scans.set(a.id, await scan(a, (v) => on((i + v) / as.length))); on((i + 1) / as.length); }
  let n = 0;
  edit((q) => { q.width = r.w; q.height = r.h; for (const c of mainTrack(q).clips) { const a = as.find((x) => x.id === c.assetId), s = scans.get(c.assetId ?? ''); if (a && s) { if (reframeClip(c, a, s, r.w, r.h)) n++; } } });
  return n;
};
