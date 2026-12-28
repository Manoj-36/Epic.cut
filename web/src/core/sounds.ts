// Every song and sound effect in the app, written as code and rendered on the device.
// Nothing here is sampled or downloaded, so all of it is original and free to use in any video.

export interface SoundInfo { id: string; name: string; group: string; dur: number; bpm?: number; words?: string }
interface Piece extends SoundInfo { tail?: number; echo?: number; draw: (r: Rack) => void }

const RATE = 48000;
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** Small repeatable random generator, so a sound is the same every time it is made. */
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

interface Tone { wave?: OscillatorType; f0: number; f1?: number; bend?: number; peak: number; a?: number; pan?: number; lp?: number; lp1?: number; q?: number; verb?: number; echo?: number; vib?: number; vibHz?: number; hold?: boolean; det?: number; duck?: boolean }
interface Hiss { type?: BiquadFilterType; f0: number; f1?: number; q?: number; peak: number; a?: number; pan0?: number; pan1?: number; verb?: number; hold?: boolean }

interface Fm { ratio: number; depth: number; peak: number; a?: number; pan?: number; verb?: number; echo?: number; fade?: number }
interface Str { ring?: number; bright?: number; pan?: number; verb?: number; echo?: number; slide?: number; cut?: number }
interface Saw { f: number; det: number; v: number; lp: number; a: number; pan: number; verb: number; duck?: boolean }
const strings = new Map<string, AudioBuffer>();

/** A tiny studio: sound sources, a reverb and an echo, all on one offline context. */
class Studio {
  out: GainNode; duck: GainNode; verb: GainNode; echo: GainNode; rand = rng(7);
  private hissBuf: AudioBuffer; 
  constructor(public c: OfflineAudioContext, echoTime: number, ducks: [number, number, number][], at: number) {
    const cut = c.createBiquadFilter(); cut.type = 'highpass'; cut.frequency.value = 24; cut.connect(c.destination);
    this.out = c.createGain(); this.out.connect(cut);
    this.duck = c.createGain(); this.duck.connect(this.out);
    for (const [t, v, len] of ducks) { const s = t - at, e = s + len; if (e > 0 && s < c.length / RATE) { const now = s < 0 ? v + (1 - v) * (-s / len) : v; this.duck.gain.setValueAtTime(now, Math.max(0, s)); this.duck.gain.linearRampToValueAtTime(1, e); } }
    const r = rng(3), n = RATE * 2, b = c.createBuffer(2, n, RATE);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = r() * 2 - 1; }
    this.hissBuf = b;
    const m = Math.floor(RATE * 2.4), ir = c.createBuffer(2, m, RATE);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let z = 0; for (let i = 0; i < m; i++) { const k = i / m; z += (r() * 2 - 1 - z) * (0.75 - 0.6 * k); d[i] = z * Math.pow(1 - k, 3.2) * Math.min(1, i / 500); } }
    const v = c.createConvolver(); v.buffer = ir; this.verb = c.createGain(); this.verb.connect(v); v.connect(this.out);
    this.echo = c.createGain(); const dl = c.createDelay(2), fb = c.createGain(), lp = c.createBiquadFilter();
    dl.delayTime.value = echoTime; fb.gain.value = 0.36; lp.frequency.value = 2600; this.echo.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(this.out);
  }
  private send(n: AudioNode, o: { pan?: number; verb?: number; echo?: number; duck?: boolean }) {
    let x = n; const to = o.duck ? this.duck : this.out;
    if (o.pan) { const p = this.c.createStereoPanner(); p.pan.value = o.pan; n.connect(p); x = p; }
    x.connect(to);
    if (o.verb) { const g = this.c.createGain(); g.gain.value = o.verb; x.connect(g); g.connect(this.verb); }
    if (o.echo) { const g = this.c.createGain(); g.gain.value = o.echo; x.connect(g); g.connect(this.echo); }
  }
  private env(g: AudioParam, t: number, d: number, peak: number, a: number, hold = false) {
    const s = Math.max(0.002, a);
    if (s > 0.2) { g.setValueAtTime(peak * 0.025, t); g.exponentialRampToValueAtTime(peak, t + s); } else { g.setValueAtTime(0, t); g.linearRampToValueAtTime(peak, t + s); }
    if (hold) { const rel = Math.min(0.3, d * 0.25); g.setValueAtTime(peak, Math.max(t + s, t + d - rel)); g.linearRampToValueAtTime(0, t + d + 0.02); } else { g.exponentialRampToValueAtTime(0.0004, t + Math.max(d, s + 0.01)); g.linearRampToValueAtTime(0, t + Math.max(d, s + 0.01) + 0.01); }
  }
  tone(t: number, d: number, o: Tone) {
    const c = this.c, s = c.createOscillator(), g = c.createGain();
    s.type = o.wave ?? 'sine'; s.frequency.setValueAtTime(o.f0, t); if (o.det) s.detune.value = o.det;
    if (o.f1) s.frequency.exponentialRampToValueAtTime(o.f1, t + (o.bend ?? d));
    if (o.vib) { const l = c.createOscillator(), q = c.createGain(); l.frequency.value = o.vibHz ?? 5.4; q.gain.setValueAtTime(0, t); q.gain.linearRampToValueAtTime(o.vib, t + 0.18); l.connect(q); q.connect(s.detune); l.start(t); l.stop(t + d + 0.1); }
    this.env(g.gain, t, d, o.peak, o.a ?? 0.004, o.hold);
    if (o.lp) { const f = c.createBiquadFilter(); f.frequency.setValueAtTime(o.lp, t); if (o.lp1) f.frequency.exponentialRampToValueAtTime(o.lp1, t + d); f.Q.value = o.q ?? 0.7; s.connect(f); f.connect(g); } else s.connect(g);
    this.send(g, o); s.start(t); s.stop(t + Math.max(d, (o.a ?? 0) + 0.01) + 0.06);
  }
  hiss(t: number, d: number, o: Hiss) {
    const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    s.buffer = this.hissBuf; s.loop = true; f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 0.8; f.frequency.setValueAtTime(o.f0, t); if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + d);
    this.env(g.gain, t, d, o.peak, o.a ?? 0.002, o.hold);
    p.pan.setValueAtTime(o.pan0 ?? 0, t); if (o.pan1 !== undefined) p.pan.linearRampToValueAtTime(o.pan1, t + d);
    s.connect(f); f.connect(g); g.connect(p); this.send(p, { verb: o.verb }); s.start(t, this.rand() * 1.5); s.stop(t + d + 0.08);
  }
  /** Frequency-modulated tone: bells, electric piano, metal. */
  fm(t: number, d: number, m: number, o: Fm) {
    const c = this.c, f = hz(m), s = c.createOscillator(), q = c.createOscillator(), qg = c.createGain(), g = c.createGain();
    s.frequency.value = f; q.frequency.value = f * o.ratio; qg.gain.setValueAtTime(f * o.depth, t); qg.gain.exponentialRampToValueAtTime(Math.max(0.01, f * o.depth * 0.04), t + d * (o.fade ?? 0.6));
    this.env(g.gain, t, d, o.peak, o.a ?? 0.003); q.connect(qg); qg.connect(s.frequency); s.connect(g); this.send(g, o);
    s.start(t); q.start(t); s.stop(t + d + 0.1); q.stop(t + d + 0.1);
  }
  /** Plucked string by the Karplus-Strong method. `ring` is the time it takes to die away. */
  pluck(t: number, m: number, v: number, o: Str) {
    const ring = o.ring ?? 2.2, bright = o.bright ?? 0.5, key = `${m}|${ring}|${bright}`;
    let b = strings.get(key);
    if (!b) {
      const f = hz(m), P = RATE / f, d = P - 0.5, i0 = Math.floor(d), fr = d - i0, n = Math.floor(RATE * Math.min(4, ring * 1.1)), y = new Float32Array(n), r = rng(m * 31 + 5), g = Math.pow(10, -3 / (f * ring));
      const ex = new Float32Array(Math.ceil(P)); let z = 0, mean = 0; for (let i = 0; i < ex.length; i++) { z += (r() * 2 - 1 - z) * (0.15 + bright * 0.8); ex[i] = z; mean += z; } mean /= ex.length;
      const pk = Math.max(1, Math.floor(P * 0.17)); let pv = 0;
      for (let i = 0; i < n; i++) {
        const x = i < ex.length ? ex[i] - mean - (i >= pk ? (ex[i - pk] - mean) * 0.6 : 0) : 0;
        const v0 = i - i0 >= 0 ? y[i - i0] * (1 - fr) : 0, v1 = i - i0 - 1 >= 0 ? y[i - i0 - 1] * fr : 0, w = v0 + v1;
        y[i] = x + g * (0.5 * w + 0.5 * pv); pv = w;
      }
      let q = 0; for (let i = 0; i < n; i++) q = Math.max(q, Math.abs(y[i])); for (let i = 0; i < n; i++) y[i] = (y[i] / (q || 1)) * Math.min(1, (n - i) / 2000);
      b = new AudioBuffer({ length: n, sampleRate: RATE }); b.copyToChannel(y as Float32Array<ArrayBuffer>, 0); strings.set(key, b);
    }
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b;
    if (o.slide) { s.playbackRate.setValueAtTime(2 ** (o.slide / 12), t); s.playbackRate.linearRampToValueAtTime(1, t + 0.09); }
    g.gain.setValueAtTime(v, t); if (o.cut) { g.gain.setValueAtTime(v, t + o.cut); g.gain.linearRampToValueAtTime(0, t + o.cut + 0.06); }
    s.connect(g); this.send(g, o); s.start(t);
  }
  saw(t: number, d: number, o: Saw) {
    const c = this.c, s = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), { a, lp } = o;
    s.type = 'sawtooth'; s.frequency.value = o.f; s.detune.value = o.det; f.frequency.setValueAtTime(lp * 0.6, t); f.frequency.linearRampToValueAtTime(lp, t + d * 0.6); f.frequency.linearRampToValueAtTime(lp * 0.6, t + d + a);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.v, t + a); g.gain.setValueAtTime(o.v, Math.max(t + a, t + d - a * 0.3)); g.gain.linearRampToValueAtTime(0, t + d + a);
    s.connect(f); f.connect(g); this.send(g, o); s.start(t); s.stop(t + d + a + 0.05);
  }
}

/** The score sheet a song writes on. Notes are only noted down here and played later in short stretches,
 *  because a phone slows to a crawl when a thousand notes wait in one audio graph. */
