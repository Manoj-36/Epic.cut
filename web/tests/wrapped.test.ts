import { describe, expect, it } from 'vitest';
// @ts-expect-error node is not part of the app's types
import { gzipSync } from 'node:zlib';
import { knowing } from '../src/core/wrapped';
// @ts-expect-error a tool, not typed
import { widen } from '../tools/speech-wrap.mjs';
const bytes = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 7919 + (i >> 3)) & 255);
/** A host that has only text, given in pieces of odd sizes. */
const host = (files: Record<string, Uint8Array>, asked: string[] = []): typeof fetch => async (u) => { const n = new URL(String(u), 'https://x.test/').pathname; asked.push(n); const b = files[n]; if (!b) return new Response('none', { status: 404 }); let i = 0; return new Response(new ReadableStream({ pull(c) { if (i >= b.length) { c.close(); return; } const k = 1 + ((i * 31) % 977); c.enqueue(b.slice(i, i + k)); i += k; } }), { headers: { 'content-type': 'text/plain' } }); };
describe('files that travel as text', () => {
  it('come out as they were, whatever the pieces', async () => { for (const n of [0, 1, 6, 7, 8, 9, 4099, 70001]) { const b = bytes(n), f = knowing(host({ '/m/a.onnx.txt': new Uint8Array(widen(gzipSync(b))) }), 'https://x.test/page/'); expect(new Uint8Array(await (await f('../m/a.onnx')).arrayBuffer())).toEqual(b); } });
  it('others are asked for as they are, and one without its text too', async () => { const asked: string[] = [], b = bytes(9), f = knowing(host({ '/a.json': b, '/b.bin': b }, asked), 'https://x.test/'); await f('a.json'); const r = await f('b.bin'); expect(asked).toEqual(['/a.json', '/b.bin.txt', '/b.bin']); expect(new Uint8Array(await r.arrayBuffer())).toEqual(b); });
  it('a host that is down says so', async () => { const f = knowing(async () => new Response('', { status: 503 }), 'https://x.test/'); expect((await f('b.bin')).status).toBe(503); });
});
