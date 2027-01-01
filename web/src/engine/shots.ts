// Works out how a finished video was edited, from small copies of its frames: cuts, transitions, camera
// moves, flashes, speed changes, words laid over the picture, bars and the colour grade.
// Plain image analysis written for this app. No browser APIs, so the tests run it in Node.
import { FILTERS, SPEED_CURVES, type Look, lookOf } from '../core/catalog.ts';
import { ZERO_ADJUST, curveSpeed } from '../core/model.ts';

export const S = 48; // side of the small square copy of each frame
export const D = 128; // side of the grey detail copy, taken a few times a second
const N = S * S;
export interface Feat { t: number; g: Uint8Array; hist: Float32Array; rgb: Uint8Array; luma: number; sd: number; gx: number; gy: number; flat: number; black: number; white: number }
export interface Detail { t: number; g: Uint8Array }
export interface Cut { at: number; id: string; dur: number; a: number; b: number; lead?: number; anim?: string; err?: number } // a, b: last frame before and first frame after; lead: the frame at which a shot that starts from black has fully arrived; anim: how it came in

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const median = (v: number[]) => { if (!v.length) return 0; const w = [...v].sort((a, b) => a - b); return w[w.length >> 1]; };

/** Numbers kept for one frame. `d` is RGBA, S by S. */
export const feat = (d: ArrayLike<number>, t: number): Feat => {
  const g = new Uint8Array(N), hist = new Float32Array(48), rgb = new Uint8Array(16 * 16 * 3);
  let l = 0, l2 = 0, gx = 0, gy = 0, flat = 0, black = 0, white = 0;
  for (let i = 0; i < N; i++) {
    const R = d[i * 4], G = d[i * 4 + 1], B = d[i * 4 + 2], y = R * 0.2126 + G * 0.7152 + B * 0.0722;
    g[i] = y + 0.5; l += y; l2 += y * y; if (y < 24) black++; else if (y > 222) white++;
    hist[R >> 4]++; hist[16 + (G >> 4)]++; hist[32 + (B >> 4)]++;
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) for (let c = 0; c < 3; c++) {
    let s = 0;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) s += d[((y * 3 + j) * S + x * 3 + i) * 4 + c];
    rgb[(y * 16 + x) * 3 + c] = s / 9;
  }
  for (let y = 1; y < S; y++) for (let x = 1; x < S; x++) { const i = y * S + x, a = Math.abs(g[i] - g[i - 1]), b = Math.abs(g[i] - g[i - S]); gx += a; gy += b; if (a < 1.5) flat++; if (b < 1.5) flat++; }
  const m = l / N;
  for (let i = 0; i < 48; i++) hist[i] /= N;
  return { t, g, hist, rgb, luma: m, sd: Math.sqrt(Math.max(0, l2 / N - m * m)), gx: gx / N, gy: gy / N, flat: flat / N / 2, black: black / N, white: white / N };
};

const histDiff = (a: Feat, b: Feat) => {
  // Compared as running totals, so a small change of light is a small difference.
  let s = 0;
  for (let c = 0; c < 3; c++) { let p = 0; for (let i = 0; i < 16; i++) { const k = c * 16 + i; p += a.hist[k] - b.hist[k]; s += Math.abs(p); } }
  return s / 24;
};
const pixDiff = (a: Feat, b: Feat) => { let s = 0; for (let i = 0; i < 768; i++) s += Math.abs(a.rgb[i] - b.rgb[i]); return s / 768 / 255; };
/** Share of the picture that changed. Words appearing over a shot change little of it. */
const spread = (a: Feat, b: Feat) => { let n = 0; for (let i = 0; i < 768; i += 3) if (Math.abs(a.rgb[i] - b.rgb[i]) + Math.abs(a.rgb[i + 1] - b.rgb[i + 1]) + Math.abs(a.rgb[i + 2] - b.rgb[i + 2]) > 14) n++; return n / 256; };
/** 0 for the same shapes, about 1 for unrelated pictures, whatever their brightness. */
const shapeDiff = (a: Feat, b: Feat) => { let s = 0; for (let i = 0; i < N; i++) s += (a.g[i] - a.luma) * (b.g[i] - b.luma); return 1 - (s / N + 25) / (a.sd * b.sd + 25); };
/** How different two frames are; about 0.03 for neighbours in a moving shot, 0.3 and up for unrelated shots. */
export const dist = (a: Feat, b: Feat) => 0.5 * histDiff(a, b) + 0.9 * pixDiff(a, b) + 0.3 * shapeDiff(a, b);

export interface Move { x: number; y: number; z: number; r: number; err: number; base: number }
const at = (g: ArrayLike<number>, x: number, y: number) => { const X = x < 0 ? 0 : x > S - 1.001 ? S - 1.001 : x, Y = y < 0 ? 0 : y > S - 1.001 ? S - 1.001 : y, i = X | 0, j = Y | 0, u = X - i, v = Y - j, k = j * S + i; return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + S] * (1 - u) + g[k + S + 1] * u) * v; };
const soften = (g: ArrayLike<number>) => { const o = new Float32Array(N), q = new Float32Array(N); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; q[i] = (g[x ? i - 1 : i] + 2 * g[i] + g[x < S - 1 ? i + 1 : i]) / 4; } for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; o[i] = (q[y ? i - S : i] + 2 * q[i] + q[y < S - 1 ? i + S : i]) / 4; } return o; };
// Only recent frames keep their softened copy, so a long video stays small in memory.
const softOf = new Map<Feat, Float32Array>();
const soft = (f: Feat) => { let s = softOf.get(f); if (!s) { if (softOf.size > 90) softOf.delete(softOf.keys().next().value as Feat); softOf.set(f, (s = soften(soften(f.g)))); } return s; };


/** Camera move that turns frame a into frame b: shift (fraction of the frame), zoom, turn (radians). `asp` is width over height. */
export const align = (a: Feat, b: Feat, asp = 1, wide = false): Move => {
  const A = soft(a), B = soft(b), c = (S - 1) / 2;
  const p = [0, 0, 0, 0, b.luma - a.luma]; // x, y, shrink, turn, light
  const cost = (q: number[]) => { let s = 0, n = 0; for (let y = 2; y < S - 2; y += 2) for (let x = 2; x < S - 2; x += 2) { const X = x + q[0] + q[2] * (x - c) - (q[3] * (y - c)) / asp, Y = y + q[1] + q[2] * (y - c) + q[3] * (x - c) * asp; if (X < 0 || Y < 0 || X > S - 1 || Y > S - 1) continue; s += Math.min(60, Math.abs(B[y * S + x] - at(A, X, Y) - q[4])); n++; } return n > 90 ? s / n : 99; };
  const base = cost(p);
  if (wide) {
    let best = base * 0.92, bx = 0, by = 0, bz = 0;
    for (const z of [0, -0.12, 0.14]) for (let dy = -15; dy <= 15; dy += 3) for (let dx = -15; dx <= 15; dx += 3) { const v = cost([dx, dy, z, 0, p[4]]) + (Math.abs(dx) + Math.abs(dy)) * 0.03; if (v < best) { best = v; bx = dx; by = dy; bz = z; } }
    p[0] = bx; p[1] = by; p[2] = bz;
  }
  const M = new Float64Array(25), V = new Float64Array(5), J = new Float64Array(5);
  for (let it = 0; it < 8; it++) {
    M.fill(0); V.fill(0);
    for (let y = 1; y < S - 1; y += 1) for (let x = 1 + (y & 1); x < S - 1; x += 2) {
      const u = x - c, v = y - c, X = x + p[0] + p[2] * u - (p[3] * v) / asp, Y = y + p[1] + p[2] * v + p[3] * u * asp;
      if (X < 1 || Y < 1 || X > S - 2 || Y > S - 2) continue;
      const e = B[y * S + x] - at(A, X, Y) - p[4], w = 1 / Math.max(6, Math.abs(e));
      const gx = (at(A, X + 1, Y) - at(A, X - 1, Y)) / 2, gy = (at(A, X, Y + 1) - at(A, X, Y - 1)) / 2;
      J[0] = gx; J[1] = gy; J[2] = gx * u + gy * v; J[3] = (-gx * v) / asp + gy * u * asp; J[4] = 1;
      for (let i = 0; i < 5; i++) { V[i] += w * J[i] * e; for (let j = 0; j <= i; j++) M[i * 5 + j] += w * J[i] * J[j]; }
    }
    M[0] += 1; M[6] += 1; M[12] += 400; M[18] += 400; M[24] += 0.1;
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) M[i * 5 + j] = M[j * 5 + i];
    const d = solve(M, V);
    if (!d) break;
    for (let i = 0; i < 5; i++) p[i] += d[i];
    if (Math.abs(p[0]) > 24 || Math.abs(p[1]) > 24 || Math.abs(p[2]) > 0.6 || Math.abs(p[3]) > 1) { p[0] = p[1] = p[2] = p[3] = 0; break; }
    if (Math.abs(d[0]) + Math.abs(d[1]) + 24 * (Math.abs(d[2]) + Math.abs(d[3])) < 0.03) break;
  }
  const err = cost(p);
  if (err > base) return { x: 0, y: 0, z: 1, r: 0, err: base, base };
  return { x: -p[0] / S, y: -p[1] / S, z: 1 / (1 + p[2]), r: -p[3], err, base };
};
const solve = (M: Float64Array, V: Float64Array) => {
  const n = 5, a = Array.from({ length: n }, (_, i) => [...M.subarray(i * n, i * n + n), V[i]]);
  for (let i = 0; i < n; i++) {
    let k = i; for (let j = i + 1; j < n; j++) if (Math.abs(a[j][i]) > Math.abs(a[k][i])) k = j;
    if (Math.abs(a[k][i]) < 1e-9) return null;
    [a[i], a[k]] = [a[k], a[i]];
    for (let j = 0; j < n; j++) if (j !== i) { const q = a[j][i] / a[i][i]; for (let x = i; x <= n; x++) a[j][x] -= q * a[i][x]; }
  }
  return a.map((r, i) => r[n] / r[i]);
};

