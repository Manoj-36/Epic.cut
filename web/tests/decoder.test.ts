// Chrome on Android: a video decoder that is reset before its first picture has come out never gives one again.
// A stand-in that behaves the same way shows that a paused jump gets its picture, and that no decoder is left open.
import { afterEach, beforeEach, expect, test } from 'vitest';
import { FrameSource, type Media } from '../src/engine/media.ts';

const FPS = 30, GOP = 30, N = 300, US = 1e6 / FPS;
class Picture { static open = 0; done = false; duration = US; constructor(readonly timestamp: number) { Picture.open++; } close() { if (!this.done) { this.done = true; Picture.open--; } } }
/** Gives each picture `delay` ms after it went in. Silent for good once reset while something had gone in and nothing had come out. */
class Decoder {
  static made = 0; static open = 0; static most = 0; static resets = 0; static delay = 5; static strict = true;
  state = 'unconfigured'; decodeQueueSize = 0; ondequeue: (() => void) | null = null;
  private given = 0; private came = 0; private silent = false; private run = 0;
  constructor(private o: { output(f: Picture): void; error(e: Error): void }) { Decoder.made++; Decoder.most = Math.max(Decoder.most, ++Decoder.open); }
  configure() { this.state = 'configured'; }
  decode(k: { timestamp: number }) {
    if (this.state !== 'configured') throw new Error('not set up');
    this.given++; const r = this.run;
    setTimeout(() => { if (r !== this.run || this.silent) return; this.came++; this.o.output(new Picture(k.timestamp)); this.ondequeue?.(); }, Decoder.delay);
  }
  async flush() { await new Promise((ok) => setTimeout(ok, Decoder.delay + 1)); }
  reset() { Decoder.resets++; this.run++; if (Decoder.strict && this.given && !this.came) this.silent = true; this.given = this.came = 0; this.state = 'unconfigured'; }
  close() { this.run++; this.state = 'closed'; Decoder.open--; }
}
const packet = (i: number) => (i < 0 || i >= N ? null : { timestamp: i / FPS, microsecondTimestamp: Math.round(i * US), sequenceNumber: i, toEncodedVideoChunk: () => ({ timestamp: Math.round(i * US) }) });
const at = (t: number) => Math.min(N - 1, Math.floor(t * FPS + 1e-6));
const soon = async <T,>(v: T) => { await new Promise((ok) => setTimeout(ok, 1)); return v; };
const media = () => ({
  info: { id: 'a', width: 640, height: 360, fps: FPS }, first: 0, base: 0, lag: 4, speed: 0, closed: false, readers: new Set(), strip: { add() {} }, config: { codec: 'x' },
  packets: { getPacket: (t: number) => soon(packet(at(t))), getKeyPacket: (t: number) => soon(packet(at(t) - (at(t) % GOP))), getFirstKeyPacket: () => soon(packet(0)), getFirstPacket: () => soon(packet(0)), getNextPacket: (p: { sequenceNumber: number }) => soon(packet(p.sequenceNumber + 1)), getNextKeyPacket: (p: { sequenceNumber: number }) => soon(packet((Math.floor(p.sequenceNumber / GOP) + 1) * GOP)) },
}) as unknown as Media;
const nap = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

const real = (globalThis as { VideoDecoder?: unknown }).VideoDecoder;
beforeEach(() => { Object.assign(Decoder, { made: 0, open: 0, most: 0, resets: 0, delay: 5, strict: true }); Picture.open = 0; (globalThis as { VideoDecoder?: unknown }).VideoDecoder = Decoder; });
afterEach(() => { (globalThis as { VideoDecoder?: unknown }).VideoDecoder = real; });
const shown = (s: FrameSource, t: number) => { const b = s.best(t); return b ? at(b.ts) : null; };

test('a paused jump past a later keyframe, before the first picture, still shows its picture', async () => {
  Decoder.delay = 60; const s = new FrameSource(media());
  s.want(0); await nap(30); // the file is open and fed, nothing has come out
  const t0 = performance.now(); await s.exact(3.5);
  expect(shown(s, 3.5)).toBe(105); expect(performance.now() - t0).toBeLessThan(3000);
  s.close(); expect(Decoder.open).toBe(0); await nap(80); expect(Picture.open).toBe(0);
});
test('many jumps in a row end at the last one, with one decoder open at a time', async () => {
  Decoder.delay = 40; const s = new FrameSource(media());
  for (let i = 0; i < 25; i++) { s.want((i * 1.37) % 9); await nap(12); }
  const made = Decoder.made; await s.exact(6.2);
  expect(shown(s, 6.2)).toBe(186); expect(Decoder.most).toBe(1); expect(made).toBeLessThanOrEqual(26);
  const rest = Decoder.made; await nap(300); expect(Decoder.made).toBe(rest); // no chain of successors while it rests
  s.close(); expect(Decoder.open).toBe(0);
});
test('once pictures come out, jumps keep the decoder they have', async () => {
  const s = new FrameSource(media());
  for (const t of [0, 5, 2, 8, 1.2]) { await s.exact(t); expect(shown(s, t)).toBe(at(t)); }
  expect(Decoder.made).toBe(1); expect(Decoder.resets).toBeGreaterThanOrEqual(4);
  s.close(); expect(Decoder.open).toBe(0);
});
test('a file that cannot be read any more leaves no decoder open', async () => {
  const m = media(), s = new FrameSource(m); await s.exact(5);
  (m.packets as unknown as { getKeyPacket(): Promise<never> }).getKeyPacket = () => Promise.reject(new Error('gone'));
  s.want(1); await nap(50); expect(Decoder.open).toBe(0); s.close(); expect(Decoder.open).toBe(0);
});
