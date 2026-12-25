// Made-up podcast recordings with known truth: who talks when, and what every camera and microphone would have heard.
// See "The measure" in docs/podcast-mode.md. Nothing here comes from a real recording.
import { Peaks } from '../../src/engine/analyze.ts';

export const dice = (seed: number) => { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export type Kind = 'talk' | 'mm' | 'chat';
/** One stretch of voice without a breath in it. `s`: the sentence it belongs to, -1 for none. */
export interface Say { who: number; a: number; b: number; s: number; kind: Kind; loud: number; high?: boolean }
export interface Sentence { who: number; a: number; b: number; topic: number; text: string }
export interface Script { people: number; len: number; start: number; end: number; says: Say[]; sentences: Sentence[]; claps: number[] }
export interface Device { name: string; who: number; /** talk second of its first sample */ at: number; /** seconds of the talk for one second of the file */ k: number; dur: number; gain: number[]; late: number[]; noise: number; /** turns quiet parts up by itself, as cameras do */ evens?: boolean }

const WORDS = Array.from({ length: 12 }, (_, t) => Array.from({ length: 14 }, (_, i) => 'kstnrmlpdgbv'[t] + 'aeiou'[i % 5] + 'rnlkmt'[(i * 5 + t) % 6] + 'aeiou'[(i + t) % 5] + 'nsrt'[i % 4]));
const COMMON = 'and the so that with this then what when very people about because'.split(' ');

/** `highs`: one sentence in twelve is said with a raised voice. */
export const script = (seed: number, minutes: number, people = 2, highs = false): Script => {
  const r = dice(seed), u = (a: number, b: number) => a + (b - a) * r(), says: Say[] = [], sentences: Sentence[] = [], claps: number[] = [];
  const chatter = (from: number, secs: number) => { let t = from; while (t < from + secs) { const d = u(0.4, 2.8); says.push({ who: Math.floor(r() * people), a: t, b: t + d, s: -1, kind: 'chat', loud: u(0.35, 0.9) }); t += d + (r() < 0.3 ? u(3, 9) : u(0.5, 3)); } return t; };
  let t = u(1, 6); t = chatter(t, minutes > 20 ? u(60, 400) : u(20, 60));
  if (r() < 0.7) { t += u(0.5, 2); for (let i = 0, n = 1 + Math.floor(r() * 3); i < n; i++) { claps.push(t); t += u(0.5, 1.1); } if (r() < 0.4) t = chatter(t + 1, u(3, 12)); }
  t += u(1.5, 6);
  const start = t, stop = t + minutes * 60; let who = 0, topic = 0, topicEnd = t + u(60, 200);
  while (t < stop) {
    // A turn: a question of a few seconds or an answer of up to a minute and a half.
    const turn = Math.min(90, Math.exp(u(Math.log(4), Math.log(who === 0 ? 14 : 55)))), end = t + turn; let last = t;
    do {
      const s = sentences.length, from = t, words = 5 + Math.floor(r() * 14), text: string[] = []; let left = words;
      while (left > 0) { const n = Math.min(left, 2 + Math.floor(r() * 6)), d = n * u(0.28, 0.42); says.push({ who, a: t, b: t + d, s, kind: 'talk', loud: u(0.75, 1.15) }); for (let i = 0; i < n; i++) text.push(r() < 0.45 ? COMMON[Math.floor(r() * COMMON.length)] : WORDS[topic % 12][Math.floor(r() * 14)]); t += d; left -= n; if (left > 0) t += r() < 0.05 ? u(0.6, 1.2) : u(0.08, 0.4); }
      sentences.push({ who, a: from, b: t, topic, text: text.join(' ') + (who === 0 && r() < 0.6 ? '?' : '.') }); last = t; t += u(0.3, 1.1);
    } while (t < end);
    if (turn > 9 && people > 1) for (let q = end - turn + u(4, 14); q < last - 1; q += u(6, 22)) { const w = (who + 1 + Math.floor(r() * (people - 1))) % people; says.push({ who: w, a: q, b: q + u(0.25, 0.7), s: -1, kind: 'mm', loud: u(0.4, 0.8) }); }
    t = last + (r() < 0.1 ? -u(0.1, 0.5) : r() < 0.08 ? u(2, 6) : u(0.1, 1));
    if (r() < 0.05) { const d = u(2, 5); for (let w = 0; w < people; w++) says.push({ who: w, a: t + u(0, 0.4), b: t + d - u(0, 0.4), s: -1, kind: 'mm', loud: 1.1 }); t += d + u(0.2, 0.6); }
    if (t > topicEnd) { topic++; topicEnd = t + u(60, 200); }
    who = people === 1 ? 0 : who === 0 || r() < 0.75 ? (who === 0 ? 1 + Math.floor(r() * (people - 1)) : 0) : (who + 1) % people;
  }
  // When everybody laughs together after the last sentence, that is still the talk.
  const end = Math.max(sentences.at(-1)!.b, ...says.filter((x) => x.kind === 'mm').map((x) => x.b)); t = chatter(end + u(1.5, 5), u(8, 50));
  if (highs) { const h = dice(seed * 17 + 1), up = new Set(sentences.map((_, i) => i).filter(() => h() < 1 / 12)); for (const x of says) if (up.has(x.s)) { x.loud = 1.27; x.high = true; } }
  return { people, len: t + u(1, 5), start, end, says: says.sort((a, b) => a.a - b.a), sentences, claps };
};

/** The devices: one microphone for each person, one camera for each, and a wide one. */
export const devices = (s: Script, seed: number, o: { mics?: boolean; wide?: boolean; cams?: boolean; rough?: boolean } = {}): Device[] => {
  const r = dice(seed * 7919 + 13), u = (a: number, b: number) => a + (b - a) * r(), all = [...Array(s.people).keys()], out: Device[] = [], names = ['asha', 'ravi', 'meera', 'john'];
  const make = (name: string, who: number, gain: number[], noise: number) => { const at = u(0, 9), k = 1 + u(-60, 60) * 1e-6; out.push({ name, who, at, k, dur: (s.len - at - u(0, 6)) / k, gain, late: gain.map((_, w) => (w === who && name.startsWith('mic') ? u(0.0005, 0.001) : u(0.003, 0.011))), noise: o.rough ? noise * 3 : noise, ...(o.rough && name.startsWith('cam') ? { evens: true } : {}) }); };
  if (o.mics !== false) for (const w of all) { const g = u(0.3, 0.75); make(`mic-${names[w]}.wav`, w, all.map((v) => (v === w ? g : g * u(0.09, 0.24))), u(0.0015, 0.005)); }
  if (o.cams !== false) for (const w of all) { const g = u(0.1, 0.3); make(`cam${w + 1}-${names[w]}.mp4`, w, all.map((v) => (v === w ? g : g * u(0.5, 0.85))), u(0.004, 0.012)); }
  if (o.wide !== false) { const g = u(0.08, 0.2); make('cam-wide.mp4', -1, all.map(() => g * u(0.8, 1.2)), u(0.004, 0.014)); }
  return out;
};

/** Syllables: when, how long, how loud, and whether the voice sounds or only hisses. */
interface Syl { who: number; a: number; d: number; v: number; hiss: boolean; f: number }
const syllables = (s: Script, seed: number): Syl[] => {
  const r = dice(seed * 31 + 7), out: Syl[] = [];
  for (const x of s.says) for (let t = x.a; t < x.b - 0.05;) { const d = Math.min(x.b - t, 0.09 + r() * 0.16); out.push({ who: x.who, a: t, d, v: x.loud * (0.35 + 0.65 * r()), hiss: r() < 0.18, f: 0.85 + r() * 0.35 }); t += d + r() * 0.03; }
  return out.sort((a, b) => a.a - b.a);
};

/** Loudness readings (50 a second, 0 to 255, as the app takes them) of one device. For recordings of hours. */
export const loudness = (s: Script, d: Device, seed: number): Uint8Array => {
  const r = dice(seed * 101 + d.name.length * 977 + Math.floor(d.at * 1e4)), n = Math.floor(d.dur * 50), v = new Float32Array(n);
  for (const y of syllables(s, seed)) {
    const a = ((y.a + d.late[y.who] - d.at) / d.k) * 50, e = a + (y.d / d.k) * 50, top = y.v * d.gain[y.who] * (y.hiss ? 0.35 : 1);
    for (let i = Math.max(0, Math.floor(a)); i < Math.min(n, e + 12); i++) { const u = (i + 0.5 - a) / (e - a), q = u < 0 ? 0 : u < 1 ? top * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.08)) : top * 0.25 * Math.exp(-(i - e) / 4); if (q > v[i]) v[i] = q; }
  }
  if (d.evens) { let e = 0.1; for (let i = 0; i < n; i++) { e += (v[i] - e) * (v[i] > e ? 0.2 : 0.004); v[i] = Math.min(0.9, (v[i] * 0.3) / Math.max(0.03, e)); } }
  for (const c of s.claps) { const i = Math.floor(((c - d.at) / d.k) * 50); if (i >= 0 && i + 3 < n) { v[i] = 0.95; v[i + 1] = 0.5; v[i + 2] = 0.2; } }
  return Uint8Array.from(v, (q) => Math.min(255, Math.round((q * (0.9 + 0.2 * r()) + d.noise * (2 + 1.4 * r())) * 255)));
};

