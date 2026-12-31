// Finds one marked spot again in pictures far apart, also when it turned, was blurred or was hidden in between. Where the follower in
// point.ts goes from picture to picture and can lose its way, this one compares each look with the mark itself, and then all looks of
// a stretch with each other. It takes much longer for a picture, so it looks about ten times a second and point.ts does the rest.
//
// A small network (LocoTrack, tools/convert_dots.py) gives every cell of a picture a row of numbers that stays alike when the same thing
// is seen again. Another one sees, for every look, how alike the cells around the place and around the mark are, and moves the places
// until they fit together in time. What lies between the two is worked out here.
import { Desk, type Net, readNet } from './net/net.ts';
import { program } from './net/program.ts';
import { type Grid, GRIDS, SHARP, SIDE, type Spots, spotsOf } from './net/spots.ts';
import type { Shot } from './point.ts';

export type Look = Grid[];
/** The 49 cells around the marked spot in each grid. */
export type Mark = { v: Float32Array; ch: number }[];
/** x and y from 0 to 1 of the picture; seen: over a half when it can be seen. */
export interface Place { x: number; y: number; seen: number }

/** The picture as the network wants it: 256 by 256, whatever its shape, each cell the mean of what lies under it, one colour after the other. */
export const squeeze = (s: Shot, out = new Uint8ClampedArray(3 * SIDE * SIDE)): Uint8ClampedArray => {
  const { w, h, d } = s, P = SIDE * SIDE; const parts = (n: number) => Array.from({ length: SIDE }, (_, i) => { const a = (i * n) / SIDE, b = ((i + 1) * n) / SIDE, l: [number, number][] = []; for (let k = Math.floor(a); k < b - 1e-9; k++) l.push([Math.min(n - 1, k), (Math.min(b, k + 1) - Math.max(a, k)) / (b - a)]); return l; }), X = parts(w), row = new Float32Array(w * 3);
  parts(h).forEach((ys, j) => {
    row.fill(0); for (const [y, u] of ys) for (let x = 0, o = y * w * 4, q = 0; x < w; x++, o += 4) { row[q++] += d[o] * u; row[q++] += d[o + 1] * u; row[q++] += d[o + 2] * u; }
    for (let i = 0; i < SIDE; i++) { let r = 0, g = 0, b = 0; for (const [x, u] of X[i]) { r += row[3 * x] * u; g += row[3 * x + 1] * u; b += row[3 * x + 2] * u; } const o = j * SIDE + i; out[o] = r; out[P + o] = g; out[2 * P + o] = b; }
  });
  return out;
};
/** The rows at 49 places one cell apart around x, y (in cells, the first one's middle is at 0.5), mixed from the four cells next to each. Outside the picture there is nothing, or, with `rim`, what lies at its rim. */
const around = ({ side: S, ch, v }: Grid, x: number, y: number, rim: boolean, out: Float32Array) => {
  out.fill(0); const last = S - 1, fx0 = x - 0.5, fy0 = y - 0.5;
  for (let j = -3, k = 0; j <= 3; j++) for (let i = -3; i <= 3; i++, k += ch) {
    let X = fx0 + i, Y = fy0 + j; if (rim) { X = Math.max(0, Math.min(last, X)); Y = Math.max(0, Math.min(last, Y)); } const ix = Math.floor(X), iy = Math.floor(Y), u = X - ix, w = Y - iy;
    for (let q = 0; q < 4; q++) { const a = ix + (q & 1), b = iy + (q >> 1), z = ((q & 1 ? u : 1 - u) * (q >> 1 ? w : 1 - w)) / SHARP; if (z === 0 || a < 0 || b < 0 || a > last || b > last) continue; const o = (b * S + a) * ch; for (let c = 0; c < ch; c++) out[k + c] += v[o + c] * z; }
  }
};
export const markAt = (l: Look, x: number, y: number): Mark => l.map((g) => { const v = new Float32Array(49 * g.ch); around(g, x * g.side, y * g.side, true, v); return { v, ch: g.ch }; });

