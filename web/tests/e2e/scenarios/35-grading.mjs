// Color work measured: no visible steps in soft gradients, and wheels, filters and tables do what they say on screen.
import { add, catalog, imp, load, model, project, put } from '../build.mjs';
import { OUT } from '../lib.mjs';
import { needOf } from '../../../src/core/wear.ts';

/** A dark evening sky, where steps show first, with a filter or grade laid over it. */
const sky = (o) => { const p = project([], 640, 360); Object.assign(p.bg, { type: 'gradient', color: '#0c1220', color2: '#41506a' }); if (o) add(p, 'fx', { start: 0, dur: 3, effect: '', ...o }); return p; };
/** How far soft areas stray from a smooth run, in steps of 1/255: averages of 24 x 3 pixels against a straight line through their neighbours. The longest flat run is in pixels. Parts pushed all the way to black are left out: they are meant to be flat. */
const steps = (t) => t.ev(async () => {
  const W = 640, H = 360, d = await T.pixels(1, W, H), out = []; let flat = 0;
  for (let c = 0; c < 3; c++) for (const x0 of [40, 300, 560]) {
    const v = Array.from({ length: 120 }, (_, k) => { let s = 0; for (let y = k * 3; y < k * 3 + 3; y++) for (let x = x0; x < x0 + 24; x++) s += d[(y * W + x) * 4 + c]; return s / 72; });
    for (let k = 5; k < 115; k++) { let m = 0; if (Math.min(...v.slice(k - 5, k + 6)) < 1) continue; for (let q = -5; q <= 5; q++) m += v[k + q]; out.push(Math.abs(v[k] - m / 11)); }
    let run = 1; for (let k = 1; k < 120; k++) { run = v[k] >= 1 && Math.abs(v[k] - v[k - 1]) < 0.02 ? run + 1 : 1; flat = Math.max(flat, run * 3); }
  }
  out.sort((a, b) => a - b); return { mean: +(out.reduce((a, b) => a + b, 0) / out.length).toFixed(3), worst: +out.at(-1).toFixed(3), flat };
});

