// Odd files: changing frame rate, clocks that start late, edit lists, odd sizes, 10-bit, surround, no sound, broken.
//   bash tests/browser/media.sh   then   PUPPETEER=... CHROME=... node tests/browser/formats.mjs [without]
// `without` takes features away first, e.g. AudioDecoder,AudioEncoder to act like Safari before 26.
import { open } from './lib.mjs';
const cut = process.argv[2] ?? '', only = process.argv[3];
const { p, T, finish } = await open(cut ? `?without=${cut}` : '');
await p.evaluate(() => {
  window.imp = async (n) => { const bl = await (await fetch('/tests/media/' + n)).blob(); return player.importFile(n, new File([bl], n, { type: '' }), n); };
  window.solo = (a) => { const q = model.newProject('t', '16:9'); q.width = 640; q.height = 360; q.assets.push(a); const id = ops.addAsset(q, a, 0); ops.normalize(q); player.setProject(q, model.projectDuration(q)); return model.findClip(q, id).clip; };
  window.code = async (t) => { const d = await player.remote.call('pixels', [t, 640, 360]); let n = 0; for (let i = 0; i < 10; i++) { const o = (18 * 640 + i * 64 + 32) * 4; if (d[o + 1] > 110) n += 2 ** i; } return n; };
  // How late the rising tone is, in milliseconds, and how well it matches.
  window.lag = async (t, tone = (x) => Math.sin(2 * Math.PI * (200 + 100 * x) * x)) => {
    const { l, r } = await player.remote.call('mixdown', [t - 0.1, 0.4]), n = 4800, o = 7200; let best = -2, at = 0;
    const y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = tone(t + 0.05 + i / 48000);
    const go = (from, to, step) => { for (let k = from; k <= to; k += step) { let d = 0, a = 1e-9, b = 1e-9; for (let i = 0; i < n; i += 7) { const x = l[o + k + i] || 0; d += x * y[i]; a += x * x; b += y[i] * y[i]; } const c = d / Math.sqrt(a * b); if (c > best) { best = c; at = k; } } };
    go(-3000, 3000, 1);
    return { ms: +(at / 48).toFixed(1), match: +best.toFixed(3), loud: +Math.max(...l.slice(o, o + 4800).map(Math.abs)).toFixed(2), same: r.every((v, i) => Math.abs(v - l[i]) < 0.02) };
  };
});
const kept = (n) => n % 7 !== 3 && !(n >= 60 && n <= 75);
const check = (name, o = {}) => (only && !name.includes(only) ? null : T(name, async (name, o) => {
  const a = await imp(name), bad = [], info = [a.width, a.height, a.fps, +a.duration.toFixed(2), a.codec, a.hasAudio]; const c = solo(a);
  if (o.pic !== false) for (let i = 0; i < 14; i++) {
    const f = [0, o.last ?? 178, 7, 6, 90, 91, 30, 29, 150, 74, 77, 12, 179, 2][i]; if (f > (o.last ?? 178)) continue;
    const fps = o.fps ?? 30; let want = f + (o.from ?? 0); if (o.vfr) while (want % 7 === 3 || (want >= 60 && want <= 75)) want--;
    const got = await code((f + 0.5) / fps + (o.shift ?? 0)); if (got !== want) bad.push([f, want, got]);
  }
  const s = []; if (o.sound !== false) for (const t of o.at ?? [0.3, 1.95, 4.2]) { const q = await lag(t, o.tone); s.push(q); if (Math.abs(q.ms - (o.shift ?? 0) * 1000) > (o.slack ?? 3) || q.match < 0.93) bad.push(['sound', t, q]); }
  return { info, sound: s.map((x) => [x.ms, x.match, x.loud]), bad };
}, name, o));
await check('f-vfr.mp4', { vfr: true, last: 176 }); void kept;
await check('f-late.mkv', { shift: 0.0232, slack: 4 }) /* its sound starts 23 ms before its picture */;
await check('f-audiolate.mp4', { sound: false });
await check('f-edit.mp4', { from: 75, last: 140, sound: false });
await check('f-odd444.mp4');
await check('f-deepb.mp4');
await check('f-vp9-10.webm');
await check('f-av1-hdr.mp4');
await check('f-silent.mp4', { sound: false });
await check('f-mono.mp4'); await check('f-51.mp4');
await check('f-60.mp4', { fps: 60, last: 178, sound: false });
for (const n of ['f-tone.mp3', 'f-tone.wav', 'f-tone.flac', 'f-tone.m4a']) await check(n, { pic: false });
if (!only) for (const n of ['f-mpeg4.mp4', 'f-hevc.mov', 'f-cut.mp4', 'f-text.mp4']) await T(`${n} gives a clear message`, async (n) => { try { const a = await imp(n); return { opened: a.codec }; } catch (e) { return { says: e.message, bad: /Epic Cut|browser|picture/.test(e.message) ? [] : [1] }; } }, n);
await finish();
