// The measure of the one-minute intro, as fixed in docs/podcast-mode.md: the folder edit of a made-up recording, then its intro,
// judged from the clips that come out. node --experimental-strip-types tests/podcast/intro-run.ts FIRST LAST '{"minutes":40}'
import { type Asset, type Project, clipEnd, mainTrack, newClip, newProject, newTrack } from '../../src/core/model.ts';
import { DEFAULT_TEXT } from '../../src/core/model.ts';
import { buildPodcast } from '../../src/core/podcast/build.ts';
import { type Moment, hearEdit, introAlone, introInFront, pickIntro } from '../../src/core/podcast/intro.ts';
import { type Way, go } from './run.ts';
declare const process: { argv: string[] };

export interface Judged { length: number; whole: number; clean: number; once: number; parts: number; heard: number; strong: number; apart: number; ms: number; moments: Moment[]; good: boolean[]; front: Project; alone: Project; edit: Project; wrong: string[] }
export const introOf = async (seed: number, o: Way & { intro?: number } = {}, made?: Awaited<ReturnType<typeof go>>): Promise<Judged> => {
  const { all, ready, cut, ds, script: s } = made ?? (await go(seed, { highs: true, ...o })), want = o.intro ?? 60, p = newProject('Podcast', '16:9');
  p.assets = all.map((x, i): Asset => ({ id: x.id, kind: x.role === 'mic' ? 'audio' : 'video', name: ds[i].name, size: 1, duration: x.dur, width: 1920, height: 1080, rotation: 0, fps: 30, hasAudio: true, codec: 'x' }));
  buildPodcast(p, all.map((x, i) => ({ asset: p.assets[i], role: x.role, who: x.who, source: x.source, line: ready.placed.get(x.id)! })), cut, ready.talk);
  /** The real second of the talk for a second of a file. */
  const real = (id: string, t: number) => { const d = ds[Number(id)]; return d.at + t * d.k; };
  if (o.text) { // captions, a sentence each, where the sentence is in the edit
    const t = newTrack('text'); for (const x of s.sentences) { let a = Infinity, b = -Infinity; for (const c of mainTrack(p).clips) { const f = real(c.assetId!, c.in), e = f + c.span; if (e > x.a && f < x.b) { a = Math.min(a, c.start + Math.max(0, x.a - f)); b = Math.max(b, clipEnd(c) - Math.max(0, e - x.b)); } } if (b - a > 0.3) t.clips.push(newClip('text', { start: a, dur: b - a, caption: true, text: { ...DEFAULT_TEXT, text: x.text } })); }
    p.tracks.push(t);
  }
  const t0 = performance.now(), h = hearEdit(p, (id) => all[Number(id)]?.peaks)!, moments = pickIntro(h, { length: want }), alone = introAlone(p, moments, 'x'), ms = performance.now() - t0, front = structuredClone(p); introInFront(front, moments);
  const main = mainTrack(alone).clips, kept: [number, number][] = [], runs: { a: number; b: number; from: number; to: number }[] = [], total = main.reduce((q, c) => q + c.dur, 0); let apart = 0;
  for (const c of main) { const a = real(c.assetId!, c.in), b = a + c.span, l = runs.at(-1); kept.push([a, b]); for (const t of alone.tracks) if (t.kind === 'audio') for (const x of t.clips) if (x.group && x.group === c.group) apart = Math.max(apart, Math.abs(real(x.assetId!, x.in) - x.start - (a - c.start)) * 1000); if (l && !c.trans) { l.b = b; l.to = clipEnd(c); } else runs.push({ a, b, from: c.start, to: clipEnd(c) }); }
  const over = (a: number, b: number) => kept.reduce((q, [x, y]) => q + Math.max(0, Math.min(y, b) - Math.max(x, a)), 0), talk = s.says.filter((x) => x.kind === 'talk'), wrong: string[] = [];
  let heard = 0, whole = 0; for (let i = 0; i < s.sentences.length; i++) { const ps = talk.filter((x) => x.s === i), d = ps.reduce((q, x) => q + x.b - x.a, 0), k = ps.reduce((q, x) => q + over(x.a, x.b), 0); if (k < 0.15) continue; heard++; if (d - k <= 0.15) whole++; else wrong.push(`${k.toFixed(1)} of ${d.toFixed(1)}`); }
  let ends = 0; for (const r of runs) for (const t of [r.a, r.b]) if (!talk.some((x) => t > x.a + 0.1 && t < x.b - 0.1)) ends++;
  const sorted = [...kept].sort((a, b) => a[0] - b[0]); let twice = 0; for (let i = 1; i < sorted.length; i++) twice += Math.max(0, sorted[i - 1][1] - sorted[i][0]);
  const dur = clipEnd(mainTrack(p).clips.at(-1)!), touched = new Set(moments.map((m) => Math.min(4, Math.floor(((m.a + m.b) / 2 / dur) * 5)))).size, people = Array.from({ length: s.people }, (_, w) => talk.filter((x) => x.who === w).reduce((q, x) => q + over(x.a, x.b), 0));
  const good = runs.map((r) => { const inside = (x: { a: number; b: number }) => Math.min(x.b, r.b) - Math.max(x.a, r.a) > 0.6; return talk.some((x) => x.high && inside(x)) || s.says.some((x) => x.kind === 'mm' && x.loud === 1.1 && x.b - x.a > 1 && inside(x)); }), strong = good.filter(Boolean).length;
  return { length: total / Math.min(want, dur * 0.5) - 1, whole: whole / heard, clean: ends / runs.length / 2, once: 1 - twice / total, parts: touched / Math.min(5, moments.length), heard: people.filter((x) => x >= 2).length / s.people, strong: strong / runs.length, apart, ms, moments, good, front, alone, edit: p, wrong };
};

if (process.argv[1]?.endsWith('intro-run.ts')) {
  const [a, b] = process.argv.slice(2).map(Number), o = JSON.parse(process.argv[4] ?? '{}') as Way, all: Judged[] = []; for (let s = a; s < b; s++) all.push(await introOf(s, o));
  const of = (f: (r: Judged) => number) => `${((all.reduce((x, r) => x + f(r), 0) / all.length) * 100).toFixed(1)}%`;
  console.log(JSON.stringify({ intros: all.length, length: of((r) => (Math.abs(r.length) <= 0.1 ? 1 : 0)), whole: of((r) => r.whole), clean: of((r) => r.clean), once: of((r) => r.once), parts: of((r) => r.parts), heard: of((r) => r.heard), strong: of((r) => r.strong), apartMs: +Math.max(...all.map((r) => r.apart)).toFixed(1), moments: all.map((r) => r.moments.length).join(' '), slowestMs: Math.round(Math.max(...all.map((r) => r.ms))) }));
}
