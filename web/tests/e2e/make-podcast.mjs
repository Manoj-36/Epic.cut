// Makes a small podcast folder with known truth: node --experimental-strip-types tests/e2e/make-podcast.mjs OUT [SEED] [MINUTES]
// Three cameras (flat colours with their name and a running clock) and two microphones, each with its own start and clock.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { SR, devices, record, script } from '../podcast/made.ts';
const [out, seed = '77', minutes = '1.5'] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const s = script(Number(seed), Number(minutes), 2), ds = devices(s, Number(seed)), hs = record(s, ds, Number(seed)), COL = ['0x7a3b2e', '0x2e5a7a', '0x3c6b45'];
const wav = (f, x) => { const b = Buffer.alloc(44 + x.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40); x.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2)); fs.writeFileSync(f, b); };
hs.forEach((h, i) => {
  if (h.name.endsWith('.wav')) return wav(path.join(out, h.name), h.x);
  const t = path.join(out, `.${i}.wav`); wav(t, h.x);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-threads', '1', '-f', 'lavfi', '-i', `color=${COL[i - 2]}:s=640x360:r=25`, '-i', t, '-shortest', '-c:v', 'libx264', '-threads', '1', '-preset', 'ultrafast', '-g', '50', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '48000', path.join(out, h.name)]); fs.rmSync(t);
});
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=white:s=200x200', '-frames:v', '1', path.join(out, 'logo.png')]);
fs.writeFileSync(path.join(out, 'truth.json'), JSON.stringify({ start: s.start, end: s.end, says: s.says, devices: ds }));