class Rack {
  rand = rng(7);
  notes: { t: number; end: number; wet: boolean; play: (s: Studio, t: number) => void }[] = [];
  ducks: [number, number, number][] = [];
  private add(t: number, d: number, o: { verb?: number; echo?: number }, play: (s: Studio, t: number) => void) { this.notes.push({ t, end: t + d + 0.1 + (o.echo ? 2.2 : 0), wet: !!o.verb, play }); }
  tone(t: number, d: number, o: Tone) { this.add(t, Math.max(d, o.a ?? 0), o, (s, q) => s.tone(q, d, o)); }
  hiss(t: number, d: number, o: Hiss) { this.add(t, d, o, (s, q) => s.hiss(q, d, o)); }
  fm(t: number, d: number, m: number, o: Fm) { this.add(t, d, o, (s, q) => s.fm(q, d, m, o)); }
  pluck(t: number, m: number, v: number, o: Str = {}) { this.add(t, Math.min(4, (o.ring ?? 2.2) * 1.1), o, (s, q) => s.pluck(q, m, v, o)); }
  /** Dips everything marked `duck` when the kick lands. */
  dip(t: number, to: number, len: number) { this.ducks.push([t, to, len]); }
  /** Soft piano: a few decaying partials, slightly stretched, with a felt knock. */
  piano(t: number, m: number, v: number, d = 3, pan = 0) {
    const f = hz(m), n = m > 76 ? 4 : 7;
    for (let i = 1; i <= n; i++) this.tone(t, d / (0.55 + i * 0.45), { f0: f * i * Math.sqrt(1 + 0.0004 * i * i), peak: (v * (i === 1 ? 1 : 0.62)) / i ** 1.25, a: 0.005, pan, verb: 0.35 });
    this.hiss(t, 0.05, { type: 'lowpass', f0: 500, peak: v * 0.25 });
  }
  pad(t: number, d: number, ms: number[], v: number, o: { lp?: number; a?: number; verb?: number; duck?: boolean } = {}) {
    const a = o.a ?? 0.7;
    for (const m of ms) for (const [det, pan] of [[-9, -0.6], [0, 0], [9, 0.6]] as const) { const q: Saw = { f: hz(m), det: det + this.rand() * 3, v: v / 2.4, lp: o.lp ?? 900, a, pan, verb: o.verb ?? 0.4, duck: o.duck }; this.add(t, d + a, q, (s, x) => s.saw(x, d, q)); }
  }
  ep(t: number, d: number, ms: number[], v: number, pan = 0) { ms.forEach((m, i) => { this.fm(t + i * 0.008, d, m, { ratio: 1, depth: 1.1, peak: v, pan, verb: 0.18, fade: 0.35 }); this.fm(t + i * 0.008, d * 0.25, m, { ratio: 14, depth: 0.25, peak: v * 0.16, pan, fade: 0.3 }); }); }
  bell(t: number, m: number, v: number, d = 1.8, pan = 0, echo = 0.2) { this.fm(t, d, m, { ratio: 3.52, depth: 1.5, peak: v, pan, verb: 0.4, echo }); this.tone(t, d * 0.8, { f0: hz(m), peak: v * 0.5, pan }); }
  // drums
  kick(t: number, v = 1, o: { f?: number; d?: number; click?: number } = {}) { this.tone(t, o.d ?? 0.34, { f0: (o.f ?? 48) * 3.4, f1: o.f ?? 48, bend: 0.07, peak: v }); this.hiss(t, 0.018, { type: 'lowpass', f0: 3500, peak: v * (o.click ?? 0.3) }); }
  snare(t: number, v = 1, o: { d?: number; verb?: number; tone?: number } = {}) { this.tone(t, 0.13, { wave: 'triangle', f0: (o.tone ?? 190) * 1.3, f1: o.tone ?? 190, bend: 0.03, peak: v * 0.6 }); this.hiss(t, o.d ?? 0.19, { type: 'highpass', f0: 1500, peak: v * 0.55, verb: o.verb ?? 0.12 }); }
  clap(t: number, v = 1, verb = 0.2) { for (const [o, k] of [[0, 0.6], [0.011, 0.7], [0.022, 1]] as const) this.hiss(t + o, o > 0.02 ? 0.17 : 0.02, { f0: 1500, q: 1.1, peak: v * k, verb }); }
  hat(t: number, v = 0.3, d = 0.045, pan = 0.15) { this.hiss(t, d, { type: 'highpass', f0: 7800, peak: v, pan0: pan }); }
  shaker(t: number, v = 0.2) { this.hiss(t, 0.09, { f0: 6200, q: 0.9, peak: v, a: 0.025, pan0: -0.25 }); }
  crash(t: number, v = 0.3, d = 1.8) { this.hiss(t, d, { type: 'highpass', f0: 5200, peak: v, verb: 0.2 }); this.hiss(t, d * 0.6, { f0: 3300, q: 3, peak: v * 0.5 }); }
  /** Mridangam-like strokes. The right head rings on whole-number partials, the left is a sliding bass. */
  mrid(t: number, s: 'tha' | 'thom' | 'dhi' | 'nam' | 'ki' | 'dhom', v = 0.7, sa = 48) {
    const f = hz(sa + 12);
    if (s === 'thom' || s === 'tha' || s === 'dhom') this.tone(t, s === 'tha' ? 0.13 : 0.42, { f0: 92, f1: s === 'dhom' ? 118 : 76, bend: s === 'dhom' ? 0.16 : 0.05, peak: v });
    if (s === 'dhi' || s === 'dhom') for (const [k, g] of [[1, 0.5], [2, 0.5], [3, 0.28], [4, 0.12]] as const) this.tone(t, 0.42 / k + 0.12, { f0: f * k, peak: v * g, pan: 0.12, verb: 0.12 });
    if (s === 'nam') for (const [k, g] of [[2, 0.34], [3, 0.4], [4, 0.25], [5, 0.1]] as const) this.tone(t, 0.26, { f0: f * k, peak: v * g, pan: 0.12, verb: 0.12 });
    this.hiss(t, s === 'ki' ? 0.035 : 0.014, { f0: s === 'ki' ? 2100 : 3200, q: 1.2, peak: v * (s === 'ki' ? 0.75 : 0.35), pan0: 0.1 });
  }
  ghatam(t: number, v: number, high = false) { this.tone(t, high ? 0.07 : 0.16, { f0: high ? 1180 : 460, f1: high ? 1100 : 430, peak: v * 0.6, pan: -0.35, verb: 0.15 }); this.tone(t, 0.05, { f0: high ? 2750 : 1260, peak: v * 0.35, pan: -0.35 }); this.hiss(t, 0.012, { f0: 4000, peak: v * 0.4, pan0: -0.35 }); }
  jalra(t: number, v: number, open = false) { for (const [f, g] of [[2890, 1], [4310, 0.7], [6120, 0.5]] as const) this.tone(t, open ? 0.9 : 0.09, { f0: f, peak: v * g * 0.3, pan: 0.4, verb: 0.15 }); }
}

const B = (bpm: number, bars: number, per = 4) => (bars * per * 60) / bpm;
/** Time of a sixteenth, with swing on the off steps. */
const grid = (bpm: number, swing = 0, steps = 16, beats = 4) => { const u = (beats * 60) / bpm / steps; return (bar: number, st: number) => (bar * steps + st + (st % 2 ? swing : 0)) * u; };

