// The looks of texts and their sheet: word art, bubbles, templates and arcs measured in the engine's own picture, the file beside the preview, and every tab by finger at several widths.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import * as looks from '../../../src/core/textlooks.ts';
import { add, catalog, load as put_, model, project, text } from '../build.mjs';
import { OUT, Skip, exportTo, sleep } from '../lib.mjs';
const load = async (t, p) => { await t.ev(() => epic.player.resize(120, 120)); await put_(t, p); };
const scene = (W = 640, H = 360, bg = '#00ff00') => { const p = project([], W, H); p.bg.color = bg; return p; };
/** Loads a scene and waits until its fonts are there: the picture no longer changes. */
const still = async (t, p, at = 1.5, W = 640, H = 360) => { await load(t, p); await t.ev(async (at, W, H) => { let was = null, same = 0; for (let i = 0; i < 40 && same < 3; i++) { await document.fonts.ready; const d = await T.pixels(at, W, H); same = was && T.diff(d, was) === 0 ? same + 1 : 0; was = d; await new Promise((r) => setTimeout(r, 90)); } globalThis.__pic = was; }, at, W, H); };
const wear = (style, s, part = 'both') => { const q = { ...model.DEFAULT_TEXT, size: 64, text: s, font: /[\u0c80-\u0cff]/.test(s) ? 'Baloo Tamma 2' : 'Geist' }; looks.dress(q, style, part); return q; };
const LONG = { latin: ['W', 'WORDS', 'A long line of forty letters for bubbles'], kannada: ['ಕ', 'ಕನ್ನಡಿಗ', 'ಮೈಸೂರು ದಸರಾ ಶುಭಾಶಯಗಳು ಎಲ್ಲರಿಗೂ ನಮಸ್ಕಾರ ಸ್ನೇಹಿತರೇ ಬನ್ನಿ'] };

