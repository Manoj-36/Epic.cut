// Follows something long and thin, such as a stick, through a run of pictures: first the straight lines of a few pictures a
// second, then the one way through them that belongs together, then its exact place and its ends in every picture. Since
// the whole run is known before anything is decided, a moment behind a leg or against dark ground is not the end of it.
import type { Spot } from '../../core/follow.ts';
import type { Box } from './lib/track-common.js';
import { type Bar, CELL, DEEP, IN, type Lane, type Look, OUT, type Pic, type Strip, bars, lane, once, snap, strip, wayOf } from './bar.ts';

const len = (b: Bar) => Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
/** With its beginning where `a` has its beginning. */
const along = (a: Bar, b: Bar): Bar => ((b.x1 - b.x0) * (a.x1 - a.x0) + (b.y1 - b.y0) * (a.y1 - a.y0) < 0 ? { ...b, x0: b.x1, y0: b.y1, x1: b.x0, y1: b.y0 } : b);
export const between = (a: Bar, b: Bar, u: number): Bar => { const m = (p: number, q: number) => p + (q - p) * u; return { ...a, x0: m(a.x0, b.x0), y0: m(a.y0, b.y0), x1: m(a.x1, b.x1), y1: m(a.y1, b.y1) }; };

/** The straight thing under a mark: `a` and `b` are the ends its outline has. Null when no line is there, or a short or thick one. */
export const stickAt = (p: Pic, a: [number, number], b: [number, number]): Bar | null => {
  const g: Bar = { x0: a[0], y0: a[1], x1: b[0], y1: b[1], thick: 5, full: 1, score: 0, mean: [0, 0, 0] }; if (len(g) < p.w * 0.12) return null; let best: Bar | null = null;
  for (const t of [3, 4, 6, 8]) { const q = snap(p, g, t, 8); if (q && (!best || q.score > best.score * 1.05)) best = q; }
  return best && best.score > len(g) * 0.4 && len(best) > len(g) * 0.6 ? along(g, best) : null;
};

/**
 * A tap on the end of something long and thin: that thing, and which end it was. A hand may cover a stretch before the end;
 * then a piece of it has to show again right before the tap. Null when the tap lies on anything else.
 */
export const tipAt = (p: Pic, x: number, y: number): { bar: Bar; last: boolean } | null => {
  const long = Math.max(40, p.w * 0.12); let best: { bar: Bar; last: boolean } | null = null, top = 0;
  const all = once([4, 6].flatMap((thick) => bars(p, { thick, long, most: 40 }))), much = Math.max(long * 0.6, ...all.map((b) => b.score * 0.4)); // speckled ground is full of short lines
  for (const b of all) {
    const q = snap(p, b, b.thick, 4) ?? b, L = len(q); if (L < long || q.score < Math.max(much, L * 0.5)) continue;
    for (const last of [false, true]) {
      const s = last ? 1 : -1, ex = last ? q.x1 : q.x0, ey = last ? q.y1 : q.y0, ux = ((q.x1 - q.x0) / L) * s, uy = ((q.y1 - q.y0) / L) * s, k = (x - ex) * ux + (y - ey) * uy, side = Math.abs((y - ey) * ux - (x - ex) * uy);
      if (k < -Math.min(36, Math.max(12, L * 0.13)) || k > OUT * CELL * 0.85 || side > (L > p.w * 0.25 ? 14 + Math.max(0, k) * 0.12 : 6 + Math.max(0, k) * 0.07)) continue; // a finger is some ten points off; an arm is straight too, but shorter: there less is let pass
      const c = strip(p, q, last).is, at = IN + Math.round(k / CELL), some = (m: number, n: number) => c.slice(m, n).reduce((a, v) => a + v, 0) / (n - m);
      if (side > 14 + Math.max(0, k) * 0.07 || (k > 12 && some(at - 7, at) < 0.35)) { // not plain to see up to the tap: then one smooth, clear way has to lead there
        const e = lane(p, q, last), z = DEEP + Math.round(k / CELL), clear = (m: number, n: number) => e.is.slice(m, n).filter((v) => v > 14).length / (n - m), off = (y - ey) * ux - (x - ex) * uy; if (Math.abs(off - e.side[z]) > 13 || clear(DEEP - 20, z - 2) < 0.75 || clear(z - 12, z - 2) < 0.6) continue;
      }
      if (some(at + 6, at + 18) > 0.75) continue; // it goes on there: not its end
      const v = q.score * (1 - side / 40) * (1 - Math.abs(k) / 200); if (v > top) { top = v; best = { bar: q, last }; }
    }
  }
  return best;
};

