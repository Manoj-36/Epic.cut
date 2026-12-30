// Where a layer sits on the canvas at a moment, including keyframes and animations.
// Used by the renderer and by the handles drawn over the preview, so they always agree.
import { type Clip, type Crop, clamp, ease, keyed } from './model.ts';
import { inPieces } from './pieces.ts';
import { isWarp } from './catalog.ts';

export interface Pose {
  cx: number; cy: number; // canvas units, 0..1
  sx: number; sy: number; // scale factors on top of the fitted size
  rot: number; // degrees
  opacity: number;
  blur: number; // 0..1
  glitch: number; // 0..1
  reveal: [number, number, number, number]; // visible part of the layer: left, top, right, bottom
  warp?: { id: string; k: number; out: boolean }[]; // moves that change the picture itself (MOVES in engine/shaders.more.ts)
  letters: { mode: string; k: number; out: boolean } | null; // text-only animation in progress
}

const back = (k: number) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const bounce = (x: number): number => {
  const n = 7.5625, d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
  return n * (x -= 2.625 / d) * x + 0.984375;
};
const springy = (k: number) => (k <= 0 ? 0 : 1 - Math.pow(2, -9 * k) * Math.cos(k * 14));
const out5 = (k: number) => 1 - Math.pow(1 - k, 5);
const out3 = (k: number) => 1 - Math.pow(1 - k, 3);

