// Decoded pictures that stay as they are.
/** Android's video chip may draw the next picture into the one it handed out before: a picture that is kept then shows a later moment. */
export const drifts = (): boolean => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
let sheet: OffscreenCanvasRenderingContext2D | null = null, small: OffscreenCanvasRenderingContext2D | null = null, late = 0, asked = 0, dark = 0;
const N = 12, sign = (f: VideoFrame) => { small ??= new OffscreenCanvas(N, N).getContext('2d', { alpha: false, willReadFrequently: true })!; small.drawImage(f, 0, 0, N, N); return small.getImageData(0, 0, N, N).data; };
const same = (a: Uint8ClampedArray, b: Uint8ClampedArray) => { let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); return d < a.length * 0.02; };
/** And a busy one may not have drawn a picture yet when it hands it out: it shows the one before. So it is looked at twice, always once that has been seen here, else at the start and now and then. */
const settled = (f: VideoFrame) => {
  if (!late && ++asked > 30 && asked % 8) return;
  let a = sign(f);
  for (let k = 0; k < 14; k++) {
    // The first one of all has nothing before it and comes out black. After three that stay black, black is what the film shows.
    const black = !a.some((v, i) => v > 6 && i % 4 !== 3), wait = black && dark < 3; if (k >= 4 && !wait) return;
    const t = performance.now(); while (performance.now() - t < 20); const b = sign(f); if (same(a, b) && !(wait && k < 13)) { dark = black ? dark + 1 : 0; return; }
    if (!same(a, b)) { late++; dark = 0; } a = b;
  }
};
/**
 * The same picture as one of our own, for one that is not used at once. `f` is closed when a copy takes its place. It must be
 * called the moment the picture comes out of the decoder. It also gives the chip its room back, of which a phone has little.
 * `sure`: where a wrong moment would spoil the work, not only a glance at the preview.
 */
export const still = (f: VideoFrame, sure = false): VideoFrame => {
  if (!drifts()) return f; const w = f.displayWidth, h = f.displayHeight;
  try {
    if (sure) settled(f);
    if (!sheet) sheet = new OffscreenCanvas(w, h).getContext('2d', { alpha: false })!;
    const c = sheet.canvas; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    sheet.drawImage(f, 0, 0, w, h); const g = new VideoFrame(c, { timestamp: f.timestamp, duration: f.duration ?? undefined }); f.close(); return g;
  } catch { return f; }
};
/** How often a picture came too early here. */
export const early = () => late;
/** For parts that bring their own way of reading a video: every decoder made from now on gives pictures that stay. */
export const settle = () => {
  if (!drifts() || typeof VideoDecoder === 'undefined' || 'settled' in VideoDecoder) return; const Own = VideoDecoder;
  globalThis.VideoDecoder = class extends Own { static settled = true; constructor(o: VideoDecoderInit) { super({ ...o, output: (f) => o.output(still(f, true)) }); } };
};
