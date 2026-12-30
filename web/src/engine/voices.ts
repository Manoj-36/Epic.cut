// The sound work behind Audio effects and Enhance voice, all of it our own. Every piece changes blocks of 480 samples at 48 kHz
// in place and says how many samples late it is, so the mixer can read that much ahead. `at` is the place of the block in the clip:
// slow movements and noise go by it, so that a preview from the middle and an export from the start give the same sound.
import { Fft } from './fft.ts';
import { KFilter } from './loud.ts';

export const BLOCK = 480;
const R = 48000, TAU = Math.PI * 2;
type F = Float32Array;
/** late: samples of delay. pre: seconds of sound it wants to have heard before the place where it starts. */
export interface Stage { late: number; pre: number; run(l: F, r: F, at: number): void }

// ---------- filters ----------
type Shape = 'low' | 'high' | 'band' | 'peak' | 'lowshelf' | 'highshelf' | 'all';
/** One filter after the well-known cookbook of Robert Bristow-Johnson. */
class Biquad {
  b0 = 1; b1 = 0; b2 = 0; a1 = 0; a2 = 0; private z = new Float64Array(4);
  constructor(k: Shape, f: number, q = 0.707, db = 0) { this.set(k, f, q, db); }
  set(k: Shape, f: number, q = 0.707, db = 0) {
    const w = (TAU * Math.min(f, 22000)) / R, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = 10 ** (db / 40), sq = 2 * Math.sqrt(A) * al; let b: number[], a: number[];
    if (k === 'low') { b = [(1 - c) / 2, 1 - c, (1 - c) / 2]; a = [1 + al, -2 * c, 1 - al]; } else if (k === 'high') { b = [(1 + c) / 2, -1 - c, (1 + c) / 2]; a = [1 + al, -2 * c, 1 - al]; } else if (k === 'band') { b = [al, 0, -al]; a = [1 + al, -2 * c, 1 - al]; } else if (k === 'all') { b = [1 - al, -2 * c, 1 + al]; a = [1 + al, -2 * c, 1 - al]; } else if (k === 'peak') { b = [1 + al * A, -2 * c, 1 - al * A]; a = [1 + al / A, -2 * c, 1 - al / A]; } else if (k === 'lowshelf') { b = [A * (A + 1 - (A - 1) * c + sq), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - sq)]; a = [A + 1 + (A - 1) * c + sq, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - sq]; } else { b = [A * (A + 1 + (A - 1) * c + sq), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - sq)]; a = [A + 1 - (A - 1) * c + sq, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - sq]; }
    this.b0 = b[0] / a[0]; this.b1 = b[1] / a[0]; this.b2 = b[2] / a[0]; this.a1 = a[1] / a[0]; this.a2 = a[2] / a[0];
  }
  /** One side (o: 0 or 2) of a block. */
  run(x: F, o: number, from = 0, to = x.length) { const { b0, b1, b2, a1, a2, z } = this; let p = z[o], q = z[o + 1]; for (let i = from; i < to; i++) { const v = x[i], y = b0 * v + p; p = b1 * v - a1 * y + q; q = b2 * v - a2 * y; x[i] = y; } z[o] = Math.abs(p) < 1e-20 ? 0 : p; z[o + 1] = Math.abs(q) < 1e-20 ? 0 : q; }
}
type Band = [Shape, number, number?, number?];
const eq = (...bands: Band[]): Stage => { const fs = bands.map((b) => new Biquad(...b)); return { late: 0, pre: 0.08, run(l, r) { for (const f of fs) { f.run(l, 0); f.run(r, 2); } } }; };
const chain = (...s: Stage[]): Stage => ({ late: s.reduce((a, x) => a + x.late, 0), pre: s.reduce((a, x) => a + x.pre, 0), run(l, r, at) { for (const x of s) x.run(l, r, at); } });
const map = (f: (v: number) => number): Stage => ({ late: 0, pre: 0, run(l, r) { for (let i = 0; i < BLOCK; i++) { l[i] = f(l[i]); r[i] = f(r[i]); } } });
const gain = (g: number) => map((v) => v * g);
/** Drives a sound into its limit. Lean makes one half of the wave give in first, as a tube does. */
const drive = (k: number, lean = 0): Stage => { const o = Math.tanh(lean), n = 1 / Math.tanh(k * 0.5 + 0.5); return map((v) => (Math.tanh(v * k + lean) - o) * n * 0.7); };
const mono: Stage = { late: 0, pre: 0, run(l, r) { for (let i = 0; i < BLOCK; i++) l[i] = r[i] = (l[i] + r[i]) / 2; } };
/** Holds a sound back by a whole number of samples. */
class Hold { private a: F; private b: F; private i = 0; constructor(private n: number) { this.a = new Float32Array(n); this.b = new Float32Array(n); } run(l: F, r: F) { const { a, b, n } = this; if (!n) return; for (let k = 0; k < BLOCK; k++) { const i = this.i, p = a[i], q = b[i]; a[i] = l[k]; b[i] = r[k]; l[k] = p; r[k] = q; this.i = i + 1 === n ? 0 : i + 1; } } }
/** So much of an effect, the rest as it was, both at the same moment. */
const blend = (s: Stage, wet: number, dry = 1 - wet): Stage => { if (dry <= 0.001 && wet === 1) return s; const h = new Hold(s.late), l0 = new Float32Array(BLOCK), r0 = new Float32Array(BLOCK); return { late: s.late, pre: s.pre, run(l, r, at) { l0.set(l); r0.set(r); h.run(l0, r0); s.run(l, r, at); for (let i = 0; i < BLOCK; i++) { l[i] = l[i] * wet + l0[i] * dry; r[i] = r[i] * wet + r0[i] * dry; } } }; };
/** Several versions of the same sound on top of each other. */
const layers = (...parts: [Stage, number][]): Stage => {
  const late = Math.max(...parts.map(([s]) => s.late)), holds = parts.map(([s]) => new Hold(late - s.late)), l0 = new Float32Array(BLOCK), r0 = new Float32Array(BLOCK), a = new Float32Array(BLOCK), b = new Float32Array(BLOCK);
  return { late, pre: Math.max(...parts.map(([s]) => s.pre)), run(l, r, at) { l0.set(l); r0.set(r); l.fill(0); r.fill(0); parts.forEach(([s, g], i) => { a.set(l0); b.set(r0); s.run(a, b, at); holds[i].run(a, b); for (let k = 0; k < BLOCK; k++) { l[k] += a[k] * g; r[k] += b[k] * g; } }); } };
};

