// Sizes of exported files. Small on purpose: the export window uses it without loading the engine.

/** Bits per second for a good-looking picture, by size, rate and codec. */
export const bitrateFor = (w: number, h: number, fps: number, codec: string, q: number) => Math.round(w * h * Math.pow(fps / 30, 0.7) * (codec === 'avc' ? 0.16 : codec === 'hevc' || codec === 'vp9' ? 0.105 : 0.085) * 30 * (0.35 + q * 1.3));
export const AUDIO_RATE = 192000;
/** Picture size for an export whose short side is `short`. */
export const frameSize = (w: number, h: number, short: number): [number, number] => { const k = short / Math.min(w, h); return [Math.round((w * k) / 2) * 2, Math.round((h * k) / 2) * 2]; };

/** H.264 levels: how many pixels, also a second, and how many bits a second (High profile) each may hold. */
const level = (w: number, h: number, fps: number, rate: number) => { const r = w * h * fps; return r <= 1280 * 720 * 31 && rate <= 17.5e6 ? '1f' : r <= 1920 * 1088 * 31 && rate <= 25e6 ? '28' : w * h <= 1920 * 1088 && r <= 1920 * 1088 * 61 && rate <= 62.5e6 ? '2a' : r <= 4096 * 2304 * 31 ? '33' : '34'; };
/** The bit rates people can choose from, in megabits a second. */
export const MBPS = [5, 10, 20, 50, 100];
/** The stop nearest to what looks good at this size and rate. */
export const goodMbps = (w: number, h: number, fps: number, codec: string) => { const want = Math.log(bitrateFor(w, h, fps, codec, 0.5) / 1e6); return MBPS.reduce((a, b) => (Math.abs(Math.log(b) - want) < Math.abs(Math.log(a) - want) ? b : a)); };
/** Asks the browser whether it can encode this. Answers no instead of failing. */
export const canEncode = async (codec: string, w: number, h: number, fps: number, bitrate = bitrateFor(w, h, fps, codec, 0.5)): Promise<boolean> => {
  if (typeof VideoEncoder === 'undefined') return false;
  const big = w * h > 2.3e6;
  const id = codec === 'avc' ? `avc1.6400${level(w, h, fps, bitrate)}` : codec === 'hevc' ? `hvc1.1.6.${bitrate > (big ? 40e6 : 20e6) ? 'H' : 'L'}${big ? 153 : 123}.B0` : codec === 'av1' ? `av01.0.${big ? '13' : '09'}M.08` : `vp09.00.${big ? 51 : 41}.08`;
  try { return !!(await VideoEncoder.isConfigSupported({ codec: id, width: w, height: h, framerate: fps, bitrate })).supported; } catch { return false; }
};
