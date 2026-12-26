// Made-up clips with a known camera, for measuring the 3D text window: textured flat pieces, drawn point by point.
import { turnBy, mul3, type Pose } from '../../src/ai/space/solve.ts';
import type { Shot } from '../../src/ai/track/point.ts';

interface Flat { o: number[]; a: number[]; b: number[]; tex: number; per: number; walk?: number[] } // a corner, two sides at right angles, look, metres per sheet, metres a second
export interface Clip { name: string; f: number; n: number; walls: Flat[]; at: (t: number) => { eye: number[]; yaw: number; pitch: number; roll: number }; blur: number; noise: number }
export const W = 480, H = 854, FPS = 30, SIDE = H;

// four sheets of 512 x 512 in smaller and smaller sizes: rough ground, bricks, signs and windows, leaves
let seed = 1; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, N = 512;
const cloud = (s: number, soft: number) => { seed = s; const out = new Float32Array(N * N); let sum = 0; for (let k = 4, a = 1; k <= 256; k *= 2, a *= soft) { sum += a; const g = new Float32Array(k * k).map(rnd); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x * k) / N, v = (y * k) / N, i = u | 0, j = v | 0, p = u - i, q = v - j, i1 = (i + 1) % k, j1 = (j + 1) % k; out[y * N + x] += a * ((g[j * k + i] * (1 - p) + g[j * k + i1] * p) * (1 - q) + (g[j1 * k + i] * (1 - p) + g[j1 * k + i1] * p) * q); } } return out.map((v) => v / sum); };
const sheets = () => {
  const rough = cloud(11, 0.8).map((v) => 128 + (v - 0.5) * 330), fine = cloud(5, 0.75), brick = new Float32Array(N * N), sign = new Float32Array(N * N), leaf = cloud(23, 0.95).map((v) => 90 + (v - 0.5) * 420); seed = 3;
  const tone = new Float32Array(512).map(rnd); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const j = y >> 5, i = ((x + (j & 1) * 32) >> 6) & 7, edge = (y & 31) < 3 || ((x + (j & 1) * 32) & 63) < 3; brick[y * N + x] = (edge ? 175 : 85 + tone[j * 8 + i] * 60) + (fine[y * N + x] - 0.5) * 70; }
  sign.set(fine.map((v) => 150 + (v - 0.5) * 60)); for (let k = 0; k < 46; k++) { const w = 12 + rnd() * 70, h = 10 + rnd() * 60, x0 = rnd() * (N - w), y0 = rnd() * (N - h), c = rnd() * 230; for (let y = y0 | 0; y < y0 + h; y++) for (let x = x0 | 0; x < x0 + w; x++) sign[y * N + x] = c + (fine[y * N + x] - 0.5) * 30; }
  return [rough, brick, sign, leaf].map((s) => { const m = [s]; for (let n = N; n > 4; n /= 2) { const p = m[m.length - 1], k = n / 2, q = new Float32Array(k * k); for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) q[y * k + x] = (p[2 * y * n + 2 * x] + p[2 * y * n + 2 * x + 1] + p[(2 * y + 1) * n + 2 * x] + p[(2 * y + 1) * n + 2 * x + 1]) / 4; m.push(q); } return m; });
};
let S: Float32Array[][] | null = null;
const look = (tex: number, u: number, v: number, lod: number) => { const m = (S ??= sheets())[tex], l = Math.max(0, Math.min(m.length - 1, Math.round(lod))), k = N >> l, p = m[l], x = (u - Math.floor(u)) * k, y = (v - Math.floor(v)) * k, i = x | 0, j = y | 0, a = x - i, b = y - j, i0 = i % k, j0 = j % k, i1 = (i + 1) % k, j1 = (j + 1) % k; return (p[j0 * k + i0] * (1 - a) + p[j0 * k + i1] * a) * (1 - b) + (p[j1 * k + i0] * (1 - a) + p[j1 * k + i1] * a) * b; };

