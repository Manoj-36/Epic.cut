// Frames of a video file for the reader: a walk through the whole file, then single frames asked for in mostly rising order.
import { ALL_FORMATS, BlobSource, Input, type InputVideoTrack, type VideoSample, VideoSampleSink } from 'mediabunny';
import { settle } from '../../engine/still.ts';

export class VideoReader {
  private it: AsyncGenerator<VideoSample, void, unknown> | null = null; private at = Infinity; private now: VideoSample | null = null; private ahead: VideoSample | null = null; private x: OffscreenCanvasRenderingContext2D | null = null; private sink: VideoSampleSink;
  private constructor(track: InputVideoTrack, readonly duration: number, readonly w: number, readonly h: number, private input: Input) { this.sink = new VideoSampleSink(track); }
  static async open(file: Blob) {
    settle();
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS }), track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error('There is no picture in this file.');
    return new VideoReader(track, await input.computeDuration(), track.displayWidth, track.displayHeight, input);
  }
  /** One frame on a canvas kept in ordinary memory, because its pixels are read at once. */
  private draw(s: VideoSample, width: number): OffscreenCanvas {
    const w = Math.min(this.w, Math.round(width / 2) * 2), h = Math.round((w * this.h) / this.w / 2) * 2;
    if (!this.x || this.x.canvas.width !== w || this.x.canvas.height !== h) this.x = new OffscreenCanvas(w, h).getContext('2d', { alpha: false, willReadFrequently: true })!;
    s.draw(this.x, 0, 0, w, h); return this.x.canvas;
  }
  async walk(width: number, wants: (t: number) => boolean, each: (c: OffscreenCanvas, t: number) => void) { for await (const s of this.sink.samples()) { if (wants(s.timestamp)) each(this.draw(s, width), s.timestamp); s.close(); } }
  private drop() { this.now?.close(); this.ahead?.close(); this.now = this.ahead = null; }
  /** The frame showing at `t`. Close, rising times share one run of the decoder. */
  async frame(t: number, width: number): Promise<OffscreenCanvas | null> {
    if (!this.it || t < this.at || t > this.at + 1.5) { await this.it?.return(); this.drop(); this.it = this.sink.samples(Math.max(0, t)); }
    for (;;) {
      if (!this.ahead) { const n = await this.it.next(); if (n.done) break; this.ahead = n.value; }
      if (this.now && this.ahead.timestamp > t + 1e-4) break;
      this.now?.close(); this.now = this.ahead; this.ahead = null;
    }
    this.at = this.now?.timestamp ?? t;
    return this.now && this.draw(this.now, width);
  }
  async close() { await this.it?.return(); this.drop(); this.input.dispose(); }
}
