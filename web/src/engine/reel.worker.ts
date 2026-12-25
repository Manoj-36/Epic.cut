/// <reference lib="webworker" />
// Records one camera or one microphone to the browser's own disk space, in files of a few minutes, on a thread of its own.
// Every picture and every piece of sound knows when it was taken. From that, and from when it arrives at the earliest, each
// gets its place on the computer's one clock, so all devices fit together without anybody clapping. File number n begins at
// second n x `every` of the recording and runs `lap` seconds into the next one. A file is in order at every moment: a closed
// tab or an empty battery costs the last second at most: a piece is on the disk every 0.8 s.
import { AudioSample, AudioSampleSource, Mp4OutputFormat, Output, StreamTarget, type StreamTargetChunk, type VideoCodec, VideoSample, VideoSampleSource, canEncodeVideo } from 'mediabunny';
import { EAR } from '../core/podcast/first.ts';
import { Peaks } from './analyze.ts';
import { place } from './files.ts';
declare const self: DedicatedWorkerGlobalScope;
export interface ReelJob { taken: ReadableStream<VideoFrame | AudioData>; video: boolean; path: string /* without number and ending */; every: number; lap: number; width: number; height: number }
export type ReelAsk = ReelJob | { from: number /* the clock's ms at which the recording begins */ } | { to: number };
export type ReelTold = { warm: true } | { file: number; name: string; soon: number /* seconds by which the file really begins sooner, known once it is over */ } | { over: number /* files */ } | { bad: string } | { late: number /* pictures left out because the computer is busy */ } | { loud: number[] /* 50 a second, as for the waveform */; at: number /* second of the recording of the first one */; /** The same stretch of sound, EAR samples a second. */ sound: Float32Array<ArrayBuffer>; since: number };
const say = (m: ReelTold) => self.postMessage(m), clock = () => performance.timeOrigin + performance.now(), number = (n: number) => String(n + 1).padStart(3, '0');

