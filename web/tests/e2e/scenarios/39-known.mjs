// The effects people look for by name (engine/shaders.known.ts): each is plain to see at the strength one gets on a tap and nearly gone at a
// very low one, the ways in and out end on the untouched picture, on a clip and on a layer, however short, and no edge is ever left bare.
import { KNOWN, BEHIND } from '../../../src/engine/shaders.known.ts';
import { outline } from '../../track/figure.mjs';
import { add, catalog, imp, load, project, put } from '../build.mjs';
import { skip } from '../lib.mjs';
const W = 144, H = 256, INS = 'fadein blurin flashin irisin openup zoomout tvon bladesopen'.split(' '), OUTS = 'fadeout blurout flashout irisout closedown zoomaway tvoff'.split(' '), REST = Object.keys(KNOWN).filter((x) => !INS.includes(x) && !OUTS.includes(x));
/** Drawn again on 28 December under their old names. */
const AGAIN = 'fringe thermal code hologram scan aurora confetti petals static quake fog bubbles oldfilm tiltshift beams vertigo leds'.split(' ');
const clean = async (t) => { const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length && q.lost === false, q.glErrors); const own = t.errors.filter((e) => !/WebSocket.*token=/.test(e)); t.check('no script errors', !own.length, own.slice(0, 3)); };
const keep = async (t, name, p, at) => { await load(t, p); await t.ev(async (n, a, w, h) => { (globalThis.__k ??= {})[n] = []; for (const x of a) __k[n].push(await T.pixels(x, w, h)); }, name, at, W, H); };
const off = (t, a, b) => t.ev((x, y) => __k[x].map((d, i) => T.diff(d, __k[y][i % __k[y].length])), a, b);
/** The share of points that show the green of the canvas behind the clip, and of black points, at each moment. */
const bare = (t, a) => t.ev((x) => __k[x].map((d) => { let g = 0, k = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] < 12 && d[i + 1] > 243 && d[i + 2] < 12) g++; if (d[i] + d[i + 1] + d[i + 2] < 9) k++; } return [(g * 4) / d.length, (k * 4) / d.length]; }), a);
const low = (l, n = 4) => Object.entries(l).sort((a, b) => a[1] - b[1]).slice(0, n).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '), high = (l) => low(Object.fromEntries(Object.entries(l).map(([k, v]) => [k, -v]))).replaceAll('-', '');
const setup = async (t) => { const [a] = await imp(t, 'astro.png'); await t.ev(() => epic.player.resize(100, 100)); return (o) => { const p = project([a], 720, 1280); p.bg.color = '#00ff00'; const c = put(p, a, { dur: 3, fit: 'cover', ...o }); c.scale = 1; return p; }; };
const seen = (ids, name) => async (t) => {
  if (t.phone) skip('compares pictures inside the engine');
  const make = await setup(t), diff = {}, faint = {}, holes = [], dark = [], at = [0.35, 0.8, 1.33, 2.1]; await keep(t, 'rest', make({}), at);
  for (const id of ids) {
    await keep(t, 'on', make({ effect: id, effectAmount: 0.6 }), at); diff[id] = Math.max(...await off(t, 'on', 'rest')); const b = await bare(t, 'on'); if (b.some((x) => x[0] > 0.0005)) holes.push(id); if (b.every((x) => x[1] > 0.6)) dark.push(id);
    await keep(t, 'low', make({ effect: id, effectAmount: 0.004 }), [1.33]); faint[id] = (await off(t, 'low', 'rest'))[0];
  }
  await keep(t, 'low', make({ effect: ids[0], effectAmount: 0 }), at); t.check('strength 0 is the picture itself', Math.max(...await off(t, 'low', 'rest')) === 0);
  t.measure(`${name}: least change at the usual strength`, low(diff)); t.check(`${ids.length} effects are plain to see`, Object.values(diff).every((v) => v >= 4), low(diff));
  t.measure(`${name}: most change at a strength of 0.4 percent`, high(faint)); t.check('hardly anything is left at almost no strength', Object.values(faint).every((v) => v <= 4), high(faint)); t.check('nothing of the canvas shows', !holes.length, holes); t.check('none is all black', !dark.length, dark); await clean(t);
};
const half = (l, n, of) => l.filter((_, i) => i % of === n);

