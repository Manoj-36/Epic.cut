// Single frames of an opened file for the text reader, for use inside the engine worker: `more: moreOf(m)`, and `close()` afterwards.
import { FrameSource, type Media } from '../../engine/media.ts';

export const moreOf = (m: Media) => {
  const src = new FrameSource(m, 2), r = m.info.rotation, turned = r % 180 !== 0;
  let x: OffscreenCanvasRenderingContext2D | null = null;
  const more = async (t: number, width: number): Promise<OffscreenCanvas | null> => {
    await src.exact(t); const img = src.best(t)?.img; if (!img) return null;
    const w = Math.min(m.info.width, Math.round(width / 2) * 2), h = Math.max(2, Math.round((w * m.info.height) / m.info.width / 2) * 2), W = turned ? h : w, H = turned ? w : h;
    if (!x || x.canvas.width !== w || x.canvas.height !== h) x = new OffscreenCanvas(w, h).getContext('2d', { alpha: false, willReadFrequently: true })!;
    x.imageSmoothingQuality = 'high'; x.setTransform(1, 0, 0, 1, w / 2, h / 2); x.rotate((r * Math.PI) / 180); x.drawImage(img, -W / 2, -H / 2, W, H);
    return x.canvas;
  };
  return Object.assign(more, { close: () => src.close() });
};
