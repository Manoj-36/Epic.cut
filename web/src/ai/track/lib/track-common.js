// Shared helpers. A frame is { data: RGBA bytes, width, height } such as ImageData.
/** Cuts a turned square (centre cx,cy, side size, angle in radians) out of a frame into a side x side float image. */
export function crop(f, cx, cy, size, angle, side, out, { chw = false, bgr = false, scale = 1 / 255, mean = null, std = null, pad = 0 } = {}) {
  const { data: d, width: W, height: H } = f, c = Math.cos(angle) * size / side, s = Math.sin(angle) * size / side, n = side * side, h = side / 2 - 0.5;
  const v = [0, 0, 0], ch = bgr ? [2, 1, 0] : [0, 1, 2];
  for (let y = 0, o = 0; y < side; y++) for (let x = 0; x < side; x++, o++) {
    const sx = cx + (x - h) * c - (y - h) * s - 0.5, sy = cy + (x - h) * s + (y - h) * c - 0.5, x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
    if (x0 >= 0 && y0 >= 0 && x0 + 1 < W && y0 + 1 < H) {
      const p = (y0 * W + x0) * 4, q = p + W * 4, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), e = (1 - fx) * fy, g = fx * fy;
      for (let k = 0; k < 3; k++) v[k] = d[p + k] * a + d[p + 4 + k] * b + d[q + k] * e + d[q + 4 + k] * g;
    } else v[0] = v[1] = v[2] = pad;
    for (let k = 0; k < 3; k++) { let z = v[ch[k]] * scale; if (mean) z = (z - mean[k]) / std[k]; out[chw ? k * n + o : o * 3 + k] = z; }
  }
  return out;
}
/** Brightens a dark cut-out so that faces and bodies in low light, and darker skin in particular, are found as reliably. white = the value of full white. */
export function brighten(a, white = 1) {
  let m = 0, n = 0; for (let i = 0; i < a.length; i += 7) if (a[i] > 0) { m += a[i]; n++; } m /= (n || 1) * white; if (m > 0.3 || !n) return a;
  const g = Math.min(10, 0.42 / m); for (let i = 0; i < a.length; i++) a[i] = Math.min(white, a[i] * g); return a;
}
/** Point inside such a cut-out (0..side) back to frame pixels. */
export function uncrop(px, py, r, side) {
  const u = (px / side - 0.5) * r.size, v = (py / side - 0.5) * r.size, c = Math.cos(r.angle), s = Math.sin(r.angle);
  return [r.cx + u * c - v * s, r.cy + u * s + v * c];
}
export const sigmoid = x => 1 / (1 + Math.exp(-x));
export const iou = (a, b) => { const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); if (w <= 0 || h <= 0) return 0; const i = w * h; return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i); };
export const nms = (l, t = 0.3) => { l.sort((a, b) => b.score - a.score); const k = []; for (const x of l) if (k.every(y => iou(x.box, y.box) < t)) k.push(x); return k; };

/** Live smoothing (One Euro filter): steady when still, quick when moving. Values are measured against `size`, the face or body size in pixels. */
export class LiveSmoother {
  constructor({ minCutoff = 1.5, beta = 200, dCutoff = 1 } = {}) { Object.assign(this, { minCutoff, beta, dCutoff }); this.x = null; }
  reset() { this.x = null; }
  next(p, size, dt = 1 / 30) {
    if (!this.x || this.x.length !== p.length) { this.x = Float32Array.from(p); this.d = new Float32Array(p.length); return Float32Array.from(p); }
    const al = c => { const r = 2 * Math.PI * c * dt; return r / (r + 1); }, ad = al(this.dCutoff);
    for (let i = 0; i < p.length; i++) { const v = (p[i] - this.x[i]) / (size * dt); this.d[i] += ad * (v - this.d[i]); this.x[i] += al(this.minCutoff + this.beta * Math.abs(this.d[i])) * (p[i] - this.x[i]); }
    return Float32Array.from(this.x);
  }
}
/**
 * Smoothing for a clip that is already tracked: looks at frames before and after, so nothing lags behind.
 * track: array of { points: Float32Array, size } or null for frames where it was lost. Short gaps (up to maxGap frames) are filled in.
 * strength: higher is steadier. Real, quick moves are recognised (against `noise`, a share of the face or body size) and kept sharp.
 */
