// Finds straight, thin things in a picture: a stick, a pole, a bat, a pen. An outline model loses them easily, since they
// are only a few of its cells wide; but few things in a picture are straight over such a length, so they can be looked for
// as lines. Used to find a long thing again, and to tell where its ends are, also when an arm hides a piece of it.
export interface Pic { w: number; h: number; d: ArrayLike<number> } // four numbers a point
/** A straight thing: its ends, how thick it is, how much of it was seen, its colour, and how that differs from what is beside it. */
export interface Bar { x0: number; y0: number; x1: number; y1: number; thick: number; full: number; score: number; mean: [number, number, number] }

interface Field { w: number; h: number; ridge: Float32Array; way: Float32Array } // at each point: how much it looks like the middle of a thin line, and the line's direction

const blurred = (a: Float32Array, w: number, h: number, s: number): Float32Array => { // three passes of a running mean, about a bell of size s
  let from = a; const r = Math.max(1, Math.round((Math.sqrt(4 * s * s + 1) - 1) / 2)), n = 2 * r + 1;
  for (let pass = 0; pass < 3; pass++) {
    const b = new Float32Array(w * h), c = new Float32Array(w * h);
    for (let y = 0; y < h; y++) { const o = y * w; let m = from[o] * (r + 1); for (let i = 0; i < r; i++) m += from[o + Math.min(w - 1, i)]; for (let x = 0; x < w; x++) { m += from[o + Math.min(w - 1, x + r)] - (x ? from[o + Math.max(0, x - r - 1)] : 0); b[o + x] = m / n; if (!x) m -= 0; } }
    for (let x = 0; x < w; x++) { let m = b[x] * (r + 1); for (let i = 0; i < r; i++) m += b[Math.min(h - 1, i) * w + x]; for (let y = 0; y < h; y++) { m += b[Math.min(h - 1, y + r) * w + x] - (y ? b[Math.max(0, y - r - 1) * w + x] : 0); c[y * w + x] = m / n; } }
    from = c;
  }
  return from;
};

/** Thin lines about `thick` points wide, light on dark or dark on light, in any of the three colour directions. */
export const field = (p: Pic, thick: number): Field => {
  const { w, h, d } = p, n = w * h, ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; ch[0][i] = 0.3 * r + 0.59 * g + 0.11 * b; ch[1][i] = (r - g) * 0.7; ch[2][i] = ((r + g) / 2 - b) * 0.5; }
  const ridge = new Float32Array(n), way = new Float32Array(n), s = Math.max(0.8, thick / 2.4), e = Math.max(1, Math.round(s));
  for (const c of ch) {
    const a = blurred(c, w, h, s);
    const m0 = Math.ceil(s * 2) + 2; for (let y = m0; y < h - m0; y++) for (let x = m0; x < w - m0; x++) {
      const i = y * w + x, m = 2 * a[i], xx = a[i - e] + a[i + e] - m, yy = a[i - e * w] + a[i + e * w] - m, xy = (a[i + e * w + e] + a[i - e * w - e] - a[i + e * w - e] - a[i - e * w + e]) / 4, q = Math.hypot((xx - yy) / 2, xy), u = (xx + yy) / 2, big = Math.abs(u + q) > Math.abs(u - q) ? u + q : u - q, small = u + q + (u - q) - big, r = Math.abs(big) - 1.5 * Math.abs(small);
      if (r > ridge[i]) { ridge[i] = r; way[i] = Math.atan2(2 * xy, xx - yy) / 2 + (big > u ? 0 : Math.PI / 2); } // the direction across the line
    }
  }
  return { w, h, ridge, way };
};

