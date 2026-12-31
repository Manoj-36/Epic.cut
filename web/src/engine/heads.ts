// Where the head of the person in a video is, read off the outline that the quick people finder gives: it begins at the hair and ends where
// the outline gets narrow at the neck or wide at the shoulders. Rough, but it needs nothing besides what cuts people out anyway.
import { FrameSource, type Media } from './media.ts';
import { shrinks } from './shrinks.ts';

/** Middle and size, as shares of the upright picture. share: how much of the picture is people. */
export interface Head { x: number; y: number; w: number; h: number; share: number }

/** `d`: four numbers a point, the first says how surely it is a person. aspect: width over height of the picture it was squeezed from. */
export const headIn = (d: ArrayLike<number>, W: number, H: number, aspect: number): Head | null => {
  const on = (x: number, y: number) => d[(y * W + x) * 4] > 128; let n = 0; for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (on(x, y)) n++;
  const share = (n * 4) / (W * H); if (share < 0.015) return null;
  // The stretches of each row that touch the one above belong to the same person. Of several people the one with the largest body counts.
  const runs = (y: number): [number, number][] => { const o: [number, number][] = []; let a = -1; for (let x = 0; x <= W; x++) { const v = x < W && on(x, y); if (v && a < 0) a = x; if (!v && a >= 0) { if (x - a >= W * 0.02) o.push([a, x]); a = -1; } } return o; };
  let best: { rows: [number, number][]; top: number; size: number } | null = null; const open: { rows: [number, number][]; top: number; size: number }[] = [];
  for (let y = 0; y < H; y++) {
    const rs = runs(y), next = new Set<[number, number]>(rs);
    for (const p of open) { if (p.top + p.rows.length !== y) continue; const l = p.rows[p.rows.length - 1], hit = rs.filter((r) => r[0] < l[1] && r[1] > l[0]).sort((a, b) => Math.min(b[1], l[1]) - Math.max(b[0], l[0]) - (Math.min(a[1], l[1]) - Math.max(a[0], l[0])))[0]; if (hit) { p.rows.push(hit); p.size += hit[1] - hit[0]; next.delete(hit); } }
    for (const r of next) open.push({ rows: [r], top: y, size: r[1] - r[0] });
  }
  for (const p of open) if (!best || p.size > best.size) best = p; if (!best) return null;
  const px = aspect * (H / W), w = best.rows.map((r) => (r[1] - r[0]) * px), rows = best.rows; // widths in the measure of the height
  let wide = 0, at = 0, end = -1;
  for (let i = 0; i < w.length; i++) {
    if (i > 4 && wide > H * 0.03 && i > wide * 0.75) { if (w[i] < wide * 0.84) { end = i; break; } const back = w[Math.max(0, Math.round(i - wide * 0.22))]; if (w[i] > back * 1.45 && w[i] > wide) { end = Math.round(i - wide * 0.1); break; } }
    if (w[i] > wide && (i < 6 || w[i] < wide * 1.3 || i < wide * 0.7)) { wide = w[i]; at = i; } if (i > wide * 1.75 && wide > H * 0.03) { end = i; break; }
  }
  if (end < 0) end = Math.min(w.length, Math.round(wide * 1.35)); wide = Math.min(wide, end * 1.05); const high = Math.max(end, wide * 1.15); let x = 0, k = 0; for (let i = 0; i < Math.min(end, rows.length); i++) { x += (rows[i][0] + rows[i][1]) / 2; k++; } void at;
  return { x: x / Math.max(1, k) / W, y: (best.top + high / 2) / H, w: wide / px / W, h: high / H, share };
};

const SIDE = 256;
export const headsAt = async (m: Media, times: number[], shape: (c: OffscreenCanvas) => ArrayLike<number>, tell: (v: number) => void, cancelled: () => boolean): Promise<(Head | null)[]> => {
  const cv = new OffscreenCanvas(SIDE, SIDE), x = cv.getContext('2d', shrinks())!, src = new FrameSource(m, 1), r = m.info.rotation, out: (Head | null)[] = times.map(() => null), list = times.map((t, i) => ({ t, i })).sort((a, b) => a.t - b.t);
  x.imageSmoothingQuality = 'medium';
  try {
    for (const [k, { t, i }] of list.entries()) {
      if (cancelled()) throw new Error('cancelled'); await src.exact(t); const f = src.best(t); tell((k + 1) / list.length); if (!f) continue;
      x.save(); x.fillRect(0, 0, SIDE, SIDE); x.translate(SIDE / 2, SIDE / 2); x.rotate((r * Math.PI) / 180); x.drawImage(f.img, -SIDE / 2, -SIDE / 2, SIDE, SIDE); x.restore();
      out[i] = headIn(shape(cv), SIDE, SIDE, m.info.width / m.info.height);
    }
  } finally { src.close(); }
  return out;
};
