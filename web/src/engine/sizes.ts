// Sizes of exported files. Small on purpose: the export window uses it without loading the engine.

/** Bits per second for a good-looking picture, by size, rate and codec. */
export const bitrateFor = (w: number, h: number, fps: number, codec: string, q: number) => Math.round(w * h * Math.pow(fps / 30, 0.7) * (codec === 'avc' ? 0.16 : codec === 'hevc' || codec === 'vp9' ? 0.105 : 0.085) * 30 * (0.35 + q * 1.3));
export const AUDIO_RATE = 192000;
/** Picture size for an export whose short side is `short`. */
export const frameSize = (w: number, h: number, short: number): [number, number] => { const k = short / Math.min(w, h); return [Math.round((w * k) / 2) * 2, Math.round((h * k) / 2) * 2]; };

/** The levels of H.264: name, most blocks of 16 by 16 in a picture, most of them in a second. A tall picture needs a higher one than its pixels suggest. */
const LEVELS: [string, number, number][] = [['1f', 3600, 108000], ['20', 5120, 216000], ['28', 8192, 245760], ['2a', 8704, 522240], ['32', 22080, 589824], ['33', 36864, 983040], ['34', 36864, 2073600]];
export const level = (w: number, h: number, fps: number) => { const n = Math.ceil(w / 16) * Math.ceil(h / 16); return (LEVELS.find(([, size, rate]) => n <= size && n * fps <= rate) ?? LEVELS[LEVELS.length - 1])[0]; };
/** Asks the browser whether it can encode this. Answers no instead of failing. */
export const canEncode = async (codec: string, w: number, h: number, fps: number, q = 0.5): Promise<boolean> => {
  if (typeof VideoEncoder === 'undefined') return false;
  const big = w * h > 2228224;
  const id = codec === 'avc' ? `avc1.6400${level(w, h, fps)}` : codec === 'hevc' ? `hvc1.1.6.L${big ? 153 : 123}.B0` : codec === 'av1' ? `av01.0.${big ? '13' : '09'}M.08` : `vp09.00.${big ? 51 : 41}.08`;
  try { return !!(await VideoEncoder.isConfigSupported({ codec: id, width: w, height: h, framerate: fps, bitrate: bitrateFor(w, h, fps, codec, q) })).supported; } catch { return false; }
};

let asker: Worker | null = null, n = 0;
const known = new Map<string, Promise<boolean>>(), waiting = new Map<number, { ok: (yes: boolean) => void; q: Parameters<typeof canEncode> }>();
/** The same, asked once and away from the page. Where that is not possible the page asks. */
export const askEncode = (...q: Parameters<typeof canEncode>): Promise<boolean> => {
  const key = q.join(), was = known.get(key); if (was) return was;
  const p = new Promise<boolean>((ok) => {
    waiting.set(++n, { ok, q });
    const here = () => { const l = [...waiting.values()]; waiting.clear(); asker?.terminate(); asker = null; for (const w of l) void canEncode(...w.q).then(w.ok); };
    try {
      if (!asker) { asker = new Worker(new URL('./sizes.worker.ts', import.meta.url), { type: 'module' }); asker.onmessage = (e: MessageEvent<{ n: number; ok: boolean }>) => { waiting.get(e.data.n)?.ok(e.data.ok); waiting.delete(e.data.n); if (!waiting.size) { asker?.terminate(); asker = null; } }; asker.onerror = here; }
      asker.postMessage({ n, q });
    } catch { here(); }
  });
  known.set(key, p); return p;
};
