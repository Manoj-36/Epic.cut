// Studies a finished video on the device and describes how it was cut: where the shots change,
// what kind of transition joins them, how the camera moves, the colour grade, flashes and beats.
// It is plain image analysis written for this app; no cloud service and no outside model.
import type { Media } from './media.ts';
import { FrameSource } from './media.ts';
import { Peaks } from './analyze.ts';
import { AudioSampleSink } from 'mediabunny';
import type { Study, StudyShot } from '../core/template.ts';

const W = 48, H = 48, N = W * H;
interface Feat { t: number; g: Uint8Array; hist: Float32Array; mean: [number, number, number]; luma: number; sharp: number; sd: number; sat: number }

const feat = (d: Uint8ClampedArray, t: number): Feat => {
  const g = new Uint8Array(N), hist = new Float32Array(48);
  let r = 0, gr = 0, b = 0, l = 0, l2 = 0, sat = 0, sharp = 0;
  for (let i = 0; i < N; i++) {
    const R = d[i * 4], G = d[i * 4 + 1], B = d[i * 4 + 2], y = (R * 54 + G * 183 + B * 19) >> 8;
    g[i] = y; r += R; gr += G; b += B; l += y; l2 += y * y;
    sat += Math.max(R, G, B) - Math.min(R, G, B);
    hist[R >> 4]++; hist[16 + (G >> 4)]++; hist[32 + (B >> 4)]++;
  }
  for (let y = 1; y < H; y++) for (let x = 1; x < W; x++) { const i = y * W + x; sharp += Math.abs(g[i] - g[i - 1]) + Math.abs(g[i] - g[i - W]); }
  const m = l / N;
  return { t, g, hist: hist.map((v) => v / N), mean: [r / N, gr / N, b / N], luma: m, sharp: sharp / N, sd: Math.sqrt(Math.max(0, l2 / N - m * m)), sat: sat / N };
};
const histDiff = (a: Feat, b: Feat) => { let s = 0; for (let i = 0; i < 48; i++) s += Math.abs(a.hist[i] - b.hist[i]); return s / 6; };
const pixDiff = (a: Feat, b: Feat) => { let s = 0; for (let i = 0; i < N; i++) s += Math.abs(a.g[i] - b.g[i]); return s / N / 255; };

/** Best shift and zoom taking frame a to frame b. dx, dy as a fraction of the frame per step. */
const motion = (a: Feat, b: Feat) => {
  let best = Infinity, bx = 0, by = 0, bz = 1;
  const cost = (dx: number, dy: number, z: number) => {
    let s = 0, n = 0;
    for (let y = 3; y < H - 3; y += 2) for (let x = 3; x < W - 3; x += 2) {
      const X = Math.round((x - 23.5) / z + 23.5 - dx), Y = Math.round((y - 23.5) / z + 23.5 - dy);
      if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      s += Math.abs(b.g[y * W + x] - a.g[Y * W + X]); n++;
    }
    return n > 120 ? s / n : 1e9;
  };
  const base = cost(0, 0, 1);
  for (const z of [0.88, 0.94, 1, 1.06, 1.12]) for (let dy = -10; dy <= 10; dy += 2) for (let dx = -10; dx <= 10; dx += 2) { const c = cost(dx, dy, z) + (Math.abs(dx) + Math.abs(dy)) * 0.02 + Math.abs(z - 1) * 1.5; if (c < best) { best = c; bx = dx; by = dy; bz = z; } }
  for (let dy = by - 1; dy <= by + 1; dy++) for (let dx = bx - 1; dx <= bx + 1; dx++) { const c = cost(dx, dy, bz) + (Math.abs(dx) + Math.abs(dy)) * 0.02 + Math.abs(bz - 1) * 1.5; if (c < best) { best = c; bx = dx; by = dy; } }
  return { dx: bx / W, dy: by / H, z: bz, gain: base - best, cost: best };
};

