import fs from 'node:fs';
import { add, imp, load, model, ops, project, put, text } from '../build.mjs';
import { codesOf, exportTo, probeFile, sleep } from '../lib.mjs';

const O = { height: 360, fps: 30, format: 'mp4', codec: 'avc', quality: 0.5 };
const starts = (t) => t.ev(() => Object.fromEntries(epic.get().project.tracks.flatMap((k) => k.clips.map((c) => [c.id, +c.start.toFixed(3)]))));
const base = async (t, n = 3) => { const [a] = await imp(t, 'code.mp4'); const p = project([a]); const cs = Array.from({ length: n }, (_, i) => put(p, a, { in: i * 2, span: 2 })); return { p, a, cs }; };
const cube = (f, n = 9) => { let s = `TITLE "test"\nLUT_3D_SIZE ${n}\n`; for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) s += f(r / (n - 1), g / (n - 1), b / (n - 1)).map((v) => v.toFixed(5)).join(' ') + '\n'; return s; };
/** A clip of one flat colour, drawn from a shape so no video decoder blurs the numbers. */
const flat = (p, color, o = {}) => add(p, 'sticker', { sticker: `shape:square:${color}`, scale: 8, start: 0, dur: 3, ...o });
const pixel = (t, at = 1) => t.ev(async (a) => { const d = await T.pixels(a, 64, 36), i = (18 * 64 + 32) * 4; return [d[i], d[i + 1], d[i + 2]]; }, at);