/** Every line of a picture that may be it. */
export const look = (p: Pic, first: Bar, i: number): Look => { const long = Math.max(40, len(first) * 0.45), t = first.thick; return { i, bars: once([...bars(p, { thick: t < 7 ? 4 : t * 0.7, long }), ...bars(p, { thick: t < 7 ? 6 : t, long })]) }; };

/** The way from the marked picture to the end of `looks`, as its place in each picture from the first look to the last: a function that says about where, and how unsure that is. */
export const guide = (first: Bar, looks: Look[], w: number, pace: number, o?: Parameters<typeof wayOf>[4]): ((i: number) => { at: Bar; room: number } | null) => {
  const l = wayOf(first, looks, w, pace, o); let was = first; const way = looks.map((q, n) => ({ i: q.i, b: l[n] && (was = along(was, l[n]!)) })).filter((q): q is { i: number; b: Bar } => !!q.b);
  return (i) => {
    let a: (typeof way)[0] | null = null, z: (typeof way)[0] | null = null; for (const q of way) { if (q.i === i) return { at: q.b, room: 6 }; if (q.i < i ? !a || q.i > a.i : false) a = q; if (q.i > i ? !z || q.i < z.i : false) z = q; }
    if (!a || !z) return null; const gap = (z.i - a.i) * pace; if (gap > 1.2) return null; return { at: between(a.b, z.b, (i - a.i) / (z.i - a.i)), room: 6 + Math.min(14, gap * 20) };
  };
};

const LEAST = 0.25; // where it was not seen for a quarter of a second, any short line would do: so much of it has to show there
/** Its exact place in one picture. A thin thing is looked for in the same two widths wherever it was marked: marked close to the camera it seems wider than it is for most of the clip. */
export const place = (p: Pic, g: { at: Bar; room: number }, thick: number): Bar | null => { let best: Bar | null = null; for (const t of thick < 7 ? [3, 4] : [thick * 0.7, thick]) { const q = snap(p, g.at, t, g.room); if (q && (!best || q.score > best.score)) best = q; } return best && (g.room < 11 || best.score > len(g.at) * LEAST) ? along(g.at, best) : null; };

/** How far two colours are apart when light and shade are left out: a stick in the shade is dark, but does not turn blue as a sleeve is. */
const tint = (a: number[], b: number[]) => { const p = a[0] + a[1] + a[2] + 30, q = b[0] + b[1] + b[2] + 30; return Math.hypot(a[0] / p - b[0] / q, a[1] / p - b[1] / q, a[2] / p - b[2] / q); };
const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1]; };
/** Grass and shade cut a piece off an end for a picture or two, or a shadow turns the line. Each end keeps to what the pictures around it say: along the thing always, to the side only when it is far off. The first picture is the one that was marked: it stays as it is. */
export const calm = (l: (Bar | null)[], r: number): (Bar | null)[] => l.map((b, i) => {
  if (!b) return b; const L = len(b), ux = (b.x1 - b.x0) / L, uy = (b.y1 - b.y0) / L, near: Bar[] = [], m = Math.min(r, i); near.push(b); for (let k = 1; k <= m; k++) { const p = l[i - k], q = l[i + k]; if (p && q) near.push(along(b, p), along(b, q)); } if (near.length < 3) return b; // the same number before and after: at the rim of a stretch, one side alone would pull a moving thing along
  const end = (x: number, y: number, at: (q: Bar) => [number, number]): [number, number] => { const k = median(near.map((q) => (at(q)[0] - x) * ux + (at(q)[1] - y) * uy)), s = median(near.map((q) => (at(q)[1] - y) * ux - (at(q)[0] - x) * uy)), g = Math.abs(s) > 6 ? s : 0; return [x + ux * k - uy * g, y + uy * k + ux * g]; };
  const [x0, y0] = end(b.x0, b.y0, (q) => [q.x0, q.y0]), [x1, y1] = end(b.x1, b.y1, (q) => [q.x1, q.y1]); return { ...b, x0, y0, x1, y1 };
});

