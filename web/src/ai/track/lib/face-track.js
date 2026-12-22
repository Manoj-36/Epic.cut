// Finds faces and follows 478 points on each, eyes and irises included. Positions only: it cannot tell who someone is.
import { crop, uncrop, iou, nms, sigmoid, brighten, LiveSmoother } from './track-common.js';
/** Point numbers for common stickers and effects ("left" and "right" are the person's own). */
export const FACE = {
  rightEye: [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7], leftEye: [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249],
  rightIris: [468, 469, 470, 471, 472], leftIris: [473, 474, 475, 476, 477],
  rightBrow: [70, 63, 105, 66, 107, 55, 65, 52, 53, 46], leftBrow: [300, 293, 334, 296, 336, 285, 295, 282, 283, 276],
  lipsOuter: [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146], lipsInner: [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95],
  outline: [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109],
  noseTip: 1, forehead: 10, chin: 152,
};
export class FaceTracker {
  static async create(ort, load, sessionOptions = {}) {
    const t = new FaceTracker(); t.ort = ort; t.det = await ort.InferenceSession.create(await load('face-finder.onnx'), sessionOptions); t.mesh = await ort.InferenceSession.create(await load('face-points.onnx'), sessionOptions);
    t.reset(); return t;
  }
  reset() { this.faces = []; this.gone = []; this.n = 0; this.nextId = 1; }
  /** Call this where the video cuts to another shot, so that no number carries over. */
  cut() { this.faces = []; this.gone = []; this.n = 0; }
  /** Finds faces in the whole frame. side is a multiple of 32: 320 is quick, 640 finds small faces too. */
  async find(f, { side = 320, min = 0.6 } = {}) {
    const m = Math.max(f.width, f.height), a = brighten(crop(f, m / 2, m / 2, m, 0, side, new Float32Array(3 * side * side), { chw: true, bgr: true, scale: 1 }), 255), k = m / side;
    const o = await this.det.run({ input: new this.ort.Tensor('float32', a, [1, 3, side, side]) }), out = [];
    for (const s of [8, 16, 32]) { const c = o['cls_' + s].data, b = o['obj_' + s].data, x = o['bbox_' + s].data, p = o['kps_' + s].data, w = side / s;
      for (let i = 0; i < c.length; i++) { const score = Math.sqrt(Math.max(0, c[i]) * Math.max(0, b[i])); if (score < min) continue; const gx = i % w, gy = (i / w) | 0;
        const cx = (gx + x[4 * i]) * s * k, cy = (gy + x[4 * i + 1]) * s * k, bw = Math.exp(x[4 * i + 2]) * s * k, bh = Math.exp(x[4 * i + 3]) * s * k, pts = [];
        for (let j = 0; j < 5; j++) pts.push([(p[10 * i + 2 * j] + gx) * s * k, (p[10 * i + 2 * j + 1] + gy) * s * k]);
        out.push({ score, box: [cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2], pts }); } }
    return nms(out);
  }
  async #points(f, r) {
    const S = 256, a = brighten(crop(f, r.cx, r.cy, r.size, r.angle, S, new Float32Array(3 * S * S))), o = await this.mesh.run({ [this.mesh.inputNames[0]]: new this.ort.Tensor('float32', a, [1, S, S, 3]) });
    const N = this.mesh.outputNames, l = o[N[0]].data, p = new Float32Array(478 * 3), z = r.size / S;
    for (let i = 0; i < 478; i++) { const [x, y] = uncrop(l[3 * i], l[3 * i + 1], r, S); p[3 * i] = x; p[3 * i + 1] = y; p[3 * i + 2] = l[3 * i + 2] * z; }
    return { score: sigmoid(o[N[1]].data[0]), points: p };
  }
  static roi(p) {                                                     // next cut-out, from the points just found
    const ang = Math.atan2(p[3 * 263 + 1] - p[3 * 33 + 1], p[3 * 263] - p[3 * 33]), c = Math.cos(ang), s = Math.sin(ang); let a = 1e9, b = 1e9, d = -1e9, e = -1e9;
    for (let i = 0; i < 468; i++) { const x = p[3 * i] * c + p[3 * i + 1] * s, y = -p[3 * i] * s + p[3 * i + 1] * c; if (x < a) a = x; if (x > d) d = x; if (y < b) b = y; if (y > e) e = y; }
    const mx = (a + d) / 2, my = (b + e) / 2; return { cx: mx * c - my * s, cy: mx * s + my * c, size: Math.max(d - a, e - b) * 1.5, angle: ang };
  }
  static fromBox(d, k = 1.2) { const [r, l] = d.pts, [x0, y0, x1, y1] = d.box; return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, size: Math.max(x1 - x0, y1 - y0) * k, angle: Math.atan2(l[1] - r[1], l[0] - r[0]) }; }
  /**
   * Follow faces into the next frame. Returns [{ id, score, points (x, y, z times 478, frame pixels), size, angle, box }].
   * In a full side view the 478 points can fail while the face is still found: points is then null and `simple` holds
   * [right eye, left eye, nose, right mouth corner, left mouth corner], enough to keep a sticker in place.
   * smooth: 'live' steadies as it goes; use false when you will call smoothTrack on the finished clip.
   */
  async next(f, { maxFaces = 4, every = 12, side = 320, dt = 1 / 30, smooth = 'live' } = {}) {
    const keep = []; let seen = null; const look = async () => seen ??= await this.find(f, { side });
    for (const t of this.faces) {
      let r = t.coarse ? { score: 0 } : await this.#points(f, t.roi);
      if (r.score <= 0.5) { const d = (await look()).find(d => iou(d.box, t.box) > 0.3); if (!d) continue; r = await this.#fromDetection(f, d); if (!r) { keep.push(this.#coarse(t, d)); continue; } }
      keep.push(this.#update(t, r, dt, smooth));
    }
    const had = this.faces; this.faces = []; for (const t of keep) if (this.faces.every(o => iou(o.box, t.box) < 0.5)) this.faces.push(t);     // two trackers on one face: keep the older
    this.gone = this.gone.filter(g => this.n - g.at < 45); for (const t of had) if (!this.faces.includes(t)) this.gone.push({ id: t.id, box: t.box, at: this.n });
    if (this.faces.length < maxFaces && (this.n % every === 0 || !this.faces.length || this.lost > this.faces.length || (this.gone.length && this.n % 3 === 0)))
      for (const d of await look()) { if (this.faces.length >= maxFaces) break; if (this.faces.some(t => iou(t.box, d.box) > 0.25)) continue;
        const t = { id: this.#number(d.box), s: new LiveSmoother() }, r = await this.#fromDetection(f, d); this.faces.push(r ? this.#update(t, r, dt, smooth) : this.#coarse(t, d)); }
    this.lost = this.faces.length; this.n++;
    return this.faces.map(t => ({ id: t.id, score: t.score, points: t.points, simple: t.coarse ? t.pts : undefined, size: t.size, angle: t.roi.angle, box: t.box }));
  }
  #number(b) {                                                        // a face that comes back within 1.5 seconds, close to where it was lost, keeps its number
    const w = b[2] - b[0], i = this.gone.findIndex(g => { const v = g.box[2] - g.box[0], k = w / v; return k > 0.5 && k < 2 && Math.hypot(b[0] + b[2] - g.box[0] - g.box[2], b[1] + b[3] - g.box[1] - g.box[3]) / 2 < Math.max(w, v) * (1 + (this.n - g.at) / 30); });
    return i < 0 ? this.nextId++ : this.gone.splice(i, 1)[0].id;
  }
  async #fromDetection(f, d) {
    for (const k of [1.2, 1]) { let r = await this.#points(f, FaceTracker.fromBox(d, k)); if (r.score <= 0.5) continue;      // half-hidden faces often need a tighter cut-out
      const q = await this.#points(f, FaceTracker.roi(r.points)); return q.score > 0.5 ? q : r; }                              // second look, centred on the points
    return null;
  }
  #coarse(t, d) { Object.assign(t, { coarse: true, points: null, pts: d.pts, box: d.box, score: d.score, roi: FaceTracker.fromBox(d), size: Math.max(d.box[2] - d.box[0], d.box[3] - d.box[1]) }); t.s.reset(); return t; }
  #update(t, r, dt, smooth) {
    t.coarse = false;
    t.roi = FaceTracker.roi(r.points); t.score = r.score; t.size = t.roi.size / 1.5; t.points = smooth ? t.s.next(r.points, t.size, dt) : r.points;
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < 468; i++) { const x = r.points[3 * i], y = r.points[3 * i + 1]; if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } t.box = [a, b, c, d]; return t;
  }
}
/** Centre and radius of an iris, or centre and width of an eye. side: 'left' or 'right' (the person's own) */
export function eye(points, side) {
  const g = i => [points[3 * i], points[3 * i + 1]], I = FACE[side + 'Iris'].map(g), E = FACE[side + 'Eye'], [a, b] = [g(E[0]), g(E[8])], lid = Math.hypot(g(E[4])[0] - g(E[12])[0], g(E[4])[1] - g(E[12])[1]), w = Math.hypot(a[0] - b[0], a[1] - b[1]);
  return { iris: I[0], radius: I.slice(1).reduce((s, p) => s + Math.hypot(p[0] - I[0][0], p[1] - I[0][1]), 0) / 4, centre: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], width: w, open: lid / w };
}
