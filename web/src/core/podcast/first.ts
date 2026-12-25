// Which microphone hears a voice first. Sound needs 3 ms for a metre, so it reaches the microphone in front of the one who
// speaks some thousandths of a second before all others. A microphone or a mixing desk that evens out loudness by itself
// hides who is loud, but it cannot hide who is early. Every tenth of a second the sound of each two microphones is laid over
// each other (only the timing in every pitch counts, not the strength). The lags gather around one value for each person;
// how far apart these lie, the start of each device and how its clock runs away are learned while people talk.
import { fft } from './sync.ts';

export const EAR = 8000; // samples a second
const N = 2048, HOP = 0.1, KEEP = 6000 /* hops from which is learned: ten minutes, so that somebody who listens for long is not forgotten */, REACH = 0.08, BIN = 2.5e-4, FAR = 0.25 /* seconds: a jump in a device's time */;
const hill = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / N));
interface Ear { x: Float32Array; n: number /* samples so far, on this device's own count */; at0: number }
/** For two microphones: how fast their clocks part, and the lag when the one or the other speaks. */
interface Two { slope: number; lo: number; hi: number; sure: number }

export class First {
  private ears: Ear[]; private lags: Float32Array[]; private n = 0; private known: (Two | null)[]; private count: number;
  constructor(count: number) { this.count = count; this.ears = Array.from({ length: count }, () => ({ x: new Float32Array(EAR * 8), n: 0, at0: -1 })); this.lags = Array.from({ length: count * count }, () => new Float32Array(KEEP).fill(NaN)); this.known = this.lags.map(() => null); }
  /** Sound of a microphone, EAR samples a second, without holes; `at`: second of the recording of the first sample. */
  hear(mic: number, at: number, v: Float32Array) {
    const e = this.ears[mic]; if (e.at0 < 0 || Math.abs(e.at0 + e.n / EAR - at) > FAR) { if (e.at0 >= 0) this.forget(mic); e.at0 = 0; e.n = Math.round(at * EAR); }
    for (let i = 0; i < v.length; i++) e.x[(e.n + i) % e.x.length] = v[i]; e.n += v.length;
    this.go();
  }
  /** What was heard of a device before its time jumped fits no longer. */
  private forget(mic: number) { for (let b = 0; b < this.count; b++) for (const q of [mic * this.count + b, b * this.count + mic]) { this.lags[q].fill(NaN); this.known[q] = null; } }
  private go() {
    for (;;) {
      const most = Math.max(...this.ears.map((e) => e.n)), from = Math.round((this.n + 0.5) * HOP * EAR) - N / 2, on = this.ears.map((e) => e.n >= from + N && e.n - from <= e.x.length && from >= 0);
      if (on.filter(Boolean).length < this.count && most < from + N + EAR * 2) return; // one that has stopped is waited for two seconds
      const S = on.map((o, w) => { if (!o) return null; const e = this.ears[w], re = new Float64Array(N), im = new Float64Array(N); let p = 0; for (let i = 0; i < N; i++) { re[i] = e.x[(from + i) % e.x.length] * hill[i]; p += re[i] * re[i]; } if (p < N * 1e-9) return null; fft(re, im); return { re, im }; });
      for (let a = 0; a < this.count; a++) for (let b = a + 1; b < this.count; b++) this.lags[a * this.count + b][this.n % (KEEP)] = S[a] && S[b] ? lagOf(S[a]!, S[b]!) : NaN;
      this.n++;
    }
  }
  /** Learns from the last minutes. Gives back how sure it is that everybody can be told apart, 0 to 1. */
  learn(): number {
    let sure = 1; const from = Math.max(0, this.n - KEEP);
    for (let a = 0; a < this.count; a++) for (let b = a + 1; b < this.count; b++) { const l = this.lags[a * this.count + b], ps: [number, number][] = []; for (let i = from; i < this.n; i++) { const y = l[i % (KEEP)]; if (y === y) ps.push([i * HOP, y]); } const k = heaps(ps); this.known[a * this.count + b] = k; sure = Math.min(sure, k?.sure ?? 0); }
    return this.count > 1 ? sure : 0;
  }
  /** At second `t`: 1 when `a` hears it before `b`, -1 the other way, 0 when that is not clear. */
  tell(a: number, b: number, t: number): number {
    if (a > b) return -this.tell(b, a, t); const i = Math.floor(t / HOP + 1e-6), k = this.known[a * this.count + b]; if (!k || i < 0 || i >= this.n || i < this.n - KEEP) return 0; const y = this.lags[a * this.count + b][i % (KEEP)]; if (y !== y) return 0;
    const p = y - k.slope * i * HOP, near = 0.0007; return Math.abs(p - k.lo) < near ? 1 : Math.abs(p - k.hi) < near ? -1 : 0;
  }
}
type Freq = { re: Float64Array; im: Float64Array };
/** How many seconds later a sound comes in a than in b; NaN when nothing stands out. */
const lagOf = (A: Freq, B: Freq): number => {
  const x = new Float64Array(N), y = new Float64Array(N), lo = Math.round((150 / EAR) * N), hi = Math.round((3700 / EAR) * N);
  for (let i = lo; i < hi; i++) { const u = A.re[i] * B.re[i] + A.im[i] * B.im[i], v = A.im[i] * B.re[i] - A.re[i] * B.im[i], m = Math.hypot(u, v); if (m < 1e-14) continue; const w = m ** -0.85; x[i] = u * w; y[i] = v * w; x[N - i] = x[i]; y[N - i] = -y[i]; }
  fft(x, y, true); const R = Math.round(REACH * EAR), at = (s: number) => x[(s + N) & (N - 1)]; let best = 0, top = 0, all = 0; for (let s = -R; s <= R; s++) { const v = at(s); all += v * v; if (v > top) { top = v; best = s; } }
  if (!(top > 0) || Math.abs(best) >= R || top < 5.5 * Math.sqrt(all / (2 * R + 1))) return NaN;
  const l = at(best - 1), r = at(best + 1), d = l - 2 * top + r; return (best + (d < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (l - r)) / d)) : 0)) / EAR;
};
/** The clock at which the lags draw together, and the outermost two values around which they gather. */
const heaps = (all: [number, number][]): Two | null => {
  if (all.length < 40) return null; const each = Math.ceil(all.length / 1500), ps = all.filter((_, i) => i % each === 0), fine = Math.min(1e-5, (4 * BIN) / (ps[ps.length - 1][0] - ps[0][0])), wide = Math.ceil(2e-4 / fine); const mid = ps[ps.length >> 1][0], n = Math.ceil((2 * REACH + 0.06) / BIN), zero = REACH + 0.03; let best = -1, slope = 0, H = new Float32Array(n);
  for (let k = -wide; k <= wide; k++) { const q = k * fine, h = new Float32Array(n); for (const [t, y] of ps) { const i = Math.round((y - q * (t - mid) + zero) / BIN); if (i > 0 && i < n) h[i]++; } let s = 0; for (let i = 1; i < n - 1; i++) { const v = h[i - 1] + h[i] + h[i + 1]; s += v * v; } if (s > best) { best = s; slope = q; H = h; } }
  const near = (i: number) => { let s = 0; for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) s += H[j]; return s; }, tops: number[] = [], least = Math.max(12, ps.length * 0.04);
  for (let i = 0; i < n; i++) { const v = near(i); if (v < least) continue; const l = tops.at(-1); if (l !== undefined && i - l < 6) { if (v > near(l)) tops[tops.length - 1] = i; } else tops.push(i); }
  if (tops.length < 2) return null; const a = tops[0], b = tops[tops.length - 1], y = (i: number) => { let s = 0, w = 0; for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) { s += H[j] * j; w += H[j]; } return (s / w) * BIN - zero - slope * mid; };
  const inside = tops.reduce((s, i) => s + near(i), 0) / ps.length; return (b - a) * BIN < 0.0015 ? null : { slope, lo: y(a), hi: y(b), sure: Math.max(0, Math.min(1, (inside - 0.3) / 0.4)) };
};
