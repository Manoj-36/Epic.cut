// From the ways of a few hundred corners to the camera: where it was, where it looked and what lens it had, in every picture,
// and where the corners are in space. Only sums; no picture is needed.
//
// How: 1. The camera is first taken to turn only. When that explains the ways, it stays at that: a tripod or a turn on the spot
// shows no depth, and nothing is made up. 2. Otherwise two far apart pictures are set against each other from many beginnings and
// with several lenses, and the one that explains most other pictures too is kept. 3. From there picture after picture is added.
// All cameras, points and the lens are then put right together (bundle adjustment). 4. The pictures between are placed last.
// Points are four numbers (x, y, z, w) of length 1, so a hill far away (w near 0) is as easy as a stone at one's feet. What does
// not fit, such as people walking, loses its vote bit by bit.
import { type Quat, quatOf, rowsOfQuat } from '../../core/space.ts';
import type { Trails } from './trails';

/** Pictures are measured from their middle in units of the longer side. A camera takes a point p to turn * p + place * w. */
export interface Pose { r: number[]; t: number[] } // r: nine numbers, rows
export type Kind = 'moves' | 'turns' | 'still';
export interface Solved { kind: Kind; f: number; poses: Pose[]; sure: number[]; points: { p: number[]; seen: number; err: number; n: number; from?: number; to?: number }[]; err: number; whole: [number, number][] } // sure: 0..1 for each picture; err in points of 720; seen: number of the trail; from, to: first and last picture it was seen in, where that is known; whole: stretches (first and last picture) through which places hold together

