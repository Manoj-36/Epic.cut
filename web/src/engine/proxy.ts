// Light copies. A phone takes long to jump around in 4K video or in video with few keyframes. While nothing else
// is going on, the engine writes a small copy where every picture is a keyframe and uses it for playing and
// scrubbing. Paused pictures and exports always come from the original. Copies live in private storage on the device.
import { BufferTarget, Mp4OutputFormat, Output, StreamTarget, type StreamTargetChunk, VideoSample, VideoSampleSource, canEncodeVideo } from 'mediabunny';
import type { Device } from './device.ts';
import { FrameSource, Media, tune } from './media.ts';

export const PROXY_DIR = 'light';
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const folder = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(PROXY_DIR, { create: true });

export class Proxies {
  private queue: Media[] = [];
  private stopped = new Set<Media>();
  private running = false;
  constructor(private idle: () => boolean, private device: () => Device, private tell: (asset: string, done: number) => void) {}

  /** Pictures a second this file decodes at, measured if possible, guessed from the device if not. */
  private speed(m: Media) {
    if (m.speed) return m.speed;
    const d = this.device(), full = d.decode || { low: 55, mid: 120, high: 260 }[d.tier];
    return (full * 2073600) / Math.max(2e5, m.info.width * m.info.height) * (m.info.codec === 'avc' || d.tier === 'high' ? 1 : 0.7);
  }

  async worth(m: Media) {
    const { info } = m;
    if (m.proxy || !m.packets || info.builtin || info.duration > 1200 || info.duration < 0.5) return false;
    const gop = await m.measure(), fps = info.fps || 30, v = this.speed(m);
    return v < fps * 1.8 || (gop * fps) / v > 0.5 || (info.width * info.height > 3.7e6 && this.device().tier !== 'high');
  }

  /** Picks up a copy made earlier, or queues one if this file needs it. */
  async consider(m: Media, force = false) {
    if (m.proxy || !m.packets || this.queue.includes(m)) return;
    try {
      const f = await (await (await folder()).getFileHandle(`${m.info.id}.mp4`)).getFile();
      if (f.size > 0) { await this.attach(m, f); return; }
    } catch { /* none yet, unfinished, or no private storage */ }
    if (this.stopped.has(m) || (!force && !(await this.worth(m)))) return;
    this.queue.push(m);
    void this.run();
  }

  private async attach(m: Media, f: Blob) {
    const p = await Media.open(f, m.info.name, `light-${m.info.id}`);
    p.info.rotation = m.info.rotation; p.info.fps = m.info.fps;
    // Times inside the copy equal clip times of the original.
    p.first = m.first; p.base = 0; p.gop = 1 / (m.info.fps || 30);
    if (this.stopped.has(m)) { p.close(); return; }
    m.proxy = p;
    this.tell(m.info.id, 1);
  }

  async drop(m: Media) { this.stopped.add(m); this.queue = this.queue.filter((x) => x !== m); try { await (await folder()).removeEntry(`${m.info.id}.mp4`); } catch { /* there was none */ } }

  private async run() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length) {
        while (!this.idle()) { await sleep(500); if (!this.queue.length) return; }
        const m = this.queue[0];
        try { await this.make(m); } catch (e) { console.info('light copy', m.info.name, e); this.tell(m.info.id, -1); }
        this.queue = this.queue.filter((x) => x !== m);
      }
    } finally { this.running = false; }
  }

  private async make(m: Media) {
    const side = tune.limits.proxy, turned = m.info.rotation % 180 !== 0, w0 = turned ? m.info.height : m.info.width, h0 = turned ? m.info.width : m.info.height;
    const s = Math.min(1, side / Math.min(w0, h0)), w = Math.max(16, Math.round((w0 * s) / 2) * 2), h = Math.max(16, Math.round((h0 * s) / 2) * 2);
    const bitrate = Math.round(w * h * 30 * 0.5), size = (bitrate * m.info.duration) / 8;
    if (!(await canEncodeVideo('avc', { width: w, height: h, bitrate } as never))) throw new Error('no encoder');
    const room = await navigator.storage?.estimate?.().catch(() => null);
    if (room?.quota && room.quota - (room.usage ?? 0) < size * 4) throw new Error('not enough space');
    let handle: FileSystemSyncAccessHandle | null = null, file: FileSystemFileHandle | null = null;
    try { file = await (await folder()).getFileHandle(`${m.info.id}.mp4`, { create: true }); handle = await file.createSyncAccessHandle(); handle.truncate(0); } catch { if (size > 48 * 2 ** 20) throw new Error('no private storage'); }
    const hd = handle, target = hd ? new StreamTarget(new WritableStream<StreamTargetChunk>({ write(c) { hd.write(c.data as Uint8Array<ArrayBuffer>, { at: c.position }); } }), { chunked: true, chunkSize: 2 ** 20 }) : new BufferTarget();
    const out = new Output({ format: new Mp4OutputFormat({ fastStart: hd ? false : 'in-memory' }), target });
    const enc = new VideoSampleSource({ codec: 'avc', bitrate, keyFrameInterval: 0, latencyMode: 'realtime' } as never);
    out.addVideoTrack(enc);
    const cv = new OffscreenCanvas(w, h), x = cv.getContext('2d', { alpha: false })!;
    let src: FrameSource | null = null, last = -1, ok = false;
    try {
      await out.start();
      const quit = () => this.stopped.has(m);
      outer: for (;;) {
        // Give the decoder back while the person is playing or dragging, and carry on from the same picture later.
        while (!this.idle()) { if (quit()) return; await sleep(400); }
        src = new FrameSource(m, 1);
        for await (const { f, ts } of src.all(Math.max(0, last))) {
          if (quit()) return;
          if (ts <= last + 0.001) continue;
          x.drawImage(f, 0, 0, w, h);
          const o = new VideoSample(cv, { timestamp: ts, duration: 1 / (m.info.fps || 30) });
          await enc.add(o, { keyFrame: true }); o.close();
          last = ts;
          this.tell(m.info.id, Math.min(0.99, ts / m.info.duration));
          if (!this.idle()) { src.close(); src = null; continue outer; }
        }
        break;
      }
      if (last < m.info.duration - 1) throw new Error('stopped early');
      await out.finalize();
      ok = true;
    } finally {
      src?.close();
      if (!ok) await out.cancel().catch(() => {});
      if (hd) { hd.flush(); hd.close(); }
      if (!ok && file) await (await folder()).removeEntry(file.name).catch(() => {});
    }
    await this.attach(m, file && hd ? await file.getFile() : new Blob([(target as BufferTarget).buffer!], { type: 'video/mp4' }));
  }
}
