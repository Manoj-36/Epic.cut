// Voice and background apart, in the real app: separated, heard, set, kept, given a clip of its own, and exported.
import path from 'node:path';
import { imp, load, project, put, tool, tools } from '../build.mjs';
import { OUT, exportTo, sleep, soundOf } from '../lib.mjs';
const mix = (t, at, dur, step = 1) => t.ev(async (at, d, k) => { /* the kit of the page is gone after a reload */ await (globalThis.T ? T.flush() : new Promise((ok) => setTimeout(ok, 300))); const { l, r } = await epic.player.remote.call('mixdown', [at, d]); return k ? Array.from(l.map((v, i) => (v + r[i]) / Math.SQRT2).filter((_, i) => i % k === 0), (q) => Math.round(q * 32768)) : Math.sqrt(l.reduce((s, v) => s + v * v, 0) / l.length); }, at, dur, step);
const rms = (t, at, dur) => mix(t, at, dur, 0), db = (a, b) => 20 * Math.log10((a + 1e-9) / (b + 1e-9));
const clips = (t) => t.ev(() => epic.get().project.tracks.flatMap((k) => k.clips.map((c) => ({ ...c, on: k.kind }))));
const keep = async (t, name) => { if (process.env.EPIC_PC || process.env.EPIC_PHONE || process.env.SHOTS) await t.page.screenshot({ path: path.join(process.env.SHOTS ?? OUT, `fail-look-${name}.png`) }).catch(() => {}); }; // kept beside the lists of a run
const until = async (t, f, s = 120) => { for (let i = 0; i < s * 4; i++) { if (await f()) return true; await sleep(250); } return false; };
const open = async (t, id) => { await t.ev((x) => epic.set({ sel: [x], sheet: null, inspect: 'audio' }), id); await sleep(300); if (t.d.touch) await tool(t, 'Isolate voice'); await sleep(500); await t.ev(() => document.querySelector('[aria-label="Isolate voice"]')?.scrollIntoView({ block: 'center' })); };
const scene = async (t) => { const [a] = await imp(t, 'noisy.mp4'); const p = project([a], 720, 1280), v = put(p, a); await load(t, p); await sleep(500); return { p, v, a }; };
const press = async (t, n) => { await t.ui.press(new RegExp(`^${n}$`)); };
const TALK = [0.5, 4], NOISE = [5.5, 2]; // where the test clip has only talk, and only noise

