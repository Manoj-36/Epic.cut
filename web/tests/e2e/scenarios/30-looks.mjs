// Every look the catalogue offers, drawn for real: must not raise a WebGL error, come out blank or change nothing.
import * as wear from '../../../src/core/wear.ts';
import { add, catalog, imp, load as put_, model, project, put } from '../build.mjs';
// A small preview keeps the software GPU from drowning in work that is not being tested.
const load = async (t, p) => { await t.ev(() => epic.player.resize(120, 120)); await put_(t, p); };
const setup = async (t, n = 1) => { const as = await imp(t, 'hd.mp4', 'pic.jpg'); const p = project(as, 640, 360); const c = put(p, as[0], { span: 3 }); const d = n > 1 ? put(p, as[1], { dur: 3 }) : null; await load(t, p); return { p, as, c, d }; };
const clean = async (t, what) => { const q = await t.probe(); t.check(`no WebGL errors after ${what}`, !q.glErrors.length && q.lost === false, q.glErrors); return q; };
/** Applies each variant to the project in the page and compares with the plain frame. */
const sweep = async (t, p, list, at, { blank = 4, same = 0.6, plainAt = at } = {}) => {
  const bad = [], ms = [];
  await t.ev(async (x, a) => { epic.set({ project: x }); epic.edit(() => {}); await T.flush(); globalThis.__plain = await T.pixels(a, 320, 180); }, structuredClone(p), plainAt);
  for (const [id, make] of list) {
    const q = structuredClone(p); make(q);
    const r = await t.ev(async (x, a) => { epic.set({ project: x }); epic.edit(() => {}); await T.flush(); const t0 = performance.now(); let b; try { b = await T.pixels(a, 320, 180); } catch (e) { return { err: String(e.message) }; } return { ms: performance.now() - t0, d: T.diff(b, __plain), ...T.stat(b, 320, 180), cell: undefined }; }, q, at);
    if (r.err) bad.push(`${id}: ${r.err.slice(0, 160)}`); else { ms.push(r.ms); if (r.sd < blank) bad.push(`${id}: blank (mean ${Math.round(r.mean)}, spread ${r.sd.toFixed(1)})`); if (r.d < same) bad.push(`${id}: looks the same as without it (${r.d.toFixed(2)})`); }
  }
  ms.sort((x, y) => x - y); t.measure('drawMs', { median: Math.round(ms[ms.length >> 1]), worst: Math.round(ms.at(-1)) });
  return bad;
};
const transitions = async (t, list) => {
  const { p } = await setup(t, 2), bad = [];
  for (const x of list) {
      const q = structuredClone(p); model.mainTrack(q).clips[1].trans = { id: x.id, dur: 1 }; await load(t, q);
      const r = await t.ev(async () => { const o = []; for (const a of [2.499, 2.502, 3, 3.498, 3.501]) o.push(await T.pixels(a, 160, 90)); const s = o.map((d) => T.stat(d, 160, 90)); return { sd: s.map((z) => Math.round(z.sd)), mean: s.map((z) => Math.round(z.mean)), start: T.diff(o[0], o[1]), end: T.diff(o[3], o[4]), a: T.diff(o[2], o[0]), b: T.diff(o[2], o[4]) }; });
      if (r.a < 2 || r.b < 2) bad.push(`${x.id}: the middle equals one side`);
      if (r.start > 14) bad.push(`${x.id}: jumps when it starts (${r.start.toFixed(1)})`);
      if (r.end > 14) bad.push(`${x.id}: jumps when it ends (${r.end.toFixed(1)})`);
      if (!['black', 'white', 'flip', 'flipU', 'screenoff'].includes(x.id) && r.sd[2] < 4) bad.push(`${x.id}: blank in the middle`);
    }
    // These three are hard cuts by design, one picture each: 38-frames looks at every one of their pictures.
    for (const id of ['negcut', 'coloursmash', 'groundflip']) while (bad.some((b) => b.startsWith(`${id}:`))) bad.splice(bad.findIndex((b) => b.startsWith(`${id}:`)), 1);
    t.check(`${list.length} transitions`, !bad.length, bad); await clean(t, 'transitions');
  };
