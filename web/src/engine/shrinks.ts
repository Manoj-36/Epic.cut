// Whether a canvas that lies on the graphics chip averages when a picture is drawn on it many times smaller. Chrome and Edge
// 159 only take a point here and there then, whatever smoothing was asked for: gravel, leaves and hair flicker in the small
// copies, cuts drown in that, and thin lines break into dashes. A canvas in ordinary memory averages in every browser.
let fine: boolean | null = null;
const averages = (): boolean => {
  if (fine !== null) return fine;
  try {
    const W = 384, S = 48, big = new OffscreenCanvas(W, W).getContext('2d', { alpha: false, willReadFrequently: true })!, d = big.createImageData(W, W), p = new Uint32Array(d.data.buffer); let n = 1;
    for (let y = 0; y < W; y += 3) for (let x = 0; x < W; x += 3) { n = (n * 16807) % 2147483647; const v = n & 255, c = 0xff000000 | (v << 16) | (v << 8) | v; for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) p[(y + b) * W + x + a] = c; }
    big.putImageData(d, 0, 0); const x = new OffscreenCanvas(S, S).getContext('2d', { alpha: false })!; x.imageSmoothingQuality = 'medium'; x.drawImage(big.canvas, 0, 0, S, S);
    const q = x.getImageData(0, 0, S, S).data; let a = 0, b = 0; for (let i = 0; i < q.length; i += 4) { a += q[i]; b += q[i] * q[i]; } a /= S * S;
    fine = Math.sqrt(Math.max(0, b / S / S - a * a)) < 45; // the pattern has a spread of 74, its true small copy one of about 25
  } catch { fine = true; }
  return fine;
};
/** Settings for a flat canvas that takes pictures many times larger than itself. */
export const shrinks = (often = false): CanvasRenderingContext2DSettings => ({ alpha: false, willReadFrequently: often || !averages() });