/** A hand that holds it, measured along a strip from the end that was found: how far on, and how large the person is. */
export interface Hold { k: number; size: number; arm?: number } // arm: 1 when the forearm goes on along the strip, -1 when it comes from the other side
export interface Hand { x: number; y: number; size: number; way?: number } // way: towards the elbow
/** How far a hand is from a bar, 1 when it is just too far to hold it. */
export const handAt = (b: Bar, h: Hand): number => { const L = Math.max(1, len(b)), ux = (b.x1 - b.x0) / L, uy = (b.y1 - b.y0) / L, k = (h.x - b.x0) * ux + (h.y - b.y0) * uy, past = Math.max(0, -k, k - L), off = Math.abs((h.y - b.y0) * ux - (h.x - b.x0) * uy); return Math.max(off / (h.size * 0.18), past / (h.size * 0.5)); };
/** Which end the hand is at: 0 or 1. Null when it is not held most of the time, or in the middle. */
export const heldBy = (l: { b: Bar; h: Hand[] }[]): 0 | 1 | null => {
  let n = 0; const at = [0, 0]; for (const { b, h } of l) { const q = h.filter((x) => handAt(b, x) < 1).sort((p, r) => handAt(b, p) - handAt(b, r))[0]; if (!q) continue; n++; const u = ((q.x - b.x0) * (b.x1 - b.x0) + (q.y - b.y0) * (b.y1 - b.y0)) / len(b) ** 2; if (u < 0.35) at[0]++; if (u > 0.65) at[1]++; }
  return n < l.length * 0.2 || Math.max(...at) < n * 0.6 ? null : at[0] > at[1] ? 0 : 1;
};
/** How well each line of a look lies in a hand: 1 in it, 0 too far for that. */
export const gripped = (l: Look, h: Hand[]): Look => (h.length ? { ...l, grip: l.bars.map((b) => Math.max(0, Math.min(1, 1.5 - Math.min(...h.map((x) => handAt(b, x)))))) } : l);
/** Short pieces of a line that run down from a hand: grass or a leg often leaves no more of it than that, too little to be told from the ground without the hand. */
export const pieces = (p: Pic, hands: Hand[]): { b: Bar; h: Hand }[] => hands.flatMap((h) => {
  const r = h.size, X = Math.max(0, Math.round(h.x - r * 0.5)), Y = Math.max(0, Math.round(h.y - r * 0.4)), W = Math.min(p.w, Math.round(h.x + r * 0.5)) - X, H = Math.min(p.h, Math.round(h.y + r * 1.3)) - Y; if (W < 30 || H < 30) return [];
  const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let i = 0, a = ((y + Y) * p.w + X) * 4, b = y * W * 4; i < W * 4; i++) d[b + i] = p.d[a + i];
  return once([3, 4, 6].flatMap((thick) => bars({ w: W, h: H, d }, { thick, long: Math.max(30, r * 0.25), most: 30 }))).map((b) => ({ ...b, x0: b.x0 + X, y0: b.y0 + Y, x1: b.x1 + X, y1: b.y1 + Y })).filter((b) => handAt(b, h) < 1.2).map((b) => ({ b, h }));
});
/** The ways through the stretches where `at` knows nothing: of the pieces in the hand those that stay in it alike from look to look, seen from the hand. A stretch with too little of it stays empty: there it is hidden. */
export const filled = (first: Bar, at: (i: number) => { at: Bar; room: number } | null, l: { i: number; p: { b: Bar; h: Hand }[] }[], pace: number, o = { want: 0.08, tone: 0.0015, hue: 1.5, turn: 0.8, side: 1, come: 0.15, most: 0.45, slant: 0.1 }): ((i: number) => { at: Bar; room: number } | null) => {
  const seen: { i: number; b: Bar }[] = [], all = [...l].sort((a, b) => a.i - b.i), down = first.y1 >= first.y0, turned = (b: Bar) => ((b.y1 >= b.y0) === down ? b : { ...b, x0: b.x1, y0: b.y1, x1: b.x0, y1: b.y0 }), angle = (b: Bar) => Math.atan2(b.y1 - b.y0, b.x1 - b.x0), diff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const known = all.flatMap((q) => at(q.i)?.at.mean ?? []), mean = [0, 1, 2].map((c) => (known.length ? median(known.filter((_, i) => i % 3 === c)) : first.mean[c])); // its colour as the clip shows it
  const flush = (g: typeof all) => {
    type At = { b: Bar | null; h: Hand | null; side: number; way: number; cost: number; from: number }; const ways: At[][] = []; let was: At[] = [{ b: null, h: null, side: 0, way: 0, cost: 0, from: -1 }];
    for (const q of g) {
      const now: At[] = [], gone = was.reduce((m, a, j) => (a.cost + (a.b ? o.come : 0) < was[m].cost + (was[m].b ? o.come : 0) ? j : m), 0); now.push({ b: null, h: null, side: 0, way: 0, cost: was[gone].cost + (was[gone].b ? o.come : 0), from: gone });
      for (const { b: raw, h } of q.p) {
        const b = turned(raw), L = len(b), side = ((h.y - b.y0) * (b.x1 - b.x0) - (h.x - b.x0) * (b.y1 - b.y0)) / L / h.size, way = angle(b); let best = Infinity, from = 0;
        for (const [j, a] of was.entries()) { const c = a.cost + (a.b ? o.turn * Math.max(0, diff(way, a.way) - 0.04) + o.side * Math.abs(side - a.side) + 0.5 * Math.max(0, Math.hypot(h.x - a.h!.x, h.y - a.h!.y) / h.size - 0.15) : o.come); if (c < best) { best = c; from = j; } }
        now.push({ b, h, side, way, from, cost: best + o.want - Math.min(o.most, b.score / h.size) + o.tone * Math.hypot(...b.mean.map((c, k) => c - mean[k])) + o.hue * Math.max(0, tint(b.mean, mean) - 0.06) + o.slant * Math.max(0, diff(way, Math.PI / 2 * (down ? 1 : -1)) - 0.35) });
      }
      ways.push(now); was = now;
    }
    let k = was.reduce((m, a, j) => (a.cost < was[m].cost ? j : m), 0); for (let n = ways.length - 1; n >= 0; n--) { const a = ways[n][k]; if (a.b) seen.push({ i: g[n].i, b: a.b }); k = a.from; }
  };
  let run: typeof all = []; for (const q of all) if (at(q.i)) { if (run.length) flush(run); run = []; } else run.push(q); if (run.length) flush(run);
  seen.sort((a, b) => a.i - b.i); return (i) => at(i) ?? (() => {
    let a: (typeof seen)[0] | null = null, z: (typeof seen)[0] | null = null; for (const q of seen) { if (q.i <= i) a = q; if (q.i >= i && !z) z = q; } if (!a && !z) return null; const one = a ?? z!, two = z ?? a!; if (one === two) return Math.abs(one.i - i) * pace < 0.11 ? { at: one.b, room: one.i === i ? 6 : 12 } : null;
    return (two.i - one.i) * pace > 0.45 ? null : { at: between(one.b, two.b, (i - one.i) / (two.i - one.i)), room: 10 };
  })();
};
/**
 * Where the way of the whole run stops, the thing often still shows for some looks: it swings behind a leg, and what is left is short and
 * dark, too little to be chosen among all the lines of a picture. But it is known where it was just before. From both rims of a stretch
 * without it, lines are taken that go through the place where it was held and turn no faster than a hand turns it. Two looks without one end it.
 */
