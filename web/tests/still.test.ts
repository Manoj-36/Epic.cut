import { afterEach, expect, test, vi } from 'vitest';
import { settle, still } from '../src/engine/still.ts';
// The chip of an Android phone may draw the next picture into the one it handed out: kept pictures must be our own.
class Pic { closed = false; displayWidth = 4; displayHeight = 2; duration = 33; timestamp: number; constructor(public of: unknown, o: { timestamp: number }) { this.timestamp = o.timestamp; } close() { this.closed = true; } }
const drawn: unknown[] = [];
const fake = (ua: string) => { vi.stubGlobal('navigator', { userAgent: ua }); vi.stubGlobal('VideoFrame', Pic); vi.stubGlobal('OffscreenCanvas', class { width = 0; height = 0; getContext() { return { canvas: this, drawImage: (f: unknown) => drawn.push(f) }; } }); };
afterEach(() => { vi.unstubAllGlobals(); drawn.length = 0; });
test('elsewhere the picture itself is used', () => { fake('Mozilla/5.0 (iPhone)'); const f = new Pic(0, { timestamp: 7 }) as unknown as VideoFrame; expect(still(f)).toBe(f); expect(drawn.length).toBe(0); });
test('on Android a copy takes its place at once, with the same time', () => { fake('Mozilla/5.0 (Linux; Android 14)'); const f = new Pic(0, { timestamp: 7 }), g = still(f as unknown as VideoFrame) as unknown as Pic; expect(g).not.toBe(f); expect(g.timestamp).toBe(7); expect(f.closed).toBe(true); expect(drawn).toEqual([f]); });
test('a borrowed way of reading gets such pictures too, once', () => { fake('Mozilla/5.0 (Linux; Android 14)'); let out: ((f: unknown) => void) | null = null; const Own = class { constructor(o: { output: (f: unknown) => void }) { out = o.output; } }; vi.stubGlobal('VideoDecoder', Own); settle(); const One = VideoDecoder; settle(); expect(VideoDecoder).toBe(One); const got: unknown[] = []; new VideoDecoder({ output: (f) => got.push(f), error: () => {} }); const f = new Pic(0, { timestamp: 9 }); out!(f); expect(f.closed).toBe(true); expect((got[0] as Pic).timestamp).toBe(9); });