/** k goes 0 (gone) to 1 (in place). */
const enter = (p: Pose, id: string, k: number, leaving: boolean, isText: boolean) => {
  if (k >= 1 || !id) return;
  if (inPieces(id)) {
    if (isText) p.letters = { mode: id, k, out: leaving }; else p.opacity *= k;
    return;
  }
  if (isWarp(id)) { (p.warp ??= []).push({ id, k, out: leaving }); return; }
  const e = out3(k), m = 1 - e, dir = leaving ? -1 : 1;
  const op = clamp(k * 2.5, 0, 1);
  switch (id) {
    case 'fade': p.opacity *= ease(k); break;
    case 'up': p.cy += m * 0.25 * dir; p.opacity *= op; break;
    case 'down': p.cy -= m * 0.25 * dir; p.opacity *= op; break;
    case 'left': p.cx += m * 0.9 * dir; p.opacity *= op; break;
    case 'right': p.cx -= m * 0.9 * dir; p.opacity *= op; break;
    case 'nudgeU': p.cy += m * 0.035 * dir; p.opacity *= ease(k); break;
    case 'nudgeD': p.cy -= m * 0.035 * dir; p.opacity *= ease(k); break;
    case 'nudgeL': p.cx += m * 0.07 * dir; p.opacity *= ease(k); break;
    case 'nudgeR': p.cx -= m * 0.07 * dir; p.opacity *= ease(k); break;
    case 'softgrow': p.sx *= 0.82 + 0.18 * e; p.sy *= 0.82 + 0.18 * e; p.opacity *= ease(k); break;
    case 'grow': p.sx *= e; p.sy *= e; p.opacity *= op; break;
    case 'shrink': p.sx *= 1 + m * 1.2; p.sy *= 1 + m * 1.2; p.opacity *= ease(k); break;
    case 'pop': { const s = Math.max(0, back(k)); p.sx *= s; p.sy *= s; p.opacity *= clamp(k * 4, 0, 1); break; }
    case 'bounce': p.cy -= (1 - bounce(k)) * 0.45; p.opacity *= clamp(k * 5, 0, 1); break;
    case 'spin': p.rot += m * -270 * dir; p.sx *= e; p.sy *= e; p.opacity *= op; break;
    case 'swing': p.rot += Math.cos(k * 9) * (1 - k) * 32; p.opacity *= clamp(k * 5, 0, 1); break;
    case 'flip': p.sx *= Math.cos((1 - e) * Math.PI * 0.5); p.opacity *= op; break;
    case 'wipe': if (leaving) p.reveal[0] = Math.max(p.reveal[0], 1 - ease(k)); else p.reveal[2] = Math.min(p.reveal[2], ease(k)); break;
    case 'unfold': { const h = ease(k) / 2; p.reveal[1] = 0.5 - h; p.reveal[3] = 0.5 + h; break; }
    case 'focus': p.blur = Math.max(p.blur, m); p.opacity *= ease(k); break;
    case 'fromtop': p.cy -= (1 - out5(k)) * 1.1; break;
    case 'rushtop': p.cy -= (1 - out3(k)) * 1.02; p.blur = Math.max(p.blur, Math.pow(1 - k, 1.5) * 0.55); break;
    case 'frombottom': p.cy += (1 - out5(k)) * 1.1; break;
    case 'cornerTL': p.cx -= (1 - out5(k)) * 0.9; p.cy -= (1 - out5(k)) * 0.9; p.opacity *= op; break;
    case 'cornerTR': p.cx += (1 - out5(k)) * 0.9; p.cy -= (1 - out5(k)) * 0.9; p.opacity *= op; break;
    case 'cornerBL': p.cx -= (1 - out5(k)) * 0.9; p.cy += (1 - out5(k)) * 0.9; p.opacity *= op; break;
    case 'cornerBR': p.cx += (1 - out5(k)) * 0.9; p.cy += (1 - out5(k)) * 0.9; p.opacity *= op; break;
    case 'elastic': { const s = Math.max(0, springy(k)); p.sx *= s; p.sy *= s; p.opacity *= clamp(k * 6, 0, 1); break; }
    case 'stomp': { const q = Math.min(1, k / 0.45), z = 1 + Math.pow(1 - q, 2) * 2.2, r = k > 0.45 ? Math.sin((k - 0.45) * 70) * Math.pow(1 - k, 2) * 0.05 : 0; p.sx *= z; p.sy *= z; p.cy += r; p.opacity *= clamp(q * 2, 0, 1); break; }
    case 'squash': { const q = Math.min(1, k / 0.5), z = k < 0.5 ? 0 : Math.sin(((k - 0.5) / 0.5) * Math.PI * 2.5) * Math.pow(1 - k, 1.2) * 0.9; p.cy -= (1 - q * q) * 0.9 - z * 0.1; p.sx *= 1 + z * 0.6; p.sy *= 1 - z * 0.6; break; }
    case 'stretch': p.sx *= 1 + m * 2.6; p.sy *= 1 - m * 0.75; p.opacity *= op; break;
    case 'tv': { const a = clamp(k / 0.4, 0, 1), b = clamp((k - 0.4) / 0.6, 0, 1); p.sx *= out3(a); p.sy *= 0.03 + 0.97 * out5(b); break; }
    case 'spinzoom': { const z = 1 + m * 2.5; p.rot += m * 160 * dir; p.sx *= z; p.sy *= z; p.opacity *= op; break; }
    case 'roll': p.cx -= m * 0.95 * dir; p.rot -= m * 360 * dir; p.opacity *= op; break;
    case 'pendulum': { const a = Math.cos(k * 10) * Math.pow(1 - k, 1.4) * 0.7; p.rot += a * 57.3; p.cx -= Math.sin(a) * 0.45; p.cy -= (1 - Math.cos(a)) * 0.45; p.opacity *= clamp(k * 5, 0, 1); break; }
    case 'tilt': p.rot += m * 22 * dir; p.cy += m * 0.45; p.opacity *= op; break;
    case 'flipv': p.sy *= Math.cos((1 - e) * Math.PI * 0.5); p.opacity *= op; break;
    case 'spiral': { const a = m * 7; p.cx += Math.cos(a) * m * 0.45; p.cy += Math.sin(a) * m * 0.45; p.sx *= 0.15 + 0.85 * e; p.sy *= 0.15 + 0.85 * e; p.opacity *= op; break; }
    case 'wipeR': if (leaving) p.reveal[2] = Math.min(p.reveal[2], ease(k)); else p.reveal[0] = Math.max(p.reveal[0], 1 - ease(k)); break;
    case 'wipeD': if (leaving) p.reveal[1] = Math.max(p.reveal[1], 1 - ease(k)); else p.reveal[3] = Math.min(p.reveal[3], ease(k)); break;
    case 'wipeU': if (leaving) p.reveal[3] = Math.min(p.reveal[3], ease(k)); else p.reveal[1] = Math.max(p.reveal[1], 1 - ease(k)); break;
    case 'unfoldH': { const h = ease(k) / 2; p.reveal[0] = 0.5 - h; p.reveal[2] = 0.5 + h; break; }
    case 'box': { const h = ease(k) / 2; p.reveal = [0.5 - h, 0.5 - h, 0.5 + h, 0.5 + h]; break; }
    case 'whip': p.cx += (1 - out5(k)) * 1.3 * dir; p.blur = Math.max(p.blur, Math.pow(1 - k, 2) * 0.7); break;
    case 'rush': { const z = 1 + Math.pow(1 - k, 3) * 4; p.sx *= z; p.sy *= z; p.blur = Math.max(p.blur, Math.pow(1 - k, 2)); p.opacity *= clamp(k * 3, 0, 1); break; }
    case 'swipe': p.cx -= (1 - out5(k)) * 1.1; p.cy += m * 0.06; p.rot -= m * 16; p.opacity *= op; break;
    case 'rotate': p.rot -= m * 90 * dir; p.opacity *= ease(k); break;
    case 'spring': p.cx -= (1 - springy(k)) * 1.05; p.opacity *= clamp(k * 6, 0, 1); break;
    case 'shakein': p.cx += Math.sin(k * 44) * Math.pow(1 - k, 1.2) * 0.1; p.rot += Math.sin(k * 44) * Math.pow(1 - k, 1.4) * 3; p.opacity *= clamp(k * 2.2, 0, 1); break;
    case 'popup': { const s = Math.max(0, back(k)); p.cy += (1 - s) * 0.55; p.sx *= 0.35 + 0.65 * s; p.sy *= 0.35 + 0.65 * s; p.opacity *= clamp(k * 4, 0, 1); break; }
    case 'wigglein': p.rot += Math.sin(k * 34) * (1 - k) * 18; p.sx *= 0.3 + 0.7 * e; p.sy *= 0.3 + 0.7 * e; p.opacity *= op; break;
    case 'floatin': p.cy += (1 - back(k)) * 0.13 * dir; p.opacity *= ease(clamp(k * 1.6, 0, 1)); break;
    case 'tumble': p.rot -= m * 720 * dir; p.sx *= e; p.sy *= e; p.opacity *= op; break;
    case 'flicker': p.opacity *= k > 0.8 ? 1 : [0, 0.9, 0.15, 0, 0.7, 0.1, 1, 0.4][Math.floor(k * 10)] ?? 1; break;
    case 'glitch': p.glitch = Math.max(p.glitch, 1 - k); p.opacity *= k > 0.15 && Math.sin(k * 60) > -0.4 ? 1 : 0.5; break;
  }
};