/** Smooths faces only, and the test video has none: 35-grading looks at it on a portrait. */
/** What sits on somebody shows nothing on a clip without anybody: 36-worn and 41-staged look at those. Changing ground is one plain colour by design: 38-frames. Linked details looks for things to link, and the chart has none: 41-staged. */
const alone = (e) => !wear.needOf(e.id) && !['colourground', 'detailloops'].includes(e.id);
const shown = catalog.EFFECTS.filter((e) => e.id !== 'smoothskin' && alone(e));
const first = (p) => model.mainTrack(p).clips[0];
/** Some effects come and go, so one that shows nothing gets two more chances at other moments. */
const patient = async (t, p, list) => { let bad = await sweep(t, p, list, 1.234); for (const at of [0.61, 2.07, 2.54]) { const again = bad.filter((b) => /looks the same/.test(b)).map((b) => b.split(':')[0]); if (!again.length) break; bad = [...bad.filter((b) => !/looks the same/.test(b)), ...await sweep(t, p, list.filter(([id]) => again.includes(id)), at)]; } return bad; };
/** Cuts a long catalogue into scenarios of about a minute each. */
const parts = (name, list, n, run) => Object.fromEntries(Array.from({ length: Math.ceil(list.length / n) }, (_, i) => [`${name}${i + 1}`, (t) => run(t, list.slice(i * n, i * n + n))]));
export default {
  ...parts('effects', shown, 25, async (t, list) => { const { p } = await setup(t); const bad = await patient(t, p, list.map((e) => [e.id, (q) => Object.assign(first(q), { effect: e.id, effectAmount: 0.7 })])); t.check(`${list.length} effects draw`, !bad.length, bad); await clean(t, 'effects'); }),
  ...parts('effectsFull', catalog.EFFECTS.filter(alone), 50, async (t, list) => { const { p } = await setup(t); const bad = (await sweep(t, p, list.map((e) => [e.id, (q) => Object.assign(first(q), { effect: e.id, effectAmount: 1 })]), 0.77, { same: 0 })).filter((b) => !/^(blackout|riser):/.test(b)); /* these two are fades to black: full is meant to be black */ t.check('none goes blank at full strength', !bad.length, bad); }),
  ...parts('effectLayers', shown, 40, async (t, list) => { const { p } = await setup(t); const bad = await patient(t, p, list.map((e) => [e.id, (q) => add(q, 'fx', { start: 0, dur: 3, effect: e.id, effectAmount: 0.7 })])); t.check('all work as a layer over the whole picture', !bad.length, bad); }),
  async stackedLayers(t) { const { p } = await setup(t); for (let i = 0; i < 5; i++) add(p, 'fx', { start: 0, dur: 3, effect: catalog.EFFECTS[i * 3].id, effectAmount: 0.4, filter: 'noir' }); await load(t, p); const s = await t.ev(() => T.look(1, 160, 90)); t.check('five stacked layers still draw', s.sd > 3, s); await clean(t, 'layers'); },
  async filters(t) {
    const { p } = await setup(t);
    const bad = await sweep(t, p, catalog.FILTERS.map((f) => [f.id, (q) => Object.assign(first(q), { filter: f.id, filterAmount: 1 })]), 1);
    t.check(`${catalog.FILTERS.length} filters draw`, !bad.length, bad); await clean(t, 'filters');
  },
  async adjustments(t) {
    const [a] = await imp(t, 'astro.png'), p = project([a], 512, 512), list = []; put(p, a, { dur: 3 }); await load(t, p);
    for (const k of Object.keys(model.ZERO_ADJUST)) for (const v of ['vignette', 'sharpen', 'grain', 'fade'].includes(k) ? [1] : [-1, 1]) list.push([`${k} ${v}`, (q) => { first(q).adjust[k] = v; }]);
    const bad = await sweep(t, p, list, 1, { same: 0.3 }); t.check('every slider does something at its ends', !bad.length, bad);
  },
  async masks(t) {
    const { p } = await setup(t), list = [];
    for (const s of ['linear', 'mirror', 'circle', 'rect', 'heart', 'star']) for (const invert of [false, true]) list.push([`${s}${invert ? ' inverted' : ''}`, (q) => { Object.assign(first(q).mask, { shape: s, invert, feather: 0.1, rotation: 20 }); }]);
    const bad = await sweep(t, p, list, 1); t.check('all masks cut', !bad.length, bad);
  },
  async blends(t) {
    const { p, as } = await setup(t);
    const q = structuredClone(p); put(q, as[1], { scale: 0.6, dur: 3 }, 'overlay', 0); await load(t, q);
    const list = ['screen', 'add', 'multiply', 'lighten', 'darken'].map((b) => [b, (x) => { x.tracks.find((k) => k.kind === 'overlay').clips[0].blend = b; }]);
    const bad = await sweep(t, q, list, 1); t.check('all blend modes differ from normal', !bad.length, bad);
  },
  /** Outside its mask a blended layer must leave the picture under it alone. */
  async blendOutsideMask(t) {
    const { p, as } = await setup(t), bad = [];
    const plain = await t.ev(() => T.look(1, 192, 108));
    for (const b of ['screen', 'add', 'multiply', 'lighten', 'darken']) {
      const q = structuredClone(p), c = put(q, as[1], { scale: 1, dur: 3, blend: b, fit: 'cover' }, 'overlay', 0); c.scale = 1; Object.assign(c.mask, { shape: 'circle', w: 0.2, h: 0.2, feather: 0.01 }); await load(t, q);
      const s = await t.ev(() => T.look(1, 192, 108));
      const d = Math.max(...[0, 1, 2, 6, 7, 8].map((i) => Math.abs(s.cell[i * 3 + 1] - plain.cell[i * 3 + 1]))); if (d > 3) bad.push(`${b}: corners change by ${d}`);
    }
    t.check('the corners stay as they were', !bad.length, bad);
  },
  async blendHalfOpacity(t) {
    const { p, as } = await setup(t), bad = [];
    const plain = await t.ev(() => T.look(1, 192, 108));
    for (const b of ['screen', 'add', 'multiply', 'lighten', 'darken']) {
      const q = structuredClone(p); put(q, as[1], { dur: 3, blend: b, opacity: 0.02, scale: 1 }, 'overlay', 0).scale = 1; await load(t, q);
      const s = await t.ev(() => T.look(1, 192, 108)); if (Math.abs(s.mean - plain.mean) > 8) bad.push(`${b}: at 2% opacity brightness goes ${Math.round(plain.mean)} to ${Math.round(s.mean)}`);
    }
    t.check('a nearly invisible layer hardly changes the picture', !bad.length, bad);
  },
  ...parts('transitions', catalog.TRANSITIONS, 18, (t, list) => transitions(t, list)),
  /** Two transitions on one short clip, longer than the clip between them. */
  async overlappingTransitions(t) {
    const [a, b] = await imp(t, 'hd.mp4', 'pic.jpg'); const p = project([a, b]);
    put(p, a, { span: 2 }); put(p, b, { dur: 0.5, trans: { id: 'slideL', dur: 3 } }); put(p, a, { in: 3, span: 2, trans: { id: 'cube', dur: 3 } });
    await load(t, p);
    const r = await t.ev(async () => { const m = []; let l = null; for (let i = 0; i < 30; i++) { const d = await T.pixels(1.5 + i / 20, 160, 90); m.push(l ? Math.round(T.diff(d, l)) : 0); l = d; } return { m, trans: epic.get().project.tracks[0].clips.map((c) => c.trans?.dur) }; });
    t.measure('stepDiff', r.m.join(' ')); const lens = await t.ev(() => epic.get().project.tracks[0].clips.map((c) => [c.dur, c.trans?.dur ?? 0]));
    // The halves reaching into the middle clip must fit in it, or the second cuts the first off.
    const mid = lens[1][0], used = lens[1][1] / 2 + lens[2][1] / 2;
    t.check('both transitions fit in the clip between them', used <= mid + 1e-6, { middle: mid, used });
    await clean(t, 'overlapping transitions');
  },
  async chroma(t) {
    const [g, h] = await imp(t, 'green.mp4', 'pic.jpg'); const p = project([g, h]); put(p, h, { dur: 3, fit: 'cover' }); const c = put(p, g, {}, 'overlay', 0); c.scale = 1; await load(t, p);
    const solid = await t.ev(() => T.look(1, 180, 90));
    c.chroma.on = true; await load(t, p); const keyed = await t.ev(() => T.look(1, 180, 90));
    t.check('green is gone at the edges', solid.cell[1] > 200 && !(keyed.cell[1] > 200 && keyed.cell[0] < 60), { solid: solid.cell.slice(0, 3), keyed: keyed.cell.slice(0, 3) });
    const m = keyed.cell.slice(12, 15); t.check('the red box in the middle keeps its colour', m[0] > 190 && m[1] < 60, m);
  },
  async cutout(t) {
    const [a] = await imp(t, 'astro.png'); const p = project([a], 512, 512); p.bg.color = '#00ff00'; const c = put(p, a, { dur: 3 }); await load(t, p);
    const plain = await t.ev(() => T.look(1, 180, 180)); c.cutout = true; await load(t, p);
    const r = await t.ev(async () => { const t0 = performance.now(); const s = await T.look(1, 180, 180); const first = performance.now() - t0; return { s, first, toasts: T.toasts() }; });
    const px = await t.ev(async () => { const d = await T.pixels(1, 512, 512); let g = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 40 && d[i + 1] > 215 && d[i + 2] < 40) g++; return g / (512 * 512); });
    t.measure('backgroundShare', +px.toFixed(3)); t.measure('firstMs', Math.round(r.first));
    t.check('part of the picture became background', px > 0.1 && px < 0.8, { px, toasts: r.toasts }); t.check('the person is still there', Math.abs(r.s.cell[13] - plain.cell[13]) < 12, [r.s.cell.slice(12, 15), plain.cell.slice(12, 15)]);
    await clean(t, 'cut-out');
  },
  ...parts('clipAnimations', [...catalog.ANIM_IN.filter((x) => !x.text).flatMap((a) => [['animIn', a.id], ['animOut', a.id]]), ...catalog.ANIM_LOOP.filter((x) => !x.text).map((a) => ['animLoop', a.id])], 24, async (t, list) => {
    const { p } = await setup(t), bad = [];
    await t.ev(async () => { globalThis.__base = {}; for (const x of [0.13, 0.15, 0.3, 0.6, 0.84, 1.5, 1.6, 1.91, 2.6, 2.8]) __base[x] = await T.pixels(x, 160, 90); });
    for (const [key, id] of list) {
      const q = structuredClone(p); Object.assign(first(q), { [key]: id, animInDur: 1, animOutDur: 1 }); await load(t, q);
      const r = await t.ev(async (at) => { const o = []; for (const x of at) o.push(T.diff(await T.pixels(x, 160, 90), __base[x])); return o; }, key === 'animOut' ? [2.6, 2.8, 1.5] : key === 'animIn' ? [0.15, 0.3, 1.5] : [0.13, 0.6, 0.84, 1.6, 1.91]); // loops rest at some moments
      if (Math.max(...(key === 'animLoop' ? r : r.slice(0, 2))) < 0.5) bad.push(`${key} ${id}: no visible change`); if (key !== 'animLoop' && r[2] > 0.5) bad.push(`${key} ${id}: not back to normal after it (${r[2].toFixed(1)})`);
    }
    t.check('clip animations', !bad.length, bad); await clean(t, 'animations');
  }),
  async backgrounds(t) {
    const [a] = await imp(t, 'hd.mp4'); const p = project([a], 360, 640); put(p, a, { span: 3 }); const got = {};
    for (const bg of [{ type: 'color', color: '#ff0000' }, { type: 'gradient', color: '#ff0000', color2: '#0000ff' }, { type: 'blur', color: '#000000' }]) { p.bg = { color2: '#000000', ...bg }; await load(t, p); got[bg.type] = (await t.ev(() => T.look(1, 90, 160))).cell; }
    t.check('colour shows above the picture', got.color[3] > 240 && got.color[4] < 10, got.color.slice(3, 6)); t.check('gradient runs to the second colour', got.gradient[23] > got.gradient[5] + 60, [got.gradient.slice(3, 6), got.gradient.slice(21, 24)]); t.check('blur fills the bars', got.blur.slice(3, 6).some((v) => v > 20), got.blur.slice(3, 6));
  },
};
