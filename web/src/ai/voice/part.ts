// Parts the voice from everything else in a sound, 48 kHz. The network (DPDFNet by Ceva, Apache 2.0) looks at the spectrum a
// hundred times a second and says how much of every frequency is voice, and how the lowest 96, where a voice lives, are put
// together from five moments next to each other. This file is all around it: spectrum, what the network is told, and the way
// back to sound. Both sides of a stereo sound share one judgement, so a voice stays where it was in the room.
import { Fft } from '../../engine/fft.ts';
import { LOUD, SIZE } from './start.ts';

export const HOP = 480, RATE = 48000;
const WIN = HOP * 2, HALF = HOP + 1, LOW = 96, TAPS = 5, AHEAD = 2, KEEP = 0.98;
/** Frames the network needs from before the ones it is asked about. */
const BEFORE = 2, LONG = 6;
const window_ = Float64Array.from({ length: WIN }, (_, i) => { const s = Math.sin((Math.PI * (i + 0.5)) / WIN); return Math.sin(0.5 * Math.PI * s * s); });
/** One look of the network: `erb` holds frames + 2 rows of 481, `spec` two planes of frames + 6 rows of 96. */
export type Net = (erb: Float32Array, spec: Float32Array, frames: number) => Promise<{ mask: Float32Array; mix: Float32Array }>;

interface Frame { x: Float64Array[]; m: Float32Array | null; c: Float32Array | null } // x: left real, left imaginary, and the same for right; voice in it once m is known

export class Parter {
  private fft = new Fft(WIN); private a = LOUD.slice(); private b = SIZE.slice();
  private last: [Float64Array, Float64Array] = [new Float64Array(HOP), new Float64Array(HOP)]; private over: [Float64Array, Float64Array] = [new Float64Array(HOP), new Float64Array(HOP)];
  private erb = new Float32Array(BEFORE * HALF); private spec = [new Float32Array(LONG * LOW), new Float32Array(LONG * LOW)];
  private frames = new Map<number, Frame>(); private n = 0; private out = 0; private skip = HOP;
  private re = new Float64Array(WIN); private im = new Float64Array(WIN);
  constructor(private net: Net, private two = true) {}

  /** Takes a whole number of steps of sound and gives back what is ready, a little later than it came in. */
  async feed(l: Float32Array, r: Float32Array): Promise<[Float32Array, Float32Array]> {
    const T = l.length / HOP; if (!Number.isInteger(T)) throw new Error('Sound has to come in whole steps.');
    const erb = new Float32Array((T + BEFORE) * HALF), sr = new Float32Array((T + LONG) * LOW), si = new Float32Array((T + LONG) * LOW); erb.set(this.erb); sr.set(this.spec[0]); si.set(this.spec[1]);
    for (let t = 0; t < T; t++) this.look(l, r, t * HOP, erb.subarray((t + BEFORE) * HALF, (t + BEFORE + 1) * HALF), sr.subarray((t + LONG) * LOW), si.subarray((t + LONG) * LOW));
    this.erb = erb.slice(T * HALF); this.spec = [sr.slice(T * LOW), si.slice(T * LOW)];
    const spec = new Float32Array(sr.length * 2); spec.set(sr); spec.set(si, sr.length);
    const { mask, mix } = await this.net(erb, spec, T), W = mask.length / T, first = this.n - T;
    for (let t = 0; t < T; t++) {
      // What the network says at one moment is about the moment two steps before.
      const f = this.frames.get(first + t - AHEAD); if (!f) continue;
      const m = mask.subarray(t * W, (t + 1) * W); f.c = mix.slice(t * LOW * TAPS * 2, (t + 1) * LOW * TAPS * 2); f.m = m;
      for (const x of f.x) { for (let k = 0; k < W; k++) x[k] *= m[k]; for (let k = W; k < HALF; k++) x[k] *= m[2 * W - k - 1]; }
    }
    const till = this.n - AHEAD * 2, L: Float32Array[] = [], R: Float32Array[] = []; for (; this.out < till; this.out++) { const [a, b] = this.back(this.out); if (this.skip) { this.skip = 0; continue; } L.push(a); R.push(b); }
    for (const k of this.frames.keys()) if (k < this.out - AHEAD) this.frames.delete(k);
    return [join(L), join(R)];
  }
  /** The rest, after the last piece: as much as is still owed. */
  async end(): Promise<[Float32Array, Float32Array]> { const z = new Float32Array(HOP * (AHEAD * 2 + 1)); return this.feed(z, z); }

