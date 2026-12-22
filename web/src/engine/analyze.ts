// Small signal analysis done on the device: waveform peaks, beats, tempo.
export const PEAK_RATE = 50; // values per second

export class Peaks {
  peaks: number[] = [];
  private flux: number[] = [];
  private acc = 0; private lp = 0; private e = 0; private eh = 0; private n = 0; private prev = 0; private prevH = 0;
  private rate: number;
  constructor(rate: number) { this.rate = rate; }
  push(l: Float32Array, r: Float32Array) {
    const size = this.rate / PEAK_RATE, a = 1 - Math.exp((-2 * Math.PI * 160) / this.rate);
    for (let i = 0; i < l.length; i++) {
      const v = (l[i] + r[i]) * 0.5, q = Math.abs(v);
      if (q > this.acc) this.acc = q;
      this.lp += a * (v - this.lp); this.e += this.lp * this.lp; const h = v - this.lp; this.eh += h * h;
      if (++this.n >= size) {
        this.peaks.push(Math.min(255, Math.round(this.acc * 255)));
        const e = Math.log1p((this.e / this.n) * 4000), h2 = Math.log1p((this.eh / this.n) * 400);
        this.flux.push(Math.max(0, e - this.prev) * 1.4 + Math.max(0, h2 - this.prevH));
        this.prev = e; this.prevH = h2; this.acc = this.e = this.eh = 0; this.n -= size;
      }
    }
  }
  /** Tempo by autocorrelation, then the beat grid that catches the most onsets. */
  beats(): { bpm: number; beats: number[] } {
    const f = this.flux, n = f.length;
    if (n < PEAK_RATE * 3) return { bpm: 0, beats: [] };
    const mean = f.reduce((a, b) => a + b, 0) / n;
    if (mean < 0.004) return { bpm: 0, beats: [] };
    const x = f.map((v) => v - mean);
    let best = 0, lag = 0;
    const lim = Math.min(n, PEAK_RATE * 90);
    const ac = (g: number) => { let s = 0; for (let i = g; i < lim; i++) s += x[i] * x[i - g]; return s / (lim - g); };
    const zero = ac(0) || 1;
    for (let g = Math.floor((PEAK_RATE * 60) / 190); g <= Math.ceil((PEAK_RATE * 60) / 66); g++) {
      const bpm = (PEAK_RATE * 60) / g, w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 118) / 0.75, 2));
      const s = (ac(g) + 0.5 * ac(g * 2)) * w;
      if (s > best) { best = s; lag = g; }
    }
    if (!lag || best / zero < 0.04) return { bpm: 0, beats: [] };
    // Refine the lag over many beats.
    let fine = lag, fb = -1;
    for (let d = -0.5; d <= 0.5; d += 0.05) { let s = 0; for (let m = 4; m <= 8; m += 4) s += ac(Math.round((lag + d) * m)); if (s > fb) { fb = s; fine = lag + d; } }
    // Follow the music: each beat may lean up to 12% toward a nearby onset.
    let phase = 0, pb = -1;
    for (let o = 0; o < fine; o++) { let s = 0; for (let q = o; q < Math.min(n, lim); q += fine) s += f[Math.round(q)] ?? 0; if (s > pb) { pb = s; phase = o; } }
    const beats: number[] = [];
    let q = phase;
    while (q < n) {
      const w = Math.max(1, Math.round(fine * 0.12));
      let bi = Math.round(q), bv = -1;
      for (let i = Math.round(q) - w; i <= Math.round(q) + w; i++) { const v = (f[i] ?? 0) * (1 - Math.abs(i - q) / (w * 3)); if (v > bv) { bv = v; bi = i; } }
      if (bv < mean) bi = Math.round(q);
      beats.push(Math.max(0, bi / PEAK_RATE));
      q = q * 0.0 + bi * 0.35 + q * 0.65 + fine;
    }
    return { bpm: Math.round((PEAK_RATE * 60) / fine), beats };
  }
}
