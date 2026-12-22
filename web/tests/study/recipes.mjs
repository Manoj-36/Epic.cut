// Finished videos with known edits, as templates. Everything the study should find is written down in the template itself.
import { template, catalog, model } from '../e2e/build.mjs';

export const rng = (seed) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const slot = (dur, o = {}) => ({ dur, trans: null, kf: {}, effect: '', effectAmount: 0.6, animLoop: '', flash: false, ...o });
const FAMILIES = catalog.TRANSITIONS.map((t) => t.id);
export const KINDS = ['cuts', 'fast', 'trans', 'split', 'pip', 'looks', 'beats', 'moves', 'reel'];

export const recipe = (kind, seed) => {
  const r = rng(seed * 131 + KINDS.indexOf(kind) * 7 + 5), U = (a, b) => a + (b - a) * r(), I = (a, b) => Math.floor(U(a, b + 1)), pick = (a) => a[Math.floor(r() * a.length)];
  const f = (t) => Math.round(t * 30) / 30; // on a frame, as an exporter would put it
  const t = { v: 1, id: '', name: `${kind}-${seed}`, ratio: r() < 0.75 ? '9:16' : pick(['1:1', '16:9', '4:5']), duration: 0, bpm: 0, filter: '', filterAmount: 1, adjust: { ...model.ZERO_ADJUST }, slots: [], clipCount: 0, layers: [], fx: [], texts: [], fit: 'cover' };
  let at = 0;
  const shot = (dur, o = {}) => { dur = f(dur); t.slots.push(slot(dur, o)); at += dur; return at - dur; };
  const plain = (n, a = 0.6, b = 1.8, o = () => ({})) => { for (let i = 0; i < n; i++) shot(U(a, b), o(i)); };
  const words = () => { for (let s = U(0.2, 1); s < at - 1; s += U(1.5, 3)) t.texts.push({ start: f(s), end: f(Math.min(at, s + U(0.8, 2.4))), x: U(0.35, 0.65), y: U(0.2, 0.85), text: pick(['SHORT ESCAPE', 'Good morning', 'ನಮ್ಮ ಮೈಸೂರು', 'weekend\nplans', 'Day 3']), style: { font: pick(['Anton', 'Poppins', 'Playfair Display']), size: I(70, 170), weight: 700, color: pick(['#ffffff', '#ffe14d', '#e01818']) }, animIn: pick(['', 'pop', 'fade', 'type']), animInDur: 0.3 }); };
  /** A split screen over a plain colour. */
  const split = (o = {}) => {
    const how = o.how ?? pick(['strips', 'halves', 'columns', 'grid', 'thirds']), color = o.color ?? pick(['#000000', '#000000', '#ffffff']), gap = o.gap ?? pick([0, 0, 0.012]), one = o.one ?? r() < 0.6, step = one ? U(0.1, 0.35) : 0, stay = o.stay ?? U(0.6, 1.4);
    const cells = how === 'strips' ? [0, 1, 2, 3].map((i) => [0, i / 4, 1, 1 / 4]) : how === 'thirds' ? [0, 1, 2].map((i) => [0, i / 3, 1, 1 / 3]) : how === 'halves' ? [0, 1].map((i) => [0, i / 2, 1, 1 / 2]) : how === 'columns' ? [0, 1].map((i) => [i / 2, 0, 1 / 2, 1]) : [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => [x / 2, y / 2, 1 / 2, 1 / 2]);
    const total = f(step * cells.length + stay), s0 = shot(total, { solid: color }), anim = o.anim ?? pick(['', '', '', 'left', 'grow']);
    cells.forEach(([x, y, w, h], i) => { const s = f(s0 + step * (i + (one ? 0.3 : 0))); t.layers.push(slot(s0 + total - s, { start: s, box: { x: x + w / 2, y: y + h / 2, w: w - gap * 2, h: h - (gap * 2 * 9) / 16 }, animIn: one ? anim : '', animInDur: 0.2 })); });
  };
  /** A rounded picture in the middle that changes and grows, over a shot with a look. */
  const pip = (o = {}) => {
    const steps = o.steps ?? I(1, 6), hold = o.hold ?? (steps > 1 ? U(0.12, 0.35) : U(0.8, 1.6)), look = o.look ?? pick(['', 'duotone', 'halftone', 'blur']), lead = U(0.2, 0.5), tail = U(0.1, 0.4), grow = steps > 1 && r() < 0.7, w0 = U(0.3, 0.5), w1 = grow ? U(0.7, 0.92) : w0, cx = grow ? 0.5 : U(0.35, 0.65), cy = grow ? 0.5 : U(0.35, 0.65), sq = pick([1, 1, 0.75]), round = pick([0, 0.12, 0.2, 0.3]);
    const s0 = shot(lead + f(hold) * steps + tail, { effect: look, effectAmount: look === 'blur' ? 0.7 : 0.9, ...(look && look !== 'blur' && r() < 0.6 ? { tones: pick([['#2a1505', '#f0d8a8'], ['#101a3c', '#9fd0ff'], ['#3a0a1e', '#ffc4a0']]) } : {}) }), anim = steps === 1 ? pick(['', 'grow', 'pop', 'left']) : '';
    for (let i = 0; i < steps; i++) { const w = steps > 1 ? w0 + ((w1 - w0) * i) / (steps - 1) : w0; t.layers.push(slot(f(hold), { start: f(s0 + lead) + f(hold) * i, box: { x: Math.min(1 - w / 2 - 0.01, Math.max(w / 2 + 0.01, cx)), y: cy, w, h: w * sq }, round, animIn: anim, animInDur: 0.3 })); }
  };
  const quick = (n = I(6, 10)) => { const d = pick([4, 4, 5]) / 30, a = r() < 0.4; for (let i = 0; i < n; i++) shot(d, a ? { animIn: 'rushtop', animInDur: 0.1 } : {}); };
  const zoomed = () => { const z = U(1.1, 1.3); return r() < 0.5 ? { kf: { scale: 'in' + z } } : { kf: { scale: 'out' + z } }; };

  if (kind === 'cuts') { plain(I(8, 13), 0.4, 1.9); if (r() < 0.5) t.filter = pick(['golden', 'tealfire', 'ink', 'film90']); words(); }
  if (kind === 'fast') { plain(2, 0.7, 1.3); quick(I(7, 12)); plain(3, 0.5, 1.2); quick(I(6, 9)); plain(1, 0.8, 1); if (r() < 0.5) words(); }
  if (kind === 'trans') { const n = 10; shot(1.1); for (let i = 0; i < n; i++) shot(U(1.1, 1.6), { trans: { id: FAMILIES[((seed - 1) * n + i) % FAMILIES.length], dur: f(U(0.4, 0.8)) } }); }
  if (kind === 'split') { if (r() < 0.6) plain(1); split(); plain(I(1, 2)); split(); plain(1); if (r() < 0.5) split(); plain(1); if (r() < 0.4) words(); }
  if (kind === 'pip') { plain(1); pip(); plain(I(1, 2)); pip(); plain(1); if (r() < 0.5) pip(); plain(1); if (r() < 0.4) words(); }
  if (kind === 'looks') {
    plain(1, 1.6, 2.2); for (const e of ['halftone', 'duotone', 'blur', 'mono', pick(['vignette', 'glow', 'grain'])].sort(() => r() - 0.5)) { const d = U(1.4, 2.2), s = shot(d); if (e === 'mono') { t.slots[t.slots.length - 1].look = { filter: pick(['ink', 'charcoal']), adjust: {}, amount: 1 }; continue; } const a = f(s + (r() < 0.5 ? 0 : d * 0.3)); t.fx.push({ start: a, dur: f(s + d) - a, effect: e === 'vignette' ? 'focusring' : e, amount: 0.8 }); }
    if (r() < 0.7) t.fx.push({ start: 0, dur: 0.5, effect: 'blackout', amount: 1, keys: [{ t: 0, v: 1 }, { t: 0.5, v: 0 }] }); if (r() < 0.7) t.fx.push({ start: at - 0.7, dur: 0.7, effect: 'blackout', amount: 1, keys: [{ t: 0, v: 0 }, { t: 0.6, v: 1 }, { t: 0.7, v: 1 }] });
  }
  if (kind === 'beats') { const bpm = pick([84, 96, 108, 120, 128, 140]), b = 60 / bpm; t.bpm = bpm; for (let i = 0, k = 0; i < 12; i++) { const n = pick([1, 2, 2, 4]); const d = f((k + n) * b) - f(k * b); k += n; shot(d); } }
  if (kind === 'moves') { for (let i = 0; i < 9; i++) { const m = pick(['in', 'out', 'pan', 'shake', 'ramp', 'freeze', 'none']); shot(U(1.2, 2.2), m === 'in' || m === 'out' ? zoomed() : m === 'pan' ? { kf: { pan: pick([-1, 1]) * U(0.1, 0.2) } } : m === 'shake' ? { effect: 'shake', effectAmount: 0.5 } : m === 'ramp' ? { curve: pick(catalog.SPEED_CURVES).pts } : m === 'freeze' ? { freeze: 0.6 } : {}); } }
  if (kind === 'reel') { if (r() < 0.5) shot(0.3, { solid: '#000000' }); split({ color: '#000000', gap: 0 }); shot(U(1, 2)); quick(); plain(I(2, 4), 0.5, 1.4, () => (r() < 0.3 ? { trans: { id: pick(['mix', 'leak', 'whipL', 'zoomin', 'flashcut']), dur: 0.4 } } : {})); pip({ steps: I(3, 7), hold: 0.133, look: pick(['duotone', 'halftone']) }); plain(I(3, 5), 0.5, 1.2); t.fx.push({ start: at - 0.6, dur: 0.6, effect: 'blackout', amount: 1, keys: [{ t: 0, v: 0 }, { t: 0.5, v: 1 }, { t: 0.6, v: 1 }] }); words(); }
  // Moves are written with the length of their shot.
  for (const s of t.slots) { const k = s.kf; if (typeof k.scale === 'string') { const inn = k.scale.startsWith('in'), z = +k.scale.replace(/\D+/, ''); s.kf = { scale: [{ t: 0, v: inn ? 1 : z, e: 'linear' }, { t: s.dur, v: inn ? z : 1, e: 'linear' }] }; } else if (k.pan) s.kf = { scale: [{ t: 0, v: 1.24, e: 'linear' }], x: [{ t: 0, v: -k.pan / 2, e: 'linear' }, { t: s.dur, v: k.pan / 2, e: 'linear' }] }; }
  t.slots.forEach((s, i) => { if (s.trans) s.trans.dur = Math.min(s.trans.dur, Math.min(s.dur, t.slots[i - 1].dur) * 0.9); });
  t.duration = at; t.clipCount = template.numberPlaces(t).count;
  return t;
};
