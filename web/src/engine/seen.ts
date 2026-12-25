// What kind of shot stood in each place of a studied video: how much of the picture is people. Used by "Match edit" to say
// what to put there. One picture from the middle of each shot, made small, looked at and dropped again.
import { FrameSource, type Media } from './media.ts';
import { shrinks } from './shrinks.ts';

export interface Spot { t: number; box?: { x: number; y: number; w: number; h: number } } // box: a picture on top, middle and size as shares
type Look = (c: OffscreenCanvas) => { share: number };
const SIDE = 256;

export const seenAt = async (m: Media, spots: Spot[], look: Look, cancelled: () => boolean): Promise<({ people: number } | null)[]> => {
  const cv = new OffscreenCanvas(SIDE, SIDE), x = cv.getContext('2d', shrinks())!, src = new FrameSource(m, 1), r = m.info.rotation, out: ({ people: number } | null)[] = spots.map(() => null);
  x.imageSmoothingQuality = 'medium';
  try {
    for (const { q, i } of spots.map((q, i) => ({ q, i })).sort((a, b) => a.q.t - b.q.t)) { // in order of time, so the file is read once from front to back
      if (cancelled()) throw new Error('cancelled');
      await src.exact(q.t); const f = src.best(q.t); if (!f) continue;
      const b = q.box ?? { x: 0.5, y: 0.5, w: 1, h: 1 }, W = SIDE / b.w, H = SIDE / b.h;
      x.save(); x.fillRect(0, 0, SIDE, SIDE); x.translate(W / 2 - (b.x - b.w / 2) * W, H / 2 - (b.y - b.h / 2) * H); x.rotate((r * Math.PI) / 180);
      if (r % 180) x.drawImage(f.img, -H / 2, -W / 2, H, W); else x.drawImage(f.img, -W / 2, -H / 2, W, H);
      x.restore(); out[i] = { people: look(cv).share };
    }
  } finally { src.close(); }
  return out;
};