type Obs = { c: number; p: number; u: number; v: number };
const I3 = () => [1, 0, 0, 0, 1, 0, 0, 0, 1];
export const mul3 = (a: number[], b: number[]) => { const o = new Array<number>(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return o; };
export const turnBy = (x: number, y: number, z: number): number[] => { const a = Math.hypot(x, y, z), s = a < 1e-9 ? 1 : Math.sin(a) / a, c = a < 1e-9 ? 0.5 : (1 - Math.cos(a)) / (a * a), k = Math.cos(a); return [k + c * x * x, c * x * y - s * z, c * x * z + s * y, c * x * y + s * z, k + c * y * y, c * y * z - s * x, c * x * z - s * y, c * y * z + s * x, k + c * z * z]; };
const back = (r: number[]) => [r[0], r[3], r[6], r[1], r[4], r[7], r[2], r[5], r[8]];
/** The camera's place in space. */
export const eye = ({ r, t }: Pose) => [-(r[0] * t[0] + r[3] * t[1] + r[6] * t[2]), -(r[1] * t[0] + r[4] * t[1] + r[7] * t[2]), -(r[2] * t[0] + r[5] * t[1] + r[8] * t[2])];
const copy = (p: Pose): Pose => ({ r: [...p.r], t: [...p.t] });
const median = (l: number[]) => { if (!l.length) return 0; const s = Float64Array.from(l).sort(); return s[s.length >> 1]; };
/** Solves S x = b in place for a symmetric positive S, n by n. False when it cannot be. What is empty at the left of a row stays empty and is left out: pictures far apart share no corners. */
const cholesky = (S: Float64Array, b: Float64Array, n: number): boolean => {
  const first = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const I = i * n; let a = 0; while (a < i && S[I + a] === 0) a++; first[i] = a;
    for (let j = a; j < i; j++) { const J = j * n; let v = S[I + j], k = Math.max(a, first[j]); for (; k < j - 3; k += 4) v -= S[I + k] * S[J + k] + S[I + k + 1] * S[J + k + 1] + S[I + k + 2] * S[J + k + 2] + S[I + k + 3] * S[J + k + 3]; for (; k < j; k++) v -= S[I + k] * S[J + k]; S[I + j] = v / S[J + j]; }
    let d = S[I + i]; for (let k = a; k < i; k++) d -= S[I + k] * S[I + k]; if (!(d > 0)) return false; S[I + i] = Math.sqrt(d);
  }
  for (let i = 0; i < n; i++) { let v = b[i]; for (let k = first[i]; k < i; k++) v -= S[i * n + k] * b[k]; b[i] = v / S[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { const v = (b[i] /= S[i * n + i]); for (let k = first[i]; k < i; k++) b[k] -= S[i * n + k] * v; }
  return true;
};
const FAR = 9; // what a point behind the camera counts as being off, in picture sides

// ---------- everything at once ----------
interface Bundle { f: number; cams: Pose[]; pts: number[][]; obs: Obs[] }
interface How { rounds: number; turnOnly?: boolean; lens?: boolean; hold?: (c: number) => boolean; tight?: number; guess?: number; enough?: number } // lens: f may move; hold: cameras that stay, usually the first; tight: smallest spread, in picture sides
const offs = (B: Bundle, out?: Float64Array): Float64Array => {
  const e = out ?? new Float64Array(B.obs.length); for (let i = 0; i < e.length; i++) { const o = B.obs[i], { r, t } = B.cams[o.c], [x, y, z, w] = B.pts[o.p], Z = r[6] * x + r[7] * y + r[8] * z + t[2] * w; if (Z < 1e-6) { e[i] = FAR; continue; } e[i] = Math.hypot((B.f * (r[0] * x + r[1] * y + r[2] * z + t[0] * w)) / Z - o.u, (B.f * (r[3] * x + r[4] * y + r[5] * z + t[1] * w)) / Z - o.v); } return e;
};
const spread = (e: Float64Array, tight: number) => Math.max(tight, 1.48 * median(Array.from(e)));
/** What a miss of e costs: grows like its square at first, then hardly any more. */
const costOf = (e: Float64Array, s: number) => { let c = 0; const k = 1 / (4 * s * s); for (let i = 0; i < e.length; i++) c += Math.log1p(e[i] * e[i] * k); return c; };

const adjust = (B: Bundle, how: How): number => {
  const C = B.cams.length, P = B.pts.length, N = 6 * C + 1, hold = how.hold ?? ((c: number) => c === 0), tight = how.tight ?? 0.0003, by: number[][] = B.pts.map(() => []); B.obs.forEach((o, i) => by[o.p].push(i));
  let e = offs(B), s = spread(e, tight), cost = costOf(e, s), damp = 1e-4; const lens0 = how.guess ?? B.f;
  const S = new Float64Array(N * N), g = new Float64Array(N), M = B.obs.length, W = new Float64Array(M * 21), V = new Float64Array(P * 6), gp = new Float64Array(P * 3), bases = new Float64Array(P * 12), Y = new Float64Array(M * 21), jp = new Float64Array(8), jc = new Float64Array(12);
  for (let round = 0; round < how.rounds; round++) {
    S.fill(0); g.fill(0); W.fill(0); V.fill(0); gp.fill(0); const f = B.f, k = 1 / (4 * s * s), WF = new Float64Array(P * 3); let ff = 0, gf = 0;
    for (let p = 0; p < P; p++) {
      // three directions at right angles to the point, to move it in
      const q = B.pts[p], b = p * 12; { const n = q[3] >= 0 ? 1 : -1, v = [q[0], q[1], q[2], q[3] + n], h = 2 / (v[0] ** 2 + v[1] ** 2 + v[2] ** 2 + v[3] ** 2); for (let c = 0; c < 3; c++) for (let a = 0; a < 4; a++) bases[b + a * 3 + c] = (a === c ? 1 : 0) - h * v[a] * v[c]; }
      for (const i of by[p]) {
        const o = B.obs[i], { r, t } = B.cams[o.c], x = r[0] * q[0] + r[1] * q[1] + r[2] * q[2], y = r[3] * q[0] + r[4] * q[1] + r[5] * q[2], z = r[6] * q[0] + r[7] * q[1] + r[8] * q[2], X = x + t[0] * q[3], Yy = y + t[1] * q[3], Z = z + t[2] * q[3]; if (Z < 1e-6) continue;
        const a = f / Z, bx = X / Z, bz = Yy / Z, eu = f * bx - o.u, ev = f * bz - o.v, w = k / (1 + (eu * eu + ev * ev) * k);
        // by the camera's turn and place
        jc[0] = -a * bx * y; jc[1] = a * (z + bx * x); jc[2] = -a * y; jc[3] = a; jc[4] = 0; jc[5] = -a * bx; jc[6] = -a * (z + bz * y); jc[7] = a * bz * x; jc[8] = a * x; jc[9] = 0; jc[10] = a; jc[11] = -a * bz;
        if (how.turnOnly) jc[3] = jc[5] = jc[10] = jc[11] = 0; else for (const c of [3, 4, 5, 9, 10, 11]) jc[c] *= q[3];
        // by the point
        const m0 = a * (r[0] - bx * r[6]), m1 = a * (r[1] - bx * r[7]), m2 = a * (r[2] - bx * r[8]), m3 = a * (t[0] - bx * t[2]), n0 = a * (r[3] - bz * r[6]), n1 = a * (r[4] - bz * r[7]), n2 = a * (r[5] - bz * r[8]), n3 = a * (t[1] - bz * t[2]);
        for (let c = 0; c < 3; c++) { jp[c] = m0 * bases[b + c] + m1 * bases[b + 3 + c] + m2 * bases[b + 6 + c] + m3 * bases[b + 9 + c]; jp[c + 4] = n0 * bases[b + c] + n1 * bases[b + 3 + c] + n2 * bases[b + 6 + c] + n3 * bases[b + 9 + c]; }
        const lx = bx, ly = bz, at = o.c * 6; ff += w * (lx * lx + ly * ly); gf += w * (lx * eu + ly * ev);
        for (let c = 0; c < 6; c++) { g[at + c] += w * (jc[c] * eu + jc[c + 6] * ev); for (let d = 0; d <= c; d++) S[(at + c) * N + at + d] += w * (jc[c] * jc[d] + jc[c + 6] * jc[d + 6]); S[(N - 1) * N + at + c] += w * (lx * jc[c] + ly * jc[c + 6]); for (let d = 0; d < 3; d++) W[i * 21 + c * 3 + d] = w * (jc[c] * jp[d] + jc[c + 6] * jp[d + 4]); }
        for (let c = 0, n = 0; c < 3; c++) { gp[p * 3 + c] += w * (jp[c] * eu + jp[c + 4] * ev); WF[p * 3 + c] += w * (lx * jp[c] + ly * jp[c + 4]); for (let d = 0; d <= c; d++, n++) V[p * 6 + n] += w * (jp[c] * jp[d] + jp[c + 4] * jp[d + 4]); }
      }
    }
    S[N * N - 1] = ff; g[N - 1] = gf;
    const keepS = S.slice(), keepG = g.slice(); let won = false;
    for (let go = 0; go < 4 && !won; go++) {
      S.set(keepS); g.set(keepG); const Vi = new Float64Array(P * 6);
      for (let p = 0; p < P; p++) {
        const o = p * 6, l = 1 + damp, a = V[o] * l + 1e-9, b = V[o + 1], c = V[o + 2] * l + 1e-9, d = V[o + 3], e2 = V[o + 4], h = V[o + 5] * l + 1e-9, A = c * h - e2 * e2, D = d * e2 - b * h, E = b * e2 - c * d, det = a * A + b * D + d * E; if (!(Math.abs(det) > 1e-30)) continue;
        const i0 = A / det, i1 = D / det, i2 = (a * h - d * d) / det, i3 = E / det, i4 = (b * d - a * e2) / det, i5 = (a * c - b * b) / det; Vi[o] = i0; Vi[o + 1] = i1; Vi[o + 2] = i2; Vi[o + 3] = i3; Vi[o + 4] = i4; Vi[o + 5] = i5;
        const G0 = gp[p * 3], G1 = gp[p * 3 + 1], G2 = gp[p * 3 + 2], F0 = WF[p * 3], F1 = WF[p * 3 + 1], F2 = WF[p * 3 + 2], l0 = F0 * i0 + F1 * i1 + F2 * i3, l1 = F0 * i1 + F1 * i2 + F2 * i4, l2 = F0 * i3 + F1 * i4 + F2 * i5, L = by[p];
        S[N * N - 1] -= l0 * F0 + l1 * F1 + l2 * F2; g[N - 1] -= l0 * G0 + l1 * G1 + l2 * G2;
        for (let m = 0; m < L.length; m++) {
          const i = L[m] * 21, at = B.obs[L[m]].c * 6;
          for (let c = 0; c < 6; c++) { const w0 = W[i + c * 3], w1 = W[i + c * 3 + 1], w2 = W[i + c * 3 + 2], y0 = w0 * i0 + w1 * i1 + w2 * i3, y1 = w0 * i1 + w1 * i2 + w2 * i4, y2 = w0 * i3 + w1 * i4 + w2 * i5; Y[i + c * 3] = y0; Y[i + c * 3 + 1] = y1; Y[i + c * 3 + 2] = y2; g[at + c] -= y0 * G0 + y1 * G1 + y2 * G2; S[(N - 1) * N + at + c] -= y0 * F0 + y1 * F1 + y2 * F2; }
          for (let n = 0; n <= m; n++) { const j = L[n] * 21, to = B.obs[L[n]].c * 6, one = at >= to, hi = one ? at : to, lo = one ? to : at, yi = one ? i : j, wj = one ? j : i; for (let c = 0; c < 6; c++) { const y0 = Y[yi + c * 3], y1 = Y[yi + c * 3 + 1], y2 = Y[yi + c * 3 + 2], row = (hi + c) * N + lo, top = hi === lo ? c + 1 : 6; for (let d = 0; d < top; d++) S[row + d] -= y0 * W[wj + d * 3] + y1 * W[wj + d * 3 + 1] + y2 * W[wj + d * 3 + 2]; } }
        }
      }
      for (let c = 0; c < C; c++) for (let d = 0; d < 6; d++) { const i = c * 6 + d, o = i * N + i; if (hold(c) || (how.turnOnly && d > 2)) { for (let j = 0; j < i; j++) S[i * N + j] = 0; for (let j = i + 1; j < N; j++) S[j * N + i] = 0; S[o] = 1; g[i] = 0; } else S[o] = S[o] + damp * keepS[o] + 1e-7; }
      { const i = N - 1, o = i * N + i; if (!how.lens) { for (let j = 0; j < i; j++) S[i * N + j] = 0; S[o] = 1; g[i] = 0; } else { const pull = 1 / (0.35 * lens0) ** 2; S[o] += damp * ff + pull; g[i] += pull * (B.f - lens0); } }
      if (!cholesky(S, g, N)) { damp = Math.max(damp * 10, 1e-6); continue; }
      const T: Bundle = { f: B.f - g[N - 1], obs: B.obs, cams: B.cams.map((c, i) => { const o = i * 6; return hold(i) ? c : { r: mul3(turnBy(-g[o], -g[o + 1], -g[o + 2]), c.r), t: [c.t[0] - g[o + 3], c.t[1] - g[o + 4], c.t[2] - g[o + 5]] }; }), pts: new Array(P) };
      if (!(T.f > 0.2 && T.f < 6)) { damp *= 10; continue; }
      for (let p = 0; p < P; p++) {
        let d0 = -gp[p * 3] + WF[p * 3] * g[N - 1], d1 = -gp[p * 3 + 1] + WF[p * 3 + 1] * g[N - 1], d2 = -gp[p * 3 + 2] + WF[p * 3 + 2] * g[N - 1];
        for (const i of by[p]) { const at = B.obs[i].c * 6, o = i * 21; for (let c = 0; c < 6; c++) { const q = g[at + c]; d0 += W[o + c * 3] * q; d1 += W[o + c * 3 + 1] * q; d2 += W[o + c * 3 + 2] * q; } }
        const o = p * 6, x0 = Vi[o] * d0 + Vi[o + 1] * d1 + Vi[o + 3] * d2, x1 = Vi[o + 1] * d0 + Vi[o + 2] * d1 + Vi[o + 4] * d2, x2 = Vi[o + 3] * d0 + Vi[o + 4] * d1 + Vi[o + 5] * d2, q = B.pts[p], b = p * 12, n = [0, 1, 2, 3].map((a) => q[a] + bases[b + a * 3] * x0 + bases[b + a * 3 + 1] * x1 + bases[b + a * 3 + 2] * x2);
        if (how.turnOnly || n[3] < 0) n[3] = 0; const l = Math.hypot(n[0], n[1], n[2], n[3]); T.pts[p] = l > 1e-12 ? n.map((a) => a / l) : q;
      }
      const e2 = offs(T), c2 = costOf(e2, s);
      if (c2 < cost) { const gain = (cost - c2) / cost; B.f = T.f; B.cams = T.cams; B.pts = T.pts; e = e2; damp = Math.max(1e-9, damp / 5); won = true; const s2 = spread(e, tight); s = s2 < s ? s2 : s; cost = costOf(e, s); if (gain < (how.enough ?? 1e-5)) return cost; } else damp *= 16;
    }
    if (!won) break;
  }
  return cost;
};

// ---------- one camera against known points ----------
const place = (f: number, from: Pose, pts: number[][], uv: number[][], turnOnly: boolean, rounds = 12): { pose: Pose; fit: number; err: number } => {
  let pose = copy(from), damp = 1e-4; const miss = (q: Pose) => { const e = new Float64Array(pts.length); for (let i = 0; i < e.length; i++) { const p = pts[i], { r, t } = q, Z = r[6] * p[0] + r[7] * p[1] + r[8] * p[2] + t[2] * p[3]; e[i] = Z < 1e-6 ? FAR : Math.hypot((f * (r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + t[0] * p[3])) / Z - uv[i][0], (f * (r[3] * p[0] + r[4] * p[1] + r[5] * p[2] + t[1] * p[3])) / Z - uv[i][1]); } return e; };
  let e = miss(pose), s = spread(e, 0.0004), cost = costOf(e, s); const n = turnOnly ? 3 : 6;
  for (let round = 0; round < rounds; round++) {
    const A = new Float64Array(n * n), b = new Float64Array(n), k = 1 / (4 * s * s), { r, t } = pose, j = new Float64Array(12);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], x = r[0] * p[0] + r[1] * p[1] + r[2] * p[2], y = r[3] * p[0] + r[4] * p[1] + r[5] * p[2], z = r[6] * p[0] + r[7] * p[1] + r[8] * p[2], Z = z + t[2] * p[3]; if (Z < 1e-6) continue; const a = f / Z, X = (x + t[0] * p[3]) / Z, Y = (y + t[1] * p[3]) / Z, eu = f * X - uv[i][0], ev = f * Y - uv[i][1], w = k / (1 + (eu * eu + ev * ev) * k), q = a * p[3];
      j[0] = -a * X * y; j[1] = a * (z + X * x); j[2] = -a * y; j[3] = q; j[4] = 0; j[5] = -q * X; j[6] = -a * (z + Y * y); j[7] = a * Y * x; j[8] = a * x; j[9] = 0; j[10] = q; j[11] = -q * Y;
      for (let c = 0; c < n; c++) { b[c] += w * (j[c] * eu + j[c + 6] * ev); for (let d = 0; d <= c; d++) A[c * n + d] += w * (j[c] * j[d] + j[c + 6] * j[d + 6]); }
    }
    let won = false, gain = 0;
    for (let go = 0; go < 6 && !won; go++) {
      const S = A.slice(), g = b.slice(); for (let c = 0; c < n; c++) S[c * n + c] += damp * A[c * n + c] + 1e-9; if (!cholesky(S, g, n)) { damp *= 10; continue; }
      const q: Pose = { r: mul3(turnBy(-g[0], -g[1], -g[2]), r), t: turnOnly ? t : [t[0] - g[3], t[1] - g[4], t[2] - g[5]] }, e2 = miss(q), c2 = costOf(e2, s); if (c2 < cost) { gain = (cost - c2) / cost; pose = q; e = e2; s = Math.min(s, spread(e, 0.0004)); cost = costOf(e, s); damp = Math.max(1e-9, damp / 5); won = true; } else damp *= 8;
    }
    if (!won || gain < 1e-6) break;
  }
  let fit = 0; for (const v of e) if (v < 0.004) fit++; return { pose, fit: pts.length ? fit / pts.length : 0, err: median(Array.from(e)) };
};
/** Where the ways of sight of several pictures meet. Null when it lies behind one of them. */
const meet = (f: number, sees: { q: Pose; u: number; v: number }[]): number[] | null => {
  // the smallest direction of a sum of squares, by turning it around a few times from the first picture's own way of sight
  const A = new Float64Array(16); for (const { q: { r, t }, u, v } of sees) for (const [a, b, c, d] of [[u * r[6] - f * r[0], u * r[7] - f * r[1], u * r[8] - f * r[2], u * t[2] - f * t[0]], [v * r[6] - f * r[3], v * r[7] - f * r[4], v * r[8] - f * r[5], v * t[2] - f * t[1]]]) { const l = [a, b, c, d]; for (let i = 0; i < 4; i++) for (let j = 0; j <= i; j++) A[i * 4 + j] += l[i] * l[j]; }
  const { r, t } = sees[0].q, d = [sees[0].u / f, sees[0].v / f, 1], c = eye({ r, t }); let x = [r[0] * d[0] + r[3] * d[1] + r[6] + c[0] * 0.1, r[1] * d[0] + r[4] * d[1] + r[7] + c[1] * 0.1, r[2] * d[0] + r[5] * d[1] + r[8] + c[2] * 0.1, 0.1];
  const tr = A[0] + A[5] + A[10] + A[15]; for (let k = 0; k < 6; k++) { const S = A.slice(), b = Float64Array.from(x); for (let i = 0; i < 4; i++) S[i * 5] += tr * 1e-10; if (!cholesky(S, b, 4)) return null; const l = Math.hypot(b[0], b[1], b[2], b[3]); x = [b[0] / l, b[1] / l, b[2] / l, b[3] / l]; }
  if (x[3] < 0) x = x.map((a) => -a); const fits = (p: number[]) => sees.every(({ q, u, v }) => { const Z = q.r[6] * p[0] + q.r[7] * p[1] + q.r[8] * p[2] + q.t[2] * p[3]; return Z > 1e-5 && Math.hypot((f * (q.r[0] * p[0] + q.r[1] * p[1] + q.r[2] * p[2] + q.t[0] * p[3])) / Z - u, (f * (q.r[3] * p[0] + q.r[4] * p[1] + q.r[5] * p[2] + q.t[1] * p[3])) / Z - v) < 0.012; });
  if (fits(x)) return x; const far = [r[0] * d[0] + r[3] * d[1] + r[6], r[1] * d[0] + r[4] * d[1] + r[7], r[2] * d[0] + r[5] * d[1] + r[8], 0], l = Math.hypot(far[0], far[1], far[2]); const y = far.map((a) => a / l); return fits(y) ? y : null;
};
/** Turn and direction between two pictures, from every beginning: the best few. Works on a flat wall as well. */
const pairs = (f: number, a: number[][], b: number[][], r0: number[]): { r: number[]; t: number[]; cost: number }[] => {
  const n = a.length, out: { r: number[]; t: number[]; cost: number }[] = [], ends: { r: number[]; t: number[]; cost: number }[] = [], A = a.map(([u, v]) => [u / f, v / f]), Q = b.map(([u, v]) => [u / f, v / f]);
  const off = (r: number[], t: number[], e: Float64Array, J?: Float64Array) => { const E = [t[1] * r[6] - t[2] * r[3], t[1] * r[7] - t[2] * r[4], t[1] * r[8] - t[2] * r[5], t[2] * r[0] - t[0] * r[6], t[2] * r[1] - t[0] * r[7], t[2] * r[2] - t[0] * r[8], t[0] * r[3] - t[1] * r[0], t[0] * r[4] - t[1] * r[1], t[0] * r[5] - t[1] * r[2]];
    for (let i = 0; i < n; i++) { const [x, y] = A[i], [X, Y] = Q[i], l0 = E[0] * x + E[1] * y + E[2], l1 = E[3] * x + E[4] * y + E[5], l2 = E[6] * x + E[7] * y + E[8], m0 = E[0] * X + E[3] * Y + E[6], m1 = E[1] * X + E[4] * Y + E[7], q = Math.sqrt(l0 * l0 + l1 * l1 + m0 * m0 + m1 * m1) + 1e-12; e[i] = (X * l0 + Y * l1 + l2) / q; if (J) J[i] = q; } };
  const T0: number[][] = []; for (let i = 0; i < 13; i++) { const z = 1 - i / 12.5, q = i * 2.39996, s = Math.sqrt(Math.max(0, 1 - z * z)); T0.push([s * Math.cos(q), s * Math.sin(q), z]); }
  const e = new Float64Array(n), e2 = new Float64Array(n), J = Array.from({ length: 5 }, () => new Float64Array(n)), tight = 0.0004 / f, sc = (v: Float64Array) => { const m = Float64Array.from(v, Math.abs); return m; };
  for (const start of T0) {
    let r = [...r0], t = start, damp = 1e-3; off(r, t, e); let s = Math.max(tight, 1.48 * median(Array.from(sc(e)))), cost = costOf(e, s);
    for (let round = 0; round < 14; round++) {
      const h = 1e-5, p = Math.abs(t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], a1 = [t[1] * p[2] - t[2] * p[1], t[2] * p[0] - t[0] * p[2], t[0] * p[1] - t[1] * p[0]], l = Math.hypot(...a1), u = a1.map((q) => q / l), v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], moved = (d: ArrayLike<number>) => { const q = [0, 1, 2].map((i) => t[i] + u[i] * d[3] + v[i] * d[4]), m = Math.hypot(...q); return { r: mul3(turnBy(d[0], d[1], d[2]), r), t: q.map((x) => x / m) }; };
      for (let c = 0; c < 5; c++) { const d = [0, 0, 0, 0, 0]; d[c] = h; const q = moved(d); off(q.r, q.t, J[c]); for (let i = 0; i < n; i++) J[c][i] = (J[c][i] - e[i]) / h; }
      const N = new Float64Array(25), g = new Float64Array(5), k = 1 / (4 * s * s); for (let i = 0; i < n; i++) { const w = k / (1 + e[i] * e[i] * k); for (let c = 0; c < 5; c++) { g[c] += w * J[c][i] * e[i]; for (let d = 0; d <= c; d++) N[c * 5 + d] += w * J[c][i] * J[d][i]; } }
      let won = false; for (let go = 0; go < 5 && !won; go++) { const S = N.slice(), b2 = g.slice(); for (let c = 0; c < 5; c++) S[c * 6] += damp * N[c * 6] + 1e-9; if (!cholesky(S, b2, 5)) { damp *= 10; continue; } const q = moved(b2.map((x) => -x)); off(q.r, q.t, e2); const c2 = costOf(e2, s); if (c2 < cost) { r = q.r; t = q.t; e.set(e2); s = Math.min(s, Math.max(tight, 1.48 * median(Array.from(sc(e))))); const was = cost; cost = costOf(e, s); damp = Math.max(1e-9, damp / 5); won = true; if ((was - c2) / was < 1e-5) round = 99; } else damp *= 10; }
      if (!won) break;
    }
    if (!ends.some((o) => Math.abs(o.t[0] * t[0] + o.t[1] * t[1] + o.t[2] * t[2]) > 0.99)) ends.push({ r, t, cost: costOf(e, tight * 1.5) });
  }
  for (const { r, t, cost } of ends.sort((x, y) => x.cost - y.cost).slice(0, 4)) for (const q of [t, t.map((x) => -x)]) { // of the two sides, the one that has the points in front
    let front = 0, of = 0; const every = Math.max(1, Math.floor(n / 40)); for (let i = 0; i < n; i += every) { of++; if (meet(f, [{ q: { r: I3(), t: [0, 0, 0] }, u: a[i][0], v: a[i][1] }, { q: { r, t: q.map((x) => x * 0.2) }, u: b[i][0], v: b[i][1] }])?.[3]) front++; }
    if (front > of * 0.4) out.push({ r, t: q.map((x) => x * 0.2), cost: cost - 0.2 * n * (front / of) });
  }
  return out.sort((x, y) => x.cost - y.cost);
};

