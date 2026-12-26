// Quick feet are what an outline loses first. A small body tracker says where they are, and the cut-out is asked for them by name: a
// place on every heel and toe that the outline does not reach though it holds the leg. Hands were tried too: with a bag or a stick in
// them the outline took those as well.
import type { Bounds } from './crop.ts';

/** Place and how far around it counts, in pixels of the picture that was looked at. */
export type End = [x: number, y: number, far: number];
type Holds = (x: number, y: number) => boolean;
/** Ankle, knee, and heel and toe, as the body tracker counts them. */
const LIMBS: [joint: number, above: number, ends: number[]][] = [[27, 25, [29, 31]], [28, 26, [30, 32]]];

/** `points`: x, y, z of 33 places on a body; `seen`: how surely each is in sight; `holds`: is this place in the outline? */
export const ends = (points: ArrayLike<number>, seen: ArrayLike<number>, box: Bounds, holds: Holds): End[] => {
  const at = (i: number): [number, number] => [points[3 * i], points[3 * i + 1]], far = Math.max(box[2] - box[0], box[3] - box[1]) * 0.09, out: End[] = [];
  for (const [joint, above, tips] of LIMBS) {
    if (seen[joint] <= 0.6 || (!holds(...at(joint)) && !holds(...at(above)))) continue; // somebody else's, or a guess
    for (const e of tips) if (seen[e] > 0.6 && !holds(...at(e))) out.push([...at(e), far]);
  }
  return out;
};
