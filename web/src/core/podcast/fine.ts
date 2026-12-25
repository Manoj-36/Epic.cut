// Measures how much one clock runs faster than another from the sound itself. Loudness tells the place to a few ms, which
// is enough to line up but not to tell clocks apart in a few minutes. So short pieces of the real sound near the start and
// near the end are laid over each other. Only the timing in every pitch is compared, not how strong it is, so other
// microphones and other rooms do not matter; a piece is right to a few hundredths of a millisecond.
// People sit at different places: the sound of one reaches two devices with another delay than the sound of the other.
// The pieces therefore gather around several values, one for each person. The clock is the one that draws them together.
import { type Heard, type Line, type Placed, RATE, fft } from './sync.ts';

export const SOUND = 16000; // samples a second
/** One channel as it is in the file, `rate` samples a second; `from` (seconds of the file) lies `skip` seconds after its first sample. */
export interface Raw { x: Float32Array; rate: number; skip: number }
export type Read = (id: string, from: number, secs: number) => Promise<Raw | null>;
const N = 32768, SECS = N / SOUND, REACH = 0.06, MANY = 48, EDGE = 0.36, LEAST = 60, CLOSE = 1.2e-4;

const hill = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / N));
/** How many seconds later b's sound comes in a (within REACH), and how far that stands out. */
export const lag = (a: Float32Array, b: Float32Array): { by: number; clear: number } | null => {
  const re = new Float64Array(N), im = new Float64Array(N); let ea = 0, eb = 0;
  for (let i = 0; i < N; i++) { re[i] = (a[i] ?? 0) * hill[i]; im[i] = (b[i] ?? 0) * hill[i]; ea += re[i] * re[i]; eb += im[i] * im[i]; } if (Math.min(ea, eb) < N * 1e-10) return null; // silence
  fft(re, im);
  const x = new Float64Array(N), y = new Float64Array(N), lo = Math.round((120 / SOUND) * N), hi = Math.round((6800 / SOUND) * N);
  for (let i = lo; i < hi; i++) {
    const j = N - i, ar = (re[i] + re[j]) / 2, ai = (im[i] - im[j]) / 2, br = (im[i] + im[j]) / 2, bi = (re[j] - re[i]) / 2, u = ar * br + ai * bi, v = ai * br - ar * bi, m = Math.hypot(u, v); if (m < 1e-12) continue;
    const w = m ** -0.85; x[i] = u * w; y[i] = v * w; x[j] = x[i]; y[j] = -y[i];
  }
  fft(x, y, true);
  const R = Math.round(REACH * SOUND), at = (s: number) => x[(s + N) & (N - 1)]; let best = 0, top = 0, all = 0;
  for (let s = -R; s <= R; s++) { const v = at(s); all += v * v; if (v > top) { top = v; best = s; } }
  if (Math.abs(best) >= R || !(top > 0)) return null;
  const l = at(best - 1), r = at(best + 1), d = l - 2 * top + r;
  return { by: (best + (d < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (l - r)) / d)) : 0)) / SOUND, clear: top / Math.sqrt(all / (2 * R + 1)) };
};