/** Where hardly any corner is seen on both sides of a moment, or the camera seems to leap while few are, places before and after do not belong together. */
const holds = (kind: Kind, poses: Pose[], sure: number[], trails: { from: number; xy: number[] }[]): [number, number][] => {
  const n = poses.length, B = 8, link = new Array<number>(n).fill(0), eyes = poses.map(eye), step = (i: number) => (i < B ? 0 : Math.hypot(...[0, 1, 2].map((k) => eyes[i][k] - eyes[i - B][k]))); for (const t of trails) for (let i = t.from + B; i < t.from + t.xy.length / 2; i++) link[i]++;
  const usual = median(link.slice(B)), pace = median(eyes.map((_, i) => step(i)).slice(B)), out: [number, number][] = []; let from = -1;
  for (let i = 0; i <= n; i++) { const ok = i < n && sure[i] > 0.3 && (i < B || (link[i] >= Math.max(8, usual * 0.2) && !(kind === 'moves' && link[i] < usual * 0.6 && step(i) > 4 * pace))); if (ok && from < 0) from = i; else if (!ok && from >= 0) { if (i - from >= 15) out.push([from, i - 1]); from = -1; } }
  // A moment too shaken or blurred to be sure of, with enough corners seen both before and after it: places go on together. The camera goes evenly over it.
  for (let k = 0; k + 1 < out.length; ) {
    const a = out[k][1], b = out[k + 1][0], over = trails.filter((t) => t.from <= a && t.from + t.xy.length / 2 > b).length, way = Math.hypot(...[0, 1, 2].map((m) => eyes[b][m] - eyes[a][m]));
    if (b - a > 13 || over < Math.max(8, usual * 0.2) || (kind === 'moves' && way > (3 * pace * (b - a)) / B)) { k++; continue; }
    const p = quatOf(poses[a].r), q = quatOf(poses[b].r), same = p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3] < 0 ? -1 : 1; for (let i = a + 1; i < b; i++) if (sure[i] <= 0.3) { const m = (i - a) / (b - a), z = p.map((v, x) => v + (q[x] * same - v) * m), l = Math.hypot(...z), r = rowsOfQuat(z.map((v) => v / l) as Quat), e = eyes[a].map((v, x) => v + (eyes[b][x] - v) * m); poses[i] = { r, t: [0, 1, 2].map((x) => -(r[x * 3] * e[0] + r[x * 3 + 1] * e[1] + r[x * 3 + 2] * e[2])) }; }
    out.splice(k, 2, [out[k][0], out[k + 1][1]]);
  }
  return out;
};

