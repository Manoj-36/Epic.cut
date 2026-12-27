import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

/** A browser that counts how many encoders it has to build at the same time, and how large they are. */
const browser = async (memory?: number) => {
  const seen = { now: 0, most: 0, asked: 0, webm: 0 };
  vi.stubGlobal('Worker', undefined); vi.stubGlobal('navigator', { deviceMemory: memory });
  vi.stubGlobal('VideoEncoder', { isConfigSupported: async (c: { codec: string; width: number; height: number }) => { seen.asked++; seen.most = Math.max(seen.most, ++seen.now); if (c.codec.startsWith('vp09')) seen.webm = Math.max(seen.webm, c.width * c.height); await new Promise((r) => setTimeout(r, 1)); seen.now--; return { supported: true }; } });
  const m = await import('../src/engine/sizes.ts'), ask = (codec: string, short: number, bits?: number) => { const [w, h] = m.frameSize(1080, 1920, short); return m.askEncode(codec, w, h, 30, ...(bits ? [bits] : [])); };
  return { seen, ask };
};

it('asks what the device can write one at a time', async () => {
  const { seen, ask } = await browser(4);
  const all = await Promise.all([480, 720, 1080, 1440, 2160].flatMap((v) => ['avc', 'hevc', 'av1', 'vp9'].map((k) => ask(k, v))));
  expect(all.every(Boolean)).toBe(true); expect(seen.most).toBe(1);
  expect(seen.webm).toBeLessThanOrEqual(1080 * 1920); expect(seen.asked).toBe(18); // 2K and 4K WebM are answered by the 1080 one
});

it('does not offer WebM above 1080 with 2 GB of memory', async () => {
  const { ask } = await browser(2);
  expect(await ask('vp9', 1080)).toBe(true); expect(await ask('vp9', 1440)).toBe(false); expect(await ask('vp9', 2160)).toBe(false); expect(await ask('avc', 2160)).toBe(true);
});
