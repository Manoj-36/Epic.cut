// Export: draws every frame, encodes with the device's own encoder, writes MP4 or WebM.
import { AudioSample, AudioSampleSource, BufferTarget, Mp4OutputFormat, Output, StreamTarget, type StreamTargetChunk, VideoSample, VideoSampleSource, WavOutputFormat, WebMOutputFormat, canEncodeAudio, canEncodeVideo, type AudioCodec, type VideoCodec } from 'mediabunny';
import { projectDuration } from '../core/model.ts';
import { coverOf } from '../core/cover.ts';
import { allFonts } from './fonts.ts';
import { askAgain, wantFont } from './morefonts.ts';
import { standInsFor } from './standins.ts';
import { Mixer, RATE, audible } from './mixer.ts';
import type { ExportOptions } from './protocol.ts';
import { AUDIO_RATE, bitrateFor, frameSize } from './sizes.ts';
import { place } from './files.ts';
import type { Engine } from './worker.ts';

export interface ExportResult { blob: Blob | null; path: string | null; name: string; mime: string; width: number; height: number; codec: string; audio: string; seconds: number; frames: number }

export const exportProject = async (eng: Engine, o: ExportOptions, toDisk: boolean, progress: (v: { done: number; fps: number }) => void, cancelled: () => boolean): Promise<ExportResult> => {
  const p = eng.project!;
  await allFonts(eng.base); askAgain(); for (const t of p.tracks) for (const c of t.clips) if (c.text) wantFont(c.text.font); await standInsFor(p.tracks.flatMap((t) => t.clips.map((c) => c.text?.text ?? '')));
  const from = o.from ?? 0, to = Math.min(o.to ?? Infinity, projectDuration(p)), dur = to - from;
  if (dur <= 0) throw new Error('There is nothing on the timeline to export.');
  const [W, H] = frameSize(p.width, p.height, o.height);
  const stereo = { numberOfChannels: 2, sampleRate: RATE };
  const sound = audible(p).some((c) => c.start < to && c.start + c.dur > from && eng.medias.get(c.assetId!)?.audioReader);
  // WebM holds only Opus sound. Where the browser cannot write that (older iPhones), an MP4 with sound beats a silent WebM.
  const webm = o.format === 'webm' && (!sound || (await canEncodeAudio('opus', stereo)));

  let codec: VideoCodec | null = null;
  const rate = (c: string) => o.bitrate ?? bitrateFor(W, H, o.fps, c, o.quality);
  if (!o.audioOnly) {
    const order: VideoCodec[] = webm ? ['vp9', 'av1', 'vp8'] : [...new Set<VideoCodec>([o.codec, 'avc', 'hevc', 'av1', 'vp9'])];
    for (const c of order) if (await canEncodeVideo(c, { width: W, height: H, bitrate: rate(c) } as never)) { codec = c; break; }
    if (!codec) throw new Error(`This device cannot make a video of ${W} by ${H}. Choose a smaller size.`);
  }
  let ac: AudioCodec | null = null;
  if (o.audioOnly) ac = 'pcm-s16';
  else if (sound) {
    if (webm) ac = 'opus';
    else {
      if (!(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: RATE }))) { const { registerAacEncoder } = await import('@mediabunny/aac-encoder'); registerAacEncoder(); }
      ac = (await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: RATE })) ? 'aac' : 'opus';
    }
    if (ac === 'opus' && !(await canEncodeAudio('opus', { numberOfChannels: 2, sampleRate: RATE }))) ac = null;
  }

  // Write straight to private disk storage when there is any, so long videos never fill memory.
  let handle: FileSystemSyncAccessHandle | null = null;
  const ext = o.audioOnly ? 'wav' : webm ? 'webm' : 'mp4', path = `exports/${Date.now().toString(36)}.${ext}`;
  if (toDisk) try {
    const { dir, name } = await place(path, true);
    handle = await (await dir.getFileHandle(name, { create: true })).createSyncAccessHandle();
  } catch { handle = null; }
  const h = handle;
  const target = h ? new StreamTarget(new WritableStream<StreamTargetChunk>({ write(c) { if (h.write(c.data as Uint8Array<ArrayBuffer>, { at: c.position }) < c.data.byteLength) throw new DOMException('Storage is full', 'QuotaExceededError'); } }), { chunked: true, chunkSize: 4 * 2 ** 20 }) : new BufferTarget();
  const format = o.audioOnly ? new WavOutputFormat() : webm ? new WebMOutputFormat() : new Mp4OutputFormat({ fastStart: h ? 'reserve' : 'in-memory' });
  const out = new Output({ format, target });
  const vs = codec ? new VideoSampleSource({ codec, bitrate: rate(codec), keyFrameInterval: 2, latencyMode: 'quality', hardwareAcceleration: 'no-preference' } as never) : null;
  const as = ac ? new AudioSampleSource(ac.startsWith('pcm') ? { codec: ac } : { codec: ac, bitrate: AUDIO_RATE }) : null;

  const mixer = new Mixer((a) => eng.medias.get(a)?.audioReader ?? null);
  const total = codec ? Math.max(1, Math.round(dur * o.fps)) : 0;
  // The index goes to the front of the file, so it starts playing while it is still being sent somewhere.
  if (vs) out.addVideoTrack(vs, { frameRate: o.fps, maximumPacketCount: total + 16 });
  if (as) out.addAudioTrack(as, { maximumPacketCount: Math.ceil(dur * 110) + 200 });
  const t0 = performance.now();
  try {
    await out.start();
    let af = 0; const aEnd = Math.round(dur * RATE), BLOCK = 24000;
    const audioTo = async (sec: number) => {
      while (as && af < aEnd && af / RATE < sec) {
        const n = Math.min(BLOCK, aEnd - af), at = Math.round(from * RATE) + af;
        await mixer.prepare(p, at / RATE, n / RATE);
        const [l, r] = mixer.mix(p, at, n);
        const d = new Float32Array(n * 2); d.set(l, 0); d.set(r, n);
        const s = new AudioSample({ format: 'f32-planar', sampleRate: RATE, numberOfChannels: 2, numberOfFrames: n, timestamp: af / RATE, data: d } as never);
        await as.add(s); s.close();
        af += n;
        if (!codec) progress({ done: af / aEnd, fps: 0 });
      }
    };
    let last = 0;
    for (let i = 0; i < total; i++) {
      if (cancelled()) throw new Error('cancelled');
      const t = from + (i + 0.02) / o.fps; // just inside the frame, so rounding never shows the one before
      const cover = i === 0 && from < 1e-3 ? coverOf(p) : null, q = cover?.p ?? p, at = cover?.t ?? t; // the first picture of the file is the cover
      eng.warm(q, at, true);
      await eng.exact(q, at, undefined, false, W, H);
      await audioTo(i / o.fps + 0.6);
      eng.comp.render(q, at, eng.pics, W, H, W, H, false);
      const s = new VideoSample(eng.comp.canvas, { timestamp: i / o.fps, duration: 1 / o.fps });
      await vs!.add(s); s.close();
      const n = performance.now();
      if (n - last > 120) { last = n; progress({ done: (i + 1) / total, fps: ((i + 1) * 1000) / (n - t0) }); }
    }
    await audioTo(Infinity);
    if (cancelled()) throw new Error('cancelled');
    await out.finalize();
  } catch (e) { await out.cancel().catch(() => {}); if (h) { h.close(); const { dir, name } = await place(path, false); await dir.removeEntry(name).catch(() => {}); } throw e; }
  const mime = o.audioOnly ? 'audio/wav' : webm ? 'video/webm' : 'video/mp4';
  let blob: Blob | null = null;
  if (h) { h.flush(); h.close(); } else blob = new Blob([(target as BufferTarget).buffer!], { type: mime });
  progress({ done: 1, fps: 0 });
  return { blob, path: h ? path : null, name: `${p.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'Epic Cut'}.${ext}`, mime, width: W, height: H, codec: codec ?? '', audio: ac ?? '', seconds: (performance.now() - t0) / 1000, frames: total };
};
