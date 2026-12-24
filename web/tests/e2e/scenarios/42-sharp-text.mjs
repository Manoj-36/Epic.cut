// Text is as sharp as a canvas can paint it at the size it is shown. (On 24 December the edges looked soft on a PC.)
// The measure, set before anything was changed: along every row, how many points an edge takes from 10 to 90% of its height,
// on the average, against the same words painted straight at the final size and place. Goal: at most 15% wider at rest.
// For a PC set to 125 or 150%: EPIC_ARGS=--force-device-scale-factor=1.25
import { load, project, text } from '../build.mjs';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const REST = 1.15, MOVING = { high: 1.25, mid: 1.35, iphone: 1.35, low: 1.6 };

/** Puts the measuring tools into the page. */
const tools = (t) => t.ev(() => {
  globalThis.S = {
    grab: () => { const cv = epic.player.canvas, c = new OffscreenCanvas(cv.width, cv.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0); return x.getImageData(0, 0, c.width, c.height); },
    /** The same line of words, painted at once at its final size. */
    own: async (c, bg, PW, W, H, down = 0) => {
      const s = c.text, k = (W / PW) * c.scale, em = s.size * k, font = (n) => `${s.weight} ${n}px "${s.font}", "Geist", "Noto Sans Kannada", sans-serif`; await document.fonts.load(font(40), s.text);
      const cv = new OffscreenCanvas(W, H), x = cv.getContext('2d', { willReadFrequently: true }); x.fillStyle = bg; x.fillRect(0, 0, W, H);
      x.textRendering = 'geometricPrecision'; x.font = font(em); x.lineJoin = 'round'; const m = x.measureText('Hg'), w = x.measureText(s.text).width, up = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      x.translate((0.5 + c.x) * W, (0.5 + c.y) * H + down); x.rotate((c.rotation * Math.PI) / 180);
      if (s.shadow) { x.shadowColor = s.shadowColor; x.shadowBlur = em * s.shadow * 0.45; x.shadowOffsetY = em * 0.05 * s.shadow; }
      if (s.stroke) { x.strokeStyle = s.strokeColor; x.lineWidth = em * s.stroke * 2; x.strokeText(s.text, -w / 2, up); } else if (s.shadow) { x.fillStyle = s.color; x.fillText(s.text, -w / 2, up); }
      x.shadowColor = 'transparent'; x.fillStyle = s.color; x.fillText(s.text, -w / 2, up); return x.getImageData(0, 0, W, H);
    },
    /** Average width of an edge in points, from the first clear rise or fall to its end. */
    edge: ({ data: d, width: w, height: h }) => {
      let sum = 0, n = 0;
      for (let y = 0; y < h; y++) {
        let a = 0; const v = (x) => d[(y * w + x) * 4];
        for (let x = 1; x < w; x++) {
          const way = Math.sign(v(x) - v(x - 1)); if (!way) { a = x; continue; }
          let e = x; while (e + 1 < w && Math.sign(v(e + 1) - v(e)) === way) e++;
          const lo = v(x - 1), hi = v(e), full = hi - lo;
          if (Math.abs(full) > 130) { const at = (q) => { const g = lo + full * q; for (let i = x; i <= e; i++) if ((v(i) - g) * way >= 0) return i - (v(i) - g) / (v(i) - v(i - 1)); return e; }; sum += at(0.9) - at(0.1); n++; }
          x = e; a = e;
        } void a;
      }
      return n ? sum / n : 0;
    },
    /** Difference on the points where either picture has ink, 0 to 100, at the best whole-point place. */
    diff: (A, B) => {
      const w = A.width, h = A.height, bg = A.data[0]; let best = 1e9;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { let s = 0, n = 0; for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const a = A.data[(y * w + x) * 4], b = B.data[((y + oy) * w + x + ox) * 4]; if (Math.abs(a - bg) > 8 || Math.abs(b - bg) > 8) { s += (a - b) ** 2; n++; } } best = Math.min(best, Math.sqrt(s / Math.max(1, n)) / 2.55); }
      return best;
    },
    compare: (a, b) => ({ edge: +S.edge(a).toFixed(2), own: +S.edge(b).toFixed(2), wider: +(S.edge(a) / S.edge(b)).toFixed(3), diff: +S.diff(a, b).toFixed(1) }),
    /** Against the painting that lies nearest: how high the letters of a font stand is known to about half a point only, and where an edge lies between two rows changes its width. */
    best: async (a) => { const p = epic.get().project, c = p.tracks.find((t) => t.kind === 'text').clips[0]; let o = null; for (const down of [0, 0.25, 0.5, 0.75]) { const r = S.compare(a, await S.own(c, p.bg.color, p.width, a.width, a.height, down)); if (!o || r.diff < o.diff) o = r; } return o; },
    preview: () => S.best(S.grab()),
    file: async (W, H) => S.best(new ImageData(new Uint8ClampedArray(await epic.player.remote.call('pixels', [1.5, W, H])), W, H)),
  };
});
/** Waits until the canvas on the page shows this scene: its own size, and some ink. A crowded computer takes a while. */
const shown = async (t) => {
  await t.ev(() => epic.player.seek(1.5));
  for (let i = 0; i < 60; i++) { await wait(120); if (await t.ev(() => { const cv = epic.player.canvas, r = cv.getBoundingClientRect(); return (Math.abs(cv.width - r.width * devicePixelRatio) < 2 || cv.width > 400) && S.edge(S.grab()) > 0; })) break; if (i % 10 === 9) await t.ev((x) => epic.player.seek(x), i % 20 === 9 ? 1.52 : 1.5); }
  await t.ev(() => epic.player.seek(1.5)); await wait(200);
};
const KN = 'ಮೈಸೂರು ದಸರಾ';
export const CASES = {
  plain: ['Morning hills', {}, {}], kannada: [KN, {}, { font: 'Noto Sans Kannada' }], small: ['Morning hills by the river', { y: 0.31 }, { size: 44, weight: 400 }],
  outlined: ['Morning hills', {}, { stroke: 0.08 }], shadowed: ['Morning hills', {}, { shadow: 0.35 }], big: ['Hills', {}, { size: 260 }],
  scaled: ['Hills', { scale: 3.3 }, {}], less: ['Morning hills', { scale: 0.62 }, {}], odd: ['Morning hills', { x: 0.0337, y: -0.1713, scale: 1.17 }, {}], turned: ['Morning hills', { rotation: 17 }, {}],
};
const scene = ([words, o, style], w = 1920, h = 1080) => { const p = project([], w, h); p.bg.color = '#204060'; text(p, words, { dur: 4, animIn: '', ...o }, { shadow: 0, ...style }); return p; };
const run = async (t, w, h) => {
  await tools(t); const out = {};
  for (const [name, x] of Object.entries(CASES)) { await load(t, scene(x, w, h)); await t.ev(() => epic.player.seek(1)); await shown(t); out[name] = await t.ev(() => S.preview()); }
  t.measure('points', await t.ev(() => [epic.player.canvas.width, epic.player.canvas.height, devicePixelRatio])); t.measure('wider', Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.wider]))); t.measure('diff', Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.diff])));
  for (const [k, v] of Object.entries(out)) t.check(`${k} is sharp`, v.wider <= REST && v.edge > 0, v);
};

