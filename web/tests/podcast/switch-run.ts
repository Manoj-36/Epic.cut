// The measure for switching while the recording runs, as fixed in docs/podcast-mode.md: the microphones of a made-up talk
// are handed over a tenth of a second at a time. node --experimental-strip-types tests/podcast/switch-run.ts FIRST LAST '{"minutes":10,"real":true}'
import { type Switch, Switcher } from '../../src/core/podcast/switch.ts';
import { EAR } from '../../src/core/podcast/first.ts';
import { SR, dice, devices, loudness, record, script } from './made.ts';
declare const process: { argv: string[] };

export interface SwitchWay { minutes?: number; people?: number; real?: boolean; hard?: boolean; wide?: boolean }
export const switchOf = (seed: number, o: SwitchWay = {}) => {
  const s = script(seed, o.minutes ?? 10, o.people ?? 2 + (seed % 2)), r = dice(seed * 3 + 5), ds = devices(s, seed, o).filter((d) => d.name.startsWith('mic')).map((d) => { const at = r() * 0.03; return { ...d, at, dur: (s.len - at) / d.k }; }), all = o.real || o.hard ? record(s, ds, seed, o.hard) : ds.map((d) => ({ ...d, peaks: loudness(s, d, seed) })), names = ds.map((d) => d.name.slice(4, -4));
  const sw = new Switcher(names, [...names.map((who, i) => ({ source: `camera:${i}`, who, wide: false })), ...(o.wide === false ? [] : [{ source: 'wide', who: '', wide: true }])]), ms: number[] = [];
  for (let i = 0; i * 0.1 < s.len; i++) { for (const [w, d] of all.entries()) { const a = Math.round((i * 5) / d.k), b = Math.min(d.peaks.length, Math.round(((i + 1) * 5) / d.k)); if (b > a && 'x' in d) { const z = (SR / EAR) | 0, x = new Float32Array(((b - a) * SR) / 50 / z); for (let j = 0; j < x.length; j++) for (let e = 0; e < z; e++) x[j] += ((d.x as Float32Array)[(a * SR) / 50 + j * z + e] ?? 0) / z; sw.sound(w, d.at + (a / 50) * d.k, x); } if (b > a) sw.hear(w, d.at + (a / 50) * d.k, d.peaks.subarray(a, b)); } const t0 = performance.now(); sw.step(); ms.push(performance.now() - t0); }
  return { ...score(s, sw.log, sw.shown), ms, log: sw.log, sure: sw.sure };
};
const cam = (x: string) => (x === 'wide' ? -1 : Number(x.split(':')[1]));
export const score = (s: ReturnType<typeof script>, log: Switch[], upTo: number, begun = 0) => {
  const talk = s.says.filter((x) => x.kind === 'talk'), A = Math.max(s.start, begun), B = Math.min(s.end, upTo); let one = 0, good = 0, wide = 0, i = 0, j = 0;
  for (let t = A; t < B; t += 0.05) { while (i + 1 < log.length && log[i + 1].t <= t) i++; while (j < talk.length && talk[j].b < t - 5) j++; const on = new Set<number>(); for (let q = j; q < talk.length && talk[q].a <= t; q++) if (talk[q].b > t) on.add(talk[q].who); if (on.size !== 1) continue; one++; const c = cam(log[i].source); if (c < 0) wide++; else if (on.has(c)) good++; }
  // Turns: everything one person says until another one does.
  const turns: { who: number; a: number; b: number }[] = []; for (const x of talk) { const l = turns.at(-1); if (l && l.who === x.who) l.b = Math.max(l.b, x.b); else turns.push({ who: x.who, a: x.a, b: x.b }); }
  let want = 0, inTime = 0; const off: number[] = [];
  for (let q = 1; q < turns.length; q++) { const t = turns[q], p = turns[q - 1]; if (t.b - t.a < 2 || t.a < A || t.b > B) continue; want++; const lo = Math.min(p.b, t.a) - 0.1, hi = t.a + 0.3, hit = log.find((x, n) => cam(x.source) === t.who && x.t > p.a && (log[n + 1]?.t ?? Infinity) > t.a); if (!hit || hit.t > t.b) { off.push(9999); continue; } const d = hit.t < lo ? hit.t - lo : hit.t > hi ? hit.t - hi : 0; off.push(Math.round(d * 1000)); if (!d) inTime++; }
  const cuts = log.filter((x, n) => n && !x.hand && x.t > A && x.t < B), clean = cuts.filter((x) => !talk.some((y) => x.t > y.a + 0.1 && x.t < y.b - 0.1)).length, short = cuts.filter((x) => { const n = log[log.indexOf(x) + 1]; return n && !n.hand && n.t - x.t < 2 - 1e-6; }).length;
  return { person: one ? (good + Math.min(wide, one * 0.25)) / one : 1, wide: wide / (one || 1), want, inTime, off, cuts: cuts.length, clean, short, over: turns.filter((t, q) => q && t.a > A && t.b < B && turns[q - 1].b - t.a > 0.2).length /* the new one began over the last words: no moment there is clean */ };
};
if (process.argv[1]?.endsWith('switch-run.ts')) {
  const [a, b] = process.argv.slice(2).map(Number), o = JSON.parse(process.argv[4] ?? '{}') as SwitchWay, all: ReturnType<typeof switchOf>[] = []; for (let q = a; q < b; q++) all.push(switchOf(q, o));
  const sum = (f: (r: (typeof all)[number]) => number) => all.reduce((x, r) => x + f(r), 0), pc = (x: number) => `${(x * 100).toFixed(1)}%`, late = all.flatMap((r) => r.off).filter((x) => x).sort((x, y) => x - y), ms = all.flatMap((r) => r.ms).sort((x, y) => x - y);
  console.log(JSON.stringify({ talks: all.length, person: pc(sum((r) => r.person) / all.length), worst: pc(Math.min(...all.map((r) => r.person))), wide: pc(sum((r) => r.wide) / all.length), changes: sum((r) => r.want), inTime: pc(sum((r) => r.inTime) / sum((r) => r.want)), early: late.filter((x) => x < 0).length, late: late.filter((x) => x > 0 && x < 9999).length, never: late.filter((x) => x === 9999).length, lateMiddleMs: late.filter((x) => x > 0 && x < 9999).at(late.filter((x) => x > 0 && x < 9999).length >> 1), earlyMiddleMs: late.filter((x) => x < 0).at(late.filter((x) => x < 0).length >> 1), clean: pc(sum((r) => r.clean) / sum((r) => r.cuts)), neverClean: sum((r) => r.over), cuts: sum((r) => r.cuts), cleanOfPossible: pc(sum((r) => r.clean) / Math.max(1, sum((r) => r.cuts - r.over))), shots2s: pc(1 - sum((r) => r.short) / sum((r) => r.cuts)), sure: all.map((r) => +r.sure.toFixed(2)).slice(0, 8), stepMs: [ms[ms.length >> 1], ms[Math.floor(ms.length * 0.99)], ms.at(-1)!].map((x) => +x.toFixed(1)) }));
}