/** Moves that run once over the whole clip: `l` seconds in, of `dur`. Those that come and go take 0.6 s for it, or a third of a short clip. */
const combo = (p: Pose, id: string, l: number, dur: number) => {
  const x = clamp(l / dur, 0, 1), leg = Math.min(0.6, dur / 3), u = clamp(l / leg, 0, 1), v = clamp((dur - l) / leg, 0, 1), size = (k: number) => { p.sx *= k; p.sy *= k; }, both = Math.min(u, v);
  switch (id) {
    case 'c-pulse': size(1 + 0.22 * Math.pow(Math.sin(Math.PI * x), 2)); break;
    case 'c-fadezoom': size(1 + 0.16 * x); p.opacity *= ease(both); break;
    case 'c-inout': size((0.45 + 0.55 * out3(u)) * (1 + 0.06 * x) * (1 + (1 - out3(v)) * 0.9)); p.opacity *= ease(clamp(both * 1.6, 0, 1)); break;
    case 'c-rushthrough': p.cx += (1 - out5(u)) * 1.15 - (1 - out5(v)) * 1.15 + 0.05 * (0.5 - x); size(1.06); p.blur = Math.max(p.blur, Math.pow(1 - both, 2) * 0.6); break;
    case 'c-rushup': p.cy += (1 - out5(u)) * 1.15 - (1 - out5(v)) * 1.15 + 0.05 * (0.5 - x); size(1.06); p.blur = Math.max(p.blur, Math.pow(1 - both, 2) * 0.5); break;
    case 'c-spin': p.rot += (1 - out3(v)) * 200 - (1 - out3(u)) * 200; size(out3(both) * (1 + 0.06 * x)); p.opacity *= clamp(both * 3, 0, 1); break;
    case 'c-flip': p.sx *= Math.cos((1 - out3(u)) * Math.PI * 0.5) * Math.cos((1 - out3(v)) * Math.PI * 0.5); size(1 + 0.06 * x); p.opacity *= clamp(both * 4, 0, 1); break;
    case 'c-pop': size(Math.max(0, back(both)) * (1 + 0.04 * Math.sin(Math.PI * x))); p.opacity *= clamp(both * 4, 0, 1); break;
    case 'c-snap': { const q = clamp((x - 0.5) * dur / 0.3 + 0.5, 0, 1); size(1 + 0.04 * x + 0.36 * ease(q)); break; }
    case 'c-shakezoom': size(1.06 + 0.2 * x); p.cx += (Math.sin(l * 9.1) + Math.sin(l * 14.3 + 1)) * 0.006; p.cy += (Math.sin(l * 11.7 + 2) + Math.sin(l * 17.9)) * 0.005; p.rot += Math.sin(l * 7.3) * 0.9; break;
    case 'c-rotate': p.rot += (2 * ease(x) - 1) * 9; size(1.36 - 0.1 * Math.cos(Math.PI * x)); break;
    case 'c-tiltpan': p.cx += (0.5 - x) * 0.12; p.rot += (x - 0.5) * 7; size(1.26); break;
    case 'c-tilt': p.rot += Math.sin(2 * Math.PI * x) * 6; size(1.24); break;
    case 'c-pendulum': { const a = Math.cos(l * 4.4) * 0.34 * Math.pow(1 - x, 1.5) * clamp(u * 2, 0, 1); p.rot += a * 57.3; p.cx -= Math.sin(a) * 0.45; p.cy -= (1 - Math.cos(a)) * 0.45; break; }
  }
};
/** Whether a move over the whole clip also brings it and takes it away, so that a way in or out beside it would be one too many. */
export const comboGoes = (id: string) => /^c-(fadezoom|inout|rushthrough|rushup|spin|flip|pop)$/.test(id);

