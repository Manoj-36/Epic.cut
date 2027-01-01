import { expect, test } from 'vitest';
import { gzipSync, zlibSync } from 'fflate';
import { gunzip, inflate } from '../src/core/unzip.ts';

const some = Uint8Array.from({ length: 900_000 }, (_, i) => (i * i) >> 7), same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
test('zipped bytes come out whole, others as they went in', async () => {
  expect(same(await gunzip(new Uint8Array(gzipSync(some))), some)).toBe(true); expect(await gunzip(some)).toBe(some);
  expect(same(await inflate(new Uint8Array(zlibSync(some)), some.length), some)).toBe(true);
});
test('a browser that hands over too little is not believed', async () => {
  const was = globalThis.DecompressionStream;
  globalThis.DecompressionStream = class { readable; writable; constructor() { const t = new TransformStream({ transform() { /* swallows it */ }, flush(c) { c.enqueue(some.slice(0, 1000)); } }); this.readable = t.readable; this.writable = t.writable; } } as unknown as typeof DecompressionStream;
  try { expect(same(await gunzip(new Uint8Array(gzipSync(some))), some)).toBe(true); expect(same(await inflate(new Uint8Array(zlibSync(some)), some.length), some)).toBe(true); } finally { globalThis.DecompressionStream = was; }
});