export const poseAt = (c: Clip, t: number): Pose => { const { eye, yaw, pitch, roll } = c.at(t), r = mul3(turnBy(0, 0, roll), mul3(turnBy(pitch, 0, 0), turnBy(0, -yaw, 0))); return { r, t: [0, 1, 2].map((i) => -(r[i * 3] * eye[0] + r[i * 3 + 1] * eye[1] + r[i * 3 + 2] * eye[2])) }; };
/** What a way of sight hits first. */
export const hit = (c: Clip, q: Pose, t: number, u: number, v: number): { p: number[]; z: number; k: number; a: number; b: number; still: boolean } | null => {
  const { r } = q, e = [0, 1, 2].map((i) => -(r[i] * q.t[0] + r[i + 3] * q.t[1] + r[i + 6] * q.t[2])), x = u / c.f, y = v / c.f, d = [r[0] * x + r[3] * y + r[6], r[1] * x + r[4] * y + r[7], r[2] * x + r[5] * y + r[8]]; let z = 1e9, k = -1, A = 0, B = 0;
  for (let i = 0; i < c.walls.length; i++) { const { o, a, b, walk } = c.walls[i], n0 = a[1] * b[2] - a[2] * b[1], n1 = a[2] * b[0] - a[0] * b[2], n2 = a[0] * b[1] - a[1] * b[0], g = n0 * d[0] + n1 * d[1] + n2 * d[2]; if (Math.abs(g) < 1e-9) continue; const ox = o[0] + (walk ? walk[0] * t : 0) - e[0], oy = o[1] + (walk ? walk[1] * t : 0) - e[1], oz = o[2] + (walk ? walk[2] * t : 0) - e[2], s = (n0 * ox + n1 * oy + n2 * oz) / g; if (s < 0.05 || s >= z) continue; const px = d[0] * s - ox, py = d[1] * s - oy, pz = d[2] * s - oz, m = (px * a[0] + py * a[1] + pz * a[2]) / (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]), l = (px * b[0] + py * b[1] + pz * b[2]) / (b[0] * b[0] + b[1] * b[1] + b[2] * b[2]); if (m < 0 || m > 1 || l < 0 || l > 1) continue; z = s; k = i; A = m; B = l; }
  return k < 0 ? null : { p: [e[0] + d[0] * z, e[1] + d[1] * z, e[2] + d[2] * z], z, k, a: A, b: B, still: !c.walls[k].walk };
};
export const picture = (c: Clip, i: number): Shot => {
  const out = new Uint8ClampedArray(W * H * 4), sum = new Float32Array(W * H), subs = c.blur > 0.4 ? 5 : c.blur ? 3 : 2, len = c.walls.map((w) => [Math.hypot(...w.a) / w.per, Math.hypot(...w.b) / w.per]);
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], M = c.walls.length, Q = new Float64Array(M * 13);
  for (let s = 0; s < subs; s++) {
    const t = i / FPS + (c.blur ? ((s + 0.5) / subs - 0.5) * c.blur / FPS : 0), q = poseAt(c, t), { r } = q, e = [0, 1, 2].map((k) => -(r[k] * q.t[0] + r[k + 3] * q.t[1] + r[k + 6] * q.t[2])), jx = (s * 0.38 + 0.25) % 1, jy = (s * 0.62 + 0.25) % 1;
    // the same sums as in hit, with all that does not change over the picture taken out
    c.walls.forEach(({ o, a, b, walk }, k) => { const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], w = [0, 1, 2].map((x) => o[x] + (walk ? walk[x] * t : 0) - e[x]), aa = dot(a, a), bb = dot(b, b); Q.set([...n, dot(n, w), ...a.map((x) => x / aa), dot(a, w) / aa, ...b.map((x) => x / bb), dot(b, w) / bb, 0], k * 13); });
    for (let y = 0; y < H; y++) { const Y = (y + jy - H / 2) / SIDE / c.f; for (let x = 0; x < W; x++) {
      const X = (x + jx - W / 2) / SIDE / c.f, d0 = r[0] * X + r[3] * Y + r[6], d1 = r[1] * X + r[4] * Y + r[7], d2 = r[2] * X + r[5] * Y + r[8]; let z = 1e9, k = -1, A = 0, B = 0;
      for (let m = 0, o = 0; m < M; m++, o += 13) { const g = Q[o] * d0 + Q[o + 1] * d1 + Q[o + 2] * d2, l = Q[o + 3] / g; if (!(l > 0.05 && l < z)) continue; const u = l * (Q[o + 4] * d0 + Q[o + 5] * d1 + Q[o + 6] * d2) - Q[o + 7]; if (u < 0 || u > 1) continue; const v = l * (Q[o + 8] * d0 + Q[o + 9] * d1 + Q[o + 10] * d2) - Q[o + 11]; if (v < 0 || v > 1) continue; z = l; k = m; A = u; B = v; }
      sum[y * W + x] += k >= 0 ? look(c.walls[k].tex, A * len[k][0], B * len[k][1], Math.log2((z / (c.f * SIDE)) * (N / c.walls[k].per)) + 0.2) : 205 - (y / H) * 30;
    } }
  }
  let g = 9 + i * 7919; for (let k = 0; k < sum.length; k++) { g = (g * 48271) % 2147483647; const a = g / 2147483647; g = (g * 48271) % 2147483647; const v = sum[k] / subs + (a + g / 2147483647 - 1) * c.noise * 2.4; out[k * 4] = v + 4; out[k * 4 + 1] = v; out[k * 4 + 2] = v - 6; out[k * 4 + 3] = 255; } return { w: W, h: H, d: out };
};