const TURNS = 180;
/** The best straight lines of a picture. `like`: how it looked before, when that is known. */
export const bars = (p: Pic, o: { thick: number; long: number; most?: number }): Bar[] => {
  const f = field(p, o.thick), { w, h, ridge, way } = f, half = Math.hypot(w, h) / 2, step = Math.max(1, o.thick / 3), wide = Math.ceil((2 * half) / step) + 3, votes = new Float32Array(TURNS * wide), cs = Array.from({ length: TURNS }, (_, i) => Math.cos((i * Math.PI) / TURNS)), sn = Array.from({ length: TURNS }, (_, i) => Math.sin((i * Math.PI) / TURNS));
  const some: number[] = []; for (let i = 7; i < ridge.length; i += 61) some.push(ridge[i]); some.sort((a, b) => a - b); const floor = Math.max(3, some[(some.length * 0.6) | 0]), top = Math.max(floor * 1.5, some[(some.length * 0.9) | 0]);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, r = ridge[i]; if (r < floor) continue; const a = way[i], dx = Math.round(Math.cos(a)), dy = Math.round(Math.sin(a)), n0 = ridge[i + dy * w + dx], n1 = ridge[i - dy * w - dx]; if (n0 > r || n1 > r || !n0 && !n1) continue; if (!way[i + 1] || !way[i - 1] || !way[i + w] || !way[i - w]) continue;
    const v = Math.min(1, r / top), t0 = Math.round((a * TURNS) / Math.PI);
    for (let k = -4; k <= 4; k++) { const t = ((t0 + k) % TURNS + TURNS) % TURNS, q = ((x - w / 2) * cs[t] + (y - h / 2) * sn[t] + half) / step + 1, j = Math.floor(q), u = q - j, z = v * (1 - Math.abs(k) / 6); votes[t * wide + j] += z * (1 - u); votes[t * wide + j + 1] += z * u; }
  }
  const out: Bar[] = [], used = new Uint8Array(votes.length);
  for (let n = 0; n < (o.most ?? 24) * 2 && out.length < (o.most ?? 24); n++) {
    let best = 0, at = -1; for (let i = 0; i < votes.length; i++) if (!used[i] && votes[i] > best) { best = votes[i]; at = i; } if (at < 0 || best < o.long * 0.15) break;
    const t = (at / wide) | 0, j = at % wide; for (let a = -5; a <= 5; a++) for (let b = -4; b <= 4; b++) { let q = t + a, r = j; if (q < 0 || q >= TURNS) { q = (q + TURNS) % TURNS; r = wide - 1 - j; } r += b; if (r >= 0 && r < wide) used[q * wide + r] = 1; }
    const c = cs[t], s = sn[t], rho = (j - 1) * step - half, b = trace(p, f, w / 2 + rho * c, h / 2 + rho * s, -s, c, o, floor); if (b) out.push(b);
  }
  return out.sort((a, b) => b.score - a.score);
};

/** How far the middle is from both sides in colour, both in the same direction: a line, and not the edge between two things. */
const apart = (p: Pic, x: number, y: number, ux: number, uy: number, thick: number): number => {
  const { w, h, d } = p, r = thick * 0.95 + 1, at = (k: number, c: number) => { const X = Math.min(w - 1, Math.max(0, Math.round(x + ux * k))), Y = Math.min(h - 1, Math.max(0, Math.round(y + uy * k))); return d[(Y * w + X) * 4 + c]; };
  let ab = 0, aa = 0, bb = 0; for (let c = 0; c < 3; c++) { const m = (at(0, c) * 2 + at(-1, c) + at(1, c)) / 4, a = m - (at(r, c) + at(r + 1.5, c)) / 2, b = m - (at(-r, c) + at(-r - 1.5, c)) / 2; ab += a * b; aa += a * a; bb += b * b; }
  return ab > 0.3 * Math.sqrt(aa * bb) ? Math.sqrt(Math.min(aa, bb)) : 0;
};

