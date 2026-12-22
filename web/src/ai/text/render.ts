// Draws a text clip the way the editor will show it, without the graphics chip, on a canvas of any size.
// The reader uses it to compare what it thinks it saw with the video, and the tests use it to make videos.
import { type Clip, clamp } from '../../core/model.ts';
import { type Pose, pose } from '../../core/geometry.ts';
import { type TextLayout, drawText, layoutText, needsFrames } from '../../engine/text.ts';

type Ctx = OffscreenCanvasRenderingContext2D;
export const canvas = (w: number, h: number, read = false): Ctx => new OffscreenCanvas(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))).getContext('2d', { willReadFrequently: read })!;

export class TextPainter {
  readonly L: TextLayout;
  private x: Ctx; private work: Ctx | null = null; private still = false;
  /** `k`: canvas pixels for each project pixel. */
  constructor(public clip: Clip, readonly PW: number, readonly PH: number, readonly k: number) {
    this.L = layoutText(clip.text!, PW, k);
    this.x = canvas(this.L.w + this.L.pad * 2, this.L.h + this.L.pad * 2, true);
  }
  /** The upright area the text covers on the canvas, or null when nothing shows. */
  bounds(t: number, w: number, h: number, po: Pose = pose(this.clip, t)): [number, number, number, number] | null {
    const l = t - this.clip.start; if (l < 0 || l >= this.clip.dur || po.opacity <= 0.003) return null;
    const a = (po.rot * Math.PI) / 180, W = Math.abs(this.x.canvas.width * po.sx), H = Math.abs(this.x.canvas.height * po.sy), c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), hw = (W * c + H * s) / 2 + 1, hh = (W * s + H * c) / 2 + 1, x = po.cx * this.PW * this.k, y = po.cy * this.PH * this.k;
    const o: [number, number, number, number] = [Math.max(0, Math.floor(x - hw)), Math.max(0, Math.floor(y - hh)), Math.min(w, Math.ceil(x + hw)), Math.min(h, Math.ceil(y + hh))];
    return o[2] > o[0] && o[3] > o[1] ? o : null;
  }
  /** Adds the text to `to` as it looks at time `t`. `ox, oy` is the canvas place of the picture's top left corner. */
  draw(to: Ctx, t: number, ox = 0, oy = 0, po: Pose = pose(this.clip, t)) {
    const c = this.clip, l = t - c.start;
    if (l < 0 || l >= c.dur || po.opacity <= 0.003) return;
    const moving = needsFrames(c, po);
    if (moving || !this.still) { drawText(this.x, this.L, c.text!, c, po, clamp(l, 0, c.dur)); this.still = !moving; }
    const cv = this.x.canvas, w = cv.width, h = cv.height, [a, b, r, d] = po.reveal;
    if (r <= a || d <= b || !po.sx || !po.sy) return;
    to.save();
    to.globalAlpha = po.opacity;
    to.translate(ox + po.cx * this.PW * this.k, oy + po.cy * this.PH * this.k);
    to.rotate((po.rot * Math.PI) / 180); to.scale(po.sx, po.sy);
    const part = (src: OffscreenCanvas, sw: number, sh: number, dx = 0, y0 = 0, y1 = 1) => {
      const t0 = Math.max(b, y0), t1 = Math.min(d, y1);
      if (t1 > t0) to.drawImage(src, a * sw, t0 * sh, (r - a) * sw, (t1 - t0) * sh, (a - 0.5 + dx) * w, (t0 - 0.5) * h, (r - a) * w, (t1 - t0) * h);
    };
    if (po.blur > 0.01) {
      // A small copy scaled up again is a soft blur everywhere, also where canvas filters are missing.
      const side = Math.max(w, h), q = Math.max(1, (2 ** (2 + 4 * po.blur) * 0.5 * (0.6 + po.blur) * side) / 720), sw = Math.max(1, Math.round(w / q)), sh = Math.max(1, Math.round(h / q));
      const s = (this.work ??= canvas(w, h, true)); s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, w, h); s.imageSmoothingQuality = 'high'; s.drawImage(cv, 0, 0, sw, sh);
      to.imageSmoothingQuality = 'high'; to.drawImage(s.canvas, 0, 0, sw, sh, -w / 2, -h / 2, w, h);
    } else if (po.glitch > 0.01) {
      const n = 24, z = Math.floor(l * 14), h1 = (i: number, j: number) => { const q = Math.sin(i * 12.9 + j * 78.2) * 43758.5; return q - Math.floor(q); };
      for (let i = 0; i < n; i++) part(cv, w, h, h1(i, z) > 1 - po.glitch * 0.55 ? (h1(i, z + 7) - 0.5) * 0.28 * po.glitch : 0, i / n, (i + 1) / n);
    } else part(cv, w, h);
    to.restore();
  }
}
