// The main way through the app on a virtual phone, by taps, with a picture of every step. Run by tests/phones/run.sh only.
import path from 'node:path';
import { imp, load, model, project, put } from '../build.mjs';
import { OUT, exportTo, probeFile, skip, sleep } from '../lib.mjs';
import { custom } from './31-cut-points.mjs';
import { H, W, paths, toPicture } from '../../track/known.mjs';
let n = 0;
const shot = async (t, name) => { await sleep(500); await t.page.screenshot({ path: path.join(OUT, `walk-${String(++n).padStart(2, '0')}-${name}.png`) }).catch(() => {}); };
const until = async (t, f, ms, what, ...a) => { const t0 = Date.now(); while (!(await t.ev(f, ...a))) { if (Date.now() - t0 > ms) throw new Error(`waited too long for ${what}: ${JSON.stringify(await t.ev(() => [T.toasts(), document.querySelector('.tk-job')?.textContent, [...document.querySelectorAll('[role=alert],.hint,.px-note')].map((e) => e.textContent.slice(0, 90))]))}`); await sleep(200); } return Date.now() - t0; };
const open = (t, id, what) => t.ev((x, w) => { epic.select(x); epic.set({ sheet: `i:${w}`, inspect: w }); return T.flush(); }, id, what).then(() => sleep(800));
const only = (t) => { if (!process.env.EPIC_PHONE) skip('virtual phones only'); };
export default {
  /** What this browser can do, so that a failure can be told from a missing feature. */
  async what(t) { only(t);
    t.measure('phone', { ...t.d, hide: undefined }); t.measure('boot ms', t.boot);
    t.measure('can', await t.ev(async () => { const o = {}; for (const k of ['VideoDecoder', 'VideoEncoder', 'AudioDecoder', 'AudioEncoder', 'ImageDecoder', 'OffscreenCanvas', 'showSaveFilePicker', 'SharedArrayBuffer', 'Translator']) o[k] = k in globalThis; o.secure = isSecureContext; o.webgpu = !!navigator.gpu && !!(await navigator.gpu.requestAdapter().catch(() => null)); for (const [k, c] of Object.entries({ h264: 'avc1.640028', hevc: 'hvc1.1.6.L93.B0', vp9: 'vp09.00.10.08', av1: 'av01.0.04M.08' })) { o[`${k} in`] = globalThis.VideoDecoder ? (await VideoDecoder.isConfigSupported({ codec: c }).catch(() => ({}))).supported ?? false : false; o[`${k} out`] = globalThis.VideoEncoder ? (await VideoEncoder.isConfigSupported({ codec: c, width: 720, height: 1280, bitrate: 4e6 }).catch(() => ({}))).supported ?? false : false; } o.writable = !!globalThis.FileSystemFileHandle?.prototype.createWritable; const q = await navigator.storage.estimate?.(); o.quotaMB = Math.round((q?.quota ?? 0) / 1e6); return o; }));
  },
  walk: Object.assign(async (t) => { only(t);
    await shot(t, 'home'); const over = await t.ev(() => document.documentElement.scrollWidth - innerWidth); t.check('the first screen is not wider than the phone', over <= 0, over);
    const [c] = await Promise.all([t.page.waitForFileChooser(), t.ui.press(/^Choose clips/)]); const t0 = Date.now(); await c.accept(['hd.mp4', 'track-face.mp4']);
    await until(t, () => epic.get().view === 'editor' && epic.get().project.assets.length === 2, 30000, 'both videos'); t.measure('ms to the editor with two videos', Date.now() - t0); await sleep(3000); await shot(t, 'editor');
    const thumbs = await t.ev(() => { const v = [...document.querySelectorAll('canvas')].map((x) => [x.className, x.clientWidth, x.clientHeight, x.width, x.height]); return v; }); t.measure('canvases', thumbs);
    const seen = await t.ev(() => T.look(1)); t.check('the picture shows', seen.sd > 5, seen);
    await t.ui.press(/^play/i); const p0 = Date.now(); let at; do { await sleep(300); at = await t.ev(() => [epic.player.playing, epic.player.now()]); } while (at[1] < 0.4 && Date.now() - p0 < 20000); t.measure('ms until 0.4 s has played', Date.now() - p0); t.check('Play plays', at[1] >= 0.4, at); await t.ui.press(/^pause/i); await shot(t, 'paused');
    const id = await t.ev(() => epic.get().project.tracks[0].clips[0].id); await t.ev((x) => { epic.select(x); epic.player.seek(2); return T.flush(); }, id); await sleep(500); await shot(t, 'clip-tools'); await t.ui.press(/^split/i); const k = await t.ev(() => epic.get().project.tracks[0].clips.length); t.check('Split makes two', k === 3, k); await t.ui.press(/^undo/i); await t.ui.press(/^redo/i);
    for (const s of ['Text', 'Effects', 'Filters', 'Transitions', 'Stickers', 'Audio', 'Captions', 'Adjust', 'Canvas', 'Templates']) {
      await t.ev(() => { epic.set({ sel: [], sheet: null }); return T.flush(); }); await sleep(350); const b = await t.ui.box(new RegExp(`^${s}$`, 'i')); if (!b) { t.check(`${s} is in the bar`, false); continue; } await t.ui.press(new RegExp(`^${s}$`, 'i')); await sleep(900); await shot(t, `sheet-${s.toLowerCase()}`);
      const l = () => t.ev(() => { const e = document.querySelector('.sheet-body'), r = e?.getBoundingClientRect(); return e && { top: Math.round(e.scrollTop), left: Math.round(e.scrollHeight - e.clientHeight), x: r.x + r.width / 2, y: r.y, h: Math.min(r.bottom, innerHeight) - r.y, wide: e.scrollWidth - e.clientWidth }; }), a = await l(); if (!t.check(`${s} opens a sheet`, !!a)) continue; t.check(`${s} is not wider than its sheet`, a.wide <= 2, a.wide);
      if (a.left > 4) { for (let i = 0; i < 40; i++) { const q = await l(); if (q.left - q.top <= 2) break; await t.ui.drag(a.x, a.y + a.h * 0.8, a.x, a.y + a.h * 0.2, { steps: 8, wait: 12 }); await sleep(250); const z = await l(); if (z.top === q.top && i > 1) break; } const z = await l(); t.check(`${s}: a finger scrolls the sheet to its end`, z.left - z.top <= 4, z); if (z.top) await shot(t, `sheet-${s.toLowerCase()}-end`); }
    }
    await t.ev(() => { epic.set({ sel: [], sheet: null }); return T.flush(); }); await sleep(300); await t.ui.press(/^text$/i); await sleep(700); const b = (await t.ui.box(/^add text/i)) ?? (await t.ui.box(/^plain/i)); if (b) { await t.ui.tap(b.x, b.y); await sleep(900); await shot(t, 'text-added'); t.check('a title is added', await t.ev(() => epic.get().project.tracks.some((x) => x.kind === 'text' && x.clips.length)) ); }
    t.check('no errors', !t.errors.length, [...new Set(t.errors)].slice(0, 5));
  }, { open: { editor: false } }),
  /** What he saw on his iPhone: after closing the page, the files of a project were missing. */
  async closeAndOpen(t) { only(t);
    await t.ev(() => epic.set({ view: 'home' })); await sleep(400); const [c] = await Promise.all([t.page.waitForFileChooser(), t.ui.press(/^Choose clips/)]); await c.accept(['hd.mp4', 'big.jpg', 'tone.mp3']); await until(t, () => epic.get().project.assets.length === 3, 30000, 'the files');
    await until(t, () => document.querySelector('.pstate .sr')?.textContent === 'Saved on this device', 30000, 'the sign that it is saved'); await sleep(1500); const id = await t.ev(() => epic.get().project.id);
    const back = async (how) => { await until(t, () => window.epic?.get().view === 'editor' && epic.get().project.assets.length > 0, 30000, 'the project'); await sleep(2500); await shot(t, `back-${how.replace(/\W+/g, '-')}`); const r = await t.ev(() => ({ id: epic.get().project.id, have: epic.get().project.assets.map((a) => epic.player.blobs.has(a.id)), gone: !!document.querySelector('.st-gone') })); t.check(`everything is there after ${how}`, r.id === id && r.have.length === 3 && r.have.every(Boolean) && !r.gone, r); };
    await t.page.reload(); await t.page.waitForFunction(() => window.epic, { timeout: 40000 }); await t.ev(() => { globalThis.T = { toasts: () => [], flush: () => 0 }; }); await back('a reload');
    if (process.env.EPIC_PHONE === 'android') { await t.phone.again(); await t.page.goto(t.front.url); await t.page.waitForFunction(() => window.epic, { timeout: 40000 }); await t.ev(() => { globalThis.T = { toasts: () => [], flush: () => 0 }; }); await back('closing the browser and opening it again'); }
    t.check('no errors', !t.errors.length, [...new Set(t.errors)].slice(0, 5));
  },
  /** Follow with the real models. */
  async follow(t) { only(t);
    const [a] = await imp(t, 'track-face.mp4'), p = project([a], W, H), c = put(p, a, { fit: 'cover' }); await load(t, p); await t.ev(() => epic.player.seek(0.5)); await open(t, c.id, 'track'); t.measure('ms to find the face, files included', await until(t, () => /Found one face/.test(document.body.textContent), 90000, 'the face')); await shot(t, 'follow-found');
    await t.ui.press(/^follow through the clip/i); await sleep(400); t.measure('ms for 5 s of video', await until(t, () => !document.querySelector('.tk-job'), 160000, 'following')); await shot(t, 'follow-done'); await t.ui.press(/^sunglasses/i); await sleep(1200); await shot(t, 'follow-glasses');
    const q = await t.ev(() => { const s = epic.get(); return s.project.tracks.flatMap((x) => x.clips).find((x) => x.id === s.sel.at(-1)); }), off = []; for (let k = 0; k < 145; k++) { const s = k / 30, at = toPicture(paths.one, s, (model.keyed(q, 'x', s - q.start) + 0.5) * W, (model.keyed(q, 'y', s - q.start) + 0.5) * H); off.push(Math.hypot(at[0] - 224, at[1] - 113)); } off.sort((x, y) => x - y); t.measure('distance from the eyes, of 512 (typical, worst)', [off[off.length >> 1], off.at(-1)].map((v) => +v.toFixed(1))); t.check('the glasses stay on the eyes', off[off.length >> 1] < 16 && off.at(-1) < 45);
    t.check('no errors', !t.errors.length, [...new Set(t.errors)].slice(0, 5));
  },
  /** Cutout with the real models. */
  async cutout(t) { only(t);
    const [a] = await imp(t, 'track-thing.mp4'), p = project([a], W, H), c = put(p, a, { fit: 'cover', in: 1.9, span: 0.8 }); p.bg = { ...p.bg, type: 'color', color: '#00ff00' }; await load(t, p); await t.ev(() => epic.player.seek(0.3)); await open(t, c.id, 'cutout'); await shot(t, 'cutout-open'); await custom(t);
    t.measure('ms to the first suggestion, files included', await until(t, () => !!document.querySelector('.ct-stage') && !document.querySelector('.ct-busy'), 160000, 'the tool')); await shot(t, 'cutout-points'); const bad = await t.ev(() => document.querySelector('.ct-stage [role=alert]')?.textContent ?? ''); if (!t.check('the AI files load', !bad, bad)) return;
    const [x, y, s] = paths.thing(2.2), at = await t.ev((u, v) => { const s = document.querySelector('.ct-stage').getBoundingClientRect(), a = epic.get().project.assets[0], k = Math.min((s.width - 12) / a.width, (s.height - 12) / a.height); return [s.x + s.width / 2 + (u - 0.5) * a.width * k, s.y + s.height / 2 + (v - 0.5) * a.height * k]; }, 0.5 + x, 0.5 + y + 0.004 * s);
    await t.ui.tap(...at); await sleep(300); t.measure('ms for one tap', await until(t, () => !document.querySelector('.ct-busy'), 120000, 'the outline')); await shot(t, 'cutout-tapped');
    const go = await t.ev(() => { const e = [...document.querySelectorAll('.ct-pick .btn,.ct-go .btn')].find((e) => /^(Track object|Cut out)$/.test(e.textContent.trim())), r = e?.getBoundingClientRect(); return r && [r.x + r.width / 2, r.y + r.height / 2, r.bottom <= innerHeight]; }); if (!t.check('the Track object button is on the screen', go?.[2], go)) return; await t.ui.tap(go[0], go[1]); await sleep(400);
    t.measure('ms for 0.8 s of video', await until(t, () => !document.querySelector('.tk-job'), 165000, 'the cut-out')); await sleep(1500); await shot(t, 'cutout-done'); const m = await t.ev(() => { const q = epic.get().project.tracks.flatMap((k) => k.clips).find((q) => q.matte); return q ? 1 : 0; }); t.check('the clip has an outline', m, m);
    t.check('no errors', !t.errors.length, [...new Set(t.errors)].slice(0, 5));
  },
  /** English captions with the real model on a computer voice. */
  async captions(t) { only(t);
    const [a] = await imp(t, 'say.mp4'); await t.ev((x) => epic.addAssets([x]), a); await t.ev(() => epic.set({ sel: [], panel: 'captions', sheet: 'captions' })); await sleep(1500); await shot(t, 'captions-open'); await until(t, () => /once|Ready/.test(document.querySelector('.px-langs')?.textContent ?? ''), 20000, 'the languages');
    await t.ui.press(/English/, '[role=radio]'); await sleep(500); await t.ui.press(/generate/i); await sleep(1500); await shot(t, 'captions-running'); t.measure('ms for English, 79 MB of files included', await until(t, () => !document.querySelector('.px-live'), 165000, 'the captions')); await shot(t, 'captions-done');
    const said = await t.ev(() => epic.get().project.tracks.flatMap((x) => x.clips).filter((c) => c.caption).sort((x, y) => x.start - y.start).map((c) => c.text.text).join(' ')); t.measure('heard', said); t.check('it wrote what was said', /palace/i.test(said) && /market/i.test(said), said); t.check('no errors', !t.errors.length, [...new Set(t.errors)].slice(0, 5));
  },
  async exportIt(t) { only(t);
    const [a, m] = await imp(t, 'hd.mp4', 'tone.m4a'), p = project([a, m], 1080, 1920); put(p, a, { span: 2 }); put(p, m, { span: 2 }, 'audio', 0); await load(t, p); await t.ui.press(/^export$/i); await sleep(900); await shot(t, 'export'); await t.ev(() => epic.set({ exportOpen: false })); const t0 = Date.now(), e = await exportTo(t, null, { height: 720, fps: 30, format: 'mp4', codec: 'avc', quality: 0.6 }, 'phone.mp4'); t.measure('ms for 2 s', Date.now() - t0);
    const f = probeFile(e.file), v = f.streams.find((s) => s.codec_type === 'video'), s = f.streams.find((q) => q.codec_type === 'audio'); t.check('a whole video with sound comes out', v?.codec_name === 'h264' && Math.abs(v.nb_read_frames - 60) < 2 && !!s, f.streams.map((q) => [q.codec_name, q.nb_read_frames])); t.check('no errors', !t.errors.length, [...new Set(t.errors)].slice(0, 5));
  },
};
