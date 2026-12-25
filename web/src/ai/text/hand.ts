// What kind of letters a word is written in: light, regular or bold, with serifs or without, upright or leaning. A very small net (22,000 numbers)
// of our own, trained on words drawn with 1,200 files of about 110 open font families, blurred, eaten away and with ground left between the letters.
// It says so where laying single fonts over the letters does not, because it has seen many more fonts than the app holds. How it was made: tests/text/hand.
import { SCALE, WEIGHTS } from './hand.data.ts';

export interface Hand { heft: [number, number, number]; serif: number; lean: number }
const H = 28, W = 96, LAYERS: [number, number, number, number][] = [[1, 12, 5, 2], [12, 24, 3, 2], [24, 32, 3, 2], [32, 40, 3, 1]]; // from, to, window, step

let ready: Float32Array[] | null = null;
const weights = () => { if (ready) return ready; const s = atob(WEIGHTS), out: Float32Array[] = []; let at = 0; const take = (n: number) => { const o = new Float32Array(n), k = SCALE[out.length]; for (let i = 0; i < n; i++) { const v = s.charCodeAt(at++); o[i] = (v > 127 ? v - 256 : v) * k; } out.push(o); }; for (const [a, b, k] of LAYERS) { take(a * b * k * k); take(b); } take(80 * 6); take(6); return (ready = out); };

/** The letters' box as a picture of 28 rows, its middle 96 columns at most. */
export const small = (m: Float32Array, w: number, box: [number, number, number, number]): Float32Array => {
  const [x0, y0, x1, y1] = box, bw = x1 - x0, bh = y1 - y0, n = Math.max(2, Math.round((bw * H) / bh)), out = new Float32Array(H * W), from = Math.max(0, (n - W) >> 1), to = Math.max(0, (W - n) >> 1), sx = bw / n, sy = bh / H;
  for (let r = 0; r < H; r++) for (let c = 0; c < Math.min(n, W); c++) {
    const a = x0 + (c + from) * sx, b = a + Math.max(1, sx), p = y0 + r * sy, q = p + Math.max(1, sy); let v = 0, all = 0;
    for (let y = Math.floor(p); y < Math.min(y1, q); y++) { const ky = Math.min(y + 1, q) - Math.max(y, p); for (let x = Math.floor(a); x < Math.min(x1, b); x++) { const k = ky * (Math.min(x + 1, b) - Math.max(x, a)); v += m[y * w + x] * k; all += k; } }
    out[r * W + c + to] = all ? v / all : 0;
  }
  return out;
};
/** Six numbers for a small picture: three for the weight, then serifs and lean. */
export const run = (pic: Float32Array): number[] => {
  const ws = weights(); let x = pic, h = H, w = W;
  LAYERS.forEach(([a, b, k, st], l) => {
    const K = ws[l * 2], B = ws[l * 2 + 1], pad = k >> 1, nh = Math.floor((h + 2 * pad - k) / st) + 1, nw = Math.floor((w + 2 * pad - k) / st) + 1, y = new Float32Array(b * nh * nw), n = nh * nw;
    for (let o = 0; o < b; o++) {
      for (let i = 0; i < a; i++) for (let q = 0; q < k; q++) for (let p = 0; p < k; p++) { const g = K[((o * a + i) * k + q) * k + p], c0 = Math.max(0, Math.ceil((pad - p) / st)), c1 = Math.min(nw, Math.floor((w - 1 + pad - p) / st) + 1); for (let r = 0; r < nh; r++) { const v = r * st + q - pad; if (v < 0 || v >= h) continue; const from = (i * h + v) * w + p - pad, to = (o * nh + r) * nw; for (let c = c0; c < c1; c++) y[to + c] += g * x[from + c * st]; } }
      for (let i = o * n; i < (o + 1) * n; i++) y[i] = Math.max(0, y[i] + B[o]);
    }
    x = y; h = nh; w = nw;
  });
  const n = h * w, f = new Float32Array(80); for (let c = 0; c < 40; c++) { let s = 0, m = 0; for (let i = c * n; i < (c + 1) * n; i++) { s += x[i]; if (x[i] > m) m = x[i]; } f[c] = s / n; f[40 + c] = m; }
  return Array.from({ length: 6 }, (_, o) => { let v = ws[9][o]; for (let i = 0; i < 80; i++) v += ws[8][o * 80 + i] * f[i]; return v; });
};
export const handOf = (letters: Float32Array, w: number, box: [number, number, number, number]): Hand => {
  const o = run(small(letters, w, box)), top = Math.max(o[0], o[1], o[2]), e = o.slice(0, 3).map((v) => Math.exp(v - top)), all = e[0] + e[1] + e[2], p = (v: number) => 1 / (1 + Math.exp(-v)); return { heft: [e[0] / all, e[1] / all, e[2] / all], serif: p(o[3]), lean: p(o[4]) };
};
