// Takes hiss, hum, fans and traffic out from under a voice, in steps of 480 samples at 48 kHz, 1920 samples late.
// What is voice in each band is judged by RNNoise: features and network after its 0.1.1 sources, written anew in TypeScript
// (Jean-Marc Valin, Mozilla and Xiph.Org, BSD 3-Clause, in full in public/licences.txt). Around it is our own: both sides of a stereo
// sound share one judgement, only what lies under every voice always goes, and the tones of a voice are not drawn over: on real talk with noise that came out closer to the clean voice.
import { Fft } from './fft.ts';

export const FRAME = 480, LATE = 3, DELAY = FRAME * (LATE + 1);
const WIN = 960, HALF = 481, BANDS = 22, CEPS = 8, DELTA = 6, LONGEST = 768, SHORTEST = 60, PITCH = LONGEST + WIN;
const EDGE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 20, 24, 28, 34, 40, 48, 60, 78, 100].map((x) => x * 4);
const fft = new Fft(WIN), window_ = Float64Array.from({ length: WIN }, (_, i) => { const k = i < FRAME ? i : WIN - 1 - i, s = Math.sin((0.5 * Math.PI * (k + 0.5)) / FRAME); return Math.sin(0.5 * Math.PI * s * s); });
const DCT = Float64Array.from({ length: BANDS * BANDS }, (_, i) => { const j = i % BANDS; return Math.cos(((((i / BANDS) | 0) + 0.5) * j * Math.PI) / BANDS) * (j ? 1 : Math.SQRT1_2) * Math.sqrt(2 / BANDS); });

/** How much the logarithm of a band's power sways by mere chance in an even noise. */
const CHANCE = Float64Array.from({ length: BANDS }, (_, b) => 0.43 / Math.sqrt(Math.max(1, (EDGE[Math.min(BANDS - 1, b + 1)] - EDGE[Math.max(0, b - 1)]) * 0.5)));

/** Sums over bands that overlap as triangles. */
const bands = (out: Float64Array, of: (k: number) => number) => {
  out.fill(0);
  for (let b = 0; b < BANDS - 1; b++) { const a = EDGE[b], n = EDGE[b + 1] - a; for (let j = 0; j < n; j++) { const f = j / n, v = of(a + j); out[b] += (1 - f) * v; out[b + 1] += f * v; } }
  out[0] *= 2; out[BANDS - 1] *= 2;
};
const spread = (g: Float64Array, b: Float64Array) => { g.fill(0); for (let i = 0; i < BANDS - 1; i++) { const a = EDGE[i], n = EDGE[i + 1] - a; for (let j = 0; j < n; j++) { const f = j / n; g[a + j] = (1 - f) * b[i] + f * b[i + 1]; } } };

// ---------- the network ----------
interface Dense { w: Float32Array; b: Float32Array; m: number; n: number }
interface Gru extends Dense { u: Float32Array }
export interface Net { dense: Dense; vad: Gru; noise: Gru; gain: Gru; out: Dense; talk: Dense }
export const readNet = (text: string): Net => {
  const raw = atob(text); let at = 0;
  const take = (n: number) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = ((raw.charCodeAt(at++) << 24) >> 24) / 256; return x; };
  const dense = (m: number, n: number): Dense => ({ w: take(m * n), b: take(n), m, n }), gru = (m: number, n: number): Gru => ({ w: take(m * n * 3), u: take(n * n * 3), b: take(n * 3), m, n });
  return { dense: dense(42, 24), vad: gru(24, 24), noise: gru(90, 48), gain: gru(114, 96), out: dense(96, BANDS), talk: dense(24, 1) };
};
const sig = (x: number) => 1 / (1 + Math.exp(-x));
const row = (w: Float32Array, at: number, x: Float32Array, n: number) => { let a = 0, b = 0, i = 0; for (; i + 3 < n; i += 4) { a += w[at + i] * x[i] + w[at + i + 1] * x[i + 1]; b += w[at + i + 2] * x[i + 2] + w[at + i + 3] * x[i + 3]; } for (; i < n; i++) a += w[at + i] * x[i]; return a + b; };
const gru = (g: Gru, s: Float32Array, x: Float32Array) => {
  const { m, n, w, u, b } = g, z = new Float32Array(n), h = new Float32Array(n), rs = new Float32Array(n);
  for (let i = 0; i < n; i++) z[i] = sig(b[i] + row(w, i * m, x, m) + row(u, i * n, s, n));
  for (let i = 0; i < n; i++) rs[i] = s[i] * sig(b[n + i] + row(w, (n + i) * m, x, m) + row(u, (n + i) * n, s, n));
  for (let i = 0; i < n; i++) h[i] = Math.max(0, b[2 * n + i] + row(w, (2 * n + i) * m, x, m) + row(u, (2 * n + i) * n, rs, n));
  for (let i = 0; i < n; i++) s[i] = z[i] * s[i] + (1 - z[i]) * h[i];
};

