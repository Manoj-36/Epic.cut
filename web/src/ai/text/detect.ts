// Finds lines of writing in one frame with PP-OCRv4's small text detector (Apache-2.0, runs on the device),
// whatever the script, colour or background.
import type { InferenceSession, Tensor } from 'onnxruntime-web';
import { type Box, type Frame, shapesOf } from './pixels.ts';

export interface Line extends Box { score: number; rough?: boolean } // rough: seen on a small copy of the frame
type Ort = { InferenceSession: typeof InferenceSession; Tensor: typeof Tensor };
const MEAN = [0.485, 0.456, 0.406], SD = [0.229, 0.224, 0.225];

export class Detector {
  private constructor(private ort: Ort, private net: InferenceSession) {}
  static async open(ort: Ort, file: ArrayBuffer) { return new Detector(ort, await ort.InferenceSession.create(file, { graphOptimizationLevel: 'all' })); }

  /** Boxes in pixels of the frame. `side` is the width the frame is looked at; only the rows from `y0` to `y1` are searched. */
  async find(f: Frame, side: number = f.w, y0 = 0, y1 = f.h): Promise<Line[]> {
    const k = side / f.w, fh = y1 - y0, W = Math.round(side / 32) * 32, H = Math.max(32, Math.round((fh * k) / 32) * 32), n = W * H, x = new Float32Array(n * 3);
    for (let j = 0, i = 0; j < H; j++) {
      const sy = Math.min(f.h - 1, (y0 + ((j + 0.5) * fh) / H) | 0), sy2 = Math.min(f.h - 1, sy + 1);
      for (let q = 0; q < W; q++, i++) {
        const sx = Math.min(f.w - 1, ((q + 0.5) * f.w) / W | 0), c = (sy >> 1) * f.uw + (sx >> 1);
        const y = W < f.w * 0.8 ? (f.y[sy * f.w + sx] + f.y[sy2 * f.w + Math.min(f.w - 1, sx + 1)]) / 2 : f.y[sy * f.w + sx], u = f.u[c] - 128, v = f.v[c] - 128;
        x[i] = ((y + 1.772 * u) / 255 - MEAN[0]) / SD[0]; x[n + i] = ((y - 0.344 * u - 0.714 * v) / 255 - MEAN[1]) / SD[1]; x[2 * n + i] = ((y + 1.402 * v) / 255 - MEAN[2]) / SD[2];
      }
    }
    const r = await this.net.run({ [this.net.inputNames[0]]: new this.ort.Tensor('float32', x, [1, 3, H, W]) });
    const o = r[this.net.outputNames[0]], p = o.data as Float32Array, m = new Uint8Array(n);
    for (let i = 0; i < n; i++) m[i] = p[i] > 0.3 ? 1 : 0;
    const { shapes, label } = shapesOf(m, W, H), out: Line[] = [];
    for (const s of shapes) {
      if (s.n < 12) continue;
      let sum = 0, sx = 0, sy = 0; const pts: [number, number][] = [];
      for (let y = s.y0; y < s.y1; y++) { let a = -1, b = -1; for (let q = s.x0; q < s.x1; q++) { const i = y * W + q; if (label[i] === s.id) { sum += p[i]; sx += q; sy += y; if (a < 0) a = q; b = q; } } if (a >= 0) pts.push([a, y], [b + 1, y], [a, y + 1], [b + 1, y + 1]); }
      const score = sum / s.n;
      if (score < 0.5) continue;
      // Cut off where the searched part begins or ends: half a line is worse than none.
      if ((s.y0 === 0 && y0 > 0) || (s.y1 === H && y1 < f.h)) continue;
      const b = tight(pts);
      if (Math.min(b.w, b.h) < 2) continue;
      // The net marks the core of a line; the letters reach further out by a known share.
      const grow = (0.8 * b.w * b.h) / (b.w + b.h);
      out.push({ cx: (b.cx * f.w) / W, cy: y0 + (b.cy * fh) / H, w: ((b.w + grow * 2) * f.w) / W, h: ((b.h + grow * 2) * fh) / H, a: b.a, score });
    }
    void o.dispose?.();
    return out;
  }
  close() { void this.net.release(); }
}

/** Smallest box around points, long side along the writing. */
const tight = (pts: [number, number][]): Box => {
  let best: Box = { cx: 0, cy: 0, w: 1e9, h: 1e9, a: 0 }, area = Infinity;
  for (let g = -45; g < 45; g += 1.5) {
    const a = (g * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of pts) { const u = x * c + y * s, v = -x * s + y * c; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
    const w = x1 - x0, h = y1 - y0, q = w * h * (g ? 1.12 : 1); // upright unless clearly turned
    if (q < area) { area = q; const u = (x0 + x1) / 2, v = (y0 + y1) / 2; best = { cx: u * c - v * s, cy: u * s + v * c, w, h, a }; }
  }
  return best;
};