const all = {
  wide: (t) => run(t, 1920, 1080),
  tall: (t) => run(t, 1080, 1920),
  /** What an export paints, before the video is packed. */
  async file(t) {
    await tools(t); await t.ev(() => epic.player.resize(200, 200)); const out = {};
    for (const [W, H] of t.d.cpu > 1 ? [[1920, 1080]] : [[1920, 1080], [3840, 2160]]) for (const name of ['plain', 'kannada', 'scaled', 'turned', 'odd']) { await load(t, scene(CASES[name])); await wait(150); out[`${name} ${H}`] = await t.ev((w, h) => S.file(w, h), W, H); }
    t.measure('wider', Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.wider])));
    for (const [k, v] of Object.entries(out)) t.check(`${k} is sharp`, v.wider <= REST && v.edge > 0, v);
  },
  /** Words that move in one piece, and words whose letters move, while playing. */
  async moving(t) {
    await tools(t); const out = {}, top = MOVING[t.env.device];
    for (const [name, o] of [['float', { animLoop: 'float' }], ['float, larger', { animLoop: 'float', scale: 1.7 }], ['sail', { animLoop: 'sail' }], ['wave', { animLoop: 'wave' }]]) {
      await load(t, scene(['Morning hills', o, {}])); await shown(t); await t.ev(() => epic.player.play(0)); await wait(700); const all = [];
      for (let i = 0; i < 3; i++) { all.push(await t.ev(() => S.preview())); await wait(120); } await t.ev(() => epic.player.pause()); out[name] = all.sort((a, b) => a.wider - b.wider)[1];
    }
    t.measure('wider', Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.wider])));
    for (const [k, v] of Object.entries(out)) t.check(`${k} stays sharp while playing`, v.wider <= top && v.edge > 0, v);
  },
};
// As a fast device shows it: a crowded test computer would otherwise draw smaller while it plays.
for (const f of Object.values(all)) f.open = { path: '?without=learning' };
export default all;
