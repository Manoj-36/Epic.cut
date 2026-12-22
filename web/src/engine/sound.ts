// Shared by the page and the engine, so it must not pull in anything big.
/** Brings mono, stereo and surround sound down to left and right. */
const SURROUND: Record<number, [number[], number[]]> = {
  // left, right, then centre, low, and the back or side pairs, in the order browsers use
  3: [[1, 0, 0.707], [0, 1, 0.707]], 4: [[1, 0, 0.707, 0], [0, 1, 0, 0.707]],
  5: [[1, 0, 0.707, 0.707, 0], [0, 1, 0.707, 0, 0.707]], 6: [[1, 0, 0.707, 0, 0.707, 0], [0, 1, 0.707, 0, 0, 0.707]],
  7: [[1, 0, 0.707, 0, 0.5, 0.707, 0], [0, 1, 0.707, 0, 0.5, 0, 0.707]], 8: [[1, 0, 0.707, 0, 0.707, 0, 0.707, 0], [0, 1, 0.707, 0, 0, 0.707, 0, 0.707]],
};
export const stereo = (n: number, frames: number, get: (ch: number, into: Float32Array<ArrayBuffer>) => void): [Float32Array, Float32Array] => {
  const l = new Float32Array(frames); get(0, l);
  if (n === 1) return [l, l];
  const r = new Float32Array(frames); get(1, r);
  const mix = SURROUND[n];
  if (!mix) return [l, r];
  const c = new Float32Array(frames), sum = Math.max(mix[0].reduce((a, b) => a + b), mix[1].reduce((a, b) => a + b)), g = Math.max(0.5, 1 / Math.sqrt(sum));
  for (let ch = 2; ch < n; ch++) { const a = mix[0][ch], b = mix[1][ch]; if (!a && !b) continue; get(ch, c); for (let i = 0; i < frames; i++) { l[i] += c[i] * a; r[i] += c[i] * b; } }
  for (let i = 0; i < frames; i++) { l[i] *= g; r[i] *= g; }
  return [l, r];
};
