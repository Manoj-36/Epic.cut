// Finds what stands out in a picture, for boxes that sit on details: patches brighter than what lies round them.
// Works on a very small copy, 64 cells on its longer side, so that it costs next to nothing.

const MOST = 12;
/** Up to 12 boxes in shares of the picture (left, top, right, bottom), largest first, the rest 0. `d`: four bytes a cell, top row first. */
export const detailsOf = (d: Uint8Array, w: number, h: number): Float32Array => {
  const n = w * h, l = new Float32Array(n), out = new Float32Array(MOST * 4), sum = new Float64Array((w + 1) * (h + 1)), R = Math.round(Math.max(w, h) * 0.17);
  for (let i = 0; i < n; i++) l[i] = (Math.max(d[4 * i], d[4 * i + 1], d[4 * i + 2]) * 0.5 + (0.2126 * d[4 * i] + 0.7152 * d[4 * i + 1] + 0.0722 * d[4 * i + 2]) * 0.5) / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) sum[(y + 1) * (w + 1) + x + 1] = l[y * w + x] + sum[y * (w + 1) + x + 1] + sum[(y + 1) * (w + 1) + x] - sum[y * (w + 1) + x];
  let m = 0, v = 0; const e = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R + 1), y0 = Math.max(0, y - R), y1 = Math.min(h, y + R + 1), a = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0)), q = l[y * w + x] - a; e[y * w + x] = q; m += q; v += q * q; }
  const low = Math.max(0.055, m / n + 1.15 * Math.sqrt(Math.max(0, v / n - (m / n) ** 2))), seen = new Uint8Array(n), todo: number[] = [], all: { s: number; b: number[] }[] = [];
  for (let i = 0; i < n; i++) {
    if (seen[i] || e[i] < low) continue; let x0 = w, x1 = 0, y0 = h, y1 = 0, s = 0, c = 0; seen[i] = 1; todo.push(i); const edge = [0, 0, 0, 0], cells: number[] = [];
    while (todo.length) { const j = todo.pop()!, x = j % w, y = (j - x) / w; cells.push(j); s += e[j]; c++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (const [k, ok] of [[j - 1, x > 0], [j + 1, x < w - 1], [j - w, y > 0], [j + w, y < h - 1]] as [number, boolean][]) if (ok && !seen[k] && e[k] >= low) { seen[k] = 1; todo.push(k); } }
    if (c < 2 || (x1 - x0 + 1) * (y1 - y0 + 1) > n * 0.45) continue;
    // How strongly the outermost cells show moves the side by parts of a cell, so that a box glides instead of jumping.
    for (const j of cells) { const x = j % w, y = (j - x) / w, u = Math.min(1, (e[j] - low) / low); if (x === x0) edge[0] = Math.max(edge[0], u); if (y === y0) edge[1] = Math.max(edge[1], u); if (x === x1) edge[2] = Math.max(edge[2], u); if (y === y1) edge[3] = Math.max(edge[3], u); }
    all.push({ s, b: [(x0 + 0.7 - edge[0]) / w, (y0 + 0.7 - edge[1]) / h, (x1 + 0.3 + edge[2]) / w, (y1 + 0.3 + edge[3]) / h] });
  }
  all.sort((a, b) => b.s - a.s).slice(0, MOST).forEach((q, i) => out.set(q.b.map((x) => Math.max(0, Math.min(1, x))), i * 4)); return out;
};

/** The same with one wide box round where the details gather, 0.8 of the picture's height across (less on an upright one). It takes the place of the weakest when all are in use. `asp`: width by height. */
export const withWide = (d: Float32Array, asp: number): Float32Array => {
  const out = d.slice(); let n = 0, m = 0, x = 0, y = 0, q = 0; for (let i = 0; i < MOST && d[i * 4 + 2] > d[i * 4]; i++) { const cx = (d[i * 4] + d[i * 4 + 2]) / 2, cy = (d[i * 4 + 1] + d[i * 4 + 3]) / 2, a = 0.02 + (d[i * 4 + 2] - d[i * 4]) * (d[i * 4 + 3] - d[i * 4 + 1]); n++; m += a; x += a * cx; y += a * cy; q += a * cy * cy; }
  if (n < 2) return out; x /= m; y /= m; const w = Math.min(0.9, 0.8 / asp) / 2, h = Math.min(0.13, Math.max(0.08, 0.9 * Math.sqrt(Math.max(0, q / m - y * y)))); x = Math.max(w + 0.02, Math.min(0.98 - w, x)); y = Math.max(h + 0.04, Math.min(0.98 - h, y));
  out.set([x - w, y - h, x + w, y + h], 4 * Math.min(n, MOST - 1)); return out;
};

/** The six strongest details that can be joined, in pairs: each with the one that lies nearest to 0.28 of the picture's height from it, less on an upright one. `asp`: width by height. */
export const pairsOf = (d: Float32Array, asp: number): Float32Array => {
  const out = new Float32Array(d.length), left = Array.from({ length: d.length / 4 }, (_, i) => [...d.subarray(i * 4, i * 4 + 4)]).filter((b) => b[2] > b[0]), off = (a: number[], b: number[]) => Math.hypot(((a[0] + a[2] - b[0] - b[2]) / 2) * asp, (a[1] + a[3] - b[1] - b[3]) / 2), z = Math.min(1, asp * 1.3); let n = 0;
  while (left.length > 1 && n < 6) { const a = left.shift()!, k = left.map((b) => Math.abs(off(a, b) - 0.28 * z)), j = k.indexOf(Math.min(...k)); if (k[j] > 0.075 * z) continue; out.set(a, 4 * n++); out.set(left.splice(j, 1)[0], 4 * n++); }
  return out;
};
