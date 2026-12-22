// Finds quiet and noisy stretches from loudness readings alone, 50 a second. No model, no decoding: the readings are
// already there for the waveform. Speech is told from noise by its rhythm: it falls silent for a moment several times
// a second, while an engine, wind or a fan keeps going.
export const RATE = 50;
type Loud = ArrayLike<number>;
export type Stretch = [from: number, to: number]; // seconds of the file

/** What counts as quiet in this stretch: just above its own background, never above a quiet voice. 0..1 */
export const quietLevel = (v: Loud, from: number, to: number): number => {
  const a = Math.max(0, Math.floor(from * RATE)), b = Math.min(v.length, Math.ceil(to * RATE)); if (b - a < 5) return 0.05;
  const s = Uint8Array.from({ length: b - a }, (_, i) => v[a + i]).sort(), low = s[Math.floor(s.length * 0.08)] / 255, high = s[Math.floor(s.length * 0.92)] / 255;
  if (high < 0.03) return 0.02; // hardly any sound at all
  if (high - low < high * 0.4) return Math.min(0.05, low * 0.6); // always about as loud: only real silence counts
  return Math.min(0.16, Math.max(0.025, low + (high - low) * 0.12));
};

/** Stretches quieter than `level` that last at least `longest` seconds. */
export const quiet = (v: Loud, from: number, to: number, level: number, least: number): Stretch[] => {
  const a = Math.max(0, Math.floor(from * RATE)), b = Math.min(v.length, Math.ceil(to * RATE)), out: Stretch[] = []; let s = -1, blip = 0;
  for (let i = a; i <= b; i++) {
    const soft = i < b && v[i] / 255 <= level;
    if (soft) { if (s < 0) s = i; blip = 0; }
    else if (s >= 0 && (i === b || ++blip > 2)) { const e = i === b ? b : i - blip + 1; if (e - s >= least * RATE) out.push([Math.max(from, s / RATE), Math.min(to, e / RATE)]); s = -1; blip = 0; } // a click is no speech
  }
  return out;
};

/** Stretches of steady noise without speech in them, and short bangs far louder than the rest. */
export const noisy = (v: Loud, from: number, to: number): Stretch[] => {
  const a = Math.max(0, Math.floor(from * RATE)), b = Math.min(v.length, Math.ceil(to * RATE)), n = b - a; if (n < RATE * 0.5) return [];
  const x = Float32Array.from({ length: n }, (_, i) => ((v[a + i - 1] ?? v[a + i]) + v[a + i] + (v[a + i + 1] ?? v[a + i])) / 765);
  const s = Float32Array.from(x).sort(), typical = s[Math.floor(n * 0.75)], hush = Math.max(0.03, s[Math.floor(n * 0.05)] * 1.5), W = Math.round(RATE * 0.8), mark = new Uint8Array(n);
  for (let i = 0; i + W <= n; i += 5) {
    let lo = 1, hi = 0, sum = 0; for (let k = i; k < i + W; k++) { const q = x[k]; if (q < lo) lo = q; if (q > hi) hi = q; sum += q; }
    // Speech dips below half of its loudest moment within every 0.8 seconds. Steady noise does not.
    if (sum / W > Math.min(hush, 0.12) && sum / W > 0.03 && lo > hi * 0.55) for (let k = i; k < i + W; k++) mark[k] = 1;
  }
  for (let i = 0; i < n; i++) if (x[i] > 0.55 && x[i] > typical * 2.6) for (let k = Math.max(0, i - 3); k < Math.min(n, i + 6); k++) mark[k] = 1;
  const out: Stretch[] = []; let st = -1;
  for (let i = 0; i <= n; i++) { if (i < n && mark[i]) { if (st < 0) st = i; } else if (st >= 0) { const p = out.at(-1), f = (a + st) / RATE, e = (a + i) / RATE; if (p && f - p[1] < 0.25) p[1] = e; else out.push([f, e]); st = -1; } }
  // Noise from end to end is no part that can be cut out.
  return out.filter(([p, q]) => q - p >= 0.12 && q - p < (to - from) * 0.97);
};

/** Sounds people make while they think. Words that can also mean something (like, so, well) are not here. */
const HUM = /^(u+h*m+|u+h+|e+r+m*|e+h*m+|a+h+m*|h+m+|m+h*m+|uhu+m+|अ+ं+|उ+म+|हम्+म*|उ+ह+|आ+ं+|ಅ+ಂ+|ಆ+ಂ*|ಹ್+ಮ್*|ಉಮ್+|அ+ம்|ம்+|ఆ+ం*|మ్+|ఉమ్+|ആ+ം*|മ്+)$/iu;
/** Said twice on purpose, or as Indian languages do to stress a word. */
const TWICE = /^(very|no|yes|yeah|bye|ha|haha|la|na|so|really|many|much|go|wow|hey|ok|okay|please|tata|knock|blah|night)$/i;
const bare = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
export interface Said { text: string; start: number; end: number }
/** Which of the words can go: hums, and the first of two that say the same. */
export const spare = (ws: Said[], what: 'fillers' | 'repeats' | 'both'): number[] => {
  const t = ws.map((w) => bare(w.text)), out = new Set<number>();
  if (what !== 'repeats') t.forEach((w, i) => { if (HUM.test(w)) out.add(i); });
  if (what !== 'fillers') for (let i = 0; i < t.length; i++) {
    const at = (k: number) => { let j = i; for (let c = 0; j < t.length; j++) if (!out.has(j) && !(HUM.test(t[j]) && what === 'both')) { if (c === k) return j; c++; } return -1; };
    if (out.has(i) || !t[i] || TWICE.test(t[i])) continue;
    const one = at(1), two = at(2), three = at(3), near = (j: number) => j > 0 && ws[j].start - ws[i].end < 1.6;
    // "I went I went": two words said again.
    if (three > 0 && one > 0 && two > 0 && t[two] === t[i] && t[three] === t[one] && t[one] !== t[i] && near(two)) { out.add(i); out.add(one); continue; }
    // In scripts of India a doubled word is grammar, not a slip.
    if (one > 0 && t[one] === t[i] && near(one) && /^[a-z0-9'’]+$/.test(t[i])) out.add(i);
  }
  return [...out].sort((a, b) => a - b);
};
/** Where a word or phrase is said, as pairs of first and last word. Small slips of the ear are allowed in long words. */
export const findSaid = (ws: Said[], phrase: string): [number, number][] => {
  const want = phrase.split(/\s+/).map(bare).filter(Boolean), t = ws.map((w) => bare(w.text)), out: [number, number][] = []; if (!want.length) return out;
  const same = (a: string, b: string) => a === b || (b.length > 4 && (a.startsWith(b) && a.length - b.length < 4)) || (b.length > 5 && Math.abs(a.length - b.length) < 2 && slips(a, b) < 2);
  for (let i = 0; i + want.length <= t.length; i++) if (want.every((w, k) => same(t[i + k], w))) { out.push([i, i + want.length - 1]); i += want.length - 1; }
  return out;
};
const slips = (a: string, b: string) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const r = [i]; for (let j = 1; j <= b.length; j++) r.push(Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))); p = r; } return p[b.length]; };
