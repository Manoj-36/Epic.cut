// Sizes of exported files. Small on purpose: the export window uses it without loading the engine.

/** Bits per second for a good-looking picture, by size, rate and codec. */
export const bitrateFor = (w: number, h: number, fps: number, codec: string, q: number) => Math.round(w * h * Math.pow(fps / 30, 0.7) * (codec === 'avc' ? 0.16 : codec === 'hevc' || codec === 'vp9' ? 0.105 : 0.085) * 30 * (0.35 + q * 1.3));
export const AUDIO_RATE = 192000;
/** Picture size for an export whose short side is `short`. */
export const frameSize = (w: number, h: number, short: number): [number, number] => { const k = short / Math.min(w, h); return [Math.round((w * k) / 2) * 2, Math.round((h * k) / 2) * 2]; };

/** The levels of H.264: name, most blocks of 16 by 16 in a picture, most of them in a second, most bits a second (High profile). A tall picture needs a higher one than its pixels suggest. */
const LEVELS: [string, number, number, number][] = [['1f', 3600, 108000, 17.5e6], ['20', 5120, 216000, 25e6], ['28', 8192, 245760, 25e6], ['2a', 8704, 522240, 62.5e6], ['32', 22080, 589824, 168e6], ['33', 36864, 983040, 300e6], ['34', 36864, 2073600, 300e6]];
export const level = (w: number, h: number, fps: number, rate = 0) => { const n = Math.ceil(w / 16) * Math.ceil(h / 16); return (LEVELS.find(([, size, speed, bits]) => n <= size && n * fps <= speed && rate <= bits) ?? LEVELS[LEVELS.length - 1])[0]; };
/** The bit rates people can choose from, in megabits a second. */
export const MBPS = [5, 10, 20, 50, 100];
/** The stop nearest to what looks good at this size and rate. */
export const goodMbps = (w: number, h: number, fps: number, codec: string) => { const want = Math.log(bitrateFor(w, h, fps, codec, 0.5) / 1e6); return MBPS.reduce((a, b) => (Math.abs(Math.log(b) - want) < Math.abs(Math.log(a) - want) ? b : a)); };
/** Asks the browser whether it can encode this. Answers no instead of failing. */
export const canEncode = async (codec: string, w: number, h: number, fps: number, bitrate = bitrateFor(w, h, fps, codec, 0.5)): Promise<boolean> => {
  if (typeof VideoEncoder === 'undefined') return false;
  const big = w * h > 2228224;
  const id = codec === 'avc' ? `avc1.6400${level(w, h, fps, bitrate)}` : codec === 'hevc' ? `hvc1.1.6.${bitrate > (big ? 40e6 : 20e6) ? 'H' : 'L'}${big ? 153 : 123}.B0` : codec === 'av1' ? `av01.0.${big ? '13' : '09'}M.08` : `vp09.00.${big ? 51 : 41}.08`;
  try { return !!(await VideoEncoder.isConfigSupported({ codec: id, width: w, height: h, framerate: fps, bitrate })).supported; } catch { return false; }
};

let asker: Worker | null = null, n = 0;
const known = new Map<string, Promise<boolean>>(), waiting = new Map<number, { ok: (yes: boolean) => void; q: Parameters<typeof canEncode> }>();
/** One question at a time: twenty at once took a gigabyte for a moment, and small phones closed the page (seen on a virtual one with 2 GB). */
let line: Promise<unknown> = Promise.resolve();
export const inTurn = <T,>(f: () => Promise<T>): Promise<T> => { const p = line.then(f); line = p.catch(() => {}); return p; };
/** The same, asked once and away from the page. Where that is not possible the page asks. */
export const askEncode = (...q: Parameters<typeof canEncode>): Promise<boolean> => {
  // Browsers build a whole encoder for every answer, and one for WebM at 4K takes 400 MB. It has no limit of its own, so a smaller one answers for it; with 2 GB of memory such a film could not be written anyway.
  if (q[0] === 'vp9' && q[1] * q[2] > 2228224) { if (((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 2) return Promise.resolve(false); const [w, h] = frameSize(q[1], q[2], 1080), k = Math.min(1, Math.sqrt(2228224 / (w * h))); q = ['vp9', Math.floor((w * k) / 2) * 2, Math.floor((h * k) / 2) * 2, q[3], ...(q[4] ? [Math.min(q[4], 20e6)] : [])] as typeof q; }
  const key = q.join(), was = known.get(key); if (was) return was;
  const p = new Promise<boolean>((ok) => {
    waiting.set(++n, { ok, q });
    const here = () => { const l = [...waiting.values()]; waiting.clear(); asker?.terminate(); asker = null; for (const w of l) void inTurn(() => canEncode(...w.q)).then(w.ok); };
    try {
      if (!asker) { asker = new Worker(new URL('./sizes.worker.ts', import.meta.url), { type: 'module' }); asker.onmessage = (e: MessageEvent<{ n: number; ok: boolean }>) => { waiting.get(e.data.n)?.ok(e.data.ok); waiting.delete(e.data.n); if (!waiting.size) { asker?.terminate(); asker = null; } }; asker.onerror = here; }
      asker.postMessage({ n, q });
    } catch { here(); }
  });
  known.set(key, p); return p;
};