// ---------- time ----------
/** A line of past sound that can be read between its samples. */
class Line { private x: F; private m: number; i = 0; constructor(n: number) { let k = 1; while (k < n + 4) k *= 2; this.x = new Float32Array(k); this.m = k - 1; } put(v: number) { this.x[this.i & this.m] = v; this.i++; } get(d: number) { const p = this.i - 1 - d, k = Math.floor(p), f = p - k, { x, m } = this; return x[k & m] * (1 - f) + x[(k + 1) & m] * f; } tap(d: number) { return this.x[(this.i - d) & this.m]; } }
/** Copies whose delay sways: chorus, flanger, vibrato. ms: middle and swing of the delay, back: how much runs round again. */
const sway = (o: { hz: number; ms: [number, number]; wet: number; dry: number; back?: number; voices?: number; wide?: number; sharp?: boolean }): Stage => {
  const L = new Line(R * 0.08), Q = new Line(R * 0.08), n = o.voices ?? 1, k = R / 1000;
  return { late: 0, pre: o.back ? 0.5 : 0.1, run(l, r, at) { for (let i = 0; i < BLOCK; i++) { let a = 0, b = 0; for (let v = 0; v < n; v++) { const p = (TAU * o.hz * (1 + v * 0.13) * (at + i)) / R + v * 2.1, m = (o.ms[0] + v * 3.1) * k, s = o.ms[1] * k; a += L.get(m + s * Math.sin(p)); b += Q.get(m + s * Math.sin(p + (o.wide ?? 0))); } a /= n; b /= n; L.put(l[i] + a * (o.back ?? 0)); Q.put(r[i] + b * (o.back ?? 0)); l[i] = l[i] * o.dry + a * o.wet; r[i] = r[i] * o.dry + b * o.wet; } } };
};
/** Echoes that come back again and again, each a little darker; `cross` throws them from side to side. */
const echo = (sec: number, back: number, wet: number, dark = 5000, cross = 0): Stage => {
  const L = new Line(sec * R + 8), Q = new Line(sec * R + 8), d = Math.round(sec * R), k = 1 - Math.exp((-TAU * dark) / R); let zl = 0, zr = 0;
  return { late: 0, pre: Math.min(3, (sec * 2.5) / -Math.log10(Math.max(0.02, back))), run(l, r) { for (let i = 0; i < BLOCK; i++) { const a = L.tap(d), b = Q.tap(d); zl += k * (a - zl); zr += k * (b - zr); L.put(l[i] + back * (zl * (1 - cross) + zr * cross)); Q.put(r[i] * (1 - cross) + back * (zr * (1 - cross) + zl * cross)); l[i] += a * wet; r[i] += b * wet; } } };
};
/** A room: a few first reflections, then sixteen lines that feed one another until the sound has died away.
 *  size: of the room, 1 is a hall. rt: seconds until it is 60 dB down. dark: how high the walls still give back. */