/** Along a line: where the thing begins and ends. A gap is bridged when it goes on after it. */
export const trace = (p: Pic, f: Field, x: number, y: number, ux: number, uy: number, o: { thick: number; long: number; whole?: number }, floor: number): Bar | null => {
  const { w, h, ridge, way } = f, far = Math.ceil(Math.hypot(w, h)), hit: number[] = [], off: number[] = []; const across = Math.atan2(-ux, uy);
  for (let k = -far; k <= far; k++) {
    const a = x + ux * k, b = y + uy * k; let best = 0, bo = 0; if (a < 2 || b < 2 || a > w - 3 || b > h - 3) { hit.push(-1); off.push(0); continue; }
    for (let q = -2; q <= 2; q++) { const e = q * Math.max(1, o.thick / 4), X = Math.round(a - uy * e), Y = Math.round(b + ux * e); if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const i = Y * w + X; let d = Math.abs(way[i] - across) % Math.PI; if (d > Math.PI / 2) d = Math.PI - d; const v = d < 0.35 ? ridge[i] * (1 - d) : 0; if (v > best) { best = v; bo = e; } }
    hit.push(best > floor && apart(p, a - uy * bo, b + ux * bo, -uy, ux, o.thick) > 8 ? 1 : 0); off.push(bo);
  }
  // The stretch with the most of it seen: every point seen counts for it, every one not seen a little less against it.
  let sum = 0, begin = 0, top = 0, from = 0, to = -1; for (let i = 0; i < hit.length; i++) { if (hit[i] < 0) { sum = 0; begin = i + 1; continue; } sum += hit[i] ? 1 : -1.1; if (sum <= 0) { sum = 0; begin = i + 1; } else if (sum > top) { top = sum; from = begin; to = i; } }
  if (to - from < o.long * 0.3) return null;
  let sx = 0, sy = 0, sk = 0, skk = 0, n = 0; for (let i = from; i <= to; i++) if (hit[i] > 0) { const k = i - far; n++; sk += k; skk += k * k; sx += off[i]; sy += off[i] * k; } // a straight line through the places where it was seen
  const m = (n * sy - sk * sx) / Math.max(1e-6, n * skk - sk * sk), q = (sx - m * sk) / n, end = (i: number): [number, number] => { const k = i - far, e = q + m * k; return [x + ux * k - uy * e, y + uy * k + ux * e]; }, mean: [number, number, number] = [0, 0, 0];
  let c = 0; for (let i = from; i <= to; i += 2) if (hit[i] > 0) { const [a, b] = end(i), z = (Math.round(b) * w + Math.round(a)) * 4; if (a < 0 || b < 0 || a >= w || b >= h) continue; mean[0] += p.d[z]; mean[1] += p.d[z + 1]; mean[2] += p.d[z + 2]; c++; } for (let i = 0; i < 3; i++) mean[i] /= Math.max(1, c);
  let [x0, y0] = end(from), [x1, y1] = end(to);
  if (!o.whole) return { x0, y0, x1, y1, thick: o.thick, full: n / (to - from + 1), score: top, mean };
  // A real stick bends a little. From both ends on it is followed point by point, as long as it goes on in the same colour.
  const grow = (i0: number, dir: number): [number, number] => {
    const back = Math.round(Math.min(40, (to - from) * 0.3)); let e = q + m * (i0 - dir * back - far), last: [number, number] = end(i0), miss = 0, drift = m * dir; // from a little way back, where the straight line still lies on it
    for (let i = i0 - dir * back, n = -back; miss < 9 && n < 140; i += dir, n++) {
      e += drift; const k = i - far; let best = 0, be = 0; for (const g of [0, -0.8, 0.8, -1.6, 1.6, -2.4, 2.4]) { const a = x + ux * k - uy * (e + g), b = y + uy * k + ux * (e + g), X = Math.round(a), Y = Math.round(b); if (X < 2 || Y < 2 || X > w - 3 || Y > h - 3) return last; const j = Y * w + X; let d = Math.abs(way[j] - across) % Math.PI; if (d > Math.PI / 2) d = Math.PI - d; const v = d < 0.45 ? ridge[j] * (1 - Math.abs(g) * 0.15) : 0; if (v > best) { best = v; be = g; } }
      const a = x + ux * k - uy * (e + be), b = y + uy * k + ux * (e + be), z = (Math.round(b) * w + Math.round(a)) * 4, like = Math.hypot(p.d[z] - mean[0], p.d[z + 1] - mean[1], p.d[z + 2] - mean[2]);
      if (best > floor && like < o.whole! && apart(p, a, b, -uy, ux, o.thick) > 7) { e += be * 0.5; drift = Math.max(-0.3, Math.min(0.3, drift + be * 0.03)); miss = Math.max(0, miss - 1); if (!miss && n > 0) last = [a, b]; } else miss++;
    }
    return last;
  };
  [x0, y0] = grow(from, -1); [x1, y1] = grow(to, 1);
  return { x0, y0, x1, y1, thick: o.thick, full: n / (to - from + 1), score: top, mean };
};