export default {
  /** Voice only takes the noise out and leaves the talk; Background only the other way round; Original is what was filmed. */
  async oneOrTheOther(t) {
    const { v } = await scene(t), talk = await rms(t, ...TALK), noise = await rms(t, ...NOISE); if (t.d.touch) { await t.ev((x) => epic.set({ sel: [x], sheet: null }), v.id); await sleep(300); const a = (await tools(t)).all; t.check('it stands among the sound tools', a.includes('Isolate voice') && a.indexOf('Isolate voice') < a.indexOf('Reduce noise'), a); }
    await open(t, v.id); await keep(t, 'isolate-before'); const t0 = Date.now(); await press(t, 'Voice only'); await sleep(900); const box = await t.ev(() => document.querySelector('.wk')?.innerText ?? ''); await keep(t, 'isolate-work');
    t.check('done', await until(t, async () => (await clips(t))[0].parts, 240), await t.ev(() => T.toasts())); const took = (Date.now() - t0) / 1000; t.measure('seconds for 13 s of sound', +took.toFixed(1)); t.check('says what it does while it works', took < 1.2 || /Separating voice and background/.test(box), box);
    await t.ev(() => epic.player.pause()); await sleep(600); await keep(t, 'isolate-voice'); const a = [db(await rms(t, ...TALK), talk), db(await rms(t, ...NOISE), noise)]; t.measure('voice only: talk and noise, dB', a.map((x) => +x.toFixed(1))); t.check('the talk stays', Math.abs(a[0]) < 2, a); t.check('the noise goes', a[1] < -25, a);
    const t1 = Date.now(); await press(t, 'Background only'); t.check('no second wait', await until(t, async () => (await clips(t))[0].parts?.voice === 0, 3), Date.now() - t1); await t.ev(() => epic.player.pause()); const b = [db(await rms(t, ...TALK), talk), db(await rms(t, ...NOISE), noise)]; t.measure('background only: talk and noise, dB', b.map((x) => +x.toFixed(1))); t.check('the talk goes', b[0] < -12, b); t.check('the noise stays', Math.abs(b[1]) < 1, b);
    await t.ev(() => document.querySelector('[aria-label="Isolate voice"] [role=radio]').click()); await sleep(300); await t.ev(() => epic.player.pause()); t.check('and back', !(await clips(t))[0].parts && Math.abs(db(await rms(t, ...NOISE), noise)) < 0.01); await press(t, 'Voice only'); t.check('on again at once', await until(t, async () => (await clips(t))[0].parts?.back === 0, 3)); await t.ev(() => epic.player.pause());
    const wide = await t.ev(() => document.documentElement.scrollWidth <= innerWidth); t.check('nothing sticks out at the side', wide); t.check('no script errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** Both sliders, a clip of its own for the background, a cut, and the same sound in the file. */
  async ownClipAndFile(t) {
    const { v } = await scene(t), noise = await rms(t, ...NOISE); await open(t, v.id); await press(t, 'Voice only'); t.check('done', await until(t, async () => (await clips(t))[0].parts, 240), await t.ev(() => T.toasts())); await t.ev(() => epic.player.pause());
    await t.ev(() => { const e = [...document.querySelectorAll('input[type=range]')].find((x) => x.getAttribute('aria-label') === 'Background'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '0.25'); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); }); await sleep(300);
    const q = db(await rms(t, ...NOISE), noise); t.check('a quarter of the background', Math.abs(q + 12) < 1.5 && (await clips(t))[0].parts.back === 0.25, q);
    await press(t, 'Background as its own clip'); await sleep(400); const c = await clips(t); await keep(t, 'isolate-two'); t.check('two clips', c.length === 2 && c[0].parts.back === 0 && c[1].kind === 'audio' && c[1].on === 'audio' && c[1].parts.voice === 0 && c[1].parts.back === 0.25, c.map((x) => [x.kind, x.on, x.parts])); t.check('they sound as before', Math.abs(db(await rms(t, ...NOISE), noise) - q) < 0.1);
    const x = await mix(t, 4, 5, 7), f = await exportTo(t, null, { width: 360, height: 640, fps: 30, format: 'mp4', codec: 'auto', quality: 'low', audioOnly: true }, `isolate-${t.d.w}.wav`), y = await soundOf(typeof f === 'string' ? f : f.file ?? path.join(OUT, `isolate-${t.d.w}.wav`)); let worst = 0; for (let i = 40; i < x.length - 10; i++) worst = Math.max(worst, Math.abs(x[i] / 32768 - y[4 * 48000 + i * 7])); t.check('the file sounds like the preview', worst < 0.002, worst);
    await t.ev((id) => { epic.set({ sel: [id], sheet: null }); epic.act.remove(); }, c[1].id); await sleep(300); t.check('the background deleted', (await clips(t)).length === 1 && db(await rms(t, ...NOISE), noise) < -25); t.check('no script errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** Stopped half way nothing changes; closed and opened again it is all still there. */
  async stopAndKeep(t) {
    // Made the way a person makes one, so that it is kept on the device.
    await t.ev(() => epic.set({ view: 'home' })); await t.ev(async () => { await epic.createProject('9:16', [await T.file('noisy.mp4')]); }); t.check('made', await until(t, async () => (await clips(t)).length === 1, 20)); await sleep(1500); const v = (await clips(t))[0]; await open(t, v.id); await press(t, 'Voice only'); await sleep(500); const x = await t.ev(() => { const b = document.querySelector('.wk-x'); b?.click(); return !!b; }); await sleep(600); if (x) t.check('stopped', !(await clips(t))[0].parts && !(await t.ev(() => document.querySelector('.wk'))), await t.ev(() => T.toasts()));
    await press(t, 'Voice only'); await sleep(300); await t.ev(() => document.querySelector('.wk-min')?.click()); t.check('made small it goes on', await until(t, async () => (await clips(t))[0].parts, 240)); await t.ev(() => epic.player.pause()); const was = await rms(t, ...NOISE), id = (await clips(t))[0].parts.id; await sleep(2500);
    await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction('!!window.epic', { timeout: 40000 }); const back = await until(t, () => t.ev((x) => epic.get().view === 'editor' && epic.player.blobs.has(x) && epic.get().project.assets.every((a) => epic.player.blobs.has(a.id)) && epic.get().project.tracks[0].clips[0]?.parts?.id === x, id), 30); await t.ev(() => epic.player.ready); t.check('opened again, it is there', back, await t.ev(() => [epic.get().view, epic.get().project.files.map((x) => x.kind)])); await sleep(800); const now = await rms(t, ...NOISE); t.check('and sounds the same', back && Math.abs(db(now, was)) < 0.5, [was, now]);
    t.check('no script errors', !t.errors.length, t.errors.slice(0, 3));
  },
};