interface Point { x: number; y: number; w: number }
/** The slope at which the points lie on as few level lines as possible, and the middle between these lines. Null when it is not clear. */
export const together = (ps: Point[], most: number): { p: number; q: number; sure: number } | null => {
  if (ps.length < 8) return null;
  const span = Math.max(...ps.map((o) => o.x)) - Math.min(...ps.map((o) => o.x)), pairs: { dx: number; dy: number; w: number }[] = [];
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) { const dx = ps[j].x - ps[i].x; if (Math.abs(dx) > span * 0.3) pairs.push({ dx, dy: ps[j].y - ps[i].y, w: Math.min(ps[i].w, ps[j].w) }); }
  const step = (CLOSE * 0.5) / span, n = Math.ceil(most / step), v = new Float64Array(2 * n + 1);
  // Every pair votes for the slope that would make its two points level.
  for (const p of pairs) { const c = p.dy / p.dx / step, wide = CLOSE / Math.abs(p.dx) / step; for (let k = Math.max(-n, Math.ceil(c - 3 * wide)); k <= Math.min(n, c + 3 * wide); k++) v[k + n] += p.w * Math.exp(-0.5 * ((k - c) / wide) ** 2); }
  let b = 0; for (let k = 1; k < v.length; k++) if (v[k] > v[b]) b = k;
  let next = 0; for (let k = 0; k < v.length; k++) if (Math.abs(k - b) > 12) next = Math.max(next, v[k]);
  let q = (b - n) * step;
  for (let r = 0; r < 4; r++) { let xx = 0, xy = 0; for (const p of pairs) { const e = p.dy - q * p.dx, k = p.w * Math.exp(-0.5 * (e / CLOSE) ** 2); xx += k * p.dx * p.dx; xy += k * p.dx * e; } if (xx > 0) q += xy / xx; }
  // The level lines: heaps of what is left over.
  const left = ps.map((o) => ({ r: o.y - q * o.x, w: o.w })).sort((a, c) => a.r - c.r), all = left.reduce((s, o) => s + o.w, 0), heaps: { r: number; w: number }[] = [];
  for (let i = 0; i < left.length;) { let j = i, w = 0, s = 0; while (j < left.length && left[j].r - left[i].r < CLOSE * 5) { w += left[j].w; s += left[j].w * left[j].r; j++; } if (j - i > 2 && w > all * 0.12) heaps.push({ r: s / w, w }); i = j; }
  if (!heaps.length) return null;
  const held = heaps.reduce((s, h) => s + h.w, 0) / all;
  return { p: (heaps[0].r + heaps.at(-1)!.r) / 2, q, sure: Math.min(1, Math.max(0, (v[b] / (next + 1e-9) - 1) / 0.6)) * Math.min(1, held / 0.4) };
};

const usual = (v: ArrayLike<number>) => { const h = new Uint32Array(256); for (let i = 0; i < v.length; i++) h[v[i]]++; let c = 0, k = 0; for (; k < 255; k++) if ((c += h[k]) >= v.length * 0.9) break; return Math.max(4, k); };
/** Moments on the common clock at which both devices hear somebody well: half of them early, half of them late. */
const moments = (a: Heard, la: Line, b: Heard, lb: Line, from: number, to: number): number[] => {
  const ua = usual(a.peaks), ub = usual(b.peaks), len = (to - from) * EDGE, half = Math.min(MANY / 2, Math.floor(len / (SECS * 0.6))), slot = len / half, out: number[] = [];
  const loud = (h: Heard, l: Line, u: number, t: number) => { let s = 0; for (let i = 0; i < 20; i++) s += Math.min(1, (h.peaks[Math.round(((t + ((i + 0.5) / 20) * SECS - l.at) / l.k) * RATE)] ?? 0) / u); return s; };
  for (const start of [from, to - len]) for (let i = 0; i < half; i++) {
    const s = start + i * slot, room = Math.min(s + slot, start + len) - SECS - s; let best = -1, at = s;
    for (let k = 0, n = room > 0 ? Math.min(24, Math.ceil(room / 0.25)) : 0; k <= n; k++) { const t = Math.min(to - SECS, s + (n ? (Math.max(0, room) * k) / n : 0)), v = Math.min(loud(a, la, ua, t), loud(b, lb, ub, t)); if (v > best) { best = v; at = t; } }
    if (best > 1) out.push(at);
  }
  return out;
};
const FINE = 32, banks = new Map<number, { half: number; w: Float32Array[] }>();
/** Weights that bring sound of this rate to SOUND, for 32 places between two samples. Short ones: what counts here is when, not how it sounds. */
const bank = (rate: number) => {
  let b = banks.get(rate); if (b) return b; const r = Math.max(1, rate / SOUND), half = Math.ceil(4 * r);
  b = { half, w: Array.from({ length: FINE + 1 }, (_, p) => { let s = 0; const w = Float32Array.from({ length: half * 2 }, (_, i) => { const d = i - half + 1 - p / FINE, y = (Math.PI * d * 0.92) / r, k = Math.abs(d) / half, v = k >= 1 ? 0 : (Math.abs(y) < 1e-9 ? 1 : Math.sin(y) / y) * (0.5 + 0.5 * Math.cos(Math.PI * k)); s += v; return v; }); return w.map((v) => v / s); }) };
  banks.set(rate, b); return b;
};
/** The samples at SOUND as they would be if the file ran on the common clock. */
const even = ({ x, rate }: Raw, k: number, first: number): Float32Array => {
  const o = new Float32Array(N), { half, w } = bank(rate), step = rate / SOUND / k;
  for (let i = 0; i < N; i++) { const p = first * rate + i * step, j = Math.floor(p), q = w[Math.round((p - j) * FINE)], at = j - half + 1; let v = 0; for (let n = Math.max(0, -at), e = Math.min(q.length, x.length - at); n < e; n++) v += q[n] * x[at + n]; o[i] = v; }
  return o;
};