/** The same thing in a picture where it must be near `g`: looked for only there, and with less asked of it. */
export const snap = (p: Pic, g: Bar, thick: number, room: number, whole = 80): Bar | null => {
  const L = size(g), ux = (g.x1 - g.x0) / L, uy = (g.y1 - g.y0) / L, e = whole ? Math.min(130, L * 0.5) : 20, xs = [g.x0 - ux * e, g.x1 + ux * e], ys = [g.y0 - uy * e, g.y1 + uy * e], z = room + thick * 3 + 8, X = Math.max(0, Math.floor(Math.min(...xs) - z)), Y = Math.max(0, Math.floor(Math.min(...ys) - z)), W = Math.min(p.w, Math.ceil(Math.max(...xs) + z)) - X, H = Math.min(p.h, Math.ceil(Math.max(...ys) + z)) - Y; if (W < 20 || H < 20) return null;
  const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let i = 0, a = ((y + Y) * p.w + X) * 4, b = y * W * 4; i < W * 4; i++) d[b + i] = p.d[a + i];
  const c: Pic = { w: W, h: H, d }, f = field(c, thick), cx = (g.x0 + g.x1) / 2 - X, cy = (g.y0 + g.y1) / 2 - Y; let best: Bar | null = null, value = 0;
  const look = (a0: number, o0: number, da: number, no: number, step: number, whole: number) => { let at: [number, number] = [a0, o0]; for (let a = -da; a <= da; a++) for (let o = -no; o <= no; o++) { const turn = a0 + a * step * 0.012, off = o0 + o * step * 1.5, c0 = Math.cos(turn), s0 = Math.sin(turn), vx = ux * c0 - uy * s0, vy = ux * s0 + uy * c0, b = trace(c, f, cx - uy * off, cy + ux * off, vx, vy, { thick, long: L * 0.5, ...(whole ? { whole } : {}) }, 3), v = b ? b.score * (1 - 0.25 * Math.min(1, Math.abs(off) / Math.max(1, room))) : 0; if (b && v > value) { value = v; best = b; at = [turn, off]; } } return at; };
  const n = Math.ceil(room / 3), [a, o] = look(0, 0, 4, n, 2, 0); value = 0; if (!best) return null; look(a, o, 1, 1, 1, whole); const b = best as Bar;
  return { ...b, x0: b.x0 + X, y0: b.y0 + Y, x1: b.x1 + X, y1: b.y1 + Y };
};

/** Lines found at several thicknesses, each only once: the one that was seen best. */
export const once = (l: Bar[]): Bar[] => { const out: Bar[] = []; for (const b of [...l].sort((p, q) => q.score - p.score)) if (!out.some((a) => { const q = apartBy(a, b); return q.side < 7 && q.turn < 0.08 && q.along < size(a) * 0.5 + size(b) * 0.2; })) out.push(b); return out; };

/** One picture's lines, and which picture it is. `grip`: how well each lies in a hand of the person who holds it, 0 to 1. */
export interface Look { i: number; bars: Bar[]; grip?: number[] }
const mid = (b: Bar): [number, number] => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], size = (b: Bar) => Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
const apartBy = (a: Bar, b: Bar): { side: number; turn: number; along: number } => { // how far b is from a: to the side, in direction, and along itself
  const l = Math.max(1, size(a)), ux = (a.x1 - a.x0) / l, uy = (a.y1 - a.y0) / l, s = (x: number, y: number) => (y - a.y0) * ux - (x - a.x0) * uy, m = mid(b), n = mid(a); let t = Math.abs(Math.atan2(b.y1 - b.y0, b.x1 - b.x0) - Math.atan2(uy, ux)) % Math.PI; if (t > Math.PI / 2) t = Math.PI - t;
  return { side: Math.min(Math.abs(s(m[0], m[1])), (Math.abs(s(b.x0, b.y0)) + Math.abs(s(b.x1, b.y1))) / 2), turn: t, along: Math.abs((m[0] - n[0]) * ux + (m[1] - n[1]) * uy) };
};
/**
 * The way of one straight thing through a run of looks: of all the lines that were seen, those that belong together best.
 * `looks` begin with the picture where it was marked. A look where it is not to be seen gets null.
 */
