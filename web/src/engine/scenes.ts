// Looks through a stretch of a video for jumps to another shot. Works in pieces, so a long film stays small in memory.
import type { Media } from './media.ts';
import { type Feat, S, feat, findShots } from './shots.ts';
import { NONE, Sheet, walk } from './study.ts';

const PIECE = 60, LAP = 2; // seconds looked at together, and how far the next piece reaches back

export const cutsIn = async (m: Media, from: number, to: number, progress: (v: number) => void, cancelled: () => boolean): Promise<number[]> => {
  if (!m.packets || typeof VideoDecoder === 'undefined') throw new Error('This video cannot be looked through here.');
  const { rotation, width, height } = m.info, out: number[] = [], step = 1 / 31;
  let f: Feat[] = [], next = -1, told = 0;
  const small = new Sheet(S, S, 8, 4, (d, t) => f.push(feat(d, t)));
  const read = (last: boolean) => {
    small.read();
    if (f.length < 8) return;
    const end = f[f.length - 1].t;
    for (const c of findShots(f, width / height)) if ((last || c.at < end - LAP) && (!out.length || c.at > out[out.length - 1] + 0.15)) out.push(c.at);
    f = f.filter((x) => x.t > end - LAP * 2);
  };
  await walk(m, to, (img, t) => {
    if (t < from - 1e-3 || t < next) return;
    next = Math.max(t, next < 0 ? t : next) + step * 0.98 - 0.002;
    small.add(img, rotation, t, NONE);
    if (f.length && t - f[0].t > PIECE) read(false);
    if (t - told > 0.4) { told = t; progress((t - from) / Math.max(0.1, to - from)); }
  }, cancelled, from);
  read(true);
  return out;
};