  /** One moment: its spectrum, and what the network is told about it. */
  private look(l: Float32Array, r: Float32Array, o: number, erb: Float32Array, sr: Float32Array, si: Float32Array) {
    const { re, im, last: [p, q], a, b } = this;
    for (let i = 0; i < HOP; i++) { const w = window_[i], v = window_[HOP + i]; re[i] = p[i] * w; im[i] = q[i] * w; re[HOP + i] = l[o + i] * v; im[HOP + i] = r[o + i] * v; p[i] = l[o + i]; q[i] = r[o + i]; }
    this.fft.run(re, im); // both sides at once, as the real and the imaginary half
    const x = Array.from({ length: this.two ? 4 : 2 }, () => new Float64Array(HALF)), s = 1 / WIN;
    for (let k = 0; k < HALF; k++) {
      const j = k ? WIN - k : 0, lr = (re[k] + re[j]) / 2, li = (im[k] - im[j]) / 2, rr = (im[k] + im[j]) / 2, ri = (re[j] - re[k]) / 2, u = this.two ? (lr + rr) / 2 : lr, v = this.two ? (li + ri) / 2 : li;
      x[0][k] = lr; x[1][k] = li; if (this.two) { x[2][k] = rr; x[3][k] = ri; }
      const size = Math.hypot(u, v) * s, db = 10 * Math.log10(size + 1e-10); a[k] = KEEP * a[k] + (1 - KEEP) * db; erb[k] = (db - a[k]) / 40;
      if (k < LOW) { b[k] = KEEP * b[k] + (1 - KEEP) * size; const g = s / Math.sqrt(b[k] + 1e-12); sr[k] = u * g; si[k] = v * g; }
    }
    this.frames.set(this.n++, { x, m: null, c: null });
  }
  /** The voice of one moment as sound; it ends the step before it. */
  private back(n: number): [Float32Array, Float32Array] {
    const { re, im, over } = this, f = this.frames.get(n)!, c = f.c!, near = Array.from({ length: TAPS }, (_, i) => this.frames.get(n + i - 2)), y = f.x.map((v) => v.slice());
    for (let side = 0; side < f.x.length; side += 2) for (let k = 0; k < LOW; k++) {
      let u = 0, v = 0; for (let i = 0; i < TAPS; i++) { const g = near[i]; if (!g) continue; const p = g.x[side][k], q = g.x[side + 1][k], s = c[(k * TAPS + i) * 2], t = c[(k * TAPS + i) * 2 + 1]; u += p * s - q * t; v += p * t + q * s; }
      y[side][k] = u; y[side + 1][k] = v;
    }
    const [lr, li, rr, ri] = this.two ? y : [y[0], y[1], null, null];
    for (let k = 0; k < HALF; k++) { const a = lr[k], b = k && k < HOP ? li[k] : 0, p = rr ? rr[k] : 0, q = ri && k && k < HOP ? ri[k] : 0; re[k] = a - q; im[k] = b + p; if (k && k < HOP) { re[WIN - k] = a + q; im[WIN - k] = p - b; } }
    this.fft.run(im, re);
    const l = new Float32Array(HOP), r = rr ? new Float32Array(HOP) : l;
    for (let i = 0; i < HOP; i++) { const w = window_[i] / WIN, v = window_[HOP + i] / WIN; l[i] = re[i] * w + over[0][i]; over[0][i] = re[HOP + i] * v; if (rr) { r[i] = im[i] * w + over[1][i]; over[1][i] = im[HOP + i] * v; } }
    return [l, r];
  }
}
const join = (p: Float32Array[]) => { const o = new Float32Array(p.length * HOP); p.forEach((x, i) => o.set(x, i * HOP)); return o; };
