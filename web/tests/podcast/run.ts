// The whole folder edit on a made-up recording, and its score.
import { type Placed, lineUp } from '../../src/core/podcast/sync.ts';
import { talkOf } from '../../src/core/podcast/talk.ts';
import { type Wish, planPodcast } from '../../src/core/podcast/plan.ts';
import { type Device, type Script, devices, loudness, record, script } from './made.ts';
import { clock, judge, lining } from './score.ts';

export interface Way { minutes?: number; people?: number; real?: boolean; mics?: boolean; wide?: boolean; four?: boolean; text?: boolean; wish?: number }
export const go = async (seed: number, o: Way = {}) => {
  const s: Script = script(seed, o.minutes ?? 4 + (seed % 4), o.people ?? 2 + (seed % 2)); let ds: Device[] = devices(s, seed, o); if (o.four) ds = ds.slice(0, 4);
  const hs = (o.real ? record(s, ds, seed) : ds.map((d) => ({ ...d, peaks: loudness(s, d, seed) }))).map((d, i) => ({ id: String(i), dur: d.dur, peaks: d.peaks }));
  const t0 = performance.now(), ps: Placed[] = await lineUp(hs), t1 = performance.now();
  const from = Math.min(...ps.map((p) => p.at)), to = Math.max(...ps.map((p, i) => p.at + hs[i].dur * p.k)), names = [...Array(s.people).keys()].map(String), c = clock(ds, ps);
  const lanes = (kind: string) => ds.flatMap((d, i) => (d.name.startsWith(kind) && d.who >= 0 ? [{ who: String(d.who), files: [{ peaks: hs[i].peaks, line: ps[i] }] }] : [])), mics = lanes('mic');
  const k = talkOf(mics.length ? mics : lanes('cam'), from, to);
  const cams = ds.flatMap((d, i) => (d.name.startsWith('cam') ? [{ id: String(i), who: d.who, has: [[ps[i].at, ps[i].at + hs[i].dur * ps[i].k] as [number, number]] }] : []));
  const wish: Wish = { length: o.wish ?? Math.round((s.end - s.start) * 0.4), ...(o.text ? { said: s.sentences.map((x) => ({ a: c(x.a), b: c(x.b), text: x.text })) } : {}) };
  const cut = planPodcast(k, cams, wish), t2 = performance.now(); let t = 0;
  const shots = cut.shots.map((x) => { const d = ds[Number(x.cam)], r = { a: x.a, b: x.b, who: String(d?.who ?? ''), wide: d?.who === -1, t }; t += x.b - x.a; return r; });
  return { line: lining(ds, ps), score: judge(s, c, shots, cut.from, cut.to, names, wish.length!), cut, talk: k, script: s, ms: [t1 - t0, t2 - t1] };
};
