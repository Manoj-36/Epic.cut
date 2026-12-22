// A steady playhead. The sound clock moves in uneven little jumps on some phones, which would make a
// scrolling timeline shiver, so between readings the time is carried by the page's own clock.
import { player } from '../store.ts';

/** On a weak device the page moves at half the screen's pace while playing: what that saves goes to decoding and drawing the video. */
export const slow = () => player.device?.tier === 'low';

let est = 0, at = 0, real0 = 0, moved = 0, on = false;
export const headTime = () => {
  const real = player.now();
  if (!player.playing) { on = false; return real; }
  const n = performance.now();
  if (!on) {
    if (real0 === real || !real0) { real0 = real; return real; } // still getting ready to play
    on = true; est = real; at = n; moved = n; real0 = real;
    return real;
  }
  if (real !== real0) { real0 = real; moved = n; }
  if (n - moved > 80) { on = false; est = real; return real; }
  est += (n - at) / 1000; at = n;
  const d = real - est;
  est = Math.abs(d) > 0.1 ? real : est + d * 0.06;
  return Math.min(player.duration, est);
};
