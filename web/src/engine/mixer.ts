// Mixes every audible clip into 48 kHz stereo blocks. Preview and export use this same code,
// so what plays is what gets exported.
import { type Clip, type Project, clamp, clipEnd, keyed, sourceTime, speedAt } from '../core/model.ts';
import { type Sounding, partsOf } from './parts.ts';
import { pushed, treated, voiceOf, worked } from '../core/voices.ts';
import { BLOCK, type Stage, cleanStage, enhanceStage, voiceStage } from './voices.ts';
import { Cleaner, type Net, readNet } from './clean.ts';
import { AHEAD, Limiter, Loudness } from './loud.ts';

export const RATE = 48000;
const HOP = 1024, WIN = HOP * 2;
const hann = Float32Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WIN));

interface State { grains: Map<number, { l: Float32Array; r: Float32Array; pos: number }>; z: number[]; next: number }

export const audible = (p: Project) => p.tracks.flatMap((t) => (t.muted ? [] : t.clips.filter((c) => (c.kind === 'audio' || c.kind === 'video') && !c.muted && !c.still && !c.off && c.volume + (c.kf.volume?.length ? 1 : 0) > 0)));

/** Plays the file as it is, so a cut in the middle can be joined without a trace. */
const plain = (c: Clip) => !c.curve && Math.abs(c.speed - 1) < 1e-3 && (c.voice === 'none' || worked(c)) && !c.muted && !c.still && !c.off;
const carriesOn = (a: Clip, b: Clip) => a.assetId === b.assetId && a.reverse === b.reverse && worked(a) === worked(b) && treated(a) === treated(b) && plain(a) && plain(b) && !a.fadeOut && !b.fadeIn && Math.abs(clipEnd(a) - b.start) < 2e-5 && Math.abs(sourceTime(a, clipEnd(a)) - sourceTime(b, b.start)) < 2e-5;
/** Whether the sound runs on from the clip before, and into the clip after. */
const joins = (p: Project, c: Clip): [boolean, boolean] => {
  const cs = p.tracks.find((t) => t.clips.includes(c))?.clips ?? [], i = cs.indexOf(c);
  return [i > 0 && carriesOn(cs[i - 1], c), i >= 0 && i < cs.length - 1 && carriesOn(c, cs[i + 1])];
};

