// The second batch of looks, measured by the rule in docs/looks.md: clean starts and ends, far enough from their closest older
// relative, and the finished file the same as the preview.
import { execFileSync } from 'node:child_process';
import { exportTo, sleep } from '../lib.mjs';
import { imp, load as put_, model, project, put, text } from '../build.mjs';
import * as fresh from '../../fresh.ts';
const load = async (t, p) => { await t.ev(() => epic.player.resize(120, 120)); await put_(t, p); };
const W = 288, H = 512, setup = async (t) => { const as = await imp(t, 'astro.png', 'big.jpg'); return { as, base: () => project(as, 720, 1280) }; };
/** The dev server's own socket for live changes is not part of the app: on a crowded machine it can time out. */
const clean = async (t) => { const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length && q.lost === false, q.glErrors); const own = t.errors.filter((e) => !/WebSocket.*token=/.test(e)); t.check('no script errors', !own.length, own.slice(0, 3)); };
const first = (p) => model.mainTrack(p).clips[0], low = (t, name, o, bad) => { const l = Object.entries(o).sort((a, b) => a[1] - b[1]); t.measure(name, l.slice(0, 4).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')); t.check(`${name}: ${l.length} looks`, !bad.length, bad); };
/** Draws moments of several projects and keeps them in the page under a name. */
const keep = async (t, name, p, at) => { await load(t, p); await t.ev(async (n, a, w, h) => { (globalThis.__k ??= {})[n] = []; for (const x of a) __k[n].push(await T.pixels(x, w, h)); }, name, at, W, H); };
const off = (t, a, b) => t.ev((x, y) => __k[x].map((d, i) => T.diff(d, __k[y][i % __k[y].length])), a, b);

export default {
  async transitionEnds(t) {
    const { as, base } = await setup(t), bad = [], worst = {}, near = {}, badNear = [], S = { dur: 3, fit: 'cover' };
    const make = (id) => { const p = base(); put(p, as[0], S); put(p, as[1], id ? { ...S, trans: { id, dur: 1 } } : S); return p; }, mids = [2.75, 3, 3.25];
    await keep(t, 'rest', make(''), [1, 5]);
    for (const [id, old] of fresh.TRANSITIONS_2) { await keep(t, 'ends', make(id), [2.5005, 3.4995]); const e = Math.max(...await off(t, 'ends', 'rest')); worst[id] = e; if (e > 1.5) bad.push(`${id} ${e.toFixed(2)}`); await keep(t, 'new', make(id), mids); await keep(t, 'old', make(old), mids); near[id] = Math.max(...await off(t, 'new', 'old')); if (near[id] < 8) badNear.push(`${id} ${near[id].toFixed(1)}`); }
    t.measure('largest step at an end', Math.max(...Object.values(worst)).toFixed(2)); t.check('every transition begins on the first picture and ends on the second', !bad.length, bad); low(t, 'closest to an older transition', near, badNear); await clean(t);
  },
  async effectsApart(t) {
    const { as, base } = await setup(t), near = {}, bad = [], blank = [], at = [0.9, 1.6, 2.3];
    for (const [id, old] of fresh.EFFECTS_2) for (const [n, e] of [['new', id], ['old', old]]) { const p = base(); put(p, as[0], { dur: 3, fit: 'cover', effect: e, effectAmount: 0.7 }); await keep(t, n, p, at); if (n === 'old') { near[id] = Math.max(...await off(t, 'new', 'old')); if (near[id] < 8) bad.push(`${id} ${near[id].toFixed(1)}`); if (Math.min(...await t.ev((w, h) => __k.new.map((d) => T.stat(d, w, h).sd), W, H)) < 8) blank.push(id); } }
    t.check('none is blank', !blank.length, blank); low(t, 'closest to an older effect', near, bad); await clean(t);
  },
  async pictureMoves(t) {
    const { as, base } = await setup(t), near = {}, bad = [], ends = [], S = { dur: 3, fit: 'contain', scale: 0.9, animInDur: 1, animOutDur: 1 };
    const make = (o) => { const p = base(); p.bg.color = '#304060'; put(p, as[0], { ...S, ...o }); return p; };
    await keep(t, 'rest', make({}), [1.5]);
    for (const [id, old] of fresh.PICTURE_IN_2) { for (const [key, x] of [['animIn', 0.999], ['animOut', 2.001]]) { await keep(t, 'end', make({ [key]: id }), [x]); const e = (await off(t, 'end', 'rest'))[0]; if (e > 1.5) ends.push(`${key} ${id} ${e.toFixed(2)}`); } await keep(t, 'new', make({ animIn: id }), [0.2, 0.4, 0.6]); await keep(t, 'old', make({ animIn: old }), [0.2, 0.4, 0.6]); near[id] = Math.max(...await off(t, 'new', 'old')); if (near[id] < 8) bad.push(`${id} ${near[id].toFixed(1)}`); }
    for (const [id, old] of fresh.PICTURE_LOOP_2) { await keep(t, 'new', make({ animLoop: id }), [0.5, 1.2, 1.9]); await keep(t, 'old', make({ animLoop: old }), [0.5, 1.2, 1.9]); near[id] = Math.max(...await off(t, 'new', 'old')); if (near[id] < 8) bad.push(`${id} ${near[id].toFixed(1)}`); }
    t.check('ways in and out meet the resting picture', !ends.length, ends); low(t, 'closest to an older move', near, bad); await clean(t);
  },
  async textMoves(t) {
    const near = {}, bad = [], ends = [], make = (o) => { const p = project([], 720, 1280); p.bg.color = '#304060'; text(p, 'Morning light', { dur: 3, animInDur: 1, animOutDur: 1, ...o }, { font: 'Poppins', size: 130, weight: 800, shadow: 0, highlight: '#ffb02e' }); return p; }, none = project([], 720, 1280); none.bg.color = '#304060'; text(none, ' ', { dur: 3 });
    await load(t, make({})); await sleep(1500); await keep(t, 'none', none, [1]); await keep(t, 'rest', make({}), [1.5]); const ink = (await off(t, 'rest', 'none'))[0];
    const far = async (id, a, b, at) => { await keep(t, 'new', make(a), at); await keep(t, 'old', make(b), at); near[id] = (Math.max(...await off(t, 'new', 'old')) / ink) * 100; if (near[id] < 15) bad.push(`${id} ${near[id].toFixed(1)}%`); };
    for (const [id, old] of fresh.TEXT_IN_2) { for (const [key, x] of [['animIn', 0.999], ['animOut', 2.001]]) { await keep(t, 'end', make({ [key]: id }), [x]); const e = (await off(t, 'end', 'rest'))[0]; if (e > 1.5) ends.push(`${key} ${id} ${e.toFixed(2)}`); } await far(id, { animIn: id }, { animIn: old }, [0.25, 0.45, 0.65]); }
    for (const [id, old] of fresh.TEXT_LOOP_2) await far(id, { animLoop: id }, { animLoop: old }, [0.5, 1.2, 1.9]);
    t.check('texts come to rest where they stand', !ends.length, ends); low(t, 'share of ink apart from an older move, in percent', near, bad); await clean(t);
  },
  /** Films with every new look in them, at 720 points like most people's: their frames against what the engine draws for the same moments.
   *  At 360 points the video format itself loses more than 8 of 255 in a few very busy pictures, whatever draws them. */
  ...Object.fromEntries([['exportTransitions', 0], ['exportEffects', 1], ['exportMoves', 2]].flatMap(([name, kind]) => [1, 2, 3].map((n) => [`${name}${n}`, kind, n - 1])).map(([name, kind, part]) => [name, async (t) => {
    const third = (l) => l.filter((_, i) => i % 3 === part);
    const as = await imp(t, 'astro.png', 'b_moto.mp4') /* colour bars in full colour are more than the video format can hold */, p = project(as, 720, 1280), at = []; let s = 0; const O = { height: 720, fps: 10, codec: 'avc', format: 'mp4', quality: 1, audioOnly: false };
    if (kind === 0) [['', ''], ...third(fresh.TRANSITIONS_2)].forEach(([id], i) => { put(p, as[i % 2], { ...(i % 2 ? { in: 1, span: 0.6 } : { dur: 0.6 }), fit: 'cover', ...(id ? { trans: { id, dur: 0.5 } } : {}) }); if (id) at.push([id, s - 0.1], [id, s + 0.1]); s += 0.6; });
    if (kind === 1) for (const [id] of third(fresh.EFFECTS_2)) { put(p, as[0], { dur: 0.4, fit: 'cover', effect: id, effectAmount: 0.7 }); at.push([id, s + 0.2]); s += 0.4; }
    if (kind === 2) for (const [id] of third([...fresh.PICTURE_IN_2, ...fresh.PICTURE_LOOP_2, ...fresh.TEXT_IN_2, ...fresh.TEXT_LOOP_2])) { const key = [...fresh.PICTURE_LOOP_2, ...fresh.TEXT_LOOP_2].some((x) => x[0] === id) ? 'animLoop' : 'animIn'; if (id[0] === 'm') put(p, as[0], { dur: 0.6, animInDur: 0.5, [key]: id }); else { put(p, as[0], { dur: 0.6, fit: 'cover' }); text(p, 'Go big', { start: s, dur: 0.6, animInDur: 0.5, [key]: id }, { size: 140, weight: 800 }); } at.push([id, s + 0.2]); s += 0.6; }
    await load(t, p); await sleep(1200); const f = await exportTo(t, null, O, `${name}.mp4`), w = 720, h = 1280, bad = [], d = {};
    for (const [id, x] of at) {
      const n = Math.round(x * 10), pic = await t.ev(async (q, a, b) => { const z = await T.pixels(q, a, b), o = []; for (let y = 0; y < b / 8; y++) for (let i = 0; i < a / 8; i++) for (let c = 0; c < 3; c++) { let v = 0; for (let j = 0; j < 8; j++) for (let k = 0; k < 8; k++) v += z[((y * 8 + j) * a + i * 8 + k) * 4 + c]; o.push(v / 64); } return o; }, (n + 0.02) / 10 /* the very moment the export draws */, w, h);
      const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f.file, '-vf', `select=eq(n\\,${n}),scale=${w / 8}:${h / 8}:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 });
      const e = pic.reduce((q, v, i) => q + Math.abs(v - b[i]), 0) / pic.length; d[id] = Math.max(d[id] ?? 0, e); if (e > 8) bad.push(`${id} ${e.toFixed(1)}`);
    }
    const l = Object.entries(d).sort((a, b) => b[1] - a[1]); t.measure('file against preview, worst', l.slice(0, 4).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')); t.check(`${l.length} looks are the same in the file`, !bad.length, bad); await clean(t);
  }])),
};
