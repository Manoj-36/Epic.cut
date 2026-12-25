// The first cut of a podcast: what is kept and which camera shows it. Everything here is a plan in plain numbers on the
// common clock; core/podcast/build.ts makes a project of it.
import type { Stretch } from '../../ai/commands/listen.ts';
import { RATE } from './sync.ts';
import { type Talk, bounds, still, whoAt } from './talk.ts';

/** A spoken sentence from captions, on the common clock. */
export interface Said { a: number; b: number; text: string }
/** A camera: `who` is a number of the people, -1 for the wide one, -2 for somebody unknown. `has`: the stretches it recorded. */
export interface Cam { id: string; who: number; has: Stretch[] }
/** A choice made during a live recording: from `t` on one of these cameras (all files of one device) is on. */
export interface Pick { t: number; cams: string[]; hand?: boolean }
export interface Shot { cam: string; a: number; b: number }
/** A part of the talk about one thing. `on`: it is in the cut. */
export interface Topic { a: number; b: number; title: string; on: boolean }
export interface Wish { length?: number /* seconds; all of the talk when missing */; pause?: number /* longest pause that stays */; said?: Said[]; off?: Stretch[] /* parts that must stay out */; from?: number; to?: number; picks?: Pick[] }
export interface Cut { from: number; to: number; keep: Stretch[]; shots: Shot[]; topics: Topic[]; length: number }

export const PAUSE = 0.5, PAD = 0.1, SHORTEST = 2;
const LONGEST = 20, LOOK = 4; // after so many seconds of one picture another one is shown for a moment

// ---------- what is kept ----------

/** A piece that is kept or left out whole. `net`: its seconds without the pauses. `join`: what it costs to begin again here after a hole. */
interface Block { a: number; b: number; net: number; worth: number; join: number }