// ---------- the length of one swing of the voice, as in CELT ----------
const best2 = (xc: Float64Array, y: Float64Array, len: number, max: number): [number, number] => {
  let e = 1, n0 = -1, n1 = -1, d0 = 0, d1 = 0, p0 = 0, p1 = 1;
  for (let j = 0; j < len; j++) e += y[j] * y[j];
  for (let i = 0; i < max; i++) {
    if (xc[i] > 0) { const c = xc[i] * 1e-12, q = c * c; if (q * d1 > n1 * e) { if (q * d0 > n0 * e) { n1 = n0; d1 = d0; p1 = p0; n0 = q; d0 = e; p0 = i; } else { n1 = q; d1 = e; p1 = i; } } }
    e = Math.max(1, e + y[i + len] ** 2 - y[i] ** 2);
  }
  return [p0, p1];
};
const dot = (a: Float64Array, i: number, b: Float64Array, j: number, n: number) => { let s = 0, t = 0; for (let k = 0; k + 1 < n; k += 2) { s += a[i + k] * b[j + k]; t += a[i + k + 1] * b[j + k + 1]; } return s + t; };
const lean = (a: number, b: number, c: number) => (c - a > 0.7 * (b - a) ? 1 : a - c > 0.7 * (b - c) ? -1 : 0);
const CHECK = [0, 0, 3, 2, 3, 2, 5, 2, 3, 2, 3, 2, 5, 2, 3, 2];

export class Cleaner {
  private mem = [new Float64Array(FRAME), new Float64Array(FRAME)]; private over = [new Float64Array(FRAME), new Float64Array(FRAME)];
  private hist = new Float64Array(PITCH); private lp = new Float64Array(PITCH / 2); private lp4 = new Float64Array(PITCH / 4); private ceps = Array.from({ length: CEPS }, () => new Float64Array(BANDS)); private at = 0;
  private hp = [0, 0]; private period = 0; private pgain = 0; private last = new Float64Array(BANDS);
  private sv: Float32Array; private sn: Float32Array; private sg: Float32Array;
  private re = new Float64Array(WIN); private im = new Float64Array(WIN); private pr = new Float64Array(WIN); private pi = new Float64Array(WIN);
  private ex = new Float64Array(BANDS); private ep = new Float64Array(BANDS); private exp = new Float64Array(BANDS); private ly = new Float64Array(BANDS); private g = new Float64Array(BANDS); private gf = new Float64Array(HALF);
  private feat = new Float32Array(42); private ds = new Float32Array(24); private ni = new Float32Array(90); private gi = new Float32Array(114);
  private floor: number;
  /** `depth`: 0 to 1, how far the noise goes down. */
  constructor(private net: Net, depth = 0.8) { this.sv = new Float32Array(24); this.sn = new Float32Array(48); this.sg = new Float32Array(96); this.least = 10 ** ((-4 - 12 * depth) / 20); this.floor = depth >= 1 ? 0 : 10 ** ((-6 - depth * 34) / 20); }