const space = (o: { size: number; rt: number; dark: number; wet: number; dry?: number; gap?: number; first?: number; cut?: number }): Stage => {
  const N = 16, len = [1031, 1193, 1361, 1523, 1709, 1889, 2081, 2269, 2473, 2689, 2927, 3167, 3433, 3719, 4019, 4339].map((x) => Math.max(37, Math.round(x * (0.12 + 0.88 * o.size)) | 1)), buf = len.map((n) => new Float32Array(n)), idx = new Int32Array(N), g = len.map((n) => 10 ** ((-3 * n) / R / o.rt)), z = new Float64Array(N), v = new Float64Array(N), damp = 1 - Math.exp((-TAU * o.dark) / R), low = new Biquad('high', o.cut ?? 120);
  const early = new Line(R * 0.2), gap = Math.round((o.gap ?? 0.01) * R), taps = [0.0043, 0.0113, 0.0197, 0.0271, 0.0367, 0.0471].map((t, i) => [Math.round(t * (0.35 + o.size) * R), (i % 2 ? -1 : 1) * 0.62 ** (i * 0.7) * (o.first ?? 0.5)] as const), a = new Float32Array(BLOCK), b = new Float32Array(BLOCK), dry = o.dry ?? 1;
  return { late: 0, pre: Math.min(4, o.rt * 0.9), run(l, r) {
    for (let i = 0; i < BLOCK; i++) {
      early.put((l[i] + r[i]) * 0.5); let el = 0, er = 0; for (let t = 0; t < taps.length; t++) { const e = early.tap(gap + taps[t][0] + 1) * taps[t][1]; if (t % 2) el += e; else er += e; el += e * 0.4; er += e * 0.4; }
      const x = early.tap(gap + 1); let s = 0, ol = 0, or = 0;
      for (let k = 0; k < N; k++) { const y = buf[k][idx[k]]; z[k] += damp * (y - z[k]); v[k] = z[k] * g[k]; s += v[k]; if (k & 1) ol += k & 2 ? -y : y; else or += k & 2 ? -y : y; }
      s *= 2 / N; for (let k = 0; k < N; k++) { buf[k][idx[k]] = v[k] - s + (k & 4 ? -x : x) * 0.35; if (++idx[k] === len[k]) idx[k] = 0; }
      a[i] = ol * 0.55 + el; b[i] = or * 0.55 + er;
    }
    low.run(a, 0); low.run(b, 2); for (let i = 0; i < BLOCK; i++) { l[i] = l[i] * dry + a[i] * o.wet; r[i] = r[i] * dry + b[i] * o.wet; }
  } };
};
/** Higher or lower at the same speed: overlapping grains played faster or slower, each slid to where its waves meet those of the grain before. */
const shift = (p: number): Stage => {
  const H = 720, W = H * 2, S = 420, late = Math.ceil((W / 2) * (1 + p) + S + 4), half = Math.ceil(late / BLOCK) * BLOCK, size = 1 << 14, M = size - 1, il = new Float32Array(size), ir = new Float32Array(size), ol = new Float32Array(size), or = new Float32Array(size), win = Float32Array.from({ length: W }, (_, i) => 0.5 - 0.5 * Math.cos((TAU * i) / W)), want = new Float32Array(240), next = new Float32Array(240); let have = 0, k = 0, going = false, out = 0;
  const mid = (q: number) => { const j = Math.floor(q), f = q - j; return (il[j & M] + ir[j & M]) * (1 - f) + (il[(j + 1) & M] + ir[(j + 1) & M]) * f; };
  return { late: half, pre: 2.5, run(l, r) {
    for (let i = 0; i < BLOCK; i++) { il[(have + i) & M] = l[i]; ir[(have + i) & M] = r[i]; } have += BLOCK;
    while (k * H + (W / 2) * (1 + p) + S + 2 < have) {
      const at = k * H + (W / 2) * (1 - p); let best = -Infinity, o = 0;
      if (going) for (const [a, b, st, ev] of [[-S, S, 6, 4], [0, 0, 1, 2]] as const) { const c = o, lo = st === 1 ? c - 6 : a, hi = st === 1 ? c + 6 : b; for (let q = lo; q <= hi; q += st) { let d = 0, e = 1e-6; for (let i = 0; i < 240; i += ev) { const v = mid(at + q + i * 3 * p); d += v * want[i]; e += v * v; } const s = d / Math.sqrt(e); if (s > best) { best = s; o = q; } } best = -Infinity; }
      const from = at + o; for (let i = 0; i < 240; i++) next[i] = mid(from + (H + i * 3) * p); want.set(next); going = true;
      for (let i = 0; i < W; i++) { const q = from + i * p, j = Math.floor(q), f = q - j, w = win[i], d = (k * H + i) & M; if (j < 0) continue; ol[d] += (il[j & M] * (1 - f) + il[(j + 1) & M] * f) * w; or[d] += (ir[j & M] * (1 - f) + ir[(j + 1) & M] * f) * w; }
      k++;
    }
    // Only what no further grain will touch may leave.
    for (let i = 0; i < BLOCK; i++) { const q = out + i - half + BLOCK; if (q < 0) { l[i] = r[i] = 0; continue; } l[i] = ol[q & M]; r[i] = or[q & M]; ol[q & M] = or[q & M] = 0; } out += BLOCK;
  } };
};
/** Rebuilds a voice from its spectrum alone. `breath`: without its tone, as a whisper. Otherwise every pulse is the same distance from the last, as a machine speaks. */
const speak = (o: { breath?: boolean; hz?: number }): Stage => {
  const N = o.breath ? 512 : 1024, H = o.breath ? 120 : Math.round(R / (o.hz ?? 110)), fft = new Fft(N), re = new Float64Array(N), im = new Float64Array(N), win = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((TAU * (i + 0.5)) / N)), size = 1 << 13, M = size - 1, inp = new Float32Array(size), out = new Float32Array(size), mag = new Float64Array(N / 2 + 1), late = Math.ceil(N / BLOCK) * BLOCK, norm = o.breath ? (H / N) * 2.6 : 0.5; let have = 0, k = -1, base = -1, gone = 0;
  return { late, pre: 0.05, run(l, r, at) {
    // The grid of pulses is counted from the start of the clip, wherever playing begins.
    if (base < 0) { base = at; k = Math.ceil(base / H); }
    for (let i = 0; i < BLOCK; i++) inp[(have + i) & M] = (l[i] + r[i]) / 2; have += BLOCK;
    for (; k * H - base + N <= have; k++) {
      const s = k * H - base; for (let i = 0; i < N; i++) { re[i] = inp[(s + i) & M] * win[i]; im[i] = 0; } fft.run(re, im);
      for (let i = 0; i <= N / 2; i++) mag[i] = Math.hypot(re[i], im[i]);
      const rnd = rng(k * 7919 + 13);
      for (let i = 0; i <= N / 2; i++) { const m = o.breath ? (mag[Math.max(0, i - 1)] + 2 * mag[i] + mag[Math.min(N / 2, i + 1)]) / 4 : mag[i] * (i & 1 ? -1 : 1), a = o.breath ? rnd() * TAU : 0, c = i && i < N / 2 ? 1 : 0; re[i] = m * Math.cos(a); im[i] = m * Math.sin(a) * c; if (c) { re[N - i] = re[i]; im[N - i] = -im[i]; } }
      fft.run(im, re); for (let i = 0; i < N; i++) out[(s + i) & M] += (re[i] / N) * win[i] * (norm * 2);
    }
    for (let i = 0; i < BLOCK; i++) { const q = gone + i - late + BLOCK; l[i] = r[i] = q < 0 ? 0 : out[q & M]; if (q >= 0) out[q & M] = 0; } gone += BLOCK;
  } };
};