export default {
  knownSeen1: seen(half(REST, 0, 2), 'new, first half'), knownSeen2: seen(half(REST, 1, 2), 'new, second half'), knownAgain: seen(AGAIN, 'drawn again'),
  async knownInOut(t) {
    const make = await setup(t), bad = [], weak = [], step = {}; let worst = 0;
    for (const [dur, mid, end] of [[3, 0.3, 0.85], [0.8, 0.12, 0.4]]) for (const layer of [false, true]) {
      const get = (id) => { const p = make({ dur, ...(id && !layer ? { effect: id, effectAmount: 0.6 } : {}) }); if (id && layer) add(p, 'fx', { start: 0, dur, effect: id, effectAmount: 0.6 }); return p; }, rest = [dur / 2]; await keep(t, 'rest', get(''), rest);
      for (const id of [...INS, ...OUTS]) {
        const inn = INS.includes(id), a = (x) => (inn ? x : dur - x), at = [a(end), a((end + dur) / 2), a(mid), a(0.02)]; await keep(t, 'way', get(id), at); const d = await off(t, 'way', 'rest'); worst = Math.max(worst, d[0], d[1]);
        if (d[0] > 0.01 || d[1] > 0.01) bad.push(`${id} ${layer ? 'layer' : 'clip'} ${dur} s: ${d.map((v) => v.toFixed(2))}`); if (d[3] < 14) weak.push(`${id} ${d[3].toFixed(1)}`);
        if (dur === 3 && !layer) { const l = Array.from({ length: 27 }, (_, i) => a(0.8 - (i + 0.5) / 30)).filter((x) => x > 0 && x < dur); await keep(t, 'run', get(id), l); step[id] = Math.max((await off(t, 'run', 'rest'))[0], 0); }
      }
    }
    t.measure('largest rest once a way in is done or before a way out begins', worst.toFixed(3)); t.check(`${INS.length + OUTS.length} ways end on the untouched picture, on clips and layers of 3 and 0.8 seconds`, !bad.length, bad);
    t.check('each begins or ends far from the picture', !weak.length, weak); t.measure('last step before the picture itself', high(step)); t.check('the last step is a small one', Object.values(step).every((v) => v < 3), high(step)); await clean(t);
  },
  async knownBehind(t) {
    if (t.phone) return t.note?.('the outline is laid in through the source, not on a phone');
    const [a] = await imp(t, 'figure.mp4'), b = (await outline(3)).toString('base64'), x = await t.ev(async (s) => { const S = await import('/src/ui/store.ts'); return S.addExtra('matte', new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], 'true')); }, b);
    const make = (id, k = 0.6) => { const p = project([a], 720, 1280); p.files = [x]; put(p, a, { fit: 'cover', span: 2.8, matte: x.id, ...(id ? { effect: id, effectAmount: k } : {}) }); return p; }, out = {}, inn = {}, cells = await t.ev(() => 0); void cells;
    // The person alone: what the cut-out leaves on a green ground tells where they are.
    const only = make(''); only.bg.color = '#00ff00'; only.tracks[0].clips[0].cutout = true; await keep(t, 'who', only, [1.2]); await keep(t, 'rest', make(''), [1.2]);
    for (const id of Object.keys(BEHIND)) { await keep(t, 'on', make(id), [1.2]); const [i, o] = await t.ev((W, H) => { const w = __k.who[0], r = __k.rest[0], d = __k.on[0], man = new Uint8Array(W * H), s = [0, 0], n = [0, 0]; for (let q = 0; q < man.length; q++) man[q] = w[q * 4 + 1] > 200 && w[q * 4] < 60 && w[q * 4 + 2] < 60 ? 0 : 1; for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) { let m = 0; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) m += man[(y + v) * W + x + u]; if (m && m < 25) continue; const k = m ? 0 : 1, j = (y * W + x) * 4; s[k] += (Math.abs(r[j] - d[j]) + Math.abs(r[j + 1] - d[j + 1]) + Math.abs(r[j + 2] - d[j + 2])) / 3; n[k]++; } return [s[0] / n[0], s[1] / n[1]]; }, W, H); inn[id] = i; out[id] = o; }
    t.measure('change behind the person', low(out, 6)); t.check('what is behind changes', Object.values(out).every((v) => v >= 6), low(out, 6)); t.measure('change of the person', high(inn)); t.check('the person stays', Object.entries(inn).every(([k, v]) => v <= (k === 'bodydream' || k === 'bodyspot' ? 40 : 2)), high(inn)); await clean(t);
  },
  async knownWays(t) {
    const make = await setup(t), bad = [];
    for (const id of ['streak', 'mirror', 'tri', 'ripple', 'lightsweep']) { const n = catalog.WAYS[id].length, l = []; for (let i = 0; i < n; i++) { await keep(t, `w${i}`, make({ effect: id, effectAmount: 0.7, ...(i ? { effectWay: i } : {}) }), [0.8, 1.3]); for (let j = 0; j < i; j++) l.push(Math.max(...await off(t, `w${i}`, `w${j}`))); } if (Math.min(...l) < 3) bad.push(`${id} ${l.map((v) => v.toFixed(1))}`); }
    t.check('every way of an effect looks different', !bad.length, bad); await clean(t);
  },
};
