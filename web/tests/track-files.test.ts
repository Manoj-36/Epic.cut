import { expect, test, vi } from 'vitest';
import { SIZE, loadFrom } from '../src/ai/track/files.ts';

// Every file that following needs, as it lies in the app, goes through the same door as in the browser.
const disk = import.meta.glob('../public/models/tracking/*.{onnx,bin,gz}', { query: '?url', import: 'default' });
test('every file of the tracking tools can be opened', async () => {
  const { readFile } = await import(/* @vite-ignore */ 'node:fs/promises' as string) as { readFile: (f: string) => Promise<Uint8Array> };
  vi.stubGlobal('fetch', async (u: URL) => new Response(new Uint8Array(await readFile(`public/models/tracking/${u.pathname.split('/').pop()}`))));
  try { for (const n of Object.keys(SIZE)) expect((await loadFrom('http://x/', n)).length, n).toBeGreaterThanOrEqual(SIZE[n]); } finally { vi.unstubAllGlobals(); }
  expect(Object.keys(disk).length).toBe(Object.keys(SIZE).length);
});