const SONGS: Piece[] = [
  { id: 'kettle', name: 'Kettle on', group: 'Lo-fi', bpm: 78, dur: B(78, 8), words: 'chill study calm hip hop', echo: 0.385, draw: (r) => {
    const T = grid(78, 0.28), ch = [[53, 57, 60, 64], [53, 57, 59, 64], [52, 55, 59, 62], [55, 59, 60, 64]], bass = [38, 31, 36, 33];
    for (let b = 0; b < 8; b++) {
      const k = b % 4;
      r.ep(T(b, 0), 2.3, ch[k], 0.12); r.ep(T(b, 7), 0.7, ch[k].slice(1), 0.075, 0.2); if (b % 2) r.ep(T(b, 13), 0.5, ch[k].slice(2), 0.06, -0.2);
      for (const [s, m, d] of [[0, 0, 0.9], [7, 0, 0.35], [10, 7, 0.5], [14, 12, 0.25]]) r.tone(T(b, s), d, { wave: 'triangle', f0: hz(bass[k] + m), lp: 420, peak: 0.42, a: 0.012, hold: true });
      for (const s of b % 2 ? [0, 7, 10] : [0, 10]) r.kick(T(b, s), 0.75, { d: 0.28, click: 0.12 });
      for (const s of [4, 12]) r.snare(T(b, s) + 0.012, 0.42, { d: 0.15, tone: 170 });
      for (let s = 0; s < 16; s += 2) r.hat(T(b, s), s % 4 ? 0.13 : 0.08, 0.04); if (b % 4 === 3) r.hat(T(b, 15), 0.1);
    }
    const mel: [number, number, number][] = [[4, 2, 76], [4, 5, 74], [4, 8, 72], [4, 14, 69], [5, 2, 71], [5, 6, 74], [5, 10, 71], [6, 0, 67], [6, 6, 71], [6, 8, 74], [6, 13, 76], [7, 2, 72], [7, 8, 71], [7, 12, 69]];
    for (const [b, s, m] of mel) r.tone(T(b, s), 0.75, { f0: hz(m), peak: 0.13, a: 0.02, vib: 9, verb: 0.3, echo: 0.25, pan: 0.15 });
    for (let i = 0; i < 150; i++) r.hiss(r.rand() * B(78, 8), 0.006, { f0: 1500 + r.rand() * 4000, q: 2, peak: 0.05 + r.rand() * 0.09, pan0: r.rand() * 1.6 - 0.8 });
    r.hiss(0, B(78, 8), { type: 'lowpass', f0: 1200, peak: 0.007, a: 0.05, hold: true });
  } },
  { id: 'coastline', name: 'Coastline after dark', group: 'Synthwave', bpm: 104, dur: B(104, 12), words: 'retro 80s drive neon night', echo: 0.433, draw: (r) => {
    const T = grid(104), ch = [[57, 60, 64, 69], [53, 57, 60, 65], [55, 60, 64, 67], [55, 59, 62, 67]], bass = [33, 29, 36, 31];
    for (let b = 0; b < 12; b++) {
      const k = b % 4;
      r.pad(T(b, 0), B(104, 1), ch[k], 0.075, { lp: 1500, a: 0.12, duck: true });
      for (let s = 0; s < 16; s++) r.tone(T(b, s), 0.13, { wave: 'sawtooth', f0: hz(bass[k] + (s % 4 === 2 ? 12 : 0)), lp: 950, lp1: 200, q: 3, peak: s % 4 ? 0.3 : 0.2, duck: true });
      for (let s = 0; s < 16; s += 4) { r.kick(T(b, s), 0.85); r.dip(T(b, s), 0.45, T(0, 3)); }
      for (const s of [4, 12]) r.snare(T(b, s), 0.62, { d: 0.26, verb: 0.5, tone: 200 });
      for (let s = 2; s < 16; s += 4) r.hat(T(b, s), 0.22, 0.09);
      if (b >= 4) for (let s = 0; s < 16; s++) { const c = ch[k]; r.tone(T(b, s), 0.2, { wave: 'square', f0: hz(c[[0, 1, 2, 3, 2, 1, 2, 3][s % 8]] + 12), lp: 2600, lp1: 700, peak: 0.055, pan: s % 2 ? 0.5 : -0.5, echo: 0.3 }); }
      if (b === 7 || b === 11) for (let s = 10; s < 16; s++) r.tone(T(b, s), 0.2, { f0: 240 - s * 9, f1: 90, peak: 0.4, verb: 0.2 });
    }
    r.crash(0, 0.16); r.crash(T(8, 0), 0.2);
    for (const [b, s, d, m] of [[8, 0, 6, 76], [8, 6, 6, 72], [8, 12, 4, 74], [9, 0, 10, 72], [9, 10, 6, 69], [10, 0, 6, 67], [10, 6, 6, 72], [10, 12, 4, 76], [11, 0, 8, 74], [11, 8, 4, 71]])
      for (const det of [-6, 6]) r.tone(T(b, s), d * T(0, 1), { wave: 'sawtooth', det, f0: hz(m), lp: 2400, peak: 0.075, a: 0.03, vib: 14, hold: true, verb: 0.3, echo: 0.3 });
  } },
  { id: 'rooftop', name: 'Rooftop set', group: 'House', bpm: 122, dur: B(122, 16), words: 'dance party club upbeat fashion', echo: 0.369, draw: (r) => {
    const T = grid(122, 0.06), ch = [[58, 62, 63, 67], [56, 60, 63, 67], [55, 60, 63, 68], [58, 62, 65, 67]], bass = [36, 29, 32, 31];
    for (let b = 0; b < 16; b++) {
      const k = b % 4, gap = b === 12 || b === 13, build = b >= 14, full = b >= 4 && b < 12;
      if (!gap) for (let s = 0; s < 16; s += 4) { r.kick(T(b, s), 0.95, { f: 50, d: 0.3 }); r.dip(T(b, s), 0.35, T(0, 3)); }
      if (!gap) { for (const s of [4, 12]) r.clap(T(b, s), 0.42); for (let s = 2; s < 16; s += 4) r.hat(T(b, s), 0.26, 0.13); for (let s = 0; s < 16; s++) r.shaker(T(b, s), s % 4 === 2 ? 0.07 : 0.045); }
      for (const s of [0, 3, 6, 10, 13]) for (const m of ch[k]) r.tone(T(b, s), 0.22, { wave: 'sawtooth', f0: hz(m), lp: full ? 2300 : 700 + b * 60, lp1: 300, q: 2, peak: 0.062, verb: 0.25, echo: 0.18, pan: (m % 3) * 0.3 - 0.3, duck: true });
      if (!gap) for (const [s, o] of [[2, 0], [3, 0], [6, 12], [10, 0], [11, 0], [14, 12]]) r.tone(T(b, s), 0.17, { wave: 'square', f0: hz(bass[k] + o), lp: 700, lp1: 180, q: 4, peak: 0.34, duck: true }); else r.pad(T(b, 0), B(122, 1), ch[k].map((m) => m + 12), 0.06, { lp: 1800, a: 0.2 });
      if (full) for (const [s, i] of [[0, 3], [3, 2], [6, 3], [8, 1], [11, 2], [14, 0]]) r.bell(T(b, s), ch[k][i] + 12, 0.07, 0.6, s % 4 ? 0.4 : -0.4, 0.3);
      if (build) for (let s = 0; s < 16; s += b === 15 ? 1 : 2) r.snare(T(b, s), 0.1 + 0.2 * ((b - 14) * 16 + s) / 32, { d: 0.09 });
    }
    r.hiss(T(12, 0), B(122, 4), { f0: 400, f1: 7000, q: 1.5, peak: 0.12, a: B(122, 3.9) }); r.crash(T(4, 0), 0.2); r.crash(0, 0.18);
  } },
  { id: 'firstlight', name: 'First light', group: 'Cinematic', bpm: 72, dur: B(72, 8), words: 'epic film trailer strings travel wedding', echo: 0.417, draw: (r) => {
    const T = grid(72), ch = [[50, 57, 62, 65], [46, 58, 62, 65], [53, 57, 60, 65], [48, 55, 60, 64], [50, 57, 62, 69], [43, 58, 62, 67], [46, 58, 65, 70], [45, 57, 61, 64]];
    for (let b = 0; b < 8; b++) {
      const c = ch[b];
      r.pad(T(b, 0), B(72, 1), c, 0.06 + b * 0.006, { lp: 700 + b * 170, a: 0.5, verb: 0.7 });
      r.tone(T(b, 0), B(72, 1), { f0: hz(c[0] - 12), peak: 0.2, a: 0.08, hold: true });
      for (let s = 0; s < 16; s += b < 4 ? 2 : 1) { const m = c[[1, 2, 3, 2][(b < 4 ? s / 2 : s) % 4]] + 12; for (const det of [-7, 7]) r.tone(T(b, s), 0.16, { wave: 'sawtooth', det, f0: hz(m), lp: 1500 + b * 200, peak: (s % 4 ? 0.035 : 0.06) * (1 + b * 0.07), a: 0.012, pan: det / 20, verb: 0.3 }); }
      if (b >= 2) for (const s of b >= 4 ? [0, 6, 8, 14] : [0, 8]) { r.tone(T(b, s), 0.9, { f0: 95, f1: 46, bend: 0.12, peak: s ? 0.35 : 0.65, verb: 0.35 }); r.hiss(T(b, s), 0.12, { type: 'lowpass', f0: 900, peak: 0.2, verb: 0.3 }); }
    }
    for (const [b, s, d, m] of [[4, 0, 8, 74], [4, 8, 8, 77], [5, 0, 12, 74], [5, 12, 4, 72], [6, 0, 8, 70], [6, 8, 8, 74], [7, 0, 14, 73]]) for (const det of [-8, 0, 8]) r.tone(T(b, s), d * T(0, 1) + 0.05, { wave: 'sawtooth', det, f0: hz(m), lp: 3000, peak: 0.055, a: 0.14, vib: 16, hold: true, verb: 0.6, pan: det / 16 });
    for (let s = 0; s < 16; s++) r.tone(T(7, 8 + s / 2), 0.25, { f0: 88, f1: 70, bend: 0.05, peak: 0.12 + s * 0.02, verb: 0.2 });
    r.hiss(T(7, 0), B(72, 1), { type: 'highpass', f0: 5000, peak: 0.12, a: B(72, 0.97) });
  } },
  { id: 'porch', name: 'Front porch', group: 'Acoustic', bpm: 100, dur: B(100, 12), words: 'guitar folk warm family vlog', echo: 0.3, draw: (r) => {
    const T = grid(100, 0.1), ch = [[43, 50, 55, 59, 62, 67], [42, 50, 57, 62, 66, 69], [40, 52, 55, 59, 64, 67], [48, 52, 55, 60, 64, 67]];
    for (let b = 0; b < 12; b++) {
      const c = ch[b % 4], strum = b >= 8;
      const pick: [number, number][] = [[0, 0], [2, 3], [4, 1], [6, 4], [8, 0], [10, 3], [12, 1], [14, 4]];
      for (const [s, i] of pick) r.pluck(T(b, s), c[i], (s % 8 ? 0.26 : 0.38) * (0.92 + r.rand() * 0.14), { ring: i < 2 ? 2.6 : 1.9, bright: 0.42, pan: -0.25, verb: 0.16 });
      if (b % 2) r.pluck(T(b, 7), c[5], 0.2, { ring: 1.6, bright: 0.5, pan: -0.25, verb: 0.16 });
      if (strum) for (const [s, up] of [[0, 0], [4, 0], [6, 1], [10, 1], [12, 0], [14, 1]]) (up ? [...c].reverse().slice(0, 4) : c).forEach((m, i) => r.pluck(T(b, s) + i * 0.011, m, 0.11, { ring: 1, bright: 0.65, pan: 0.45, verb: 0.12, cut: 0.35 }));
      if (b >= 4) { for (const s of [0, 8, 10]) r.kick(T(b, s), 0.42, { d: 0.22, click: 0.08 }); for (let s = 0; s < 16; s += 2) r.shaker(T(b, s), s % 4 ? 0.12 : 0.07); r.tone(T(b, 0), 1.1, { wave: 'triangle', f0: hz(c[0] - (c[0] > 45 ? 12 : 0)), lp: 350, peak: 0.24, a: 0.02 }); }
      if (strum) for (const s of [4, 12]) r.clap(T(b, s), 0.2, 0.3);
    }
    for (const [b, s, m] of [[4, 0, 74], [4, 6, 71], [4, 8, 74], [4, 14, 76], [5, 0, 74], [5, 8, 69], [6, 0, 71], [6, 6, 67], [6, 8, 71], [6, 14, 74], [7, 0, 72], [7, 8, 67], [8, 0, 79], [8, 6, 78], [8, 8, 74], [9, 0, 78], [9, 6, 74], [9, 8, 69], [10, 0, 71], [10, 4, 74], [10, 8, 79], [11, 0, 76], [11, 6, 74], [11, 8, 72]]) r.bell(T(b, s), m, 0.06, 1.2, 0.3, 0.12);
  } },
  { id: 'coldsignal', name: 'Cold signal', group: 'Trap', bpm: 140, dur: B(140, 16), words: 'hip hop rap dark gym car edit', echo: 0.321, draw: (r) => {
    const T = grid(140), roots = [30, 30, 26, 25], ch = [[66, 69, 73], [66, 69, 73], [66, 69, 74], [65, 68, 73]];
    for (let b = 0; b < 16; b++) {
      const k = Math.floor(b / 2) % 4, odd = b % 2, on = b >= 2;
      const mel = odd ? [[0, 2], [6, 1], [12, 0]] : [[0, 0], [3, 1], [6, 2], [11, 1], [14, 2]];
      for (const [s, i] of mel) r.bell(T(b, s), ch[k][i] + (b >= 8 && s % 6 === 0 ? 12 : 0), 0.13, 1.5, s % 4 ? 0.35 : -0.35, 0.3);
      if (!odd) r.pad(T(b, 0), B(140, 2), ch[k].map((m) => m - 12), 0.045, { lp: 650, a: 0.4 });
      if (!on) continue;
      const f = hz(roots[k]);
      for (const [s, d, g] of odd ? [[6, 0.55, 1], [11, 0.5, 1.5]] : [[0, 1.1, 1], [10, 0.5, 1]]) { r.tone(T(b, s), d, { f0: f * 2.6, f1: f * g, bend: g > 1 ? 0.2 : 0.045, peak: 0.72, a: 0.003 }); r.tone(T(b, s), d * 0.7, { wave: 'triangle', f0: f * 2 * g, peak: 0.2 }); r.hiss(T(b, s), 0.015, { type: 'lowpass', f0: 3000, peak: 0.3 }); }
      r.snare(T(b, 8), 0.6, { d: 0.2, tone: 210, verb: 0.2 }); r.clap(T(b, 8), 0.3);
      for (let s = 0; s < 16; s += 2) { const roll = (b % 4 === 1 && s === 12) || (b % 4 === 3 && s >= 10); if (roll) for (let q = 0; q < 4; q++) r.hat(T(b, s + q / 2), 0.13 + q * 0.03, 0.03, q / 6 - 0.2); else r.hat(T(b, s), s % 4 ? 0.13 : 0.2, 0.035); }
      if (b % 4 === 2) r.hat(T(b, 14), 0.17, 0.2);
    }
  } },
  { id: 'stillwater', name: 'Still water', group: 'Ambient', bpm: 60, dur: B(60, 8), words: 'calm meditation nature sleep background', echo: 0.75, draw: (r) => {
    const ch = [[53, 60, 64, 67, 69], [57, 60, 64, 67, 71], [50, 57, 60, 65, 69], [48, 55, 62, 64, 67]];
    ch.forEach((c, i) => { r.pad(i * 8, 8, c, 0.075, { lp: 820, a: 2.2, verb: 0.9 }); r.tone(i * 8, 8.8, { f0: hz(c[0] - 12), peak: 0.17, a: 0.19, hold: true }); });
    const scale = [72, 74, 76, 79, 81, 84, 86, 88];
    for (let t = 0.8, i = 0; t < 31; t += 0.9 + r.rand() * 1.3, i++) r.bell(t, scale[Math.floor(r.rand() * 8)], 0.045 + r.rand() * 0.03, 3, r.rand() * 1.4 - 0.7, 0.45);
    for (let i = 0; i < 8; i++) r.hiss(i * 4, 4.6, { f0: 500, f1: 900, q: 0.6, peak: 0.03, a: 2, pan0: i % 2 ? 0.6 : -0.6, pan1: i % 2 ? -0.6 : 0.6 });
  } },
  { id: 'templestreet', name: 'Temple street', group: 'Carnatic folk', bpm: 92, dur: B(92, 12), words: 'indian south kannada mysuru mridangam veena festival classical', echo: 0.33, draw: (r) => {
    const T = grid(92), S = 48;
    for (let i = 0; i < Math.ceil(B(92, 12) / (B(92, 1) / 4)); i++) { const st = i % 4; r.pluck(i * (B(92, 1) / 4), [S + 7, S + 12, S + 12, S][st], st === 3 ? 0.16 : 0.1, { ring: 3.4, bright: 0.85, pan: st % 2 ? 0.45 : -0.45, verb: 0.25 }); }
    const A = ['dhom', '', 'ki', 'nam', 'dhi', '', 'nam', 'ki', 'tha', 'ki', 'dhi', '', 'nam', 'ki', 'thom', 'nam'], C = ['dhom', 'nam', 'ki', 'dhi', '', 'nam', 'thom', '', 'dhi', 'ki', 'nam', 'dhi', 'tha', 'nam', 'dhi', 'ki'], M = ['dhom', 'ki', 'nam', 'dhom', 'ki', 'nam', 'thom', '', 'dhom', 'ki', 'nam', 'dhom', 'ki', 'nam', 'thom', ''];
    for (let b = 0; b < 12; b++) {
      const pat = b % 4 === 3 ? M : b % 2 ? C : A;
      if (b >= 1) pat.forEach((s, i) => s && r.mrid(T(b, i), s as 'tha', i % 4 ? 0.42 : 0.62));
      if (b >= 4) for (let i = 0; i < 16; i++) if ([1, 0, 1, 1, 0, 1, 1, 0][i % 8]) r.ghatam(T(b, i), i % 4 ? 0.14 : 0.26, i % 4 !== 0);
      r.jalra(T(b, 0), 0.4, true); r.jalra(T(b, 8), 0.28); if (b >= 8) { r.jalra(T(b, 4), 0.24); r.jalra(T(b, 12), 0.24); }
    }
    // Melody in the five notes of raga Mohana, with slides into the long notes.
    const n: [number, number, number, number?][] = [[2, 0, 67, -3], [2, 6, 69], [2, 8, 72, -3], [3, 0, 69], [3, 4, 67], [3, 8, 64, 3], [4, 0, 62], [4, 2, 64], [4, 4, 67], [4, 8, 64, -2], [5, 0, 62], [5, 4, 60, 2], [5, 12, 62], [6, 0, 64], [6, 2, 67], [6, 4, 69], [6, 8, 72, -3], [6, 14, 74], [7, 0, 72], [7, 4, 69], [7, 8, 67, 2], [8, 0, 76, -2], [8, 4, 74], [8, 6, 72], [8, 8, 74, -2], [8, 12, 72], [8, 14, 69], [9, 0, 72], [9, 4, 69], [9, 6, 67], [9, 8, 69, -2], [10, 0, 67], [10, 2, 69], [10, 4, 67], [10, 6, 64], [10, 8, 62], [10, 10, 64], [10, 12, 62], [11, 0, 60, 2], [11, 8, 60]];
    for (const [b, s, m, sl] of n) r.pluck(T(b, s), m, sl ? 0.46 : 0.38, { ring: 2.6, bright: 0.7, slide: sl, verb: 0.3, echo: 0.12, pan: 0.05 });
  } },
  { id: 'dasara', name: 'Dasara drums', group: 'Carnatic folk', bpm: 116, dur: B(116, 16), words: 'indian dollu tamate festival procession celebration kannada', echo: 0.26, draw: (r) => {
    const T = grid(116, 0, 12), big = (t: number, v: number) => { r.tone(t, 0.5, { f0: 130, f1: 62, bend: 0.08, peak: v, verb: 0.2 }); r.hiss(t, 0.06, { type: 'lowpass', f0: 1200, peak: v * 0.5 }); };
    const slap = (t: number, v: number, p: number) => { r.tone(t, 0.1, { f0: 390, f1: 310, bend: 0.03, peak: v * 0.5, pan: p, verb: 0.15 }); r.hiss(t, 0.05, { f0: 2300, q: 1, peak: v, pan0: p, verb: 0.15 }); };
    for (let b = 0; b < 16; b++) {
      const brk = b % 8 === 7;
      for (const [s, v] of brk ? [[0, 0.8], [2, 0.5], [3, 0.8], [5, 0.5], [6, 0.8], [8, 0.5], [9, 0.8], [10, 0.7], [11, 0.7]] : [[0, 0.85], [3, 0.45], [5, 0.5], [6, 0.8], [9, 0.45], [11, 0.55]]) { big(T(b, s), v); if (b >= 8) big(T(b, s) + 0.014, v * 0.4); }
      if (b >= 2) for (let s = 0; s < 12; s++) if ([1, 0, 1, 1, 1, 0][s % 6] || brk) slap(T(b, s), s % 3 ? 0.17 : 0.3, s % 2 ? 0.5 : 0.3);
      if (b >= 4) for (let s = 0; s < 12; s += 3) r.jalra(T(b, s), s % 6 ? 0.4 : 0.55, s % 6 !== 0);
    }
    for (const [b, s, d, m] of [[4, 0, 6, 67], [4, 6, 3, 69], [4, 9, 3, 67], [5, 0, 9, 64], [5, 9, 3, 62], [6, 0, 6, 64], [6, 6, 3, 67], [6, 9, 3, 64], [7, 0, 10, 60], [8, 0, 6, 72], [8, 6, 3, 74], [8, 9, 3, 72], [9, 0, 9, 69], [9, 9, 3, 67], [10, 0, 3, 69], [10, 3, 3, 72], [10, 6, 3, 69], [10, 9, 3, 67], [11, 0, 10, 64], [12, 0, 6, 76], [12, 6, 3, 74], [12, 9, 3, 72], [13, 0, 9, 74], [13, 9, 3, 72], [14, 0, 3, 69], [14, 3, 3, 67], [14, 6, 3, 64], [14, 9, 3, 62], [15, 0, 10, 60]])
      for (const [w, g, det] of [['sawtooth', 0.075, 0], ['square', 0.04, 8]] as const) r.tone(T(b, s), d * T(0, 1), { wave: w, det, f0: hz(m - 1), f1: hz(m), bend: 0.07, lp: 3400, q: 2, peak: g, a: 0.03, vib: 22, vibHz: 6, hold: true, verb: 0.35 });
  } },
  { id: 'sunnyside', name: 'Sunny side', group: 'Happy', bpm: 112, dur: B(112, 12), words: 'ukulele fun kids food whistle cheerful', echo: 0.268, draw: (r) => {
    const T = grid(112, 0.12), ch = [[60, 64, 67, 72], [59, 62, 67, 71], [60, 64, 69, 72], [60, 65, 69, 72]], bass = [36, 43, 33, 41];
    for (let b = 0; b < 12; b++) {
      const c = ch[b % 4], bs = bass[b % 4];
      for (const [s, up, v] of [[0, 0, 1], [4, 0, 0.8], [6, 1, 0.6], [10, 1, 0.65], [12, 0, 0.8], [14, 1, 0.6]]) (up ? [...c].reverse() : c).forEach((m, i) => r.pluck(T(b, s) + i * 0.009, m, 0.2 * v, { ring: 0.9, bright: 0.6, pan: -0.3 + i * 0.05, verb: 0.12, cut: 0.42 }));
      for (const [s, o] of [[0, 0], [8, 7], [14, 12]]) r.tone(T(b, s), 0.42, { wave: 'triangle', f0: hz(bs + o), lp: 500, peak: 0.36, a: 0.008 });
      if (b >= 2) { for (const s of [0, 8]) r.kick(T(b, s), 0.55, { d: 0.22, click: 0.15 }); for (const s of [4, 12]) { r.clap(T(b, s), 0.24); r.snare(T(b, s), 0.16, { d: 0.08 }); } for (let s = 0; s < 16; s += 2) r.shaker(T(b, s), s % 4 ? 0.13 : 0.07); }
    }
    for (const [b, s, d, m] of [[4, 0, 3, 79], [4, 4, 2, 76], [4, 6, 6, 79], [5, 0, 3, 74], [5, 4, 2, 71], [5, 6, 6, 74], [6, 0, 3, 76], [6, 4, 2, 72], [6, 6, 3, 76], [6, 10, 4, 81], [7, 0, 8, 77], [8, 0, 3, 79], [8, 4, 2, 84], [8, 6, 6, 83], [9, 0, 3, 79], [9, 4, 2, 74], [9, 6, 6, 79], [10, 0, 3, 76], [10, 4, 2, 81], [10, 6, 6, 79], [11, 0, 4, 77], [11, 4, 4, 74], [11, 8, 6, 72]])
      r.tone(T(b, s), d * T(0, 1) + 0.04, { f0: hz(m - 0.6), f1: hz(m), bend: 0.05, peak: 0.14, a: 0.03, vib: 26, vibHz: 6, hold: true, verb: 0.35 });
  } },
  { id: 'pixelrun', name: 'Pixel run', group: 'Game', bpm: 150, dur: B(150, 16), words: '8 bit chiptune arcade retro', echo: 0.2, draw: (r) => {
    const T = grid(150), ch = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], bass = [36, 33, 29, 31];
    for (let b = 0; b < 16; b++) {
      const k = b % 4;
      for (let s = 0; s < 16; s++) r.tone(T(b, s), 0.09, { wave: 'square', f0: hz(ch[k][s % 3] + (s % 6 > 2 ? 24 : 12)), peak: 0.06, pan: -0.35 });
      for (let s = 0; s < 16; s += 2) r.tone(T(b, s), 0.17, { wave: 'triangle', f0: hz(bass[k] + (s % 4 ? 12 : 0)), peak: 0.36 });
      if (b >= 4) { for (const s of [0, 6, 8]) r.tone(T(b, s), 0.12, { wave: 'square', f0: 220, f1: 45, bend: 0.07, peak: 0.22 }); for (const s of [4, 12]) r.hiss(T(b, s), 0.1, { type: 'highpass', f0: 1800, peak: 0.24 }); for (let s = 0; s < 16; s += 2) r.hat(T(b, s), 0.1, 0.03); }
    }
    const m1 = [[0, 76], [3, 79], [6, 84], [10, 83], [12, 79]], m2 = [[0, 81], [3, 79], [6, 76], [10, 72], [12, 76]], m3 = [[0, 77], [3, 81], [6, 84], [10, 81], [12, 77]], m4 = [[0, 79], [2, 83], [4, 86], [8, 83], [12, 79], [14, 74]];
    for (let b = 4; b < 16; b++) for (const [s, m] of [m1, m2, m3, m4][b % 4]) r.tone(T(b, s), 0.2, { wave: 'square', f0: hz(m - (b >= 8 && b < 12 ? 12 : 0)), peak: 0.09, pan: 0.3, vib: 10, echo: 0.3, hold: true });
  } },
  { id: 'letters', name: 'Letters home', group: 'Piano', bpm: 66, dur: B(66, 8), words: 'emotional sad love memory slow wedding', echo: 0.45, draw: (r) => {
    const T = grid(66), ch = [[36, 55, 60, 64], [35, 55, 59, 62], [33, 52, 57, 60], [40, 55, 59, 64], [29, 53, 57, 60], [36, 55, 60, 64], [38, 53, 57, 62], [31, 53, 59, 62]];
    ch.forEach((c, b) => {
      r.piano(T(b, 0), c[0] < 36 ? c[0] + 12 : c[0], 0.24, 4, -0.2);
      [1, 2, 3, 2, 1, 2, 3, 2].forEach((i, q) => q && r.piano(T(b, q * 2) + r.rand() * 0.008, c[i], 0.1 + (q % 4 === 0 ? 0.03 : 0), 2, -0.1));
      if (b >= 4) r.pad(T(b, 0), B(66, 1), c.slice(1), 0.045, { lp: 900, a: 1.1, verb: 0.7 });
    });
    for (const [b, s, m] of [[0, 4, 76], [0, 10, 74], [0, 12, 72], [1, 0, 74], [1, 8, 71], [2, 0, 72], [2, 6, 76], [2, 8, 81], [3, 0, 79], [3, 10, 76], [4, 0, 77], [4, 4, 76], [4, 8, 72], [4, 12, 69], [5, 0, 76], [5, 8, 79], [6, 0, 77], [6, 6, 74], [6, 8, 81], [6, 12, 79], [7, 0, 74], [7, 8, 71], [7, 12, 67]]) r.piano(T(b, s) + r.rand() * 0.01, m, 0.2, 2.8, 0.15);
  } },
];