/** What joins two shots, from the frames around the change. */
const classify = (f: Feat[], a: number, b: number): { id: string; dur: number } => {
  const dur = Math.max(0, f[b].t - f[a].t);
  const inside = f.slice(a, b + 1);
  if (b - a <= 1) return { id: '', dur: 0 };
  const lum = inside.map((x) => x.luma), ends = Math.min(f[a].luma, f[b].luma), top = Math.max(f[a].luma, f[b].luma);
  const lo = Math.min(...lum), hi = Math.max(...lum);
  if (lo < 14 && lo < ends * 0.45) return { id: 'black', dur };
  if (hi > 225 && hi > top + 35) return { id: 'white', dur };
  if (hi > top + 38) return { id: 'flare', dur };
  // Movement through the change: whips and slides keep a steady direction.
  let dx = 0, dy = 0, z = 0, n = 0;
  for (let i = a + 1; i <= b; i++) { const m = motion(f[i - 1], f[i]); if (m.gain > 1.5) { dx += m.dx; dy += m.dy; z += m.z - 1; n++; } }
  const soft = Math.min(...inside.map((x) => x.sharp)) < Math.min(f[a].sharp, f[b].sharp) * 0.62;
  if (n) { dx /= n; dy /= n; z /= n; }
  if (n >= (b - a) * 0.4) {
    if (Math.abs(z) > 0.05) return { id: z > 0 ? 'zoomin' : 'zoomout', dur };
    if (Math.abs(dx) > 0.045 && Math.abs(dx) > Math.abs(dy)) return { id: soft ? 'whipL' : dx < 0 ? 'slideL' : 'slideR', dur };
    if (Math.abs(dy) > 0.045) return { id: soft ? 'whipU' : dy < 0 ? 'slideU' : 'slideD', dur };
  }
  // A mix lands between its two ends at the middle; a wipe replaces the picture area by area.
  const A = f[a].g, B = f[b].g, M = f[(a + b) >> 1].g;
  let mixErr = 0, sideErr = 0, cnt = 0;
  for (let i = 0; i < N; i++) { const d = Math.abs(A[i] - B[i]); if (d < 24) continue; cnt++; mixErr += Math.abs(M[i] - (A[i] + B[i]) / 2) / d; sideErr += Math.min(Math.abs(M[i] - A[i]), Math.abs(M[i] - B[i])) / d; }
  if (cnt > 100) { if (sideErr / cnt < 0.13 && mixErr / cnt > 0.36) return { id: 'wipe', dur }; if (soft) return { id: 'blurmix', dur }; return { id: 'mix', dur }; }
  return { id: soft ? 'blurmix' : 'mix', dur };
};

/** Finds shot changes in a list of frame features. Exported for the tests. */
export const findShots = (f: Feat[]): { at: number; id: string; dur: number }[] => {
  const n = f.length, d: number[] = [0];
  for (let i = 1; i < n; i++) d.push(0.55 * histDiff(f[i - 1], f[i]) + 1.6 * pixDiff(f[i - 1], f[i]));
  const out: { a: number; b: number }[] = [];
  const med = (i: number) => { const w = d.slice(Math.max(1, i - 12), i).concat(d.slice(i + 1, i + 13)).sort((x, y) => x - y); return w[w.length >> 1] ?? 0; };
  for (let i = 1; i < n; i++) if (d[i] > 0.16 && d[i] > med(i) * 3.2 && d[i] >= (d[i - 1] ?? 0) && d[i] >= (d[i + 1] ?? 0)) {
    const back = f[Math.max(0, i - 3)], fwd = f[Math.min(n - 1, i + 3)];
    // A flash returns to the same picture; a cut does not.
    if (0.55 * histDiff(back, fwd) + 1.6 * pixDiff(back, fwd) > 0.13) out.push({ a: i - 1, b: i });
  }
  // Gradual changes: the picture keeps changing for several frames and ends up somewhere new.
  for (let i = 1; i < n; i++) {
    const base = Math.max(0.018, med(i) * 1.6);
    if (d[i] < base) continue;
    let j = i, gap = 0;
    while (j + 1 < n && (d[j + 1] >= base || gap < 1)) { gap = d[j + 1] >= base ? 0 : gap + 1; j++; if (f[j].t - f[i].t > 1.6) break; }
    j -= gap;
    const a = i - 1, len = f[j].t - f[a].t;
    if (len > 0.12 && len < 1.6) {
      const far = 0.55 * histDiff(f[a], f[j]) + 1.6 * pixDiff(f[a], f[j]);
      let sum = 0; for (let q = i; q <= j; q++) sum += d[q];
      if (far > 0.2 && far > Math.max(...d.slice(i, j + 1)) * 1.25 && sum > 0.24) out.push({ a, b: j });
    }
    i = Math.max(i, j);
  }
  out.sort((x, y) => x.a - y.a);
  // A sharp cut inside a gradual change belongs to it.
  const merged: { a: number; b: number }[] = [];
  for (const c of out) { const l = merged[merged.length - 1]; if (l && c.a <= l.b + 1) { l.a = Math.min(l.a, c.a); l.b = Math.max(l.b, c.b); } else merged.push({ ...c }); }
  return merged.map(({ a, b }) => { const c = classify(f, a, b); return { at: (f[a].t + f[b].t) / 2, id: c.id, dur: c.dur }; });
};
export { feat };
export type { Feat };

