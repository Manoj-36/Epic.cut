// Sound into the numbers speech models were trained on. Each recipe copies its original exactly; tests compare them
// with the original code's output, because a model fed slightly different numbers hears worse and nothing says so.
export const RATE = 16000;

// ---------- Fourier ----------

/** Fourier transform for any length made of small factors (400 = 4 4 5 5, 512 = 4 4 4 4 2). */
export class Fourier {
  private plan: number[] = [];
  private c: Float64Array; private s: Float64Array;
  private tr = new Float64Array(8); private ti = new Float64Array(8);
  re: Float64Array; im: Float64Array; private a: Float64Array; private b: Float64Array;
  readonly n: number;
  constructor(n: number) {
    this.n = n; let m = n;
    for (const p of [4, 2, 3, 5, 7]) while (m % p === 0) { this.plan.push(p); m /= p; }
    if (m !== 1) throw new Error(`No transform of length ${n}.`);
    this.c = Float64Array.from({ length: n }, (_, i) => Math.cos((2 * Math.PI * i) / n)); this.s = Float64Array.from({ length: n }, (_, i) => -Math.sin((2 * Math.PI * i) / n));
    this.re = new Float64Array(n); this.im = new Float64Array(n); this.a = new Float64Array(n); this.b = new Float64Array(n);
  }
  private go(out: number, from: number, step: number, depth: number) {
    const p = this.plan[depth], m = this.n / step / p, { re, im, a, b, c, s, tr, ti, n } = this;
    if (m === 1) for (let q = 0; q < p; q++) { re[out + q] = a[from + q * step]; im[out + q] = b[from + q * step]; }
    else for (let q = 0; q < p; q++) this.go(out + q * m, from + q * step, step * p, depth + 1);
    for (let k = 0; k < m; k++) {
      for (let q = 0; q < p; q++) { const w = (q * k * step) % n, x = re[out + q * m + k], y = im[out + q * m + k]; tr[q] = x * c[w] - y * s[w]; ti[q] = x * s[w] + y * c[w]; }
      for (let r = 0; r < p; r++) {
        let x = tr[0], y = ti[0];
        for (let q = 1; q < p; q++) { const w = ((q * r) % p) * (n / p); x += tr[q] * c[w] - ti[q] * s[w]; y += tr[q] * s[w] + ti[q] * c[w]; }
        re[out + r * m + k] = x; im[out + r * m + k] = y;
      }
    }
  }
  /** Power of two real frames at once: one rides in the imaginary part of the other. */
  power(x: Float64Array, y: Float64Array, px: Float64Array, py: Float64Array) {
    this.a.set(x); this.b.set(y); this.go(0, 0, 1, 0);
    const { re, im, n } = this;
    for (let k = 0; k <= n >> 1; k++) {
      const j = (n - k) % n, xr = (re[k] + re[j]) / 2, xi = (im[k] - im[j]) / 2, yr = (im[k] + im[j]) / 2, yi = (re[j] - re[k]) / 2;
      px[k] = xr * xr + xi * xi; py[k] = yr * yr + yi * yi;
    }
  }
}

// ---------- mel ----------

const toMel = (f: number) => (f < 1000 ? (3 * f) / 200 : 15 + (Math.log(f / 1000) * 27) / Math.log(6.4));
const toHz = (m: number) => (m < 15 ? (200 * m) / 3 : 1000 * Math.exp((Math.log(6.4) * (m - 15)) / 27));
/** Triangles on Slaney's scale with equal areas, as librosa makes them. Stored as [first bin, weights]. */
export const melBank = (mels: number, fft: number, rate = RATE): [number, Float64Array][] => {
  const top = toMel(rate / 2), hz = Array.from({ length: mels + 2 }, (_, i) => toHz((top * i) / (mels + 1)));
  return Array.from({ length: mels }, (_, m) => {
    const [l, c, r] = [hz[m], hz[m + 1], hz[m + 2]], w: number[] = [];
    let first = -1;
    for (let k = 0; k <= fft >> 1; k++) {
      const f = (k * rate) / fft, v = Math.min((f - l) / (c - l), (r - f) / (r - c));
      if (v > 0) { if (first < 0) first = k; w.push((v * 2) / (r - l)); }
    }
    return [Math.max(0, first), Float64Array.from(w)];
  });
};

export interface MelRecipe {
  /** `whisper`: log10, floor 8 under the loudest, scaled to about -1..1. `nemo`: natural log, each band to mean 0 and deviation 1. */
  kind: 'whisper' | 'nemo';
  mels: number; fft: number; window: number; hop: number;
  preemph?: number; // nemo: 0.97
  edge?: 'mirror' | 'zero'; // what lies before the first sample
}
export const WHISPER_MEL: MelRecipe = { kind: 'whisper', mels: 80, fft: 400, window: 400, hop: 160 };
export const NEMO_MEL: MelRecipe = { kind: 'nemo', mels: 80, fft: 512, window: 400, hop: 160, preemph: 0.97 };

const kept = new Map<string, { f: Fourier; bank: [number, Float64Array][]; win: Float64Array }>();
const tools = (r: MelRecipe) => {
  const key = [r.kind, r.mels, r.fft, r.window].join();
  let t = kept.get(key);
  if (!t) {
    // Whisper's window repeats, NeMo's is symmetric. A window shorter than the transform sits in its middle.
    const win = new Float64Array(r.fft), off = (r.fft - r.window) >> 1, d = r.kind === 'whisper' ? r.window : r.window - 1;
    for (let i = 0; i < r.window; i++) win[off + i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / d);
    t = { f: new Fourier(r.fft), bank: melBank(r.mels, r.fft), win };
    kept.set(key, t);
  }
  return t;
};