/** Puts the places right that `lineUp` found. Whatever the sound does not tell clearly stays as it was. */
export const fineTune = async (all: Heard[], placed: Placed[], read: Read, o: { step?: (done: number) => void } = {}): Promise<Placed[]> => {
  const by = new Map(placed.map((p) => [p.id, p])), of = new Map(all.map((h) => [h.id, h])), end = (id: string) => { const p = by.get(id)!; return p.at + of.get(id)!.dur * p.k; };
  const lead = placed.find((p) => p.sure > 0 && p.at === 0 && p.k === 1); if (!lead) return placed;
  const ready = [lead.id], left = placed.filter((p) => p.sure > 0 && p !== lead).map((p) => p.id), shared = (a: string, b: string) => Math.min(end(a), end(b)) - Math.max(by.get(a)!.at, by.get(b)!.at);
  const piece = async (id: string, t: number) => { // `t` on the common clock
    const p = by.get(id)!, s = Math.max(0, (t - p.at) / p.k), raw = await read(id, s, SECS + 0.01).catch(() => null); return raw && raw.x.length > SECS * raw.rate * 0.9 ? even(raw, p.k, raw.skip) : null;
  };
  let no = 0;
  while (left.length) {
    // The first one is the best to compare with; a file it did not hear is compared with one that is right already.
    let id = left[0], on = ready[0], most = -1; for (const a of left) for (const b of ready) { const s = shared(a, b) + (b === lead.id ? 1e6 : 0); if (s > most) { most = s; id = a; on = b; } }
    left.splice(left.indexOf(id), 1); no++;
    const p = by.get(id)!, base = by.get(on)!, from = Math.max(p.at, base.at) + 0.1, to = Math.min(end(id), end(on)) - 0.1; if (to - from < LEAST) { ready.push(id); continue; }
    const mid = (from + to) / 2, ps: Point[] = [];
    for (const [i, t] of moments(of.get(on)!, base, of.get(id)!, p, from, to).entries()) {
      const a = await piece(on, t), b = await piece(id, t), l = a && b && lag(a, b); o.step?.((no - 1 + i / MANY) / (placed.length - 1));
      if (l && l.clear > 5) ps.push({ x: t - mid, y: l.by, w: Math.min(3, l.clear / 5) });
    }
    const r = together(ps, Math.min(1.5e-4, (REACH * 1.4) / (to - from)));
    if (r && r.sure > 0.3) { const k = p.k * (1 + r.q), was = p.at; by.set(id, { ...p, k, at: was + r.p + r.q * (was - mid) }); }
    ready.push(id);
  }
  return placed.map((p) => by.get(p.id)!);
};
