// How loud something sounds, as ITU-R BS.1770 measures it (LUFS), and a limiter that keeps the loudest peaks under a ceiling without a crackle.
/** The two filters in front of the measure, at 48 kHz: the head in the way of high notes, and the ear that hardly hears low ones. */
const K = [[1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585], [1, -2, 1, -1.99004745483398, 0.99007225036621]];
export class KFilter {
  private z = new Float64Array(4);
  run(x: Float32Array, n: number) { const z = this.z; let e = 0; for (let i = 0; i < n; i++) { let v = x[i]; for (let s = 0; s < 2; s++) { const c = K[s], y = c[0] * v + z[s * 2]; z[s * 2] = c[1] * v - c[3] * y + z[s * 2 + 1]; z[s * 2 + 1] = c[2] * v - c[4] * y; v = y; } e += v * v; } return e; }
}
const lufs = (e: number) => -0.691 + 10 * Math.log10(e + 1e-15);
const STEP = 480, PART = 10; // 10 ms, and ten of these are the tenth of a second by which the measure's windows of 0.4 s move on

/** Listens to a sound once. Afterwards it can also tell how loud it would be with the limiter behind a gain, without playing it again. */
export class Loudness {
  private a = new KFilter(); private b = new KFilter(); private e: number[] = []; private p: number[] = [];
  /** 480 samples of each side. */
  push(l: Float32Array, r: Float32Array) { let p = 0; for (let i = 0; i < STEP; i++) p = Math.max(p, Math.abs(l[i]), Math.abs(r[i])); this.e.push((this.a.run(l, STEP) + this.b.run(r, STEP)) / STEP); this.p.push(p); }
  /** Integrated loudness, with silence and quiet passages left out as the standard says. */
  value(gain = 1, top = Infinity) {
    const n = this.e.length, e = this.e.map((v) => v * gain * gain);
    if (gain * Math.max(...sample(this.p)) > top) { let g = 1; for (let i = 0; i < n; i++) { const need = Math.min(1, top / (gain * Math.max(this.p[i], this.p[i + 1] ?? 0) + 1e-9)); g = need < g ? need : g + (need - g) * (1 - Math.exp(-0.01 / RELEASE)); e[i] *= g * g; } }
    const w: number[] = []; if (n < PART * 4) { const m = e.reduce((s, v) => s + v, 0) / Math.max(1, n); return lufs(m); }
    for (let i = 0; i + PART * 4 <= n; i += PART) { let s = 0; for (let k = 0; k < PART * 4; k++) s += e[i + k]; w.push(s / (PART * 4)); }
    const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / (x.length || 1), loud = w.filter((v) => lufs(v) > -70);
    if (!loud.length) return -70;
    const gate = lufs(mean(loud)) - 10; return lufs(mean(loud.filter((v) => lufs(v) > gate)));
  }
  /** The gain that brings it to a loudness once the limiter has done its part. At most 46 dB up. */
  gainFor(to: number, top: number) { let a = 1e-3, b = 200; if (this.value() <= -69) return 1; for (let i = 0; i < 24; i++) { const m = Math.sqrt(a * b); if (this.value(m, top) < to) a = m; else b = m; } return Math.sqrt(a * b); }
}
const sample = (x: number[]) => { let m = 0; for (const v of x) if (v > m) m = v; return [m]; };

export const CEILING = 0.84, RELEASE = 0.09, AHEAD = 240;
/** Looks 5 ms ahead, so it is already down when the peak comes. What comes out is 240 samples late. */
export class Limiter {
  private dl = new Float32Array(AHEAD); private dr = new Float32Array(AHEAD); private box = new Float64Array(AHEAD).fill(1); private sum = AHEAD; private env = 1; private i = 0; private n = 0;
  private q = new Float64Array(AHEAD * 2 + 4); private at = new Float64Array(AHEAD * 2 + 4); private h = 0; private t = 0;
  constructor(private top = CEILING) {}
  run(l: Float32Array, r: Float32Array, n: number) {
    const rel = 1 - Math.exp(-1 / (RELEASE * 48000)), M = this.q.length, { q, at, dl, dr, box, top } = this;
    for (let k = 0; k < n; k++) {
      const p = Math.max(Math.abs(l[k]), Math.abs(r[k])), need = p > top ? top / p : 1, now = this.n++;
      // The least gain needed within the next 5 ms, from a queue that only keeps what can still matter.
      while (this.t !== this.h && q[(this.t + M - 1) % M] >= need) this.t = (this.t + M - 1) % M;
      q[this.t] = need; at[this.t] = now; this.t = (this.t + 1) % M;
      if (at[this.h] < now - AHEAD) this.h = (this.h + 1) % M;
      const low = q[this.h]; this.env = low < this.env ? low : this.env + (low - this.env) * rel;
      const i = this.i, a = dl[i], b = dr[i];
      this.sum += this.env - box[i]; box[i] = this.env; dl[i] = l[k]; dr[i] = r[k]; this.i = (i + 1) % AHEAD;
      const g = Math.min(1, this.sum / AHEAD); l[k] = a * g; r[k] = b * g;
    }
  }
}