/** Cuts the talk where one ends and another begins, so that no sentence is broken. */
const byTurns = (k: Talk, from: number, to: number, piece: number): { t: number; join: number }[] => {
  // Who is asked and who asks: the one with the shorter turns. A new start fits best before a question.
  const long = k.people.map(() => [] as number[]), ts = k.turns.filter((t) => t.b > from && t.a < to && t.b - t.a >= 1.2); for (const t of ts) long[t.who]?.push(t.b - t.a);
  const mid = long.map((v) => v.sort((a, b) => a - b)[v.length >> 1] ?? 0), asks = mid.indexOf(Math.min(...mid)), out: { t: number; join: number }[] = [];
  for (let i = 1; i < ts.length; i++) {
    if (ts[i].who === ts[i - 1].who) continue; const x = ts[i].a, p = near(k, x, 0.9); if (!p) continue;
    out.push({ t: (p[0] + p[1]) / 2, join: ts[i].who === asks ? 0 : 1 });
  }
  // Someone who talks on and on is cut at the longest pauses, where a thought most likely ends.
  const all = [{ t: from, join: 0 }, ...out, { t: to, join: 0 }], more: typeof out = [];
  for (let i = 1; i < all.length; i++) { let a = all[i - 1].t; const b = all[i].t; while (b - a > piece * 2.5) { const ps = k.pauses.filter(([x, y]) => (x + y) / 2 > a + piece && (x + y) / 2 < Math.min(a + piece * 2.5, b - piece * 0.6)); const p = ps.sort((x, y) => y[1] - y[0] - (x[1] - x[0]))[0]; if (!p || p[1] - p[0] < 0.4) break; a = (p[0] + p[1]) / 2; more.push({ t: a, join: 1.5 }); } }
  return [...out, ...more].sort((a, b) => a.t - b.t);
};
/** The longest pause close to a moment. */
const near = (k: Talk, t: number, reach: number): Stretch | null => { let best: Stretch | null = null; for (let i = after(k.pauses, t - reach); i < k.pauses.length && k.pauses[i][0] < t + reach; i++) { const p = k.pauses[i]; if (!best || p[1] - p[0] > best[1] - best[0]) best = p; } return best; };
const after = (ps: Stretch[], t: number) => { let lo = 0, hi = ps.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ps[m][1] < t) lo = m + 1; else hi = m; } return lo; };

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length > 2);
/** Words with endings of their own, as in Kannada, count as one when they begin alike. */
const stem = (w: string) => [...w].slice(0, 5).join('');
/** Splits what was said into topics: where the words before have little in common with the words after. */
export const topicsOf = (said: Said[], least = 40): Topic[] => {
  if (!said.length) return [];
  const bags = said.map((s) => words(s.text).map(stem)), n = new Map<string, number>(); for (const b of bags) for (const w of new Set(b)) n.set(w, (n.get(w) ?? 0) + 1);
  // Words that turn up everywhere tell nothing.
  const weight = (w: string) => { const c = n.get(w) ?? 1; return c < 2 ? 0 : Math.max(0, Math.log(said.length / c) - 0.7); };
  const W = 8, close = said.map((_, i) => { if (!i) return 1; const l = new Map<string, number>(), r = new Map<string, number>(); for (let k = Math.max(0, i - W); k < i; k++) for (const w of bags[k]) l.set(w, (l.get(w) ?? 0) + 1); for (let k = i; k < Math.min(said.length, i + W); k++) for (const w of bags[k]) r.set(w, (r.get(w) ?? 0) + 1); let x = 0, a = 1e-6, b = 1e-6; for (const [w, c] of l) { const q = weight(w) ** 2; a += c * c * q; x += c * (r.get(w) ?? 0) * q; } for (const [w, c] of r) b += c * c * weight(w) ** 2; return x / Math.sqrt(a * b); });
  const depth = close.map((v, i) => { let l = v, r = v; for (let k = i; k > 0 && k > i - 14 && close[k] >= l; k--) l = close[k]; for (let k = i; k < close.length && k < i + 14 && close[k] >= r; k++) r = close[k]; return l + r - 2 * v; }), order = depth.map((d, i) => i).filter((i) => i > 0).sort((a, b) => depth[b] - depth[a]);
  const mean = depth.reduce((a, b) => a + b, 0) / depth.length, dev = Math.sqrt(depth.reduce((a, b) => a + (b - mean) ** 2, 0) / depth.length), at = [0];
  for (const i of order) { if (depth[i] < mean + dev * 0.8) break; if (at.every((j) => Math.abs(said[i].a - said[j].a) >= least) && said.at(-1)!.b - said[i].a >= least) at.push(i); }
  at.sort((a, b) => a - b);
  return at.map((i, no) => {
    const end = at[no + 1] ?? said.length, c = new Map<string, { n: number; w: string }>(); for (const s of said.slice(i, end)) for (const w of words(s.text)) { const q = c.get(stem(w)); if (q) q.n++; else c.set(stem(w), { n: 1, w }); }
    const title = [...c].sort((x, y) => y[1].n * weight(y[0]) - x[1].n * weight(x[0])).slice(0, 3).map(([, v]) => v.w).join(', ');
    return { a: said[i].a, b: said[end - 1].b, title, on: true };
  });
};

/** Chooses the blocks that are worth most and together last as long as wished. The first and the last one always stay. */
const choose = (bs: Block[], want: number): boolean[] => {
  // Seconds in steps, so the longest wish needs no more memory than a short one.
  const step = Math.max(0.1, want / 3000), W = Math.round(want / step), N = bs.length, no = -1e9, off = Math.ceil(W * 0.03), cap = W + off + 1;
  let out = new Float32Array(cap).fill(no), was = new Float32Array(cap).fill(no); const from = new Uint8Array(N * cap); // bit 1: kept came from kept; bit 2: left out came from kept
  let carry = 0; const len = bs.map((b) => { const x = b.net / step + carry, r = Math.round(x); carry = x - r; return r; });
  for (let i = 0; i < N; i++) {
    const kept = new Float32Array(cap).fill(no), gone = new Float32Array(cap).fill(no), l = len[i], must = i === 0 || i === N - 1;
    for (let w = 0; w < cap; w++) {
      if (w >= l) { const p = w - l, stay = i === 0 ? (p === 0 ? 0 : no) : was[p], fresh = i === 0 ? no : out[p] - bs[i].join; const best = Math.max(stay, fresh); if (best > no / 2) { kept[w] = best + bs[i].worth; if (stay >= fresh) from[i * cap + w] |= 1; } }
      if (!must) { const a = was[w], b = out[w]; gone[w] = Math.max(a, b); if (a >= b) from[i * cap + w] |= 2; }
    }
    was = kept; out = gone;
  }
  let w = -1; for (let d = 0; d <= off && w < 0; d++) for (const x of [W - d, W + d]) if (x >= 0 && x < cap && was[x] > no / 2 && (w < 0 || was[x] > was[w])) w = x;
  // Within the leeway the most valuable one wins.
  for (let x = Math.max(0, W - off); x < cap; x++) if (was[x] > no / 2 && (w < 0 || was[x] > was[w])) w = x;
  const on = new Array<boolean>(N).fill(false); if (w < 0) return on.map((_, i) => { let s = 0; for (let k = 0; k <= i; k++) s += bs[k].net; return s <= want * 1.03; });
  for (let i = N - 1, k = true; i >= 0; i--) { on[i] = k; const f = from[i * cap + w]; if (k) { w -= len[i]; k = !!(f & 1); } else k = !!(f & 2); }
  return on;
};

