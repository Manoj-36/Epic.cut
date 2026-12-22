// Mixes every audible clip into 48 kHz stereo blocks. Preview and export use this same code,
// so what plays is what gets exported.
import { type Clip, type Project, clamp, clipEnd, keyed, sourceTime, speedAt } from '../core/model.ts';
import type { AudioReader } from './media.ts';

export const RATE = 48000;
const HOP = 1024, WIN = HOP * 2;
const hann = Float32Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WIN));

interface State { grains: Map<number, { l: Float32Array; r: Float32Array; pos: number }>; z: number[]; next: number }

export const audible = (p: Project) => p.tracks.flatMap((t) => (t.muted ? [] : t.clips.filter((c) => (c.kind === 'audio' || c.kind === 'video') && !c.muted && !c.still && !c.off && c.volume + (c.kf.volume?.length ? 1 : 0) > 0)));

/** Plays the file as it is, so a cut in the middle can be joined without a trace. */
const plain = (c: Clip) => !c.curve && Math.abs(c.speed - 1) < 1e-3 && c.voice === 'none' && !c.muted && !c.still && !c.off;
const carriesOn = (a: Clip, b: Clip) => a.assetId === b.assetId && a.reverse === b.reverse && plain(a) && plain(b) && !a.fadeOut && !b.fadeIn && Math.abs(clipEnd(a) - b.start) < 2e-5 && Math.abs(sourceTime(a, clipEnd(a)) - sourceTime(b, b.start)) < 2e-5;
/** Whether the sound runs on from the clip before, and into the clip after. */
const joins = (p: Project, c: Clip): [boolean, boolean] => {
  const cs = p.tracks.find((t) => t.clips.includes(c))?.clips ?? [], i = cs.indexOf(c);
  return [i > 0 && carriesOn(cs[i - 1], c), i >= 0 && i < cs.length - 1 && carriesOn(c, cs[i + 1])];
};

export class Mixer {
  private st = new Map<string, State>();
  constructor(private reader: (assetId: string) => AudioReader | null) {}
  reset() { this.st.clear(); }

  /** Loads the sound needed for a block. */
  async prepare(p: Project, t: number, dur: number) {
    const jobs: Promise<void>[] = [];
    for (const c of audible(p)) {
      if (clipEnd(c) <= t - 0.01 || c.start >= t + dur) continue;
      const r = this.reader(c.assetId!);
      if (!r) continue;
      const lead = c.voice === 'echo' ? 0.6 : 0.05;
      const a = sourceTime(c, clamp(t - lead, c.start, clipEnd(c))), b = sourceTime(c, clamp(t + dur + 0.05, c.start, clipEnd(c)));
      jobs.push(r.ensure(Math.min(a, b) - 0.1, Math.max(a, b) + 0.15));
    }
    await Promise.all(jobs);
  }

  mix(p: Project, frame: number, n: number): [Float32Array, Float32Array] {
    const L = new Float32Array(n), R = new Float32Array(n);
    for (const c of audible(p)) {
      const cs = Math.round(c.start * RATE), ce = Math.round(clipEnd(c) * RATE);
      if (ce <= frame || cs >= frame + n) continue;
      const r = this.reader(c.assetId!);
      if (!r) continue;
      const a = Math.max(0, cs - frame), b = Math.min(n, ce - frame), m = b - a, at = frame + a - cs;
      const l = new Float32Array(m), rr = new Float32Array(m);
      this.voice(c, r, at, m, l, rr);
      // Gain follows fades and volume keyframes.
      const j = joins(p, c);
      let g0 = this.gain(c, at / RATE, j);
      for (let i = 0; i < m; i += 128) {
        const e = Math.min(m, i + 128), g1 = this.gain(c, (at + e) / RATE, j), d = (g1 - g0) / (e - i);
        for (let q = i; q < e; q++) { const g = g0 + d * (q - i); L[a + q] += l[q] * g; R[a + q] += rr[q] * g; }
        g0 = g1;
      }
    }
    for (const x of [L, R]) for (let i = 0; i < n; i++) { const v = x[i], q = Math.abs(v); if (q > 0.85) x[i] = Math.sign(v) * (0.85 + 0.15 * Math.tanh((q - 0.85) / 0.15)); }
    return [L, R];
  }

  private gain(c: Clip, l: number, [before, after]: [boolean, boolean]) {
    let g = keyed(c, 'volume', l);
    // A few milliseconds at each end keep cuts from clicking.
    if (!before) g *= clamp(l / Math.max(0.004, c.fadeIn), 0, 1);
    if (!after) g *= clamp((c.dur - l) / Math.max(0.004, c.fadeOut), 0, 1);
    return g;
  }

  private state(id: string, at: number) {
    let s = this.st.get(id);
    if (!s || s.next !== at) { s = { grains: s?.grains ?? new Map(), z: new Array(8).fill(0), next: at }; this.st.set(id, s); }
    return s;
  }

