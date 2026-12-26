import { expect, test } from 'vitest';
import { readManifest } from '../src/ai/speech/manifest.ts';
import { narrow, unwrap } from '../src/ai/speech/wrap.ts';
// @ts-expect-error a plain script
import { widen } from '../tools/speech-wrap.mjs';

const gz = async (b: Uint8Array<ArrayBuffer>) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
test('bytes come back exactly, whatever the length', async () => {
  for (let n = 0; n < 40; n++) {
    const b = Uint8Array.from({ length: n * 3 + (n % 5) }, (_, i) => (i * 97 + n * 31) & 255), t = widen(b) as Uint8Array;
    expect(t.every((x) => x < 128)).toBe(true);
    expect([...narrow(new Uint8Array(t)).subarray(0, b.length)]).toEqual([...b]);
    const back = await unwrap(new Blob([new Uint8Array(widen(await gz(b)))]));
    expect([...new Uint8Array(await back.arrayBuffer())]).toEqual([...b]);
  }
});
test('a wrapped part may only point at the own host', () => {
  const p = (url: string) => ({ v: 1, models: [{ id: 'x', type: 'ctc', languages: ['kn'], sampleRate: 16000, ctc: { blank: 0, space: ' ', frame: 0.02 }, files: { model: { parts: [{ path: 'a', size: 1, sha256: 'a'.repeat(64), wrapped: { url, size: 2 } }] }, vocab: { parts: [{ path: 'b', size: 1, sha256: 'b'.repeat(64) }] } } }] });
  for (const u of ['/_blob/abc', 'models/speech/abc.txt']) expect(() => readManifest(p(u))).not.toThrow();
  for (const u of ['//evil.example/a', 'https://evil.example/a', 'javascript:x', '../x', 'a/../../x', '/a?b']) expect(() => readManifest(p(u))).toThrow();
});