export const onward = (at: (i: number) => { at: Bar; room: number } | null, looks: Look[], short: { i: number; p: { b: Bar }[] }[], w: number, pace: number, held: 0 | 1 | null, o = { least: 0.055, part: 0.3, tint: 0.12, turn: 1.1, side: 0.14, miss: 2, most: 1 }): ((i: number) => { at: Bar; room: number } | null) => {
  const l = [...looks].sort((a, b) => a.i - b.i), more = new Map(short.map((q) => [q.i, q.p.map((x) => x.b)])), was = l.map((q) => { const g = at(q.i); return g && g.room <= 6 ? g.at : null; }), now = [...was], angle = (b: Bar) => Math.atan2(b.y1 - b.y0, b.x1 - b.x0);
  for (const d of [1, -1]) for (let r = d > 0 ? 0 : l.length - 1; l[r]; r += d) {
    if (!was[r] || !l[r + d] || was[r + d]) continue; let last = was[r]!, ago = 0, miss = 0;
    for (let n = r + d; l[n] && !was[n] && miss < o.miss && Math.abs(l[n].i - l[r].i) * pace <= o.most; n += d) {
      ago = Math.abs(l[n].i - l[n - d].i) * pace * (miss + 1); const L = len(last), [px, py] = held === 1 ? [last.x1, last.y1] : [last.x0, last.y0]; let best: Bar | null = null, top = 0; // it turns about the hand, or about the end that is seen best
      for (const raw of [...l[n].bars, ...(more.get(l[n].i) ?? [])]) {
        const b = along(last, raw), m = len(b), t = Math.abs(Math.atan2(Math.sin(angle(b) - angle(last)), Math.cos(angle(b) - angle(last)))), ux = (b.x1 - b.x0) / m, uy = (b.y1 - b.y0) / m, side = Math.abs((py - b.y0) * ux - (px - b.x0) * uy), k = Math.max(0, held === 1 ? (px - b.x1) * ux + (py - b.y1) * uy : (b.x0 - px) * ux + (b.y0 - py) * uy);
        if (b.score < Math.max(w * o.least, Math.min(L, len(was[r]!)) * o.part) || tint(b.mean, was[r]!.mean) > o.tint || t > o.turn * ago || side > 3 + w * o.side * ago || k > L * 0.5) continue; const v = b.score * (1 - t / (o.turn * ago) / 2) * (1 - side / (3 + w * o.side * ago) / 2); if (v > top) { top = v; best = b; }
      }
      if (best) { now[n] = best; last = best; miss = 0; } else miss++;
    }
  }
  return (i) => { let a = -1, z = -1; for (const [n, q] of l.entries()) { if (!now[n]) continue; if (q.i <= i) a = n; if (q.i >= i && z < 0) z = n; } if (a < 0 || z < 0) return null; if (a === z) return { at: now[a]!, room: 6 }; const gap = (l[z].i - l[a].i) * pace; return gap > 1.2 ? null : { at: between(now[a]!, along(now[a]!, now[z]!), (i - l[a].i) / (l[z].i - l[a].i)), room: 6 + Math.min(14, gap * 20) }; };
};
/** The hands at a picture between two that were looked at, at most `step` apart. */
export const gripsAt = (m: Map<number, Hand[]>, i: number, step: number): Hand[] => {
  let a = i, b = i; while (a > i - step && !m.has(a)) a--; while (b < i + step && !m.has(b)) b++; const p = m.get(a), q = m.get(b); if (!p || !q || a === b) return p ?? q ?? []; const u = (i - a) / (b - a);
  return p.flatMap((h) => { const o = q.reduce<Hand | null>((s, x) => (!s || Math.hypot(x.x - h.x, x.y - h.y) < Math.hypot(s.x - h.x, s.y - h.y) ? x : s), null); return o ? [{ x: h.x + (o.x - h.x) * u, y: h.y + (o.y - h.y) * u, size: h.size + (o.size - h.size) * u, way: u < 0.5 ? h.way : o.way }] : [h]; });
};
/** Where a bar, drawn on, leaves the frame around it. */
export const rim = (b: Bar, box: Box, last: boolean): [number, number] => { const x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2, s = last ? 1 : -1, ux = (b.x1 - b.x0) * s, uy = (b.y1 - b.y0) * s, to = (o: number, d: number, lo: number, hi: number) => (Math.abs(d) < 1e-6 ? Infinity : ((d > 0 ? hi : lo) - o) / d), k = Math.max(0.5, Math.min(to(x, ux, box[0], box[2]), to(y, uy, box[1], box[3]))); return [x + ux * k, y + uy * k]; };
export const withEnd = (b: Bar, last: boolean, [x, y]: [number, number]): Bar => (last ? { ...b, x1: x, y1: y } : { ...b, x0: x, y0: y });
export const holdOf = (s: Strip, len: number, hands: Hand[]): Hold | null => {
  let best: (Hold & { off: number }) | null = null; for (const h of hands) { const k = (h.x - s.x) * s.ux + (h.y - s.y) * s.uy, off = Math.abs((h.y - s.y) * s.ux - (h.x - s.x) * s.uy); if (off < h.size * 0.18 && k > -len * 0.6 && k < OUT * CELL && (!best || off < best.off)) best = { k, size: h.size, off, ...(h.way === undefined ? {} : { arm: Math.cos(h.way) * s.ux + Math.sin(h.way) * s.uy }) }; } return best;
};
/**
 * The end near the hand that holds it. An elbow or a sleeve covers a stretch, and above the hand it goes on: a piece beyond
 * such a gap counts, but only when the hand is in between, and it does not reach far past the hand. One picture says little,
 * so the best way of the end through all of them is chosen. `pace`: seconds from one to the next. `mark`: where the frame
 * that was drawn ends, in the first one.
 */
