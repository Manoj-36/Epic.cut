// Speed, pitch, voices and exports with sound, with and without the browser's own sound codecs in workers.
//   node tests/browser/sound.mjs [AudioDecoder,AudioEncoder]
import { open } from './lib.mjs';
const cut = process.argv[2] ?? '', { p, T, finish } = await open(cut ? `?without=${cut}` : '');
await p.evaluate(async () => {
  const f = await (await fetch('/tests/media/code.mp4')).blob(); window.A = await player.importFile('a', new File([f], 'a.mp4', { type: 'video/mp4' }), 'a.mp4');
  window.q = model.newProject('t', '16:9'); q.width = 640; q.height = 360; q.assets.push(A); window.c = ops.clipFromAsset(A); model.mainTrack(q).clips.push(c);
  window.show = () => { const k = model.mainTrack(q).clips, i = k.indexOf(c); window.c = k[i] = structuredClone(c); /* a clip object that stays the same counts as unchanged */ model.retime(c); ops.normalize(q); player.setProject(q, model.projectDuration(q)); };
  window.hz = async (t, d) => { show(); const { l } = await player.remote.call('mixdown', [t, d]); let z = 0, pk = 0, jump = 0; for (let i = 1; i < l.length; i++) { if (l[i - 1] < 0 && l[i] >= 0) z++; pk = Math.max(pk, Math.abs(l[i])); jump = Math.max(jump, Math.abs(l[i] - l[i - 1])); } return { hz: +(z / d).toFixed(1), peak: +pk.toFixed(3), jump: +jump.toFixed(4) }; };
});
const near = (n, f, want, ...a) => T(n, async (f, want) => { const r = await new Function(`return (async()=>{${f}})()`)(); return { ...r, bad: Math.abs(r.hz - want) < 3 && r.jump < 0.02 ? [] : [want] }; }, f, want, ...a);
await near('plain', 'return hz(1,5)', 440);
await near('double speed, same pitch', 'c.speed=2; return hz(1,3)', 440);
await near('half speed, same pitch', 'c.speed=0.5; return hz(1,3)', 440);
await near('double speed, higher pitch', 'c.speed=2; c.keepPitch=false; return hz(1,3)', 880);
await near('deep voice', 'c.speed=1; c.keepPitch=true; c.voice="deep"; return hz(1,3)', 326);
await near('backwards', 'c.voice="none"; c.reverse=true; return hz(1,3)', 440);
await T('waveform and beats', async () => { const r = await player.sound.call('peaks', ['a', 10]); return { n: r.peaks.length, v: r.peaks[100], bad: Math.abs(r.peaks.length - 500) <= 3 ? [] : [r.peaks.length] }; });
await T('export keeps the sound', async () => {
  c.reverse = false; show();
  const r = await player.export(q, { height: 360, fps: 30, format: 'mp4', codec: 'avc', quality: 0.5, to: 2 }, true, () => {}).done;
  const [d, n] = r.path.split('/'), f = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle(d)).getFileHandle(n)).getFile();
  const head = new TextDecoder('latin1').decode(await f.slice(0, 200000).arrayBuffer()), b = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await f.arrayBuffer()), x = b.getChannelData(0); let z = 0; for (let i = 24001; i < 72000; i++) if (x[i - 1] < 0 && x[i] >= 0) z++;
  return { audio: r.audio, codec: r.codec, size: f.size, secs: b.duration, hz: z, indexFirst: head.indexOf('moov') < head.indexOf('mdat'), bad: r.audio === 'aac' && Math.abs(z - 440) < 4 && Math.abs(b.duration - 2) < 0.06 && head.indexOf('moov') < head.indexOf('mdat') ? [] : [1] };
});
await T('sound only', async () => { const r = await player.export(q, { height: 360, fps: 30, format: 'mp4', codec: 'avc', quality: 0.5, audioOnly: true }, false, () => {}).done; return { size: r.blob.size, bad: Math.abs(r.blob.size - 10 * 48000 * 4) < 9000 ? [] : [1] }; });
await T('an export can be stopped', async () => { const j = player.export(q, { height: 360, fps: 30, format: 'mp4', codec: 'avc', quality: 0.5 }, true, () => {}); setTimeout(j.cancel, 700); try { await j.done; return { bad: ['went on'] }; } catch (e) { return { says: e.message, bad: e.message === 'cancelled' ? [] : [1] }; } });
await finish();
