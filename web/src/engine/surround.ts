// What stands round the picture of a finished video and never changes with it: plain bars or a plain card in any colour, or the
// picture itself, large and blurred. Everything else in the study then looks at the inner picture only. Works on a few
// square looks (D by D, RGBA) from moments all over the video. Pure numbers, so the tests run it in Node.
import { type Bars, D, barsOf } from './shots.ts';
import { greys } from './frames.ts';

const median = (v: number[]) => { const w = [...v].sort((a, b) => a - b); return w[w.length >> 1] ?? 0; };
const hex = (c: number[]) => (Math.max(...c) < 12 ? '#000000' : '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join(''));
/** The inner picture as shares of the whole one: left, top, right, bottom. */
export const innerOf = (b: Bars): { x0: number; y0: number; x1: number; y1: number } => b.box ?? { x0: b.left, y0: b.top, x1: 1 - b.left, y1: 1 - b.top };
const made = (kind: 'color' | 'blur', x0: number, y0: number, x1: number, y1: number, color?: string): Bars => ({ kind, top: Math.min(y0, 1 - y1), left: Math.min(x0, 1 - x1), box: { x0, y0, x1, y1 }, ...(color ? { color } : {}) });

/** One plain colour round a box that the picture fills in nearly every look. */
const plainRound = (ds: ArrayLike<number>[]): Bars | null => {
  const at = (d: ArrayLike<number>, x: number, y: number, c: number) => d[(y * D + x) * 4 + c], rim = [0, 1, 2].map((c) => median(ds.flatMap((d) => [[2, 2], [D - 3, 2], [2, D - 3], [D - 3, D - 3], [D >> 1, 2], [D >> 1, D - 3]].map(([x, y]) => at(d, x, y, c)))));
  const off = (d: ArrayLike<number>, x: number, y: number) => Math.max(Math.abs(at(d, x, y, 0) - rim[0]), Math.abs(at(d, x, y, 1) - rim[1]), Math.abs(at(d, x, y, 2) - rim[2])) > 11;
  // How much of each line is something else than that colour, in each look.
  const lines = (row: boolean, a: number, b: number) => ds.map((d) => Array.from({ length: D }, (_, i) => { let n = 0; for (let k = a; k < b; k++) if (row ? off(d, k, i) : off(d, i, k)) n++; return n / (b - a); }));
  const span = (l: number[][]): [number, number] | null => {
    // A line belongs to the surroundings when it is plain in every look. The outermost ones may hold a rest of something.
    let a = 1, b = D - 1; while (a < D && l.every((v) => v[a] < 0.03)) a++; while (b > a && l.every((v) => v[b - 1] < 0.03)) b--;
    if (b - a < D * 0.12) return null; return [a <= 1 ? 0 : a, b >= D - 1 ? D : b];
  };
  const y = span(lines(true, 0, D)); if (!y) return null; const x = span(lines(false, y[0], y[1])); if (!x) return null;
  const share = ((x[1] - x[0]) * (y[1] - y[0])) / (D * D); if (share > 0.96 || (x[1] - x[0]) < D * 0.3) return null;
  // The picture reaches each inner side in most looks and along most of it; things that lie about on a plain ground do not.
  const R = lines(true, x[0], x[1]), C = lines(false, y[0], y[1]), full = (l: number[][], i: number) => l.filter((v) => Math.max(v[i], v[i + 1] ?? 0, v[i - 1] ?? 0) > 0.6).length >= ds.length * 0.7;
  if ((y[0] > 0 && !full(R, y[0] + 1)) || (y[1] < D && !full(R, y[1] - 2)) || (x[0] > 0 && !full(C, x[0] + 1)) || (x[1] < D && !full(C, x[1] - 2))) return null;
  // Lines half covered at the edge: where exactly the picture begins, from how much of the colour is left in them.
  return made('color', x[0] / D, y[0] / D, x[1] / D, y[1] / D, hex(rim));
};

/** Straight across, above and below (or left and right), a sharp picture meets a soft one, on the same two lines in most looks. */
const softRound = (ds: ArrayLike<number>[]): Bars | null => {
  const gs = ds.map((d) => greys(d, D, D)), pairs = gs.length - 1;
  for (const row of [true, false]) {
    const seen = gs.map((g) => {
      const v = (i: number, k: number) => (row ? g[i * D + k] : g[k * D + i]), step = new Float32Array(D), fine = new Float32Array(D + 1), rough = new Uint8Array(D);
      for (let i = 0; i < D; i++) {
        // step: share of the line where the shade changes from the line before by more than it does on either side. fine: detail along the line, summed up. rough: how far its shades lie apart.
        if (i > 2 && i < D - 2) { let n = 0; for (let k = 0; k < D; k++) { const q = Math.max(Math.abs(v(i, k) - v(i - 1, k)), Math.abs(v(i + 1, k) - v(i - 2, k))); if (q > 6 && q > 1.6 * (Math.abs(v(i + 2, k) - v(i + 1, k)) + Math.abs(v(i - 2, k) - v(i - 3, k)))) n++; } step[i] = n / D; }
        let s = 0, lo = 255, hi = 0; for (let k = 1; k < D - 1; k++) { const q = v(i, k); s += Math.abs(2 * q - v(i, k - 1) - v(i, k + 1)); if (q < lo) lo = q; if (q > hi) hi = q; } fine[i + 1] = fine[i] + s / (D - 2); rough[i] = hi - lo;
      }
      return { step, rough, mean: (a: number, b: number) => (fine[b] - fine[a]) / Math.max(1, b - a) };
    });
    let best = 0, A = 0, B = 0;
    for (let a = 7; a < D * 0.44; a++) for (let b = D - a - 3; b <= D - a + 3; b++) {
      if (b > D - 7) continue; let n = 0, sum = 0;
      for (const l of seen) { const e = Math.min(Math.max(l.step[a], l.step[a + 1], l.step[a - 1]), Math.max(l.step[b], l.step[b + 1], l.step[b - 1])), out = Math.max(l.mean(1, a - 2), l.mean(b + 3, D - 1)), inn = l.mean(a + 2, b - 2); if (e > 0.33 && inn > 1.2 && out < inn * 0.42 && l.rough[a - 4] + l.rough[b + 4] > 7) { n++; sum += l.step[a] + l.step[b] - out / inn; } }
      if (n >= seen.length * 0.7 && sum > best) { best = sum; A = a; B = b; }
    }
    if (!A) continue;
    // The soft part belongs to the picture, so it changes with it. Paper or cloth behind a picture stays.
    let other = 0; for (let k = 0; k < pairs; k++) { let d = 0, n = 0; for (let i = 1; i < D - 1; i++) { if (i > A - 3 && i < B + 3) continue; for (let q = 2; q < D; q += 4) { const at = row ? i * D + q : q * D + i; d += Math.abs(gs[k][at] - gs[k + 1][at]); n++; } } if (d / n > 7) other++; }
    if (other < Math.max(1, pairs * 0.4)) continue;
    return row ? made('blur', 0, A / D, 1, B / D) : made('blur', A / D, 0, B / D, 1);
  }
  return null;
};

export const surroundOf = (ds: ArrayLike<number>[]): Bars => {
  if (ds.length < 3) return { kind: 'none', top: 0, left: 0 };
  const plain = plainRound(ds); if (plain) return plain;
  const old = barsOf(ds.map((d) => greys(d, D, D))); // also finds black bars with words on them
  if (old.kind === 'color') {
    // Words may stand on the bars, but they are black, and the picture reaches them in most looks. A dark ground with things on it is no bar.
    const r = innerOf(old), row = old.top > 0, a = Math.round((row ? r.y0 : r.x0) * D), b = Math.round((row ? r.y1 : r.x1) * D), dark = (d: ArrayLike<number>, i: number) => { let n = 0; for (let k = 0; k < D; k++) { const p = (row ? i * D + k : k * D + i) * 4; if (d[p] < 26 && d[p + 1] < 26 && d[p + 2] < 26) n++; } return n / D; };
    const black = ds.every((d) => dark(d, a >> 1) > 0.6 && dark(d, (b + D) >> 1) > 0.6), meets = ds.filter((d) => Math.min(dark(d, a), dark(d, a + 1), dark(d, a + 2)) < 0.6 && Math.min(dark(d, b - 1), dark(d, b - 2), dark(d, b - 3)) < 0.6).length;
    return black && meets >= ds.length * 0.6 ? { ...old, color: '#000000' } : { kind: 'none', top: 0, left: 0 };
  }
  return softRound(ds) ?? { kind: 'none', top: 0, left: 0 };
};

/** A larger look, for finding the edges to a point. */
export interface Fine { d: ArrayLike<number>; w: number; h: number }
/** Moves the edges of the inner picture to where they are in larger looks. */
export const settled = (b: Bars, ds: Fine[]): Bars => {
  if (b.kind === 'none' || !ds.length) return b;
  const r = innerOf(b), c = b.color ? [1, 3, 5].map((k) => parseInt(b.color!.slice(k, k + 2), 16)) : null;
  const side = (key: 'x0' | 'y0' | 'x1' | 'y1') => {
    if (r[key] <= 0 || r[key] >= 1) return r[key];
    const row = key[0] === 'y', from = key[1] === '0', got: number[] = [];
    for (const { d, w, h } of ds) {
      const L = row ? h : w, M = row ? w : h, a = Math.round((row ? r.x0 : r.y0) * M) + 3, z = Math.round((row ? r.x1 : r.y1) * M) - 3, px = (i: number, k: number, q: number) => d[(row ? i * w + k : k * w + i) * 4 + q], mid = Math.round(r[key] * L), room = Math.ceil(L / D) + 2;
      let best = 0, at = -1;
      for (let i = Math.max(1, mid - room); i <= Math.min(L - 1, mid + room); i++) {
        // An edge lies between line i - 1 and line i.
        const out = from ? i - 1 : i, inn = from ? i : i - 1; let n = 0, m = 0;
        for (let k = a; k < z; k += 2) { m++; const far = (l: number) => (c ? Math.max(Math.abs(px(l, k, 0) - c[0]), Math.abs(px(l, k, 1) - c[1]), Math.abs(px(l, k, 2) - c[2])) : 0); if (c) { if (far(out) < 16 && far(inn) >= 16) n++; } else if (Math.abs(px(i, k, 1) - px(i - 1, k, 1)) > 5) n++; }
        if (n / Math.max(1, m) > best) { best = n / Math.max(1, m); at = i; }
      }
      if (at > 0 && best > 0.3) got.push(at / L);
    }
    return got.length >= ds.length * 0.4 ? median(got) : r[key];
  };
  const x0 = side('x0'), y0 = side('y0'), x1 = side('x1'), y1 = side('y1'); const out = made(b.kind, x0, y0, x1, y1, b.color); return b.kind === 'blur' ? { ...out, dim: dimOf(innerOf(out), ds), ...copyOf(innerOf(out), ds) } : out;
};
/** How bright the blurred copy round the picture is, compared with the same parts of the picture itself: 1, or darkened as our own is. */
const dimOf = (r: { x0: number; y0: number; x1: number; y1: number }, ds: Fine[]): number => {
  const got = ds.map(({ d, w, h }) => {
    const mean = (x0: number, y0: number, x1: number, y1: number) => { let s = 0, n = 0; for (let y = Math.ceil(y0 * h); y < Math.floor(y1 * h); y += 3) for (let x = Math.ceil(x0 * w); x < Math.floor(x1 * w); x += 3) { const i = (y * w + x) * 4; s += d[i] * 0.3 + d[i + 1] * 0.6 + d[i + 2] * 0.1; n++; } return n ? s / n : 0; };
    const kx = r.x1 - r.x0, ky = r.y1 - r.y0, row = r.y0 > 0.02; // the copy fills the screen, so its upper part is the upper part of the picture
    const out = row ? mean(0, 0.01, 1, r.y0 - 0.01) + mean(0, r.y1 + 0.01, 1, 0.99) : mean(0.01, 0, r.x0 - 0.01, 1) + mean(r.x1 + 0.01, 0, 0.99, 1), inn = row ? mean(0.2, r.y0 + 0.01, 0.8, r.y0 + r.y0 * ky) + mean(0.2, r.y1 - (1 - r.y1) * ky, 0.8, r.y1 - 0.01) : mean(r.x0 + 0.01, 0.2, r.x0 + r.x0 * kx, 0.8) + mean(r.x1 - (1 - r.x1) * kx, 0.2, r.x1 - 0.01, 0.8);
    return inn > 24 ? out / inn : 0;
  }).filter((v) => v > 0), v = median(got); return !got.length ? 0.72 : v > 0.87 ? 1 : v > 0.6 ? 0.72 : 0.5;
};
/**
 * How the blurred copy round the picture was made: how far it smears, how large it is and how bright. The picture is blurred and laid out in
 * each of those ways, and what comes closest to what is really there wins. Below 1 the copy shows more than the picture does: a photo that was cut
 * to shape only in front. Then only the part that both show is compared.
 */
const copyOf = (r: { x0: number; y0: number; x1: number; y1: number }, ds: Fine[]): { spread?: number; zoom?: number; dim?: number } => {
  ds = ds.filter((_, i) => i % 2 === 0 || ds.length < 6); const gw = 72, looks = ds.map(({ d, w, h }) => {
    const gh = Math.round((gw * h) / w), g = new Float32Array(gw * gh), n = new Float32Array(gw * gh);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, k = Math.floor((y * gh) / h) * gw + Math.floor((x * gw) / w); g[k] += d[i] * 0.3 + d[i + 1] * 0.6 + d[i + 2] * 0.1; n[k]++; }
    for (let k = 0; k < g.length; k++) g[k] /= n[k]; return { g, gh };
  });
  const tries: { spread: number; zoom: number; fit: number[]; gain: number[] }[] = [];
  for (const zoom of [0.5, 0.56, 0.62, 0.69, 0.76, 0.84, 0.92, 1, 1.1, 1.2, 1.35]) {
    const laid = looks.map(({ g, gh }) => {
      // The picture, cut to the shape of the screen and laid over all of it, on the coarse grid.
      const pw = (r.x1 - r.x0) * gw, ph = (r.y1 - r.y0) * gh, k = Math.max(gw / pw, gh / ph) * zoom, mx = ((r.x0 + r.x1) / 2) * gw, my = ((r.y0 + r.y1) / 2) * gh, lo = [r.x0 * gw + 1, r.y0 * gh + 1], hi = [r.x1 * gw - 2, r.y1 * gh - 2], o = new Float32Array(gw * gh), known = new Uint8Array(gw * gh);
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { known[y * gw + x] = Math.abs(x + 0.5 - gw / 2) / k < pw / 2 && Math.abs(y + 0.5 - gh / 2) / k < ph / 2 ? 1 : 0; const u = Math.min(hi[0], Math.max(lo[0], mx + (x + 0.5 - gw / 2) / k - 0.5)), v = Math.min(hi[1], Math.max(lo[1], my + (y + 0.5 - gh / 2) / k - 0.5)), a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b, i = b * gw + a; o[y * gw + x] = (g[i] * (1 - p) + g[i + 1] * p) * (1 - q) + (g[i + gw] * (1 - p) + g[i + gw + 1] * p) * q; }
      return { o, gh, known };
    });
    for (const spread of [0.01, 0.014, 0.0176, 0.024, 0.0312, 0.04, 0.05, 0.0667, 0.085]) {
      const s = spread * gw, R = Math.ceil(s * 2.5), ker = Array.from({ length: R + 1 }, (_, i) => Math.exp((-i * i) / (2 * s * s))), sum = ker.reduce((a, v, i) => a + (i ? 2 * v : v), 0), t = { spread, zoom, fit: [] as number[], gain: [] as number[] };
      laid.forEach(({ o, gh, known }, n) => {
        const a = new Float32Array(o.length), b = new Float32Array(o.length), in1 = (v: number, top: number) => Math.min(top, Math.max(0, v));
        for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let v = 0; for (let i = -R; i <= R; i++) v += ker[Math.abs(i)] * o[y * gw + in1(x + i, gw - 1)]; a[y * gw + x] = v / sum; }
        for (let y = 0; y < gh; y++) { if (y > r.y0 * gh + 1 && y < r.y1 * gh - 1 && r.x0 < 0.02) continue; for (let x = 0; x < gw; x++) { let v = 0; for (let i = -R; i <= R; i++) v += ker[Math.abs(i)] * a[in1(y + i, gh - 1) * gw + x]; b[y * gw + x] = v / sum; } }
        // Only what lies round the picture is compared. The copy may be darker, so the best one factor is taken out first.
        const g = looks[n].g, at: number[] = []; let ring = 0; for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) if (y < r.y0 * gh - 1.5 || y > r.y1 * gh + 0.5 || x < r.x0 * gw - 1.5 || x > r.x1 * gw + 0.5) { ring++; if (known[y * gw + x]) at.push(y * gw + x); }
        if (at.length < ring * 0.25) { t.fit.push(0); t.gain.push(0); return; }
        let ab = 0, bb = 0, m = 0; for (const i of at) { ab += g[i] * b[i]; bb += b[i] * b[i]; m += g[i] / at.length; } const gain = bb ? ab / bb : 1; let e = 0, all = 0; for (const i of at) { e += (g[i] - gain * b[i]) ** 2; all += (g[i] - m) ** 2; } t.fit.push(all > at.length * 9 ? 1 - e / all : 0); t.gain.push(gain);
      });
      tries.push(t);
    }
  }
  // For each strength every look may have a size of its own; the looks that some way explains well decide.
  const top = (n: number, ts: typeof tries) => ts.reduce((a, t) => (t.fit[n] > a.fit[n] ? t : a)), good = ds.flatMap((_, n) => (top(n, tries).fit[n] > 0.8 ? [n] : [])); if (!good.length) return {};
  const spreads = [...new Set(tries.map((t) => t.spread))].map((v) => { const own = tries.filter((t) => t.spread === v), won = good.map((n) => top(n, own)); return { spread: v, mark: good.reduce((a, n, i) => a + won[i].fit[n], 0), zoom: median(won.map((t) => t.zoom)), gain: median(good.map((n, i) => won[i].gain[n])) }; });
  const best = spreads.reduce((a, t) => (t.mark > a.mark ? t : a)), gain = best.gain;
  return { spread: best.spread, zoom: Math.max(1, best.zoom), dim: gain > 0.94 ? 1 : gain > 0.66 && gain < 0.78 ? 0.72 : Math.round(Math.max(0.2, gain) * 100) / 100 };
};