export const heldEnd = (l: ({ s: Strip; hold: Hold | null } | null)[], pace: number, mark?: [number, number], o = { under: 0.4, over: 0.2, lo: 0.06, hi: 0.12, arm: 0.7, on: 0, sleeve: 0.5, blind: 3 }): ([number, number] | null)[] => {
  const N = IN + OUT + 1, w = Math.min(1, pace * 15), out: ([number, number] | null)[] = l.map(() => null), at = (s: Strip, n: number): [number, number] => { const k = (n - IN) * CELL, o = s.side[n]; return [s.x + s.ux * k - s.uy * o, s.y + s.uy * k + s.ux * o]; };
  const few = Math.round(0.5 / pace), held = (i: number) => l.slice(Math.max(0, i - few), i + few + 1).some((q) => q?.hold); // a hand that is not seen for a moment is still there
  let cost: number[] | null = null, was: [number, number][] = [], ago = 0; const back: { i: number; from: Uint8Array }[] = [];
  for (const [i, q] of l.entries()) {
    ago += pace; if (!q) continue; const { s, hold } = q, here = Array.from({ length: N }, (_, n) => at(s, n)), now: number[] = [], from = new Uint8Array(N), dt = Math.max(1, ago * 15); let on = 0, gap = -9;
    for (let n = 0; n < N; n++) {
      const k = (n - IN) * CELL, a = Math.max(on, gap) + s.is[n] - 0.35, g = Math.max(on - 1.5, gap - 0.04); on = Math.max(-6, a); gap = g; let v = on;
      if (k > 0 && !hold) v = held(i) ? on - o.blind : -20; else if (k > 0 && !(hold!.k > -10 && hold!.k < k + 8)) v = -20; if (hold) { const arm = (hold.arm ?? 0) > o.arm, hi = hold.k + hold.size * (arm ? o.on : o.hi); v -= (k > hold.k + hold.size * 0.22 ? 6 : 0) + (o.under * Math.max(0, hold.k - hold.size * o.lo - k) + (arm ? o.sleeve : o.over) * Math.max(0, k - hi)) / CELL; } if (!i && mark) v -= Math.min(10, Math.max(0, Math.hypot(here[n][0] - mark[0], here[n][1] - mark[1]) - 8) * 0.3);
      let b = 0; if (cost) { b = Infinity; for (let m = 0; m < N; m++) { const c = cost[m] + Math.min(10, 0.12 * Math.max(0, Math.hypot(here[n][0] - was[m][0], here[n][1] - was[m][1]) - 5 * dt)) / Math.sqrt(dt); if (c < b) { b = c; from[n] = m; } } } now.push(b - v * w);
    }
    cost = now; was = here; ago = 0; back.push({ i, from });
  }
  if (!cost) return out; let n = cost.indexOf(Math.min(...cost)); for (let j = back.length - 1; j >= 0; j--) { const { i, from } = back[j]; out[i] = at(l[i]!.s, n); n = from[n]; } return out;
};