// ---------- clips with noise reduction, audio effects and the like ----------
// Their sound runs through a row of tools that remember what they heard. A clip that was cut is still one run, so nothing is heard at the cut.
let net: Net | null = null, asked: Promise<unknown> | null = null;
const learn = () => (asked ??= import('./clean-net.ts').then((m) => { net = readNet(m.default); }, (e) => { asked = null; throw e; }));
interface Run { id: string; clips: Clip[]; starts: number[]; n: number; whole: Clip; hold: boolean; key: string }
/** The clips that play on from one another around this one, as one long clip. */
const runOf = (p: Project, c: Clip): Run => {
  const cs = p.tracks.find((t) => t.clips.includes(c))?.clips ?? [c]; let a = cs.indexOf(c), b = a;
  while (a > 0 && carriesOn(cs[a - 1], cs[a])) a--; while (b < cs.length - 1 && carriesOn(cs[b], cs[b + 1])) b++;
  const clips = cs.slice(a, b + 1), z = Math.round(clips[0].start * RATE), end = clips[clips.length - 1], hold = clips.some(pushed), head = clips[0];
  const dur = clipEnd(end) - head.start, whole = clips.length > 1 ? { ...head, dur, span: clips.reduce((s, x) => s + x.span, 0), in: Math.min(head.in, end.in) } : head;
  return { id: head.id, clips, starts: clips.map((x) => Math.round(x.start * RATE) - z), n: Math.round(clipEnd(end) * RATE) - z, whole, hold, key: JSON.stringify([treated(head), !net, head.assetId, head.in, whole.span, whole.dur, head.speed, head.curve, head.reverse, head.keepPitch, hold && clips.map((x) => [x.start, x.dur, x.volume, x.fadeIn, x.fadeOut, x.kf.volume])]) };
};
const toolsOf = (c: Clip) => {
  const s: Stage[] = [], v = voiceOf(c.voice);
  if (c.clean && net) { const k = new Cleaner(net, c.clean); s.push(cleanStage((l, r) => k.step(l, r))); }
  if (c.enhance) s.push(enhanceStage(c.enhance));
  const e = v && voiceStage(v.id, c.voiceAmount ?? v.a[1], c.voiceMore ?? v.b?.[1] ?? 0.5); if (e) s.push(e);
  return s;
};
const lateOf = (s: Stage[]) => s.reduce((a, x) => a + x.late, 0), GRID = 1440;
/** One run being played. It goes on from where it stopped; started anywhere else it first listens to some seconds before that place. */
class Work {
  private st: State = { grains: new Map(), z: [], next: 0 }; private stages: Stage[]; private late: number; private lim: Limiter | null; private l = new Float32Array(BLOCK); private r = new Float32Array(BLOCK); private at: number; private left = BLOCK;
  pos: number;
  constructor(public run: Run, f: number, private pull: (at: number, n: number, L: Float32Array, R: Float32Array, s: State) => void, private gain: ((at: number) => number) | null) {
    this.stages = toolsOf(run.whole); this.lim = gain ? new Limiter() : null; this.late = lateOf(this.stages) + (gain ? AHEAD : 0);
    const pre = Math.min(6, this.stages.reduce((a, x) => a + x.pre, 0.1)); this.at = Math.max(0, Math.floor((f - pre * RATE) / GRID) * GRID);
    this.pos = this.at - this.late; const skip = new Float32Array(4800); while (this.pos < f) { const n = Math.min(4800, f - this.pos); this.read(n, skip, skip, 0); }
  }
  read(n: number, L: Float32Array, R: Float32Array, o: number) {
    for (let done = 0; done < n;) {
      if (this.left === BLOCK) this.next();
      const k = Math.min(n - done, BLOCK - this.left); L.set(this.l.subarray(this.left, this.left + k), o + done); R.set(this.r.subarray(this.left, this.left + k), o + done); this.left += k; done += k;
    }
    this.pos += n;
  }
  private next() {
    const { l, r, at } = this; l.fill(0); r.fill(0); const n = Math.min(BLOCK, this.run.n - at);
    if (n === BLOCK) this.pull(at, BLOCK, l, r, this.st); else if (n > 0) { const a = new Float32Array(n), b = new Float32Array(n); this.pull(at, n, a, b, this.st); l.set(a); r.set(b); }
    for (const s of this.stages) s.run(l, r, at);
    if (this.gain) { const from = at - this.late + AHEAD; let g0 = this.gain(from); for (let i = 0; i < BLOCK; i += 96) { const g1 = this.gain(from + i + 96), d = (g1 - g0) / 96; for (let q = 0; q < 96; q++) { const g = g0 + d * q; l[i + q] *= g; r[i + q] *= g; } g0 = g1; } this.lim!.run(l, r, BLOCK); }
    this.at += BLOCK; this.left = 0;
  }
}
/** Seconds before and after a place of a run that its tools listen to. */
const reach = (run: Run): [number, number] => { const k = `${!net}${treated(run.whole)}`; let x = reaches.get(k); if (!x) { const s = toolsOf(run.whole); x = [Math.min(6, s.reduce((a, q) => a + q.pre, 0.1)) + 0.1, lateOf(s) / RATE + 0.06]; if (reaches.size > 200) reaches.clear(); reaches.set(k, x); } return x; };
const reaches = new Map<string, [number, number]>();

export class Mixer {
  private works = new Map<string, Work>();
  private st = new Map<string, State>();
  constructor(private reader: (assetId: string) => Sounding | null) {}
  /** The sound that a clip plays from. */
  private of(c: Clip): Sounding | null { const r = this.reader(c.assetId!); return r && partsOf(c, r); }
  reset() { this.st.clear(); this.works.clear(); }

