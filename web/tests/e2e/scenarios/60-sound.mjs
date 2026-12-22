import { catalog, imp, load, model, ops, project, put } from '../build.mjs';
const mix = (t, at, dur, f) => t.ev(async (a, d, src) => { await T.flush(); const { l, r } = await epic.player.remote.call('mixdown', [a, d]); return (0, eval)(`(${src})`)(l, r, T); }, at, dur, String(f));
const one = async (t, n, o = {}) => { const [a] = await imp(t, n); await t.ev(() => new Promise((r) => setTimeout(r, 500))); const p = project([a]); const c = put(p, a, o, a.kind === 'audio' ? 'audio' : 'main'); await load(t, p); return { p, a, c }; };
export default {
  async levelsAndFades(t) {
    await one(t, 'code.mp4', { fadeIn: 2, fadeOut: 2 });
    const r = await mix(t, 0, 10, (l, _r, T) => [0.2, 1, 3, 5, 9, 9.9].map((s) => +T.rms(l, s * 48000, s * 48000 + 4000).toFixed(4)));
    t.check('fades up, holds, fades down', r[0] < r[1] && r[1] < r[2] && Math.abs(r[2] - r[3]) < 0.01 && r[4] < r[3] && r[5] < r[4], r);
    const { c, p } = await one(t, 'code.mp4'); c.kf.volume = [{ t: 0, v: 0, e: 'linear' }, { t: 5, v: 1, e: 'linear' }]; await load(t, p);
    const q = await mix(t, 0, 6, (l, _r, T) => [0.5, 2.5, 5.5].map((s) => T.rms(l, s * 48000, s * 48000 + 4000))); t.check('volume keyframes work', q[0] < q[1] * 0.4 && q[1] < q[2] * 0.7, q);
  },
  async pitchAndSpeed(t) {
    for (const [name, o, want] of [['normal', {}, 440], ['2x keeps pitch', { speed: 2 }, 440], ['half keeps pitch', { speed: 0.5 }, 440], ['2x without', { speed: 2, keepPitch: false }, 880], ['deep', { voice: 'deep' }, 326], ['high', { voice: 'high' }, 638], ['backwards', { reverse: true }, 440], ['10x keeps pitch', { speed: 10 }, 440]]) {
      await one(t, 'code.mp4', o); const f = await mix(t, 0.3, 0.6, (l, _r, T) => ({ f: T.freq(l, 2400, 16384, 200, 1000, 4), rms: T.rms(l, 2400, 24000) }));
      t.check(name, Math.abs(f.f - want) < want * 0.04 && f.rms > 0.02, f);
    }
  },
  async voices(t) { const bad = []; let plain; for (const v of ['none', 'echo', 'robot', 'radio', 'deep', 'high']) { await one(t, 'gaps.mp4', { voice: v }); const r = await mix(t, 0, 3, (l) => { let s = 0, m = 0; for (let i = 0; i < l.length; i++) { s += l[i] * l[i]; m = Math.max(m, Math.abs(l[i])); } let tail = 0; for (let i = 56000; i < 60000; i++) tail += l[i] * l[i]; return { rms: Math.sqrt(s / l.length), max: m, tail: Math.sqrt(tail / 4000), nan: l.some(Number.isNaN) }; }); if (v === 'none') plain = r; if (r.nan || r.rms < 0.02 || r.max > 1) bad.push([v, r]); if (v === 'echo' && r.tail < 0.01) bad.push(['echo has no tail', r]); } t.check('all voices sound and never clip', !bad.length, bad); t.measure('plainRms', plain.rms); },
  async cutsDoNotClick(t) { const { p, c } = await one(t, 'code.mp4'); let id = c.id; for (const x of [1, 2, 3]) id = ops.split(p, id, x); ops.normalize(p); await load(t, p); const r = await mix(t, 0.5, 3, (l) => { let j = 0; for (let i = 1; i < l.length; i++) j = Math.max(j, Math.abs(l[i] - l[i - 1])); return j; }); t.check('no jump at the cuts', r < 0.02, r); const d = await mix(t, 0.9, 0.2, (l, _r, T) => { let m = 1; for (let i = 0; i < l.length - 480; i += 48) m = Math.min(m, T.rms(l, i, i + 480)); return m; }); const n = await mix(t, 0.5, 0.2, (l, _r, T) => T.rms(l)); t.measure('dipAtSplit', +(d / n).toFixed(2)); t.check('sound does not dip where a clip was only split', d / n > 0.85, d / n); },
  /** 5.1 films and some phone recordings keep speech in the middle channel. */
  async surroundSpeech(t) { await one(t, 'surround.mp4'); const r = await mix(t, 0.5, 1, (l, r, T) => [T.rms(l), T.rms(r)]); t.check('the centre channel is heard', r[0] > 0.05 && r[1] > 0.05, r); },
  /** Many clips of one long recording at once: each needs a different part of the file in memory. */
  async sameFileManyTracks(t) {
    const [a] = await imp(t, 'longgop.mp4'); await t.ev(() => new Promise((r) => setTimeout(r, 500)));
    for (const n of [4, 8, 10]) { const p = project([a]); for (let i = 0; i < n; i++) put(p, a, { in: i * 1.9 + 0.1, span: 1.8, volume: 1 / n }, 'audio', 0); await load(t, p); const got = await mix(t, 0, 1.5, (l, _r, T) => T.rms(l, 24000)); const q = project([a]); put(q, a, { in: 0.1, span: 1.8, volume: 1 / n }, 'audio', 0); await load(t, q); const single = await mix(t, 0, 1.5, (l, _r, T) => T.rms(l, 24000)); t.measure(`loudness${n}`, +(got / single).toFixed(2)); }
    // Each copy alone against all together: silence means its sound was thrown out before it was mixed.
    const p = project([a]); for (let i = 0; i < 10; i++) put(p, a, { in: i * 2 + 0.05 - (i ? 0.1 : 0), span: 1.9 }, 'audio', 0); const lost = [];
    for (let i = 0; i < 10; i++) { const q = structuredClone(p); q.tracks.filter((k) => k.kind === 'audio').forEach((k) => k.clips.forEach((c, j) => { void j; })); const cs = q.tracks.flatMap((k) => k.clips); cs.forEach((c, j) => { c.volume = j === i ? 1 : 0.0001; }); await load(t, q); const v = await mix(t, 0.2, 1, (l, _r, T) => T.rms(l)); if (v < 0.03) lost.push([i, +v.toFixed(4)]); }
    t.check('ten overlapping clips of one file are all heard', !lost.length, lost);
  },
  async beatsAndWaveform(t) { const { a } = await one(t, 'beat.wav'); const r = await t.ev(async (id) => { for (let i = 0; i < 40 && !epic.get().sound[id]?.bpm; i++) await new Promise((q) => setTimeout(q, 100)); const s = epic.get().sound[id]; return { bpm: s.bpm, n: s.peaks.length, beats: s.beats.slice(0, 12), max: Math.max(...s.peaks) }; }, a.id); t.check('waveform has 50 points a second', Math.abs(r.n - 1000) < 20, r.n); t.check('finds 120 beats a minute', Math.abs(r.bpm - 120) < 2, r.bpm); const off = r.beats.map((b) => Math.abs(b * 2 - Math.round(b * 2)) / 2); t.check('beats land within 40 ms', r.beats.length > 5 && Math.max(...off) < 0.04, r.beats); },
  async waveformOfVideo(t) { const { a } = await one(t, 'gaps.mp4'); const r = await t.ev(async (id) => { await new Promise((q) => setTimeout(q, 1500)); const s = epic.get().sound[id]; return { n: s.peaks.length, loud: s.peaks[25], quiet: s.peaks[75] }; }, a.id); t.check('a video with sound gets a waveform', r.n > 350 && r.loud > 80 && r.quiet < 10, r); },
  async silence(t) { const { a, c } = await one(t, 'gaps.mp4'); const r = await t.ev(async (id, asset) => { for (let i = 0; i < 40 && !epic.get().sound[asset]?.peaks.length; i++) await new Promise((q) => setTimeout(q, 100)); await new Promise((q) => setTimeout(q, 300)); let saved = 0; epic.edit((p) => { saved = epic.ops.removeSilence(p, id, epic.get().sound[asset].peaks, 50); }); return { saved, n: epic.get().project.tracks[0].clips.length }; }, c.id, a.id); t.check('takes out the silent seconds', r.n === 4 && r.saved > 2.5, r); },
  /** The page has to hand decoded sound to the engine where workers cannot decode (iPhone before iOS 26). */
  async soundWithoutWorkerDecoder(t) { if (!t.d.hide.includes('AudioDecoder')) return void t.check('not needed on this profile', true); const { p } = await one(t, 'code.mp4'); void p; const v = await mix(t, 1, 1, (l, _r, T) => T.rms(l)); t.check('sound reaches the mix', v > 0.02, v); t.measure('bytesDecodedWhole', 'whole file'); },
};
void catalog; void model;