const TONE = [12, 22, 35, 50], CLEAR = [1, 4, 8, 14, 22, 35], bin = (x: number, l: number[]) => { let i = 0; while (i < l.length && x >= l[i]) i++; return i; };
/**
 * The other end, that no hand is near: grass and shade cover it for moments and look like more of it, so it is chosen through
 * all pictures too, but no gap is bridged. What the thing looks like, and what lies beyond its end, is learned from the clip
 * itself: how often a cell on either side of the end is that clear, and that like its inner part in colour. That gives a
 * better way of the end, which tells the two sides apart better; three rounds. The ground changes on a walk, so half of what
 * is asked is what it looks like within two seconds. `mark`: where it ends in the first picture.
 */
export const freeEnd = (l: (Lane | null)[], pace: number, mark?: [number, number], o = { tone: 0.7, clear: 0.4, cap: 2, move: 0.12, free: 5, rounds: 3, near: 2, jump: 10, sure: 1, most: 30, lean: 0.25, skip: 8, deep: 30, reach: 45 }): ([number, number] | null)[] => {
  const N = DEEP + OUT + 1, w = Math.min(1, pace * 15), out: ([number, number] | null)[] = l.map(() => null), at = (s: Strip, n: number): [number, number] => { const k = (n - DEEP) * CELL, d = s.side[n]; return [s.x + s.ux * k - s.uy * d, s.y + s.uy * k + s.ux * d]; };
  const is = l.map((s) => s && s.is.map((v) => (v < 0 ? 255 : bin(v, CLEAR)))), like: (Uint8Array | null)[] = l.map(() => null);
  // How far each cell's colour is from the piece just before the end that was found; at first from a piece further in, since that end may lie far out in the grass.
  const tones = (first: boolean) => l.forEach((s, i) => { if (!s) return; const own = [0, 1, 2].map((c) => { const q: number[] = []; for (let n = first ? 0 : DEEP - 28; n < DEEP - (first ? o.deep : 6); n++) if (s.is[n] >= 0) q.push(s.tone[3 * n + c]); return q.length ? median(q) : 0; }); like[i] = Uint8Array.from({ length: N }, (_, n) => bin(Math.hypot(s.tone[3 * n] - own[0], s.tone[3 * n + 1] - own[1], s.tone[3 * n + 2] - own[2]), TONE)); });
  const A = CLEAR.length + 1, B = TONE.length + 1, STEP = 5, half = Math.round(o.near / pace); let way: (number | null)[] = l.map((s) => s && DEEP);
  // For each kind of cell: how much more often it lies before the end than beyond it.
  const learn = (from: number, to: number, first: boolean): Float32Array => {
    const t = new Float32Array(2 * (A + B)).fill(3); for (let i = Math.max(0, from); i < Math.min(l.length, to); i++) { const e = way[i], p = is[i], q = like[i]; if (e === null || !p || !q) continue; for (let n = first ? 0 : Math.max(0, e - o.reach); n < (first ? N : Math.min(N, e + 40)); n++) { if (p[n] === 255 || (first ? n > DEEP - o.deep && n < N - 30 : n >= e - 1 && n <= e + o.skip)) continue; const m = n < e ? 0 : A + B; t[m + p[n]]++; t[m + A + q[n]]++; } }
    const part = (m: number, n: number) => { let a = 0; for (let i = 0; i < n; i++) a += t[m + i]; for (let i = 0; i < n; i++) t[m + i] /= a; }; for (const m of [0, A + B]) { part(m, A); part(m + A, B); } return Float32Array.from({ length: A + B }, (_, i) => Math.log(t[i] / t[A + B + i]) * (i < A ? o.clear : o.tone));
  };
  for (let round = 0; round < o.rounds; round++) {
    const first = !round; tones(first); const all = learn(0, l.length, first), by: Float32Array[] = []; for (let i = 0; i < l.length; i += STEP) by.push(learn(i - half, i + half + 1, first));
    let cost: number[] | null = null, was: [number, number][] = [], ago = 0; const back: { i: number; from: Uint8Array }[] = [];
    for (const [i, s] of l.entries()) {
      ago += pace; if (!s) continue; const here = Array.from({ length: N }, (_, n) => at(s, n)), now: number[] = [], from = new Uint8Array(N), dt = Math.max(1, ago * 15), p = is[i]!, q = like[i]!, t = by[(i / STEP) | 0], root = Math.sqrt(dt); let on = 0, low = 0; if (cost) for (let m = 1; m < N; m++) if (cost[m] < cost[low]) low = m;
      for (let n = 0; n < N; n++) {
        const none = p[n] === 255 && n < DEEP; if (none) on = 0; else on += p[n] === 255 ? -1 : Math.max(-o.cap, Math.min(o.cap, (all[p[n]] + t[p[n]] + all[A + q[n]] + t[A + q[n]]) / 2 + o.lean)); let v = none ? -20 : on * w; /* a short piece does not end before it begins */ if (!i && mark) v -= Math.min(o.most, Math.max(0, Math.hypot(here[n][0] - mark[0], here[n][1] - mark[1]) - 8) * o.sure);
        let b = 0; if (cost) { b = cost[low] + o.jump / root; from[n] = low; for (let m = 0; m < N; m++) { if (cost[m] >= b) continue; const c = cost[m] + Math.min(o.jump, o.move * Math.max(0, Math.hypot(here[n][0] - was[m][0], here[n][1] - was[m][1]) - o.free * dt)) / root; if (c < b) { b = c; from[n] = m; } } } now.push(b - v);
      }
      cost = now; was = here; ago = 0; back.push({ i, from });
    }
    if (!cost) return out; let n = cost.indexOf(Math.min(...cost)); for (let j = back.length - 1; j >= 0; j--) { way[back[j].i] = n; n = back[j].from[n]; }
  }
  for (const [i, n] of way.entries()) if (n !== null && l[i]) out[i] = at(l[i]!, n); return out;
};

/** The three places that things can hold on to: all of it, and its two ends. */
export const spotsOf = (l: (Bar | null)[], first: Bar, k: number, box: Box): { object: (Spot | null)[]; upper: (Spot | null)[]; lower: (Spot | null)[] } => {
  const up = first.y0 <= first.y1, way = Math.atan2(first.y1 - first.y0, first.x1 - first.x0); let turn = 0; const out = { object: [] as (Spot | null)[], upper: [] as (Spot | null)[], lower: [] as (Spot | null)[] };
  for (const b of l) {
    if (!b) { out.object.push(null); out.upper.push(null); out.lower.push(null); continue; } let d = Math.atan2(b.y1 - b.y0, b.x1 - b.x0) - way - turn; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); turn += d;
    const e = Math.max(8, (len(first) / k) * 0.14), end = (x: number, y: number): Spot => [x / k, y / k, e, e, turn]; out.object.push([(b.x0 + b.x1) / 2 / k, (b.y0 + b.y1) / 2 / k, box[2] - box[0], box[3] - box[1], turn]); out.upper.push(up ? end(b.x0, b.y0) : end(b.x1, b.y1)); out.lower.push(up ? end(b.x1, b.y1) : end(b.x0, b.y0));
  }
  return out;
};