const fx = (id: string, name: string, group: string, dur: number, words: string, draw: (r: Rack) => void, echo?: number): Piece => ({ id, name, group, dur, words, draw, echo });
const EFFECTS: Piece[] = [
  fx('whoosh', 'Whoosh', 'Movement', 0.8, 'air swoosh transition', (r) => { r.hiss(0, 0.75, { f0: 350, f1: 2600, q: 1.1, peak: 0.9, a: 0.36, pan0: -0.7, pan1: 0.7 }); r.hiss(0, 0.7, { type: 'lowpass', f0: 500, peak: 0.4, a: 0.34 }); }),
  fx('fastwhoosh', 'Fast whoosh', 'Movement', 0.4, 'quick swoosh cut', (r) => r.hiss(0, 0.36, { f0: 900, f1: 5200, q: 0.9, peak: 1, a: 0.15, pan0: 0.8, pan1: -0.8 })),
  fx('deepwhoosh', 'Deep whoosh', 'Movement', 1.4, 'heavy low pass by', (r) => { r.hiss(0, 1.3, { type: 'lowpass', f0: 180, f1: 700, q: 2, peak: 1, a: 0.6, pan0: -0.5, pan1: 0.5 }); r.tone(0, 1.3, { f0: 60, f1: 42, peak: 0.5, a: 0.55 }); }),
  fx('swipe', 'Swipe', 'Movement', 0.28, 'slide ui phone', (r) => r.hiss(0, 0.24, { f0: 2200, f1: 6500, q: 1.6, peak: 1, a: 0.06, pan0: -0.4, pan1: 0.4 })),
  fx('flyby', 'Fly by', 'Movement', 1.6, 'pass doppler zoom', (r) => { for (const d of [-9, 0, 9]) r.tone(0, 1.5, { wave: 'sawtooth', det: d, f0: 210, f1: 105, lp: 900, peak: 0.25, a: 0.7, pan: d / 14, verb: 0.2 }); r.hiss(0, 1.5, { f0: 1400, f1: 500, q: 0.8, peak: 0.6, a: 0.72, pan0: -0.9, pan1: 0.9 }); }),
  fx('pageturn', 'Page turn', 'Movement', 0.6, 'paper book flip', (r) => { r.hiss(0, 0.3, { f0: 2600, f1: 5200, q: 0.7, peak: 0.6, a: 0.16 }); for (let i = 0; i < 14; i++) r.hiss(0.05 + i * 0.026 + r.rand() * 0.02, 0.025, { f0: 3000 + r.rand() * 3500, q: 1.5, peak: 0.25 + r.rand() * 0.4 }); r.hiss(0.42, 0.09, { f0: 1500, q: 0.8, peak: 0.5 }); }),
  fx('pop', 'Pop', 'Taps', 0.14, 'bubble mouth sticker', (r) => r.tone(0, 0.11, { f0: 380, f1: 1050, bend: 0.045, peak: 1 })),
  fx('bubbles', 'Bubbles', 'Taps', 0.8, 'water pop fizz', (r) => { for (let i = 0; i < 9; i++) { const f = 400 + r.rand() * 900; r.tone(i * 0.075 + r.rand() * 0.03, 0.09, { f0: f, f1: f * 2.1, bend: 0.06, peak: 0.6, pan: r.rand() - 0.5 }); } }),
  fx('click', 'Click', 'Taps', 0.08, 'mouse tap button', (r) => { r.hiss(0, 0.012, { type: 'highpass', f0: 2500, peak: 1 }); r.tone(0, 0.03, { f0: 1900, f1: 900, peak: 0.5 }); }),
  fx('doubleclick', 'Double click', 'Taps', 0.24, 'mouse tap', (r) => { for (const t of [0, 0.13]) { r.hiss(t, 0.012, { type: 'highpass', f0: 2500, peak: 1 }); r.tone(t, 0.03, { f0: 1700, f1: 800, peak: 0.5 }); } }),
  fx('switch', 'Switch', 'Taps', 0.18, 'toggle light on', (r) => { r.hiss(0, 0.01, { f0: 3500, peak: 0.6 }); r.hiss(0.055, 0.03, { f0: 1700, peak: 1 }); r.tone(0.055, 0.06, { f0: 260, f1: 190, peak: 0.6 }); }),
  fx('typing', 'Typing', 'Taps', 1.9, 'keyboard keys computer text', (r) => { for (let t = 0.02; t < 1.8; t += 0.07 + r.rand() * 0.1) { const p = r.rand() * 0.8 - 0.4, v = 0.6 + r.rand() * 0.4; r.hiss(t, 0.02, { f0: 2600 + r.rand() * 1600, q: 1, peak: v, pan0: p }); r.tone(t, 0.035, { f0: 330 + r.rand() * 160, peak: v * 0.3, pan: p }); r.hiss(t + 0.05, 0.012, { f0: 3800, peak: v * 0.35, pan0: p }); } }),
  fx('typewriter', 'Typewriter bell', 'Taps', 1.7, 'old ding return', (r) => { for (let i = 0; i < 6; i++) { r.hiss(i * 0.12, 0.03, { f0: 1800, peak: 1 }); r.tone(i * 0.12, 0.04, { wave: 'square', f0: 160, peak: 0.25 }); } r.bell(0.78, 93, 0.5, 0.9); }),
  fx('ding', 'Ding', 'Alerts', 1.3, 'bell success correct', (r) => { r.tone(0, 1.2, { f0: 1568, peak: 0.8 }); r.tone(0, 0.7, { f0: 3140, peak: 0.25 }); r.tone(0, 0.35, { f0: 4710, peak: 0.12 }); }),
  fx('notify', 'Notification', 'Alerts', 0.9, 'message phone alert', (r) => { r.fm(0, 0.5, 81, { ratio: 2, depth: 0.5, peak: 0.6, verb: 0.1 }); r.fm(0.13, 0.7, 88, { ratio: 2, depth: 0.5, peak: 0.6, verb: 0.1 }); }),
  fx('success', 'Success', 'Alerts', 1.2, 'win level complete correct', (r) => { [72, 76, 79, 84].forEach((m, i) => r.fm(i * 0.09, i === 3 ? 0.95 : 0.4, m, { ratio: 1, depth: 0.8, peak: 0.5, verb: 0.15 })); }),
  fx('wrong', 'Wrong answer', 'Alerts', 0.75, 'error buzzer no fail', (r) => { for (const t of [0, 0.26]) for (const f of [155, 164]) r.tone(t, t ? 0.42 : 0.2, { wave: 'sawtooth', f0: f, lp: 1500, peak: 0.45, hold: true }); }),
  fx('sent', 'Message sent', 'Alerts', 0.45, 'text swoop phone', (r) => { r.tone(0, 0.32, { f0: 420, f1: 1500, bend: 0.2, peak: 0.8, a: 0.05 }); r.hiss(0, 0.3, { f0: 1500, f1: 5000, peak: 0.25, a: 0.12 }); }),
  fx('cash', 'Cash register', 'Alerts', 1.4, 'money sale coin shop', (r) => { r.hiss(0, 0.05, { f0: 1200, peak: 0.9 }); r.hiss(0.09, 0.07, { f0: 2400, peak: 0.7 }); for (const t of [0.2, 0.27]) { r.bell(t, 95, 0.4, 1); r.bell(t, 100, 0.25, 0.8); } for (let i = 0; i < 7; i++) r.tone(0.42 + i * 0.045, 0.08, { f0: 4200 + r.rand() * 2400, peak: 0.12, pan: r.rand() - 0.5 }); }),
  fx('coin', 'Coin', 'Alerts', 0.7, 'game point collect', (r) => { r.tone(0, 0.09, { wave: 'square', f0: 988, peak: 0.5, hold: true }); r.tone(0.08, 0.55, { wave: 'square', f0: 1319, peak: 0.5 }); }),
  fx('camera', 'Camera shutter', 'Real life', 0.38, 'photo click snap', (r) => { r.hiss(0, 0.03, { f0: 3200, peak: 1 }); r.hiss(0.035, 0.05, { f0: 1500, peak: 0.5 }); r.tone(0.03, 0.05, { f0: 240, peak: 0.4 }); r.hiss(0.15, 0.03, { f0: 2500, peak: 0.9 }); r.hiss(0.18, 0.12, { f0: 1100, f1: 2200, peak: 0.25 }); }),
  fx('applause', 'Applause', 'Real life', 3.4, 'clap crowd audience cheer', (r) => { for (let i = 0; i < 520; i++) { const t = Math.pow(r.rand(), 0.85) * 3, v = Math.min(1, t * 4 + 0.15) * Math.min(1, (3.3 - t) * 0.9); r.hiss(t, 0.022 + r.rand() * 0.02, { f0: 900 + r.rand() * 1500, q: 1.5, peak: v * (0.2 + r.rand() * 0.55), pan0: r.rand() * 1.8 - 0.9 }); } r.hiss(0, 3.3, { f0: 1400, q: 0.5, peak: 0.12, a: 0.6 }); }),
  fx('heartbeat', 'Heartbeat', 'Real life', 1.8, 'pulse tension love', (r) => { for (const t of [0, 0.9]) { r.tone(t, 0.2, { f0: 74, f1: 46, bend: 0.1, peak: 1 }); r.tone(t + 0.24, 0.24, { f0: 62, f1: 40, bend: 0.1, peak: 0.75 }); r.tone(t, 0.06, { f0: 150, f1: 80, peak: 0.3 }); } }),
  fx('clock', 'Clock ticking', 'Real life', 4, 'time wait countdown', (r) => { for (let i = 0; i < 8; i++) { r.tone(i * 0.5, 0.035, { f0: i % 2 ? 1900 : 2500, peak: 0.7 }); r.hiss(i * 0.5, 0.012, { f0: 4200, peak: 0.8 }); r.tone(i * 0.5, 0.05, { f0: 480, peak: 0.2 }); } }),
  fx('knock', 'Door knock', 'Real life', 1, 'wood visitor', (r) => { for (const t of [0, 0.2, 0.42]) { r.tone(t, 0.12, { f0: 230, f1: 150, bend: 0.04, peak: 0.9, verb: 0.12 }); r.hiss(t, 0.025, { f0: 900, peak: 0.6 }); } }),
  fx('steps', 'Footsteps', 'Real life', 2.4, 'walk shoes run', (r) => { for (let i = 0; i < 5; i++) { const t = i * 0.47, p = i % 2 ? 0.25 : -0.25; r.hiss(t, 0.05, { type: 'lowpass', f0: 700, peak: 1, pan0: p }); r.hiss(t + 0.07, 0.09, { f0: 1500, peak: 0.3, a: 0.03, pan0: p }); } }),
  fx('vinyl', 'Vinyl crackle', 'Real life', 4, 'record old retro noise', (r) => { for (let i = 0; i < 90; i++) r.hiss(r.rand() * 3.9, 0.004 + r.rand() * 0.006, { f0: 1200 + r.rand() * 5000, q: 1.5, peak: 0.2 + r.rand() ** 3 * 0.8, pan0: r.rand() * 1.4 - 0.7 }); r.hiss(0, 3.96, { f0: 2000, q: 0.4, peak: 0.05, a: 0.02, hold: true }); }),
  fx('scratch', 'Record scratch', 'Real life', 0.7, 'dj stop vinyl', (r) => { for (const [t, d, a, b] of [[0, 0.14, 500, 2400], [0.15, 0.12, 2300, 600], [0.3, 0.32, 3000, 260]]) { r.hiss(t, d, { f0: a, f1: b, q: 4, peak: 1, a: 0.02 }); r.tone(t, d, { wave: 'sawtooth', f0: a * 0.4, f1: b * 0.4, lp: 2500, peak: 0.35, a: 0.02 }); } }),
  fx('ring', 'Phone ringing', 'Real life', 2.2, 'call telephone old', (r) => { for (const s of [0, 1.1]) for (let i = 0; i < 16; i++) r.fm(s + i * 0.042, 0.13, i % 2 ? 89 : 85, { ratio: 2.76, depth: 0.7, peak: 0.45 }); }),
  fx('boom', 'Boom', 'Impact', 2.2, 'cinematic hit drop sub', (r) => { r.tone(0, 2, { f0: 130, f1: 30, bend: 0.5, peak: 1, verb: 0.2 }); r.hiss(0, 0.5, { type: 'lowpass', f0: 1800, f1: 120, peak: 0.8, verb: 0.3 }); }),
  fx('punch', 'Punch', 'Impact', 0.35, 'hit fight', (r) => { r.tone(0, 0.2, { f0: 210, f1: 55, bend: 0.06, peak: 1 }); r.hiss(0, 0.08, { type: 'lowpass', f0: 2600, peak: 1 }); r.hiss(0.01, 0.05, { f0: 1500, peak: 0.6 }); }),
  fx('slam', 'Slam', 'Impact', 1.5, 'impact door title', (r) => { r.tone(0, 0.7, { f0: 160, f1: 48, bend: 0.1, peak: 1, verb: 0.35 }); r.hiss(0, 0.22, { type: 'lowpass', f0: 3200, peak: 1, verb: 0.5 }); r.fm(0, 0.8, 38, { ratio: 1.41, depth: 3, peak: 0.3, verb: 0.3 }); }),
  fx('braam', 'Brass hit', 'Impact', 3, 'trailer horn epic inception', (r) => { for (const m of [26, 38, 45, 50]) for (const d of [-11, 0, 11]) r.tone(0, 2.8, { wave: 'sawtooth', det: d, f0: hz(m), lp: 1700, lp1: 260, q: 1.5, peak: 0.2, a: 0.06, hold: true, pan: d / 14, verb: 0.35 }); r.tone(0, 1.2, { f0: 80, f1: 36, peak: 0.6 }); }),
  fx('metal', 'Metal clang', 'Impact', 1.6, 'sword pipe hit', (r) => { for (const [f, g, d] of [[523, 0.4, 1.4], [1187, 0.5, 1.1], [1973, 0.35, 0.8], [2857, 0.25, 0.6], [4391, 0.2, 0.35]]) r.tone(0, d, { f0: f, peak: g, verb: 0.15 }); r.hiss(0, 0.03, { type: 'highpass', f0: 3000, peak: 0.8 }); }),
  fx('glass', 'Glass break', 'Impact', 1.3, 'smash shatter window', (r) => { r.hiss(0, 0.09, { type: 'highpass', f0: 3000, peak: 1 }); for (let i = 0; i < 34; i++) { const t = r.rand() ** 1.8 * 0.9; r.tone(t, 0.08 + r.rand() * 0.2, { f0: 2400 + r.rand() * 6000, peak: 0.12 + r.rand() * 0.2, pan: r.rand() * 1.4 - 0.7 }); } }),
  fx('snap', 'Finger snap', 'Impact', 0.25, 'click beat', (r) => { r.hiss(0, 0.05, { f0: 2300, q: 2, peak: 1, verb: 0.15 }); r.tone(0, 0.04, { f0: 1750, f1: 1300, peak: 0.5 }); }),
  fx('drumroll', 'Drum roll', 'Build up', 2.6, 'snare suspense reveal', (r) => { for (let t = 0, i = 0; t < 2; t += 0.047, i++) r.snare(t, 0.18 + (t / 2) ** 2 * 0.5 + (i % 2) * 0.03, { d: 0.09, verb: 0.05 }); r.kick(2.04, 0.9); r.snare(2.04, 0.8); r.crash(2.04, 0.5, 0.55); }),
  fx('riser', 'Riser', 'Build up', 3, 'build up tension sweep', (r) => { for (const d of [-14, 0, 14]) r.tone(0, 2.95, { wave: 'sawtooth', det: d, f0: 110, f1: 880, lp: 500, lp1: 7000, peak: 0.25, a: 2.85, pan: d / 16 }); r.hiss(0, 2.95, { f0: 500, f1: 9000, q: 1.2, peak: 0.6, a: 2.85 }); }),
  fx('downer', 'Downer', 'Build up', 2, 'fall power down drop', (r) => { for (const d of [-10, 10]) r.tone(0, 1.9, { wave: 'sawtooth', det: d, f0: 760, f1: 45, lp: 3800, lp1: 200, peak: 0.4, hold: true, pan: d / 14 }); r.hiss(0, 1.8, { f0: 5000, f1: 200, peak: 0.35, hold: true }); }),
  fx('revcymbal', 'Reverse cymbal', 'Build up', 1.8, 'swell suck in', (r) => { r.hiss(0, 1.75, { type: 'highpass', f0: 4200, peak: 0.8, a: 1.7 }); r.hiss(0, 1.75, { f0: 2600, q: 2, peak: 0.4, a: 1.7 }); }),
  fx('tension', 'Tension', 'Build up', 4, 'horror scary drone suspense', (r) => { for (const m of [38, 39, 45, 50.5]) for (const d of [-8, 8]) r.tone(0, 3.9, { wave: 'sawtooth', det: d, f0: hz(m), lp: 380, lp1: 900, q: 3, peak: 0.2, a: 1.6, vib: 20, vibHz: 0.7, hold: true, pan: d / 12, verb: 0.3 }); }),
  fx('rain', 'Rain', 'Nature', 5, 'monsoon weather storm', (r) => { r.hiss(0, 4.95, { type: 'highpass', f0: 1800, peak: 0.28, a: 0.15, hold: true }); r.hiss(0, 4.95, { type: 'lowpass', f0: 700, peak: 0.12, a: 0.15, hold: true }); for (let i = 0; i < 170; i++) { const f = 1200 + r.rand() * 3400; r.tone(r.rand() * 4.8, 0.02, { f0: f, f1: f * 1.4, peak: 0.1 + r.rand() * 0.28, pan: r.rand() * 1.8 - 0.9 }); } }),
  fx('wind', 'Wind', 'Nature', 5, 'breeze storm cold', (r) => { for (let i = 0; i < 4; i++) r.hiss(i * 1.05, 1.8, { f0: 380 + (i % 2) * 260, f1: 620 - (i % 2) * 200, q: 3, peak: 0.9, a: 0.9, pan0: i % 2 ? 0.5 : -0.5, pan1: i % 2 ? -0.5 : 0.5 }); r.hiss(0, 4.95, { type: 'lowpass', f0: 320, peak: 0.4, a: 0.19, hold: true }); }),
  fx('thunder', 'Thunder', 'Nature', 4, 'storm lightning rain', (r) => { r.hiss(0, 0.35, { type: 'lowpass', f0: 4000, f1: 500, peak: 0.9 }); for (let i = 0; i < 9; i++) r.hiss(0.1 + i * 0.3 + r.rand() * 0.15, 1.6, { type: 'lowpass', f0: 160 + r.rand() * 180, q: 1.5, peak: 1.1 - i * 0.1, a: 0.08, pan0: r.rand() - 0.5, verb: 0.2 }); }),
  fx('waves', 'Sea waves', 'Nature', 6, 'ocean beach water', (r) => { for (const t of [0, 2.7]) { r.hiss(t, 3.2, { f0: 420, f1: 1500, q: 0.5, peak: 0.8, a: 1.5, pan0: -0.4, pan1: 0.4 }); r.hiss(t + 1.2, 2, { type: 'highpass', f0: 3000, peak: 0.25, a: 0.5 }); } }),
  fx('birds', 'Birdsong', 'Nature', 3.6, 'morning forest chirp', (r) => { for (const [t, f, n, p] of [[0, 3300, 4, -0.5], [0.9, 4300, 6, 0.5], [1.9, 3100, 3, -0.3], [2.6, 4600, 5, 0.6]]) for (let i = 0; i < n; i++) r.tone(t + i * 0.13, 0.1, { f0: f * (1 + (i % 2) * 0.2), f1: f * 1.35, bend: 0.06, peak: 0.55, a: 0.02, pan: p, verb: 0.25 }); }),
  fx('crickets', 'Crickets', 'Nature', 4, 'night field village', (r) => { for (let i = 0; i < 9; i++) for (let k = 0; k < 4; k++) r.tone(i * 0.44 + k * 0.032, 0.028, { f0: 4350 + (i % 2) * 180, peak: 0.6, a: 0.01, pan: i % 2 ? 0.5 : -0.4 }); }),
  fx('boing', 'Boing', 'Fun', 0.9, 'spring bounce cartoon', (r) => r.tone(0, 0.85, { wave: 'triangle', f0: 130, f1: 330, bend: 0.6, peak: 1, vib: 480, vibHz: 17 })),
  fx('slip', 'Slide whistle', 'Fun', 0.9, 'cartoon fall slip', (r) => r.tone(0, 0.85, { f0: 1700, f1: 420, peak: 0.9, a: 0.03, vib: 20, vibHz: 7, hold: true })),
  fx('laser', 'Laser', 'Fun', 0.4, 'zap shoot space pew', (r) => { r.tone(0, 0.32, { wave: 'sawtooth', f0: 2600, f1: 140, bend: 0.25, lp: 6000, peak: 0.8 }); r.tone(0, 0.3, { wave: 'square', f0: 1300, f1: 90, bend: 0.25, peak: 0.25 }); }),
  fx('glitch', 'Glitch', 'Fun', 0.7, 'error digital broken', (r) => { for (let t = 0; t < 0.62;) { const d = 0.015 + r.rand() * 0.055; if (r.rand() > 0.25) { if (r.rand() > 0.45) r.tone(t, d, { wave: 'square', f0: 90 + r.rand() ** 2 * 3800, peak: 0.6, hold: true, pan: r.rand() * 1.6 - 0.8 }); else r.hiss(t, d, { f0: 800 + r.rand() * 6000, q: 2, peak: 0.9, hold: true, pan0: r.rand() * 1.6 - 0.8 }); } t += d; } }),
  fx('sparkle', 'Sparkle', 'Fun', 1.6, 'magic shine fairy', (r) => { for (let i = 0; i < 16; i++) r.bell(i * 0.055, 84 + [0, 2, 4, 7, 9, 12, 14, 16][i % 8] + Math.floor(i / 8) * 5, 0.2, 0.9, r.rand() * 1.4 - 0.7, 0); }),
  fx('powerup', 'Power up', 'Fun', 0.8, 'game level boost', (r) => { for (let i = 0; i < 10; i++) r.tone(i * 0.055, 0.08, { wave: 'square', f0: hz(60 + [0, 4, 7, 12, 16][i % 5] + Math.floor(i / 5) * 5), peak: 0.45 }); r.tone(0.55, 0.22, { wave: 'square', f0: hz(84), peak: 0.45 }); }),
  fx('gameover', 'Game over', 'Fun', 1.7, 'lose fail sad trombone', (r) => { [[0, 58], [0.32, 57], [0.64, 56]].forEach(([t, m]) => r.tone(t, 0.29, { wave: 'sawtooth', f0: hz(m), lp: 1500, peak: 0.6, a: 0.03, hold: true, verb: 0.1 })); r.tone(0.96, 0.7, { wave: 'sawtooth', f0: hz(55), f1: hz(53), lp: 1400, peak: 0.6, a: 0.03, vib: 55, hold: true, verb: 0.1 }); }),
  fx('airhorn', 'Air horn', 'Fun', 1.3, 'hype party dj loud', (r) => { for (const [t, d] of [[0, 0.14], [0.19, 0.14], [0.38, 0.8]]) for (const m of [70, 74, 77]) for (const q of [-12, 12]) r.tone(t, d, { wave: 'sawtooth', det: q, f0: hz(m - 0.5), f1: hz(m), bend: 0.03, lp: 5200, peak: 0.24, a: 0.01, hold: true, pan: q / 20 }); }),
  fx('templebell', 'Temple bell', 'Fun', 5, 'indian festival pooja ganta', (r) => { for (const [f, g, d] of [[418, 0.5, 7], [836, 0.45, 6], [1003, 0.3, 5], [1254, 0.28, 4], [1672, 0.2, 3], [2510, 0.16, 1.6]]) { r.tone(0, d, { f0: f, peak: g }); r.tone(0, d, { f0: f * 1.0035, peak: g * 0.5 }); } r.hiss(0, 0.02, { f0: 3000, peak: 0.6 }); }),
  // What was still missing beside the well-known editors.
  fx('swooshdown', 'Swoosh down', 'Movement', 0.7, 'whoosh fall drop air', (r) => { r.hiss(0, 0.62, { f0: 4200, f1: 380, q: 1.3, peak: 1, a: 0.16, pan0: 0.5, pan1: -0.4 }); r.hiss(0.05, 0.55, { type: 'lowpass', f0: 1200, f1: 160, peak: 0.45, a: 0.2 }); }),
  fx('revswoosh', 'Reverse swoosh', 'Movement', 0.9, 'suck in backwards whoosh rewind', (r) => { r.hiss(0, 0.86, { f0: 420, f1: 3600, q: 1, peak: 1, a: 0.82, pan0: -0.3, pan1: 0.3 }); r.hiss(0, 0.86, { type: 'highpass', f0: 4500, peak: 0.35, a: 0.83 }); r.tone(0, 0.86, { f0: 70, f1: 190, peak: 0.3, a: 0.82 }); }),
  fx('whip', 'Whip', 'Movement', 0.42, 'crack lash fast cut', (r) => { r.hiss(0, 0.17, { f0: 700, f1: 5200, q: 1.4, peak: 0.55, a: 0.14 }); r.hiss(0.17, 0.02, { type: 'highpass', f0: 1800, peak: 1, verb: 0.25 }); r.hiss(0.172, 0.13, { f0: 2600, f1: 900, q: 0.9, peak: 0.5, verb: 0.2 }); r.tone(0.17, 0.03, { f0: 1400, f1: 300, peak: 0.6 }); }),
  fx('tapestop', 'Tape stop', 'Movement', 1.3, 'slow down vinyl halt brake pause', (r) => { for (const [m, g] of [[57, 0.3], [64, 0.24], [69, 0.22], [73, 0.16]] as const) for (const d of [-7, 7]) r.tone(0, 1.22, { wave: 'sawtooth', det: d, f0: hz(m), f1: 22, bend: 1.2, lp: 4200, lp1: 160, peak: g, pan: d / 16, hold: true }); r.tone(0, 1, { f0: 110, f1: 16, bend: 1.1, peak: 0.5, hold: true }); r.hiss(1.12, 0.05, { type: 'lowpass', f0: 500, peak: 0.5 }); }),
  fx('rewind', 'Rewind', 'Movement', 1.4, 'tape back backwards cassette vhs', (r) => { r.hiss(0, 0.03, { f0: 1600, peak: 0.8 }); for (let i = 0; i < 44; i++) { const t = 0.05 + i * 0.027, u = i / 44, f = 700 + 1900 * u + r.rand() * 1400; r.tone(t, 0.03, { wave: 'triangle', f0: f, f1: f * (1.5 + r.rand()), peak: 0.35 + r.rand() * 0.3, pan: r.rand() * 0.8 - 0.4 }); } r.hiss(0.05, 1.18, { f0: 1800, f1: 5200, q: 2, peak: 0.4, a: 0.1, hold: true }); r.hiss(1.28, 0.05, { f0: 1100, peak: 1 }); r.tone(1.28, 0.05, { f0: 190, peak: 0.6 }); }),
  fx('drop', 'Water drop', 'Taps', 0.5, 'drip plop liquid', (r) => { r.tone(0, 0.028, { f0: 1500, f1: 900, peak: 0.35 }); r.tone(0.03, 0.13, { f0: 620, f1: 1750, bend: 0.08, peak: 1, a: 0.006, verb: 0.22 }); r.tone(0.12, 0.07, { f0: 1300, f1: 2300, bend: 0.05, peak: 0.22, verb: 0.2 }); }),
  fx('cork', 'Cork pop', 'Taps', 0.7, 'bottle champagne open wine celebrate', (r) => { r.hiss(0, 0.05, { f0: 2400, q: 3, peak: 0.12, a: 0.04 }); r.tone(0.06, 0.09, { f0: 420, f1: 900, bend: 0.03, peak: 1, verb: 0.12 }); r.hiss(0.06, 0.03, { type: 'lowpass', f0: 2600, peak: 0.9 }); r.hiss(0.09, 0.5, { type: 'highpass', f0: 5200, peak: 0.16, a: 0.03 }); }),
  fx('tick', 'Tick tock', 'Taps', 2, 'clock timer countdown wait', (r) => { for (let i = 0; i < 4; i++) { const f = i % 2 ? 760 : 1050; r.tone(i * 0.5, 0.045, { f0: f, f1: f * 0.9, peak: 0.9, verb: 0.08 }); r.tone(i * 0.5, 0.02, { f0: f * 2.7, peak: 0.45 }); r.hiss(i * 0.5, 0.008, { f0: 3600, peak: 0.6 }); } }),
  fx('chime', 'Chime', 'Alerts', 2.2, 'three bells rising magic announcement', (r) => { [76, 80, 83].forEach((m, i) => r.bell(i * 0.17, m, 0.5, 1.8 - i * 0.1, (i - 1) * 0.35, 0)); }),
  fx('beep', 'Beep', 'Alerts', 0.8, 'censor bleep cover word tone', (r) => r.tone(0, 0.79, { f0: 1000, peak: 0.8, a: 0.004, hold: true })),
  fx('doorbell', 'Doorbell', 'Alerts', 1.9, 'ding dong visitor home', (r) => { for (const [t, m] of [[0, 76], [0.5, 72]] as const) { r.fm(t, 1.3, m, { ratio: 2.01, depth: 0.45, peak: 0.6, verb: 0.2 }); r.tone(t, 0.9, { f0: hz(m) * 3.01, peak: 0.12 }); r.hiss(t, 0.012, { f0: 2500, peak: 0.3 }); } }),
  fx('buzz', 'Phone buzz', 'Alerts', 1.3, 'vibrate vibration mobile silent call', (r) => { for (const t of [0, 0.65]) { for (const [f, g] of [[165, 0.7], [330, 0.4], [495, 0.3], [825, 0.16]] as const) r.tone(t, 0.42, { wave: 'triangle', f0: f, peak: g, a: 0.02, hold: true, vib: 25, vibHz: 24 }); r.hiss(t, 0.42, { f0: 1500, q: 1.5, peak: 0.12, a: 0.02, hold: true }); } }),
  fx('scan', 'Scan', 'Alerts', 0.9, 'beep barcode tech computer reader', (r) => { for (const [t, f] of [[0, 1250], [0.16, 1880]] as const) { r.tone(t, 0.1, { f0: f, peak: 0.7, a: 0.004, hold: true }); r.tone(t, 0.1, { wave: 'square', f0: f, lp: 4200, peak: 0.12, hold: true }); } r.hiss(0.3, 0.5, { f0: 1500, f1: 6500, q: 7, peak: 0.6, a: 0.2 }); }),
  fx('shutdown', 'Shutdown', 'Alerts', 2.1, 'computer off power down tech goodbye', (r) => { [79, 75, 70, 63].forEach((m, i) => { r.fm(i * 0.24, i === 3 ? 1.3 : 0.7, m, { ratio: 1, depth: 0.9, peak: 0.42, a: 0.012, verb: 0.35, pan: (i - 1.5) * 0.25 }); r.tone(i * 0.24, 0.6, { f0: hz(m - 12), peak: 0.2, a: 0.01 }); }); }),
  fx('siren', 'Siren', 'Alerts', 3, 'police ambulance alarm emergency', (r) => { for (let i = 0; i < 3; i++) for (const d of [-6, 6]) { r.tone(i, 0.5, { wave: 'sawtooth', det: d, f0: 620, f1: 1350, lp: 3200, peak: 0.35, a: 0.02, hold: true, verb: 0.12 }); r.tone(i + 0.5, 0.5, { wave: 'sawtooth', det: d, f0: 1350, f1: 620, lp: 3200, peak: 0.35, a: 0.02, hold: true, verb: 0.12 }); } }),
  fx('flash', 'Camera flash', 'Real life', 1.3, 'photo paparazzi charge whine', (r) => { r.hiss(0, 0.02, { f0: 3400, peak: 0.8 }); r.hiss(0.03, 0.12, { type: 'lowpass', f0: 5200, f1: 700, peak: 1 }); r.tone(0.03, 0.07, { f0: 170, f1: 80, peak: 0.6 }); r.tone(0.2, 1.05, { f0: 2600, f1: 9200, bend: 1, peak: 0.2, a: 0.35, hold: true }); r.tone(0.2, 1.05, { f0: 1300, f1: 4600, bend: 1, peak: 0.07, a: 0.3, hold: true }); }),
  fx('creak', 'Door creak', 'Real life', 1.9, 'old door scary horror wood squeak', (r) => { let t = 0.02, u = 0; while (t < 1.75) { u = t / 1.75; const f = 330 + 260 * Math.sin(u * 5.2) + 160 * u; r.tone(t, 0.028, { wave: 'sawtooth', f0: f, lp: 2600, q: 5, peak: 0.45 + 0.3 * r.rand(), verb: 0.22 }); r.tone(t, 0.022, { f0: f * 3.1, peak: 0.25, verb: 0.15 }); r.hiss(t, 0.006, { f0: 1900, q: 3, peak: 0.45 }); t += 0.011 + 0.026 * (0.5 + 0.5 * Math.cos(u * 9)) + r.rand() * 0.004; } }),
  fx('stinger', 'Stinger', 'Impact', 2.4, 'scary jump scare horror violin shock', (r) => { for (const m of [74, 75, 80, 81, 86, 87]) for (const d of [-9, 9]) r.tone(0, 1.5, { wave: 'sawtooth', det: d, f0: hz(m), lp: 6500, lp1: 1800, peak: 0.16, a: 0.008, hold: true, vib: 28, vibHz: 7, pan: d / 12, verb: 0.35 }); for (const m of [26, 27, 33]) r.tone(0, 1.9, { wave: 'sawtooth', f0: hz(m), lp: 900, lp1: 120, peak: 0.35, verb: 0.3 }); r.hiss(0, 0.25, { type: 'lowpass', f0: 4200, peak: 0.8, verb: 0.4 }); }),
  fx('subdrop', 'Sub drop', 'Impact', 2.2, 'bass drop 808 boom low', (r) => { r.tone(0, 2.1, { f0: 125, f1: 27, bend: 1.7, peak: 1 }); r.tone(0, 1.2, { f0: 250, f1: 54, bend: 1.7, peak: 0.16 }); r.hiss(0, 0.03, { type: 'lowpass', f0: 2500, peak: 0.6 }); }),
  fx('bonk', 'Bonk', 'Fun', 0.42, 'wood head hit cartoon meme', (r) => { r.tone(0, 0.26, { f0: 460, f1: 330, bend: 0.03, peak: 1 }); r.tone(0, 0.12, { f0: 1130, f1: 880, bend: 0.03, peak: 0.5 }); r.tone(0, 0.05, { f0: 2350, peak: 0.25 }); r.hiss(0, 0.016, { f0: 1700, peak: 0.8 }); }),
  fx('honk', 'Honk', 'Fun', 0.8, 'clown horn car goose nose', (r) => { for (const [t, d, k] of [[0, 0.2, 1], [0.27, 0.42, 0.82]] as const) for (const [f, g] of [[311, 0.55], [392, 0.45]] as const) r.tone(t, d, { wave: 'sawtooth', f0: f * k * 0.92, f1: f * k, bend: 0.04, lp: 2300, q: 4, peak: g, a: 0.012, hold: true }); }),
  fx('squeak', 'Squeak', 'Fun', 0.55, 'rubber duck toy dog mouse', (r) => { for (const [t, d, a, b] of [[0, 0.17, 880, 1750], [0.22, 0.24, 1900, 1050]] as const) { r.tone(t, d, { wave: 'triangle', f0: a, f1: b, peak: 0.8, a: 0.02, hold: true, vib: 45, vibHz: 34 }); r.tone(t, d, { f0: a * 2.02, f1: b * 2.02, peak: 0.25, a: 0.02, hold: true }); r.hiss(t, d, { f0: 3800, q: 1.2, peak: 0.12, a: 0.03 }); } }),
  fx('zap', 'Zap', 'Fun', 0.5, 'electric shock spark lightning', (r) => { r.tone(0, 0.42, { wave: 'sawtooth', f0: 118, peak: 0.45, lp: 5200, hold: true, vib: 260, vibHz: 41 }); for (let i = 0; i < 26; i++) { const t = r.rand() * 0.4; r.hiss(t, 0.006 + r.rand() * 0.02, { type: 'highpass', f0: 2200 + r.rand() * 3500, peak: 0.35 + r.rand() * 0.65, pan0: r.rand() * 1.2 - 0.6 }); } r.hiss(0, 0.03, { f0: 3000, peak: 1 }); }),
  fx('jump', 'Jump', 'Fun', 0.34, 'game hop 8 bit retro', (r) => { r.tone(0, 0.27, { wave: 'square', f0: 235, f1: 860, bend: 0.23, lp: 5200, peak: 0.6, hold: true }); r.tone(0, 0.05, { wave: 'square', f0: 180, peak: 0.25 }); }),
  fx('ghost', 'Ghost', 'Fun', 3, 'howl haunted halloween scary spirit wooo', (r) => { for (const [d, g, p] of [[0, 0.55, -0.35], [14, 0.4, 0.35]] as const) { r.tone(0, 1.55, { f0: 370, f1: 690, det: d, bend: 1.1, peak: g, a: 0.5, hold: true, vib: 55, vibHz: 5.2, pan: p, verb: 0.55 }); r.tone(1.3, 1.55, { f0: 690, f1: 300, det: d, peak: g, a: 0.35, hold: true, vib: 70, vibHz: 4.6, pan: -p, verb: 0.55 }); } r.hiss(0, 2.9, { f0: 520, f1: 760, q: 5, peak: 0.45, a: 1, hold: true, verb: 0.4 }); }),
  fx('campfire', 'Campfire', 'Nature', 5, 'fire crackle flames wood burn', (r) => { r.hiss(0, 4.95, { type: 'lowpass', f0: 420, peak: 0.24, a: 0.19, hold: true }); r.hiss(0, 4.95, { f0: 1400, q: 0.5, peak: 0.05, a: 0.19, hold: true }); for (let i = 0; i < 95; i++) { const v = 0.15 + r.rand() ** 4 * 0.85; r.hiss(r.rand() * 4.85, 0.004 + r.rand() * 0.014, { f0: 1100 + r.rand() * 4200, q: 1.3, peak: v, pan0: r.rand() - 0.5 }); } }),
];

