// Test videos for following things, with paths that are known exactly. make.mjs lays them out and exports them with the
// app itself; measure.mjs and the browser tests compare what was followed with these paths. The face is NASA's public
// domain portrait of Eileen Collins (tests/media/astro.png), turned and moved like a hand-held shot.
export const W = 720, H = 1280, FPS = 30, PIC = 512;
const TAU = Math.PI * 2;
/** x, y from the middle of the canvas as shares of it, scale, turn in degrees. */
export const paths = {
  // one face: slow and quick, near and far, leaning
  one: (t) => [0.16 * Math.sin(t * 1.3) + 0.05 * Math.sin(t * 5.1) + 0.004 * Math.sin(t * 23), 0.06 + 0.09 * Math.sin(t * 0.9 + 1) + 0.02 * Math.sin(t * 6.3), 0.95 + 0.3 * Math.sin(t * 1.1), 14 * Math.sin(t * 1.7)],
  left: (t) => [-0.2 + 0.05 * Math.sin(t * 2), -0.15 + 0.03 * Math.sin(t * 3), 0.6, 5 * Math.sin(t * 2)],
  right: (t) => [0.2 + 0.05 * Math.sin(t * 2.4 + 1), 0.18 + 0.03 * Math.cos(t * 2), 0.75, -6 * Math.sin(t * 1.5)],
  // after a cut: one face that leaves on the right and comes back
  gone: (t) => { const k = t < 2.8 ? 0 : t < 3.2 ? (t - 2.8) / 0.4 : t < 3.9 ? 1 : t < 4.3 ? 1 - (t - 3.9) / 0.4 : 0; return [0.05 + 1.2 * k * k * (3 - 2 * k), 0.05, 0.9, 0]; },
  thing: (t) => [0.28 * Math.sin(t * 1.4), 0.25 * Math.sin(t * 0.8), 0.7 + 0.18 * Math.sin(t * 1.9), 0],
};
void TAU;
/** Which path each picture of a video takes, from when to when. */
export const VIDEOS = {
  'track-face': { dur: 5, back: 'b_grass.mp4', on: [['one', 0, 5]] },
  'track-two': { dur: 5, back: 'b_gravel.mp4', on: [['left', 0, 2.5, true], ['right', 0, 2.5], ['gone', 2.5, 5]] },
  'track-thing': { dur: 5, back: 'b_gravel.mp4', on: [['thing', 0, 4]], sticker: '🚗' },
};
/** A point of the canvas back in the pixels of the picture that was moved. */
export const toPicture = (path, t, X, Y) => { const [x, y, s, r] = path(t), a = (-r * Math.PI) / 180, dx = X - (0.5 + x) * W, dy = Y - (0.5 + y) * H, k = (W / PIC) * s; return [(dx * Math.cos(a) - dy * Math.sin(a)) / k + PIC / 2, (dx * Math.sin(a) + dy * Math.cos(a)) / k + PIC / 2]; };
