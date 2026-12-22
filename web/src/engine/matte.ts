// The outline of a cut-out object over time, small enough to live in a project: a square of 64 or 128 cells for each
// picture that was looked at, laid over the whole upright picture, 16 steps from outside to inside. As a file: "ECM1",
// side and count as 32-bit numbers, the times, then the squares, each as what changed since the last, packed with deflate.
export interface Matte { side: number; t: Float32Array; cells: Uint8Array } // cells: two to a byte, t.length squares

/** The model's scores (0 is the edge) as such steps. Steep, because inside a thing the model is often only a little sure and it must still be solid. */
export const cellsOf = (score: ArrayLike<number>): Uint8Array => { const out = new Uint8Array(score.length >> 1), q = (v: number) => Math.max(0, Math.min(15, Math.round((v / 3 + 0.5) * 15))); for (let i = 0; i < out.length; i++) out[i] = q(score[2 * i]) | (q(score[2 * i + 1]) << 4); return out; };
/** Fills small holes that the model was only a little unsure about: dark or shiny spots inside a thing. */
export const solid = (score: Float32Array, side: number): Float32Array => {
  const seen = new Uint8Array(score.length), todo: number[] = [];
  for (let s = 0; s < score.length; s++) {
    if (seen[s] || score[s] > 0) continue;
    const hole = [s]; let open = false, deep = 0; seen[s] = 1; todo.push(s);
    while (todo.length) { const i = todo.pop()!, x = i % side; if (!x || x === side - 1 || i < side || i >= score.length - side) open = true; if (score[i] < deep) deep = score[i]; for (const j of [x ? i - 1 : -1, x < side - 1 ? i + 1 : -1, i - side, i + side]) if (j >= 0 && j < score.length && !seen[j] && score[j] <= 0) { seen[j] = 1; todo.push(j); hole.push(j); } }
    if (!open && deep > -4 && hole.length < score.length * 0.01) for (const i of hole) score[i] = 1.5;
  }
  return score;
};
const through = async (b: Uint8Array<ArrayBuffer>, s: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer());

export const packMatte = async (m: Matte): Promise<Blob> => {
  const n = (m.side * m.side) >> 1, d = m.cells.slice(); for (let i = d.length - 1; i >= n; i--) d[i] ^= d[i - n];
  const head = new Uint8Array(12 + 4 * m.t.length), v = new DataView(head.buffer); head.set([69, 67, 77, 49]); v.setUint32(4, m.side, true); v.setUint32(8, m.t.length, true); m.t.forEach((t, i) => v.setFloat32(12 + 4 * i, t, true));
  return new Blob([head, await through(d, new CompressionStream('deflate'))], { type: 'application/octet-stream' });
};
export const readMatte = async (b: Blob): Promise<Matte> => {
  const a = new Uint8Array(await b.arrayBuffer()), v = new DataView(a.buffer), bad = () => new Error('This outline is damaged.'); if (a.length < 13 || String.fromCharCode(...a.subarray(0, 4)) !== 'ECM1') throw bad();
  const side = v.getUint32(4, true), k = v.getUint32(8, true), n = (side * side) >> 1; if (!side || side > 512 || !k || 12 + 4 * k > a.length) throw bad();
  const t = Float32Array.from({ length: k }, (_, i) => v.getFloat32(12 + 4 * i, true)), cells = await through(a.slice(12 + 4 * k), new DecompressionStream('deflate')); if (cells.length !== n * k) throw bad();
  for (let i = n; i < cells.length; i++) cells[i] ^= cells[i - n];
  return { side, t, cells };
};
/** The outline at a moment of the file, as a grey picture. Between two pictures that were looked at it goes evenly. */
export const matteAt = (m: Matte, s: number): { key: string; data: ImageData } => {
  let i = 0, hi = m.t.length - 1; while (i < hi) { const q = (i + hi + 1) >> 1; if (m.t[q] <= s + 1e-3) i = q; else hi = q - 1; }
  const j = Math.min(i + 1, m.t.length - 1), gap = m.t[j] - m.t[i], u = gap > 0 && gap < 0.5 ? Math.max(0, Math.min(1, Math.round(((s - m.t[i]) / gap) * 8) / 8)) : 0, n = (m.side * m.side) >> 1, d = new ImageData(m.side, m.side), p = new Uint32Array(d.data.buffer);
  for (let k = 0; k < n; k++) { const a = m.cells[i * n + k], b = m.cells[j * n + k]; for (let h = 0; h < 2; h++) { const x = h ? a >> 4 : a & 15, y = h ? b >> 4 : b & 15, g = Math.round((x + (y - x) * u) * 17); p[2 * k + h] = 0xff000000 | (g * 0x10101); } }
  return { key: `${i}/${u}`, data: d };
};