  /** Changes one step of sound in place; what comes out belongs to the step before. */
  step(l: Float32Array, r: Float32Array) {
    const { mem, over, re, im, hist, gf } = this, K = 32768;
    // Both sides go through one transform, as its real and its imaginary half; no bin mixes them, since every gain is a plain number.
    for (let i = 0; i < FRAME; i++) { l[i] *= K; r[i] *= K; }
    for (let i = 0; i < FRAME; i++) { const w = window_[i], v = window_[FRAME + i]; re[i] = mem[0][i] * w; im[i] = mem[1][i] * w; re[FRAME + i] = l[i] * v; im[FRAME + i] = r[i] * v; mem[0][i] = l[i]; mem[1][i] = r[i]; }
    hist.copyWithin(0, FRAME);
    // The network was taught with everything under 30 Hz gone. Only what it listens to is treated so; the sound itself keeps its low end.
    let [a, b] = this.hp; for (let i = 0; i < FRAME; i++) { const v = (l[i] + r[i]) / 2, y = v + a; a = b - 2 * v + 1.99599 * y; b = v - 0.996 * y; hist[PITCH - FRAME + i] = y; } this.hp = [a, b];
    fft.run(re, im);
    // The middle of the two sides, from the packed transform.
    const X = (k: number): [number, number] => { const q = k ? WIN - k : 0, ar = (re[k] + re[q]) / 2, ai = (im[k] - im[q]) / 2, br = (im[k] + im[q]) / 2, bi = (re[q] - re[k]) / 2; return [(ar + br) / 2, (ai + bi) / 2]; };
    const mr = this.mr, mi = this.mi; for (let k = 0; k < HALF; k++) { const [a, b] = X(k); mr[k] = a / WIN; mi[k] = b / WIN; }
    if (this.judge()) {
      spread(gf, this.g); gf[0] *= 0.05; gf[1] *= 0.12; gf[2] *= 0.8; // no voice is as low as 50 Hz, but every road and every motor is
      this.open = Math.max(this.said > 0.1 ? 1 : this.said * 10, this.open * 0.985) * Math.min(1, Math.max(0, (this.restless - 1.3) / 0.3));
      for (let k = 0; k < WIN; k++) { const g = Math.max(this.floor, gf[k < HALF ? k : WIN - k]); re[k] *= g; im[k] *= g; }
    } else { this.open *= 0.985; for (let k = 0; k < WIN; k++) { re[k] *= this.floor; im[k] *= this.floor; } }
    fft.run(im, re);
    for (let i = 0; i < FRAME; i++) { const w = window_[i] / WIN / K, v = window_[FRAME + i] / WIN / K; l[i] = re[i] * w + over[0][i]; r[i] = im[i] * w + over[1][i]; over[0][i] = re[FRAME + i] * v; over[1][i] = im[FRAME + i] * v; }
    this.wait(l, r);
  }
  /** Between words nothing at all has to stay. A pause is only known once it is there, so the sound waits 30 ms, and no word loses its first letter. */
  private wait(l: Float32Array, r: Float32Array) {
    const { late, opens } = this, i = this.turn % LATE, a = late[i * 2], b = late[i * 2 + 1], was = this.shut; opens.push(this.open); if (opens.length > LATE + 1) opens.shift(); this.turn++;
    const o = Math.max(...opens), k = Math.min(1, Math.max(0, (o - 0.1) / 0.5)); this.calm = k > 0 ? 0 : this.calm + 1; /* where nobody has said a word for half a second, what is left goes further down */ this.shut = Math.max(this.least * Math.max(this.least, Math.min(1, 0.94 ** (this.calm - 50))), k);
    for (let q = 0; q < FRAME; q++) { const g = was + ((this.shut - was) * q) / FRAME, x = l[q], y = r[q]; l[q] = a[q] * g; r[q] = b[q] * g; a[q] = x; b[q] = y; }
  }
  private late = Array.from({ length: LATE * 2 }, () => new Float32Array(FRAME)); private opens: number[] = []; private open = 0; private said = 0; private calm = 0; private shut = 1; private turn = 0; private least: number; private mean = new Float64Array(BANDS); private swingy = new Float64Array(BANDS).fill(0.015); private restless = 9; private heard = 0; private up = new Float64Array(BANDS);
  private mr = new Float64Array(HALF); private mi = new Float64Array(HALF);