export default {
  /** Texts follow the picture under them through the real store, undo puts all of it back in one step. */
  async linked(t) {
    const { p, cs } = await base(t), a = text(p, 'over two', { start: 2.5, dur: 1 }), b = text(p, 'over three', { start: 4.5, dur: 1 }); await load(t, p);
    await t.ev((id) => epic.edit((q) => { epic.ops.trim(q, id, 'r', -1); }), cs[0].id);
    let s = await starts(t); t.check('both texts moved with their clips', s[a.id] === 1.5 && s[b.id] === 3.5, s);
    await t.ev(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }))); s = await starts(t);
    t.check('one undo puts everything back', s[a.id] === 2.5 && s[b.id] === 4.5, s);
    const r = await t.ev((id) => { epic.set({ sel: [id] }); epic.act.remove(); return epic.get().toasts.map((x) => x.text); }, cs[1].id); s = await starts(t);
    t.check('deleting a clip takes its text along and says so', s[a.id] === undefined && s[b.id] === 2.5 && r.some((x) => /linked/.test(x)), { s, r });
    await t.ev(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true })));
    await t.ev((id) => { epic.edit((q) => { q.linked = false; }); epic.edit((q) => { epic.ops.trim(q, id, 'r', -1); }); }, cs[0].id); s = await starts(t);
    t.check('with the switch off they stay', s[a.id] === 2.5 && s[b.id] === 4.5, s);
  },
  /** A gap shows the background, in the preview and in the finished file, and the right frame comes after it. */
  async gaps(t) {
    const { p, cs } = await base(t); p.gaps = true; ops.remove(p, [cs[1].id]); ops.normalize(p); p.bg.color = '#204060'; await load(t, p);
    const px = await pixel(t, 3); t.check('the gap shows the background colour', Math.abs(px[0] - 32) < 3 && Math.abs(px[1] - 64) < 3 && Math.abs(px[2] - 96) < 3, px);
    const code = await t.ev(async () => T.code(await T.pixels(4.51, 640, 360))); t.check('the clip after the gap is in the right place', code === 135, code);
    const r = await exportTo(t, null, O, 'gaps-edit.mp4'), k = codesOf(r.file), i = probeFile(r.file);
    t.check('180 frames', k.length === 180, k.length); t.check('frames before and after are right', k[0] === 0 && k[59] === 59 && k[120] === 120 && k[179] === 179, [k[0], k[59], k[120], k[179]]); void i;
  },
  async offClips(t) {
    const { p, cs } = await base(t), s = flat(p, '#ff0000'); model.findClip(p, cs[1].id).clip.off = true; await load(t, p);
    t.check('the sticker shows', (await pixel(t, 1))[0] > 240);
    await t.ev((id) => { epic.set({ sel: [id] }); dispatchEvent(new KeyboardEvent('keydown', { key: 'v' })); }, s.id);
    const code = await t.ev(async () => T.code(await T.pixels(1.01, 640, 360))); t.check('switched off it is gone and the video shows', code === 30, code);
    const l = await t.ev(async () => { const d = await T.pixels(3, 64, 36); return T.stat(d, 64, 36).mean; }); t.check('a main clip that is off is a stretch of background', l < 2, l);
    const r = await t.ev(async () => { const m = await epic.player.remote.call('mixdown', [2.2, 1]); return T.rms(m.l); }); t.check('and silent', r < 1e-4, r);
  },
  /** Numbers, not looks: each colour must come out where the maths says, in the picture and in the file. */
  async curvesAndColours(t) {
    const p = project([]), c = flat(p, '#808080'); await load(t, p);
    const set = (g) => t.ev((id, x) => epic.editClip(id, (q) => { q.grade = x ?? undefined; }), c.id, g), near = (a, b, d = 3) => a.every((v, i) => Math.abs(v - b[i]) <= d);
    t.check('plain grey', near(await pixel(t), [128, 128, 128], 2), await pixel(t));
    await set({ curves: { m: [[0, 0], [0.5, 0.75], [1, 1]] } }); let x = await pixel(t); t.check('master curve lifts the middle to 75%', near(x, [191, 191, 191], 4), x);
    await set({ curves: { r: [[0, 0], [0.5, 0.25], [1, 1]] } }); x = await pixel(t); t.check('the red curve changes red alone', near(x, [64, 128, 128], 4), x);
    await t.ev((id) => epic.edit((q) => { const k = epic.groups && q.tracks.flatMap((z) => z.clips).find((z) => z.id === id); k.sticker = 'shape:square:#e02020'; }), c.id);
    const rows = (i, v) => Array.from({ length: 8 }, (_, j) => (j === i ? v : [0, 0, 0]));
    await set({ hsl: rows(0, [0, -1, 0]) }); x = await pixel(t); t.check('red without strength is grey', Math.max(...x) - Math.min(...x) < 6, x);
    await set({ hsl: rows(4, [0.5, -1, 1]) }); x = await pixel(t); t.check('the aqua sliders leave red alone', near(x, [224, 32, 32]), x);
    const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length, q.glErrors);
  },
  async colourTable(t) {
    const p = project([]), c = flat(p, '#c08040'); await load(t, p);
    const swap = cube((r, g, b) => [b, g, r]);
    const r = await t.ev(async (s, id) => { const input = document.createElement('input'); void input; const x = await epic.addExtra('lut', new File([s], 'swap.cube')); epic.editClip(id, (q) => { q.grade = { lut: { id: x.id, amount: 1 } }; }); await T.flush(); return { name: x.name, files: epic.get().project.files.length }; }, swap, c.id);
    t.check('the file is in the project', r.name === 'swap' && r.files === 1, r);
    let x = await pixel(t); t.check('red and blue change places', Math.abs(x[0] - 64) < 4 && Math.abs(x[2] - 192) < 4, x);
    await t.ev((id) => epic.editClip(id, (q) => { q.grade.lut.amount = 0.5; }), c.id); x = await pixel(t); t.check('half strength is half way', Math.abs(x[0] - 128) < 4 && Math.abs(x[2] - 128) < 4, x);
    await t.ev((id) => { epic.editClip(id, (q) => { q.grade.lut.amount = 1; }); epic.edit((q) => { q.tracks.flatMap((z) => z.clips).find((z) => z.id === id).dur = 0.5; }); }, c.id);
    const f = await exportTo(t, null, { ...O, format: 'mp4' }, 'table.mp4'), { execFileSync } = await import('node:child_process'), b = execFileSync('ffmpeg', ['-v', 'error', '-i', f.file, '-frames:v', '1', '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
    t.check('the finished file has it too', Math.abs(b[0] - 64) < 12 && Math.abs(b[2] - 192) < 12, [...b]);
    const bad = await t.ev(async () => { const y = await epic.addExtra('lut', new File(['hello'], 'x.cube')); return { y, said: T.toasts() }; }); t.check('a wrong file is refused in words', bad.y === null && bad.said.some((s) => /colour table/.test(s)), bad);
  },
  /** The six blends that read what is under them, against the usual formulas. */
  async deepBlends(t) {
    const under = [0x60, 0xa0, 0xc0].map((v) => v / 255), over = [0xc0, 0x50, 0x90].map((v) => v / 255), p = project([]); flat(p, '#60a0c0'); const c = flat(p, '#c05090'); await load(t, p);
    const F = { overlay: (b, s) => (b < 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s)), hardlight: (b, s) => (s < 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s)), softlight: (b, s) => { const d = b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b); return s <= 0.5 ? b - (1 - 2 * s) * b * (1 - b) : b + (2 * s - 1) * (d - b); }, dodge: (b, s) => Math.min(1, b / (1 - s)), burn: (b, s) => 1 - Math.min(1, (1 - b) / s), difference: (b, s) => Math.abs(b - s) };
    const bad = [];
    for (const [m, f] of Object.entries(F)) for (const op of [1, 0.5]) {
      await t.ev((id, b, o) => epic.editClip(id, (q) => { q.blend = b; q.opacity = o; }), c.id, m, op);
      const x = await pixel(t), want = under.map((b, i) => Math.round(255 * (b + (f(b, over[i]) - b) * op))); if (x.some((v, i) => Math.abs(v - want[i]) > 3)) bad.push({ m, op, got: x, want });
    }
    t.check('all six match', !bad.length, bad); const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length, q.glErrors);
  },
  /** Strength of an effect, a filter, all adjustments and a mask moving over time. */
  async movingStrengths(t) {
    const p = project([]), c = flat(p, '#404040', { dur: 2 }); await load(t, p);
    const look = (o) => t.ev(async (id, x) => { epic.editClip(id, (q) => { Object.assign(q, { kf: {}, adjustAmount: undefined }, x); }); }, c.id, o);
    await look({ adjust: { ...model.ZERO_ADJUST, exposure: 1 }, kf: { adjustAmount: [{ t: 0, v: 0, e: 'linear' }, { t: 2, v: 1, e: 'linear' }] } });
    const a = await pixel(t, 0), b = await pixel(t, 1), d = await pixel(t, 1.99); t.check('adjustments fade in', Math.abs(a[0] - 64) < 3 && b[0] > a[0] + 15 && d[0] > b[0] + 20, [a, b, d]);
    await look({ adjust: { ...model.ZERO_ADJUST }, mask: { shape: 'linear', x: 0, y: 0, w: 0.6, h: 0.6, rotation: 0, feather: 0, invert: false }, kf: { maskY: [{ t: 0, v: -0.4, e: 'linear' }, { t: 2, v: 0.4, e: 'linear' }] } });
    const m = [await pixel(t, 0.1), await pixel(t, 1.9)]; t.check('a mask moves over the middle', (m[0][0] < 10) !== (m[1][0] < 10), m);
  },
  async backgroundPicture(t) {
    const [a, b] = await imp(t, 'code.mp4', 'astro.png'), p = project([a, b], 360, 640); put(p, a, { span: 1 }); await load(t, p);
    const one = await t.ev(() => T.look(0.5, 90, 160)); await t.ev((id) => epic.edit((q) => { q.bg = { ...q.bg, type: 'image', assetId: id }; }), b.id);
    const two = await t.ev(() => T.look(0.5, 90, 160)); t.check('the picture fills the space round the video', one.cell[1] < 3 && two.sd > one.sd && Math.max(two.cell[1], two.cell[4], two.cell[7], two.cell[19]) > 20, [one.cell, two.cell]);
    const r = await exportTo(t, null, O, 'backpic.mp4'); t.check('it is in the file', r.size > 20000, r.size);
  },
  async scenes(t) {
    const [a] = await imp(t, 'scenes.mp4'), p = project([a]); const c = put(p, a); await load(t, p);
    const r = await t.ev(async (id) => { epic.set({ sel: [id] }); await epic.splitScenes(); return { n: epic.get().project.tracks[0].clips.map((x) => +x.start.toFixed(2)), said: T.toasts(), work: epic.get().work }; }, c.id);
    t.measure('cuts', r); t.check('the clip is split at its scene changes', JSON.stringify(r.n) === '[0,2,4,6]' && r.work === null, r);
  },
  async copyLook(t) {
    const { p, cs } = await base(t); Object.assign(model.findClip(p, cs[0].id).clip, { filter: 'golden', effect: 'glow', scale: 0.7, animIn: 'pop', volume: 0.3 }); await load(t, p);
    const r = await t.ev((ids) => { epic.set({ sel: [ids[0]] }); epic.look.copyLook(); epic.look.applyLook([ids[1], ids[2]], ['colour', 'motion']); return epic.get().project.tracks[0].clips.map((c) => [c.filter, c.effect, c.scale, c.animIn, c.volume]); }, cs.map((c) => c.id));
    t.check('only the chosen parts went over', JSON.stringify(r[1]) === JSON.stringify(['golden', '', 1, 'pop', 1]) && JSON.stringify(r[1]) === JSON.stringify(r[2]), r);
  },
  async order(t) {
    const p = project([]), a = flat(p, '#ff0000'), b = flat(p, '#0000ff'); await load(t, p);
    t.check('the later one is in front', (await pixel(t))[2] > 240);
    await t.ev((id) => { epic.set({ sel: [id] }); epic.act.restack('up'); }, a.id); t.check('brought forwards', (await pixel(t))[0] > 240); void b;
  },
  /** Every new look at once: each frame of the finished file is the same frame, with the same colours, as in the preview. */
  async sameInFile(t) {
    const { p, cs } = await base(t); await load(t, p); const table = await t.ev(async (s) => (await epic.addExtra('lut', new File([s], 'warm.cube'))).id, cube((r, g, b) => [Math.min(1, r * 1.1), g, b * 0.8]));
    await t.ev((ids, table, zero) => epic.edit((q) => {
      const c = ids.map((id) => q.tracks[0].clips.find((x) => x.id === id)), line = (a, b) => [{ t: 0, v: a, e: 'linear' }, { t: 2, v: b, e: 'linear' }];
      q.gaps = true; c[2].start = 4.5; q.bg.color = '#204060';
      Object.assign(c[0], { grade: { curves: { m: [[0, 0.05], [0.5, 0.65], [1, 1]] }, lut: { id: table, amount: 0.7 } }, adjust: { ...zero, contrast: 0.6 }, kf: { adjustAmount: line(0, 1) } });
      Object.assign(c[1], { grade: { hsl: Array.from({ length: 8 }, () => [0.3, -0.4, 0.1]) }, mask: { ...c[1].mask, shape: 'circle', w: 0.8, h: 0.8 }, kf: { maskX: line(-0.3, 0.3) } });
      Object.assign(c[2], { filter: 'golden', kf: { filterAmount: line(1, 0) } });
    }), cs.map((c) => c.id), table, model.ZERO_ADJUST);
    await t.ev((c) => epic.edit((q) => { epic.ops.place(q, c); }), { ...add(project([]), 'sticker', { sticker: 'shape:circle:#40a0ff', scale: 2, start: 1, dur: 4 }), blend: 'overlay', kf: { x: [{ t: 0, v: -0.3, e: 'linear' }, { t: 4, v: 0.3, e: 'linear' }] } });
    const r = await exportTo(t, null, { ...O, quality: 1 }, 'looks.mp4'), { execFileSync } = await import('node:child_process'), W = 64, H = 36, n = W * H * 3;
    const all = execFileSync('ffmpeg', ['-v', 'error', '-i', r.file, '-vf', `scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e9 });
    t.check('195 frames', all.length === n * 195, all.length / n);
    const out = [];
    for (const f of [0, 17, 45, 59, 60, 88, 119, 125, 136, 160, 194]) {
      const d = await t.ev(async (f, W, H) => { const g = []; for (const k of [f - 1, f, f + 1]) g.push(k < 0 || k > 194 ? null : [...(await T.pixels((k + 0.5) / 30, 640, 360))]); void W; void H; return g.map((x) => { if (!x) return null; const o = []; for (let y = 0; y < 36; y++) for (let q = 0; q < 64; q++) for (let c = 0; c < 3; c++) { let s = 0; for (let b = 0; b < 10; b++) for (let a = 0; a < 10; a++) s += x[((y * 10 + b) * 640 + q * 10 + a) * 4 + c]; o.push(s / 100); } return o; }); }, f, W, H);
      const off = d.map((x) => { if (!x) return Infinity; let s = 0; for (let i = 0; i < n; i++) s += Math.abs(x[i] - all[f * n + i]); return +(s / n).toFixed(2); }); out.push({ f, off });
    }
    t.measure('difference to the frame before, the same, the next', out);
    t.check('the same frame fits best everywhere', out.every(({ off }) => off[1] <= Math.min(off[0], off[2]) + 0.02), out); t.check('and its colours are the same but for what the video format loses (2.5 of 255 without any look)', out.every(({ off }) => off[1] < 4.5), out);
  },
  /** Music goes down while the video on the main track is loud, and back up after it. */
  async musicUnderSpeech(t) {
    const [a, m] = await imp(t, 'sync.mp4', 'tone.mp3'), p = project([a, m]); put(p, a, { span: 3 }); const c = put(p, m, { span: 6 }, 'audio', 0); p.linked = false; await load(t, p);
    const rms = (at, len) => t.ev(async (at, len) => { const x = await epic.player.remote.call('mixdown', [at, len]); return T.rms(x.l); }, at, len);
    await t.ev((id) => epic.edit((q) => { for (const [i, at] of [1, 2.5].entries()) epic.ops.place(q, { ...structuredClone(q.tracks[0].clips[0]), id: 'cap' + i, kind: 'text', caption: true, start: at, dur: 1, text: null, trans: null, muted: true, assetId: undefined }); q.tracks[0].clips[0].muted = true; void id; }), c.id);
    const before = [await rms(0.2, 0.4), await rms(1.6, 0.4), await rms(4.6, 0.4)];
    await t.ev((id) => { epic.select(id); epic.set(matchMedia('(max-width: 860px)').matches ? { sheet: 'i:audio', inspect: 'audio' } : { inspect: 'audio' }); }, c.id); await sleep(1500); await t.ui.press(/^Lower under speech$/); await t.ui.press(/^Turn down in 1 place$/); await t.ev(() => T.flush());
    const after = [await rms(0.2, 0.4), await rms(1.6, 0.4), await rms(4.6, 0.4)]; t.measure('level', { before, after });
    t.check('down to 30% under the words and the same elsewhere', Math.abs(after[1] / before[1] - 0.3) < 0.03 && Math.abs(after[0] / before[0] - 1) < 0.02 && Math.abs(after[2] / before[2] - 1) < 0.02, { before, after });
  },
  /** A font file from the device draws the words, in the engine and after a wrong file was tried. */
  async ownFont(t) {
    const p = project([]), x = text(p, 'WWWW', { start: 0, dur: 2 }); await load(t, p); const wide = () => t.ev(async () => { const d = await T.pixels(1, 640, 360); let a = 640, b = 0; for (let y = 0; y < 360; y++) for (let q = 0; q < 640; q++) if (d[(y * 640 + q) * 4] > 128) { a = Math.min(a, q); b = Math.max(b, q); } return b - a; });
    const was = await wide(), bytes = [...fs.readFileSync(new URL('../../../node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2', import.meta.url))];
    const r = await t.ev(async (b, id) => { const y = await epic.addExtra('font', new File([new Uint8Array(b)], 'Mine.woff2')); epic.editClip(id, (q) => { q.text.font = `own-${y.id}`; }); await T.flush(); return y.name; }, bytes, x.id), now = await wide();
    await t.ev((id) => epic.editClip(id, (q) => { q.text.font = 'Anton'; }), x.id); const same = await wide(); t.check('the words are drawn in it', r === 'Mine' && Math.abs(now - was) > 8 && Math.abs(now - same) < 6, { was, now, same });
    const bad = await t.ev(async () => [await epic.addExtra('font', new File(['nope'], 'x.ttf')), T.toasts()]); t.check('a wrong file is refused in words', bad[0] === null && bad[1].some((q) => /font/.test(q)), bad);
  },
  /** Saving an edit as a template on the screen and using it in a new project brings the colour table along. */
  async templateWithTable(t) {
    const { p, a, cs } = await base(t); await load(t, p);
    await t.ev(async (s, id) => { const x = await epic.addExtra('lut', new File([s], 'swap.cube')); epic.editClip(id, (q) => { q.grade = { lut: { id: x.id, amount: 1 } }; }); }, cube((r, g, b) => [b, g, r]), cs[0].id); const one = await t.ev(() => T.look(1, 64, 36));
    const r = await t.ev(async (a) => {
      const T1 = await import('/src/ui/panels/Templates.tsx'), core = await import('/src/core/template.ts'), t = core.readTemplate(JSON.stringify(await T1.saveEdit()));
      const q = { ...structuredClone(epic.get().project), id: 'other', files: [] }; q.tracks[0].clips = []; epic.load(q); const as = [q.assets.find((x) => x.id === a)]; const tables = await (await import('/src/ui/panels/fx/make.ts')).bringTables(t); epic.edit((d) => core.applyTemplate(d, t, as, { tables })); await T.flush();
      const c = epic.get().project; return { files: c.files.map((f) => f.name), lut: c.tracks[0].clips[0].grade?.lut.id === c.files[0]?.id, at: c.tracks[0].clips[0].in };
    }, a.id); t.check('the table came along', r.files.join() === 'swap' && r.lut, r);
    await t.ev(() => epic.edit((q) => { q.tracks[0].clips[0].in = 0; })); const two = await t.ev(() => T.look(1, 64, 36)); t.check('and colours the new clip the same way', two.cell.every((v, i) => Math.abs(v - one.cell[i]) < 4), [one.cell, two.cell]);
  },
  /** Moving GIF and WebP: every picture at its time, see-through parts stay so, it starts over, and the file has it too. */
  async movingPictures(t) {
    const [g, m, w] = await imp(t, 'anim.gif', 'moves.gif', 'moves.webp'), { execFileSync } = await import('node:child_process'), dir = new URL('../../media/', import.meta.url).pathname;
    const p = project([g, m, w], 640, 360), c = put(p, g, { dur: 5 }); p.bg.color = '#0000ff'; await load(t, p);
    const want = execFileSync('ffmpeg', ['-v', 'error', '-i', dir + 'anim.gif', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e9 }), S = 200, F = S * S * 3, bad = [];
    for (const [at, k] of [[0, 0], [0.35, 3], [1.05, 10], [1.95, 19], [2.15, 1], [4.55, 5]]) {
      const got = await t.ev(async (at) => { const d = await T.pixels(at, 640, 360), o = []; for (let y = 0; y < 20; y++) for (let q = 0; q < 20; q++) { const i = (Math.floor((y + 0.5) * 18) * 640 + 140 + Math.floor((q + 0.5) * 18)) * 4; o.push(d[i], d[i + 1], d[i + 2]); } return o; }, at);
      const off = (n) => { let s = 0, j = 0; for (let y = 0; y < 20; y++) for (let q = 0; q < 20; q++) for (let r = 0; r < 3; r++) s += Math.abs(got[j++] - want[n * F + (Math.floor((y + 0.5) * 10) * S + Math.floor((q + 0.5) * 10)) * 3 + r]); return s / j; };
      const all = Array.from({ length: want.length / F }, (_, n) => off(n)), best = all.indexOf(Math.min(...all)); if (best !== k || all[k] > 14) bad.push({ at, k, best, off: all[k] });
    }
    t.check('each moment shows the right picture of the GIF', !bad.length, bad);
    for (const a of [m, w]) {
      const at = await t.ev(async (id, a) => { epic.edit((q) => { q.tracks[0].clips[0].assetId = a; }); const o = []; for (const s of [0.05, 0.55, 1.15, 1.75]) { const d = await T.pixels(s, 640, 360), red = []; let blue = 0; for (let x = 2; x < 640; x += 4) { const i = (160 * 640 + x) * 4; if (d[i] > 200 && d[i + 2] < 60) red.push(x); if (d[i + 2] > 200 && d[i] < 60) blue++; } o.push([red[0], red.at(-1), blue]); } return o; }, c.id, a.id);
      t.check(`${a.name}: the square travels and leaves nothing behind`, at.every(([x, y, blue], i) => { const n = [0, 5, 11, 5][i]; return Math.abs(x - n * 40) < 7 && Math.abs(y - (n * 40 + 122)) < 9 && blue > 118; }), at);
    }
    const r = await exportTo(t, null, O, 'gif.mp4'), row = execFileSync('ffmpeg', ['-v', 'error', '-ss', '0.55', '-i', r.file, '-frames:v', '1', '-vf', 'scale=640:360', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']), red = []; for (let x = 0; x < 640; x++) if (row[(160 * 640 + x) * 3] > 150) red.push(x);
    t.check('and in the finished file', Math.abs(red[0] - 200) < 10, [red[0], red.at(-1)]);
  },
  /** The dearest edit there is: trimming the first of 60 clips moves all the others and 400 captions over them. */
  async linkedCost(t) {
    const [a] = await imp(t, 'code.mp4'), p = project([a]); for (let i = 0; i < 60; i++) put(p, a, { in: i % 8, span: 1.5 }); for (let i = 0; i < 400; i++) text(p, `Caption line number ${i}`, { start: i * 0.22, dur: 0.2, caption: true }); await load(t, p);
    const r = await t.ev(async () => { const ts = [], id = epic.get().project.tracks[0].clips[0].id; for (let i = 0; i < 40; i++) { const t0 = performance.now(); epic.edit((q) => { epic.ops.trim(q, id, 'r', i % 2 ? 0.03 : -0.03); }, 'c'); ts.push(performance.now() - t0); await new Promise((r) => requestAnimationFrame(r)); } ts.sort((x, y) => x - y); return { median: +ts[20].toFixed(2), worst: +ts.at(-1).toFixed(1) }; });
    t.measure('msPerLinkedTrim', r); t.check('under 8 ms', r.median < 8, r);
  },
  /** A project saved before any of this existed opens, looks the same and can be edited. */
  async oldProject(t) {
    const { p, cs } = await base(t), x = text(p, 'old words', { start: 2.5, dur: 1 });
    for (const k of ['files', 'linked', 'gaps', 'markers']) delete p[k]; for (const k of p.tracks) for (const c of k.clips) for (const f of ['group', 'off', 'grade', 'adjustAmount', 'crop', 'chroma', 'keepPitch']) delete c[f];
    const r = await t.ev(async (p) => {
      const st = await import('/src/ui/home/storage.ts'), body = new TextEncoder().encode(JSON.stringify({ project: p, files: [] })), top = new Uint8Array(12); top.set(new TextEncoder().encode('EPICCUT1')); new DataView(top.buffer).setUint32(8, body.length, true);
      await st.openBackup(new File([top, body], 'old.epiccut')); const q = epic.get().project; return { files: q.files, linked: q.linked, gaps: q.gaps, n: q.tracks[0].clips.length, said: T.toasts() };
    }, p);
    t.check('it opens with everything filled in', r.n === 3 && r.linked === true && r.gaps === false && Array.isArray(r.files), r);
    await t.ev((id) => epic.edit((q) => { epic.ops.trim(q, id, 'r', -1); }), cs[0].id); const s = await starts(t); t.check('and can be edited', s[x.id] === 1.5, s);
  },
  /** On the real screens: choose two clips, group them, move the group by dragging one of them, trim it, take it apart. */
  async groupOnScreen(t) {
    const { p, a } = await base(t), x = text(p, 'one', { start: 1, dur: 1 }), y = text(p, 'two', { start: 2.5, dur: 1 }); void a; await load(t, p);
    await t.ev(() => { epic.set({ zoom: 60 }); epic.player.seek(1.5); }); await sleep(900); const slow = t.d.cpu > 2 ? 2.5 : 1;
    const at = async (id) => { const [r, h] = await t.ev((i) => { const b = document.querySelector('.tl').getBoundingClientRect(); return [epic.timeline.rect(i), { x: b.x, y: b.y }]; }, id); return { x: h.x + r.x, y: h.y + r.y, w: r.w, h: r.h }; };
    const tapOn = async (id, keys) => { const r = await at(id); if (keys) await t.page.keyboard.down('Shift'); await t.ui.tap(r.x + r.w * 0.6, r.y + r.h / 2); if (keys) await t.page.keyboard.up('Shift'); await sleep(slow * 450); };
    await tapOn(x.id);
    if (t.d.touch) { await t.ui.press(/^Select more$/); await tapOn(y.id); if (process.env.SHOTS) await t.page.screenshot({ path: process.env.SHOTS + 'group.png' }); await t.ui.press(/^Group$/); } else { await tapOn(y.id, true); await t.page.keyboard.down('Control'); await t.page.keyboard.press('g'); await t.page.keyboard.up('Control'); }
    let s = await t.ev(() => ({ sel: epic.get().sel, g: epic.get().project.tracks.flatMap((k) => k.clips).filter((c) => c.group).map((c) => c.id), adding: epic.get().adding })); t.check('both are grouped and selected', s.g.length === 2 && s.sel.length === 2 && !s.adding, s);
    await t.ev(() => epic.set({ sel: [] })); await tapOn(y.id); s = await t.ev(() => epic.get().sel.length); t.check('tapping one selects both', s === 2, s);
    const r = await at(x.id); await t.ui.drag(r.x + r.w * 0.6, r.y + r.h / 2, r.x + r.w * 0.6 + 60, r.y + r.h / 2, { hold: t.d.touch ? 650 : 0, steps: 20 }); await sleep(300);
    let st = await starts(t); t.check('dragging one moves both', st[x.id] > 1.6 && Math.abs(st[y.id] - st[x.id] - 1.5) < 0.01, st);
    await t.ev((s) => epic.player.seek(s), st[y.id]); await sleep(slow * 500);
    const e = await at(y.id), was = st; if (process.env.SHOTS) { console.log(e, await t.ev(([x, y]) => [document.elementFromPoint(x, y)?.className, epic.get().sel, epic.get().toasts.length], [e.x + e.w + 8, e.y + e.h / 2])); await t.page.screenshot({ path: process.env.SHOTS + 'group2.png' }); } await t.ui.drag(e.x + e.w + (t.d.touch ? 8 : -3), e.y + e.h / 2, e.x + e.w - 30, e.y + e.h / 2, { steps: 15 }); await sleep(300);
    const d = await t.ev((i) => epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === i).dur, y.id); st = await starts(t); t.check('the end of the group can be trimmed', d < 0.75 && st[x.id] === was[x.id], { d, st });
    await tapOn(x.id); s = await t.ev(() => epic.get().sel.length); t.check('another tap chooses just that clip', s === 1, s);
  },
};
void fs;