/** The parts of [from, to] without the pauses. */
const without = (k: Talk, from: number, to: number, longest: number): Stretch[] => {
  const out: Stretch[] = []; let t = from;
  for (let i = after(k.pauses, from); i < k.pauses.length && k.pauses[i][0] < to; i++) { let [a, b] = k.pauses[i]; if (b - a < longest) continue; a += a > from ? PAD : 0; b -= b < to ? PAD : 0; a = Math.max(from, a); b = Math.min(to, b); if (b <= a) continue; if (a - t > 0.05) out.push([t, a]); t = b; }
  if (to - t > 0.05) out.push([t, to]); return out;
};
const sum = (rs: Stretch[]) => rs.reduce((s, [a, b]) => s + b - a, 0);

export const keepOf = (k: Talk, wish: Wish): { from: number; to: number; keep: Stretch[]; topics: Topic[] } => {
  const [x, y] = bounds(k, wish.said), from = wish.from ?? x, to = wish.to ?? y, longest = Math.max(0.25, wish.pause ?? PAUSE), said = (wish.said ?? []).filter((s) => s.b > from && s.a < to).sort((a, b) => a.a - b.a);
  const topics = topicsOf(said), off = wish.off ?? [], whole = without(k, from, to, longest), all = sum(whole), want = wish.length ?? 0;
  if ((!want || all <= want * 1.02) && !off.length) return { from, to, keep: whole, topics };
  const piece = Math.max(6, Math.min(25, (want || all) / 20)), marks: { t: number; join: number }[] = [];
  if (said.length) {
    // Whole sentences, from pause to pause. Beginning anew inside a topic costs more than leaving a topic out.
    const starts = new Set(topics.map((t) => t.a)); let last = from;
    for (let i = 1; i < said.length; i++) { const g = near(k, (said[i - 1].b + said[i].a) / 2, 0.5), t = g ? (g[0] + g[1]) / 2 : (said[i - 1].b + said[i].a) / 2, top = starts.has(said[i].a); if (top || t - last >= piece * 0.7) { marks.push({ t, join: top ? 0 : 2 }); last = t; } }
  } else { let last = from; for (const m of byTurns(k, from, to, piece)) if (m.t - last >= Math.min(8, piece * 0.7) && to - m.t > 3) { marks.push(m); last = m.t; } }
  const edges = [{ t: from, join: 0 }, ...marks, { t: to, join: 0 }], quietIn = still(k), lively: number[] = [], loud: number[] = [], full: number[] = [], asked: number[] = [], nets: number[] = [];
  for (let i = 1; i < edges.length; i++) {
    const a = edges[i - 1].t, b = edges[i].t; nets.push(sum(without(k, a, b, longest)));
    let n = 0; for (let j = turnFrom(k, a); j < k.turns.length && k.turns[j].a < b; j++) n += k.turns[j].both ? 1.5 : 1; lively.push(n / (b - a));
    let s = 0, c = 0; for (let j = Math.floor((a - k.from) * RATE); j < (b - k.from) * RATE; j += 3) if (k.loud[j] > 20) { s += k.loud[j]; c++; } loud.push(c ? s / c : 0);
    full.push(1 - quietIn(a, b) / (b - a)); asked.push(said.filter((q) => q.a >= a && q.a < b && /[?？]\s*$/.test(q.text)).length / (b - a));
  }
  const z = (v: number[]) => { const m = v.reduce((a, b) => a + b, 0) / v.length, d = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) || 1; return v.map((x) => Math.max(-2, Math.min(2, (x - m) / d))); };
  const L = z(lively), E = z(loud), F = z(full), Q = z(asked), out = (a: number, b: number) => off.some(([x, y]) => (a + b) / 2 > x && (a + b) / 2 < y);
  const bs = nets.map((net, i): Block => ({ a: edges[i].t, b: edges[i + 1].t, net, join: 6 + edges[i].join * 8, worth: net * (1 + 0.25 * (0.4 * L[i] + 0.35 * E[i] + 0.25 * F[i] + (said.length ? 0.4 * Q[i] : 0))) })).filter((b) => !out(b.a, b.b));
  if (!bs.length) return { from, to, keep: whole, topics };
  const on = want && bs.reduce((s, b) => s + b.net, 0) > want * 1.02 ? choose(bs, want) : bs.map(() => true), keep: Stretch[] = [];
  bs.forEach((b, i) => { if (!on[i]) return; const l = keep.at(-1); if (l && b.a - l[1] < 1e-6) l[1] = b.b; else keep.push([b.a, b.b]); });
  // Beginnings and ends of the parts are pauses: only a breath of them stays.
  const tidy = keep.flatMap(([a, b]) => { const p = near(k, a, 0.05), q = near(k, b, 0.05); return without(k, a > from && p && p[1] > a ? Math.max(a, p[1] - PAD) : a, b < to && q && q[0] < b ? Math.min(b, q[0] + PAD) : b, longest); });
  for (const t of topics) t.on = sum(tidy.map(([a, b]) => [Math.max(a, t.a), Math.min(b, t.b)] as Stretch).filter(([a, b]) => b > a)) > (t.b - t.a) * 0.3;
  return { from, to, keep: tidy, topics };
};
const turnFrom = (k: Talk, t: number) => { let lo = 0, hi = k.turns.length; while (lo < hi) { const m = (lo + hi) >> 1; if (k.turns[m].b <= t) lo = m + 1; else hi = m; } return lo; };

