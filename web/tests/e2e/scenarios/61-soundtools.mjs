// Audio effects, noise reduction, loudness, sound effects and their panels, in the real app: tapped, played, mixed and exported.
import path from 'node:path';
import { imp, load, ops, project, put, tool, tools } from '../build.mjs';
import { OUT, exportTo, skip, sleep, soundOf } from '../lib.mjs';
const mix = (t, at, dur, f, ...a) => t.ev(async (at, d, src, a) => { await T.flush(); const { l, r } = await epic.player.remote.call('mixdown', [at, d]); return (0, eval)(`(${src})`)(l, r, T, ...a); }, at, dur, String(f), a);
const wait = (t) => t.ev(() => new Promise((r) => setTimeout(r, 500)));
const keep = async (t, name) => { if (process.env.SHOTS) await t.page.screenshot({ path: path.join(process.env.SHOTS, `${t.d.name ?? (t.d.touch ? (t.d.w < 380 ? 'low' : 'iphone') : 'pc')}-${name}.png`) }); };
const clip = (t) => t.ev(() => { const { project: p, sel } = epic.get(); return p.tracks.flatMap((k) => k.clips).find((c) => c.id === sel.at(-1)); });
const level = (l, _r, T) => ({ rms: T.rms(l), top: l.reduce((m, v) => Math.max(m, Math.abs(v)), 0) });
const pick = async (t, id) => { await t.ev((x) => epic.set({ sel: [x], sheet: null }), id); await sleep(300); };
const open = async (t, name, tab = 'audio') => { if (t.d.touch) await tool(t, name); else await t.ev((x) => epic.set({ inspect: x }), tab); await sleep(500); };
const slide = (t, name, v) => t.ev((n, v) => { const e = [...document.querySelectorAll('input[type=range]')].find((x) => x.getAttribute('aria-label') === n); if (!e) throw new Error(`no slider ${n}`); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, String(+e.min + (e.max - e.min) * v)); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); }, name, v);
const flip = (t, name) => t.ev((n) => { const e = [...document.querySelectorAll('.toggle')].find((x) => x.querySelector('span')?.firstChild?.textContent === n)?.querySelector('input'); if (!e) throw new Error(`no switch ${n}`); e.click(); }, name);
const scene = async (t, file = 'say.mp4') => { const [a, m] = await imp(t, file, 'tone.mp3'); await wait(t); const p = project([a, m], 1080, 1920), v = put(p, a), s = put(p, m, { span: 3 }, 'audio', 0.5); await load(t, p); await sleep(500); return { p, v, s, a, m }; };