const inside = (list) => async (t) => {
  // White words on a red plate over green: no white point may touch the green.
  const bad = []; let n = 0; for (const b of looks.BUBBLES.filter((x, i, a) => a.findIndex((y) => y.style.plate.id === x.style.plate.id) === i)) for (const s of list) {
    const p = scene(), q = wear({ ...b.style, plate: { id: b.style.plate.id }, bg: '#ff0000', color: '#ffffff' }, s); text(p, s, { dur: 3 }, q); await still(t, p); n++;
    const r = await t.ev(() => { const d = __pic, W = 640, H = 360, green = (i) => d[i] < 90 && d[i + 1] > 200 && d[i + 2] < 90; let ink = 0, out = 0; for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) { const i = (y * W + x) * 4; if (d[i] < 200 || d[i + 1] < 200 || d[i + 2] < 200) continue; ink++; if (green(i - 8) || green(i + 8) || green(i - W * 8) || green(i + W * 8)) out++; } return { ink, out }; });
    if (r.ink < 20 || r.out) bad.push([b.id, s.length, r]);
  }
  t.check(`${n} bubbles hold their words`, !bad.length, bad);
};
const sheet = async (t, s = 'My own words', o = {}) => { const p = scene(1080, 1920, '#31506b'), c = text(p, s, { start: 0.5, dur: 2, ...o }); await load(t, p); await t.ev((id) => epic.set({ sel: [id], sheet: null }), c.id); await sleep(300); return c.id; };
const clip = (t, id) => t.ev((id) => epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === id), id);
const openSheet = async (t) => { if (t.d.touch) { await t.ui.press(/^Style$/); await sleep(500); } else await t.ev(() => epic.set({ inspect: 'text' })); await sleep(300); };
const tab = async (t, n) => { const go = () => t.d.touch ? t.ui.press(new RegExp(`^${n}$`), 'tab') : t.ev((n) => [...document.querySelectorAll('.tx-tabs [role=tab]')].find((e) => e.textContent === n).click(), n) /* on a computer the clip has an Animations tab of its own */, there = (timeout) => t.page.waitForFunction((n) => document.querySelector('.tx-tabs .on')?.textContent === n, { timeout, polling: 60 }, n); await go(); await there(3000).catch(async () => { await go(); /* the sheet was still on its way up */ await there(5000); }).catch(() => { throw new Error(`the tab ${n} did not open`); }); await sleep(400); };
/** One of the parts of the Styles tab, by its middle; the timeline behind has buttons of the same name. */
const part_ = async (t, n) => { await t.ev(() => { document.querySelector('.sheet-body')?.scrollTo(0, 0); }); const w = await t.ev((n) => { const e = [...document.querySelectorAll('.tx-parts button')].find((x) => x.textContent === n); e.scrollIntoView({ block: 'nearest', inline: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, n); await t.ui.tap(...w); await sleep(250); };
const TABS = ['Templates', 'Fonts', 'Styles', 'Effects', 'Animations', 'Bubbles'];

export default {
  async art(t) {
    const bad = []; for (const a of [...looks.WORD_ART, ...looks.TEXT_STYLES, ...looks.BUBBLES]) for (const s of ['Hello', 'ಕ್ಷಮಿಸಿ']) { const p = scene(640, 360, '#204060'); text(p, s, { dur: 3 }, { ...wear(a.style, s), size: 90 }); await load(t, p); const n = await t.ev(async () => { const d = await T.pixels(1, 320, 180); let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 32) + Math.abs(d[i + 1] - 64) + Math.abs(d[i + 2] - 96) > 60) n++; return n; }); if (n < 500) bad.push([a.id, s, n]); }
    t.check(`${looks.WORD_ART.length} effects, ${looks.TEXT_STYLES.length} styles and ${looks.BUBBLES.length} bubbles show, in Latin and Kannada`, !bad.length, bad);
    if (!t.phone) { const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length, q.glErrors); }
  },
  async templates(t) {
    // Each stands whole inside an upright picture, at rest and with its words.
    const bad = []; for (const x of looks.TEXT_TEMPLATES.filter((x) => x.id.startsWith('t-'))) for (const own of [x.style.text, 'ಮೈಸೂರು ದಸರಾ']) {
      const p = scene(1080, 1080, '#204060'), q = { ...model.DEFAULT_TEXT, text: own }; looks.wear(q, x); text(p, own, { dur: 4, animIn: x.animIn ?? '', animLoop: x.animLoop === 'flicker' ? '' : x.animLoop ?? '' }, q); await load(t, p);
      const r = await t.ev(async () => { const S = 270, d = await T.pixels(3, S, S); let n = 0, edge = 0; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; if (Math.abs(d[i] - 32) + Math.abs(d[i + 1] - 64) + Math.abs(d[i + 2] - 96) > 60) { n++; if (!x || !y || x === S - 1 || y === S - 1) edge++; } } return { n, edge }; }); if (r.n < 250 || r.edge) bad.push([x.id, own.slice(0, 8), r]);
    }
    t.check('every template shows and stays inside the picture', !bad.length, bad);
  },
  /** Seven round letters with room between them: their middles lie on one circle. */
  async curve(t) {
    const off = []; for (const bend of [0.3, 0.6, -0.3, -0.6]) {
      const p = scene(640, 640, '#000000'); text(p, 'ooooooo', { dur: 3 }, { font: 'Poppins', size: 80, spacing: 0.25, bend }); await still(t, p, 1.5, 640, 640);
      off.push(await t.ev(() => {
        const W = 640, d = __pic, seen = new Uint8Array(W * W), pts = []; for (let i = 0; i < W * W; i++) if (!seen[i] && d[i * 4] > 127) { const l = [i]; seen[i] = 1; let x = 0, y = 0, n = 0; while (l.length) { const k = l.pop(), X = k % W, Y = (k / W) | 0; x += X; y += Y; n++; for (const q of [k - 1, k + 1, k - W, k + W]) if (q >= 0 && q < W * W && !seen[q] && d[q * 4] > 127) { seen[q] = 1; l.push(q); } } if (n > 60) pts.push([x / n, y / n]); }
        const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [0, 0, 0]; for (const [x, y] of pts) { const r = [x, y, 1], z = x * x + y * y; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) A[i][j] += r[i] * r[j]; B[i] += r[i] * z; } }
        const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]), D = det(A), s = [0, 1, 2].map((k) => det(A.map((r, i) => r.map((v, j) => (j === k ? B[i] : v)))) / D), cx = s[0] / 2, cy = s[1] / 2, R = Math.sqrt(s[2] + cx * cx + cy * cy);
        return [pts.length, +((Math.max(...pts.map(([x, y]) => Math.abs(Math.hypot(x - cx, y - cy) - R))) / 80) * 100).toFixed(2)];
      }));
    }
    t.check('letters sit on the curve, within 1.5% of their size', off.every(([n, e]) => n === 7 && e < 1.5), off); t.measure('off by, % of the size', off.map((x) => x[1]));
  },
  bubblesLatin: inside(LONG.latin), bubblesKannada: inside(LONG.kannada),
  async file(t) {
    const W = 640, H = 360, p = scene(W, H, '#204060'), pick = [['a-neonblue', 'letters'], ['a-gold', 'letters'], ['a-block', 'letters'], ['b-burst', 'both'], ['b-tag', 'both']].map(([id, part]) => [[...looks.WORD_ART, ...looks.BUBBLES].find((x) => x.id === id).style, part]);
    pick.forEach(([s, part], i) => text(p, 'ಕನ್ನಡ', { start: i, dur: 1 }, { ...wear(s, 'ಕನ್ನಡ', part), size: 110 })); text(p, 'ಮೈಸೂರು ದಸರಾ', { start: pick.length, dur: 1 }, { ...wear(looks.WORD_ART[2].style, 'ಕ', 'letters'), size: 80, bend: 0.4 });
    await still(t, p, 0.5); const f = await exportTo(t, null, { height: H, fps: 30, codec: 'avc', format: 'mp4', quality: 1, audioOnly: false }, 'text-looks.mp4'), off = [];
    for (let i = 0; i <= pick.length; i++) { const pic = await t.ev(async (x) => Array.from(await T.pixels(x, 640, 360)).filter((_, k) => k % 4 === 1), i + 0.5 + 1e-4), b = execFileSync('ffmpeg', ['-v', 'error', '-i', f.file, '-vf', `select=eq(n\\,${i * 30 + 15}),scale=640:360`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 }); let d = 0; pic.forEach((v, k) => { d += Math.abs(v - b[k * 3 + 1]); }); off.push(+(d / pic.length).toFixed(2)); }
    t.check('the file has the same letters', Math.max(...off) < 4, off); t.measure('off, of 255', off);
  },
  /** Adding, choosing in every tab, and what stays. */
  async use(t) {
    const id = await sheet(t); await openSheet(t); const now = () => clip(t, id);
    const tabs = await t.ev(() => [...document.querySelectorAll('.tx-tabs [role=tab]')].map((e) => e.textContent)); t.check('six tabs in their order', tabs.join() === TABS.join(), tabs);
    await tab(t, 'Templates'); await t.ui.press(/^Chapter$/); await sleep(300); let c = await now(); t.check('a template keeps the words that were typed', c.text.text === 'My own words' && c.text.font === 'DM Serif Display', c.text);
    await tab(t, 'Effects'); await t.ui.press(/^Gold$/); await sleep(300); c = await now(); t.check('an effect keeps the font', c.text.fill?.length > 3 && c.text.font === 'DM Serif Display', c.text);
    await tab(t, 'Bubbles'); await t.ui.press(/^Speech$/); await sleep(300); c = await now(); t.check('a bubble', c.text.plate?.id === 'speech' && c.text.bgOn, c.text); await t.ui.press(/^None$/); await sleep(300); c = await now(); t.check('None takes the bubble off', !c.text.plate && !c.text.bgOn, c.text);
    await tab(t, 'Styles'); await t.ui.press(/^Yellow, black outline$/); await sleep(300); c = await now(); t.check('a ready style takes the effect off', !c.text.fill && c.text.stroke > 0 && c.text.color === '#ffe03a', c.text);
    for (const [part, press, ok] of [['Glow', /^Glow #ff2d6f$/, (x) => x.glow?.color === '#ff2d6f'], ['Stroke', /^Second stroke #ffd91a$/, (x) => !!x.line2], ['Background', /^Background #1f7aff$/, (x) => x.bgOn && x.bg === '#1f7aff'], ['Shadow', /^Shadow #000000$/, (x) => !!x.cast], ['Bold italic', /^Underline$/, (x) => x.underline], ['Case', /^All capitals$/, (x) => x.upper], ['Text', /^Color #ff3b30$/, (x) => x.color === '#ff3b30']]) { await part_(t, part); await sleep(300); await t.ui.press(press); await sleep(250); c = await now(); t.check(part, ok(c.text), c.text); }
    await part_(t, 'Curve'); await t.ev(() => [...document.querySelectorAll('.tx input[role=switch]')].at(-1).click()); await sleep(250); c = await now(); t.check('the curve', c.text.bend === 0.5, c.text);
    t.check('sliders have their diamonds for keys', await (async () => { await part_(t, 'Spacing'); return (await t.ev(() => document.querySelectorAll('.tx .px-key').length)) === 2; })());
    await tab(t, 'Fonts'); await t.ui.press(/^Search fonts$/); await sleep(250); await t.page.keyboard.type('lobster'); await sleep(900); await t.ui.press(/^Lobster$/); for (let i = 0; i < 30 && (c = await now()).text.font !== 'Lobster'; i++) await sleep(150); t.check('a font by its name', c.text.font === 'Lobster', c.text.font);
    await tab(t, 'Animations'); await t.ui.press(/^Typewriter$/); await sleep(300); c = await now(); t.check('an animation', c.animIn === 'type', c.animIn); await t.ev(() => epic.player.pause()); await t.ui.press(/^Loop$/); await sleep(300); await t.ui.press(/^Wave$/); await sleep(500); await t.ev(() => epic.player.pause()); await t.ev(() => { const e = document.querySelector('.tx input[aria-label="Speed"]'), s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(e, '2'); e.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(300); c = await now(); t.check('a loop and its speed', c.animLoop === 'wave' && c.loopSpeed === 2, [c.animLoop, c.loopSpeed]);
    t.check('the words are still the same', c.text.text === 'My own words', c.text.text); t.check('no errors', !t.errors.length, t.errors);
  },
  async bar(t) {
    if (!t.d.touch) throw new Skip('phones only'); const id = await sheet(t, 'First line\nSecond line'); const p = await t.ev(() => epic.get().project.tracks.length);
    const names = await t.ev(() => [...document.querySelectorAll('.dock-row button')].map((e) => e.innerText.trim())); t.check('the row of a text', names.slice(0, 13).join() === 'Add text,Style,Animations,Delete,Split,Duplicate,Lasting text,Effects,Fonts,Bubbles,Tracking,Auto split,Layers', names);
    await t.ui.press(/^Auto split$/); await t.page.waitForFunction(() => epic.get().project.tracks.flatMap((k) => k.clips).filter((c) => c.text).length > 1, { timeout: 4000 }).catch(() => {}); await sleep(200); let all = await t.ev(() => epic.get().project.tracks.flatMap((k) => k.clips).filter((c) => c.text).map((c) => [c.text.text, +c.start.toFixed(2), +c.dur.toFixed(2)])); t.check('one text for each line, sharing the time', all.length === 2 && all[0][0] === 'First line' && Math.abs(all[0][2] + all[1][2] - 2) < 0.02 && Math.abs(all[1][1] - all[0][1] - all[0][2]) < 0.02, all);
    await t.ev((id) => epic.set({ sel: [id] }), id); await sleep(200); await t.ui.press(/^Lasting text$/); await sleep(300); const c = await clip(t, id); t.check('it lasts the whole video', c.start === 0 && Math.abs(c.dur - 2.5) < 0.03, [c.start, c.dur, p]);
    await t.ui.press(/^Add text$/); await t.page.waitForFunction(() => epic.get().sheet === 'i:text' && !!document.querySelector('.tx-tabs .on'), { timeout: 5000 }).catch(() => {}); await sleep(600); const s = await t.ev(() => ({ sheet: epic.get().sheet, tab: document.querySelector('.tx-tabs .on')?.textContent, n: epic.get().project.tracks.flatMap((k) => k.clips).filter((c) => c.text).length })); t.check('a new text opens its sheet on the templates', s.sheet === 'i:text' && s.tab === 'Templates' && s.n === 3, s);
    await t.ui.press(/^Sale$/); await sleep(300); const q = await clip(t, await t.ev(() => epic.get().sel[0])); t.check('an untouched text gets the sample words', q.text.text.startsWith('50% OFF'), q.text.text);
  },
  async allCaptions(t) {
    const p = scene(1080, 1920, '#31506b'), a = text(p, 'first caption', { start: 0, dur: 1, caption: true }), b = text(p, 'second caption', { start: 1, dur: 1, caption: true }), o = text(p, 'a title', { start: 0, dur: 2 }); await load(t, p); await t.ev((id) => epic.set({ sel: [id] }), a.id); await sleep(300); await openSheet(t); await tab(t, 'Effects'); await t.ui.press(/^Fire$/); await sleep(300);
    const [x, y, z] = [await clip(t, a.id), await clip(t, b.id), await clip(t, o.id)]; t.check('goes to all captions, not to other texts', x.text.fill && y.text.fill && !z.text.fill && y.text.text === 'second caption', [x.text, y.text, z.text]);
    await t.ev(() => document.querySelector('.tx > .toggle input').click()); await sleep(200); await t.ui.press(/^Ice$/); await sleep(300); const [m, n] = [await clip(t, a.id), await clip(t, b.id)]; t.check('switched off, only to this one', JSON.stringify(m.text.fill) !== JSON.stringify(n.text.fill), [m.text.fill, n.text.fill]); await t.ev(() => document.querySelector('.tx > .toggle input').click());
  },
  /** All tabs at the widths of real phones: nothing cut off, everything large enough for a finger. */
  async widths(t) {
    if (t.phone) throw new Skip('the width of a phone does not change'); if (!t.d.touch) throw new Skip('phones only'); await sheet(t, 'ಮೈಸೂರು words'); await openSheet(t); const bad = [];
    for (const [w, h] of [[320, 568], [360, 640], [390, 844], [430, 932], [600, 960]]) { await t.page.setViewport({ width: w, height: h, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await sleep(500);
      for (const n of TABS) { await tab(t, n); for (const part of n === 'Styles' ? ['Text', 'Stroke', 'Shadow', 'Spacing', 'Case'] : ['']) { if (part) await part_(t, part);
        bad.push(...(await t.ev((w, n) => {
          const out = [], box = document.querySelector('.sheet-body').getBoundingClientRect(), rows = '.tx-tabs, .fx-tabs, .tx-row, .tx-dots, .tx-ready'; if (document.documentElement.scrollWidth > innerWidth) out.push([w, n, 'scrolls sideways']);
          for (const e of document.querySelectorAll('.tx button, .tx textarea, .tx input, .tx canvas')) { const r = e.getBoundingClientRect(); if (!r.width || e.type === 'range' || e.matches('.num, .tx-mix input, .toggle input, .tx-star')) continue; if (!e.closest(rows) && (r.left < box.left - 0.5 || r.right > box.right + 0.5)) out.push([w, n, 'cut off', e.getAttribute('aria-label') ?? e.className]);
            if (e.tagName === 'CANVAS') continue; const b = getComputedStyle(e, '::before'), up = b.content !== 'none' && b.position === 'absolute' ? -parseFloat(b.top) - parseFloat(b.bottom) : 0, wide = b.content !== 'none' && b.position === 'absolute' ? -parseFloat(b.left) - parseFloat(b.right) : 0; if (r.height + Math.max(0, up) < 43.5 || r.width + Math.max(0, wide) < 39.5) out.push([w, n, 'small', e.getAttribute('aria-label') || e.textContent, Math.round(r.width + wide), Math.round(r.height + up)]); }
          return out.slice(0, 6); }, w, `${n} ${part}`))); await t.page.screenshot({ path: path.join(OUT, `text-${w}-${n}${part}.png`) }).catch(() => {}); } } }
    t.check('all tabs fit and can be tapped at 320, 360, 390, 430 and 600', !bad.length, bad);
  },
};
void add; void catalog;
