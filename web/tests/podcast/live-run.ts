// The measure for live, as fixed in docs/podcast-mode.md: a made-up recording handed over in stretches, next to the same one
// edited as a whole. node --experimental-strip-types tests/podcast/live-run.ts FIRST LAST '{"minutes":30,"real":true}'
import { type Source, cutOf, hear } from '../../src/core/podcast/index.ts';
import type { Read } from '../../src/core/podcast/fine.ts';
import { type LiveFile, grow, newLive } from '../../src/core/podcast/live.ts';
import { understand } from '../../src/core/podcast/roles.ts';
import { SR, devices, dice, loudness, record, script } from './made.ts';
import { type Shown, judge } from './score.ts';
declare const process: { argv: string[]; memoryUsage(): { heapUsed: number; arrayBuffers: number } }; declare const gc: undefined | (() => void);

export interface LiveWay { minutes?: number; people?: number; real?: boolean; mics?: boolean; wide?: boolean; stretch?: number; alone?: boolean /* not the whole next to it */ }
export const liveOf = async (seed: number, o: LiveWay = {}) => {
  // On one laptop everything begins within a second.
  const s = script(seed, o.minutes ?? 25, o.people ?? 2 + (seed % 2)), r = dice(seed * 3 + 5), ds = devices(s, seed, o).map((d) => { const at = r() * 0.8; return { ...d, at, dur: (s.len - at) / d.k }; }), all = o.real ? record(s, ds, seed) : ds.map((d) => ({ ...d, x: null, peaks: loudness(s, d, seed) }));
  const roles = understand(ds.map((d, i) => ({ id: String(i), name: d.name, kind: d.name.endsWith('wav') ? 'audio' : 'video' }))), names = ds.reduce((n, d, i) => { if (d.who >= 0) n[d.who] = roles[i].who; return n; }, [] as string[]), L = (o.stretch ?? 5) * 60, N = Math.max(1, Math.round(s.len / L)), LAP = 4;
  const files = new Map<string, { dev: number; from: number; dur: number }>(), live = newLive(), shots: Shown[] = [], truth = (id: string, t: number) => { const f = files.get(id)!, d = ds[f.dev]; return d.at + (f.from + t) * d.k; }, ms: number[] = [], mem: number[] = [], joins: number[] = [], offs: number[] = [], behind: number[] = []; let zero = 0, t = 0;
  const read: Read = async (id, from, secs) => { const f = files.get(id)!, x = (all[f.dev] as { x: Float32Array }).x, a = Math.max(0, Math.floor((f.from + from) * SR) - 8); return { x: x.slice(a, Math.min(Math.ceil((f.from + from + secs) * SR) + 8, Math.round((f.from + f.dur) * SR))), rate: SR, skip: f.from + from - a / SR }; };
  let start = 0, end = 0; const c = (x: number) => (x - ds[0].at) / ds[0].k + zero;
  for (let n = 0; n < N; n++) {
    const part = ds.map((d, i): LiveFile => { const from = n ? Math.round((n * L + (r() - 0.5) * 0.5) * 50) / 50 : 0, dur = Math.min(d.dur - from, n === N - 1 ? Infinity : L + LAP + (r() - 0.5) * 0.3), id = `${i}.${n}`; files.set(id, { dev: i, from, dur }); return { ...roles[i], id, dur, peaks: all[i].peaks.slice(Math.round(from * 50), Math.round((from + dur) * 50)), began: truth(id, 0) + (r() - 0.5) * 0.12 }; });
    const t0 = performance.now(), g = await grow(live, part, { last: n === N - 1, ...(o.real ? { read } : {}) }); ms.push(performance.now() - t0); if (typeof gc === 'function') { gc(); const m = process.memoryUsage(); mem.push(m.heapUsed + m.arrayBuffers); }
    if (!n) zero = g.lines.get('0.0')!.at; // the first microphone's clock is the programme's: at its very first sample they agree
    for (const [id, l] of g.lines) { const d = files.get(id)!.dur; for (const f of [0, 0.5, 1]) offs.push(Math.abs(l.at + d * f * l.k - c(truth(id, d * f))) * 1000); }
    if (g.cut) { if (!shots.length) start = g.cut.from; else joins.push(g.cut.from); end = g.cut.to; for (const x of g.cut.shots) { const q = roles[Number(x.cam.split('.')[0])]; shots.push({ a: x.a, b: x.b, who: q?.who ?? '', wide: q?.role === 'wide', t }); t += x.b - x.a; } behind.push(Math.max(...part.map((f) => g.lines.get(f.id)!.at + f.dur)) - g.cut.to); }
  }
  const len = shots.reduce((q, x) => q + x.b - x.a, 0), score = judge(s, c, shots, start, end, names, len), kept = shots.map((x) => [x.a, x.b]).sort((a, b) => a[0] - b[0]); let twice = 0; for (let i = 1; i < kept.length; i++) twice += Math.max(0, Math.min(kept[i][1], kept[i - 1][1]) - kept[i][0]);
  const over = (a: number, b: number) => kept.reduce((q, [x, y]) => q + Math.max(0, Math.min(y, b) - Math.max(x, a)), 0), talk = s.says.filter((x) => x.kind === 'talk'); let said = 0, there = 0, at = 0, whole = 0; const lost: string[] = [];
  for (const x of talk) { const a = c(x.a), b = c(x.b); if (a < start || b > end || !joins.some((j) => a < j + 30 && b > j - 30)) continue; const h = over(a, b); said += b - a; there += b - a - h < 0.15 ? b - a : h; if (b - a - h >= 0.15) lost.push(`${(b - a - h).toFixed(1)} s at ${a.toFixed(0)}`); }
  for (const [i, x] of s.sentences.entries()) { if (!joins.some((j) => c(x.a) < j + 10 && c(x.b) > j - 10) || c(x.a) < start || c(x.b) > end) continue; const ps = talk.filter((y) => y.s === i), d = ps.reduce((q, y) => q + y.b - y.a, 0), h = ps.reduce((q, y) => q + over(c(y.a), c(y.b)), 0); if (h < 0.15) { if (d > 0.15) at++; continue; } at++; if (d - h <= 0.15) whole++; }
  let one: typeof score | null = null;
  if (!o.alone) { const src: Source[] = ds.map((d, i) => ({ ...roles[i], id: String(i), dur: d.dur, peaks: all[i].peaks })), rd = await hear(src), cut = cutOf(src, rd, {}), lead = ds[src.findIndex((x) => { const p = rd.placed.get(x.id); return p?.at === 0 && p.k === 1; })]; let u = 0; one = judge(s, (x) => (x - lead.at) / lead.k, cut.shots.map((x) => { const q = roles[Number(x.cam)], y = { a: x.a, b: x.b, who: q?.who ?? '', wide: q?.role === 'wide', t: u }; u += x.b - x.a; return y; }), cut.from, cut.to, names, u); }
  return { score, one, lost: said ? there / said : 1, once: 1 - twice / len, joins: joins.length, whole: at ? whole / at : 1, offs, ms, mem, behind, load: Math.max(...ms) / 1000 / L, why: lost, at: [score.start, score.end] };
};
if (process.argv[1]?.endsWith('live-run.ts')) {
  const [a, b] = process.argv.slice(2).map(Number), o = JSON.parse(process.argv[4] ?? '{}') as LiveWay, all: Awaited<ReturnType<typeof liveOf>>[] = []; for (let s = a; s < b; s++) all.push(await liveOf(s, o));
  type R = (typeof all)[number]; const of = (f: (r: R) => number) => `${((all.reduce((x, r) => x + f(r), 0) / all.length) * 100).toFixed(1)}%`, offs = all.flatMap((r) => r.offs).sort((x, y) => x - y), yes = (v: boolean) => (v ? 1 : 0), pair = (f: (s: R['score']) => number) => `${of((r) => f(r.score))}${all[0].one ? ` (whole ${of((r) => f(r.one!))})` : ''}`, q = (v: number[], i: number) => { const n = v.length / 4, l = v.slice(Math.floor(n * i), Math.floor(n * (i + 1))); return Math.max(...l) / 1e6; };
  console.log(JSON.stringify({ recordings: all.length, joins: all.reduce((x, r) => x + r.joins, 0), nothingLost: of((r) => r.lost), once: of((r) => r.once), wholeAtJoins: of((r) => r.whole), inTime: `${((offs.filter((x) => x <= 20).length / offs.length) * 100).toFixed(1)}%`, offMiddle: +offs[offs.length >> 1].toFixed(1), offMost: +offs.at(-1)!.toFixed(1), silences: pair((s) => s.silences), person: pair((s) => s.person), shots: pair((s) => s.shots), sentences: pair((s) => s.sentences), start: pair((s) => yes(Math.abs(s.start) <= 2)), end: pair((s) => yes(Math.abs(s.end) <= 2)), work: of((r) => r.load), behindMost: Math.round(Math.max(...all.flatMap((r) => r.behind))), ...(all[0].mem.length ? { memory: all.map((r) => `${q(r.mem, 1).toFixed(1)} to ${q(r.mem, 3).toFixed(1)} MB`).join(', ') } : {}) }, null, 1)); console.log(all.flatMap((r) => r.why).slice(0, 12).join('; '));
}