export const SR = 16000;
/** Real samples: a buzzing voice through two formants, hiss, claps. One track per person, on the clock of the talk. */
const voices = (s: Script, seed: number): Float32Array[] => {
  const r = dice(seed * 57 + 3), out = Array.from({ length: s.people }, () => new Float32Array(Math.ceil(s.len * SR) + 1));
  for (const y of syllables(s, seed)) {
    const x = out[y.who], f0 = [118, 205, 160, 95][y.who] * y.f, f1 = 300 + r() * 500, f2 = 900 + r() * 1300, a = Math.floor(y.a * SR), n = Math.floor(y.d * SR); let ph = r(), last = 0;
    for (let i = 0; i < n && a + i < x.length; i++) {
      const e = Math.sin(Math.PI * Math.min(1, (i / n) * 0.9 + 0.08)) * y.v; ph += (f0 * (1 + 0.05 * Math.sin(i / 1700))) / SR;
      if (y.hiss) { const w = r() * 2 - 1; x[a + i] += (w - last) * 0.18 * e; last = w; }
      else { const p = ph % 1, q = (p * y.f) / f0; x[a + i] += e * 0.75 * (Math.exp(-q * 420) * Math.sin(2 * Math.PI * f1 * q) + 0.6 * Math.exp(-q * 600) * Math.sin(2 * Math.PI * f2 * q)); }
    }
  }
  return out;
};
const clapSound = (s: Script, seed: number) => { const r = dice(seed + 5), x = new Float32Array(Math.ceil(s.len * SR) + 1); for (const c of s.claps) for (let i = 0, a = Math.floor(c * SR); i < SR * 0.06; i++) x[a + i] = (r() * 2 - 1) * Math.exp(-i / 180) * 0.95; return x; };
export interface Heard extends Device { x: Float32Array; peaks: Uint8Array }
/**
 * What every device would have recorded. `room`: a hard one, never used while building: every device colours the sound in
 * its own way, turns quiet parts up by itself and bends loud ones, the walls send ten echoes instead of three, and people
 * move while they talk, so that their sound comes up to 0.3 ms sooner or later.
 */
