// Lines drawn by hand: a sticker that is a path. "draw:<colour>:<width>:<x,y x,y …>" holds its own points, "shape:d-<name>:<colour>"
// is one of the ready ones. Points and width count in thousandths of the square the sticker stands in.
export interface Stroke { color: string; width: number; pts: [number, number][] }
/** A drawn line found in a video. Places are shares of the picture, the width is a share of its shorter side. */
export interface StrokeSlot { start: number; end: number; draw: number; color: string; width: number; pts: [number, number][]; box: { x: number; y: number; w: number; h: number }; layer?: number }

const ring = (turns: number, rx: number, ry: number, drift: number, from = -2.4): [number, number][] => Array.from({ length: Math.round(26 * turns) + 1 }, (_, i) => { const a = from + (i / 26) * Math.PI * 2, k = 1 + (drift * i) / 26; return [500 + Math.cos(a) * rx * k, 500 + Math.sin(a) * ry * k + (i / 26 - turns / 2) * 26]; });
export const DRAWN: Record<string, [width: number, pts: [number, number][]]> = {
  'd-loop': [26, ring(1.12, 420, 250, 0.05)], 'd-loops': [16, ring(2.6, 390, 230, 0.05)],
  'd-under': [30, [[60, 520], [300, 492], [620, 486], [940, 500], [700, 540], [430, 570], [300, 600], [520, 598], [760, 610]]],
  'd-line': [30, [[50, 520], [260, 500], [520, 512], [760, 496], [950, 505]]],
  'd-wave': [26, [[40, 560], [130, 420], [240, 420], [320, 560], [420, 600], [520, 460], [620, 410], [720, 540], [820, 590], [960, 430]]],
  'd-curve': [24, [[40, 200], [220, 210], [380, 290], [500, 430], [590, 610], [680, 780], [820, 900], [960, 930]]],
  'd-point': [28, [[90, 760], [200, 520], [390, 360], [620, 310], [870, 340], [700, 200], [870, 340], [740, 500]]],
};
export const strokeOf = (id: string): Stroke | null => {
  if (id.startsWith('shape:d-')) { const [, name, color = '#ffffff'] = id.split(':'), d = DRAWN[name]; return d ? { color, width: d[0], pts: d[1] } : null; }
  if (!id.startsWith('draw:')) return null;
  const [, color, width, list = ''] = id.split(':'), pts = list.split(' ').map((p) => p.split(',').map(Number) as [number, number]).filter((p) => p.length === 2 && p.every(Number.isFinite));
  return pts.length > 1 ? { color, width: Number(width) || 20, pts } : null;
};
/** The sticker for a found line and the side of its square, in pixels of a picture of W by H. */
export const strokeSticker = (s: StrokeSlot, W: number, H: number): { sticker: string; side: number } => {
  const wide = s.width * Math.min(W, H), side = Math.max(s.box.w * W, s.box.h * H, 8) + wide * 2.5, n = (v: number) => Math.round(500 + (v / side) * 1000);
  return { sticker: `draw:${s.color}:${Math.max(2, Math.round((wide / side) * 1000))}:${s.pts.map(([x, y]) => `${n((x - s.box.x) * W)},${n((y - s.box.y) * H)}`).join(' ')}`, side };
};
export const cleanStrokes = (v: unknown): StrokeSlot[] => {
  const num = (x: unknown, a: number, b: number): x is number => typeof x === 'number' && x >= a && x <= b;
  return (Array.isArray(v) ? v : []).slice(0, 200).filter((s) => s && num(s.start, 0, 7200) && num(s.end, 0, 7200) && num(s.draw, 0, 60) && num(s.width, 0, 1) && /^#[0-9a-f]{6}$/i.test(s.color) && s.box && [s.box.x, s.box.y, s.box.w, s.box.h].every((x) => num(x, -3, 4)) && Array.isArray(s.pts) && s.pts.length > 1 && s.pts.length < 400 && s.pts.every((p: unknown) => Array.isArray(p) && num(p[0], -3, 4) && num(p[1], -3, 4)))
    .map((s) => ({ start: s.start, end: s.end, draw: s.draw, width: s.width, color: s.color, box: { x: s.box.x, y: s.box.y, w: s.box.w, h: s.box.h }, pts: s.pts.map((p: number[]) => [p[0], p[1]]), ...(num(s.layer, 0, 1000) ? { layer: s.layer } : {}) }));
};