// ---------- what joins two shots ----------

/** Order in which each part of the picture changes over, for the wipes that can be told apart. */
const FIELDS: [string, (x: number, y: number, asp: number) => number][] = [
  ['wipe', (x) => -x], ['wipeR', (x) => x], ['wipeU', (_x, y) => -y], ['wipeD', (_x, y) => y],
  ['diag', (x, y) => -x - y], ['iris', (x, y, k) => Math.hypot(x * k, y)], ['irisclose', (x, y, k) => -Math.hypot(x * k, y)],
  ['clock', (x, y, k) => (Math.atan2(x * k, -y) / 6.2832 + 1) % 1], ['doors', (x) => Math.abs(x)], ['fan', (x, y, k) => Math.abs(Math.atan2(x * k, 0.5 - y))],
];
const corr = (a: number[], b: number[]) => { const n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n; let u = 0, p = 0, q = 0; for (let i = 0; i < n; i++) { u += (a[i] - ma) * (b[i] - mb); p += (a[i] - ma) ** 2; q += (b[i] - mb) ** 2; } return u / Math.sqrt(p * q + 1e-9); };

/** Names the transition between frames a (last clean one before) and b (first clean one after). */
export interface Fit { id: string; err: number } // err: 0 for a perfect match with the named transition, 0.5 for a guess
export const classify = (f: Feat[], a: number, b: number, asp = 1, dbg?: Record<string, unknown>, quick = false): Fit => {
  const is = (id: string, err: number): Fit => ({ id, err });
  const A = f[a], B = f[b], n = b - a;
  if (n <= 1) return is('', 0);
  const mid = f.slice(a + 1, b), lum = mid.map((q) => q.luma), hi = Math.max(...lum);
  const light = Math.max(A.luma, B.luma);
  if (Math.max(...mid.map((q) => q.black)) > 0.78 && Math.max(A.black, B.black) < 0.6) return is('black', 0.05);
  if (n >= 5 && Math.max(...mid.slice(1, -1).map((q) => q.white)) > 0.78 && Math.max(A.white, B.white) < 0.6) return is('white', 0.05);
  const bright = mid[lum.indexOf(hi)], glare = hi > light + 18 && (bright.sd < 0.5 * Math.max(A.sd, B.sd) || hi > 225);
  if (glare && bright.sd < 22 && hi > 190) return n >= 5 && Math.abs(lum.indexOf(hi) / Math.max(1, mid.length - 1) - 0.5) < 0.3 ? is('white', 0.1) : is('flashcut', 0.1);

  // Per-pixel story: how far along from A to B is each place in each frame?
  const pts: number[] = [], AB = new Float32Array(N);
  for (let i = 0; i < N; i++) { AB[i] = B.g[i] - A.g[i]; if (Math.abs(AB[i]) > 26) pts.push(i); }
  const picks = mid.length <= (quick ? 6 : 12) ? mid : Array.from({ length: quick ? 6 : 12 }, (_, i, m = quick ? 5 : 11) => mid[Math.round((i * (mid.length - 1)) / m)]);
  let mixE = 0, sideE = 0, cnt = 0;
  const prog: number[] = [];
  if (pts.length > 60) for (const F of picks) {
    let s = 0, w = 0;
    for (const i of pts) { s += (F.g[i] - A.g[i]) * AB[i]; w += AB[i] * AB[i]; }
    const k = clamp(s / w, 0, 1); prog.push(k);
    if (k < 0.12 || k > 0.88) continue;
    for (const i of pts) { const q = (F.g[i] - A.g[i]) / AB[i]; mixE += Math.min(1, Math.abs(q - k)); sideE += Math.min(1, Math.min(Math.abs(q), Math.abs(q - 1))); cnt++; }
  }
  if (cnt) { mixE /= cnt; sideE /= cnt; } else mixE = sideE = 1;

  // Sharpness by direction: whips smear one way, zooms and spins smear both.
  const mn = (k: (q: Feat) => number) => { const v = mid.map(k).sort((p, q) => p - q); return v[Math.min(v.length - 1, Math.floor(v.length * 0.2))]; };
  const sx = mn((q) => q.gx) / (Math.min(A.gx, B.gx) + 0.6), sy = mn((q) => q.gy) / (Math.min(A.gy, B.gy) + 0.6);
  const flat = Math.max(...mid.map((q) => q.flat)) - Math.max(A.flat, B.flat);

  // Slides: the new picture pushes, or covers, the old one.
  let slide = '', slideE = 9;
  const steps = quick ? 14 : 24, amp = median(pts.map((i) => Math.abs(AB[i]))) + 12;
  for (const [id, hx, hy] of [['slideL', -1, 0], ['slideR', 1, 0], ['slideU', 0, -1], ['slideD', 0, 1]] as const) for (const still of [false, true]) {
    let e = 0, last = 0, bad = 0, used = 0;
    for (const F of picks) {
      let be = 1e9, bs = 0;
      for (let s = 1; s < steps; s++) {
        const o = (s / steps) * S; let v = 0, c = 0;
        for (let y = 1; y < S; y += 3) for (let x = 1; x < S; x += 3) {
          const along = hx < 0 ? S - x : hx > 0 ? x : hy < 0 ? S - y : y;
          const inB = along < o;
          const px = hx ? (inB ? x + hx * (S - o) : still ? x : x - hx * o) : x, py = hy ? (inB ? y + hy * (S - o) : still ? y : y - hy * o) : y;
          v += Math.min(70, Math.abs(F.g[y * S + x] - at((inB ? B : A).g, px, py))); c++;
        }
        v /= c;
        if (v < be) { be = v; bs = s / steps; }
      }
      if (bs > 0.1 && bs < 0.9) { e += be; used++; }
      if (bs < last - 0.09) bad++;
      last = Math.max(last, bs);
    }
    if (!used || bad > picks.length * 0.25) continue;
    e = e / used / amp + (still ? 0.02 : 0);
    if (e < slideE) { slideE = e; slide = still ? (id === 'slideL' ? 'coverL' : id === 'slideU' ? 'coverU' : id) : id; }
  }

  // When did each place switch? A wipe switches in an order; a mix changes everywhere at once.
  let wipe = '', wipeC = 0;
  if (pts.length > 60 && picks.length > 2) {
    const when = pts.map((i) => { let k = 0; for (const F of picks) if ((F.g[i] - A.g[i]) / AB[i] < 0.5) k++; return k; });
    for (const [id, fn] of FIELDS) { const c = corr(when, pts.map((i) => fn((i % S) / S - 0.5, ((i / S) | 0) / S - 0.5, asp))); if (c > wipeC) { wipeC = c; wipe = id; } }
  }

  if (dbg) Object.assign(dbg, { mixE, sideE, slide, slideE, wipe, wipeC, sx, sy, flat, pts: pts.length });
  if (slideE < 0.2 && slideE < mixE * 0.9 && (slideE < sideE * 1.1 || wipeC < 0.75)) return is(slide, slideE);
  if (wipeC > 0.72 && sideE < mixE * 1.05 && sideE < 0.24) return is(wipe, sideE);
  if (glare) return is(n >= 7 ? 'flare' : 'flashcut', 0.25);
  if (hi > light + 45 && mixE > 0.2) return is('flare', 0.3);
  if (Math.min(sx, sy) < 0.85 && (mixE > 0.3 || (mixE > 0.13 && Math.min(sx, sy) < 0.6))) {
    // Direction comes from how the first frames start to move and the last ones settle.
    let x = 0, y = 0, z = 0, r = 0;
    const k = Math.min(3, Math.floor(n / 2));
    for (let i = 0; i < k; i++) for (const [p, q] of [[a + i, a + i + 1], [b - i - 1, b - i]]) { if (p < a || q > b) continue; const m = align(f[p], f[q], asp, true); if (m.err < m.base * 0.85) { const w = 1 - i * 0.2; x += m.x * w; y += m.y * w; z += Math.log(m.z) * w; r += m.r * w; } }
    const ratio = sx / (sy + 1e-3);
    if (ratio < 0.8 || (Math.abs(x) > 0.12 && Math.abs(x) > 1.7 * Math.abs(y) && ratio < 0.95)) return is(x > 0 ? 'whipR' : 'whipL', 0.3);
    if (ratio > 1.25 || (Math.abs(y) > 0.12 && Math.abs(y) > 1.7 * Math.abs(x) && ratio > 1.05)) return is(y > 0 ? 'whipD' : 'whipU', 0.3);
    if (Math.abs(r) > 0.16 && Math.abs(r) > Math.abs(z) * 0.8) return is('spin', 0.35);
    if (Math.abs(z) > 0.07) return is(z > 0 ? 'zoomin' : 'zoomout', 0.35);
    if (flat > 0.12) return is('pixelate', 0.3);
    return mixE < 0.3 ? is('blurmix', mixE) : is('zoomin', 0.45);
  }
  if (flat > 0.14 && mixE > 0.12) return is('pixelate', 0.3);
  if (mixE < 0.24 && mixE <= sideE * 1.3) return is('mix', mixE);
  if (wipeC > 0.6 && sideE < 0.3) return is(wipe, sideE + 0.06);
  if (slideE < 0.32 && slideE < mixE) return is(slide, slideE + 0.04);
  if (sideE < mixE * 0.75 && sideE < 0.24) return is('mosaic', sideE + 0.15);
  if (mixE > 0.36 && n >= 3) return is('glitch', 0.5);
  return is('mix', Math.max(0.3, mixE));
};

