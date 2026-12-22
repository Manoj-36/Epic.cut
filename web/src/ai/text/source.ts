// Frames of a video file for the reader: a walk through the whole file, then single frames asked for in mostly rising order.
import { ALL_FORMATS, BlobSource, CanvasSink, Input, type InputVideoTrack, type WrappedCanvas } from 'mediabunny';

export class VideoReader {
  private it: AsyncGenerator<WrappedCanvas, void, unknown> | null = null; private at = Infinity; private width = 0; private now: WrappedCanvas | null = null; private ahead: WrappedCanvas | null = null;
  private constructor(private track: InputVideoTrack, readonly duration: number, readonly w: number, readonly h: number, private input: Input) {}
  static async open(file: Blob) {
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS }), track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error('There is no picture in this file.');
    return new VideoReader(track, await input.computeDuration(), track.displayWidth, track.displayHeight, input);
  }
  private sink(width: number, pool: number) { const w = Math.min(this.w, Math.round(width / 2) * 2); return new CanvasSink(this.track, { width: w, height: Math.round((w * this.h) / this.w / 2) * 2, fit: 'fill', poolSize: pool }); }
  async walk(width: number, each: (c: OffscreenCanvas, t: number) => void) { for await (const f of this.sink(width, 2).canvases()) each(f.canvas as OffscreenCanvas, f.timestamp); }
  /** The frame showing at `t`. Close, rising times share one run of the decoder. */
  async frame(t: number, width: number): Promise<OffscreenCanvas | null> {
    if (!this.it || width !== this.width || t < this.at || t > this.at + 1.5) { await this.it?.return(); this.width = width; this.it = this.sink(width, 4).canvases(Math.max(0, t)); this.now = this.ahead = null; }
    for (;;) {
      if (!this.ahead) { const n = await this.it.next(); if (n.done) break; this.ahead = n.value; }
      if (this.now && this.ahead.timestamp > t + 1e-4) break;
      this.now = this.ahead; this.ahead = null;
    }
    this.at = this.now?.timestamp ?? t;
    return (this.now?.canvas as OffscreenCanvas) ?? null;
  }
  async close() { await this.it?.return(); this.input.dispose(); }
}
