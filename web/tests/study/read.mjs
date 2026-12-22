// Reads a video into the study's small copies with ffmpeg, the way the browser does with its own decoder.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import v8 from 'node:v8';
import { bigOf, moment, smallSize } from '../../src/engine/frames.ts';
export const info = (f) => { const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,avg_frame_rate:format=duration', '-of', 'json', f])), v = j.streams.find((s) => s.codec_type === 'video'), [a, b] = v.avg_frame_rate.split('/').map(Number); return { width: v.width, height: v.height, fps: a / b, duration: +j.format.duration, sound: j.streams.some((s) => s.codec_type === 'audio') }; };
/** With EPIC_KEEP set to a folder, what was read is kept there, so tuning the rules does not decode again. */
export const read = (f, rate = 31) => {
  const keep = process.env.EPIC_KEEP && `${process.env.EPIC_KEEP}/${f.split('/').pop()}.bin`;
  if (keep && fs.existsSync(keep) && fs.statSync(keep).mtimeMs > fs.statSync(f).mtimeMs) return v8.deserialize(fs.readFileSync(keep));
  const r = decode(f, rate); if (keep) fs.writeFileSync(keep, v8.serialize(r)); return r;
};
const decode = (f, rate) => {
  const i = info(f), z = smallSize(i.width / i.height), b = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-map', '0:v:0', '-vf', `scale=${z.w}:${z.h}:flags=area,format=rgba`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'], { maxBuffer: 4e9 });
  const n = z.w * z.h * 4, fs = []; let next = -1;
  for (let k = 0; (k + 1) * n <= b.length; k++) { const t = k / i.fps; if (t < next) continue; next = Math.max(t, next < 0 ? t : next) + 0.98 / rate - 0.002; fs.push(moment(b.subarray(k * n, (k + 1) * n), z, t, fs.at(-1))); }
  // The larger looks, a few times a second.
  const bw = 480, bh = Math.round((bw * i.height) / i.width / 2) * 2, every = Math.max(1, Math.round(i.fps / 8)), g = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-map', '0:v:0', '-vf', `select='not(mod(n\\,${every}))',scale=${bw}:${bh}:flags=area,format=gray`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'], { maxBuffer: 4e9 }), big = [];
  for (let k = 0; (k + 1) * bw * bh <= g.length; k++) big.push(bigOf(new Uint8Array(g.subarray(k * bw * bh, (k + 1) * bw * bh)), bw, bh, (k * every) / i.fps));
  return { i, z, fs, big };
};
export const beatsOf = async (f) => { const { Peaks } = await import('../../src/engine/analyze.ts'); const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], { maxBuffer: 1e9 }), x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))), p = new Peaks(48000); for (let i = 0; i < x.length; i += 4096) p.push(x.subarray(i, i + 4096), x.subarray(i, i + 4096)); return p.beats(); };