/** A cut in the middle of a rush: the picture smears more and more towards the cut, and clears up after it. */
const rushAt = (f: Feat[], i: number, frames: (s: number) => number, lo: number, hi: number, asp: number): Fit & { a: number; b: number } | null => {
  const w = frames(0.36), a = Math.max(lo, i - 1 - w), b = Math.min(hi, i + w); if (i - 1 - a < 3 || b - i < 3) return null;
  const top = (from: number, to: number, k: 'gx' | 'gy') => { let m = 0; for (let q = from; q <= to; q++) m = Math.max(m, f[q][k]); return m + 0.4; };
  const x0 = f[i - 1].gx / top(a, i - 1, 'gx'), y0 = f[i - 1].gy / top(a, i - 1, 'gy'), x1 = f[i].gx / top(i, b, 'gx'), y1 = f[i].gy / top(i, b, 'gy'), rx = Math.max(x0, x1), ry = Math.max(y0, y1);
  trace?.('rush', f[i].t, x0, y0, x1, y1);
  if (Math.min(rx, ry) > 0.66 || Math.min((x0 + x1) / 2, (y0 + y1) / 2) > 0.58) return null;
  // A rush moves most right beside the cut. A picture that rests there only looks softer than one that gets words later.
  const go = Math.max(dist(f[i - 2], f[i - 1]), dist(f[i], f[i + 1])); trace?.('rest', f[i].t, go); if (go < 0.08) return null;
  // It must get steadily softer, not jump.
  const side = (k: 'gx' | 'gy') => { let up = 0, n = 0; for (let q = a; q < i - 1; q++) { n++; if (f[q + 1][k] <= f[q][k] * 1.04 + 0.1) up++; } for (let q = i; q < b; q++) { n++; if (f[q + 1][k] >= f[q][k] * 0.96 - 0.1) up++; } return up / n; };
  const flat = rx < ry * 0.8 ? 'x' : ry < rx * 0.8 ? 'y' : ''; if (side(flat === 'y' ? 'gy' : 'gx') < 0.75) return null;
  let x = 0, y = 0, z = 0, r = 0; for (const [p, q] of [...Array.from({ length: i - 1 - a }, (_, k) => [a + k, a + k + 1]), ...Array.from({ length: b - i }, (_, k) => [i + k, i + k + 1])]) { if (Math.min(f[p].gx, f[q].gx) / top(p < i ? a : i, p < i ? i - 1 : b, 'gx') < 0.5 || Math.min(f[p].gy, f[q].gy) / top(p < i ? a : i, p < i ? i - 1 : b, 'gy') < 0.5) continue; const m = align(f[p], f[q], asp, true); if (m.err < m.base * 0.85) { x += m.x; y += m.y; z += Math.log(m.z); r += m.r; } }
  let s = i - 1, e = i; const calm = (q: number, t: number) => f[q].gx > t * 0.92; const ta = top(a, i - 1, 'gx'), tb = top(i, b, 'gx'); while (s > a && !calm(s, ta)) s--; while (e < b && !calm(e, tb)) e++;
  const id = flat === 'x' || (!flat && rx < ry * 0.9 && Math.abs(x) > 0.4 && Math.abs(x) > 3 * (Math.abs(y) + Math.abs(z) + Math.abs(r))) ? (x >= 0 ? 'whipR' : 'whipL') : flat === 'y' ? (y >= 0 ? 'whipD' : 'whipU') : Math.abs(r) > 0.3 && Math.abs(r) > Math.abs(z) * 0.8 ? 'spin' : z >= 0 ? 'zoomin' : 'zoomout';
  return { id, err: 0.3, a: Math.min(s, i - 2), b: Math.max(e, i + 1) };
};

/** Moments at which one picture melts into the next in less than half a second, also where words come or go at the same time, or another cut is near.
 * There most points are a mixture of what they were before and what they are after, and all of them by the same share: a quarter, a half, three quarters.
 * Things that move, or a cut, never look like that. */
const melts = (f: Feat[], frames: (s: number) => number): { i: number; w: number; v: number }[] => {
  const out: { i: number; w: number; v: number }[] = [], w = Math.round(frames(0.23)), q = Math.round(w / 2); if (w < 4) return out;
  for (let i = w; i + w < f.length; i++) {
    const A = f[i - w].g, B = f[i + w].g, at: number[] = []; for (let k = 0; k < A.length; k++) if (Math.abs(B[k] - A[k]) > 28) at.push(k); if (at.length < A.length * 0.28) continue;
    const share = (j: number, want: number) => { const g = f[j].g; let n = 0; for (const k of at) if (Math.abs((g[k] - A[k]) / (B[k] - A[k]) - want) < 0.2) n++; return n / at.length; }, by = (0.55 * q) / w, v = Math.min(share(i, 0.5), share(i - q, 0.5 - by), share(i + q, 0.5 + by)); if (v < 0.55) continue;
    const l = out[out.length - 1]; if (l && f[i].t - f[l.i].t < 0.25) { if (v > l.v) out[out.length - 1] = { i, w, v }; } else out.push({ i, w, v });
  }
  return out;
};

/** A lesser change close to a cut, such as light coming and going. */
const weak = (f: Feat[], q: Cut, c: Cut) => !q.id && !q.lead && dist(f[q.a], f[q.b]) < 0.55 * dist(f[c.a], f[c.b]) && Math.abs(q.b - c.b) > 1;
/** Coloured light, or a flash, laid over a plain cut: what the pictures near the cut have on top of the calm ones further off. */
const glowAt = (f: Feat[], c: Cut, frames: (s: number) => number, all: Cut[]): Cut | null => {
  const n = f.length, w = frames(0.3), one = c.a - w, two = c.b + w; if (one < 0 || two >= n || c.lead || all.some((q) => q !== c && q.b > one - 1 && q.a < two + 1 && !weak(f, q, c))) return null;
  const more = (k: number, r: number) => { const s = [0, 0, 0]; for (let i = 0; i < 768; i++) s[i % 3] += Math.max(0, f[k].rgb[i] - f[r].rgb[i]); return s.map((v) => v / 256); };
  let top = [0, 0, 0], sum = 0; const lit: { k: number; v: number }[] = [];
  for (let k = one + 1; k < two; k++) { const e = more(k, k <= c.a ? one : two), v = Math.max(...e); lit.push({ k, v }); if (v > sum) { sum = v; top = e; } }
  if (sum < 20) return null;
  // Light falls on most of the picture. Bright words that come or go are only where they are.
  { const k = lit.find((q) => q.v === sum)!.k, e = k <= c.a ? one : two, g = Array.from({ length: 256 }, (_, i) => Math.max(0, ...[0, 1, 2].map((q) => f[k].rgb[i * 3 + q] - f[e].rgb[i * 3 + q]))); if (g.filter((v) => v > sum * 0.3).length < 96) return null; }
  // Light only ever adds. Where parts got darker as well, the picture itself changed.
  const at = lit.find((q) => q.v === sum)!.k, side = at <= c.a ? one : two; let less = 0; for (let i = 0; i < 768; i++) less += Math.max(0, f[side].rgb[i] - f[at].rgb[i]); if (less / 256 > (top[0] + top[1] + top[2]) * 0.22) return null;
  // Footage that moves differs further out as well; light is strongest at the cut and gone at both ends.
  const rest = median(lit.filter((q) => q.k < one + w * 0.4 || q.k > two - w * 0.4).map((q) => q.v)); if (sum < rest * 3 + 12 || Math.abs(at - c.b) > w * 0.6) return null;
  const on = lit.filter((q) => q.v > sum * 0.3), a = Math.min(c.a, on[0].k - 1), b = Math.max(c.b, on[on.length - 1].k + 1), warm = top[0] > top[2] * 1.45;
  if (b - a < 3 || (!warm && f[at].luma < Math.max(f[one].luma, f[two].luma) + 14)) return null;
  return { ...c, id: warm ? 'leak' : 'flashcut', dur: f[b].t - f[a].t, at: f[c.b].t };
};

/** Set by the test scripts to see why something was turned down. */
let trace: ((...a: unknown[]) => void) | null = null;
export const setTrace = (f: typeof trace) => { trace = f; };