// a street: ground, houses left and right, one across, two boxes. y points down, the camera is 1.6 m up
const box = (x: number, z: number, w: number, h: number, d: number, tex: number): Flat[] => [{ o: [x, 1.6 - h, z], a: [w, 0, 0], b: [0, h, 0], tex, per: 1.6 }, { o: [x, 1.6 - h, z], a: [0, 0, d], b: [0, h, 0], tex, per: 1.6 }, { o: [x + w, 1.6 - h, z], a: [0, 0, d], b: [0, h, 0], tex, per: 1.6 }, { o: [x, 1.6 - h, z], a: [w, 0, 0], b: [0, 0, d], tex, per: 1.6 }];
const street: Flat[] = [{ o: [-20, 1.6, -5], a: [40, 0, 0], b: [0, 0, 40], tex: 0, per: 3 }, { o: [-4, -5, -5], a: [0, 0, 25], b: [0, 6.6, 0], tex: 1, per: 2.6 }, { o: [5, -4, -5], a: [0, 0, 30], b: [0, 5.6, 0], tex: 2, per: 4 }, { o: [-20, -7, 14], a: [40, 0, 0], b: [0, 8.6, 0], tex: 3, per: 5 }, ...box(-2.2, 6, 1.2, 1.1, 1, 2), ...box(1.6, 4.2, 0.8, 0.8, 0.8, 1)];
const people: Flat[] = [{ o: [-3.4, -0.15, 4.4], a: [0.62, 0, 0], b: [0, 1.75, 0], tex: 2, per: 1, walk: [1.1, 0, 0.05] }, { o: [1.7, -0.1, 7], a: [0.6, 0, 0], b: [0, 1.7, 0], tex: 3, per: 1.2, walk: [-0.5, 0, 0.3] }];
/** A hand: slow sway and a fast tremble. */
const hand = (t: number, k: number, s: number) => Math.sin(t * 2.1 + s) * 0.6 * k + Math.sin(t * 5.3 + s * 2.7) * 0.25 * k + Math.sin(t * 13.7 + s * 5.1) * 0.08 * k + Math.sin(t * 29 + s * 1.7) * 0.03 * k;
const held = (t: number, m: number, r: number) => ({ x: hand(t, m, 1), y: hand(t, m * 0.7, 2), z: hand(t, m * 0.7, 3), yaw: hand(t, r, 4), pitch: hand(t, r, 5), roll: hand(t, r * 0.5, 6) });
const deg = Math.PI / 180;
export const clips: Clip[] = [
  { name: 'handheld, standing', f: 0.74, n: 150, walls: street, blur: 0, noise: 3, at: (t) => { const h = held(t, 0.06, 1.6 * deg); return { eye: [h.x, h.y, h.z], yaw: 0.05 + h.yaw, pitch: 0.1 + h.pitch, roll: h.roll }; } },
  { name: 'handheld pan', f: 0.92, n: 150, walls: street, blur: 0.3, noise: 3, at: (t) => { const h = held(t, 0.03, 0.8 * deg), a = -0.45 + 0.9 * (t / 5); return { eye: [0.45 * Math.sin(a) + h.x, h.y, 0.45 * Math.cos(a) + h.z], yaw: a + h.yaw, pitch: 0.12 + h.pitch, roll: h.roll }; } },
  { name: 'walking forward', f: 0.7, n: 150, walls: street, blur: 0.3, noise: 3, at: (t) => { const h = held(t, 0.03, 1.2 * deg); return { eye: [0.3 + 0.03 * Math.sin(t * 5.6) + h.x, 0.03 * Math.sin(t * 11.2) + h.y, 0.75 * t], yaw: h.yaw, pitch: 0.1 + h.pitch, roll: h.roll }; } },
  { name: 'tripod, turning only', f: 0.95, n: 150, walls: street, blur: 0.3, noise: 3, at: (t) => ({ eye: [0, 0, 0], yaw: -0.35 + 0.7 * (0.5 - Math.cos(t * 0.628) / 2), pitch: 0.1 + 0.05 * Math.sin(t * 1.3), roll: 0 }) },
  { name: 'fast shake with blur', f: 0.86, n: 150, walls: street, blur: 0.6, noise: 5, at: (t) => { const h = held(t * 1.8, 0.09, 3.2 * deg); return { eye: [h.x + 0.1 * t, h.y, h.z + 0.25 * t], yaw: h.yaw, pitch: 0.1 + h.pitch, roll: h.roll }; } },
  { name: 'going round a box', f: 0.62, n: 150, walls: street, blur: 0.3, noise: 3, at: (t) => { const h = held(t, 0.03, 1 * deg), a = -0.6 + 0.24 * t; return { eye: [-1.6 - 3.2 * Math.sin(a) + h.x, -0.1 + h.y, 6.5 - 3.6 * Math.cos(a) + h.z], yaw: a + h.yaw, pitch: 0.18 + h.pitch, roll: h.roll }; } },
  { name: 'walking, people passing', f: 1.2, n: 150, walls: [...street, ...people], blur: 0.3, noise: 3, at: (t) => { const h = held(t, 0.03, 1.2 * deg); return { eye: [0.03 * Math.sin(t * 5.6) + h.x, 0.03 * Math.sin(t * 11.2) + h.y, 0.4 * t], yaw: h.yaw, pitch: 0.1 + h.pitch, roll: h.roll }; } },
  { name: 'tripod, no movement', f: 0.8, n: 150, walls: [...street, ...people], blur: 0.3, noise: 3, at: () => ({ eye: [0, 0, 0], yaw: 0.05, pitch: 0.1, roll: 0 }) },
  { name: 'one flat wall', f: 1.05, n: 150, walls: [{ o: [-12, -8, 3.4], a: [24, 0, 3], b: [0, 14, 0], tex: 2, per: 3.4 }], blur: 0.3, noise: 3, at: (t) => { const h = held(t, 0.05, 1.5 * deg); return { eye: [-0.8 + 0.32 * t + h.x, h.y, h.z], yaw: h.yaw - 0.1, pitch: h.pitch, roll: h.roll }; } },
];
