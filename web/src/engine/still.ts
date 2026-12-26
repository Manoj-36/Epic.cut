// Decoded pictures that stay as they are.
/** Android's video chip may draw the next picture into the one it handed out before: a picture that is kept then shows a later moment. */
export const drifts = (): boolean => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
let sheet: OffscreenCanvasRenderingContext2D | null = null;
/**
 * The same picture as one of our own, for one that is not used at once. `f` is closed when a copy takes its place. It must be
 * called the moment the picture comes out of the decoder. It also gives the chip its room back, of which a phone has little.
 */
export const still = (f: VideoFrame, always = drifts()): VideoFrame => {
  if (!always) return f; const w = f.displayWidth, h = f.displayHeight;
  try {
    if (!sheet) sheet = new OffscreenCanvas(w, h).getContext('2d', { alpha: false })!;
    const c = sheet.canvas; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    sheet.drawImage(f, 0, 0, w, h); const g = new VideoFrame(c, { timestamp: f.timestamp, duration: f.duration ?? undefined }); f.close(); return g;
  } catch { return f; }
};
/** For parts that bring their own way of reading a video: every decoder made from now on gives pictures that stay. */
export const settle = () => {
  if (!drifts() || typeof VideoDecoder === 'undefined' || 'settled' in VideoDecoder) return; const Own = VideoDecoder;
  globalThis.VideoDecoder = class extends Own { static settled = true; constructor(o: VideoDecoderInit) { super({ ...o, output: (f) => o.output(still(f)) }); } };
};
