// Export: draws every frame, encodes with the device's own encoder, writes MP4 or WebM.
import { AudioSample, AudioSampleSource, BufferTarget, Mp4OutputFormat, Output, StreamTarget, type StreamTargetChunk, VideoSample, VideoSampleSource, WavOutputFormat, WebMOutputFormat, canEncodeAudio, canEncodeVideo, type AudioCodec, type VideoCodec } from 'mediabunny';
import { projectDuration } from '../core/model.ts';
import { loadFonts } from './fonts.ts';
import { Mixer, RATE, audible } from './mixer.ts';
import type { ExportOptions } from './protocol.ts';
import type { Engine } from './worker.ts';

export interface ExportResult { blob: Blob | null; path: string | null; name: string; mime: string; width: number; height: number; codec: string; audio: string; seconds: number; frames: number }

/** Bits per second for a good-looking picture, by size, rate and codec. */
export const bitrateFor = (w: number, h: number, fps: number, codec: string, q: number) => Math.round(w * h * Math.pow(fps / 30, 0.7) * (codec === 'avc' ? 0.16 : codec === 'hevc' || codec === 'vp9' ? 0.105 : 0.085) * 30 * (0.35 + q * 1.3));

const FILE = 'export.tmp';

export const exportProject = async (eng: Engine, o: ExportOptions, toDisk: boolean, progress: (v: { done: number; fps: number }) => void, cancelled: () => boolean): Promise<ExportResult> => {
  const p = eng.project!;
  await loadFonts(eng.base);
  const from = o.from ?? 0, to = Math.min(o.to ?? Infinity, projectDuration(p)), dur = to - from;
  if (dur <= 0) throw new Error('There is nothing on the timeline to export.');
  const k = o.height / Math.min(p.width, p.height);
  const W = Math.round((p.width * k) / 2) * 2, H = Math.round((p.height * k) / 2) * 2;
  const webm = o.format === 'webm';

  let codec: VideoCodec | null = null;
  if (!o.audioOnly) {
    const order: VideoCodec[] = webm ? ['vp9', 'av1', 'vp8'] : [...new Set<VideoCodec>([o.codec, 'avc', 'hevc', 'av1', 'vp9'])];
    for (const c of order) if (await canEncodeVideo(c, { width: W, height: H, bitrate: bitrateFor(W, H, o.fps, c, o.quality) } as never)) { codec = c; break; }
    if (!codec) throw new Error(`This device cannot encode ${W} by ${H} video. Try a smaller size.`);
  }
  const sound = audible(p).some((c) => c.start < to && c.start + c.dur > from && eng.medias.get(c.assetId!)?.audioReader);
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
  if (toDisk) try {
    const root = await navigator.storage.getDirectory();
    handle = await (await root.getFileHandle(FILE, { create: true })).createSyncAccessHandle();
    handle.truncate(0);
  } catch { handle = null; }
  const h = handle;
  const target = h ? new StreamTarget(new WritableStream<StreamTargetChunk>({ write(c) { h.write(c.data as Uint8Array<ArrayBuffer>, { at: c.position }); } }), { chunked: true, chunkSize: 4 * 2 ** 20 }) : new BufferTarget();
  const format = o.audioOnly ? new WavOutputFormat() : webm ? new WebMOutputFormat() : new Mp4OutputFormat({ fastStart: h ? false : 'in-memory' });
  const out = new Output({ format, target });
  const vs = codec ? new VideoSampleSource({ codec, bitrate: bitrateFor(W, H, o.fps, codec, o.quality), keyFrameInterval: 1, latencyMode: 'quality', hardwareAcceleration: 'no-preference' } as never) : null;
  const as = ac ? new AudioSampleSource(ac.startsWith('pcm') ? { codec: ac } : { codec: ac, bitrate: 192000 }) : null;
  if (vs) out.addVideoTrack(vs, { frameRate: o.fps });
  if (as) out.addAudioTrack(as);

  const mixer = new Mixer((a) => eng.medias.get(a)?.audioReader ?? null);
  const total = codec ? Math.max(1, Math.round(dur * o.fps)) : 0;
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
      eng.warm(p, t, true);
      await eng.exact(p, t);
      await audioTo(i / o.fps + 0.6);
      eng.comp.render(p, t, eng.pics, W, H);
      const s = new VideoSample(eng.comp.canvas, { timestamp: i / o.fps, duration: 1 / o.fps });
      await vs!.add(s); s.close();
      const n = performance.now();
      if (n - last > 120) { last = n; progress({ done: (i + 1) / total, fps: ((i + 1) * 1000) / (n - t0) }); }
    }
    await audioTo(Infinity);
    if (cancelled()) throw new Error('cancelled');
    await out.finalize();
  } catch (e) { await out.cancel().catch(() => {}); h?.close(); throw e; }
  const mime = o.audioOnly ? 'audio/wav' : webm ? 'video/webm' : 'video/mp4';
  const ext = o.audioOnly ? 'wav' : webm ? 'webm' : 'mp4';
  let blob: Blob | null = null;
  if (h) { h.flush(); h.close(); } else blob = new Blob([(target as BufferTarget).buffer!], { type: mime });
  progress({ done: 1, fps: 0 });
  return { blob, path: h ? FILE : null, name: `${p.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'Epic Cut'}.${ext}`, mime, width: W, height: H, codec: codec ?? '', audio: ac ?? '', seconds: (performance.now() - t0) / 1000, frames: total };
};