export const studyVideo = async (m: Media, progress: (v: number) => void, cancelled: () => boolean): Promise<Study> => {
  if (!m.packets) throw new Error('Choose a video to study.');
  const dur = Math.min(m.info.duration, 180), step = 1 / Math.min(30, Math.max(12, m.info.fps || 30));
  const src = new FrameSource(m, 2), cv = new OffscreenCanvas(W, H), x = cv.getContext('2d', { willReadFrequently: true })!;
  x.imageSmoothingQuality = 'medium';
  const f: Feat[] = [];
  try {
    let last = '';
    for (let t = 0; t < dur; t += step) {
      if (cancelled()) throw new Error('cancelled');
      await src.exact(t);
      const b = src.best(t);
      if (!b || b.key === last) continue;
      last = b.key;
      x.save(); x.translate(W / 2, H / 2); x.rotate((m.info.rotation * Math.PI) / 180); x.drawImage(b.img, -W / 2, -H / 2, W, H); x.restore();
      f.push(feat(x.getImageData(0, 0, W, H).data, t));
      if (f.length % 15 === 0) { progress((t / dur) * 0.85); await new Promise((r) => setTimeout(r)); }
    }
  } finally { src.close(); }
  if (f.length < 4) throw new Error('This video is too short to study.');
  const cuts = findShots(f);
  const edges = [0, ...cuts.map((c) => c.at), dur];
  const shots: StudyShot[] = [];
  for (let s = 0; s + 1 < edges.length; s++) {
    const a = edges[s] + (s ? cuts[s - 1].dur / 2 : 0), b = edges[s + 1] - (s < cuts.length ? cuts[s].dur / 2 : 0);
    const fs = f.filter((q) => q.t >= a && q.t <= b);
    let dx = 0, dy = 0, z = 1, shake = 0, moves = 0, still = 0, px = 0;
    const hop = Math.max(1, Math.round(fs.length / 12));
    for (let i = hop; i < fs.length; i += hop) {
      const q = motion(fs[i - hop], fs[i]);
      if (pixDiff(fs[i - hop], fs[i]) < 0.004) still++;
      moves++;
      if (q.gain > 0.8) { dx += q.dx; dy += q.dy; z *= q.z; if (Math.sign(q.dx) !== Math.sign(px) && Math.abs(q.dx) > 0.02) shake++; px = q.dx; }
    }
    // Brief bright frames that fall back again are flashes laid over the shot.
    let flashes = 0;
    for (let i = 2; i < fs.length - 2; i++) if (fs[i].luma > fs[i - 2].luma + 40 && fs[i].luma > fs[i + 2].luma + 40) { flashes++; i += 2; }
    const avg = (k: (q: Feat) => number) => fs.reduce((v, q) => v + k(q), 0) / Math.max(1, fs.length);
    shots.push({
      dur: edges[s + 1] - edges[s], trans: s ? cuts[s - 1].id : '', transDur: s ? cuts[s - 1].dur : 0,
      zoom: z, dx, dy, shaky: moves > 4 && shake / moves > 0.45, still: moves > 2 && still / moves > 0.8, flashes,
      luma: avg((q) => q.luma) / 255, contrast: avg((q) => q.sd) / 255, sat: avg((q) => q.sat) / 255, warm: avg((q) => q.mean[0] - q.mean[2]) / 255, tint: avg((q) => (q.mean[0] + q.mean[2]) / 2 - q.mean[1]) / 255,
    });
  }
  let bpm = 0, beats: number[] = [];
  if (m.audio && (await m.audio.canDecode().catch(() => false))) {
    const pk = new Peaks(await m.audio.getSampleRate());
    for await (const s of new AudioSampleSink(m.audio).samples(0, dur)) {
      const l = new Float32Array(s.numberOfFrames); s.copyTo(l, { planeIndex: 0, format: 'f32-planar' }); s.close(); pk.push(l, l);
    }
    ({ bpm, beats } = pk.beats());
  }
  progress(1);
  return { duration: dur, width: m.info.width, height: m.info.height, shots, bpm, beats };
};