interface Film { no: number; name: string; out: Output; at: number; add: (d: VideoFrame | AudioData, t: number) => Promise<void>; busy: number; off: number; best: number; next: number; end: FileSystemSyncAccessHandle }
let job: ReelJob, codec: VideoCodec | null = null, from = Infinity, to = Infinity, off = Infinity, films: Film[] = [], made = 0, late = 0, ended = false;
const film = async (no: number): Promise<Film> => {
  const name = `${job.path.split('/').at(-1)} ${number(no)}.${job.video ? 'mp4' : 'm4a'}`, { dir } = await place(`${job.path}`, true), end = await (await dir.getFileHandle(name, { create: true })).createSyncAccessHandle(); end.truncate(0);
  const target = new StreamTarget(new WritableStream<StreamTargetChunk>({ write: (c) => { const n = end.write(c.data as Uint8Array<ArrayBuffer>, { at: c.position }); end.flush(); if (n < c.data.byteLength) throw new DOMException('Storage is full', 'QuotaExceededError'); } })), out = new Output({ format: new Mp4OutputFormat({ fastStart: 'fragmented', minimumFragmentDuration: 0.5 }), target });
  let add: Film['add'];
  if (job.video) { const s = new VideoSampleSource({ codec: codec!, bitrate: Math.min(8e6, Math.max(6e5, job.width * job.height * 4)), keyFrameInterval: 0.8, latencyMode: 'realtime' }); out.addVideoTrack(s); add = async (d, t) => { const v = new VideoSample(d as VideoFrame, { timestamp: t }); try { await s.add(v); } finally { v.close(); } }; }
  else { const s = new AudioSampleSource({ codec: 'opus', bitrate: 160000 }); out.addAudioTrack(s); add = async (d, t) => { const v = new AudioSample(d as AudioData); v.setTimestamp(t); try { await s.add(v); } finally { v.close(); } }; }
  await out.start(); made = Math.max(made, no + 1); return { no, name, out, at: no * job.every, add, busy: 0, off, best: Infinity, next: -1, end };
};
const close = async (f: Film) => { films = films.filter((x) => x !== f); await f.out.finalize().catch(() => {}); f.end.close(); if (f.best < Infinity) off = f.best; say({ file: f.no, name: f.name, soon: f.best < Infinity ? f.off - f.best : 0 }); };
/** How loud a microphone is, for the meters and for choosing the camera while it records. */
let ear: Peaks | null = null, wave = new Float32Array(0), few: number[] = [], part = 0, sum = 0, many = 0;
const listen = (d: AudioData, end: number) => {
  ear ??= new Peaks(d.sampleRate); if (wave.length !== d.numberOfFrames) wave = new Float32Array(d.numberOfFrames); d.copyTo(wave, { planeIndex: 0, format: 'f32-planar' }); ear.push(wave, wave);
  const step = EAR / d.sampleRate; for (let i = 0; i < wave.length; i++) { sum += wave[i]; many++; part += step; if (part >= 1) { part -= 1; few.push(sum / many); sum = many = 0; } }
  if (ear.peaks.length >= 5) { const sound = Float32Array.from(few), since = end - few.length / EAR; few = []; self.postMessage({ loud: ear.peaks, at: Math.max(0, end - ear.peaks.length / 50), sound, since } satisfies ReelTold, [sound.buffer]); ear.peaks = []; }
};
const run = async () => {
  if (job.video) for (const c of ['avc', 'vp9', 'vp8'] as VideoCodec[]) if (await canEncodeVideo(c, { width: job.width, height: job.height, bitrate: 4e6 })) { codec = c; break; }
  if (job.video && !codec) throw new Error('This computer cannot pack a video.');
  const r = job.taken.getReader(); let first = 0, seen = 0;
  for (;;) {
    const { value: d, done } = await r.read(); if (done || !d) break;
    const long = job.video ? 0 : (d as AudioData).numberOfFrames / (d as AudioData).sampleRate, here = clock() / 1000 - d.timestamp / 1e6 - long; off = Math.min(off, here);
    for (const f of films) f.best = Math.min(f.best, here);
    // Half a second of listening tells how long a picture is on its way at least.
    first ||= clock(); if (!seen && clock() - first > 500) { seen = 1; say({ warm: true }); }
    const now = d.timestamp / 1e6 + off - from / 1000; if (!(now + long > 0) || clock() < from) { d.close(); continue; }
    if (d.timestamp / 1e6 + off > to / 1000) { d.close(); break; }
    if (!job.video) listen(d as AudioData, now + long);
    const no = Math.max(0, Math.floor(now / job.every)); if (no >= made) films.push(await film(no));
    for (const f of [...films]) {
      if (now > f.at + job.every + job.lap) { await close(f); continue; } if (now < f.at) continue;
      let t = d.timestamp / 1e6 + f.off - from / 1000 - f.at; if (t < 0) t = 0; // the way a picture takes is fixed for each file, so nothing jumps in it
      if (!job.video) { if (f.next >= 0 && Math.abs(t - f.next) < 0.04) t = f.next; else if (t < f.next) continue; f.next = t + long; } else { if (t <= f.next) continue; if (f.busy > 12) { late++; if (late % 30 === 1) say({ late }); continue; } f.next = t; }
      f.busy++; const copy = d.clone(); const p = f.add(copy, t).finally(() => { f.busy--; copy.close(); }); if (job.video) p.catch(fail); else await p;
    }
    d.close();
  }
  ended = true; for (const f of [...films]) await close(f); say({ over: made });
};
const fail = (x: Error) => { if (ended) return; ended = true; for (const f of films) try { f.end.close(); } catch { /* closed */ } films = []; say({ bad: x?.name === 'QuotaExceededError' ? 'full' : String(x?.message ?? x) }); };
self.onmessage = (e: MessageEvent<ReelAsk>) => { const m = e.data; if ('taken' in m) { job = m; run().catch(fail); } else if ('from' in m) from = m.from; else to = m.to; };