export const pose = (c: Clip, t: number): Pose => {
  const l = clamp(t - c.start, 0, c.dur);
  const s = keyed(c, 'scale', l);
  const p: Pose = {
    cx: 0.5 + keyed(c, 'x', l), cy: 0.5 + keyed(c, 'y', l), sx: s, sy: s, rot: keyed(c, 'rotation', l), opacity: clamp(keyed(c, 'opacity', l), 0, 1),
    blur: 0, glitch: 0, reveal: [0, 0, 1, 1], letters: null,
  };
  const isText = c.kind === 'text';
  const di = Math.min(c.animInDur, c.dur), dout = Math.min(c.animOutDur, c.dur);
  if (c.animIn && l < di) enter(p, c.animIn, l / di, false, isText);
  if (c.animOut && l > c.dur - dout) enter(p, c.animOut, (c.dur - l) / dout, true, isText);
  if (isWarp(c.animLoop)) (p.warp ??= []).unshift({ id: c.animLoop, k: 1, out: false });
  if (c.animLoop.startsWith('c-')) combo(p, c.animLoop, l, c.dur);
  const part = l / c.dur; if (c.animLoop) loops(p, c.animLoop, c.loopSpeed ? l * c.loopSpeed : l, part);
  return p;
};
const loops = (p: Pose, id: string, l: number, part: number) => {
  switch (id) {
    case 'pulse': { const k = 1 + Math.sin(l * 5) * 0.05; p.sx *= k; p.sy *= k; break; }
    case 'float': p.cy += Math.sin(l * 2.2) * 0.012; break;
    case 'shake': p.cx += Math.sin(l * 47) * 0.006; p.cy += Math.sin(l * 61 + 1) * 0.006; p.rot += Math.sin(l * 39) * 0.8; break;
    case 'sway': p.rot += Math.sin(l * 2.6) * 6; break;
    case 'turn': p.rot += l * 90; break;
    case 'blink': p.opacity *= l % 0.8 < 0.5 ? 1 : 0.1; break;
    case 'heart': { const q = l % 1; const k = 1 + 0.14 * (Math.exp(-Math.pow((q - 0.12) * 16, 2)) + 0.7 * Math.exp(-Math.pow((q - 0.34) * 16, 2))); p.sx *= k; p.sy *= k; break; }
    case 'driftout': { const k = 1.12 - 0.12 * part; p.sx *= k; p.sy *= k; break; }
    case 'panL': case 'panR': { const d = (part - 0.5) * 0.12 * (id === 'panL' ? -1 : 1); p.sx *= 1.13; p.sy *= 1.13; p.cx += d; break; }
    case 'hop': { const q = Math.abs(Math.sin(l * 4.2)), z = Math.max(0, 0.22 - q) * 0.5; p.cy -= q * 0.045; p.sx *= 1 + z; p.sy *= 1 - z; break; }
    case 'jump': { const q = l % 1.6, z = q < 0.8 ? Math.abs(Math.sin((q / 0.4) * Math.PI)) : 0, n = q < 0.8 ? Math.max(0, 0.2 - z) * 0.5 : 0; p.cy -= z * 0.07 * (q < 0.4 ? 1 : 0.6); p.sx *= 1 + n; p.sy *= 1 - n; break; }
    case 'swing': { const a = Math.sin(l * 3) * 0.16; p.rot += a * 57.3; p.cx -= Math.sin(a) * 0.12; p.cy -= (1 - Math.cos(a)) * 0.12; break; }
    case 'wiggle': p.rot += Math.sin(l * 14) * 3.2; break;
    case 'jelly': { const k = Math.sin(l * 6) * 0.05; p.sx *= 1 + k; p.sy *= 1 - k; break; }
    case 'orbit': p.cx += Math.cos(l * 1.8) * 0.03; p.cy += Math.sin(l * 1.8) * 0.02; break;
    case 'coin': p.sx *= Math.cos(l * 2.6); break;
    case 'sail': p.cy += Math.sin(l * 1.7) * 0.014; p.cx += Math.sin(l * 0.9) * 0.016; p.rot += Math.sin(l * 1.3 + 1) * 2.4; break;
    case 'breathe': { const q = 0.5 + 0.5 * Math.sin(l * 2.4); p.opacity *= 0.62 + 0.38 * q; p.sx *= 0.98 + 0.03 * q; p.sy *= 0.98 + 0.03 * q; break; }
    case 'flicker': { const n = Math.sin(Math.floor(l * 15) * 12.9898) * 43758.5453, q = n - Math.floor(n); p.opacity *= q < 0.16 ? 0.3 : q < 0.3 ? 0.75 : 1; break; }
    case 'tada': { const q = l % 1.8; if (q < 0.8) { const w = Math.sin((q / 0.8) * Math.PI); p.sx *= 1 + 0.12 * w; p.sy *= 1 + 0.12 * w; p.rot += Math.sin(q * 34) * 4 * w; } break; }
    case 'beat': { const k = 1 + 0.12 * Math.exp(-(l % 0.5) * 9); p.sx *= k; p.sy *= k; break; }
    case 'glitch': { const q = l % 1.4; if (q < 0.22) p.glitch = Math.max(p.glitch, 0.75); break; }
    case 'soft': p.blur = Math.max(p.blur, Math.pow(0.5 - 0.5 * Math.cos(l * 1.6), 3) * 0.5); break;
    case 'drift': { const k = 1 + 0.12 * part; p.sx *= k; p.sy *= k; break; }
  }
};

/** Size of a picture fitted to the canvas, in canvas pixels, before the clip's own scale. */
/** Cosine and sine of the turn that sets a picture straight, times how much of the shown part is left so that no corner of nothing shows. aspect: width per height of the whole picture. */
export const leaning = (c: Crop, aspect: number): [number, number] => {
  const a = ((c.a ?? 0) * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a), w = Math.max(0.02, 1 - c.l - c.r) * aspect, h = Math.max(0.02, 1 - c.t - c.b), z = Math.min(w / (w * co + h * Math.abs(si)), h / (w * Math.abs(si) + h * co));
  return [co * z, si * z];
};
export const fitted = (c: Clip, w: number, h: number, W: number, H: number): [number, number] => {
  const cw = w * Math.max(0.02, 1 - c.crop.l - c.crop.r), ch = h * Math.max(0.02, 1 - c.crop.t - c.crop.b);
  const k = c.fit === 'cover' ? Math.max(W / cw, H / ch) : Math.min(W / cw, H / ch);
  return [cw * k, ch * k];
};
