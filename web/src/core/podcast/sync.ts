// Lines up cameras and microphones by what they heard. First the whole shape of the loudness is laid over the shape of
// another device, which finds the place anywhere in hours of sound. Then many short stretches are matched one by one; a
// straight line through them gives the start and how much one clock runs faster than the other. Works on loudness readings
// (50 a second), never on whole files. Matching the real sound afterwards was tried and made nothing better: what is left,
// a few ms, is the time the sound itself takes to a camera further away.
export const RATE = 50;
/** talk second = at + file second * k */
export interface Line { at: number; k: number }
export interface Heard { id: string; dur: number; peaks: ArrayLike<number> }
/** `sure`: 0 not found, 1 without doubt. `off`: how far the last matches lay from the line, in ms (middle one). */
export interface Placed extends Line { id: string; sure: number; off: number }

const turns = new Map<number, { cs: Float64Array; sn: Float64Array }>();
/** Cosines and sines of one round. The small ones are kept, because the same length is asked for hundreds of times. */
const round = (len: number) => { let r = turns.get(len); if (r) return r; const h = len >> 1, step = (2 * Math.PI) / len; r = { cs: Float64Array.from({ length: h }, (_, i) => Math.cos(step * i)), sn: Float64Array.from({ length: h }, (_, i) => Math.sin(step * i)) }; if (len <= 32768) turns.set(len, r); return r; };
export const fft = (re: Float64Array, im: Float64Array, back = false) => {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1, { cs, sn } = round(len), way = back ? 1 : -1;
    for (let i = 0; i < n; i += len) for (let k = 0, a = i, b = i + h; k < h; k++, a++, b++) { const u = cs[k], v = sn[k] * way, x = re[b] * u - im[b] * v, y = re[b] * v + im[b] * u; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; }
  }
};
/** How well b fits a at every shift: out[s + b.length] is the sum of a[i + s] * b[i]. */
const correlate = (a: Float32Array, b: Float32Array): Float64Array => {
  let n = 1; while (n < a.length + b.length) n <<= 1;
  const re = new Float64Array(n), im = new Float64Array(n); re.set(a); im.set(b); fft(re, im);
  // Both went through in one go; taken apart here: conj(B) * A.
  const x = new Float64Array(n), y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const j = (n - i) & (n - 1), ar = (re[i] + re[j]) / 2, ai = (im[i] - im[j]) / 2, br = (im[i] + im[j]) / 2, bi = (re[j] - re[i]) / 2;
    x[i] = ar * br + ai * bi; y[i] = ai * br - ar * bi;
  }
  fft(x, y, true);
  const out = new Float64Array(a.length + b.length); for (let s = -b.length; s < a.length; s++) out[s + b.length] = x[(s + n) & (n - 1)] / n;
  return out;
};

/** The ups and downs of the loudness, without how loud the device is or how it changes over a few seconds. */
const shape = (v: ArrayLike<number>): Float32Array => {
  const n = v.length, x = new Float32Array(n), hist = new Uint32Array(256); for (let i = 0; i < n; i++) hist[v[i]]++;
  let floor = 0; for (let c = 0; floor < 255 && (c += hist[floor]) < n * 0.15; floor++);
  for (let i = 0; i < n; i++) x[i] = Math.log(Math.max(0, v[i] - floor) + 2 + floor * 0.5);
  const W = 60, out = new Float32Array(n); let sum = 0, a = 0, b = 0, q = 0;
  for (let i = 0; i < n; i++) { while (b < Math.min(n, i + W)) sum += x[b++]; while (a < i - W) sum -= x[a++]; out[i] = x[i] - sum / (b - a); q += out[i] * out[i]; }
  const g = 1 / (Math.sqrt(q / Math.max(1, n)) + 1e-6); for (let i = 0; i < n; i++) out[i] = Math.max(-3, Math.min(3, out[i] * g));
  return out;
};
const FEW = 5; // the first look takes ten readings a second
const thin = (x: Float32Array) => { const o = new Float32Array(Math.floor(x.length / FEW)); for (let i = 0; i < o.length; i++) { let s = 0; for (let k = 0; k < FEW; k++) s += x[i * FEW + k]; o[i] = s / Math.sqrt(FEW); } return o; };

const middle = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
/** The straight line through points that may hold wrong ones. y = p + q x */
const straight = (ps: { x: number; y: number; w: number }[], allow: number): { p: number; q: number; off: number; n: number } => {
  const slopes: number[] = [], span = Math.max(...ps.map((p) => p.x)) - Math.min(...ps.map((p) => p.x));
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) if (Math.abs(ps[j].x - ps[i].x) > span * 0.25) slopes.push((ps[j].y - ps[i].y) / (ps[j].x - ps[i].x));
  let q = slopes.length ? Math.max(-2.5e-4, Math.min(2.5e-4, middle(slopes))) : 0, p = middle(ps.map((o) => o.y - q * o.x)), use = ps;
  for (let round = 0; round < 4; round++) {
    const off = ps.map((o) => Math.abs(o.y - p - q * o.x)), lim = Math.max(allow, middle(off) * 3); use = ps.filter((_, i) => off[i] <= lim); if (use.length < 2) break;
    let W = 0, X = 0, Y = 0; for (const o of use) { W += o.w; X += o.w * o.x; Y += o.w * o.y; } X /= W; Y /= W;
    let xx = 0, xy = 0; for (const o of use) { xx += o.w * (o.x - X) ** 2; xy += o.w * (o.x - X) * (o.y - Y); }
    q = xx > 0 && span > 20 ? Math.max(-2.5e-4, Math.min(2.5e-4, xy / xx)) : 0; p = Y - q * X;
  }
  return { p, q, off: middle(use.map((o) => Math.abs(o.y - p - q * o.x))), n: use.length };
};
/** The top of three values between which the real top lies, -0.5 to 0.5. */
const top = (a: number, b: number, c: number) => { const d = a - 2 * b + c; return d < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / d)) : 0; };

