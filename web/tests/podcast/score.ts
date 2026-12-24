// The measure of the folder edit, as fixed in docs/podcast-mode.md. Shared by the unit test and the longer runs.
import type { Device, Script } from './made.ts';
import type { Placed } from '../../src/core/podcast/sync.ts';

/** Seconds on the clock of the edit for a second of the talk. */
export const clock = (ds: Device[], ps: Placed[]) => { const lead = ds[ps.findIndex((p) => p.at === 0 && p.k === 1)]; return (t: number) => (t - lead.at) / lead.k; };
export const lining = (ds: Device[], ps: Placed[]) => {
  const c = clock(ds, ps), lead = ds[ps.findIndex((p) => p.at === 0 && p.k === 1)];
  return ds.flatMap((d, i) => (d === lead ? [] : [{ name: d.name, off: [0, 0.5, 1].map((f) => Math.abs(ps[i].at + d.dur * f * ps[i].k - c(d.at + d.dur * f * d.k)) * 1000), drift: Math.abs(ps[i].k - d.k / lead.k) * 3.6e6 }]));
};
/** Stretches of the truth in which nobody talks, 0.6 s or longer, and the talking ones. On the clock of the talk. */
export const talking = (s: Script): [number, number][] => { const o: [number, number][] = []; for (const x of s.says) { const l = o.at(-1); if (l && x.a <= l[1]) l[1] = Math.max(l[1], x.b); else o.push([x.a, x.b]); } return o; };
const over = (rs: [number, number][], a: number, b: number) => { let s = 0; for (const [x, y] of rs) if (y > a && x < b) s += Math.min(y, b) - Math.max(x, a); return s; };

export interface Shown { a: number; b: number; who: string; wide: boolean; t: number } // talk seconds on the edit's clock, and where it is in the result
export const judge = (s: Script, c: (t: number) => number, shots: Shown[], start: number, end: number, names: string[], wish: number) => {
  const kept: [number, number][] = []; for (const x of [...shots].sort((a, b) => a.a - b.a)) { const l = kept.at(-1); if (l && x.a - l[1] < 0.002) l[1] = Math.max(l[1], x.b); else kept.push([x.a, x.b]); }
  const talk = talking(s).map(([a, b]) => [c(a), c(b)] as [number, number]), A = c(s.start), B = c(s.end);
  // Silences: judged inside what is kept, so not where a whole part was left out.
  let found = 0, all = 0, right = 0, cuts = 0; const missed: number[] = [];
  for (let i = 1; i < talk.length; i++) { const a = talk[i - 1][1], b = talk[i][0]; if (b - a < 0.6 || a < A || b > B) continue; if (over(kept, a - 1, a + 0.1) + over(kept, b - 0.1, b + 1) < 0.4) continue; all++; if (over(kept, a, b) < (b - a) / 2) found++; else missed.push(b - a); }
  for (let i = 1; i < kept.length; i++) { const a = kept[i - 1][1], b = kept[i][0]; if (b - a > 6) continue; cuts++; if (over(talk, a, b) <= 0.15) right++; }
  const f = all ? found / all : 1, r = cuts ? right / cuts : 1;
  // The right person.
  const says = s.says.filter((x) => x.kind === 'talk'); let one = 0, good = 0, wide = 0;
  for (const x of shots) for (let t = x.a + 0.025; t < x.b; t += 0.05) { if (t < A || t > B) continue; const on = new Set<number>(); for (let lo = near(says, t, c), i = Math.max(0, lo - 6); i < Math.min(says.length, lo + 6); i++) if (c(says[i].a) <= t && c(says[i].b) > t) on.add(says[i].who); if (on.size !== 1) continue; one++; if (x.wide) wide++; else if (x.who === names[[...on][0]]) good++; }
  const lens = shots.map((x) => x.b - x.a);
  // Joined pieces of one camera are one shot to the eye only when nothing was cut between them.
  const long: number[] = []; let last: Shown | null = null; for (const x of [...shots].sort((a, b) => a.t - b.t)) { if (last && last.who === x.who && last.wide === x.wide) long[long.length - 1] += x.b - x.a; else long.push(x.b - x.a); last = x; }
  const length = lens.reduce((a, b) => a + b, 0); let heard = 0, whole = 0, broken: string[] = [];
  for (let i = 0; i < s.sentences.length; i++) { const parts = says.filter((x) => x.s === i).map((x) => [c(x.a), c(x.b)]); const d = parts.reduce((q, [a, b]) => q + b - a, 0), k = parts.reduce((q, [a, b]) => q + over(kept, a, b), 0); if (k < 0.15) continue; heard++; if (d - k <= 0.15) whole++; else broken.push(`${(d - k).toFixed(1)}/${d.toFixed(1)}`); }
  return { start: start - A, end: end - B, silences: f + r ? (2 * f * r) / (f + r) : 0, found: f, clean: r, person: one ? (good + Math.min(wide, one * 0.25)) / one : 1, wide: wide / (one || 1), shots: long.filter((d) => d >= 2 - 1e-6).length / long.length, shortest: Math.min(...long), length: length / wish - 1, sentences: whole / heard, broken, missed, cuts: long.length };
};
const near = (s: { a: number }[], t: number, c: (t: number) => number) => { let lo = 0, hi = s.length; while (lo < hi) { const m = (lo + hi) >> 1; if (c(s[m].a) <= t) lo = m + 1; else hi = m; } return lo; };
