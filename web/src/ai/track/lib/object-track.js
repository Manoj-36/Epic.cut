// Follows a box around anything. Very light: made for weak phones and for pinning text or stickers to an object.
import { crop, iou, LiveSmoother } from './track-common.js';
const N = { chw: true, mean: [0.485, 0.456, 0.406], std: [0.229, 0.224, 0.225], pad: 114 };
const H = Float32Array.from({ length: 256 }, (_, i) => { const h = k => 0.5 * (1 - Math.cos(2 * Math.PI * (k + 1) / 17)); return h(i % 16) * h((i / 16) | 0); });
export class ObjectTracker {
  static async create(ort, load, sessionOptions = {}) { const t = new ObjectTracker(); t.ort = ort; t.net = await ort.InferenceSession.create(await load('object-box.onnx'), sessionOptions); return t; }
  /** box: [x0, y0, x1, y1] in frame pixels */
  start(f, box) {
    this.b = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2, box[2] - box[0], box[3] - box[1]]; const s = Math.ceil(Math.sqrt(this.b[2] * this.b[3]) * 2);
    this.t = new this.ort.Tensor('float32', crop(f, this.b[0], this.b[1], s, 0, 128, new Float32Array(3 * 128 * 128), N), [1, 3, 128, 128]); this.s = new LiveSmoother({ minCutoff: 2, beta: 40 });
  }
  /** Returns { box, score, lost }. When lost, the box stays where it was last seen and the search goes on. */
  async next(f, { dt = 1 / 30, smooth = 'live', min = 0.25 } = {}) {
    const [cx, cy, w, h] = this.b, s = Math.ceil(Math.sqrt(w * h) * 4), a = crop(f, cx, cy, s, 0, 256, new Float32Array(3 * 65536), N);
    const o = await this.net.run({ template: this.t, search: new this.ort.Tensor('float32', a, [1, 3, 256, 256]) }), c = o.output1.data, z = o.output2.data, d = o.output3.data; let m = 0, v = -1;
    for (let i = 0; i < 256; i++) if (c[i] * H[i] > v) { v = c[i] * H[i]; m = i; }
    const score = c[m], lost = score < min; if (!lost) this.b = [cx - s / 2 + (m % 16 + d[m]) / 16 * s, cy - s / 2 + (((m / 16) | 0) + d[256 + m]) / 16 * s, Math.max(8, z[m] * s), Math.max(8, z[256 + m] * s)];
    const p = smooth && !lost ? this.s.next(this.b, Math.sqrt(this.b[2] * this.b[3]), dt) : this.b; return { box: [p[0] - p[2] / 2, p[1] - p[3] / 2, p[0] + p[2] / 2, p[1] + p[3] / 2], score, lost };
  }
}
/** Joins a track made forwards from one marked frame with one made backwards from the next marked frame. Each side counts most near its own mark, and a lost side counts little. agree (0..1) shows how well the two match: below about 0.4, ask for one more mark there. */
export function joinTracks(forward, backward) {
  const n = forward.length; return forward.map((a, i) => { const b = backward[i], t = n > 1 ? i / (n - 1) : 0, w = (r, k) => (r.lost ? 0.02 : r.score) * k * k + 1e-6, p = w(a, 1 - t), q = w(b, t), s = q / (p + q); return { box: a.box.map((v, k) => v + (b.box[k] - v) * s), score: Math.max(a.score, b.score), lost: a.lost && b.lost, agree: iou(a.box, b.box) }; });
}