  private voice(c: Clip, r: AudioReader, at: number, n: number, L: Float32Array, R: Float32Array) {
    const pitch = c.voice === 'deep' ? 0.74 : c.voice === 'high' ? 1.45 : 1;
    const s = this.state(c.id, at);
    s.next = at + n;
    this.raw(c, r, at, n, L, R, pitch, s);
    if (c.voice === 'echo') {
      const l = new Float32Array(n), q = new Float32Array(n);
      for (const [d, g] of [[0.24, 0.42], [0.48, 0.2]] as const) { this.raw(c, r, at - Math.round(d * RATE), n, l, q, 1, null); for (let i = 0; i < n; i++) { L[i] += l[i] * g; R[i] += q[i] * g; } }
    } else if (c.voice === 'robot') {
      for (let i = 0; i < n; i++) { const m = 0.35 + 0.65 * Math.sin((2 * Math.PI * 70 * (at + i)) / RATE); L[i] *= m * 1.3; R[i] *= m * 1.3; }
    } else if (c.voice === 'radio') {
      // Band-pass from about 400 Hz to 2.8 kHz with a little drive.
      const z = s.z, hp = Math.exp((-2 * Math.PI * 420) / RATE), lp = 1 - Math.exp((-2 * Math.PI * 2800) / RATE);
      for (const [x, o] of [[L, 0], [R, 4]] as const) for (let i = 0; i < n; i++) {
        const v = x[i]; z[o] = hp * (z[o] + v - z[o + 1]); z[o + 1] = v;
        z[o + 2] += lp * (z[o] - z[o + 2]); z[o + 3] += lp * (z[o + 2] - z[o + 3]);
        x[i] = Math.tanh(z[o + 3] * 3.2) * 0.75;
      }
    }
  }

  private raw(c: Clip, r: AudioReader, at: number, n: number, L: Float32Array, R: Float32Array, pitch: number, s: State | null): void {
    const plain = !c.curve && Math.abs(c.speed - 1) < 1e-3 && pitch === 1;
    const src = (f: number) => sourceTime(c, c.start + f / RATE);
    if (at < 0) { const k = Math.min(n, -at); L.fill(0, 0, k); R.fill(0, 0, k); if (k === n) return; const l = L.subarray(k), q = R.subarray(k); return this.raw(c, r, 0, n - k, l, q, pitch, s); }
    if (plain) { const a = src(at); r.sample(a, (c.reverse ? -1 : 1) / RATE, n, L, R); return; }
    if ((!c.keepPitch && pitch === 1) || !s) {
      for (let i = 0; i < n; i += 256) { const m = Math.min(256, n - i), a = src(at + i), b = src(at + i + m); r.sample(a, (b - a) / m, m, L, R, i); }
      return;
    }
    // Time stretching: overlapping grains play at natural pitch while their start follows the clip's speed.
    // Each grain slides a little to line up with the one before it.
    L.fill(0); R.fill(0);
    const k0 = Math.floor(at / HOP) - 1, k1 = Math.floor((at + n - 1) / HOP);
    for (const k of s.grains.keys()) if (k < k0 - 2 || k > k1 + 2) s.grains.delete(k);
    for (let k = k0; k <= k1; k++) {
      let g = s.grains.get(k);
      if (!g) {
        const dir = (c.reverse ? -1 : 1) * (pitch === 1 && !c.keepPitch ? speedAt(c, (k * HOP) / RATE) : pitch), step = dir / RATE;
        let pos = src(Math.max(0, k * HOP));
        const prev = s.grains.get(k - 1);
        if (prev) {
          const natural = prev.pos + HOP * step, M = 480, S = 560;
          const x = new Float32Array(M), y = new Float32Array(M), a = new Float32Array(S * 2 + M), b = new Float32Array(S * 2 + M);
          r.sample(natural, step, M, x, y);
          r.sample(pos - S * step, step, S * 2 + M, a, b);
          let best = -Infinity, bi = S;
          for (let o = 0; o <= S * 2; o += 8) { let d = 0, e = 1e-6; for (let i = 0; i < M; i += 4) { const v = a[o + i] + b[o + i]; d += (x[i] + y[i]) * v; e += v * v; } const q = d / Math.sqrt(e); if (q > best) { best = q; bi = o; } }
          let fine = bi;
          for (let o = Math.max(0, bi - 7); o <= Math.min(S * 2, bi + 7); o++) { let d = 0, e = 1e-6; for (let i = 0; i < M; i += 2) { const v = a[o + i] + b[o + i]; d += (x[i] + y[i]) * v; e += v * v; } const q = d / Math.sqrt(e); if (q > best) { best = q; fine = o; } }
          pos += (fine - S) * step;
        }
        g = { l: new Float32Array(WIN), r: new Float32Array(WIN), pos };
        r.sample(pos, step, WIN, g.l, g.r);
        s.grains.set(k, g);
      }
      const o = k * HOP - at;
      for (let i = Math.max(0, -o); i < WIN && o + i < n; i++) { const w = hann[i]; L[o + i] += g.l[i] * w; R[o + i] += g.r[i] * w; }
    }
  }
}