  /** Fills `g`, the share of voice in each band. False when there is nothing to hear. */
  private judge() {
    const { mr, mi, pr, pi, ex, ep, exp, ly, feat, g } = this;
    bands(ex, (k) => mr[k] * mr[k] + mi[k] * mi[k]);
    const T = this.swing(); this.period = T;
    for (let i = 0; i < WIN; i++) { pr[i] = this.hist[PITCH - WIN - T + i] * window_[i]; pi[i] = 0; }
    fft.run(pr, pi); for (let i = 0; i < WIN; i++) { pr[i] /= WIN; pi[i] /= WIN; }
    bands(ep, (k) => pr[k] * pr[k] + pi[k] * pi[k]); bands(exp, (k) => mr[k] * pr[k] + mi[k] * pi[k]);
    let e = 0; for (let b = 0; b < BANDS; b++) { exp[b] /= Math.sqrt(0.001 + ex[b] * ep[b]); e += ex[b]; }
    if (e < 0.04) return false;
    const dct = (x: Float64Array, i: number) => { let s = 0; for (let j = 0; j < BANDS; j++) s += x[j] * DCT[j * BANDS + i]; return s; };
    let top = -2, follow = -2; for (let b = 0; b < BANDS; b++) { ly[b] = Math.max(top - 7, follow - 1.5, Math.log10(0.01 + ex[b])); top = Math.max(top, ly[b]); follow = Math.max(follow - 1.5, ly[b]); }
    const c0 = this.ceps[this.at], c1 = this.ceps[(this.at + CEPS - 1) % CEPS], c2 = this.ceps[(this.at + CEPS - 2) % CEPS]; this.at = (this.at + 1) % CEPS;
    for (let b = 0; b < BANDS; b++) feat[b] = c0[b] = dct(ly, b) - (b === 0 ? 12 : b === 1 ? 4 : 0);
    for (let i = 0; i < DELTA; i++) { feat[i] = c0[i] + c1[i] + c2[i]; feat[BANDS + i] = c0[i] - c2[i]; feat[BANDS + DELTA + i] = c0[i] - 2 * c1[i] + c2[i]; feat[BANDS + 2 * DELTA + i] = dct(exp, i) - (i === 0 ? 1.3 : i === 1 ? 0.9 : 0); }
    feat[40] = 0.01 * (T - 300);
    let v = 0; for (const a of this.ceps) { let m = 1e15; for (const b of this.ceps) if (a !== b) { let d = 0; for (let k = 0; k < BANDS; k++) d += (a[k] - b[k]) ** 2; if (d < m) m = d; } v += m; } feat[41] = v / CEPS - 2.1;
    // Talk is never even for long. What has the same strength in every band for half a second is a hiss or a motor, even where the network takes it for a voice.
    const up = this.up, soon = Math.max(0.025, 1 / ++this.heard); /* quick at first, then half a second */ for (let b = 0; b < BANDS; b++) { const d = ly[b] - this.mean[b]; this.mean[b] += soon * d; if (this.heard > 6) this.swingy[b] += Math.min(0.1, soon) * (d * d - this.swingy[b]); up[b] = Math.sqrt(this.swingy[b]) / CHANCE[b]; } up.sort(); this.restless = (up[BANDS - 1] + up[BANDS - 2] + up[BANDS - 3] + up[BANDS - 4]) / 4;
    const { net, ds, ni, gi, sv, sn, sg } = this;
    for (let i = 0; i < 24; i++) ds[i] = Math.tanh(net.dense.b[i] + row(net.dense.w, i * 42, feat, 42));
    gru(net.vad, sv, ds); ni.set(ds); ni.set(sv, 24); ni.set(feat, 48); gru(net.noise, sn, ni); gi.set(sv); gi.set(sn, 24); gi.set(feat, 72); gru(net.gain, sg, gi);
    this.said = sig(net.talk.b[0] + row(net.talk.w, 0, sv, 24));
    for (let b = 0; b < BANDS; b++) { g[b] = sig(net.out.b[b] + row(net.out.w, b * 96, sg, 96)); }
    for (let b = 0; b < BANDS; b++) g[b] = this.last[b] = Math.max(g[b], 0.6 * this.last[b]);
    return true;
  }