export function smoothTrack(track, { strength = 200, maxGap = 8, noise = 0.006 } = {}) {
  const n = track.length, t = track.slice(), out = new Array(n).fill(null);
  for (let i = 1; i < n; i++) if (!t[i] && t[i - 1]) {                 // fill gaps in a straight line
    let j = i; while (j < n && !t[j]) j++; if (j === n || j - i > maxGap) { i = j; continue; }
    const a = t[i - 1], b = t[j]; for (let k = i; k < j; k++) { const w = (k - i + 1) / (j - i + 1); t[k] = { ...a, size: a.size + (b.size - a.size) * w, points: a.points.map((v, q) => v + (b.points[q] - v) * w), filled: true }; } i = j;
  }
  for (let s = 0; s < n;) {                                           // each unbroken stretch on its own
    if (!t[s]) { s++; continue; } let e = s; while (e < n && t[e] && t[e].points.length === t[s].points.length) e++;
    const m = e - s, L = t[s].points.length; for (let i = s; i < e; i++) out[i] = { ...t[i], points: Float32Array.from(t[i].points) };
    if (m >= 5) { const y = new Float64Array(m), lam = new Float64Array(m), x = new Float64Array(m), tol = noise * t[s + (m >> 1)].size;
      for (let q = 0; q < L; q++) { for (let i = 0; i < m; i++) { y[i] = t[s + i].points[q]; lam[i] = strength; }
        solve(y, lam, x); for (let pass = 0; pass < 2; pass++) {       // where the smooth line misses the points for several frames in a row, the move is real: loosen there
          for (let i = 0; i < m; i++) { let d = 0, w = 0; for (let k = -3; k <= 3; k++) { const j = i + k; if (j < 0 || j >= m) continue; const g = 4 - Math.abs(k); d += g * (y[j] - x[j]); w += g; } const z = Math.abs(d / w) / (tol * 0.5); lam[i] = Math.max(0.3, lam[i] / (1 + z * z * z * z)); }
          solve(y, lam, x); }
        for (let i = 0; i < m; i++) out[s + i].points[q] = x[i]; } }
    s = e;
  }
  return out;
}
/** Least squares: stay near y while keeping changes of speed small, with weight lam per frame. */
function solve(y, lam, x) {
  const n = y.length, a = new Float64Array(n).fill(1), b = new Float64Array(n), c = new Float64Array(n);     // symmetric, five diagonals
  for (let i = 1; i < n - 1; i++) { const l = lam[i]; a[i - 1] += l; a[i] += 4 * l; a[i + 1] += l; b[i - 1] -= 2 * l; b[i] -= 2 * l; c[i - 1] += l; }
  for (let i = 0; i < n; i++) { let d = a[i]; if (i > 0) d -= b[i - 1] * b[i - 1] * a[i - 1]; if (i > 1) d -= c[i - 2] * c[i - 2] * a[i - 2]; a[i] = d; if (i + 1 < n) b[i] = (b[i] - (i > 0 ? c[i - 1] * b[i - 1] * a[i - 1] : 0)) / d; if (i + 2 < n) c[i] /= d; }
  for (let i = 0; i < n; i++) x[i] = y[i] - (i > 0 ? b[i - 1] * x[i - 1] : 0) - (i > 1 ? c[i - 2] * x[i - 2] : 0);
  for (let i = 0; i < n; i++) x[i] /= a[i];
  for (let i = n - 1; i >= 0; i--) x[i] -= (i + 1 < n ? b[i] * x[i + 1] : 0) + (i + 2 < n ? c[i] * x[i + 2] : 0);
}