const MIX = [-0.314209, 0.550293, -0.317139, 0.565918, 0.19751, 0.568848, -0.31958, 0.566406, -0.31958, -0.049377, -0.059418, -0.047089, -0.057312, 0.805176, -0.058838, -0.050201, -0.063232, -0.050201], MIX0 = -0.125222;
const HID = [-17.359377, -3.355469, -17.625, -6.351562, -2.980469, -2.28711, 23.734377, -9.554688, -13.984375, -8.445312, -4.789062, -2.832031], HID0 = [9.806658, 6.77644];
interface State { x: number; y: number; hid: number; off: number } // x, y in 256ths; hid, off: how sure it is hidden, and that the place is wrong, before the curve
/** The first idea from one picture alone: where a cell is most like the marked one. */
export const guess = (l: Look, m: Mark): State => {
  const [far, mid] = l, S = mid.side, n = S * S, like = (g: Grid, q: Mark[0]) => { const { ch, v, side } = g, r = q.v.subarray(24 * ch, 25 * ch), o = new Float32Array(side * side); for (let i = 0, k = 0; i < o.length; i++) { let s = 0; for (let c = 0; c < ch; c++) s += v[k++] * r[c]; o[i] = s / SHARP; } return o; };
  const a = like(far, m[0]), b = like(mid, m[1]), up = new Float32Array(n), F = far.side;
  for (let y = 0; y < S; y++) { const Y = Math.max(0, Math.min(F - 1, (y + 0.5) / 2 - 0.5)), j = Math.floor(Y), w = Y - j, j1 = Math.min(F - 1, j + 1); for (let x = 0; x < S; x++) { const X = Math.max(0, Math.min(F - 1, (x + 0.5) / 2 - 0.5)), i = Math.floor(X), u = X - i, i1 = Math.min(F - 1, i + 1); up[y * S + x] = (a[j * F + i] * (1 - u) + a[j * F + i1] * u) * (1 - w) + (a[j1 * F + i] * (1 - u) + a[j1 * F + i1] * u) * w; } }
  const p = new Float32Array(n); let top = -1e9, at = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = MIX0; for (let j = 0; j < 3; j++) { const Y = y + j - 1; if (Y < 0 || Y >= S) continue; for (let i = 0; i < 3; i++) { const X = x + i - 1; if (X < 0 || X >= S) continue; const o = Y * S + X, k = j * 3 + i; s += up[o] * MIX[k] + b[o] * MIX[9 + k]; } } p[y * S + x] = s; if (s > top) { top = s; at = y * S + x; } }
  const cx = at % S, cy = (at / S) | 0; let sw = 0, sx = 0, sy = 0; for (let y = Math.max(0, cy - 4); y <= Math.min(S - 1, cy + 4); y++) for (let x = Math.max(0, cx - 4); x <= Math.min(S - 1, cx + 4); x++) { if ((x - cx) ** 2 + (y - cy) ** 2 >= 25) continue; const w = Math.exp((p[y * S + x] - top) * 20); sw += w; sx += w * (x + 0.5); sy += w * (y + 0.5); }
  const of = (f: Float32Array) => { let s = 0, hi = -1e9, lo = 1e9; for (const v of f) { s += v; if (v > hi) hi = v; if (v < lo) lo = v; } return [s / f.length, hi, lo]; }, [m0, h0, l0] = of(up), [m1, h1, l1] = of(b), q = [m0, m1, h0, h1, l0, l1], sum = (r: number) => q.reduce((s, v, i) => s + v * HID[r * 6 + i], HID0[r]);
  return { x: (sx / sw) * (SIDE / S), y: (sy / sw) * (SIDE / S), hid: sum(0), off: sum(1) };
};

/** How far apart two looks may be and still count: half of the heads look back, half ahead. */
const apartOf = (T: number) => { const f = new Float32Array(4 * T * T), a = 24 ** -0.5, s = [a, a * a, a, a * a]; for (let h = 0; h < 4; h++) for (let i = 0; i < T; i++) for (let j = 0; j < T; j++) f[(h * T + i) * T + j] = h < 2 ? (j <= i ? (j - i) * s[h] : -1e9) : j >= i ? (i - j) * s[h] : -1e9; return f; };
const curve = (v: number) => 1 / (1 + Math.exp(-v)), ROUNDS = 4;

