// The measure over many made-up recordings: node --experimental-strip-types tests/podcast/score-run.ts FIRST LAST '{"real":true}'
import { type Way, go } from './run.ts';
declare const process: { argv: string[] };
const [a, b] = process.argv.slice(2).map(Number), o = JSON.parse(process.argv[4] ?? '{}') as Way, all: Awaited<ReturnType<typeof go>>[] = [];
for (let s = a; s < b; s++) all.push(await go(s, o));
type One = (typeof all)[number];
const of = (f: (q: One) => number) => `${((all.reduce((x, r) => x + f(r), 0) / all.length) * 100).toFixed(1)}%`, offs = all.flatMap((r) => r.line.flatMap((l) => l.off)).sort((x, y) => x - y), drift = all.flatMap((r) => r.line.map((l) => l.drift)).sort((x, y) => x - y), yes = (v: boolean) => (v ? 1 : 0);
console.log(JSON.stringify({ recordings: all.length, linedUp: `${((offs.filter((x) => x <= 20).length / offs.length) * 100).toFixed(1)}%`, offMiddle: +offs[offs.length >> 1].toFixed(1), offMost: +offs.at(-1)!.toFixed(1), drift: `${((drift.filter((x) => x <= 20).length / drift.length) * 100).toFixed(1)}%`, driftMiddle: +drift[drift.length >> 1].toFixed(1), driftMost: +drift.at(-1)!.toFixed(0),
  start: of((r) => yes(Math.abs(r.score.start) <= 2)), end: of((r) => yes(Math.abs(r.score.end) <= 2)), silences: of((r) => r.score.silences), person: of((r) => r.score.person), wide: of((r) => r.score.wide), shots: of((r) => r.score.shots), length: of((r) => yes(Math.abs(r.score.length) <= 0.05)), sentences: of((r) => r.score.sentences), worstPerson: +Math.min(...all.map((r) => r.score.person)).toFixed(2), worstSentences: +Math.min(...all.map((r) => r.score.sentences)).toFixed(2), slowest: Math.round(Math.max(...all.map((r) => r.ms[0] + r.ms[1]))) }));