// ---------- noise ----------
/** The same numbers for the same seed, so a noise is the same wherever playing starts. */
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Hiss, crackle and rumble of old machines under the sound. rate: crackles a second. */
const dust = (o: { hiss?: number; crackle?: number; rate?: number; rumble?: number; band?: [number, number]; turn?: number }): Stage => {
  const hi = new Biquad('high', o.band?.[0] ?? 500), lo = new Biquad('low', o.band?.[1] ?? 7000), low = new Biquad('low', 60), a = new Float32Array(BLOCK), b = new Float32Array(BLOCK), c = new Float32Array(BLOCK); let ringL = 0, ringR = 0;
  return { late: 0, pre: 0.05, run(l, r, at) {
    const n = rng(Math.floor(at / BLOCK) * 131 + 7); a.fill(0); b.fill(0);
    if (o.hiss) for (let i = 0; i < BLOCK; i++) { const h = n() - 0.5, s = n() - 0.5; a[i] = (h + s * 0.5) * o.hiss; b[i] = (h - s * 0.5) * o.hiss; }
    if (o.crackle) { const many = (o.rate ?? 30) / 100; for (let k = 0; k < 4; k++) if (n() < many / 4) { const w = Math.floor(n() * BLOCK), v = n() ** 5 * o.crackle * (n() < 0.5 ? -1 : 1), p = n(); a[w] += v * (0.4 + p); b[w] += v * (1.4 - p); } if (o.turn && Math.floor(at / R / o.turn) !== Math.floor((at + BLOCK) / R / o.turn)) { a[100] += o.crackle * 0.5; b[100] += o.crackle * 0.5; } for (let i = 0; i < BLOCK; i++) { ringL = ringL * 0.55 + a[i]; ringR = ringR * 0.55 + b[i]; a[i] = ringL; b[i] = ringR; } }
    hi.run(a, 0); hi.run(b, 2); lo.run(a, 0); lo.run(b, 2);
    if (o.rumble) { for (let i = 0; i < BLOCK; i++) c[i] = (n() - 0.5) * o.rumble; low.run(c, 0); for (let i = 0; i < BLOCK; i++) { a[i] += c[i]; b[i] += c[i]; } }
    for (let i = 0; i < BLOCK; i++) { l[i] += a[i]; r[i] += b[i]; }
  } };
};
/** Fewer steps and a lower rate, as in an old game machine. */
const crush = (bits: number, every: number): Stage => { const k = 2 ** (bits - 1); let a = 0, b = 0; return { late: 0, pre: 0, run(l, r, at) { for (let i = 0; i < BLOCK; i++) { if ((at + i) % every === 0) { a = Math.round(l[i] * k) / k; b = Math.round(r[i] * k) / k; } l[i] = a; r[i] = b; } } }; };
/** Multiplies with a tone. */
const ring = (hz: number, k: number, g = 1): Stage => ({ late: 0, pre: 0, run(l, r, at) { for (let i = 0; i < BLOCK; i++) { const m = (1 - k + k * Math.sin((TAU * hz * (at + i)) / R)) * g; l[i] *= m; r[i] *= m; } } });
const tremolo = (hz: number, k: number): Stage => ({ late: 0, pre: 0, run(l, r, at) { for (let i = 0; i < BLOCK; i++) { const m = 1 - k * (0.5 - 0.5 * Math.cos((TAU * hz * (at + i)) / R)); l[i] *= m; r[i] *= m; } } });
/** Goes round the head: louder and earlier on the near side, darker on the far one and behind. */
const orbit = (hz: number, k: number): Stage => { const D = new Line(200); let zl = 0, zr = 0; return { late: 0, pre: 0.05, run(l, r, at) { for (let i = 0; i < BLOCK; i++) { const p = (TAU * hz * (at + i)) / R, x = Math.sin(p) * k, back = (1 - Math.cos(p)) * 0.5 * k, m = (l[i] + r[i]) / 2; D.put(m); const a = D.get(1 + 16 + 16 * x), b = D.get(1 + 16 - 16 * x), ga = Math.cos(((x + 1) * Math.PI) / 4) * 1.414, gb = Math.sin(((x + 1) * Math.PI) / 4) * 1.414, ca = 1 - 0.75 * Math.max(0, x) - 0.35 * back, cb = 1 - 0.75 * Math.max(0, -x) - 0.35 * back; zl += ca * (a - zl); zr += cb * (b - zr); l[i] = l[i] * (1 - k) + zl * ga * (0.25 + 0.75 * k + (1 - k) * -0.25); r[i] = r[i] * (1 - k) + zr * gb * (0.25 + 0.75 * k + (1 - k) * -0.25); } } }; };
/** Six all-pass filters whose turning point wanders: the holes they make with the dry sound wander along. */
const phaser = (hz: number, k: number): Stage => { const zl = new Float64Array(6), zr = new Float64Array(6); let fl = 0, fr = 0; return { late: 0, pre: 0.3, run(l, r, at) { for (let i = 0; i < BLOCK; i++) { const s = 0.5 + 0.5 * Math.sin((TAU * hz * (at + i)) / R), f = 250 * 14 ** s, t = Math.tan((Math.PI * f) / R), c = (t - 1) / (t + 1); let a = l[i] + fl * 0.45, b = r[i] + fr * 0.45; for (let j = 0; j < 6; j++) { const y = c * a + zl[j]; zl[j] = a - c * y; a = y; const w = c * b + zr[j]; zr[j] = b - c * w; b = w; } fl = a; fr = b; l[i] = l[i] * (1 - k / 2) + a * (k / 2); r[i] = r[i] * (1 - k / 2) + b * (k / 2); } } }; };
/** A filter whose corner sways, as through moving water. */
const swell = (f: number, swing: number, hz: number, q: number): Stage => { const b = new Biquad('low', f, q), c = new Biquad('low', f * 1.3, 0.7); return { late: 0, pre: 0.1, run(l, r, at) { for (let i = 0; i < BLOCK; i += 60) { const g = f * 2 ** (swing * Math.sin((TAU * hz * (at + i)) / R) + swing * 0.4 * Math.sin((TAU * hz * 2.7 * (at + i)) / R)); b.set('low', g, q); c.set('low', g * 1.3, 0.7); b.run(l, 0, i, i + 60); b.run(r, 2, i, i + 60); c.run(l, 0, i, i + 60); c.run(r, 2, i, i + 60); } } }; };
/** Quiet parts up, loud ones down. to: level it is evened around, ratio, speed in seconds. */
const press = (to: number, ratio: number, up: number, down: number, most = 4): Stage => { let e = to * to * 0.25, g = 1; const a = 1 - Math.exp(-1 / (up * R)), d = 1 - Math.exp(-1 / (down * R)); return { late: 0, pre: down * 4, run(l, r) { for (let i = 0; i < BLOCK; i++) { const p = Math.max(l[i] * l[i], r[i] * r[i]); e += (p > e ? a : d) * (p - e); if (!(i & 15)) { const lv = Math.sqrt(e) * 1.4; g = lv < 0.004 ? g : Math.min(most, (lv / to) ** (1 / ratio - 1)); } l[i] *= g; r[i] *= g; } } }; };