/** Kinds as people look for them. A few sounds stand in another one than the row they were written in. */
const KINDS: Record<string, string> = { Movement: 'Whoosh', Taps: 'Pops', Alerts: 'Bells', Impact: 'Booms', 'Build up': 'Risers', Fun: 'Cartoon' }, OWN: Record<string, string> = { laser: 'Game', coin: 'Game', powerup: 'Game', gameover: 'Game', jump: 'Game', wrong: 'Game', tension: 'Scary', creak: 'Scary', ghost: 'Scary', stinger: 'Scary', heartbeat: 'Scary', typing: 'Tech', buzz: 'Tech', scan: 'Tech', shutdown: 'Tech', glitch: 'Tech', camera: 'Tech', flash: 'Tech', ring: 'Tech', airhorn: 'Party', applause: 'Party', scratch: 'Party', templebell: 'Bells', snap: 'Pops', knock: 'Pops', siren: 'Real life' };
const strip = ({ id, name, group, dur, bpm, words }: Piece): SoundInfo => ({ id, name, group, dur, bpm, words });
export const MUSIC: SoundInfo[] = SONGS.map(strip);
export const SOUNDS: SoundInfo[] = EFFECTS.map((e) => { const s = strip(e); s.words = `${s.words} ${e.group}`; s.group = OWN[e.id] ?? KINDS[e.group] ?? e.group; return s; });

