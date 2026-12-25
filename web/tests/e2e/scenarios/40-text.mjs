import { add, catalog, load as put_, model, project, text } from '../build.mjs';
const load = async (t, p) => { await t.ev(() => epic.player.resize(120, 120)); await put_(t, p); };
const blank = (w = 540, h = 960) => { const p = project([], w, h); p.bg.color = '#204060'; return p; };
/** Box around everything that is not background, as fractions of the frame. */
const ink = (t, at, w = 180, h = 320) => t.ev(async (a, W, H) => { const d = await T.pixels(a, W, H); let x0 = W, x1 = -1, y0 = H, y1 = -1, n = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (Math.abs(d[i] - 32) + Math.abs(d[i + 1] - 64) + Math.abs(d[i + 2] - 96) > 60) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } } return { n, x0: x0 / W, x1: (x1 + 1) / W, y0: y0 / H, y1: (y1 + 1) / H }; }, at, w, h);
export default {
  async presets(t) {
    const bad = [];
    for (const x of catalog.TEXT_PRESETS) { const p = blank(); text(p, x.id === 'kannada' ? 'ನಮಸ್ಕಾರ' : 'Hello world', { dur: 3, animIn: x.animIn ?? '', animLoop: x.animLoop ?? '' }, { ...x.style, text: x.id === 'kannada' ? 'ನಮಸ್ಕಾರ' : 'Hello world' }); await load(t, p); const k = await ink(t, 2.8); if (k.n < 80) bad.push(`${x.id}: hardly visible (${k.n} px)`); if (!x.style.bgFull && (k.x0 < 0.001 || k.x1 > 0.999)) bad.push(`${x.id}: runs off the side`); }
    t.check(`${catalog.TEXT_PRESETS.length} presets show`, !bad.length, bad); const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length, q.glErrors);
  },
  async animations(t) {
    const p0 = blank(), c = text(p0, 'Moving words here', { dur: 3 }, { color: '#ffb020' }); /* a light passing over white letters shows nothing */ await load(t, p0); const base = await ink(t, 1.5), bad = [];
    for (const [list, key] of [[catalog.ANIM_IN, 'animIn'], [catalog.ANIM_IN, 'animOut']]) for (const a of list) { const p = structuredClone(p0); Object.assign(model.findClip(p, c.id).clip, { [key]: a.id, animInDur: 1, animOutDur: 1 }); await load(t, p); const s = await ink(t, key === 'animIn' ? 0.25 : 2.75), e = await ink(t, 1.5); if (JSON.stringify(s) === JSON.stringify(base)) bad.push(`${key} ${a.id}: nothing moves`); if (Math.abs(e.n - base.n) > base.n * 0.06) bad.push(`${key} ${a.id}: does not settle to plain text (${e.n} against ${base.n} px)`); }
    for (const a of catalog.ANIM_LOOP) { const p = structuredClone(p0); model.findClip(p, c.id).clip.animLoop = a.id; await load(t, p); const s = await t.ev(async () => { const x = await T.pixels(0.31, 180, 320); let d = 0; for (const at of [1.42, 0.6, 0.85, 1.9, 2.2]) if (d < 0.02) d = Math.max(d, T.diff(x, await T.pixels(at, 180, 320))); return d; }); if (s < 0.02) bad.push(`loop ${a.id}: nothing moves`); }
    t.check('all text animations move and settle', !bad.length, bad);
  },
  /** Text must keep inside the frame: long words without spaces, and huge sizes. */
  async longWords(t) {
    for (const [name, s] of [['a web address', 'www.averyveryverylongwebaddresswithoutspaces.example.com/path'], ['Japanese', 'これはとても長い日本語の文章なので折り返しが必要です確認してください'], ['Thai', 'นี่คือประโยคภาษาไทยที่ยาวมากและไม่มีช่องว่างระหว่างคำเลย']]) { const p = blank(1080, 1920); text(p, s, { dur: 3 }); await load(t, p); const k = await ink(t, 1); t.check(`${name} wraps inside the frame`, k.n > 0 && k.x0 > 0.001 && k.x1 < 0.999, k); }
  },
  async hugeText(t) {
    const p = blank(1080, 1920); text(p, 'WOW\nBIG', { dur: 3, scale: 4 }, { size: 400 }); await load(t, p);
    const r = await t.ev(async () => { const t0 = performance.now(); const s = await T.look(1); return { sd: s.sd, ms: Math.round(performance.now() - t0), toasts: T.toasts() }; }); t.check('draws', r.sd > 5, r); t.measure('ms', r.ms);
    const q = blank(1080, 1920); text(q, Array.from({ length: 80 }, (_, i) => `Line ${i} of a very long credit roll`).join('\n'), { dur: 3, scale: 0.12 }, { size: 88 }); await load(t, q);
    const k = await ink(t, 1); const want = (80 * 88 * 1.15 * 0.12) / 1920; t.check('80 lines are all there when shrunk to fit', k.y1 - k.y0 > want * 0.92, { shown: +(k.y1 - k.y0).toFixed(3), want: +want.toFixed(3) });
  },
  async scripts(t) {
    for (const [name, s, font] of [['Kannada', 'ಮೈಸೂರು ದಸರಾ ಶುಭಾಶಯಗಳು', 'Noto Sans Kannada'], ['Kannada in a Latin font', 'ಕ್ಷಮಿಸಿ', 'Poppins'], ['emoji', '👨‍👩‍👧‍👦🇮🇳👍🏽', 'Geist'], ['Arabic', 'مرحبا بالعالم', 'Geist'], ['only spaces', '   ', 'Geist'], ['empty', '', 'Geist'], ['mixed', 'Mysuru ಮೈಸೂರು 🎉', 'Anton']]) {
      for (const loop of ['', 'wave', 'karaoke']) { const p = blank(); text(p, s, { dur: 3, animLoop: loop }, { font }); await load(t, p); const k = await ink(t, 1); const want = s.trim() ? k.n > 40 : k.n === 0; t.check(`${name}${loop ? ` with ${loop}` : ''}`, want, k); }
    }
    // Joined letters must not be cut apart by letter animations: same width with and without.
    const w = []; for (const a of ['', 'wave']) { const p = blank(); text(p, 'ಕ್ಷಮಿಸಿ', { dur: 3, animLoop: a }, { font: 'Noto Sans Kannada' }); await load(t, p); const k = await ink(t, 0.0001); w.push(k.x1 - k.x0); } t.check('Kannada keeps its joined shapes when animated', Math.abs(w[0] - w[1]) < 0.02, w);
  },
  async stickers(t) {
    const bad = []; for (const s of [...catalog.STICKERS.flatMap((g) => g.items.map((x) => x[0])), ...catalog.SHAPES.map((n) => `shape:${n.id}:#ff8800`)]) { const p = blank(); add(p, 'sticker', { sticker: s, dur: 3 }); await load(t, p); const k = await ink(t, 1); if (k.n < 60) bad.push(`${s}: ${k.n} px`); }
    t.check('all stickers and shapes show', !bad.length, bad);
  },
};