/** How far the picture is plain black in from each edge: left, top, right, bottom, as shares. A few bright words do not matter. */
const blank = (f: Feat): [number, number, number, number] => {
  const g = f.g, row = (y: number) => { let n = 0; for (let x = 0; x < S; x++) if (g[y * S + x] < 22) n++; return n / S; }, col = (x: number) => { let n = 0; for (let y = 0; y < S; y++) if (g[y * S + x] < 22) n++; return n / S; };
  const from = (line: (k: number) => number, back: boolean) => { let miss = 0, words = 0, m = 0; for (let k = 0; k < S; k++) { const v = line(back ? S - 1 - k : k); if (v < 0.55) { if (++words > S * 0.12 || k < S * 0.1) break; continue; } if (v < 0.9 && ++miss > S * 0.3) break; m = k + 1; } return m / S; };
  return [from(col, false), from(row, false), from(col, true), from(row, true)];
};
interface Entry { cut: number; end: number; anim: string }
/** Shots that begin on black and rush in from an edge, or grow from the middle. */
const entries = (f: Feat[], d: Float32Array, frames: (s: number) => number): Entry[] => {
  const n = f.length, out: Entry[] = [], memo = new Map<number, [number, number, number, number]>(), at = (i: number) => { let b = memo.get(i); if (!b) memo.set(i, (b = blank(f[i]))); return b; };
  for (let i = 1; i < n - 2; i++) {
    if (d[i] < 0.28 || f[i].black < 0.24 || f[i].black < f[i - 1].black + 0.12) continue;
    const reach = Math.min(n - 1, i + frames(0.5));
    let best: Entry | null = null;
    for (const [side, anim] of [[3, 'fromtop'], [1, 'frombottom'], [0, 'left'], [2, 'right']] as const) {
      const m = (k: number) => at(k)[side]; if (m(i) < 0.22 || (i > 0 && m(i - 1) > m(i) - 0.2)) continue;
      let k = i, end = -1, rest = 0; while (k < reach) { if (m(k + 1) > m(k) + 0.03 || (m(k) < 0.95 && m(k + 1) > m(k) - 0.02 && ++rest > 1)) break; k++; if (m(k) < 0.05) { end = k; break; } }
      if (end < 0 || (end - i < 2 && m(i) > 0.85)) continue;
      // What can be seen is as bright as it will be; in a fade everything is dark at first.
      const p = Array.from({ length: end - i }, (_, q) => i + q).find((q) => m(q) < 0.8 && m(q) > 0.1); if (p === undefined) continue;
      const lit = (q: Feat, w: number) => { let s = 0, c = 0; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = side === 3 ? y / S < 1 - w : side === 1 ? y / S > w : side === 0 ? x / S > w : x / S < 1 - w; if (v) { s += q.g[y * S + x]; c++; } } return s / Math.max(1, c); };
      if (lit(f[p], m(p)) < 0.55 * f[Math.min(n - 1, end + 1)].luma) continue;
      // The part still empty is black all over, not a dark thing on its way out of the picture.
      { const dark: number[] = [], w = m(i) * S; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (side === 3 ? y >= S - w : side === 1 ? y < w : side === 0 ? x < w : x >= S - w) dark.push(f[i].g[y * S + x]); dark.sort((x, y) => x - y); trace?.('empty', f[i].t, anim, dark[dark.length >> 1], dark[Math.floor(dark.length * 0.8)]); if (dark[dark.length >> 1] > 9) continue; }
      if (d.subarray(i + 1, end + 1).reduce((q, v) => q + v, 0) < 0.15) continue;
      if (!best || end > best.end) best = { cut: i, end, anim };
    }
    if (best) {
      // Smeared along the way: a rush rather than a slide.
      const mid = f[(best.cut + best.end) >> 1], done = f[Math.min(n - 1, best.end + 1)], sharp = (q: Feat) => q.gy / (q.gx + 0.3);
      if (best.anim === 'fromtop' && sharp(mid) < 0.85 * sharp(done)) best.anim = 'rushtop';
      out.push(best); i = best.end;
    }
  }
  return out;
};