// gone: what a look without it costs. grip: a prize for lying in the hand; and what was gone for a while comes back in the hand, wherever that is by now. leave: going and coming back. move, tone: how much a jump to another place or another colour weighs. best: a prize for the best line of a picture.
export const wayOf = (first: Bar, looks: Look[], w: number, pace = 1 / 30, o = { gone: 0.6, leave: 0.8, move: 1.6, colour: 0, want: 0.65, best: 0.33, norm: 1.5, tone: 0.009, cap: 3, grip: 0.45 }): (Bar | null)[] => {
  // How well the best line of a picture is seen in general: what is a good line here depends on the light, the ground and how much an arm hides.
  const tops = looks.slice(1).map((l) => Math.max(0, ...l.bars.map((b) => b.score))).sort((a, b) => a - b), L = o.norm ? (tops[(tops.length * 0.5) | 0] || size(first)) * o.norm : size(first), much = (b: Bar, top: number) => 1 - Math.min(1.3, b.score / (L * o.want)) - o.best * Math.min(1, b.score / top) ** 2 + Math.min(0.5, Math.hypot(...b.mean.map((c, i) => c - first.mean[i])) * o.colour);
  // For each look: the cost of being on each of its lines, or gone; gone remembers where it was last.
  let at: { b: Bar | null; last: Bar; ago: number; cost: number; from: number }[] = [{ b: first, last: first, ago: 0, cost: 0, from: -1 }]; const all = [at];
  for (let n = 1; n < looks.length; n++) {
    const dt = Math.abs(looks[n].i - looks[n - 1].i) * pace * 10, now: typeof at = [], top = Math.max(1, ...looks[n].bars.map((b) => b.score));
    for (const [m, b] of looks[n].bars.entries()) { const g = looks[n].grip?.[m] ?? 0; let best = Infinity, from = -1; for (const [j, a] of at.entries()) { const q = apartBy(a.last, b), k = (1 + a.ago) * (1 + g * Math.min(4, a.ago * 0.5)), free = w * 0.012 * dt * Math.sqrt(k), c = a.cost + (a.b ? 0 : o.leave) + o.move * Math.min(o.cap, Math.max(0, q.side - free) / (w * 0.09 * Math.sqrt(k)) + Math.max(0, q.turn - 0.03) / (0.3 * Math.sqrt(k)) + Math.max(0, q.along - w * 0.05) / (w * 0.5 * Math.sqrt(k))) + (o.tone ? Math.min(0.5, Math.hypot(b.mean[0] - a.last.mean[0], b.mean[1] - a.last.mean[1], b.mean[2] - a.last.mean[2]) * o.tone) / Math.sqrt(k) : 0); if (c < best) { best = c; from = j; } } now.push({ b, last: b, ago: 0, cost: best + much(b, top) - g * o.grip, from }); }
    // Gone, after each place where it may have been: the three cheapest are enough.
    for (const [j, a] of [...at.entries()].sort((p, q) => p[1].cost - q[1].cost).slice(0, 6)) now.push({ b: null, last: a.last, ago: a.ago + dt, cost: a.cost + o.gone + (a.b ? o.leave : 0), from: j });
    all.push(now); at = now;
  }
  const out: (Bar | null)[] = new Array(looks.length).fill(null); let k = at.reduce((b, a, i) => (a.cost < at[b].cost ? i : b), 0); for (let n = looks.length - 1; n >= 0; n--) { out[n] = all[n][k].b; k = all[n][k].from; }
  return out;
};