export default {
  /** The bar of a sound has everything a sound can be given, in the order people know; a video has the same for its own. */
  async everythingInTheBar(t) {
    if (!t.d.touch) return void t.check('a phone has the bar', true);
    const { v, s } = await scene(t); await pick(t, s.id); const a = (await tools(t)).all; await keep(t, 'bar-sound');
    const want = ['Volume', 'Fade', 'Split', 'Speed', 'Isolate voice', 'Audio effects', 'Reduce noise', 'Enhance voice', 'Loudness', 'Beats', 'Replace', 'Duplicate'], at = want.map((n) => a.indexOf(n));
    t.check('a sound: all there and in order', at.every((x, i) => x >= 0 && (!i || x > at[i - 1])), a);
    await pick(t, v.id); const b = (await tools(t)).all; t.check('a video has them for its own sound', ['Volume', 'Extract audio', 'Isolate voice', 'Audio effects', 'Reduce noise', 'Enhance voice', 'Loudness', 'Fade', 'Beats'].every((n) => b.includes(n)), b);
  },
  /** One tap on an effect: it is on the clip, it is heard at once, its strength can be set, and None takes it off. */
  async tapHearSet(t) {
    if (t.phone) skip('the sums run on the build computer');
    const { v, s } = await scene(t); await t.ev((x) => { const p = epic.get().project; epic.set({ project: { ...p, tracks: p.tracks.map((k) => ({ ...k, clips: k.clips.filter((c) => c.id !== x) })) } }); }, s.id); await pick(t, v.id); await open(t, 'Audio effects'); await keep(t, 'effects'); // the voice alone
    const n = await t.ev(() => document.querySelectorAll('.px-voices button').length); t.check('more than 45 to choose from', n > 45, n);
    await t.ui.press(/^Telephone$/); await sleep(200); let c = await clip(t), on = false; for (let i = 0; i < 20 && !on; i++) { on = await t.ev(() => epic.player.playing); await sleep(100); } t.check('a tap lays it on and plays it', c.voice === 'telephone' && on, { voice: c.voice, on }); await keep(t, 'effects-on');
    for (let i = 0; i < 60 && (await t.ev(() => epic.player.playing)); i++) await sleep(150); t.check('it stops again by itself', !(await t.ev(() => epic.player.playing)));
    await slide(t, 'Strength', 0.4); c = await clip(t); t.check('its strength can be set', Math.abs(c.voiceAmount - 0.4) < 0.02, c.voiceAmount);
    const thin = (l) => { let lo = 0, a = 0, z = 0; for (const x of l) { z += 0.02 * (x - z); lo += z * z; a += x * x; } return lo / a; };
    await slide(t, 'Strength', 1); const tel = await mix(t, 0.5, 3, thin); await t.ui.press(/^None$/); c = await clip(t); const dry = await mix(t, 0.5, 3, thin); t.check('None takes it off', c.voice === 'none' && c.voiceAmount === undefined); t.check('a telephone has no low end', tel < dry * 0.35, { tel, dry });
    const bad = [], kinds = ['Voice', 'Room', 'Lo-fi', 'Tone', 'Motion']; for (const k of kinds) { await t.ui.press(new RegExp(`^${k}$`)); await sleep(80); if ((await t.ev(() => document.querySelectorAll('.px-voices button').length)) < 6) bad.push(k); } t.check('five kinds to look through', !bad.length, bad); await keep(t, 'effects-kind');
    const wide = await t.ev(() => { const s = document.querySelector('.px-voices'); return s.scrollWidth <= s.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth; }); t.check('nothing sticks out at the side', wide); t.check('no script errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** Hiss under a voice goes, the voice stays, and it is quicker than the sound lasts. */
  async noiseOut(t) {
    const { v } = await scene(t, 'noisy.mp4'); const was = await mix(t, 0.5, 2, level); await pick(t, v.id); await open(t, 'Reduce noise'); await flip(t, 'Reduce noise'); const c = await clip(t); await sleep(300); await keep(t, 'clean'); await t.ev(() => epic.player.pause());
    const now = await mix(t, 0.5, 2, level), took = await t.ev(async () => { await T.flush(); const p = epic.get().project, d = Math.min(8, Math.max(...p.tracks.flatMap((k) => k.clips).map((c) => c.start + c.dur))), t0 = performance.now(); await epic.player.remote.call('mixdown', [0, d]); return d / ((performance.now() - t0) / 1000); });
    t.check('on, and a different sound', c.clean > 0 && now.rms < was.rms, { clean: c.clean, was, now }); t.check('quicker than the sound lasts', took > 2, `${took.toFixed(1)} times`);
  },
  async loudnessAndVolume(t) {
    const { v, s } = await scene(t); await pick(t, v.id); await open(t, 'Loudness'); await flip(t, 'Loudness'); let c; for (let i = 0; i < 80 && !(c = await clip(t)).even; i++) await sleep(250); await sleep(300); await keep(t, 'loud'); t.check('measured and set', c.even?.to === -14 && c.even.gain > 0, c.even);
    await t.ui.press(/^Make all clips this loud$/); for (let i = 0; i < 80 && (await t.ev((x) => !epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === x).even, s.id)); i++) await sleep(250); t.check('the other clips follow', (await t.ev((x) => epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === x).even?.to, s.id)) === -14);
    if (t.d.touch) { await t.ev(() => epic.set({ sheet: null })); await sleep(200); } await open(t, 'Volume'); await keep(t, 'volume'); await slide(t, 'Volume', 1); c = await clip(t); t.check('up to 1000', c.volume === 10 && c.guard === true, [c.volume, c.guard]); const top = await mix(t, 0.5, 3, level); t.check('and still nothing over the top', top.top <= 1 && top.rms > 0.05, top);
    await slide(t, 'Volume', 0.5); c = await clip(t); t.check('the middle of the slider is 100', c.volume === 1, c.volume);
  },
  /** Every sound effect, found by its kind or its name, kept, heard, added at the playhead, and put in place of another. */
  async soundEffects(t) {
    const { s } = await scene(t); await t.ev(() => { epic.player.seek(1.5); epic.set({ sel: [], sheet: 'audio', panel: 'audio' }); }); await sleep(500); await t.ui.press(/^Sound FX$/); await sleep(300); await keep(t, 'fx');
    const n = await t.ev(() => document.querySelectorAll('.px-snd').length); t.check('more than 75 of them', n > 75, n);
    await t.ui.press(/^Doorbell: add to favorites$/); await sleep(300); await keep(t, 'fx-mark'); await t.ui.press(/^Favorites$/); await sleep(150); t.check('kept ones have a place', (await t.ev(() => document.querySelectorAll('.px-snd').length)) === 1);
    /* A slow phone can be done with this short sound before the test looks: the page itself takes note. */ await t.ev(() => { window.__ran = false; new MutationObserver(() => { window.__ran ||= !!document.querySelector('.px-run'); }).observe(document.body, { subtree: true, childList: true, attributes: true }); }); await t.ui.press(/^Play Doorbell$/); let on = false; for (let i = 0; i < 60 && !on; i++) { on = await t.ev(() => window.__ran); await sleep(100); } t.check('a tap plays it', on); await keep(t, 'fx-kept');
    await t.ui.press(/^Add Doorbell to the timeline$/); let c; for (let i = 0; i < 60 && !/Doorbell/.test(await t.ev(() => { const { project: p, sel } = epic.get(), c = p.tracks.flatMap((k) => k.clips).find((c) => c.id === sel.at(-1)); return p.assets.find((a) => a.id === c?.assetId)?.name ?? ''; })); i++) await sleep(150); c = await clip(t); t.check('the plus adds it at the playhead', !!c && Math.abs(c.start - 1.5) < 0.02, c?.start);
    if (t.d.touch) { await pick(t, s.id); await tool(t, 'Replace'); await sleep(500); await keep(t, 'replace'); await t.ui.press(/^Use Doorbell$/).catch(async () => { await t.ui.press(/^Sound FX$/); await t.ui.press(/^Favorites$/).catch(() => {}); await t.ui.press(/^Use Doorbell$/); }); await sleep(600); const r = await t.ev((x) => { const p = epic.get().project, c = p.tracks.flatMap((k) => k.clips).find((c) => c.id === x); return [p.assets.find((a) => a.id === c.assetId)?.name, c.start]; }, s.id); t.check('Replace puts another sound in the same place', /Doorbell/.test(r[0]) && Math.abs(r[1] - 0.5) < 0.01, r); }
    t.check('no script errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** What is exported is what was heard, with every kind of work on the sound. */
  async exportIsPreview(t) {
    const { p, v, s } = await scene(t); Object.assign(v, { clean: 0.7, enhance: 0.5, voice: 'hall', even: { to: -14, gain: 1.6 } }); Object.assign(s, { voice: 'chorus', volume: 0.4 }); ops.split(p, v.id, 2); await load(t, p); await sleep(300);
    const x = await mix(t, 0, 4, (l, r) => Array.from(l.map((v, i) => (v + r[i]) / Math.SQRT2).filter((_, i) => i % 7 === 0), (q) => Math.round(q * 32768))), f = await exportTo(t, null, { width: 360, height: 640, fps: 30, format: 'mp4', codec: 'auto', quality: 'low', audioOnly: true }, `soundtools-${t.d.w}.wav`), y = await soundOf(typeof f === 'string' ? f : f.file ?? path.join(OUT, `soundtools-${t.d.w}.wav`));
    let worst = 0; for (let i = 40; i < x.length - 10; i++) worst = Math.max(worst, Math.abs(x[i] / 32768 - y[i * 7])); if (process.env.DUMP) { const fs = await import('node:fs'); fs.writeFileSync('/tmp/ex.json', JSON.stringify([x.map((v) => v / 32768), Array.from(y).filter((_, i) => i % 7 === 0)])); } t.check('sample for sample', worst < 0.002, worst); // ffmpeg sums both sides at 0.707 each
  },
};