/** Finds shot changes in a list of frames. */
export const findShots = (f: Feat[], asp = 1): Cut[] => {
  const n = f.length;
  if (n < 3) return [];
  const fps = (n - 1) / Math.max(1e-3, f[n - 1].t - f[0].t), frames = (s: number) => Math.max(1, Math.round(s * fps));
  const d = new Float32Array(n);
  for (let i = 1; i < n; i++) d[i] = dist(f[i - 1], f[i]);
  const D2 = (i: number, j: number) => dist(f[clamp(i, 0, n - 1)], f[clamp(j, 0, n - 1)]);
  const around = (i: number, w: number) => { const v: number[] = []; for (let k = Math.max(1, i - w); k <= Math.min(n - 1, i + w); k++) if (Math.abs(k - i) > 0) v.push(d[k]); return v; };

  // Through black or white: the picture empties and a new one appears. Words left on top do not matter.
  const holes: { a: number; b: number; cut?: number; anim?: string }[] = []; // cut: the frame where the picture jumped to black or white from one frame to the next
  const rushes = entries(f, d, frames);
  for (const r of rushes) holes.push({ a: r.cut - 1, b: r.end, cut: r.cut, anim: r.anim });
  for (const key of ['black', 'white'] as const) for (let i = 1; i < n - 1; i++) {
    const v = f[i][key];
    if (rushes.some((r) => i >= r.cut - 1 && i <= r.end + 1)) continue;
    if (v < 0.78 || v < f[i - 1][key] || v < f[i + 1][key]) continue;
    const reach = frames(0.85), edge = (dir: 1 | -1) => {
      let b = i;
      for (let k = 1; k <= reach; k++) { const q = i + dir * k; if (q < 0 || q >= n || f[q][key] > f[b][key] + 0.12) break; if (f[q][key] < f[b][key] - 0.004) { const leap = f[b][key] - f[q][key] > 0.5 * v; b = q; if (leap) break; } else if (k - Math.abs(b - i) > frames(0.12)) break; }
      // Brightness keeps changing a little after the last black or white patch has gone.
      const lum = (q: number) => (key === 'black' ? f[q].luma : -f[q].luma);
      for (let k = 0; k < frames(0.3); k++) { const q = b + dir; if (q < 0 || q >= n || Math.abs(q - i) > reach || lum(q) < lum(b) + 1.2 || d[dir > 0 ? q : b] < 0.02 || d[dir > 0 ? q : b] > 0.35) break; b = q; }
      return b;
    };
    const a = edge(-1), b = edge(1);
    if (Math.max(f[a][key], f[b][key]) > v - 0.3 || b - a < 3) continue;
    if (holes.some((h) => a < h.b && b > h.a)) continue;
    if (Math.min(D2(a, b), D2(a - 2, b), D2(a, b + 2)) < 0.12) continue; // the same picture came back: a blink, not a new shot
    // Black comes and goes evenly, and a jump to black lands on the blackest moment. A cut to a dark shot does neither: it grows darker or brighter by itself.
    { let leap = 0, at = a; for (let q = a + 1; q <= b; q++) { const s = Math.abs(f[q][key] - f[q - 1][key]); if (s > leap) { leap = s; at = q; } } const land = f[at][key] > f[at - 1][key] ? at : at - 1; if (key === 'black' && leap > 0.55 * v && d[at] > 0.2 && ((f[land].black < 0.93 && f[land].black < v - 0.025) || median([...f[i].g]) > 9)) continue; }
    // Going black from one frame to the next is a cut, not a fade.
    const jump = (from: number, to: number, dir: 1 | -1) => { let best = 0, k = from; for (let q = from + 1; q <= to; q++) { const s = (f[q][key] - f[q - 1][key]) * dir; if (s > best) { best = s; k = q; } } return best > 0.8 * Math.abs(f[to][key] - f[from][key]) && d[k] > 0.2 ? k : undefined; };
    const cut = jump(a, i, 1), end = jump(i, b, -1);
    if (end !== undefined && cut !== undefined && end - cut > frames(0.09)) { holes.push({ a: cut - 1, b: cut, cut }, { a: end - 1, b: end, cut: end }); continue; }
    holes.push({ a, b, cut: end === undefined ? cut : undefined });
  }
  holes.sort((x, y) => x.a - y.a);
  const inHole = (i: number) => holes.some((h) => i > h.a - 1 && i <= h.b + 1);

  // Sudden changes.
  const hard: number[] = [];
  for (let i = 1; i < n; i++) {
    if (inHole(i) || d[i] < 0.055 || d[i] < d[i - 1] || (i + 1 < n && d[i] < d[i + 1])) continue;
    const near = around(i, 6).sort((a, b) => b - a), base = median(around(i, 12));
    const second = near[1] ?? 0;
    const lone = Math.max(d[i - 1], d[i + 1] ?? 0) < d[i] * 0.35 && base < d[i] * 0.2; // quick cuts follow each other closely, with calm between them
    if (d[i] < base * 3 + 0.03 || (d[i] < second * 1.45 && !lone) || spread(f[i - 1], f[i]) < 0.25) continue;
    // A flash or a dropped frame returns to the same picture; a cut does not.
    // Something shown for longer than that counts as a shot of its own, unless it is only light.
    const glare = (q: Feat, r: Feat) => q.sd < 0.6 * r.sd || q.luma > r.luma + 45, far = glare(f[i], f[i - 1]) || glare(f[i - 1], f[i]);
    const back = Math.min(D2(i - 1, i + 1), D2(i - 1, i + 2), ...(far ? [D2(i - 1, i + frames(0.12)), D2(i - 1, i + frames(0.24)), D2(i - 2, i + 3)] : []));
    if (back < 0.5 * d[i] && back < 0.12) continue;
    const back2 = Math.min(D2(i, i - 2), ...(far ? [D2(i, i - 1 - frames(0.12)), D2(i, i - 1 - frames(0.24))] : []));
    if (back2 < 0.5 * d[i] && back2 < 0.12) continue;
    // A fast pan moves the same picture; look for it before calling this a new shot.
    const calm = base < 0.006 && second < d[i] * 0.2;
    if (d[i] < 0.3 && !calm) { const m = align(f[i - 1], f[i], asp, true); if (m.err < 7 && m.err < m.base * 0.42 && histDiff(f[i - 1], f[i]) < 0.08) continue; }
    if (hard.length && i - hard[hard.length - 1] < frames(0.095)) { if (d[i] > d[hard[hard.length - 1]]) hard[hard.length - 1] = i; continue; }
    hard.push(i);
  }


  // Gradual changes: before and after differ far more than the picture was already drifting.
  const wall = (i: number, dir: 1 | -1) => { let k = dir > 0 ? n - 1 : 0; for (const h of hard) { if (dir > 0 && h > i) { k = h - 1; break; } if (dir < 0 && h <= i) k = h; } for (const h of holes) { if (dir > 0 && h.a >= i) k = Math.min(k, h.a); if (dir < 0 && h.b <= i) k = Math.max(k, h.b); } return k; };
  interface Span { a: number; b: number; s: number; turn?: boolean }
  const spans: Span[] = [];
  for (const sec of [0.12, 0.2, 0.32, 0.5, 0.75]) {
    const L = Math.max(2, frames(sec));
    for (let i = 1; i < n - 1; i++) {
      if (inHole(i)) continue;
      const lo = wall(i, -1), hi = wall(i, 1), a = i - L, b = i + L;
      if (a < lo || b > hi) continue;
      const g = D2(a, b);
      if (g < 0.13) continue;
      const pa = Math.max(lo, a - 2 * L), pb = Math.min(hi, b + 2 * L);
      const da = a - pa >= 2 ? (D2(pa, a) * 2 * L) / Math.max(L, a - pa) : 0, db = pb - b >= 2 ? (D2(b, pb) * 2 * L) / Math.max(L, pb - b) : 0;
      const drift = Math.max(da, db), s = g - 1.25 * drift - 0.02;
      if (s > 0.075 && g > 1.6 * drift) spans.push({ a, b, s: s - sec * 0.1 });
    }
  }
  spans.sort((x, y) => y.s - x.s);
  const soft: Span[] = [];
  for (const s of spans) if (!soft.some((q) => s.a <= q.b + 1 && s.b >= q.a - 1)) {
    // Tighten to where the change really happens.
    const tot = D2(s.a, s.b);
    let a = s.a, b = s.b;
    while (b - a > 2 && D2(s.a, a + 1) < 0.1 * tot && d[a + 1] < 0.16 * tot) a++;
    while (b - a > 2 && D2(b - 1, s.b) < 0.1 * tot && d[b] < 0.16 * tot) b--;
    // The same scene, moved, is not a new shot. Nor is one that looks alike a moment earlier and later.
    const m = align(f[a], f[b], asp, true);
    if (m.err < 14 && m.err < m.base * 0.5) { trace?.('same scene', a, b, m); continue; }
    let near = tot;
    for (const p of [0, 2, 5]) for (const q of [0, 2, 5]) if (a - p >= wall(a, -1) && b + q <= wall(b - 1, 1)) near = Math.min(near, D2(a - p, b + q));
    // Step by step the same picture, only moved a little each time: the camera turned.
    let left = 0, all = 0; const hop = Math.max(1, Math.round((b - a) / 6)); for (let k = a; k < b; k += hop) { const w = align(f[k], f[Math.min(b, k + hop)], asp); left += w.err; all += w.base; }
    trace?.('steps', f[a].t, f[b].t, (left / Math.max(1, all)).toFixed(2), all.toFixed(1));
    if (near < 0.55 * tot || near < 0.11) { trace?.('near', a, b, near, tot); continue; }
    soft.push({ a, b, s: s.s, turn: left < all * 0.55 });
  }

  type Found = Cut & { kind: 'cut' | 'burst' | 'hole' | 'soft'; err: number };
  const out: Found[] = [];
  const known = new Map<number, Fit>(); // the search for the best edges comes past the same ones many times
  const make = (a: number, b: number, kind: Found['kind'], quick = false): Found => {
    const key = (a * n + b) * 2 + +quick, had = known.get(key), { id, err } = had ?? classify(f, a, b, asp, undefined, quick); if (!had) known.set(key, { id, err });
    return { a, b, kind, id, err, dur: id ? f[b].t - f[a].t : 0, at: id ? (f[a].t + f[b].t) / 2 : f[b].t };
  };
  const refine = (c: Found): Found => {
    // Find the edges that make the best sense of the change.
    const s = c, tot = D2(s.a, s.b);
    for (let step = Math.max(1, Math.round((s.b - s.a) / 6)); step >= 1 && c.err > 0.06; step = step > 1 ? step >> 1 : 0) for (let go = 0; go < 3; go++) {
      const tries = (c.err > 0.28 ? [[step, 0], [0, -step], [step, -step], [-step, 0], [0, step], [-step, step]] : [[step, 0], [0, -step], [step, -step]]).map(([p, q]) => [c.a + p, c.b + q]).filter(([a, b]) => b - a >= 3 && a >= wall(s.a, -1) && b <= wall(s.b - 1, 1) && b - a < frames(1.6) && D2(a, b) > 0.75 * tot).map(([a, b]) => make(a, b, s.kind, true));
      const best = tries.sort((x, y) => x.err - y.err)[0];
      if (!best || best.err > c.err - 0.012) break;
      c = best;
    }
    return make(c.a, c.b, c.kind);
  };
  for (const i of hard) {
    // Whips, punches and glitches have a sudden change in the middle of a short burst of movement.
    const rest = (dir: 1 | -1) => { const v: number[] = [], e = wall(dir > 0 ? i : i - 1, dir); for (const from of [frames(0.33), 2]) { for (let k = from; k < from + frames(0.6); k++) { const q = dir > 0 ? i + k : i - k; if (dir > 0 ? q > e : q <= e) break; v.push(d[q]); } if (v.length >= 4) break; } return median(v); };
    const before = rest(-1), after = rest(1);
    let a = i - 1, b = i;
    const lo = Math.max(1, wall(i - 1, -1) + 1, i - frames(0.55)), hi = Math.min(n - 1, wall(i, 1), i + frames(0.55));
    let miss = 0;
    for (let k = i - 1; k >= lo; k--) { if (d[k] > before * 2.2 + 0.028) { a = k - 1; miss = 0; } else if (++miss > 1) break; }
    miss = 0;
    for (let k = i + 1; k <= hi; k++) { if (d[k] > after * 2.2 + 0.028) { b = k; miss = 0; } else if (++miss > 1) break; }
    const u = b - a >= 3 && b - a <= frames(0.8) ? refine(make(a, b, 'burst', true)) : null;
    trace?.('burst', f[i].t, u?.id, u?.err, u && f[u.a].t, u && f[u.b].t, d[i], u && D2(u.a, u.b));
    // The jump alone is the whole change, and until then nothing moved: a plain cut. What follows is the new shot, or words on it.
    if (u && i - u.a < 2 && !/^(white|flash|flare)/.test(u.id) && i > 3 && Math.max(d[i - 1], d[i - 2], d[i - 3]) < d[i] * 0.06 && d[i] > 0.3 && d[i] > (u.err > 0.24 ? 0.62 : 0.93) * D2(u.a, u.b)) { trace?.('plain', f[i].t); out.push(make(i - 1, i, 'cut')); continue; }
    const ok = u && (/^(white|flash|flare)/.test(u.id) || (i - u.a >= 2 && u.b - i >= 1 && /^(whip|zoom|spin|glitch|pixel)/.test(u.id)) || (u.err < 0.25 && d[i] < 0.8 * D2(u.a, u.b)));
    // A flash over one shot: bright for a moment, then the same scene again.
    if (u && /^(white|flash|flare)/.test(u.id)) { const m = align(f[u.a], f[u.b], asp); if (D2(u.a, u.b) < 0.14 || (m.err < 12 && histDiff(f[u.a], f[u.b]) < 0.06)) continue; }
    const quickSlide = u && /^(slide|cover)/.test(u.id) && u.b - u.a < 4 && u.err > 0.05; // three pictures are too few to tell a push from light or movement
    const rush = (ok && u.err < 0.25 && !quickSlide) || (u && /^(white|flash|flare)/.test(u.id)) ? null : rushAt(f, i, frames, Math.max(0, wall(i - 1, -1)), Math.min(n - 1, wall(i, 1)), asp);
    // A jump far larger than what the whole movement comes to is the cut; the movement belongs to the new shot. Nor does a whip start on the cut before it.
    if (rush && (d[i] > 1.45 * D2(rush.a, rush.b) || hard.some((q) => q < i && q >= rush.a - 1))) out.push(make(i - 1, i, 'cut'));
    else if (rush) out.push({ a: rush.a, b: rush.b, kind: 'burst', id: rush.id, err: rush.err, dur: f[rush.b].t - f[rush.a].t, at: f[i].t });
    else out.push(!quickSlide && (ok || (u && u.err < 0.27 && /^(slide|cover)/.test(u.id))) ? u! : make(i - 1, i, 'cut'));
  }
  for (const h of holes) { if (h.cut === undefined) out.push(make(h.a, h.b, 'hole')); else out.push({ ...make(h.cut - 1, h.cut, 'cut'), ...(h.b > h.cut ? { lead: h.b } : {}), ...(h.anim ? { anim: h.anim } : {}) }); }
  for (const s of soft) {
    const c = refine(make(s.a, s.b, 'soft', true));
    if (/^(white|flash|flare)/.test(c.id) && D2(c.a, c.b) < 0.14) continue;
    if (s.turn && c.id === 'mix') continue;
    // Several hard jumps in a row are quick cuts, not one slow change.
    if (/^(black|white|mix|flash)$/.test(c.id)) { let jumps = 0; for (let i = c.a + 1; i <= c.b; i++) if (d[i] > 0.4) jumps++; if (jumps > 2) continue; }
    // A vague match needs a clearly different scene on the other side, and room for that scene to be seen.
    const h = histDiff(f[c.a], f[c.b]), t2 = D2(c.a, c.b);
    trace?.('soft', c.id, c.err, c.at, c.dur, h, t2);
    // Slow and vague, with room to be seen clearly: somebody walks through the picture.
    if (/^(slide|whip|cover|uncover|wipe)/.test(c.id) && c.err > 0.14 && c.dur > 0.55 && h < 0.2) continue;
    // It begins right on a jump that is far larger than all of it: the first movement of the new shot.
    if (/^(slide|whip|cover|uncover|wipe)/.test(c.id) && hard.some((i) => Math.abs(i - 1 - c.a) < 2 && d[i] > 1.35 * t2)) continue;
    if (h < 0.025 && c.err > 0.1) continue;
    if (c.err > 0.3 && (h < 0.12 || t2 < 0.35 || c.b > n - frames(0.25) || c.a < frames(0.2))) continue;
    out.push(c);
  }
  out.sort((x, y) => x.a - y.a);
  for (const c of out) trace?.('found', c.kind, c.id, c.at, c.dur);
  // Two findings that touch are one change. A plain cut wins over movement seen beside it, unless together they read as a whip or a punch.
  const kept: Found[] = [];
  const moving = /^(whip|zoom|spin)/;
  for (const c of out) {
    const l = kept[kept.length - 1];
    if (!l || c.a - l.b >= frames(0.13) || (l.kind === 'cut' && c.kind === 'cut' && c.b - l.b >= frames(0.095))) { kept.push(c); continue; }
    if (l.kind === 'hole' && c.kind === 'hole') { kept.push(c); continue; }
    if (l.kind === 'hole' || c.kind === 'hole') { if (c.kind === 'hole') kept[kept.length - 1] = c; continue; }
    const u = make(Math.min(l.a, c.a), Math.max(l.b, c.b), 'burst'), firm = l.kind === 'cut' ? l : c.kind === 'cut' ? c : null;
    const still = firm && firm.b > 3 && d[firm.b] > 0.3 && Math.max(d[firm.b - 1], d[firm.b - 2], d[firm.b - 3]) < d[firm.b] * 0.06; // nothing moved before the cut, so a vague movement after it is the new shot
    if (u.dur < 0.8 && moving.test(u.id) && !(still && u.err > 0.24)) kept[kept.length - 1] = u;
    else if (firm === l && firm && c.kind === 'burst' && hard.some((i) => i > c.a && i <= c.b && i - l.b >= frames(0.095) && d[i] > 0.5 * d[l.b])) { const i = hard.find((q) => q > c.a && q <= c.b && q - l.b >= frames(0.095))!; kept.push(make(i - 1, i, 'cut')); } // two quick cuts
    else if (firm) { const s = firm === l ? c : l; kept[kept.length - 1] = s.kind === 'soft' && s.err < 0.3 && D2(s.a, s.b) > 1.2 * d[firm.b] ? s : firm; }
    else if (l.kind === 'soft' && c.kind === 'soft') kept[kept.length - 1] = u.dur < 1.7 && (u.err < 0.3 || u.dur < 0.6) ? { ...u, kind: 'soft' } : D2(c.a, c.b) > D2(l.a, l.b) ? c : l;
    else kept[kept.length - 1] = l.kind === 'burst' ? l : c;
  }
  for (const { i, w, v } of melts(f, frames)) {
    const near = kept.filter((c) => c.b > i - w * 1.1 && c.a < i + w * 1.1 && Math.abs((c.a + c.b) / 2 - i) < w * 1.3), firm = near.find((c) => c.kind === 'cut'); trace?.('melt', f[i].t, v, near.map((c) => c.id).join());
    if (near.some((c) => c.kind === 'hole' || (c.err < 0.24 && /^(whip|slide|zoom|spin|push|cover|uncover|wipe)/.test(c.id)) || /^(white|flash|flare|black)/.test(c.id)) || near.some((c) => c.id === 'mix' && Math.abs(c.at - f[i].t) < 0.12) || (firm && Math.abs(firm.b - i) > w * 0.6)) continue;
    const c: Found = { a: i - w, b: i + w, kind: 'soft', id: 'mix', err: 0.1, dur: f[i + w].t - f[i - w].t, at: firm ? f[firm.b].t : f[i].t }; for (const q of near) kept.splice(kept.indexOf(q), 1); const k = kept.findIndex((q) => q.a > c.a); if (k < 0) kept.push(c); else kept.splice(k, 0, c);
  }
  // A guess at something special that fits badly, without a single jump in it: one picture melts into the other.
  for (const [k, c] of kept.entries()) if (/^(soft|burst)$/.test(c.kind) && c.err > 0.29 && /^(zoom|pixelate|mosaic|glitch|spin|tunnel|shatter|blocks)/.test(c.id) && Math.max(...d.subarray(c.a + 1, c.b + 1)) < 0.2) kept[k] = { ...c, id: 'mix' };
  const lit = kept.map((c) => (c.id ? (c.id === 'flare' && c.dur < 0.22 ? { ...c, id: 'flashcut' } : c) : glowAt(f, c, frames, kept) ?? c));
  // What the light did beside its cut is not a cut of its own.
  return lit.filter((c, k) => !lit.some((q, j) => j !== k && kept[j].id === '' && q.id !== '' && Math.abs(q.b - c.b) <= frames(0.3) && weak(f, kept[k], kept[j])));
};

