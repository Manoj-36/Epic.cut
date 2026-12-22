// Where a layer sits on the canvas at a moment, including keyframes and animations.
// Used by the renderer and by the handles drawn over the preview, so they always agree.
import { type Clip, clamp, ease, keyed } from './model.ts';

export interface Pose {
  cx: number; cy: number; // canvas units, 0..1
  sx: number; sy: number; // scale factors on top of the fitted size
  rot: number; // degrees
  opacity: number;
  blur: number; // 0..1
  glitch: number; // 0..1
  reveal: [number, number, number, number]; // visible part of the layer: left, top, right, bottom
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
const out3 = (k: number) => 1 - Math.pow(1 - k, 3);
export const LETTER_ANIMS = new Set(['type', 'lrise', 'lpop', 'lfade', 'ldrop', 'lspin', 'words']);

/** k goes 0 (gone) to 1 (in place). */
const enter = (p: Pose, id: string, k: number, leaving: boolean, isText: boolean) => {
  if (k >= 1 || !id) return;
  if (LETTER_ANIMS.has(id)) {
    if (isText) p.letters = { mode: id, k, out: leaving }; else p.opacity *= k;
    return;
  }
  const e = out3(k), m = 1 - e, dir = leaving ? -1 : 1;
  const op = clamp(k * 2.5, 0, 1);
  switch (id) {
    case 'fade': p.opacity *= ease(k); break;
    case 'up': p.cy += m * 0.25 * dir; p.opacity *= op; break;
    case 'down': p.cy -= m * 0.25 * dir; p.opacity *= op; break;
    case 'left': p.cx += m * 0.9 * dir; p.opacity *= op; break;
    case 'right': p.cx -= m * 0.9 * dir; p.opacity *= op; break;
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
    case 'glitch': p.glitch = Math.max(p.glitch, 1 - k); p.opacity *= k > 0.15 && Math.sin(k * 60) > -0.4 ? 1 : 0.25; break;
  }
};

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
  switch (c.animLoop) {
    case 'pulse': { const k = 1 + Math.sin(l * 5) * 0.05; p.sx *= k; p.sy *= k; break; }
    case 'float': p.cy += Math.sin(l * 2.2) * 0.012; break;
    case 'shake': p.cx += Math.sin(l * 47) * 0.006; p.cy += Math.sin(l * 61 + 1) * 0.006; p.rot += Math.sin(l * 39) * 0.8; break;
    case 'sway': p.rot += Math.sin(l * 2.6) * 6; break;
    case 'turn': p.rot += l * 90; break;
    case 'blink': p.opacity *= l % 0.8 < 0.5 ? 1 : 0.1; break;
    case 'heart': { const q = l % 1; const k = 1 + 0.14 * (Math.exp(-Math.pow((q - 0.12) * 16, 2)) + 0.7 * Math.exp(-Math.pow((q - 0.34) * 16, 2))); p.sx *= k; p.sy *= k; break; }
    case 'drift': { const k = 1 + 0.12 * (l / c.dur); p.sx *= k; p.sy *= k; break; }
  }
  return p;
};

/** Size of a picture fitted to the canvas, in canvas pixels, before the clip's own scale. */
export const fitted = (c: Clip, w: number, h: number, W: number, H: number): [number, number] => {
  const cw = w * Math.max(0.02, 1 - c.crop.l - c.crop.r), ch = h * Math.max(0.02, 1 - c.crop.t - c.crop.b);
  const k = c.fit === 'cover' ? Math.max(W / cw, H / ch) : Math.min(W / cw, H / ch);
  return [cw * k, ch * k];
};
