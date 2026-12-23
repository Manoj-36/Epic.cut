// How a picture moved to another, for the places around an outline only. Small patches of the one are looked up in the
// other, first in small copies, then in larger ones. With it an outline is carried from a picture the model looked at to
// the ones beside it, so that it moves with the arm instead of fading from one place to the next.


export interface Grey { n: number; v: Float32Array } // a square grey picture, 0 to 255
export const greyOf = (d: Uint8ClampedArray, n: number): Grey => { const v = new Float32Array(n * n); for (let i = 0, j = 0; i < v.length; i++, j += 4) v[i] = d[j] * 0.3 + d[j + 1] * 0.55 + d[j + 2] * 0.15; return { n, v }; };
const half = (g: Grey): Grey => { const n = g.n >> 1, v = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = 2 * y * g.n + 2 * x; v[y * n + x] = (g.v[i] + g.v[i + 1] + g.v[i + g.n] + g.v[i + g.n + 1]) / 4; } return { n, v }; };
export const steps = (g: Grey): Grey[] => { const a = half(g), b = half(a); return [g, a, b]; };

const P = 8, S = 4; // side of a patch, and the way from one to the next
export interface Flow { n: number; x: Float32Array; y: Float32Array; off: Float32Array } // for each cell: where it was in the other picture, and how unlike it looks there
/** From picture `a` to picture `b`, wherever `where` is not 0 (a grid of a's size). `guess`: an answer that is nearly right already; it is only made finer. */
export const flow = (a: Grey[], b: Grey[], where: Uint8Array, guess?: Flow): Flow => {
  let px: Float32Array | null = null, py: Float32Array | null = null, pn = 0; const n0 = a[0].n;
  for (let l = guess ? 0 : a.length - 1; ; l--) {
    const A = a[l], B = b[l], n = A.n, k = n0 / n, m = Math.floor((n - P) / S) + 1, X = new Float32Array(n * n), Y = new Float32Array(n * n), W = new Float32Array(n * n), O = new Float32Array(n * n), T = new Float32Array(P * P), gx = new Float32Array(P * P), gy = new Float32Array(P * P);
    for (let r = 0; r < m; r++) for (let c = 0; c < m; c++) {
      const x0 = c * S, y0 = r * S; let on = false; for (let q = 0; q < 9 && !on; q++) { const i = Math.min(n0 - 1, Math.round((x0 + (q % 3) * (P / 2 - 0.5)) * k)), j = Math.min(n0 - 1, Math.round((y0 + ((q / 3) | 0) * (P / 2 - 0.5)) * k)); on = where[j * n0 + i] > 0; } if (!on) continue;
      let hxx = 2, hxy = 0, hyy = 2, mean = 0;
      for (let y = 0, i = 0; y < P; y++) for (let x = 0; x < P; x++, i++) { const X1 = x0 + x, Y1 = y0 + y, o = Y1 * n + X1; T[i] = A.v[o]; mean += T[i]; gx[i] = (A.v[X1 < n - 1 ? o + 1 : o] - A.v[X1 ? o - 1 : o]) / 2; gy[i] = (A.v[Y1 < n - 1 ? o + n : o] - A.v[Y1 ? o - n : o]) / 2; hxx += gx[i] * gx[i]; hxy += gx[i] * gy[i]; hyy += gy[i] * gy[i]; }
      mean /= P * P; const det = hxx * hyy - hxy * hxy; let u = 0, v = 0;
      if (px) { const i = Math.min(pn - 1, (x0 + P / 2) >> 1), j = Math.min(pn - 1, (y0 + P / 2) >> 1); u = px[j * pn + i] * 2; v = py![j * pn + i] * 2; } else if (guess) { const i = Math.min(n0 - 1, Math.round((y0 + P / 2) * k)) * n0 + Math.min(n0 - 1, Math.round((x0 + P / 2) * k)); u = guess.x[i] / k; v = guess.y[i] / k; }
      const u0 = u, v0 = v; let best = Infinity, bu = u, bv = v;
      for (let it = 0; it < 7; it++) {
        let sx = 0, sy = 0, e = 0, mb = 0; const fx = Math.floor(u), fy = Math.floor(v), ax = u - fx, ay = v - fy, d = D;
        for (let y = 0, i = 0; y < P; y++) { const y1 = Math.max(0, Math.min(n - 1, y0 + y + fy)) * n, y2 = Math.max(0, Math.min(n - 1, y0 + y + fy + 1)) * n; for (let x = 0; x < P; x++, i++) { const xa = Math.max(0, Math.min(n - 1, x0 + x + fx)), xb = Math.max(0, Math.min(n - 1, x0 + x + fx + 1)); d[i] = (B.v[y1 + xa] * (1 - ax) + B.v[y1 + xb] * ax) * (1 - ay) + (B.v[y2 + xa] * (1 - ax) + B.v[y2 + xb] * ax) * ay; mb += d[i]; } }
        mb = mb / (P * P) - mean; for (let i = 0; i < P * P; i++) { const q = d[i] - T[i] - mb; sx += q * gx[i]; sy += q * gy[i]; e += Math.abs(q); }
        e += Math.abs(mb) * P * P * 0.3; if (e < best) { best = e; bu = u; bv = v; } else if (it > 2) break;
        const du = (hyy * sx - hxy * sy) / det, dv = (hxx * sy - hxy * sx) / det; u -= du; v -= dv; if (du * du + dv * dv < 0.005 || Math.hypot(u - u0, v - v0) > P * 1.5) break;
      }
      const off = best / (P * P), w = 1 / (1 + off * off * 0.2);
      for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) { const o = (y0 + y) * n + x0 + x, like = w * (1 + 3 * (1 - Math.max(Math.abs(x - 3.5), Math.abs(y - 3.5)) / 4)); X[o] += bu * like; Y[o] += bv * like; O[o] += off * like; W[o] += like; }
    }
    for (let i = 0; i < X.length; i++) if (W[i]) { X[i] /= W[i]; Y[i] /= W[i]; O[i] /= W[i]; }
    if (!l) return { n, x: X, y: Y, off: O };
    px = X; py = Y; pn = n;
  }
};
const D = new Float32Array(P * P);
/** The way from one picture over a second one to a third: `f` from the first to the second, `g` on from there. */
export const joined = (f: Flow, g: Flow): Flow => {
  const { n } = f, x = new Float32Array(n * n), y = new Float32Array(n * n), off = new Float32Array(n * n);
  for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) { const o = Math.max(0, Math.min(n - 1, Math.round(j + f.y[i]))) * n + Math.max(0, Math.min(n - 1, Math.round(k + f.x[i]))); x[i] = f.x[i] + g.x[o]; y[i] = f.y[i] + g.y[o]; off[i] = Math.max(f.off[i], g.off[o]); }
  return { n, x, y, off };
};
/** An outline of the other picture, brought over along the flow. All three lie over the same part of the picture. */
export const carry = (g: Float32Array, f: Flow): Float32Array => {
  const n = f.n, out = new Float32Array(n * n);
  for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) { const x = Math.max(0, Math.min(n - 1.001, k + f.x[i])), y = Math.max(0, Math.min(n - 1.001, j + f.y[i])), a = Math.floor(x), b = Math.floor(y), u = x - a, w = y - b, o = b * n + a; out[i] = (g[o] * (1 - u) + g[o + 1] * u) * (1 - w) + (g[o + n] * (1 - u) + g[o + n + 1] * u) * w; }
  return out;
};
/** The cells in or near the edges of some outlines, where a flow is worth finding. */
export const around = (gs: Float32Array[], n: number, reach: number): Uint8Array => {
  const c = Math.ceil(n / reach), hit = new Uint8Array(c * c), out = new Uint8Array(n * n);
  for (const g of gs) for (let y = 0; y < c; y++) for (let x = 0; x < c; x++) { if (hit[y * c + x]) continue; let lo = 1, hi = 0; for (let j = y * reach; j < Math.min(n, (y + 1) * reach + 1); j++) for (let i = x * reach; i < Math.min(n, (x + 1) * reach + 1); i++) { const v = g[j * n + i]; if (v < lo) lo = v; if (v > hi) hi = v; } if (lo < 0.6 && hi > 0.4) hit[y * c + x] = 1; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = (x / reach) | 0, Y = (y / reach) | 0; let on = 0; for (let j = Math.max(0, Y - 1); j <= Math.min(c - 1, Y + 1) && !on; j++) for (let i = Math.max(0, X - 1); i <= Math.min(c - 1, X + 1); i++) if (hit[j * c + i]) { on = 1; break; } out[y * n + x] = on; }
  return out;
};