// ---------- the whole clip ----------
export interface Wish { f?: number; tell?: (part: number) => void; stop?: () => boolean; log?: (s: string) => void }
export const LENS = 0.8; // the usual lens of a phone, in long sides of the picture

export const solve = (T: Trails, wish: Wish = {}): Solved => {
  const side = Math.max(T.w, T.h), pt = 720 / Math.min(T.w, T.h), toPt = side * pt, n = T.n, list = T.list.filter((t) => t.xy.length >= 8), log = wish.log ?? (() => {});
  const at = (t: { from: number; xy: number[] }, i: number): [number, number] | null => { const k = (i - t.from) * 2; return k >= 0 && k < t.xy.length ? [(t.xy[k] + 0.5 - T.w / 2) / side, (t.xy[k + 1] + 0.5 - T.h / 2) / side] : null; };
  const seen: number[][] = Array.from({ length: n }, () => []); list.forEach((t, j) => { for (let i = 0; i < t.xy.length / 2; i++) seen[t.from + i]?.push(j); });
  const none: Solved = { kind: 'still', f: wish.f ?? LENS, poses: Array.from({ length: n }, () => ({ r: I3(), t: [0, 0, 0] })), sure: new Array(n).fill(0), points: [], err: 99, whole: [] };
  if (n < 2 || list.length < 12) return none;
  // the pictures that count: a new one when enough has moved or too many corners are gone
  const keys = [0]; const step = 0.035;
  for (let i = 1; i < n; i++) { const k = keys[keys.length - 1], both = seen[i].filter((j) => at(list[j], k)), d = median(both.map((j) => { const p = at(list[j], k)!, q = at(list[j], i)!; return Math.hypot(p[0] - q[0], p[1] - q[1]); })); if (d > step || both.length < seen[k].length * 0.6 || i - k >= 30) keys.push(i); }
  if (keys[keys.length - 1] !== n - 1) keys.push(n - 1);
  const both = (a: number, b: number) => seen[keys[a]].filter((j) => at(list[j], keys[b])), K = keys.length;
  const bundle = (f: number, cams: (Pose | null)[], X: Map<number, number[]>, near?: (k: number) => boolean): { B: Bundle; c: number[]; p: number[] } => { const c: number[] = [], p = near ? [...new Set(keys.flatMap((i, k) => (cams[k] && near(k) ? seen[i].filter((j) => X.has(j)) : [])))] : [...X.keys()], to = new Map(p.map((j, i) => [j, i])), obs: Obs[] = []; cams.forEach((q, k) => { if (!q || (near && !near(k))) return; const m = c.length; c.push(k); for (const j of seen[keys[k]]) { const i = to.get(j); if (i === undefined) continue; const [u, v] = at(list[j], keys[k])!; obs.push({ c: m, p: i, u, v }); } }); return { B: { f, cams: c.map((k) => cams[k]!), pts: p.map((j) => X.get(j)!), obs }, c, p }; };
  const put = (o: { B: Bundle; c: number[]; p: number[] }, cams: (Pose | null)[], X: Map<number, number[]>) => { o.c.forEach((k, i) => (cams[k] = o.B.cams[i])); o.p.forEach((j, i) => X.set(j, o.B.pts[i])); return o.B.f; };

  // 1. turning only
  const ray = (f: number, q: Pose, u: number, v: number) => { const { r } = q, d = [u / f, v / f, 1], x = [0, 1, 2].map((i) => r[i] * d[0] + r[i + 3] * d[1] + r[i + 6] * d[2]), l = Math.hypot(...x); return [x[0] / l, x[1] / l, x[2] / l, 0]; };
  const turning = (f0: number) => {
    const cams: Pose[] = [{ r: I3(), t: [0, 0, 0] }], X = new Map<number, number[]>();
    for (let k = 0; k < K; k++) { if (k) { const js = seen[keys[k]].filter((j) => X.has(j)); cams.push(js.length < 6 ? copy(cams[k - 1]) : place(f0, cams[k - 1], js.map((j) => X.get(j)!), js.map((j) => at(list[j], keys[k])!), true).pose); } for (const j of seen[keys[k]]) if (!X.has(j) && (k < K - 1 ? at(list[j], keys[k + 1]) : false)) { const p = at(list[j], keys[k])!; X.set(j, ray(f0, cams[k], p[0], p[1])); } }
    const o = bundle(f0, cams, X); adjust(o.B, { rounds: 12, turnOnly: true, lens: !wish.f, guess: LENS, enough: 3e-4 }); const e = offs(o.B); return { o, cams, X, f: o.B.f, err: median(Array.from(e)) * toPt, high: Array.from(e).sort((a, b) => a - b)[Math.floor(e.length * 0.7)] * toPt };
  };
  const t0 = performance.now(), clock = () => `${((performance.now() - t0) / 1000).toFixed(1)} s`; const flat = turning(wish.f ?? LENS); put(flat.o, flat.cams, flat.X); wish.tell?.(0.15); log(`turning only: off by ${flat.err.toFixed(2)} (70%: ${flat.high.toFixed(2)}), lens ${flat.f.toFixed(2)}, ${K} keys`);

  const finish = (kind: Kind, f: number, cams: (Pose | null)[], X: Map<number, number[]>): Solved => {
    const poses: Pose[] = [], sure: number[] = [], errs: number[] = [], miss = new Map<number, number[]>(); let last = cams.find((c) => c) ?? none.poses[0];
    for (let i = 0; i < n; i++) {
      const k = keys.indexOf(i); if (k >= 0 && cams[k]) last = cams[k]!;
      const js = seen[i].filter((j) => X.has(j)); if (js.length < 8) { poses.push(copy(last)); sure.push(0); continue; }
      const P = js.map((j) => X.get(j)!), uv = js.map((j) => at(list[j], i)!), o = place(f, last, P, uv, kind !== 'moves'); poses.push(o.pose); last = o.pose; const good = Math.min(1, js.length / 40) * o.fit; sure.push(good); errs.push(o.err * toPt);
      js.forEach((j, m) => { const { r, t } = o.pose, p = P[m], Z = r[6] * p[0] + r[7] * p[1] + r[8] * p[2] + t[2] * p[3], e = Z < 1e-6 ? 99 : Math.hypot((f * (r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + t[0] * p[3])) / Z - uv[m][0], (f * (r[3] * p[0] + r[4] * p[1] + r[5] * p[2] + t[1] * p[3])) / Z - uv[m][1]) * toPt; (miss.get(j) ?? miss.set(j, []).get(j)!).push(e); });
    }
    const points = [...X].flatMap(([j, p]) => { const m = miss.get(j); return m && m.length > 5 ? [{ p, seen: T.list.indexOf(list[j]), err: median(m), n: m.length }] : []; }); return { kind, f, poses, sure, points, err: median(errs), whole: holds(kind, poses, sure, [...X.keys()].map((j) => list[j])) };
  };
  const walked = median(keys.slice(1).map((_, k) => { const js = both(k, k + 1); return median(js.map((j) => { const p = at(list[j], keys[k])!, q = at(list[j], keys[k + 1])!; return Math.hypot(p[0] - q[0], p[1] - q[1]) * toPt; })); }));
  const turns = () => finish(walked < 1 && K <= Math.ceil(n / 30) + 1 ? 'still' : 'turns', flat.f, flat.cams, flat.X);
  if (flat.err < 0.7 && flat.high < 1.3) { wish.tell?.(1); return turns(); }

  // 2. two pictures that show most depth: what a turn alone cannot explain between them
  const cand: { a: number; b: number; far: number; js: number[]; r: number[] }[] = [];
  for (let a = 0; a < K; a++) for (let b = a + 1; b < K; b++) { const js = both(a, b); if (js.length < Math.max(24, seen[keys[a]].length * 0.3)) { if (b > a + 1) break; continue; } const pa = js.map((j) => { const p = at(list[j], keys[a])!; return ray(flat.f, { r: I3(), t: [0, 0, 0] }, p[0], p[1]); }), pb = js.map((j) => at(list[j], keys[b])!), q = place(flat.f, { r: mul3(flat.cams[b]!.r, back(flat.cams[a]!.r)), t: [0, 0, 0] }, pa, pb, true, 6); cand.push({ a, b, far: Math.min(q.err * toPt, 14) * Math.sqrt(Math.min(1, js.length / 100)), js, r: q.pose.r }); }
  cand.sort((x, y) => y.far - x.far); if (!cand.length) return turns();
  const firsts = [cand[0]]; for (const c of cand) if (firsts.length < 3 && firsts.every((x) => Math.abs(x.a - c.a) + Math.abs(x.b - c.b) > Math.max(2, K / 5)) && c.far > cand[0].far * 0.5) firsts.push(c);
  let best: { cost: number; f: number; cams: (Pose | null)[]; X: Map<number, number[]> } | null = null;
  /** Points for all corners that are seen in at least two placed pictures and have none yet. */
  const fill = (f: number, cams: (Pose | null)[], X: Map<number, number[]>, only?: number) => { const js = only === undefined ? new Set(keys.flatMap((i, k) => (cams[k] ? seen[i] : []))) : seen[keys[only]]; for (const j of js) { if (X.has(j)) continue; const sees = keys.flatMap((i, k) => { const p = cams[k] && at(list[j], i); return p ? [{ q: cams[k]!, u: p[0], v: p[1] }] : []; }); if (sees.length < 2) continue; const p = meet(f, sees); if (p) X.set(j, p); } };
  const grow = (f: number, cams: (Pose | null)[], X: Map<number, number[]>, rounds: number, least: number): number => { // the next picture beside those that are placed
    for (;;) {
      let to = -1, from = -1, many = 0; for (let k = 0; k < K; k++) if (!cams[k]) { const near = cams[k - 1] ? k - 1 : cams[k + 1] ? k + 1 : -1; if (near < 0) continue; const c = seen[keys[k]].filter((j) => X.has(j)).length; if (c > many) { many = c; to = k; from = near; } }
      if (to < 0 || many < least) return f;
      const js = seen[keys[to]].filter((j) => X.has(j)), P = js.map((j) => X.get(j)!), uv = js.map((j) => at(list[j], keys[to])!); let q = place(f, cams[from]!, P, uv, false);
      // Begun once more from where the camera would be if it went on as before: beside a walker it can seem to stand still. Of two that explain about as much, the steadier one.
      const old = cams[from + from - to]; if (old) {
        const g = eye(old), h = eye(cams[from]!), long = Math.abs(keys[to] - keys[from]) / Math.max(1, Math.abs(keys[from] - keys[from + from - to])), go = [0, 1, 2].map((i) => (h[i] - g[i]) * long), way = Math.hypot(go[0], go[1], go[2]), { r } = cams[from]!, on = [h[0] + go[0], h[1] + go[1], h[2] + go[2]];
        const q2 = place(f, { r, t: [0, 1, 2].map((i) => -(r[i * 3] * on[0] + r[i * 3 + 1] * on[1] + r[i * 3 + 2] * on[2])) }, P, uv, false), worth = (z: typeof q) => { const e = eye(z.pose), d = Math.hypot(e[0] - h[0], e[1] - h[1], e[2] - h[2]); return z.fit - 0.12 * Math.min(1, Math.abs(Math.log((d + 1e-9) / (way + 1e-9))) / 2); }; if (worth(q2) > worth(q)) q = q2;
      }
      cams[to] = q.pose; fill(f, cams, X, to);
      if (rounds) { const way = to - from, o = bundle(f, cams, X, (k) => (to - k) * way >= 0 && (to - k) * way < 9); if (o.c.length > 3) { adjust(o.B, { rounds, enough: 1e-3, hold: (c) => (to - o.c[c]) * way > 5 || o.c.length < 7 && o.c[c] === from - way * 2 }); put(o, cams, X); } }
      if (wish.stop?.()) return f;
    }
  };
  /**
   * How far the camera goes can only be told against places seen before. Where somebody walks along in front of it and little else stays in sight, the sums
   * can take the camera for standing still, and all that follows is worked out a thousand times too small. So at every picture the places seen on both
   * sides of it are measured from either side alone: where they lie nearer or farther from one side by the same share, all that follows is stretched by it.
   */
  const level = (f: number, cams: (Pose | null)[]): boolean => {
    const SIDE = 6;
    const near = (b: number, least: number, wide: number) => {
      const o = eye(cams[b]!), ask = (k0: number, k1: number, j: number) => {
        const sees: { q: Pose; u: number; v: number }[] = []; for (let k = k0; k <= k1; k++) { const p = cams[k] && at(list[j], keys[k]); if (p) sees.push({ q: cams[k]!, u: p[0], v: p[1] }); } if (sees.length < least) return 0;
        const x = meet(f, sees); if (!x || x[3] < 1e-9) return 0; const p = [x[0] / x[3], x[1] / x[3], x[2] / x[3]], way = (q: Pose) => { const c = eye(q), d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], l = Math.hypot(d[0], d[1], d[2]); return d.map((v) => v / l); }, m = way(sees[0].q), n = way(sees[sees.length - 1].q);
        return Math.hypot(m[0] - n[0], m[1] - n[1], m[2] - n[2]) < wide ? 0 : Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]);
      };
      const l: number[] = []; for (const j of seen[keys[b]]) { const A = ask(Math.max(0, b - SIDE), b, j); if (!A) continue; const Z = ask(b, Math.min(K - 1, b + SIDE), j); if (Z) l.push(Math.log(A / Z)); }
      const m = median(l), off = median(l.map((v) => Math.abs(v - m))); return { b, m, off, n: l.length };
    };
    let best: { b: number; m: number; off: number; n: number } | null = null, most = 0;
    for (let b = 2; b < K - 2; b++) {
      if (!cams[b]) continue; let q = near(b, 3, 0.012); if (q.n < 4) q = near(b, 2, 0.006);
      if (Math.abs(q.m) < 0.25 || q.n < (Math.abs(q.m) > 0.8 ? 3 : 8) || q.off > Math.max(0.25, Math.abs(q.m) * 0.2)) continue; const good = (Math.min(q.n, 12) * Math.min(3, Math.abs(q.m))) / (0.05 + q.off); if (good > most) { most = good; best = q; }
    }
    if (!best) return false; const { b, m } = best, o = eye(cams[b]!), s = Math.exp(m);
    for (let k = b + 1; k < K; k++) { const q = cams[k]; if (!q) continue; const e = eye(q), g = [0, 1, 2].map((i) => o[i] + (e[i] - o[i]) * s); cams[k] = { r: q.r, t: [0, 1, 2].map((i) => -(q.r[i * 3] * g[0] + q.r[i * 3 + 1] * g[1] + q.r[i * 3 + 2] * g[2])) }; }
    log(`  after picture ${keys[b]} all is stretched by ${s.toFixed(3)} (${best.n} places, apart by ${best.off.toFixed(2)})`); return true;
  };
  const lenses = wish.f ? [wish.f] : [LENS, 1.1, 0.58, 1.6];
  for (const c of firsts) {
    const A = c.js.map((j) => at(list[j], keys[c.a])!), Q = c.js.map((j) => at(list[j], keys[c.b])!);
    for (const f of c === firsts[0] ? lenses : lenses.slice(0, 1)) for (const h of pairs(f, A, Q, c.r).slice(0, 2)) {
      const cams = new Array<Pose | null>(K).fill(null), X = new Map<number, number[]>(); cams[c.a] = { r: I3(), t: [0, 0, 0] }; cams[c.b] = { r: h.r, t: h.t }; fill(f, cams, X);
      let g = f; const between: number[] = []; for (let k = c.a + 1; k < c.b; k++) between.push(k); const take = between.length > 6 ? between.filter((_, i) => i % Math.ceil(between.length / 6) === 0) : between;
      for (const k of take) { const js = seen[keys[k]].filter((j) => X.has(j)); if (js.length < 12) continue; const s = (k - c.a) / (c.b - c.a), g0: Pose = s < 0.5 ? cams[c.a]! : cams[c.b]!; cams[k] = place(f, g0, js.map((j) => X.get(j)!), js.map((j) => at(list[j], keys[k])!), false).pose; }
      const o = bundle(g, cams, X); adjust(o.B, { rounds: 12, lens: !wish.f, guess: LENS, enough: 2e-3 }); g = put(o, cams, X); const e = offs(o.B), cost = costOf(e, 0.7 / toPt) / e.length + Math.log(g / LENS) ** 2 * 0.02;
      log(`  pair ${keys[c.a]}-${keys[c.b]} lens ${f} -> ${g.toFixed(2)}, ${o.p.length} points, off ${(median(Array.from(e)) * toPt).toFixed(2)}, cost ${cost.toFixed(4)}`);
      if (!best || cost < best.cost) best = { cost, f: g, cams, X };
    }
    wish.tell?.(0.15 + 0.35 * (firsts.indexOf(c) + 1) / firsts.length); if (wish.stop?.()) return none;
  }
  if (!best) return turns();

  // 3. the rest of the clip, then all together
  const { cams, X } = best; let f = best.f; log(`begun after ${clock()}`); f = grow(f, cams, X, K > 40 ? 2 : 4, 12); wish.tell?.(0.7); log(`grown after ${clock()}`);
  for (let go = 0; go < 6 && level(f, cams); go++) { X.clear(); fill(f, cams, X); const o = bundle(f, cams, X); adjust(o.B, { rounds: 10, enough: 1e-3 }); put(o, cams, X); }
  for (let again = 0; again < 2; again++) {
    fill(f, cams, X); const o = bundle(f, cams, X); adjust(o.B, { rounds: again ? 6 : 12, lens: !wish.f, guess: LENS, enough: 5e-4 }); f = put(o, cams, X);
    const e = offs(o.B), of = o.p.map(() => [] as number[]); o.B.obs.forEach((b, i) => of[b.p].push(e[i])); const lim = Math.max(3 / toPt, 4 * median(Array.from(e))); o.p.forEach((j, i) => { if (!of[i].length || median(of[i]) > lim) X.delete(j); }); wish.tell?.(0.7 + 0.12 * (again + 1)); log(`together after ${clock()}, lens ${f.toFixed(3)}, off ${(median(Array.from(e)) * toPt).toFixed(2)}`); if (wish.stop?.()) return none;
  }
  const all = finish('moves', f, cams, X); wish.tell?.(1); log(`moves: off by ${all.err.toFixed(2)}, lens ${f.toFixed(2)}, ${all.points.length} points`);
  return all;
};