export const record = (s: Script, ds: Device[], seed: number, room = false): Heard[] => {
  const vs = voices(s, seed), cl = clapSound(s, seed);
  return ds.map((d, no) => {
    const r = dice(seed * 11 + no), x = new Float32Array(Math.floor(d.dur * SR)), near = d.name.startsWith('mic') ? 0.05 : 0.22;
    // Straight sound and three echoes from the walls.
    const ways = vs.flatMap((v, w) => [[v, d.gain[w], d.late[w]], ...[0.011, 0.023, 0.041].map((q) => [v, d.gain[w] * near * (0.6 + r()), d.late[w] + q * (0.7 + 0.6 * r())]), ...(room ? Array.from({ length: 7 }, () => { const q = 0.03 + r() * 0.12; return [v, d.gain[w] * near * 1.6 * Math.exp(-q / 0.06) * (r() < 0.5 ? -1 : 1), d.late[w] + q]; }) : [])] as [Float32Array, number, number][]); ways.push([cl, 0.8, 0.004]);
    const sway = ways.map(() => (room ? [0.0003 * r(), 20 + 60 * r(), r() * 6] : [0, 1, 0]));
    for (const [n, [v, g, late]] of ways.entries()) for (let i = 0, e = 0; i < x.length; i++) { if (room && i % 160 === 0) { const [a, b, c] = sway[n]; e = a * Math.sin((i / SR / b) * 6.283 + c); } const t = (d.at + (i / SR) * d.k - late - e) * SR; if (t < 0) continue; const j = t | 0, f = t - j; x[i] += g * (v[j] * (1 - f) + (v[j + 1] ?? 0) * f); }
    let low = 0; for (let i = 0; i < x.length; i++) { low += 0.05 * (r() * 2 - 1 - low); x[i] = Math.max(-1, Math.min(1, x[i] + d.noise * (r() * 1.4 - 0.7 + low * 3))); }
    if (room) { // its own colour, its own idea of loudness
      const hi = 0.35 + 0.6 * r(), lo = 0.01 + 0.06 * r(), want = 0.12 + 0.1 * r(); let a = 0, b = 0, e = 0.05;
      for (let i = 0; i < x.length; i++) { a += hi * (x[i] - a); b += lo * (a - b); const y = a - b; e += (Math.abs(y) - e) * (Math.abs(y) > e ? 0.002 : 0.00002); x[i] = Math.tanh((y * want) / Math.max(0.01, e)); }
    }
    const p = new Peaks(SR); p.push(x, x);
    return { ...d, x, peaks: Uint8Array.from(p.peaks) };
  });
};
