// Frames of a video through ffmpeg, in the shape the text reader wants.
import { execFileSync, spawn } from 'node:child_process';
export const openVideo = (file, width = 480) => {
  const i = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate:format=duration', '-of', 'json', file]).toString()), { width: W, height: H, r_frame_rate } = i.streams[0], [a, b] = r_frame_rate.split('/').map(Number);
  const fps = a / b, w = Math.min(W, width), h = Math.round((w * H) / W / 2) * 2, all = [];
  const load = new Promise((ok) => { const p = spawn('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${w}:${h}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']); let part = []; let have = 0; const n = w * h * 4; p.stdout.on('data', (d) => { while (d.length) { const k = Math.min(n - have, d.length); part.push(d.subarray(0, k)); have += k; d = d.subarray(k); if (have === n) { all.push(Buffer.concat(part)); part = []; have = 0; } } }); p.on('close', ok); });
  const pic = (d, X, Y) => ({ data: new Uint8ClampedArray(d.buffer, d.byteOffset, d.length), width: X, height: Y });
  return { w: W, h: H, fps, duration: +i.format.duration, load, get frames() { return all.map((d, k) => ({ t: k / fps, pic: pic(d, w, h) })); },
    more: async (t, want) => { const k = Math.max(0, Math.min(all.length - 1, Math.floor(t * fps + 1e-3))); if (want <= w || W <= w) return pic(all[k], w, h); const X = Math.min(W, Math.round(want / 2) * 2), Y = Math.round((X * H) / W / 2) * 2; return pic(execFileSync('ffmpeg', ['-v', 'error', '-ss', String(Math.max(0, (k - 0.3) / fps)), '-i', file, '-frames:v', '1', '-vf', `scale=${X}:${Y}`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e8 }), X, Y); } };
};