  /** Loads the sound needed for a block. */
  async prepare(p: Project, t: number, dur: number) {
    const jobs: Promise<void>[] = [];
    if (!net && audible(p).some((c) => c.clean)) await learn();
    for (const c of audible(p)) {
      if (clipEnd(c) <= t - 0.01 || c.start >= t + dur) continue;
      const r = this.of(c);
      if (!r) continue;
      if (worked(c)) {
        const run = runOf(p, c), w = run.whole, [pre, post] = reach(run), z = this.works.get(run.id), f = Math.round(t * RATE) - Math.round(w.start * RATE), on = z && z.run.key === run.key && Math.abs(z.pos - Math.max(0, f)) < 2;
        const a = sourceTime(w, clamp(t - (on ? 0.1 : pre), w.start, clipEnd(w))), b = sourceTime(w, clamp(t + dur + post, w.start, clipEnd(w))); jobs.push(r.ensure(Math.min(a, b) - 0.1, Math.max(a, b) + 0.15)); continue;
      }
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
      const r = this.of(c);
      if (!r) continue;
      const a = Math.max(0, cs - frame), b = Math.min(n, ce - frame), m = b - a, at = frame + a - cs;
      const l = new Float32Array(m), rr = new Float32Array(m);
      if (worked(c)) {
        const run = runOf(p, c), f = at + run.starts[run.clips.indexOf(c)]; let w = this.works.get(run.id);
        if (!w || w.run.key !== run.key || w.pos !== f) this.works.set(run.id, (w = new Work(run, f, (q, k, x, y, s) => this.raw(run.whole, r, q, k, x, y, 1, s), run.hold ? this.along(p, run) : null)));
        w.read(m, l, rr, 0);
        if (run.hold) { for (let i = 0; i < m; i++) { L[a + i] += l[i]; R[a + i] += rr[i]; } continue; }
      } else this.voice(c, r, at, m, l, rr);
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

  /** Volume, fades and evening along a run, for the limiter that has to know them beforehand. */
  private along(p: Project, run: Run) { const js = run.clips.map((c) => joins(p, c)); let i = 0; return (f: number) => { while (i < run.clips.length - 1 && f >= run.starts[i + 1]) i++; while (i > 0 && f < run.starts[i]) i--; const c = run.clips[i]; return this.gain(c, clamp((f - run.starts[i]) / RATE, 0, c.dur), js[i]) * (c.even?.gain ?? 1); }; }

  /** How loud a clip is after its effects and before its volume, and the gain that brings it to `to` LUFS. */
  async loudness(p: Project, c: Clip, to: number, top: number, tell?: (k: number) => boolean) {
    const one: Clip = { ...c, id: `${c.id}~`, start: 0, volume: 1, kf: {}, fadeIn: 0, fadeOut: 0, muted: false, off: false }; delete one.even;
    const q: Project = { ...p, tracks: [{ ...p.tracks[0], muted: false, clips: [one] }] }, m = new Loudness(), r = this.of(c); if (!r) return null;
    const run = () => runOf(q, one); let w: Work | null = null; const N = Math.floor((c.dur * RATE) / BLOCK) * BLOCK, l = new Float32Array(9600), rr = new Float32Array(9600);
    for (let f = 0; f < N; f += 9600) { const n = Math.min(9600, N - f); await this.prepare(q, f / RATE, n / RATE); w ??= new Work(run(), 0, (a, k, x, y, s) => this.raw(one, r, a, k, x, y, 1, s), null); if (worked(one)) w.read(n, l, rr, 0); else this.voice(one, r, f, n, l, rr); for (let o = 0; o < n; o += BLOCK) m.push(l.subarray(o, o + BLOCK), rr.subarray(o, o + BLOCK)); if (tell && !tell(f / N)) return null; }
    this.st.delete(one.id); return { was: m.value(), gain: m.gainFor(to, top) };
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

  private voice(c: Clip, r: Sounding, at: number, n: number, L: Float32Array, R: Float32Array) {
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

  private raw(c: Clip, r: Sounding, at: number, n: number, L: Float32Array, R: Float32Array, pitch: number, s: State | null): void {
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
