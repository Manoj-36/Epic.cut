// Cameras that recorded the same moments. A clip from one of them can show another one instead, in time with the sound.
import { type Angle, type Clip, type Project, findClip, isTimed, mainTrack } from '../model.ts';

/** The moment on the common clock that a clip begins with. */
const moment = (g: Angle, c: Clip) => g.at + c.in * g.k;
const fits = (g: Angle, from: number, c: Clip) => { const s = (from - g.at) / g.k; return s >= -0.02 && s + c.span <= g.dur + 0.02; };
/** The angles a clip can show, one for each camera, and which one it shows now. */
export const anglesFor = (p: Project, c: Clip): { angle: Angle; now: boolean }[] => {
  const mine = c.kind === 'video' && isTimed(c) ? p.angles?.find((g) => g.assetId === c.assetId) : undefined; if (!mine) return [];
  const from = moment(mine, c), out: { angle: Angle; now: boolean }[] = [];
  for (const g of p.angles!) if (g === mine || (g.source !== mine.source && fits(g, from, c) && !out.some((o) => o.angle.source === g.source))) out.push({ angle: g, now: g === mine });
  return out;
};
/** Shows another camera from here on, for this clip only. Its place, length and sound stay. */
export const setAngle = (p: Project, id: string, source: string): boolean => {
  const c = findClip(p, id)?.clip, mine = c && p.angles?.find((g) => g.assetId === c.assetId), to = c && anglesFor(p, c).find((o) => o.angle.source === source)?.angle; if (!c || !mine || !to || to === mine) return false;
  c.in = Math.max(0, Math.min(to.dur - c.span, (moment(mine, c) - to.at) / to.k)); c.assetId = to.assetId; delete c.matte; delete c.cutMarks; if (c.cutout) c.cutout = false; return true;
};
/** Whether the project was made from several cameras at all. */
export const hasAngles = (p: Project) => new Set(p.angles?.map((g) => g.source)).size > 1 && mainTrack(p).clips.length > 0;