export default {
  async gradients(t) {
    const list = [['nothing', null], ['daybreak', { filter: 'daybreak' }], ['streetlamp', { filter: 'streetlamp', filterAmount: 1 }], ['haldi', { filter: 'haldi' }], ['exposure', { adjust: { ...model.ZERO_ADJUST, exposure: 0.6, contrast: 0.4 } }], ['curve', { grade: { curves: { m: [[0, 0], [0.25, 0.4], [1, 1]] } } }], ['fade', { effect: 'blackout', effectAmount: 0.5 }]], got = {};
    for (const [n, o] of list) { await load(t, sky(o)); got[n] = await steps(t); }
    t.measure('strayFromSmooth', got);
    const bad = Object.entries(got).filter(([, s]) => s.mean > 0.22 || s.worst > 0.95); t.check('soft gradients have no steps', !bad.length, bad);
  },
  async wheels(t) {
    const p = project([], 640, 360); p.bg.color = '#808080'; const c = add(p, 'fx', { start: 0, dur: 3, effect: '' }); await load(t, p);
    const px = () => t.ev(async () => { const d = await T.pixels(1, 64, 36), i = (18 * 64 + 32) * 4; return [d[i], d[i + 1], d[i + 2]]; });
    const was = await px(); await t.ev((id) => { epic.editClip(id, (q) => { q.grade = { wheels: { mid: [1, 0, 0] } }; }); }, c.id); const red = await px();
    t.check('the middle wheel turns grey towards red', red[0] > was[0] + 15 && red[1] < was[1], { was, red });
    await t.ev(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }))); const back = await px(); t.check('undo takes it back', back.every((v, i) => Math.abs(v - was[i]) < 2), { was, back });
  },
  /** Filters with a table go through three different programs: alone, with own adjustments, and with a grade. All must agree where they should. */
  async cookedPaths(t) {
    const [a] = await imp(t, 'pic.jpg'), p = project([a], 640, 360), c = put(p, a, { dur: 3, fit: 'cover' }), bad = []; await load(t, p);
    for (const f of catalog.FILTERS.filter((x) => x.cook && !Object.keys(x.look).length).slice(0, 6)) {
      Object.assign(c, { filter: f.id, filterAmount: 1 }); delete c.grade; c.adjust = { ...model.ZERO_ADJUST }; await load(t, p); await t.ev(async () => { globalThis.__one = await T.pixels(1, 320, 180); });
      const far = []; for (const o of [{ adjust: { ...model.ZERO_ADJUST, exposure: 0.0001 } }, { grade: { curves: { m: [[0, 0], [0.5, 0.501], [1, 1]] } } }, { grade: { curves: { m: [[0, 0], [0.5, 0.501], [1, 1]] } }, adjust: { ...model.ZERO_ADJUST, exposure: 0.0001 } }]) { delete c.grade; c.adjust = { ...model.ZERO_ADJUST }; Object.assign(c, o); await load(t, p); far.push(await t.ev(async () => T.diff(await T.pixels(1, 320, 180), __one))); }
      if (far.some((v) => v > 1.2)) bad.push(`${f.id}: ${far.map((v) => v.toFixed(2))}`);
    }
    t.check('one filter looks the same whichever program draws it', !bad.length, bad);
    const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length, q.glErrors);
  },
  /** Speed, size and colours of an effect, each compared with the untouched one. */
  async settings(t) {
    const [a] = await imp(t, 'pic.jpg'), p = project([a], 640, 360), c = put(p, a, { dur: 3, fit: 'cover' }), bad = [];
    const draw = async (o) => { for (const k of ['effectSpeed', 'effectSize', 'tones']) delete c[k]; Object.assign(c, o); await load(t, p); return t.ev(async (first) => { const d = [await T.pixels(1.3, 320, 180), await T.pixels(0.2, 320, 180)]; if (first) { globalThis.__one = d; return 0; } return Math.max(...d.map((q, i) => T.diff(q, __one[i]))); }, !o); }; /* two moments: the frame of Camera Focus is gone at the second */
    const few = new Set('fireworks goldrain countdown garland detailboxes edgeglow'.split(' ')); // these draw small things and leave the rest of the picture alone: their colours are a small part of it
    for (const e of catalog.EFFECTS) { const s = catalog.effectSets(e.id); if ((!s.size && !s.tones) || needOf(e.id) || e.id === 'detailloops') continue; /* these need a person who was found: 36-worn, 41-staged */ Object.assign(c, { effect: e.id, effectAmount: 0.7 }); await draw(null); if (s.size && e.id !== 'smoothskin' /* no face in this picture */ && await draw({ effectSize: 2 }) < 0.25) bad.push(`${e.id}: size`); if (s.tones && await draw({ tones: ['#ff0000', '#00ff00'] }) < (few.has(e.id) ? 1.5 : 5)) bad.push(`${e.id}: colours`); }
    c.effect = 'wave'; await draw(null); if (await draw({ effectSpeed: 2 }) < 1) bad.push('speed');
    t.check('every size and colour setting shows', !bad.length, bad); const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length, q.glErrors);
  },
  /** A colour table from a file is still there after the page was closed, and on a copy of the project opened from its backup file. Only with the development server. */
  async tableKept(t) {
    const cube = ['TITLE "swap"', 'LUT_3D_SIZE 2', ...Array.from({ length: 8 }, (_, i) => `${i >> 2} ${(i >> 1) & 1} ${i & 1}`)].join('\n'); // red and blue change places
    const px = () => t.ev(async () => { const d = await T.pixels(1, 64, 36), i = (18 * 64 + 32) * 4; return [d[i], d[i + 1], d[i + 2]]; }), swapped = (x) => Math.abs(x[0] - 64) < 5 && Math.abs(x[2] - 192) < 5;
    const id = await t.ev(async (c, text) => { const S = await import('/src/ui/home/storage.ts'), p = await S.createProject('16:9'), x = await epic.addExtra('lut', new File([text], 'swap.cube')); epic.edit((q) => { q.bg.color = '#c08040'; c.grade = { lut: { id: x.id, amount: 1 } }; q.tracks.push({ id: 'fx1', kind: 'fx', muted: false, hidden: false, locked: false, clips: [c] }); }); await T.flush(); await new Promise((r) => setTimeout(r, 2500)); await S.flush(); return p.id; }, model.newClip('fx', { start: 0, dur: 3 }), cube);
    t.check('the table works', swapped(await px()), await px());
    const again = (how) => t.ev(async ({ id, how }) => { const S = await import('/src/ui/home/storage.ts'); if (how === 'backup') { const f = await S.makeBackup(id); await S.openBackup(f); } else await S.openProject(id); await new Promise((r) => setTimeout(r, 1200)); const d = await epic.player.remote.call('pixels', [1, 64, 36]), i = (18 * 64 + 32) * 4; return [d[i], d[i + 1], d[i + 2]]; }, { id, how });
    await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction('window.epic'); await t.ev(() => epic.player.ready);
    let x = await again('open'); t.check('and after closing and opening the page', swapped(x), x); x = await again('backup'); t.check('and on a copy from the backup file', swapped(x), x);
  },
  /** Smooth skin works on the face and leaves the rest of the picture alone. */
  async skin(t) {
    const [a] = await imp(t, 'astro.png'), p = project([a], 512, 512), c = put(p, a, { dur: 3 }); await load(t, p); await t.ev(async () => { globalThis.__one = await T.pixels(1, 512, 512); });
    Object.assign(c, { effect: 'smoothskin', effectAmount: 1, effectSize: 2 }); await load(t, p);
    const r = await t.ev(async () => { const d = await T.pixels(1, 512, 512), at = (x0, y0, x1, y1) => { let s = 0, n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++, n++) s += Math.abs(d[(y * 512 + x) * 4 + 1] - __one[(y * 512 + x) * 4 + 1]); return +(s / n).toFixed(2); }; return { face: at(190, 90, 250, 180), helmet: at(320, 380, 480, 500), flag: at(10, 20, 70, 160) }; });
    t.check('the face changes, the helmet and the flag do not', r.face > 0.8 && r.helmet < 0.4 && r.flag < 0.6, r);
  },
  /** The panels as a person uses them: pick, compare while holding, more settings, last used, favourites. */
  async panels(t) {
    const [a] = await imp(t, 'pic.jpg'), p = project([a], 360, 640), c = put(p, a, { dur: 3, fit: 'cover' }); await load(t, p); const phone = t.d.w < 700;
    const inspect = (id) => t.ev(({ id, tab, phone }) => epic.set(phone ? { sel: [id], sheet: `i:${tab}`, inspect: tab } : { sel: [id], inspect: tab, onClip: { effect: true, text: false }, ...({ filter: { panel: 'filters' }, effect: { panel: 'effects' } })[tab] }), { id: c.id, tab: id, phone }); // on a computer one chooses on the left
    const press = (name) => t.ev((n) => { const b = [...document.querySelectorAll('.fx button, .fx-chosen button')].find((x) => (x.getAttribute('aria-label') ?? x.title ?? '') === n || x.title === n || x.textContent.trim() === n); if (!b) return false; b.click(); return true; }, name);
    const clip = () => t.ev((id) => structuredClone(epic.get().project.tracks[0].clips.find((x) => x.id === id)), c.id), seen = () => t.ev(async () => { await T.flush(); await new Promise((r) => setTimeout(r, 120)); return T.stat(await T.pixels(1, 90, 160), 90, 160).mean; });
    const before = await seen(); await inspect('filter'); await t.page.waitForSelector('.fx-tile'); await press('Mono'); await t.ev(() => T.flush()); t.check('a filter is picked', await press('Noir') && (await clip()).filter === 'noir'); const dark = await seen();
    const cmp = await t.page.$('.fx-compare'), box = await cmp.boundingBox(); await t.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await t.page.mouse.down(); const held = await seen(); await t.page.mouse.up(); const after = await seen();
    t.check('holding Compare shows the picture without it, letting go brings it back', Math.abs(held - before) < 1.5 && Math.abs(after - dark) < 1.5 && Math.abs(dark - before) > 5, { before, dark, held, after }); t.check('comparing changes nothing', (await clip()).filter === 'noir');
    t.check('the last used are kept', await press('Recent') && await t.ev(() => document.querySelectorAll('.fx-tile').length === 1)); t.check('favourites', await press('Favourite') && await press('Favourites') && await t.ev(() => document.querySelectorAll('.fx-tile').length === 1));
    await t.page.screenshot({ path: `${OUT}/looks-filter-${t.d.name ?? (phone ? 'phone' : 'desk')}.png` });
    await inspect('effect'); await t.page.waitForSelector('.fx-tabs'); await press('Retro'); await t.page.waitForFunction(() => [...document.querySelectorAll('.fx-tile')].some((x) => x.title === 'Halftone')); await press('Halftone'); await press('More settings'); await t.ev(() => T.flush());
    const labels = await t.ev(() => [...document.querySelectorAll('.fx-sets label')].map((x) => x.textContent.trim())); t.check('an effect shows its own settings', labels.some((x) => /Dot size/.test(x)) && labels.some((x) => /Dark color/.test(x)), labels);
    await t.page.screenshot({ path: `${OUT}/looks-effect-${phone ? 'phone' : 'desk'}.png` }); for (const tab of ['wheels', 'curves']) { await inspect('adjust'); await t.page.waitForSelector('.px .chips, .sheet .chips'); await t.ev((n) => [...document.querySelectorAll('.chips button')].find((x) => x.textContent.trim().toLowerCase() === n)?.click(), tab); await t.ev(() => T.flush()); await t.page.screenshot({ path: `${OUT}/looks-${tab}-${phone ? 'phone' : 'desk'}.png` }); }
    await t.ev((id) => { epic.editClip(id, (q) => { q.effectSize = 1.7; }); }, c.id); await inspect('effect'); await t.page.waitForSelector('.fx-tabs'); await press('Nature'); await t.page.waitForFunction(() => [...document.querySelectorAll('.fx-tile')].some((x) => x.title === 'Snow')); await press('Snow'); const n = await clip(); t.check('another effect starts with its own settings', n.effect === 'snow' && n.effectSize === undefined, n.effectSize);
  },
};