// ---------- which camera ----------

/**
 * Shows the one who talks, everybody when several do, and now and then another picture in a long answer. With `picks` the
 * cameras chosen during the recording stay as they were; those chosen by hand also when little is left of them.
 */
export const shotsOf = (k: Talk, keep: Stretch[], cams: Cam[], picks?: Pick[]): Shot[] => {
  if (!cams.length) return [];
  const sees = (c: Cam, a: number, b: number) => c.has.some(([x, y]) => x <= a + 0.02 && y >= b - 0.02), wide = cams.filter((c) => c.who === -1), tells = k.sure > 0.25;
  /** The best camera for a stretch that really recorded it. */
  const best = (who: number, a: number, b: number, not = ''): string | null => { const order = [...(who >= 0 ? cams.filter((c) => c.who === who) : []), ...wide, ...cams.filter((c) => c.who !== -1 && c.who !== who)].filter((c) => c.id !== not); return (order.find((c) => sees(c, a, b)) ?? null)?.id ?? null; };
  // First the plain wish, piece by piece in the time of the result. `t` is where the piece begins there.
  interface Piece { cam: string; who: number; a: number; b: number; t: number; hand?: boolean }
  const ps: Piece[] = []; let t = 0; const edges = cams.flatMap((c) => c.has.flat()).sort((a, b) => a - b);
  for (const [a, b] of keep) {
    const cuts = [a, b]; if (picks) { for (const p of picks) if (p.t > a + 0.02 && p.t < b - 0.02) cuts.push(p.t); } else for (let i = turnFrom(k, a); i < k.turns.length && k.turns[i].a < b; i++) { const g = near(k, k.turns[i].a, 0.5), x = g ? Math.max(g[0], g[1] - 0.12) : k.turns[i].a; if (x > a + 0.02 && x < b - 0.02) cuts.push(x); } for (const e of edges) if (e > a + 0.02 && e < b - 0.02) cuts.push(e);
    cuts.sort((x, y) => x - y);
    for (let i = 1; i < cuts.length; i++) { const x = cuts[i - 1], y = cuts[i]; if (y - x < 1e-6) continue; const w = whoAt(k, (x + y) / 2), who = !tells || (w?.both && wide.length) ? -1 : w?.who ?? -1; const p = picks?.findLast((q) => q.t <= x + 0.02), own = p && cams.find((c) => p.cams.includes(c.id) && sees(c, x, y)); ps.push({ cam: own?.id ?? best(who, x, y) ?? '', who, a: x, b: y, t, ...(own && p.hand ? { hand: true } : {}) }); t += y - x; }
  }
  const run = () => { const rs: { cam: string; from: number; to: number; i: number; j: number }[] = []; ps.forEach((p, i) => { const l = rs.at(-1); if (l && l.cam === p.cam) { l.to = p.t + p.b - p.a; l.j = i; } else rs.push({ cam: p.cam, from: p.t, to: p.t + p.b - p.a, i, j: i }); }); return rs; };
  const can = (cam: string, i: number, j: number) => { const c = cams.find((x) => x.id === cam); if (!c) return false; for (let q = i; q <= j; q++) if (!sees(c, ps[q].a, ps[q].b)) return false; return true; };
  // The shortest shot goes to its neighbour until none is too short: a word thrown in does not turn the picture.
  for (let guard = ps.length; guard > 0; guard--) {
    const rs = run(); if (rs.length < 2) break; let s = -1; for (let i = 0; i < rs.length; i++) if (rs[i].to - rs[i].from < SHORTEST && !ps[rs[i].i].hand && (s < 0 || rs[i].to - rs[i].from < rs[s].to - rs[s].from) && (rs[i - 1] && can(rs[i - 1].cam, rs[i].i, rs[i].j) || rs[i + 1] && can(rs[i + 1].cam, rs[i].i, rs[i].j))) s = i;
    if (s < 0) break;
    const r = rs[s], l = rs[s - 1], n = rs[s + 1], L = l && can(l.cam, r.i, r.j), N = n && can(n.cam, r.i, r.j), to = L && (!N || l.to - l.from >= n.to - n.from) ? l.cam : n.cam;
    for (let q = r.i; q <= r.j; q++) ps[q].cam = to;
  }
  // Long looks at one picture are broken up by the wide one, or by a listener. Best at a join, where the picture would jump.
  const out: Shot[] = [], add = (cam: string, a: number, b: number) => { const l = out.at(-1); if (b - a < 1e-6) return; if (l && l.cam === cam && Math.abs(l.b - a) < 1e-6) l.b = b; else out.push({ cam, a, b }); };
  let looks = 0;
  for (const r of run()) {
    const marks: { from: number; to: number; cam: string }[] = []; let last = r.from;
    if (r.cam && cams.length > 1 && !picks) for (let q = r.i + 1; q <= r.j; q++) {
      const p = ps[q], join = Math.abs(p.a - ps[q - 1].b) > 1e-6, waited = p.t - last, left = r.to - p.t;
      if (waited < (tells ? LONGEST * 0.6 : 7) || left < LOOK + SHORTEST || !join || looks + LOOK > (!tells ? 0.5 : wide.length ? 0.18 : 0.08) * Math.max(60, p.t + LOOK)) continue;
      let e = q; while (e < r.j && ps[e].t + ps[e].b - ps[e].a < p.t + LOOK * 0.7) e++;
      const end = ps[e].t + ps[e].b - ps[e].a, stop = end - p.t > LOOK * 1.6 ? p.t + LOOK : end; if (r.to - stop < SHORTEST) continue;
      const cam = best(-1, p.a, ps[e].b, r.cam); if (!cam || !can(cam, q, e) || cam === r.cam) continue;
      marks.push({ from: p.t, to: stop, cam }); looks += stop - p.t; last = stop;
    }
    for (let q = r.i; q <= r.j; q++) { const p = ps[q]; let x = p.a; for (const m of marks) { const a = p.a + m.from - p.t, b = p.a + m.to - p.t; if (b <= x || a >= p.b) continue; add(r.cam, x, Math.max(x, a)); add(m.cam, Math.max(x, a), Math.min(p.b, b)); x = Math.min(p.b, b); } add(r.cam, x, p.b); }
  }
  return out;
};

export const planPodcast = (k: Talk, cams: Cam[], wish: Wish = {}): Cut => { const { from, to, keep, topics } = keepOf(k, wish); return { from, to, keep, topics, shots: shotsOf(k, keep, cams, wish.picks), length: sum(keep) }; };
