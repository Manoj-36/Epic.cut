// Colour work measured: no visible steps in soft gradients, and wheels, filters and tables do what they say on screen.
import { add, catalog, imp, load, model, project, put } from '../build.mjs';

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
};
