// Where to look: the window around the object that the model gets to see, and grids of numbers that lie over parts of
// the picture. All in pixels of the upright picture.
export type Rect = [x: number, y: number, w: number, h: number];
/** As many numbers across as down, from 0 (outside) to 1, over a part of the picture. */
export interface Grid { rect: Rect; n: number; v: Float32Array }

export const squareAround = (x0: number, y0: number, x1: number, y1: number, margin: number, least: number): Rect => { const s = Math.max(least, Math.max(x1 - x0, y1 - y0) * margin); return [(x0 + x1 - s) / 2, (y0 + y1 - s) / 2, s, s]; };
/** The frame around everything over a half, as x0, y0, x1, y1. Null when there is nothing. */
export const boundsOf = (g: Grid, over = 0.5): Bounds | null => {
  const { n, v, rect: [x, y, w, h] } = g; let a = n, b = n, c = -1, d = -1;
  for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) if (v[i] > over) { if (k < a) a = k; if (k > c) c = k; if (j < b) b = j; d = j; }
  return c < 0 ? null : [x + (a / n) * w, y + (b / n) * h, x + ((c + 1) / n) * w, y + ((d + 1) / n) * h];
};
export type Bounds = [x0: number, y0: number, x1: number, y1: number];
const LEAST = 128;
/** How close a window lies: its length by the thing's, how much narrower than long it may be (the model sees every window as a square, so a standing person fills more of it), and from what length on it is drawn anew. */
export interface Close { room: number; slim: number; loose: number }
export const WIDE: Close = { room: 1.6, slim: 1, loose: 2.2 }, TIGHT: Close = { room: 1.4, slim: 2, loose: 1.9 };
/** The window for an object: some more than its longer side, inside the picture. A tall picture may give one that is taller than wide. */
export const windowFor = (b: Bounds, W: number, H: number, room = 0, c = WIDE): Rect => { const x = b[2] - b[0], y = b[3] - b[1], l = Math.max(x, y), k = room || c.room, s = Math.max(LEAST, l * k), side = (v: number) => Math.min(s, Math.max(s / c.slim, v * k + l * 0.25)), w = Math.min(side(x), W), h = Math.min(side(y), H); return [Math.max(0, Math.min(W - w, (b[0] + b[2] - w) / 2)), Math.max(0, Math.min(H - h, (b[1] + b[3] - h) / 2)), w, h]; };
/** Whether the object still has room in its window: a tenth of its length to each side where the picture goes on, and not far too much. `full`: its length when all of it showed. */
export const roomIn = (r: Rect, b: Bounds, W: number, H: number, share = 0.1, full = 0, loose = WIDE.loose): boolean => { const long = Math.max(b[2] - b[0], b[3] - b[1]), d = long * share; return (r[0] < 1 || b[0] - r[0] >= d) && (r[1] < 1 || b[1] - r[1] >= d) && (r[0] + r[2] > W - 1 || r[0] + r[2] - b[2] >= d) && (r[1] + r[3] > H - 1 || r[1] + r[3] - b[3] >= d) && Math.max(r[2], r[3]) <= Math.max(LEAST * 1.3, loose * Math.max(long, full)); };
/** Nearly the same window: none of its sides lies more than a twentieth of it elsewhere. */
export const alike = (a: Rect, b: Rect, share = 0.05): boolean => { const d = Math.max(b[2], b[3]) * share; return Math.abs(a[0] - b[0]) < d && Math.abs(a[1] - b[1]) < d && Math.abs(a[0] + a[2] - b[0] - b[2]) < d && Math.abs(a[1] + a[3] - b[1] - b[3]) < d; };
/** The value of a grid at a place, evenly between its cells. Outside it is 0. */
export const at = (g: Grid, x: number, y: number): number => {
  const n = g.n, u = ((x - g.rect[0]) / g.rect[2]) * n - 0.5, w = ((y - g.rect[1]) / g.rect[3]) * n - 0.5; if (!(u > -1 && w > -1 && u < n && w < n)) return 0;
  const i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, q = (k: number, l: number) => (k < 0 || l < 0 || k >= n || l >= n ? 0 : g.v[l * n + k]);
  return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b;
};
export const resample = (g: Grid, rect: Rect, n: number): Grid => { const v = new Float32Array(n * n); for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) v[i] = at(g, rect[0] + ((k + 0.5) / n) * rect[2], rect[1] + ((j + 0.5) / n) * rect[3]); return { rect, n, v }; };
/** How much two outlines are the same: what both cover, by what either covers. */
export const overlap = (a: Grid, b: Grid): number => { let both = 0, any = 0; const n = a.n; for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) { const p = a.v[i] > 0.5, q = at(b, a.rect[0] + ((k + 0.5) / n) * a.rect[2], a.rect[1] + ((j + 0.5) / n) * a.rect[3]) > 0.5; if (p && q) both++; if (p || q) any++; } return any ? both / any : 1; };
/** Only the part of a grid with something in it, one cell wider, as bytes. */
export const trim = (g: Grid): { rect: Rect; w: number; h: number; cells: Uint8Array } => {
  const { n, v, rect } = g; let a = n, b = n, c = -1, d = -1; for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) if (v[i] > 0.02) { if (k < a) a = k; if (k > c) c = k; if (j < b) b = j; d = j; }
  if (c < 0) return { rect: [rect[0] + rect[2] / 2, rect[1] + rect[3] / 2, 2, 2], w: 1, h: 1, cells: new Uint8Array(1) };
  // One empty cell all around, so that nothing is cut off hard, except at the grid's own rim.
  a = Math.max(0, a - 1); b = Math.max(0, b - 1); c = Math.min(n - 1, c + 1); d = Math.min(n - 1, d + 1);
  const w = c - a + 1, h = d - b + 1, cells = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) cells[j * w + k] = Math.round(Math.max(0, Math.min(1, v[(j + b) * n + k + a])) * 255);
  return { rect: [rect[0] + (a / n) * rect[2], rect[1] + (b / n) * rect[3], (w / n) * rect[2], (h / n) * rect[3]], w, h, cells };
};
/** The other way: such a part as a grid over a square. */
export const spread = (p: { rect: Rect; w: number; h: number; cells: Uint8Array }, rect: Rect, n: number): Grid => {
  const v = new Float32Array(n * n), { w, h, cells } = p;
  for (let j = 0, i = 0; j < n; j++) { const y = ((rect[1] + ((j + 0.5) / n) * rect[3] - p.rect[1]) / p.rect[3]) * h - 0.5; if (y <= -1 || y >= h) { i += n; continue; } const J = Math.floor(y), b = y - J;
    for (let k = 0; k < n; k++, i++) { const x = ((rect[0] + ((k + 0.5) / n) * rect[2] - p.rect[0]) / p.rect[2]) * w - 0.5; if (x <= -1 || x >= w) continue; const K = Math.floor(x), a = x - K, q = (r: number, s: number) => (r < 0 || s < 0 || r >= w || s >= h ? 0 : cells[s * w + r]); v[i] = ((q(K, J) * (1 - a) + q(K + 1, J) * a) * (1 - b) + (q(K, J + 1) * (1 - a) + q(K + 1, J + 1) * a) * b) / 255; } }
  return { rect, n, v };
};