// ---------- the effects ----------
const up = (st: number) => 2 ** (st / 12), mixTo = (a: number, b: number, k: number) => a + (b - a) * k, low2 = (f: number): Band[] => [['low', f, 0.54], ['low', f, 1.31]], high2 = (f: number): Band[] => [['high', f, 0.54], ['high', f, 1.31]];
const MAKE: Record<string, (a: number, b: number) => Stage> = {
  high: (a) => shift(1.45 ** a), kid: (a) => chain(shift(up(1.5 + 5 * a)), eq(['highshelf', 3000, 0.7, 2.5 * a], ['lowshelf', 220, 0.7, -4 * a])), deep: (a) => shift(0.74 ** a),
  monster: (a, b) => chain(layers([shift(up(-3 - 6 * a)), 1], [chain(shift(up(-9 - 6 * a)), drive(3)), 0.25 + 0.6 * b]), ring(38, 0.35 * b, 1), drive(1 + 3 * b, 0.2), eq(['lowshelf', 160, 0.7, 4], ['low', 6500])),
  giant: (a) => chain(shift(up(-3 - 7 * a)), eq(['lowshelf', 180, 0.7, 5 * a]), space({ size: 0.5, rt: 0.9, dark: 2200, wet: 0.35 * a })),
  robot: (a) => blend(ring(70, 0.65, 1.3), a), android: (a, b) => blend(chain(speak({ hz: 70 + 130 * b }), eq(['highshelf', 2500, 0.7, 4]), sway({ hz: 0.2, ms: [6, 0.5], wet: 0.4, dry: 1, back: 0.35 })), a),
  alien: (a, b) => blend(chain(shift(up(4 + 3 * a)), sway({ hz: 6 + 5 * b, ms: [4, 1.6 * b + 0.2], wet: 1, dry: 0 }), ring(180 + 120 * a, 0.5), sway({ hz: 0.7, ms: [3, 2], wet: 0.6, dry: 0.8, back: 0.55, wide: 1.5 })), Math.min(1, 0.4 + a * 0.75)),
  ghost: (a) => blend(chain(layers([chain(shift(up(-2)), sway({ hz: 4.2, ms: [6, 1.4], wet: 1, dry: 0 })), 0.55], [speak({ breath: true }), 0.7]), eq(['high', 260], ['low', 5200]), space({ size: 1, rt: 3.2, dark: 3600, wet: 0.9, dry: 0.55, gap: 0.03 })), Math.min(1, 0.3 + a)),
  whisper: (a) => chain(blend(speak({ breath: true }), a), eq(['high', 180 + 200 * a], ['highshelf', 3500, 0.7, 4 * a])), sweet: (a) => chain(shift(up(3.2 * a)), eq(['peak', 350, 0.9, -3 * a], ['peak', 3200, 0.8, 3 * a], ['highshelf', 9000, 0.7, 4 * a]), sway({ hz: 0.6, ms: [14, 1.5], wet: 0.25 * a, dry: 1, wide: 1.6 })), pitch: (a) => shift(up(Math.round((a - 0.5) * 24))),
  echo: (a, b) => echo(0.08 + b * 0.4, 0.45, 0.45 * a, 6000), micecho: (a) => chain(eq(['peak', 2500, 0.8, 2]), echo(0.17, 0.42, 0.6 * a, 3800, 0.25), space({ size: 0.35, rt: 1, dark: 4500, wet: 0.35 * a })),
  room: (a, b) => space({ size: 0.12 + 0.35 * b, rt: 0.3 + 0.6 * b, dark: 5200, wet: a, dry: 1 - 0.3 * a, first: 0.9, gap: 0.002 }), bathroom: (a) => chain(space({ size: 0.13, rt: 1.05, dark: 11000, wet: 1.1 * a, dry: 1 - 0.35 * a, first: 1, gap: 0.001, cut: 300 }), eq(['peak', 1400, 1.4, 3 * a])), hall: (a, b) => space({ size: 0.6 + 0.4 * b, rt: 1.3 + 1.6 * b, dark: 4200, wet: 0.95 * a, dry: 1 - 0.25 * a, gap: 0.02 }), cathedral: (a, b) => space({ size: 1.05 + 0.4 * b, rt: 3 + 3 * b, dark: 3200, wet: 1.1 * a, dry: 1 - 0.4 * a, gap: 0.045, first: 0.25 }),
  stadium: (a) => chain(eq(['high', 170], ['peak', 1800, 0.7, 4 * a], ['low', 8000]), echo(0.31, 0.36, 0.55 * a, 2600, 0.35), space({ size: 1.4, rt: 2.6, dark: 2600, wet: 0.7 * a, dry: 1 - 0.2 * a, gap: 0.06, first: 0.2 })), concert: (a) => chain(eq(['lowshelf', 130, 0.7, 4 * a], ['peak', 3000, 0.8, 2 * a]), space({ size: 0.95, rt: 1.8, dark: 5200, wet: 0.85 * a, gap: 0.028 }), sway({ hz: 0.3, ms: [18, 1], wet: 0.15 * a, dry: 1, wide: 2 })),
  cave: (a, b) => chain(space({ size: 0.9 + 0.5 * b, rt: 2.2 + 1.8 * b, dark: 1500, wet: 1.3 * a, dry: 1 - 0.35 * a, gap: 0.03, first: 0.9, cut: 70 }), echo(0.23 + 0.2 * b, 0.45, 0.5 * a, 1300, 0.6)), tunnel: (a) => chain(echo(0.0091, 0.72, 0.5 * a, 5000), echo(0.0137, 0.6, 0.4 * a, 4000), eq(['peak', 520, 1.6, 5 * a]), space({ size: 0.7, rt: 1.9, dark: 2600, wet: 0.8 * a, dry: 1 - 0.3 * a })), plate: (a) => space({ size: 0.32, rt: 1.9, dark: 13000, wet: 0.8 * a, first: 0, gap: 0.004, cut: 250 }),
  air: (a) => chain(eq(['highshelf', 7000, 0.7, 7 * a], ['lowshelf', 200, 0.7, -3 * a]), space({ size: 0.7, rt: 1.4, dark: 15000, wet: 0.4 * a, first: 0.1, cut: 1800, gap: 0.02 })), dream: (a) => chain(eq(['highshelf', 5000, 0.7, -3 * a]), sway({ hz: 0.35, ms: [16, 3], wet: 0.6 * a, dry: 1, voices: 3, wide: 1.7 }), echo(0.38, 0.45, 0.45 * a, 2500, 0.7), space({ size: 1.1, rt: 3.6, dark: 3800, wet: 0.8 * a, dry: 1 - 0.35 * a, gap: 0.05, first: 0.1 })),
  telephone: (a) => blend(chain(mono, eq(...high2(330), ...low2(3300), ['peak', 1700, 1, 5]), drive(2.2), eq(...low2(3400))), a), megaphone: (a) => blend(chain(mono, eq(...high2(480), ['peak', 1500, 1.6, 9]), drive(3 + 9 * a, 0.25), eq(...low2(4200), ['peak', 2100, 2.2, 6], ['high', 420]), echo(0.055, 0.25, 0.3, 2500)), Math.min(1, 0.5 + a * 0.7)),
  walkie: (a, b) => chain(blend(chain(mono, press(0.18, 6, 0.004, 0.09), eq(...high2(520), ...low2(2700), ['peak', 1300, 1.4, 5]), drive(3 + 7 * a), crush(7, 5), eq(...low2(3000), ['high', 450])), Math.min(1, 0.4 + a)), dust({ hiss: 0.18 * b, crackle: 0.25 * b, rate: 14, band: [700, 3000] })), radio: (a) => blend(chain(eq(['high', 420, 0.5], ['low', 2800, 0.5]), map((v) => Math.tanh(v * 3.2) * 0.75)), a),
  broadcast: (a) => chain(eq(['high', 75], ['lowshelf', 170, 0.7, 4 * a], ['peak', 380, 1, -3 * a], ['peak', 4200, 0.8, 3.5 * a], ['highshelf', 10000, 0.7, 2 * a]), press(0.16, 1 + 4 * a, 0.005, 0.12, 3), drive(0.6 + a, 0.1)),
  lofi: (a) => chain(sway({ hz: 0.8, ms: [8, 1.6 * a], wet: 1, dry: 0 }), sway({ hz: 5.3, ms: [3, 0.1 * a], wet: 1, dry: 0 }), eq(['low', mixTo(12000, 2700, a)], ['high', 60 + 90 * a], ['peak', 400, 0.8, 3 * a]), drive(1 + 1.6 * a, 0.3), dust({ hiss: 0.022 * a, band: [400, 5000] })), vinyl: (a, b) => chain(sway({ hz: 0.556, ms: [6, 1.1 * a], wet: 1, dry: 0 }), eq(['high', 40 + 60 * a], ['low', mixTo(15000, 6500, a)], ['peak', 900, 0.7, 2.5 * a]), drive(1 + a, 0.25), dust({ hiss: 0.012 * b, crackle: 0.9 * b, rate: 26, rumble: 0.5 * b * a, turn: 1.8 })),
  gramophone: (a, b) => chain(mono, sway({ hz: 1.28, ms: [6, 0.55 * a], wet: 1, dry: 0 }), blend(chain(eq(...high2(420), ...low2(3400), ['peak', 1100, 2.4, 8], ['peak', 2200, 3, 5]), drive(3, 0.35), eq(...low2(3600))), Math.min(1, 0.3 + a)), dust({ hiss: 0.05 * b, crackle: 1.1 * b, rate: 45, band: [700, 5000], turn: 0.78 })), arcade: (a) => chain(mono, eq(['low', mixTo(9000, 3800, a)]), press(0.3, 3, 0.005, 0.1), crush(Math.round(mixTo(7, 3, a)), Math.round(mixTo(3, 10, a))), eq(['low', 9000])), distorted: (a) => chain(eq(['high', 90], ['peak', 900, 0.7, 4]), drive(4 + 30 * a * a, 0.35), eq(['low', 6500], ['highshelf', 4000, 0.7, -2])),
  muffled: (a) => eq(...low2(mixTo(3000, 380, a ** 0.7)), ['lowshelf', 150, 0.7, 3 * a]), underwater: (a) => chain(sway({ hz: 1.1, ms: [9, 1.8 * a], wet: 0.75, dry: 0.4, voices: 2, wide: 1.4 }), swell(mixTo(1800, 420, a), 0.55, 0.7, 2.2), space({ size: 0.6, rt: 1.3, dark: 700, wet: 0.5 * a, cut: 60 })), warm: (a) => chain(eq(['lowshelf', 240, 0.7, 5 * a], ['highshelf', 5500, 0.7, -5 * a]), drive(0.5 + 0.9 * a, 0.3)), bright: (a) => eq(['highshelf', 3500, 0.7, 9 * a], ['peak', 300, 0.8, -3 * a]), crisp: (a) => chain(layers([eq(['peak', 4500, 0.9, 5 * a]), 1], [chain(eq(...high2(3500)), drive(6), eq(['high', 5000])), 0.28 * a]), eq(['lowshelf', 180, 0.7, -3 * a])),
  bass: (a) => eq(['lowshelf', 150, 0.8, 15 * a], ['peak', 90, 0.9, 3 * a]), sub: (a) => layers([eq(['lowshelf', 70, 0.8, 12 * a]), 1], [chain(mono, eq(...low2(160)), drive(5, 0.5), eq(...low2(110), ['high', 28])), 0.6 * a]), treble: (a) => eq(['highshelf', 5000, 0.8, 14 * a], ['lowshelf', 300, 0.7, -7 * a]),
  chorus: (a, b) => sway({ hz: 0.25 + 2 * b, ms: [16, 3.2], wet: 1.1 * a, dry: 1 - 0.25 * a, voices: 3, wide: 1.9 }), flanger: (a, b) => sway({ hz: 0.08 + 1.2 * b, ms: [3.2, 2.7], wet: a, dry: 1 - 0.25 * a, back: 0.72 * a, wide: 0.5 }), phaser: (a, b) => phaser(0.1 + 1.8 * b, a), tremolo: (a, b) => tremolo(2 + 12 * b, a), vibrato: (a, b) => sway({ hz: 3 + 5 * b, ms: [5, 0.25 + 1.6 * a], wet: 1, dry: 0 }), orbit: (a, b) => orbit(0.05 + 0.35 * b, a),
};

