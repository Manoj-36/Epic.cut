// Keys, shapes of movement, speed curves and motion blur, in the real engine and on the real screens.
import { add, imp, load, model, ops, project, put, text } from '../build.mjs';
const line = (a, b, d = 2, e = 'linear') => [{ t: 0, v: a, e }, { t: d, v: b, e: 'linear' }];
/** Edges of the light part of a row or column of a render: where it starts and how softly. */
const px = (t, at, w = 640, h = 360) => t.ev((at, w, h) => T.pixels(at, w, h).then((d) => { const l = (x, y) => { const i = (y * w + x) * 4; return Math.round((d[i] + d[i + 1] + d[i + 2]) / 3); }; return { row: Array.from({ length: w }, (_, x) => l(x, h >> 1)), col: Array.from({ length: h }, (_, y) => l(w >> 1, y)) }; }), at, w, h);
const soft = (a) => a.filter((v) => v > 12 && v < 243).length;
const box = (p, o) => add(p, 'sticker', { sticker: 'shape:square:#ffffff', dur: 4, ...o });
export default {
  /** The picture between keys goes by the same numbers as the model says. */
  async shapes(t) {
    const p = project([]), c = box(p, { scale: 0.5 }), seen = [];
    for (const e of ['linear', 'in', 'outS', 'backOut', 'elasticOut', 'bounceOut', 'spring', 'curve', 'hold']) {
      c.kf = { x: [{ t: 0, v: -0.25, e, ...(e === 'curve' ? { b: [0.1, 1.4, 0.6, 1] } : {}) }, { t: 2, v: 0.2, e: 'linear' }] }; await load(t, p);
      for (const at of [0.5, 1.2]) { const { row } = await px(t, at), a = row.findIndex((v) => v > 128), b = row.findLastIndex((v) => v > 128); seen.push([e, at, Math.round((a + b) / 2), Math.round((0.5 + model.keyed(c, 'x', at)) * 640)]); }
    }
    t.check('the square stands where the model says', seen.every(([, , a, b]) => Math.abs(a - b) <= 2), seen);
  },
  async everythingMoves(t) {
    const [a] = await imp(t, 'pic.jpg'), p = project([a]), c = put(p, a, { dur: 4, fit: 'cover' });
    const w = text(p, 'KEYS', { dur: 4 }, { size: 90, stroke: 0.05, bgOn: true, bg: '#202020', gradient: '#00ff00' });
    c.chroma.on = true; c.chroma.color = '#123456'; c.mask.shape = 'circle'; c.filter = 'golden'; c.effect = 'pixel'; await load(t, p);
    const same = [];
    for (const q of model.KF_PROPS) {
      const k = q.startsWith('text.') ? w : c; if (q === 'volume') continue;
      const { min, max, colour } = model.PROPS[q], v = model.baseOf(k, q), lo = colour ? 0xff0000 : Math.max(min, v - 0.4), hi = colour ? 0x0000ff : q === 'text.size' ? 200 : q === 'maskR' || q === 'rotation' ? 80 : Math.min(max, v + 0.4);
      if (q === 'adjustAmount') c.adjust.exposure = 0.7; if (q.startsWith('chroma')) c.chroma.color = '#808080'; c.mask.shape = q.startsWith('mask') ? 'rect' : 'none';
      k.kf = { [q]: line(lo, hi, 3) }; await load(t, p); const d = await t.ev(async () => { const x = await T.pixels(0.1, 320, 180), y = await T.pixels(2.9, 320, 180); return T.diff(x, y); }); k.kf = {}; c.adjust.exposure = 0; if (q.startsWith('chroma')) c.chroma.color = '#123456';
      if (!(d > 0.05)) same.push([q, d]);
    }
    t.check('every property changes the picture between its keys', !same.length, same);
  },
  /** A square moving 8 pixels a frame: edges ramp over that way, along it and not across. */
  async blurLength(t) {
    const p = project([]), c = box(p, { scale: 0.7 }), out = {};
    for (const [n, kf] of Object.entries({ side: { x: line(-0.4, 0.4, 32 / 15) }, down: { y: line(-0.36, 0.35, 1) } })) for (const motion of [0, 0.5, 1]) { c.kf = kf; c.motion = motion || undefined; await load(t, p); const d = await px(t, n === 'side' ? 16 / 15 : 0.5); out[`${n} ${motion}`] = [soft(d.row), soft(d.col)]; }
    t.measure('soft pixels along the row and the column', out);
    t.check('no blur: hard edges', out['side 0'][0] <= 4 && out['down 0'][1] <= 4, out); t.check('half: about one picture of way on both edges', Math.abs(out['side 0.5'][0] - 16) <= 5, out); t.check('full: two', Math.abs(out['side 1'][0] - 32) <= 7, out); t.check('only along the way', out['side 1'][1] <= 4 && out['down 1'][0] <= 4 && out['down 1'][1] > 20, out);
  },
  async blurKinds(t) {
    const [a] = await imp(t, 'pic.jpg'), p = project([a]), c = put(p, a, { dur: 4, fit: 'cover' }), bad = [], diff = async (at) => { c.motion = undefined; await load(t, p); const n = await t.ev(async (x) => { globalThis.__n = await T.pixels(x, 640, 360); const { sd, mean } = T.stat(__n, 640, 360); return { sd, mean }; }, at); c.motion = 1; await load(t, p); const m = await t.ev(async (x) => { const d = await T.pixels(x, 640, 360), { sd, mean } = T.stat(d, 640, 360); return { d: T.diff(d, __n), sd, mean }; }, at); return { d: +m.d.toFixed(2), sd: [n.sd, m.sd].map(Math.round), mean: [n.mean, m.mean].map(Math.round) }; };
    const cases = { zoom: [{ kf: { scale: line(1, 3, 0.4) } }, 0.2], turn: [{ kf: { rotation: line(0, 180, 0.5) } }, 0.25], slidein: [{ animIn: 'fromtop' }, 0.08], shake: [{ animLoop: 'shake' }, 1.01], masked: [{ kf: { x: line(-0.5, 0.5, 0.5) }, mask: { ...c.mask, shape: 'circle' } }, 0.25], overlayBlend: [{ kf: { x: line(-0.5, 0.5, 0.5) }, blend: 'overlay' }, 0.25], effect: [{ kf: { x: line(-0.5, 0.5, 0.5) }, effect: 'pixel' }, 0.25], colour: [{ kf: { x: line(-0.5, 0.5, 0.5) }, adjust: { ...c.adjust, exposure: 0.3 }, filter: 'golden', crop: { l: 0.2, t: 0, r: 0, b: 0.1 }, flipH: true }, 0.25] };
    const plain = structuredClone(c); p.bg.color = '#406080';
    for (const [n, [o, at]] of Object.entries(cases)) { for (const k of Object.keys(c)) delete c[k]; Object.assign(c, structuredClone(plain), o); const r = await diff(at); t.measure(n, r); if (r.d < 0.6 || Math.abs(r.mean[0] - r.mean[1]) > 14) bad.push([n, r]); }
    t.check('each kind of movement is blurred and stays about as bright', !bad.length, bad); const g = await t.probe(); t.check('no graphics errors', !g?.gl?.length && !g?.errors?.length, g);
  },
  async stillStaysSharp(t) { const [a] = await imp(t, 'pic.jpg'), p = project([a]), c = put(p, a, { dur: 4 }); const w = text(p, 'Still', { dur: 4 }); await load(t, p); await t.ev(async () => { globalThis.__n = await T.pixels(1, 640, 360); }); c.motion = 1; w.motion = 1; await load(t, p); const d = await t.ev(async () => T.diff(await T.pixels(1, 640, 360), __n)); t.check('nothing moves, nothing changes', d === 0, d); c.kf = { x: [{ t: 0, v: 0, e: 'hold' }, { t: 1, v: 0.3, e: 'hold' }] }; await load(t, p); const e = await t.ev(async () => { const x = await T.pixels(0.999, 640, 360); epic.edit((q) => { delete q.tracks[0].clips[0].motion; }); return T.diff(x, await T.pixels(0.999, 640, 360)); }); t.check('a jump is not smeared', e < 0.05, e); },
  /** Eight times as fast: what the shutter saw is an even mix of the pictures that went by. */
  async rushedFootage(t) {
    const [a] = await imp(t, 'code.mp4'), p = project([a]), c = put(p, a, { speed: 6 }), look = async () => t.ev(async () => { const d = await T.pixels(0.7, 640, 360); return { bits: Array.from({ length: 10 }, (_, b) => { const i = (20 * 640 + b * 64 + 32) * 4; return Math.round((d[i] + d[i + 1] + d[i + 2]) / 3); }) }; });
    await load(t, p); const sharp = await look(); c.motion = 0.5; await load(t, p); const mix = await look(); t.measure('bits of the frame number', { sharp: sharp.bits, mix: mix.bits });
    t.check('low bits are a mix of pictures, high bits stay', mix.bits.slice(0, 2).some((v) => v > 40 && v < 215) && Math.abs(mix.bits[9] - sharp.bits[9]) < 12, { sharp, mix });
    c.reverse = true; await load(t, p); const back = await look(); t.check('backwards too', back.bits.slice(0, 2).some((v) => v > 40 && v < 215), back);
  },
  async changeBlur(t) { const [a, b] = await imp(t, 'pic.jpg', 'code.mp4'), p = project([a, b]); put(p, a, { dur: 2, fit: 'cover' }); put(p, b, { span: 2, trans: { id: 'slideU', dur: 0.4 } }); await load(t, p); const fine = async () => t.ev(async () => { const d = await T.pixels(1.97, 640, 360), up = new Float64Array(360), side = new Float64Array(640); for (let y = 1; y < 359; y++) for (let x = 1; x < 639; x++) { const k = (y * 640 + x) * 4; side[x] += Math.abs(d[k + 1] - d[k + 5]) / 360; up[y] += Math.abs(d[k + 1] - d[k + 2561]) / 640; } return [Math.max(...side), Math.max(...up)].map(Math.round); });
    const s = await fine(); model.mainTrack(p).clips[1].trans.blur = 1; await load(t, p); const m = await fine(); t.measure('hardest edge between columns and between rows', { sharp: s, blurred: m }); t.check('edges across the way go soft, edges along it stay hard', m[1] < s[1] * 0.3 && m[0] > s[0] * 0.7, { s, m }); },
};