/** What lies along a bar near one of its ends, cell by cell from inside it to well beyond: how much each cell looks like a piece of it (0 to 1), and how far beside the straight line. */
export interface Strip { x: number; y: number; ux: number; uy: number; is: Float32Array; side: Float32Array }
export const CELL = 2, IN = 35, OUT = 65; // points a cell, and cells inside and beyond the end
export const strip = (p: Pic, b: Bar, last: boolean): Strip => {
  const L = Math.max(1, size(b)), s = last ? 1 : -1, x = last ? b.x1 : b.x0, y = last ? b.y1 : b.y0, ux = ((b.x1 - b.x0) / L) * s, uy = ((b.y1 - b.y0) / L) * s, t = Math.max(4, b.thick), z = 24, n = IN + OUT + 1, is = new Float32Array(n), side = new Float32Array(n), out: Strip = { x, y, ux, uy, is, side };
  const xs = [x - ux * (IN * CELL + 5), x + ux * (OUT * CELL + 5)], ys = [y - uy * (IN * CELL + 5), y + uy * (OUT * CELL + 5)], X = Math.max(0, Math.floor(Math.min(...xs) - z)), Y = Math.max(0, Math.floor(Math.min(...ys) - z)), W = Math.min(p.w, Math.ceil(Math.max(...xs) + z)) - X, H = Math.min(p.h, Math.ceil(Math.max(...ys) + z)) - Y; if (W < 20 || H < 20) return out;
  const d = new Uint8ClampedArray(W * H * 4); for (let j = 0; j < H; j++) for (let i = 0, a = ((j + Y) * p.w + X) * 4, c = j * W * 4; i < W * 4; i++) d[c + i] = p.d[a + i];
  const c: Pic = { w: W, h: H, d }, f = field(c, t), across = Math.atan2(-ux, uy), like = new Float32Array(n), own: number[] = [];
  for (let i = 0; i < n; i++) {
    const k = (i - IN) * CELL, room = 3 + Math.max(0, k) * 0.07; let v = 0, o = 0, at = 0; if (k < -L * 0.6) continue; // a real one bends: the further on, the more to the side
    for (let g = -room; g <= room; g++) { const a = Math.round(x - X + ux * k - uy * g), e = Math.round(y - Y + uy * k + ux * g); if (a < 2 || e < 2 || a > W - 3 || e > H - 3) continue; const j = e * W + a; let q = Math.abs(f.way[j] - across) % Math.PI; if (q > Math.PI / 2) q = Math.PI - q; const r = q < 0.45 ? f.ridge[j] * (1 - (Math.abs(g) / room) * 0.3) : 0; if (r > v) { v = r; o = g; at = j * 4; } }
    if (!v) continue; const far = apart(c, x - X + ux * k - uy * o, y - Y + uy * k + ux * o, -uy, ux, t); side[i] = o; is[i] = Math.min(1, far / 30) * Math.min(1, v / 8); like[i] = Math.hypot(d[at] - b.mean[0], d[at + 1] - b.mean[1], d[at + 2] - b.mean[2]); if (i <= IN && far > 8) own.push(like[i]);
  }
  // Its colour changes along it, with sun and shade. How much, its own inner part tells.
  own.sort((p, q) => p - q); const m = Math.max(60, (own[own.length >> 1] ?? 0) * 1.3); for (let i = 0; i < n; i++) is[i] *= Math.max(0, Math.min(1, (2 * m - like[i]) / m)); return out;
};

/**
 * The same stretch as a strip, for an end that no hand is near, where the ground is full of short thin things. The picture is
 * laid straight along the bar and softened along it, so a blade of grass fades and what goes on in this direction stays; then
 * the one smooth way along it that differs most from both sides is taken. `is`: that difference, -1 outside the picture.
 * `tone`: its colour, three numbers a cell.
 */
