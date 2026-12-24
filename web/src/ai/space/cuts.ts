// Where a clip jumps to another shot. The corners alone cannot tell: in a like place some seem to go on. So the finder that also
// splits clips into scenes looks at a very small copy of every picture (engine/shots.ts).
import { type Feat, S, feat, findShots } from '../../engine/shots.ts';
import type { Shot } from '../track/point';

export class CutFinder {
  private f: Feat[] = [];
  add(s: Shot, t: number) {
    const o = new Uint8ClampedArray(S * S * 4), { w, h, d } = s, n = 4; // a few points of every cell are enough
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let r = 0, g = 0, b = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = (Math.min(h - 1, ((y + (j + 0.5) / n) * h) / S | 0) * w + Math.min(w - 1, ((x + (i + 0.5) / n) * w) / S | 0)) * 4; r += d[q]; g += d[q + 1]; b += d[q + 2]; } const k = (y * S + x) * 4, m = n * n; o[k] = r / m; o[k + 1] = g / m; o[k + 2] = b / m; o[k + 3] = 255; }
    this.f.push(feat(o, t));
  }
  /** Numbers of the pictures that begin a new stretch. While one shot melts into the next, that is a stretch of its own. `more`: jumps found another way. */
  done(aspect: number, more: number[] = []): number[] {
    const n = this.f.length, all = findShots(this.f, aspect).flatMap((c) => (c.b - c.a > 1 ? [c.a + 1, c.b] : [c.b])); for (const m of more) if (all.every((a) => Math.abs(a - m) > 3)) all.push(m);
    return [...new Set(all)].filter((a) => a > 0 && a < n).sort((a, b) => a - b);
  }
}