/** A second of something like talk: a buzz through three mouth shapes and some breath, with syllables. Used to weigh what an effect does to loudness. */
let talk: F | null = null;
const speech = () => {
  if (talk) return talk;
  const n = R * 1.2, x = new Float32Array(Math.floor(n / BLOCK) * BLOCK), rnd = rng(5); let p = 0;
  for (let i = 0; i < x.length; i++) { const t = i / R, f = 135 + 25 * Math.sin(TAU * 1.7 * t); p += f / R; if (p >= 1) { p -= 1; x[i] = 1; } x[i] += (rnd() - 0.5) * 0.06; x[i] *= Math.max(0, Math.sin(Math.PI * 4 * t)) ** 0.6; }
  const y = new Float32Array(x.length); for (const [f, q, g] of [[550, 5, 1], [1500, 8, 0.6], [2600, 9, 0.35], [6500, 2, 0.05]] as const) { const z = x.slice(); new Biquad('band', f, q).run(z, 0); for (let i = 0; i < y.length; i++) y[i] += z[i] * g; }
  new Biquad('low', 300, 0.5).run(x, 0); for (let i = 0; i < y.length; i++) y[i] += x[i] * 1.1;
  let e = 0; for (const v of y) e += v * v; const g = 0.13 / Math.sqrt(e / y.length); for (let i = 0; i < y.length; i++) y[i] *= g; return (talk = y);
};
const weighed = new Map<string, number>();
/** What brings an effect back to the loudness of the sound that went in. */
const even = (key: string, make: () => Stage) => {
  let g = weighed.get(key);
  if (g === undefined) {
    const x = speech(), s = make(), a = new KFilter(), b = new KFilter(), c = new KFilter(), l = new Float32Array(BLOCK), r = new Float32Array(BLOCK); let e0 = 0, e1 = 0;
    for (let o = 0; o < x.length; o += BLOCK) { l.set(x.subarray(o, o + BLOCK)); r.set(l); e0 += 2 * a.run(l, BLOCK); s.run(l, r, o); e1 += b.run(l, BLOCK) + c.run(r, BLOCK); }
    weighed.set(key, (g = Math.min(6, Math.max(0.12, Math.sqrt(e0 / (e1 + 1e-9)))))); if (weighed.size > 400) weighed.delete(weighed.keys().next().value!);
  }
  return g;
};
/** Rounds off what would go over the top. */
const soft = map((v) => { const q = Math.abs(v); return q > 0.75 ? Math.sign(v) * (0.75 + 0.2 * Math.tanh((q - 0.75) / 0.2)) : v; });