/** Log-mel picture, band by band. `pad` fills up with silence to that many samples (Whisper always sees 30 s). */
export const logMel = (x: Float32Array, r: MelRecipe, pad = 0): { data: Float32Array<ArrayBuffer>; frames: number } => {
  const { f, bank, win } = tools(r), n = Math.max(x.length, pad), N = r.fft, h = N >> 1;
  const frames = r.kind === 'whisper' ? Math.floor(n / r.hop) : Math.floor(n / r.hop) + 1;
  const pre = r.preemph ?? 0, mirror = r.edge !== 'zero';
  const raw = (i: number) => (i < x.length ? x[i] : 0), at = (i: number) => {
    if (i < 0) { if (!mirror) return 0; i = -i; } else if (i >= n) { if (!mirror) return 0; i = 2 * n - 2 - i; }
    if (i < 0 || i >= n) return 0;
    return pre && i ? raw(i) - pre * raw(i - 1) : raw(i);
  };
  const out = new Float32Array(r.mels * frames), a = new Float64Array(N), b = new Float64Array(N), pa = new Float64Array(h + 1), pb = new Float64Array(h + 1);
  // Everything after the sound is the same silence; no need to work it out frame by frame.
  const last = Math.min(frames, Math.ceil((x.length + h) / r.hop) + 1), quiet = r.kind === 'whisper' ? -10 : Math.log(2 ** -24);
  let top = -Infinity;
  const put = (t: number, p: Float64Array) => {
    for (let m = 0; m < r.mels; m++) {
      const [k0, w] = bank[m]; let e = 0;
      for (let k = 0; k < w.length; k++) e += w[k] * p[k0 + k];
      const v = r.kind === 'whisper' ? Math.log10(Math.max(1e-10, e)) : Math.log(e + 2 ** -24);
      out[m * frames + t] = v; if (v > top) top = v;
    }
  };
  for (let t = 0; t < last; t += 2) {
    const i = t * r.hop - h, j = i + r.hop;
    for (let q = 0; q < N; q++) { const w = win[q]; a[q] = w ? w * at(i + q) : 0; b[q] = w ? w * at(j + q) : 0; }
    f.power(a, b, pa, pb); put(t, pa); if (t + 1 < frames) put(t + 1, pb);
  }
  for (let m = 0; m < r.mels; m++) if (last < frames) out.fill(quiet, m * frames + last, (m + 1) * frames);
  if (r.kind === 'whisper') { top = Math.max(top, last < frames ? quiet : -Infinity); for (let i = 0; i < out.length; i++) out[i] = (Math.max(out[i], top - 8) + 4) / 4; } else {
    const real = Math.max(2, Math.min(frames, Math.floor(x.length / r.hop)));
    for (let m = 0; m < r.mels; m++) {
      const o = m * frames; let s = 0, d = 0;
      for (let t = 0; t < real; t++) s += out[o + t];
      s /= real; for (let t = 0; t < real; t++) d += (out[o + t] - s) ** 2;
      d = Math.sqrt(d / (real - 1)) + 1e-5; for (let t = 0; t < frames; t++) out[o + t] = t < real ? (out[o + t] - s) / d : 0;
    }
  }
  return { data: out, frames };
};

/** wav2vec2 and its kin take the plain wave, brought to mean 0 and deviation 1. */
export const evenWave = (x: Float32Array): Float32Array<ArrayBuffer> => { let s = 0, d = 0; for (const v of x) s += v; s /= x.length || 1; for (const v of x) d += (v - s) ** 2; d = Math.sqrt(d / (x.length || 1) + 1e-7); return Float32Array.from(x, (v) => (v - s) / d); };

// ---------- 16 kHz ----------

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const banks = new Map<number, { up: number; down: number; half: number; w: Float32Array[] }>();
/** Extra seconds needed on each side of a piece so that its edges come out right. */
export const MARGIN = 0.01;
/** Brings sound to 16 kHz. Cuts off what 16 kHz cannot hold first, or hiss would fold back as false speech.
 *  `skip`: seconds of margin at the front of x; `n`: samples wanted. */
export const to16k = (x: Float32Array, rate: number, skip = 0, n = Math.round((x.length / rate - skip) * RATE)): Float32Array<ArrayBuffer> => {
  const out = new Float32Array(Math.max(0, n));
  if (rate === RATE) { const o = Math.round(skip * RATE); out.set(x.subarray(o, o + out.length)); return out; }
  let b = banks.get(rate);
  if (!b) {
    const g = gcd(rate, RATE), up = RATE / g, down = rate / g, cut = (Math.min(rate, RATE) / rate) * 0.94, half = Math.ceil(24 / cut);
    // One set of weights for every position the new samples can take between the old ones.
    b = { up, down, half, w: Array.from({ length: up }, (_, p) => {
      const w = new Float32Array(half * 2); let s = 0;
      for (let i = 0; i < half * 2; i++) { const d = i - half + 1 - p / up, y = d * cut * Math.PI, k = Math.abs(d) / half; w[i] = k >= 1 ? 0 : (Math.abs(y) < 1e-9 ? 1 : Math.sin(y) / y) * (0.42 + 0.5 * Math.cos(Math.PI * k) + 0.08 * Math.cos(2 * Math.PI * k)); s += w[i]; }
      return w.map((v) => v / s);
    }) };
    banks.set(rate, b);
  }
  const s0 = Math.round(skip * rate);
  for (let i = 0; i < out.length; i++) {
    const pos = i * b.down, j = s0 + Math.floor(pos / b.up) - b.half + 1, w = b.w[pos % b.up];
    let v = 0; for (let k = Math.max(0, -j), e = Math.min(w.length, x.length - j); k < e; k++) v += w[k] * x[j + k];
    out[i] = v;
  }
  return out;
};