export interface Rendered { l: Float32Array; r: Float32Array; rate: number }

/** Folds the ringing tail of a loop back onto its start, sets the level, and rounds off the loudest peaks. */
export const finish = (l: Float32Array, r: Float32Array, n: number, loop: boolean): Rendered => {
  const out = [l, r].map((x) => {
    const y = x.slice(0, n);
    if (loop) for (let i = n; i < x.length; i++) y[i - n] += x[i];
    else { const f = Math.min(480, n); for (let i = 0; i < f; i++) y[n - 1 - i] *= i / f; }
    return y;
  });
  let pk = 1e-6, e = 0;
  for (const y of out) for (let i = 0; i < n; i++) { const a = Math.abs(y[i]); if (a > pk) pk = a; e += y[i] * y[i]; }
  // Music aims for an even loudness; effects simply fill the level.
  const g = loop ? Math.min(0.15 / Math.sqrt(e / (2 * n) + 1e-12), 3.2 / pk) : 0.86 / pk;
  for (const y of out) for (let i = 0; i < n; i++) { const v = y[i] * g, a = Math.abs(v); y[i] = a > 0.6 ? Math.sign(v) * (0.6 + 0.3 * Math.tanh((a - 0.6) / 0.3)) : v; }
  return { l: out[0], r: out[1], rate: RATE };
};

