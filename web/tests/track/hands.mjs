// Where the two drawn hands of track-hands.mp4 are (make_hands.py draws them from the same numbers), as the paths of known.mjs.
const soft = (k) => k * k * (3 - 2 * k), u = (t) => soft(Math.min(1, Math.max(0, (t - 1.5) / 1.2))), S = 512 / 720; // S: a pixel of the 400 pixel drawing is one of toPicture's
const away = (t) => soft(t < 4 ? 0 : t < 4.8 ? Math.min(1, (t - 4) / 0.35) : Math.max(0, 1 - (t - 4.8) / 0.35));
export const hands = {
  left: (t) => [0.22 - 0.44 * u(t) - 0.55 * away(t), -0.1 + 0.03 * Math.sin(t * 2.6), (0.62 + 0.08 * Math.sin(t * 1.3)) * S, 8 * Math.sin(t * 1.7)],
  right: (t) => [-0.22 + 0.44 * u(t), 0.06 + 0.03 * Math.cos(t * 2.1), 0.6 * S, -7 * Math.sin(t * 1.5)],
};
/** The tip of the first finger of the left hand, in toPicture's pixels. */
export const TIP = [256 - 0.2 * 400, 256 - 0.36 * 400];
