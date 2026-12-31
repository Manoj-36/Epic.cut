// Follows 33 points on one body, with an optional person mask.
import { crop, uncrop, sigmoid, brighten, LiveSmoother } from './track-common.js';
export const BODY = ['nose', 'left_eye_inner', 'left_eye', 'left_eye_outer', 'right_eye_inner', 'right_eye', 'right_eye_outer', 'left_ear', 'right_ear', 'mouth_left', 'mouth_right', 'left_shoulder', 'right_shoulder', 'left_elbow', 'right_elbow', 'left_wrist', 'right_wrist', 'left_pinky', 'right_pinky', 'left_index', 'right_index', 'left_thumb', 'right_thumb', 'left_hip', 'right_hip', 'left_knee', 'right_knee', 'left_ankle', 'right_ankle', 'left_heel', 'right_heel', 'left_foot_index', 'right_foot_index'];
const A = []; for (const [g, k] of [[28, 2], [14, 2], [7, 6]]) for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) for (let i = 0; i < k; i++) A.push([(x + 0.5) / g, (y + 0.5) / g]);
export class BodyTracker {
  static async create(ort, load, sessionOptions = {}) {
    const t = new BodyTracker(); t.ort = ort; t.det = await ort.InferenceSession.create(await load('body-finder.onnx'), sessionOptions); t.net = await ort.InferenceSession.create(await load('body-points.onnx'), sessionOptions); t.reset(); return t;
  }
  reset() { this.roi = this.last = null; this.s = new LiveSmoother({ minCutoff: 1.5, beta: 60 }); }
  /** Bodies in the whole frame, or from near in the square around `at` ({ cx, cy, size }), best first: [{ score, roi }] */
  async find(f, { min = 0.5, at } = {}) {
    const S = 224, m = at?.size ?? Math.max(f.width, f.height), mx = at?.cx ?? f.width / 2, my = at?.cy ?? f.height / 2, a = brighten(crop(f, mx, my, m, 0, S, new Float32Array(3 * S * S), { chw: this.det.chw ?? true }));
    for (let i = 0; i < a.length; i++) a[i] = a[i] * 2 - 1;
    const o = await this.det.run({ [this.det.inputNames[0]]: new this.ort.Tensor('float32', a, [1, 3, S, S]) }), v = Object.values(o), c = v.find(x => x.data.length === 2254).data, r = v.find(x => x.data.length === 2254 * 12).data, out = [];
    const X = x => x * m + mx - m / 2, Y = y => y * m + my - m / 2;
    for (let i = 0; i < 2254; i++) { const score = sigmoid(c[i]); if (score < min) continue; const p = j => [X(r[12 * i + j] / S + A[i][0]), Y(r[12 * i + j + 1] / S + A[i][1])]; out.push({ score, roi: BodyTracker.roi(p(4), p(6)) }); }
    out.sort((p, q) => q.score - p.score); const k = []; for (const d of out) if (k.every(e => Math.hypot(e.roi.cx - d.roi.cx, e.roi.cy - d.roi.cy) > 0.25 * Math.min(e.roi.size, d.roi.size))) k.push(d); return k;
  }
  static roi(c, e) { const dx = e[0] - c[0], dy = e[1] - c[1]; return { cx: c[0], cy: c[1], size: 2.5 * Math.hypot(dx, dy), angle: Math.PI / 2 - Math.atan2(-dy, dx) }; }
  /** Start on a chosen person: a box [x0, y0, x1, y1] around the whole body, upright. */
  start(box) { this.reset(); this.roi = { cx: (box[0] + box[2]) / 2, cy: (box[1] + box[3]) / 2, size: 1.25 * Math.max(box[2] - box[0], box[3] - box[1]), angle: 0 }; }
  #pick(l) {                                                          // after a loss, look for a body near the last place, so that it does not jump to someone else
    const a = this.last; if (!a) return l[0]; this.away = (this.away || 0) + 1; const far = d => Math.hypot(d.roi.cx - a.cx, d.roi.cy - a.cy) / a.size + Math.abs(Math.log(d.roi.size / a.size)) / 3; const b = l.sort((p, q) => far(p) - far(q))[0];
    return b && far(b) < 0.4 + this.away / 60 ? b : undefined;
  }
  /** Next frame. Returns null when nobody is there, else { score, points (x, y, z times 33), seen (0..1 each), size, mask?, roi } */
  async next(f, { dt = 1 / 30, smooth = 'live', mask = false } = {}) {
    for (let tries = 0; tries < 2; tries++) {
      if (!this.roi) { const d = this.#pick(await this.find(f, { min: this.last ? 0.35 : 0.5 })); if (!d) return null; this.roi = d.roi; tries = 1; }
      const S = 256, r = this.roi, a = brighten(crop(f, r.cx, r.cy, r.size, r.angle, S, new Float32Array(3 * S * S))), o = await this.net.run({ [this.net.inputNames[0]]: new this.ort.Tensor('float32', a, [1, S, S, 3]) }), v = Object.values(o);
      const score = v.find(x => x.data.length === 1).data[0], l = v.find(x => x.data.length === 195).data; if (score < 0.5) { this.roi = null; this.s.reset(); continue; }
      const p = new Float32Array(99), seen = new Float32Array(33), z = r.size / S; for (let i = 0; i < 33; i++) { const [x, y] = uncrop(l[5 * i], l[5 * i + 1], r, S); p[3 * i] = x; p[3 * i + 1] = y; p[3 * i + 2] = l[5 * i + 2] * z; seen[i] = Math.min(sigmoid(l[5 * i + 3]), sigmoid(l[5 * i + 4])); }
      this.last = r; this.away = 0; this.roi = BodyTracker.roi(uncrop(l[165], l[166], r, S), uncrop(l[170], l[171], r, S)); const size = this.roi.size / 2.5;
      return { score, points: smooth ? this.s.next(p, size, dt) : p, seen, size, roi: r, ...(mask ? { mask: Float32Array.from(v.find(x => x.data.length === S * S).data, sigmoid) } : {}) };
    }
    return null;
  }
}