// ---------- what happens inside a shot ----------

export interface Motion { zoom: number; dx: number; dy: number; shaky: boolean; still: boolean; flashes: number[]; ramp: string }

const RAMPS = SPEED_CURVES.slice(0, 10).map((c) => {
  // Speed seen at 16 even steps of the finished clip.
  const t: number[] = [0]; for (let i = 0; i < 200; i++) t.push(t[i] + 1 / Math.max(0.05, curveSpeed(c.pts, (i + 0.5) / 200)));
  return { id: c.id, v: Array.from({ length: 16 }, (_, k) => { const w = ((k + 0.5) / 16) * t[200]; let i = 0; while (i < 199 && t[i + 1] < w) i++; return Math.log(curveSpeed(c.pts, (i + 0.5) / 200)); }) };
});

/** Camera move, shake, flashes and speed changes between two moments. */
/** How uneven a move is: 0 for one that runs smoothly from step to step, 1 for one that goes anywhere. */
const rough = (w: { x: number; y: number; z: number }[]) => { let j = 0, a = 0; for (let i = 0; i < w.length; i++) { a += Math.hypot(w[i].x, w[i].y, w[i].z); if (i) j += Math.hypot(w[i].x - w[i - 1].x, w[i].y - w[i - 1].y, w[i].z - w[i - 1].z); } return j / (a + 1e-6); };
export const motionOf = (all: Feat[], from: number, to: number, asp = 1): Motion => {
  const f = all.filter((q) => q.t >= from && q.t <= to), n = f.length;
  const o: Motion = { zoom: 1, dx: 0, dy: 0, shaky: false, still: false, flashes: [], ramp: '' };
  if (n < 4) return o;
  const fps = (n - 1) / Math.max(1e-3, f[n - 1].t - f[0].t);
  // Flashes: a moment much brighter than what comes before and after it.
  const w = Math.max(2, Math.round(fps * 0.24)), lit = new Set<number>();
  for (let i = 1; i < n - 1; i++) {
    const l = Math.min(...f.slice(Math.max(0, i - w), i).map((q) => q.luma)), r = Math.min(...f.slice(i + 1, i + 1 + w).map((q) => q.luma));
    if (f[i].luma > l + 28 && f[i].luma > r + 28) { lit.add(i); const last = o.flashes[o.flashes.length - 1]; if (last === undefined || f[i].t - from - last > 0.3) o.flashes.push(f[i].t - from); }
  }
  // The move over the whole shot, added up from short steps so that each one is easy to follow.
  const hop = Math.max(1, Math.round(Math.min(fps * 0.25, n / 5)));
  let quiet = 0, steps = 0, sure = 0; const rest: number[] = [], way: { x: number; y: number; z: number }[] = [];
  for (let i = hop; i < n; i += hop) {
    if (lit.has(i) || lit.has(i - hop)) continue;
    const m = align(f[i - hop], f[i], asp); steps++;
    if (m.base < 0.7) { quiet++; sure++; continue; }
    if (m.err < m.base * 0.8) { o.dx += m.x; o.dy += m.y; o.zoom *= m.z; sure++; rest.push(m.err / m.base); way.push({ x: m.x, y: m.y, z: Math.log(m.z) * 2 }); }
  }
  trace?.('move', from, to, o.zoom, o.dx, o.dy, median(rest), rough(way));
  const scale = (n - 1) / Math.max(1, steps * hop);
  if (sure < steps * 0.4 || (median(rest) > 0.55 && rough(way) > 0.5)) { o.zoom = 1; o.dx = o.dy = 0; } else { o.zoom = Math.pow(o.zoom, scale); o.dx *= scale; o.dy *= scale; }
  o.still = steps > 2 && quiet / steps > 0.8;
  // Shake: the frame jitters to and fro, faster than a hand-held drift.
  const px: number[] = [], py: number[] = [], len = Math.min(n - 1, 45), s0 = (n - 1 - len) >> 1;
  let ok = 0;
  for (let i = s0 + 1; i <= s0 + len; i++) { if (lit.has(i) || lit.has(i - 1)) continue; const m = align(f[i - 1], f[i], asp); if (m.err < m.base * 0.85) ok++; px.push(m.x); py.push(m.y); }
  const jitter = (v: number[]) => { let s = 0, c = 0; for (let i = 1; i < v.length; i++) { if (v[i] * v[i - 1] < 0) { c++; s += Math.min(Math.abs(v[i]), Math.abs(v[i - 1])); } } return { s: s / Math.max(1, v.length), c: c / Math.max(1, v.length) }; };
  const jx = jitter(px), jy = jitter(py);
  o.shaky = px.length > 8 && ok > px.length * 0.4 && ((jx.s > 0.0028 && jx.c > 0.3) || (jy.s > 0.0028 && jy.c > 0.3));
  // A slower shake swings to and fro without getting anywhere.
  const swing = (v: number[]) => { let all = 0, net = 0, flips = 0; for (let i = 0; i < v.length; i++) { all += Math.abs(v[i]); net += v[i]; if (i && v[i] * v[i - 1] < 0) flips++; } return { all: all / Math.max(1, v.length), net: Math.abs(net) / (all + 1e-6), flips: flips / Math.max(1, v.length) }; }, wx = swing(px), wy = swing(py);
  if (px.length > 10 && ok > px.length * 0.6 && wx.all + wy.all > 0.008 && Math.max(wx.net, wy.net) < 0.35 && Math.min(wx.flips, wy.flips) > 0.12) o.shaky = true;
  // Speed changes: the amount of movement jumps between fast and slow stretches.
  if (n > fps * 0.8 && !o.shaky) {
    const e: number[] = []; for (let i = 1; i < n; i++) { let s = 0; const a = soft(f[i - 1]), b = soft(f[i]); for (let k = 0; k < N; k += 3) s += Math.abs(a[k] - b[k]); e.push(lit.has(i) || lit.has(i - 1) ? -1 : (s / (N / 3)) / (f[i].sd + 8)); }
    const bins = Array.from({ length: 16 }, (_, k) => { const v = e.slice(Math.floor((k * e.length) / 16), Math.max(Math.floor((k * e.length) / 16) + 1, Math.floor(((k + 1) * e.length) / 16))).filter((q) => q >= 0); return v.length ? v.reduce((p, q) => p + q, 0) / v.length : 0; });
    const sm = bins.map((v, i) => ((bins[i - 1] ?? v) + 2 * v + (bins[i + 1] ?? v)) / 4), so = [...sm].sort((p, q) => p - q), lo = so[2], hi = so[13];
    if (hi > 0.03 && hi > lo * 5 && hi < lo * 16) { // no curve of ours goes further; beyond that something in the picture stopped moving
      const v = sm.map((q) => Math.log(q + hi * 0.04));
      let best = 0.86; for (const r of RAMPS) { const c = corr(v, r.v); if (c > best) { best = c; o.ramp = r.id; } } if (o.ramp) trace?.('ramp', from, to, o.ramp, best, hi / (lo + 1e-6), hi);
    }
  }
  return o;
};

