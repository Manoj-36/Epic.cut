// How a value gets from one key to the next. `f` turns the share of time that has passed into the share of the way gone.
// Some shapes go past the ends on purpose. The names are our own.

export type EaseId = 'linear' | 'ease' | 'hold' | 'in' | 'out' | 'strong' | 'inS' | 'outS' | 'backIn' | 'backOut' | 'back' | 'bounceIn' | 'bounceOut' | 'elasticIn' | 'elasticOut' | 'spring' | 'curve';
/** The two handles of a free curve: x1, y1, x2, y2. Both x stay between 0 and 1. */
export type Handles = [number, number, number, number];

const { pow, sin, cos, PI } = Math;
const bounce = (x: number): number => (x < 4 / 11 ? 7.5625 * x * x : x < 8 / 11 ? 7.5625 * (x - 6 / 11) ** 2 + 0.75 : x < 10 / 11 ? 7.5625 * (x - 9 / 11) ** 2 + 0.9375 : 7.5625 * (x - 21 / 22) ** 2 + 0.984375);
const elastic = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : pow(2, -10 * x) * sin((x * 10 - 0.75) * ((2 * PI) / 3)) + 1);
const backOut = (x: number) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;
/** A weight on a spring: arrives fast, swings past twice and settles. */
const spring = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - pow(2, -8 * x) * cos(x * 13) * (1 - x));

const SHAPES: Record<Exclude<EaseId, 'curve'>, (x: number) => number> = {
  linear: (x) => x, hold: (x) => (x < 1 ? 0 : 1), ease: (x) => (x < 0.5 ? 4 * x * x * x : 1 - pow(-2 * x + 2, 3) / 2),
  in: (x) => x * x * x, out: (x) => 1 - (1 - x) ** 3, strong: (x) => (x < 0.5 ? 16 * x ** 5 : 1 - pow(-2 * x + 2, 5) / 2), inS: (x) => x ** 5, outS: (x) => 1 - (1 - x) ** 5,
  backIn: (x) => 1 - backOut(1 - x), backOut, back: (x) => (x < 0.5 ? (1 - backOut(1 - 2 * x)) / 2 : (1 + backOut(2 * x - 1)) / 2),
  bounceIn: (x) => 1 - bounce(1 - x), bounceOut: bounce, elasticIn: (x) => 1 - elastic(1 - x), elasticOut: elastic, spring,
};
export const EASES: { id: EaseId; name: string; hint: string }[] = [
  { id: 'ease', name: 'Smooth', hint: 'Starts and stops gently' }, { id: 'linear', name: 'Even', hint: 'The same speed all the way' }, { id: 'in', name: 'Speed up', hint: 'Starts gently, arrives fast' }, { id: 'out', name: 'Slow down', hint: 'Starts fast, arrives gently' },
  { id: 'strong', name: 'Snappy', hint: 'Rests, darts across, rests' }, { id: 'inS', name: 'Late dash', hint: 'Hardly moves, then shoots off' }, { id: 'outS', name: 'Soft landing', hint: 'Shoots off and glides in' },
  { id: 'backIn', name: 'Wind up', hint: 'Pulls back first' }, { id: 'backOut', name: 'Overshoot', hint: 'Goes a little too far and comes back' }, { id: 'back', name: 'Swing over', hint: 'Pulls back and goes too far' },
  { id: 'bounceOut', name: 'Bounce', hint: 'Lands and bounces' }, { id: 'bounceIn', name: 'Bounce away', hint: 'Bounces before it leaves' }, { id: 'elasticOut', name: 'Rubber band', hint: 'Snaps over and wobbles' }, { id: 'elasticIn', name: 'Rubber pull', hint: 'Wobbles, then snaps' },
  { id: 'spring', name: 'Spring', hint: 'Swings until it rests' }, { id: 'hold', name: 'Hold', hint: 'Waits, then jumps' }, { id: 'curve', name: 'Own curve', hint: 'Drag the two handles' },
];
export const isEase = (v: unknown): v is EaseId => typeof v === 'string' && (v === 'curve' || Object.hasOwn(SHAPES, v));
export const PLAIN_CURVE: Handles = [0.4, 0, 0.2, 1];
/** A free curve close to each shape, so the handles start where the shape was. */
export const CURVE_OF: Partial<Record<EaseId, Handles>> = {
  linear: [0.33, 0.33, 0.67, 0.67], ease: [0.65, 0, 0.35, 1], in: [0.32, 0, 0.67, 0], out: [0.33, 1, 0.68, 1], strong: [0.83, 0, 0.17, 1], inS: [0.64, 0, 0.78, 0], outS: [0.22, 1, 0.36, 1],
  backIn: [0.36, 0, 0.66, -0.56], backOut: [0.34, 1.56, 0.64, 1], back: [0.68, -0.6, 0.32, 1.6], elasticOut: [0.2, 1.9, 0.5, 1], spring: [0.2, 1.7, 0.5, 1], bounceOut: [0.4, 0.2, 0.7, 1],
};

const B = (a: number, b: number, s: number) => ((1 + 3 * a - 3 * b) * s + (3 * b - 6 * a)) * s * s + 3 * a * s;
/** Finds the point of the curve above `x`. */
const curve = ([x1, y1, x2, y2]: Handles, x: number) => {
  if (x <= 0) return 0; if (x >= 1) return 1;
  let s = x, lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) {
    const d = B(x1, x2, s) - x; if (Math.abs(d) < 1e-7) break;
    if (d > 0) hi = s; else lo = s;
    const slope = 3 * (1 + 3 * x1 - 3 * x2) * s * s + 2 * (3 * x2 - 6 * x1) * s + 3 * x1, n = s - d / slope;
    s = n > lo && n < hi ? n : (lo + hi) / 2;
  }
  return B(y1, y2, s);
};
export const shape = (e: EaseId, x: number, b?: Handles) => (e === 'curve' ? curve(b ?? PLAIN_CURVE, x) : SHAPES[e](x));

/** What a shape is called when the film runs backwards. Shapes that look the same both ways are their own mirror; the rest have none. */
const MIRROR: Partial<Record<EaseId, EaseId>> = { linear: 'linear', ease: 'ease', strong: 'strong', back: 'back', in: 'out', out: 'in', inS: 'outS', outS: 'inS', backIn: 'backOut', backOut: 'backIn', bounceIn: 'bounceOut', bounceOut: 'bounceIn', elasticIn: 'elasticOut', elasticOut: 'elasticIn' };
const turn = ([x1, y1, x2, y2]: Handles): Handles => [1 - x2, 1 - y2, 1 - x1, 1 - y1];
export const mirrorOf = (e: EaseId, b?: Handles): { e: EaseId; b?: Handles } | null => (e === 'curve' ? { e, b: turn(b ?? PLAIN_CURVE) } : MIRROR[e] ? { e: MIRROR[e] } : null);
