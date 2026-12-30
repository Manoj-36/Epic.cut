/** Fourier transform of any length made of 2, 3, 4 and 5, in place. Stockham's order, so nothing has to be shuffled afterwards. */
export class Fft {
  private stages: { r: number; m: number; s: number; w: Float64Array }[] = [];
  private a: Float64Array; private b: Float64Array;
  constructor(public n: number) {
    this.a = new Float64Array(n); this.b = new Float64Array(n);
    let q = n, s = 1;
    for (const r of [4, 2, 3, 5]) while (q % r === 0 && q > 1) {
      const m = q / r, w = new Float64Array(m * (r - 1) * 2);
      for (let p = 0; p < m; p++) for (let j = 1; j < r; j++) { const t = (-2 * Math.PI * p * j) / q; w[(p * (r - 1) + j - 1) * 2] = Math.cos(t); w[(p * (r - 1) + j - 1) * 2 + 1] = Math.sin(t); }
      this.stages.push({ r, m, s, w }); q = m; s *= r;
    }
    if (q !== 1) throw new Error(`No transform of length ${n}`);
  }
  /** With re and im swapped it is the way back, times n. */
  run(re: Float64Array, im: Float64Array) {
    let xr = re, xi = im, yr = this.a, yi = this.b;
    for (const { r, m, s, w } of this.stages) {
      const step = s * m;
      for (let p = 0; p < m; p++) {
        const wo = p * (r - 1) * 2, i0 = s * p, o0 = s * r * p;
        if (r === 4) {
          const w1 = w[wo], v1 = w[wo + 1], w2 = w[wo + 2], v2 = w[wo + 3], w3 = w[wo + 4], v3 = w[wo + 5];
          for (let q = 0; q < s; q++) {
            const i = i0 + q, o = o0 + q, ar = xr[i], ai = xi[i], cr = xr[i + step], ci = xi[i + step], dr = xr[i + 2 * step], di = xi[i + 2 * step], er = xr[i + 3 * step], ei = xi[i + 3 * step];
            const pr = ar + dr, pi = ai + di, mr = ar - dr, mi = ai - di, qr = cr + er, qi = ci + ei, nr = ci - ei, ni = er - cr;
            yr[o] = pr + qr; yi[o] = pi + qi;
            let u = mr + nr, v = mi + ni; yr[o + s] = u * w1 - v * v1; yi[o + s] = u * v1 + v * w1;
            u = pr - qr; v = pi - qi; yr[o + 2 * s] = u * w2 - v * v2; yi[o + 2 * s] = u * v2 + v * w2;
            u = mr - nr; v = mi - ni; yr[o + 3 * s] = u * w3 - v * v3; yi[o + 3 * s] = u * v3 + v * w3;
          }
        } else if (r === 2) {
          const w1 = w[wo], v1 = w[wo + 1];
          for (let q = 0; q < s; q++) { const i = i0 + q, o = o0 + q, ar = xr[i], ai = xi[i], cr = xr[i + step], ci = xi[i + step], u = ar - cr, v = ai - ci; yr[o] = ar + cr; yi[o] = ai + ci; yr[o + s] = u * w1 - v * v1; yi[o + s] = u * v1 + v * w1; }
        } else if (r === 3) {
          const w1 = w[wo], v1 = w[wo + 1], w2 = w[wo + 2], v2 = w[wo + 3];
          for (let q = 0; q < s; q++) {
            const i = i0 + q, o = o0 + q, ar = xr[i], ai = xi[i], br = xr[i + step], bi = xi[i + step], cr = xr[i + 2 * step], ci = xi[i + 2 * step], pr = br + cr, pi = bi + ci, mr = (bi - ci) * S3, mi = (cr - br) * S3, hr = ar - 0.5 * pr, hi = ai - 0.5 * pi;
            yr[o] = ar + pr; yi[o] = ai + pi;
            let u = hr + mr, v = hi + mi; yr[o + s] = u * w1 - v * v1; yi[o + s] = u * v1 + v * w1;
            u = hr - mr; v = hi - mi; yr[o + 2 * s] = u * w2 - v * v2; yi[o + 2 * s] = u * v2 + v * w2;
          }
        } else {
          for (let q = 0; q < s; q++) {
            const i = i0 + q, o = o0 + q, ar = xr[i], ai = xi[i], br = xr[i + step], bi = xi[i + step], cr = xr[i + 2 * step], ci = xi[i + 2 * step], dr = xr[i + 3 * step], di = xi[i + 3 * step], er = xr[i + 4 * step], ei = xi[i + 4 * step];
            const pr = br + er, pi = bi + ei, qr = cr + dr, qi = ci + di, mr = br - er, mi = bi - ei, nr = cr - dr, ni = ci - di;
            const g1 = ar + C1 * pr + C2 * qr, h1 = ai + C1 * pi + C2 * qi, g2 = ar + C2 * pr + C1 * qr, h2 = ai + C2 * pi + C1 * qi, x1 = S1 * mi + S2 * ni, y1 = -S1 * mr - S2 * nr, x2 = S2 * mi - S1 * ni, y2 = -S2 * mr + S1 * nr;
            yr[o] = ar + pr + qr; yi[o] = ai + pi + qi;
            let u = g1 + x1, v = h1 + y1, c = w[wo], n = w[wo + 1]; yr[o + s] = u * c - v * n; yi[o + s] = u * n + v * c;
            u = g2 + x2; v = h2 + y2; c = w[wo + 2]; n = w[wo + 3]; yr[o + 2 * s] = u * c - v * n; yi[o + 2 * s] = u * n + v * c;
            u = g2 - x2; v = h2 - y2; c = w[wo + 4]; n = w[wo + 5]; yr[o + 3 * s] = u * c - v * n; yi[o + 3 * s] = u * n + v * c;
            u = g1 - x1; v = h1 - y1; c = w[wo + 6]; n = w[wo + 7]; yr[o + 4 * s] = u * c - v * n; yi[o + 4 * s] = u * n + v * c;
          }
        }
      }
      const tr = xr, ti = xi; xr = yr; xi = yi; yr = tr; yi = ti;
    }
    if (xr !== re) { re.set(xr); im.set(xi); }
  }
}
const S3 = Math.sin((2 * Math.PI) / 3), C1 = Math.cos((2 * Math.PI) / 5), C2 = Math.cos((4 * Math.PI) / 5), S1 = Math.sin((2 * Math.PI) / 5), S2 = Math.sin((4 * Math.PI) / 5);