  private swing() {
    const { hist: x, lp, lp4 } = this, n = PITCH / 2, ac = [0, 0, 0, 0, 0], c = [0, 0, 0, 0];
    lp[0] = 0.5 * (0.5 * x[1] + x[0]); for (let i = 1; i < n; i++) lp[i] = 0.5 * (0.5 * (x[2 * i - 1] + x[2 * i + 1]) + x[2 * i]);
    for (let k = 0; k < 5; k++) { let s = 0; for (let i = k; i < n; i++) s += lp[i] * lp[i - k]; ac[k] = s; }
    ac[0] *= 1.0001; for (let k = 1; k < 5; k++) ac[k] -= ac[k] * (0.008 * k) ** 2;
    if (ac[0]) { let err = ac[0]; for (let i = 0; i < 4; i++) { let rr = ac[i + 1]; for (let j = 0; j < i; j++) rr += c[j] * ac[i - j]; const q = -rr / err; c[i] = q; for (let j = 0; j < (i + 1) >> 1; j++) { const a = c[j], b = c[i - 1 - j]; c[j] = a + q * b; c[i - 1 - j] = b + q * a; } err -= q * q * err; if (err < 0.001 * ac[0]) break; } }
    let t = 1; for (let i = 0; i < 4; i++) { t *= 0.9; c[i] *= t; }
    const f0 = c[0] + 0.8, f1 = c[1] + 0.8 * c[0], f2 = c[2] + 0.8 * c[1], f3 = c[3] + 0.8 * c[2], f4 = 0.8 * c[3]; let m0 = 0, m1 = 0, m2 = 0, m3 = 0, m4 = 0;
    for (let i = 0; i < n; i++) { const v = lp[i]; lp[i] = v + f0 * m0 + f1 * m1 + f2 * m2 + f3 * m3 + f4 * m4; m4 = m3; m3 = m2; m2 = m1; m1 = m0; m0 = v; }
    const O = LONGEST / 2, max = LONGEST - 3 * SHORTEST, len = WIN, xc = this.xc;
    for (let j = 0; j < n >> 1; j++) lp4[j] = lp[2 * j];
    for (let i = 0; i < max >> 2; i++) xc[i] = dot(lp4, O / 2, lp4, i, len >> 2);
    const [a, b] = best2(xc, lp4, len >> 2, max >> 2);
    for (let i = 0; i < max >> 1; i++) xc[i] = Math.abs(i - 2 * a) > 2 && Math.abs(i - 2 * b) > 2 ? 0 : Math.max(-1, dot(lp, O, lp, i, len >> 1));
    const [p] = best2(xc, lp, len >> 1, max >> 1), T0_ = LONGEST - (2 * p - (p > 0 && p < (max >> 1) - 1 ? lean(xc[p - 1], xc[p], xc[p + 1]) : 0));
    // The true swing may be a half, a third and so on of the one found.
    const hi = LONGEST / 2, lo = SHORTEST / 2, N = WIN / 2, was = this.period >> 1, T0 = Math.min(hi - 1, T0_ >> 1), yy = this.yy, xx = dot(lp, hi, lp, hi, N), share = (xy: number, y: number) => xy / Math.sqrt(1 + xx * y);
    yy[0] = xx; for (let i = 1, e = xx; i <= hi; i++) { e += lp[hi - i] ** 2 - lp[hi + N - i] ** 2; yy[i] = Math.max(0, e); }
    let bxy = dot(lp, hi, lp, hi - T0, N), byy = yy[T0], T = T0; const g0 = share(bxy, byy); let gg = g0;
    for (let k = 2; k < 16; k++) {
      const T1 = Math.floor((2 * T0 + k) / (2 * k)); if (T1 < lo) break;
      const T2 = k === 2 ? (T1 + T0 > hi ? T0 : T0 + T1) : Math.floor((2 * CHECK[k] * T0 + k) / (2 * k)), xy = 0.5 * (dot(lp, hi, lp, hi - T1, N) + dot(lp, hi, lp, hi - T2, N)), y = 0.5 * (yy[T1] + yy[T2]), g1 = share(xy, y), d = Math.abs(T1 - was), cont = d <= 1 ? this.pgain : d <= 2 && 5 * k * k < T0 ? this.pgain / 2 : 0;
      if (g1 > (T1 < 3 * lo ? Math.max(0.4, 0.85 * g0 - cont) : Math.max(0.3, 0.7 * g0 - cont))) { bxy = xy; byy = y; T = T1; gg = g1; }
    }
    bxy = Math.max(0, bxy); this.pgain = Math.min(gg, byy <= bxy ? 1 : bxy / (byy + 1));
    return Math.max(SHORTEST, 2 * T + lean(dot(lp, hi, lp, hi - T + 1, N), dot(lp, hi, lp, hi - T, N), dot(lp, hi, lp, hi - T - 1, N)));
  }
  private xc = new Float64Array((LONGEST - 3 * SHORTEST) / 2); private yy = new Float64Array(LONGEST / 2 + 1);
}