export interface Lane extends Strip { tone: Float32Array }
export const DEEP = 75; // cells of it inside the end
export const lane = (p: Pic, b: Bar, last: boolean): Lane => {
  const L = Math.max(1, size(b)), s = last ? 1 : -1, x = last ? b.x1 : b.x0, y = last ? b.y1 : b.y0, ux = ((b.x1 - b.x0) / L) * s, uy = ((b.y1 - b.y0) / L) * s, N = DEEP + OUT + 1, K = 12, J = 2 * K + 1, G = K + 14, M = 2 * G + 1, { w, h, d } = p, flat = new Float32Array(N * M * 3), off = new Uint8Array(N);
  for (let n = 0; n < N; n++) {
    const k = (n - DEEP) * CELL, cx = x + ux * k, cy = y + uy * k; if (k < -L * 0.85 || cx < 2 || cy < 2 || cx > w - 3 || cy > h - 3) { off[n] = 1; continue; }
    for (let g = -G; g <= G; g++) { const X = Math.min(w - 1.01, Math.max(0, cx - uy * g)), Y = Math.min(h - 1.01, Math.max(0, cy + ux * g)), i = X | 0, j = Y | 0, a = X - i, e = Y - j, q = (j * w + i) * 4, r = q + w * 4, m = (n * M + g + G) * 3; for (let c = 0; c < 3; c++) flat[m + c] = (d[q + c] * (1 - a) + d[q + 4 + c] * a) * (1 - e) + (d[r + c] * (1 - a) + d[r + 4 + c] * a) * e; }
  }
  const sums = new Float32Array(N * (M + 1) * 3), one = new Float32Array(M * 3); // softened over seven cells, and added up across, so that any stretch of a row is a difference of two numbers
  for (let n = 0; n < N; n++) { one.fill(0); let c = 0; for (let j = Math.max(0, n - 3); j <= Math.min(N - 1, n + 3); j++) if (!off[j]) { c++; for (let m = 0, a = j * M * 3; m < M * 3; m++) one[m] += flat[a + m]; } if (c) for (let g = 0, a = n * (M + 1) * 3; g < M * 3; g++) sums[a + g + 3] = sums[a + g] + one[g] / c; }
  const mean = (n: number, a: number, z: number, c: number) => (sums[(n * (M + 1) + z + 1) * 3 + c] - sums[(n * (M + 1) + a) * 3 + c]) / (z - a + 1);
  let best: Lane | null = null, top = -1;
  for (const t of [4, 7, 10]) { // how wide it is here: it comes nearer and goes away
    const half = Math.max(1, Math.round(t * 0.25)), r = Math.round(t * 0.8 + 1.5), diff = new Float32Array(N * J), from = new Uint8Array(N * J), out: Lane = { x, y, ux, uy, is: new Float32Array(N), side: new Float32Array(N), tone: new Float32Array(N * 3) };
    for (let n = 0; n < N; n++) if (!off[n]) for (let g = 0; g < J; g++) { const q = g - K + G; let ab = 0, aa = 0, bb = 0; for (let c = 0; c < 3; c++) { const m = mean(n, q - half, q + half, c), a = m - mean(n, q + r, q + r + 2, c), e = m - mean(n, q - r - 2, q - r, c); ab += a * e; aa += a * a; bb += e * e; } const u = Math.sqrt(aa * bb); diff[n * J + g] = ab > 0.3 * u ? Math.sqrt(Math.min(aa, bb)) * Math.min(1, (ab / u) * 1.3) : 0; }
    let sum = Array.from({ length: J }, (_, g) => -Math.abs(g - K) * 0.3);
    for (let n = 0; n < N; n++) { const far = 3 + Math.max(0, (n - DEEP) * CELL) * 0.07, now: number[] = []; for (let g = 0; g < J; g++) { let v = -Infinity; for (let m = Math.max(0, g - 1); m <= Math.min(J - 1, g + 1); m++) { const c = sum[m] - (m === g ? 0 : 0.35); if (c > v) { v = c; from[n * J + g] = m; } } now.push(v + Math.min(1, diff[n * J + g] / 30) - (Math.abs(g - K) > far ? 0.5 : 0)); } sum = now; }
    let g = sum.indexOf(Math.max(...sum)), v = 0; for (let n = N - 1; n >= 0; n--) { out.side[n] = g - K; out.is[n] = off[n] ? -1 : diff[n * J + g]; for (let c = 0; c < 3; c++) out.tone[3 * n + c] = mean(n, g - K + G - half, g - K + G + half, c); g = from[n * J + g]; }
    for (let n = DEEP - 60; n < DEEP - 3; n++) v += Math.min(60, Math.max(0, out.is[n])); if (v > top * 1.05) { top = v; best = out; }
  }
  return best!;
};