/** Where real talk came out louder or quieter than the made-up one. */
const TRIM: Record<string, number> = { underwater: 0.62, monster: 0.77, ghost: 0.77, muffled: 0.9, megaphone: 1.4, treble: 1.25, bright: 1.2, bass: 1.15 };
/** One of the audio effects, as loud as the sound it is laid on. */
export const voiceStage = (id: string, a: number, b: number): Stage | null => {
  const m = MAKE[id]; if (!m) return null;
  const one = () => m(a, b); return chain(one(), gain(even(`${id}|${a.toFixed(3)}|${b.toFixed(3)}`, one) * (TRIM[id] ?? 1)), soft);
};
export const made = Object.keys(MAKE);

/** Makes a voice stand out: rumble out, sharp s sounds tamed, quiet words nearer to loud ones, and clearer in the middle. */
export const enhanceStage = (k: number): Stage => {
  // How loud the talk is on the whole is followed slowly, so that the evening works alike on a quiet and on a loud recording.
  const S = 1 - Math.exp(-1 / (1.5 * R)), hot = [new Biquad('high', 5200, 0.6), new Biquad('low', 10500, 0.7)], a = new Float32Array(BLOCK), b = new Float32Array(BLOCK); let lv = 0, wt = 0, fast = 0, g = 1, e = 0, all = 0, cut = 1;
  const level: Stage = { late: 0, pre: 3, run(l, r) { for (let i = 0; i < BLOCK; i++) { const p = (l[i] * l[i] + r[i] * r[i]) / 2; fast += (p > fast ? 0.004 : 0.0003) * (p - fast); if (fast > 2e-6 && fast > (lv / (wt + 1e-9)) * 0.015) { lv += S * (p - lv); wt += S * (1 - wt); } if (!(i & 15)) { const mean = Math.sqrt(lv / (wt + 1e-9)) + 1e-6, now = Math.sqrt(fast) + 1e-6, d = now / mean, want = d < 0.08 ? 1 : Math.min(2.2, Math.max(0.35, (d / 1.1) ** (-0.6 * k))); g += (want - g) * (want < g ? 0.02 : 0.004); } l[i] *= g; r[i] *= g; } } };
  const sharp: Stage = { late: 0, pre: 0.05, run(l, r) { a.set(l); b.set(r); for (const h of hot) { h.run(a, 0); h.run(b, 2); } for (let i = 0; i < BLOCK; i++) { const p = (a[i] * a[i] + b[i] * b[i]) / 2, q = (l[i] * l[i] + r[i] * r[i]) / 2; e += (p > e ? 0.02 : 0.002) * (p - e); all += (q > all ? 0.002 : 0.0002) * (q - all); const over = Math.sqrt(e / (all + 1e-9)) / 0.38, want = over > 1 ? Math.max(1 - 0.75 * k, over ** (-1.2 * k)) : 1; cut += (want - cut) * 0.01; l[i] -= a[i] * (1 - cut); r[i] -= b[i] * (1 - cut); } } };
  const make = () => chain(eq(...high2(85), ['peak', 280, 1, -2.5 * k], ['peak', 3400, 0.8, 4 * k], ['highshelf', 9500, 0.7, 2.5 * k]));
  return chain(make(), sharp, level, gain(even(`enhance|${k.toFixed(2)}`, make)), soft);
};
export const cleanStage = (step: (l: F, r: F) => void): Stage => ({ late: 4 * BLOCK, pre: 1.5, run(l, r) { step(l, r); } });