/** Finds where in `a` the sound of `b` lies, from loudness alone. `x` is second of b, `y` second of a minus x. */
const byShape = (A: Float32Array, B: Float32Array): (Line & { sure: number; off: number }) | null => {
  const a = thin(A), b = thin(B), c = correlate(a, b), least = Math.min(300, Math.min(a.length, b.length) * 0.4); let best = -1, z = 0;
  const score = (i: number) => { const s = i - b.length, n = Math.min(a.length, s + b.length) - Math.max(0, s); return n < least ? 0 : c[i] / Math.sqrt(n); };
  for (let i = 0; i < c.length; i++) { const v = score(i); if (v > z) { z = v; best = i; } }
  if (best < 0) return null;
  let next = 0; for (let i = 0; i < c.length; i++) if (Math.abs(i - best) > 40) next = Math.max(next, score(i));
  const lag = (best - b.length) * FEW, from = Math.max(0, -lag), to = Math.min(B.length, A.length - lag), len = to - from, W = Math.min(3000, Math.max(500, Math.floor(len / 6)));
  // Clocks differ by up to 200 millionths, so the ends may lie a little further away.
  const reach = 25 + Math.ceil(len * 2e-4), many = Math.max(3, Math.min(48, Math.floor(len / W))), ps: { x: number; y: number; w: number }[] = [];
  for (let i = 0; i < many; i++) {
    const s = Math.floor(from + ((len - W) * i) / (many - 1)); let hit = 0, at = 0, bb = 0, aa = 0; const v = new Float32Array(2 * reach + 1);
    for (let k = 0; k < W; k++) bb += B[s + k] ** 2;
    for (let g = -reach; g <= reach; g++) { let q = 0; const o = s + lag + g; if (o < 0 || o + W > A.length) continue; for (let k = 0; k < W; k++) q += A[o + k] * B[s + k]; v[g + reach] = q; if (q > hit) { hit = q; at = g; } }
    for (let k = 0; k < W; k++) aa += (A[s + lag + at + k] ?? 0) ** 2;
    const fit = hit / Math.sqrt(aa * bb + 1e-9); if (fit < 0.3 || Math.abs(at) === reach) continue;
    ps.push({ x: (s + W / 2) / RATE, y: (lag + at + top(v[at + reach - 1], v[at + reach], v[at + reach + 1])) / RATE, w: fit * fit });
  }
  if (ps.length < 2) return null;
  const l = straight(ps, 0.03);
  return { at: l.p, k: 1 + l.q, sure: Math.min(1, Math.max(0, (z / (next + 1e-9) - 1.05) / 0.5)) * Math.min(1, l.n / Math.max(3, ps.length * 0.5)), off: l.off * 1000 };
};

export const MATCHED = 0.25; // below this nobody should trust the match
/** Places all recordings on the clock of the longest one. Those that fit nowhere come back with `sure` 0. */
export const lineUp = async (all: Heard[], o: { first?: string; step?: (done: number) => void; stop?: () => void } = {}): Promise<Placed[]> => {
  const out = new Map<string, Placed>(), forms = new Map(all.map((h) => [h.id, shape(h.peaks)])); if (!all.length) return [];
  const lead = all.find((h) => h.id === o.first) ?? [...all].sort((a, b) => b.dur - a.dur)[0];
  out.set(lead.id, { id: lead.id, at: 0, k: 1, sure: 1, off: 0 });
  let left = all.filter((h) => h !== lead);
  // What does not lie over the first one may lie over one that was placed since.
  for (let base = [lead]; base.length && left.length;) {
    const now: Heard[] = [];
    for (const h of [...left].sort((a, b) => b.dur - a.dur)) {
      let best: (Line & { sure: number; off: number }) | null = null, on = base[0];
      for (const b of base) { o.stop?.(); const l = byShape(forms.get(b.id)!, forms.get(h.id)!); if (l && l.sure > (best?.sure ?? 0)) { best = l; on = b; } await Promise.resolve(); }
      if (!best || best.sure < MATCHED) continue;
      const l = best, B = out.get(on.id)!;
      out.set(h.id, { id: h.id, at: B.at + l.at * B.k, k: B.k * l.k, sure: Math.min(best.sure, B.sure), off: l.off }); now.push(h); left = left.filter((x) => x !== h); o.step?.(out.size / all.length);
    }
    base = now;
  }
  for (const h of left) out.set(h.id, { id: h.id, at: 0, k: 1, sure: 0, off: 0 });
  return all.map((h) => out.get(h.id)!);
};