// ---------- bars, words, colour ----------

export interface Bars { kind: 'none' | 'color' | 'blur'; top: number; left: number; box?: { x0: number; y0: number; x1: number; y1: number }; color?: string; dim?: number; spread?: number; zoom?: number } // dim: how bright a blurred edge is; spread: how far its blur smears, as a share of the width; zoom: how large the picture in it is, 1 just covers; size of the empty edge, as a share of the frame; box: the picture inside it, when the edges are not the same on both sides (engine/surround.ts)
/** Finds black bars or a blurred frame round the real picture, the same in every sample. */
export const barsOf = (ds: Uint8Array[]): Bars => {
  const none: Bars = { kind: 'none', top: 0, left: 0 };
  if (!ds.length) return none;
  const line = (d: Uint8Array, i: number, k: number, row: boolean) => (row ? d[i * D + k] : d[k * D + i]);
  for (const row of [true, false]) {
    const bar = new Uint8Array(D).fill(1), lo = new Float32Array(D).fill(999), hi = new Float32Array(D), v = new Float32Array(D), sharp = new Float32Array(D), edge = new Float32Array(D);
    for (const d of ds) for (let i = 0; i < D; i++) {
      let g = 0, e = 0, near = 0;
      for (let k = 1; k < D; k++) { v[k] = line(d, i, k, row); g += Math.abs(v[k] - line(d, i, k - 1, row)); if (i) e += Math.abs(v[k] - line(d, i - 1, k, row)); }
      // One flat dark colour, the same all along, though words may sit on it.
      const m = [...v].sort((p, q) => p - q)[D >> 2];
      for (let k = 1; k < D; k++) if (Math.abs(v[k] - m) < 7) near++;
      lo[i] = Math.min(lo[i], m); hi[i] = Math.max(hi[i], m);
      if (near < D * 0.5 || m > 48) bar[i] = 0;
      sharp[i] += g / D / ds.length; edge[i] += e / D / ds.length;
    }
    let a = 0, b = 0;
    // The very edge can hold a line of leftover picture.
    while (a < 3 && !bar[a]) a++; while (b < 3 && !bar[D - 1 - b]) b++;
    while (a < D / 2 && bar[a] && hi[a] - lo[a] < 9) a++;
    while (b < D / 2 && bar[D - 1 - b] && hi[D - 1 - b] - lo[D - 1 - b] < 9) b++;
    const put = (kind: Bars['kind'], v: number): Bars => ({ kind, top: row ? v : 0, left: row ? 0 : v });
    if (a > 4 && b > 4 && a < D * 0.42 && Math.abs(a - b) <= 4 && ds.length > 2) return put('color', Math.min(a, b) / D);
    // A blurred border has almost no detail of its own and meets the picture in a straight line.
    let best = 0, at = 0;
    for (let i = 8; i < D * 0.42; i++) { const v = Math.max(edge[i - 1], edge[i], edge[i + 1]), u = Math.max(edge[D - i - 1], edge[D - i], edge[D - i + 1] ?? 0); if (Math.min(u, v) > best) { best = Math.min(u, v); at = i; } }
    if (at) {
      const avg = (x: number, y: number) => { let s = 0; for (let i = x; i < y; i++) s += sharp[i]; return s / Math.max(1, y - x); };
      const out = Math.max(avg(1, at - 2), avg(D - at + 3, D - 1)), inner = avg(at + 2, D - at - 2);
      if (out < inner * 0.32 && inner > 2.2 && best > 3 * out + 3) return put('blur', at / D);
    }
  }
  return none;
};

export interface Words { start: number; end: number; x: number; y: number; w: number; h: number } // place and size as shares of the frame, x and y at the middle
const cx0 = (a: number, b: number) => (a + b) / 2 / D;
const C = 16, CELL = D / C;
/** Finds words or stickers laid over the picture: sharp, still shapes that appear, stay and go apart from what is behind them. */
export const wordsOf = (ds: Detail[], cuts: Cut[], asp = 1): Words[] => {
  const n = ds.length;
  if (n < 4) return [];
  const grad = ds.map(({ g }) => { const o = new Uint8Array(D * D); for (let y = 1; y < D - 1; y++) for (let x = 1; x < D - 1; x++) { const i = y * D + x; o[i] = Math.min(255, Math.abs(g[i + 1] - g[i - 1]) + Math.abs(g[i + D] - g[i - D])); } return o; });
  const joined = (k: number) => cuts.some((c) => c.at > ds[k].t - 1e-3 && c.at <= ds[k + 1].t + 1e-3 || (c.dur > 0 && c.at - c.dur / 2 < ds[k + 1].t && c.at + c.dur / 2 > ds[k].t));
  const found: Words[] = [];
  const track = (k: number, px: number[]): [number, number] => {
    const same = (j: number) => { let bad = 0; for (const i of px) if (Math.abs(ds[j].g[i] - ds[k].g[i]) > 42) bad++; return bad < px.length * 0.32; };
    let a = k, b = k;
    while (a > 0 && (same(a - 1) || (a > 1 && same(a - 2)))) a--;
    while (b < n - 1 && (same(b + 1) || (b < n - 2 && same(b + 2)))) b++;
    return [a, b];
  };
  /** px: the points that carry the shape at sample k. solid: seen on both sides of a cut, not arriving inside a shot. */
  const take = (k: number, px: number[], solid: boolean) => {
    const by = new Map<number, number[]>();
    for (const i of px) { const c = ((i / D / CELL) | 0) * C + (((i % D) / CELL) | 0); const l = by.get(c); if (l) l.push(i); else by.set(c, [i]); }
    const cells = new Set([...by].filter(([, l]) => l.length >= 6).map(([c]) => c));
    if (cells.size > C * C * 0.4) return;
    // Groups of neighbouring cells, wider than tall, are lines of words.
    while (cells.size) {
      const q = [cells.values().next().value as number], g: number[] = []; cells.delete(q[0]);
      while (q.length) { const c = q.pop()!; g.push(c); for (const dy of [-1, 0, 1]) for (const dx of [-2, -1, 0, 1, 2]) { const X = (c % C) + dx, Y = ((c / C) | 0) + dy, z = Y * C + X; if (X >= 0 && X < C && Y >= 0 && Y < C && cells.has(z)) { cells.delete(z); q.push(z); } } }
      const pts = g.flatMap((c) => by.get(c)!), xs = pts.map((i) => i % D).sort((a, b) => a - b), ys = pts.map((i) => (i / D) | 0).sort((a, b) => a - b), at = (v: number[], p: number) => v[Math.floor((v.length - 1) * p)];
      const x0 = at(xs, 0.01), x1 = at(xs, 0.99) + 1, y0 = at(ys, 0.02), y1 = at(ys, 0.98) + 1, w = (x1 - x0) / D, h = (y1 - y0) / D;
      if (pts.length < 40 || w < 0.12 || h > 0.3 || w > 0.95 || w * asp < h * 0.9 || h < 0.02) continue;
      // Letters are filled with one light colour and stand against something darker.
      const val = pts.map((i) => ds[k].g[i]).sort((a, b) => a - b), V = at(val, 0.9), fill = pts.filter((i) => ds[k].g[i] > V - 24).length / pts.length, dark = pts.filter((i) => ds[k].g[i] < V - 70).length / pts.length;
      if (V < 165 || fill < 0.22 || dark < 0.12) continue;
      // A row through a line of letters goes light and dark many times; an object does so once or twice.
      let turns = 0, rows = 0; for (let y = Math.max(1, y0); y < y1; y++) { let c = 0, was = ds[k].g[y * D + x0] > V - 40; for (let x = x0 + 1; x < x1; x++) { const on = ds[k].g[y * D + x] > V - 40; if (on !== was) c++; was = on; } if (y + 2 < y1) turns = Math.max(turns, c); if (c >= 6) rows++; }
      trace?.('words', solid, ds[k].t, cx0(x0, x1), cx0(y0, y1), w, h, turns, fill, dark);
      if (turns < 8 || turns < (x1 - x0) / 9 || rows < (y1 - y0) * (h > 0.15 ? 0.62 : 0.4)) continue;
      const [a, b] = track(k, pts), start = a === 0 ? 0 : (ds[a - 1].t + ds[a].t) / 2, end = b === n - 1 ? ds[b].t : (ds[b].t + ds[b + 1].t) / 2;
      if (end - start < 0.45) continue;
      // Something fixed in the scene goes when the shot goes. Only words that outlast a cut, or arrive inside a shot, count.
      if (solid && !cuts.some((c) => c.at - c.dur / 2 > ds[a].t && c.at + c.dur / 2 < ds[b].t)) continue;
      const cx = (x0 + x1) / 2 / D, cy = (y0 + y1) / 2 / D;
      const hit = found.find((f) => f.start < end - 0.15 && f.end > start + 0.15 && Math.abs(f.y - cy) < Math.max(h, f.h) * 0.9 + 0.02 && Math.abs(f.x - cx) < 0.4);
      if (hit) { hit.start = Math.min(hit.start, start); hit.end = Math.max(hit.end, end); continue; }
      found.push({ start, end, x: cx, y: cy, w, h });
    }
  };
  for (let k = 0; k + 2 < n; k++) {
    const p = ds[k].g, q = ds[k + 1].g, r = ds[k + 2].g, u = ds[Math.min(n - 1, k + 3)].g, px: number[] = [];
    if (joined(k)) { for (let i = D; i < D * D - D; i++) if (grad[k][i] > 70 && grad[k + 1][i] > 70 && Math.abs(p[i] - q[i]) < 14 && Math.abs(q[i] - r[i]) < 20) px.push(i); take(k + 1, px, true); }
    else if (!joined(k + 1)) { let moved = 0; for (let i = D; i < D * D - D; i++) if (Math.abs(p[i] - q[i]) > 34) { moved++; if (Math.abs(q[i] - r[i]) < 16 && Math.abs(q[i] - u[i]) < 22) px.push(i); } if (moved < D * D * 0.35) take(k + 1, px, false); }
  }
  return found.sort((a, b) => a.start - b.start);
};

