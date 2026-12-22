// Writes a WAV in the language of whistles that the stand-in speech models know (tools/speech_standins.py).
// node tests/e2e/whistle.mjs out.wav [long]
import fs from 'node:fs';
const { tones, tone } = JSON.parse(fs.readFileSync(new URL('../fixtures/speech/tones.json', import.meta.url)));
/** Tokens and the second each begins. Three words, a pause, then one more. */
export const TALK = [[0, 0.5], [1, 0.8], [2, 1.1], [3, 1.5], [4, 1.8], [5, 2.1], [13, 2.5], [14, 2.8], [6, 4.2], [7, 4.5], [8, 4.8]];
export const LONG = Array.from({ length: 24 }, (_, i) => TALK.map(([k, t]) => [k, t + i * 6])).flat();
if (process.argv[2]) {
  const list = process.argv[3] ? LONG : TALK, rate = 48000, n = Math.round((list.at(-1)[1] + 1.2) * rate), b = Buffer.alloc(44 + n * 2), x = new Float32Array(n).map(() => (Math.random() - 0.5) * 6e-4);
  for (const [k, at] of list) { const s = Math.round(at * rate), m = Math.round(tone * rate); for (let i = 0; i < m; i++) x[s + i] += 0.3 * Math.sin((2 * Math.PI * tones[k] * i) / rate) * Math.min(1, i / 480, (m - i) / 480); }
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), 44 + i * 2);
  fs.writeFileSync(process.argv[2], b);
}