/** 16-bit stereo WAV. */
export const wav = ({ l, r, rate }: Rendered): Blob => {
  const n = l.length, b = new ArrayBuffer(44 + n * 4), v = new DataView(b), s = (o: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  s(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 4, true);
  const d = new Int16Array(b, 44), q = (x: number) => Math.round(Math.max(-1, Math.min(1, x)) * 32767);
  for (let i = 0; i < n; i++) { d[i * 2] = q(l[i]); d[i * 2 + 1] = q(r[i]); }
  return new Blob([b], { type: 'audio/wav' });
};

/** Plays the score in stretches of a few seconds, several at a time, and adds them together. */
const perform = async (r: Rack, n: number, echo: number): Promise<[Float32Array, Float32Array]> => {
  const W = 3 * RATE, L = new Float32Array(n), R = new Float32Array(n), starts: number[] = [];
  for (let a = 0; a < n; a += W) starts.push(a);
  const work = async () => {
    for (let a = starts.shift(); a !== undefined; a = starts.shift()) {
      const from = a / RATE, own = r.notes.filter((q) => q.t >= from && q.t < from + 3);
      if (!own.length) continue;
      const end = Math.min(n, Math.ceil(Math.max(...own.map((q) => q.end + (q.wet ? 2 : 0))) * RATE));
      const c = new OfflineAudioContext(2, Math.max(128, end - a), RATE), s = new Studio(c, echo, r.ducks, from);
      for (const q of own) q.play(s, q.t - from);
      const b = await c.startRendering();
      for (const [ch, out] of [[0, L], [1, R]] as const) { const d = b.getChannelData(ch); for (let i = 0; i < d.length && a + i < n; i++) out[a + i] += d[i]; }
    }
  };
  await Promise.all([work(), work(), work()]);
  return [L, R];
};

const cache = new Map<string, Promise<Rendered>>();
/** Makes a song or an effect. Only the last few are kept, since a song is about 11 MB in memory. */
export const render = (id: string): Promise<Rendered> => {
  let p = cache.get(id);
  if (p) { cache.delete(id); cache.set(id, p); return p; }
  p = (async () => {
    const song = SONGS.find((x) => x.id === id), s = song ?? EFFECTS.find((x) => x.id === id);
    if (!s) throw new Error('That sound does not exist.');
    const n = Math.round(s.dur * RATE), r = new Rack();
    s.draw(r);
    const [l, q] = await perform(r, n + (song ? RATE * 3 : 0), s.echo ?? 0.3);
    return finish(l, q, n, !!song);
  })();
  cache.set(id, p);
  p.catch(() => cache.delete(id));
  if (cache.size > 6) cache.delete(cache.keys().next().value!);
  return p;
};