export class Dots {
  private net: Spots;
  private constructor(net: Spots) { this.net = net; }
  static async create(file: Uint8Array, old = false): Promise<Dots> { const net: Net = readNet(file); return new Dots(spotsOf(await Desk.open(program(old)), net)); }
  /** Looks at a picture, or at one that was pressed small before. */
  see(s: Shot | Uint8ClampedArray): Look { return this.net.see(s instanceof Uint8ClampedArray ? s : squeeze(s)); }
  /** Where the mark is in every look of a stretch. `fixed`: the look that was marked, and where. */
  settle(looks: Look[], first: State[], m: Mark, fixed?: { i: number; x: number; y: number }): Place[] {
    const T = looks.length, s = first.map((q) => ({ ...q })), apart = apartOf(T), at = GRIDS.map(([, ch]) => new Float32Array(T * 49 * ch)), step = this.net.mark(m.map((q) => q.v)); if (fixed) { s[fixed.i].x = fixed.x * SIDE; s[fixed.i].y = fixed.y * SIDE; }
    for (let r = 0; r < ROUNDS; r++) {
      const rest = new Float32Array(T * 86);
      for (let t = 0; t < T; t++) {
        const q = s[t]; GRIDS.forEach(([side, ch], l) => around(looks[t][l], (q.x * side) / SIDE, (q.y * side) / SIDE, false, at[l].subarray(t * 49 * ch, (t + 1) * 49 * ch)));
        const next = s[t + 1], last = s[t - 1], d = [next ? (q.x - next.x) / SIDE : 0, next ? (q.y - next.y) / SIDE : 0, last ? (q.x - last.x) / SIDE : 0, last ? (q.y - last.y) / SIDE : 0], o = t * 86; rest[o] = q.hid; rest[o + 1] = q.off;
        for (let c = 0; c < 4; c++) { rest[o + 2 + c] = d[c]; for (let e = 0; e < 10; e++) { const v = d[c] * 2 ** e; rest[o + 6 + e * 4 + c] = Math.sin(v); rest[o + 46 + e * 4 + c] = Math.cos(v); } }
      }
      const v = step(at, T, rest, apart); s.forEach((q, t) => { q.x += v[t * 4]; q.y += v[t * 4 + 1]; q.hid += v[t * 4 + 2]; q.off += v[t * 4 + 3]; });
    }
    return s.map((q) => ({ x: q.x / SIDE, y: q.y / SIDE, seen: (1 - curve(q.hid)) * (1 - curve(q.off)) }));
  }
}

/** Marks and looks of one shot, taken in one after the other. Only the looks of one stretch are in memory at once. */
export class Trace {
  readonly found = new Map<number, Place[]>(); // by picture: the place of each spot
  private looks: { i: number; l: Look; g: State[]; fixed: number }[] = []; private at = 0; private marks: Mark[] = [];
  /** `long` looks are settled together, `lap` of them once more with the next stretch. */
  private dots: Dots; private spots: Map<number, [number, number][]>; private long: number; private lap: number;
  constructor(dots: Dots, spots: Map<number, [number, number][]>, long = 32, lap = 10) { this.dots = dots; this.spots = spots; this.long = long; this.lap = lap; }
  /** The next picture to look at, in order. Give every picture that is marked. The first mark must be known before anything else: `begin`. */
  begin(l: Look, i: number) { this.at = i; this.marks = this.spots.get(i)!.map(([x, y]) => markAt(l, x, y)); }
  see(s: Shot, i: number) { this.take(this.dots.see(s), i); }
  take(l: Look, i: number) {
    // From a later mark on, that one says what the spot looks like: whoever sets it says that the way there was wrong.
    if (this.spots.has(i) && i !== this.at) { this.settle(true); this.begin(l, i); }
    this.looks.push({ i, l, g: this.marks.map((m) => guess(l, m)), fixed: i === this.at ? 1 : 0 }); if (this.looks.length >= this.long) this.settle(false);
  }
  settle(all = true) {
    const k = this.looks; if (!k.length) return;
    const f = k.findIndex((q) => q.fixed), known = k[0] && this.found.has(k[0].i) ? this.lap >> 1 : 0, out: Place[][] = [];
    for (let j = 0; j < this.marks.length; j++) out.push(this.dots.settle(k.map((q) => q.l), k.map((q) => q.g[j]), this.marks[j], f < 0 ? undefined : { i: f, x: this.spots.get(this.at)![j][0], y: this.spots.get(this.at)![j][1] }));
    k.forEach((q, n) => { if (n >= known) this.found.set(q.i, out.map((o) => o[n])); }); this.looks = all ? [] : k.slice(-this.lap);
  }
  /** Where spot j is thought to be in picture i, between two looks on the straight way from one to the other. */
  where(i: number, j: number): Place | null {
    const e = this.found.get(i)?.[j]; if (e) return e; const [a, b] = this.next(i); if (a < 0 || b < 0) return this.found.get(a < 0 ? b : a)?.[j] ?? null;
    const p = this.found.get(a)![j], q = this.found.get(b)![j], u = (i - a) / (b - a); return { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u, seen: p.seen + (q.seen - p.seen) * u };
  }
  private order: number[] = [];
  private next(i: number): [number, number] { if (this.order.length !== this.found.size) this.order = [...this.found.keys()].sort((a, b) => a - b); let lo = 0, hi = this.order.length; while (lo < hi) { const m = (lo + hi) >> 1; if (this.order[m] < i) lo = m + 1; else hi = m; } return [this.order[lo - 1] ?? -1, this.order[lo] ?? -1]; }
}