export interface Grade { luma: number; sd: number; sat: number; warm: number; tint: number; sh: [number, number]; hi: [number, number]; lift: number }
/** The colour of a set of pictures in a few numbers: warm and tint overall, in dark parts and in bright parts. */
export const gradeOf = (px: ArrayLike<number>[], step = 3): Grade => {
  let n = 0, l = 0, l2 = 0, sat = 0, w = 0, t = 0; const s = [0, 0, 0], h = [0, 0, 0], low: number[] = [];
  for (const p of px) for (let i = 0; i + 2 < p.length; i += step) {
    const r = p[i] / 255, g = p[i + 1] / 255, b = p[i + 2] / 255, y = r * 0.2126 + g * 0.7152 + b * 0.0722;
    n++; l += y; l2 += y * y; sat += Math.max(r, g, b) - Math.min(r, g, b); w += r - b; t += (r + b) / 2 - g; low.push(y);
    if (y < 0.28) { s[0] += r - b; s[1] += (r + b) / 2 - g; s[2]++; } else if (y > 0.62) { h[0] += r - b; h[1] += (r + b) / 2 - g; h[2]++; }
  }
  n ||= 1; low.sort((a, b) => a - b);
  const m = l / n;
  return { luma: m, sd: Math.sqrt(Math.max(0, l2 / n - m * m)), sat: sat / n, warm: w / n, tint: t / n, sh: [s[0] / (s[2] || 1), s[1] / (s[2] || 1)], hi: [h[0] / (h[2] || 1), h[1] / (h[2] || 1)], lift: low[Math.floor(low.length * 0.03)] ?? 0 };
};

/** The layer shader's colour maths, for one colour. Kept in step with LAYER in shaders.ts. */
export const gradePixel = (rgb: [number, number, number], k: ReturnType<typeof lookOf>): [number, number, number] => {
  const ss = (a: number, b: number, x: number) => { const v = clamp((x - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, Y = (c: number[]) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  const ex = Math.pow(2, k.exposure * 1.6);
  let c = [rgb[0] * ex * (1 + k.temp * 0.22) * (1 + k.tint * 0.1), rgb[1] * ex * (1 + k.temp * 0.02) * (1 - k.tint * 0.12), rgb[2] * ex * (1 - k.temp * 0.24) * (1 + k.tint * 0.1)];
  let l = Y(c);
  c = c.map((v) => v + v * k.highlights * 0.55 * ss(0.45, 1, l) * (k.highlights > 0 ? 1 - l * 0.6 : 1));
  c = c.map((v) => v + (k.shadows > 0 ? (0.3 + v) * 0.5 : v) * k.shadows * 0.8 * (1 - ss(0, 0.55, l)));
  const ct = k.contrast > 0 ? 1 + k.contrast * 1.3 : 1 + k.contrast * 0.8, pk = (ex * (1 + Math.max(0, k.highlights) * 0.22) - 0.5) * ct + 0.5;
  c = c.map((v) => { const q = (v - 0.5) * ct + 0.5; return pk > 1.01 && q > 0.55 ? 1 - 0.45 * Math.pow(Math.max(0, 1 - (q - 0.55) / (pk - 0.55)), (pk - 0.55) / 0.45) : q; });
  if (k.bright || k.whites || k.blacks || k.brilliance) {
    const g = 2 ** (k.bright * 1.3); c = c.map((v) => { const x = clamp(v, 0, 1); return (g * x) / (1 + (g - 1) * x); }); l = Y(c);
    const t = l + k.brilliance * 0.9 * l * (1 - l) ** 2 + k.whites * 0.2 * ss(0.6, 1, l); c = c.map((v) => (v * t) / Math.max(l, 1e-4));
    const dull = 1 - ss(0, 0.5, Math.max(...c) - Math.min(...c)); c = c.map((v) => t + (v - t) * (1 + k.brilliance * 0.3 * dull) + k.blacks * 0.14 * (1 - ss(0, 0.35, l)));
  }
  l = Y(c);
  const sat = Math.max(0, 1 + k.saturation * (1 - k.mono) - k.mono);
  c = c.map((v, i) => clamp((l + (v - l) * sat + k.sh[i] * (1 - ss(0, 0.85, l)) * 1.2 + k.hi[i] * ss(0.12, 0.95, l) * 1.2) * (1 - k.fade * 0.28) + k.fade * 0.11, 0, 1));
  return c as [number, number, number];
};

/** Everyday colours (skin, sky, leaves, stone, wood, night) that stand in for ungraded footage. */
const PLAIN: [number, number, number][] = [[0.78, 0.6, 0.5], [0.55, 0.39, 0.3], [0.34, 0.24, 0.19], [0.5, 0.65, 0.82], [0.72, 0.8, 0.88], [0.93, 0.93, 0.92], [0.3, 0.4, 0.2], [0.17, 0.25, 0.12], [0.5, 0.5, 0.48], [0.33, 0.33, 0.34], [0.14, 0.14, 0.15], [0.05, 0.05, 0.06], [0.63, 0.55, 0.44], [0.42, 0.33, 0.25], [0.7, 0.24, 0.2], [0.2, 0.3, 0.46], [0.84, 0.77, 0.62], [0.08, 0.1, 0.14]];
const gap = (a: Grade, b: Grade) => Math.hypot((a.warm - b.warm) * 1.5, (a.tint - b.tint) * 3, (a.sat - b.sat) * 1.1, (a.sd - b.sd) * 1.2, (a.luma - b.luma) * 0.4, (a.lift - b.lift) * 1.6, (a.sh[0] - b.sh[0]) * 0.7, (a.sh[1] - b.sh[1]) * 1.4, (a.hi[0] - b.hi[0]) * 0.8, (a.hi[1] - b.hi[1]) * 1.6);
let looks: { id: string; g: Grade }[] | null = null;
/** The filter whose effect on everyday colours comes closest to this grade, or '' when plain footage is as close. */
export const nearestLook = (g: Grade): { filter: string; adjust: Partial<typeof ZERO_ADJUST>; amount?: number } => {
  const of = (look: Look, id: string) => gradeOf([PLAIN.flatMap((c) => gradePixel(c, lookOf({ ...ZERO_ADJUST, ...pick(look) }, id, 1)).map((v) => v * 255))]);
  looks ??= [{ id: '', g: of({}, '') }, ...FILTERS.filter((f) => !f.cook).map((f) => ({ id: f.id, g: of({}, f.id) }))];
  const plain = looks[0], base = gap(g, plain.g);
  const mono = g.sat < 0.05;
  let best = { id: '', d: mono ? 9 : base < 0.2 ? 0 : base * 0.72 };
  for (const l of looks.slice(1)) { if (mono !== l.g.sat < 0.06 && l.id !== 'sepia') continue; const d = gap(g, l.g); if (d < best.d) best = { id: l.id, d }; }
  if (best.id) return { filter: best.id, adjust: {}, amount: mono ? 1 : Math.round(clamp(0.35 + (base - 0.2) * 1.8, 0.35, 0.95) * 100) / 100 }; // a faint grade is copied faintly
  if (base < 0.16) return { filter: '', adjust: {} };
  const r = (v: number) => Math.round(clamp(v, -0.5, 0.5) * 100) / 100;
  return { filter: '', adjust: { temp: r((g.warm - plain.g.warm) * 1.4), tint: r((g.tint - plain.g.tint) * 3), saturation: r((g.sat - plain.g.sat) * 2.2), contrast: r((g.sd - plain.g.sd) * 2), fade: Math.max(0, r((g.lift - plain.g.lift) * 4)) } };
};
const pick = (l: Look): Partial<typeof ZERO_ADJUST> => l;
