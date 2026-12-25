// The whole folder edit on a made-up recording, and its score.
import { type Source, cutOf, hear } from '../../src/core/podcast/index.ts';
import type { Wish } from '../../src/core/podcast/plan.ts';
import { understand } from '../../src/core/podcast/roles.ts';
import { type Device, SR, type Script, devices, loudness, record, script } from './made.ts';
import { clock, judge, lining } from './score.ts';

export interface Way { minutes?: number; people?: number; real?: boolean; mics?: boolean; wide?: boolean; rough?: boolean; four?: boolean; text?: boolean; wish?: number; hard?: boolean; old?: boolean; highs?: boolean }
export const go = async (seed: number, o: Way = {}) => {
  const s: Script = script(seed, o.minutes ?? 4 + (seed % 4), o.people ?? 2 + (seed % 2), o.highs); let ds: Device[] = devices(s, seed, o); if (o.four) ds = ds.slice(0, 4);
  const real = o.real || o.hard ? record(s, ds, seed, o.hard) : null, hs = (real ?? ds.map((d) => ({ ...d, peaks: loudness(s, d, seed) }))).map((d, i) => ({ id: String(i), dur: d.dur, peaks: d.peaks }));
  const roles = understand(ds.map((d, i) => ({ id: String(i), name: d.name, kind: d.name.endsWith('wav') ? 'audio' : 'video' }))), all: Source[] = hs.map((h, i) => ({ ...h, ...roles[i] })), names = ds.reduce((n, d, i) => { if (d.who >= 0) n[d.who] = roles[i].who; return n; }, [] as string[]);
  const t0 = performance.now(), ready = await hear(all, real && !o.old ? { read: async (id, from, secs) => { const a = Math.max(0, Math.floor(from * SR) - 8); return { x: real[Number(id)].x.slice(a, Math.ceil((from + secs) * SR) + 8), rate: SR, skip: from - a / SR }; } } : {}), t1 = performance.now(), ps = hs.map((h) => ready.placed.get(h.id)!), c = clock(ds, ps);
  const wish: Wish = { length: o.wish ?? Math.round((s.end - s.start) * 0.4), ...(o.text ? { said: s.sentences.map((x) => ({ a: c(x.a), b: c(x.b), text: x.text })) } : {}) };
  const cut = cutOf(all, ready, wish), t2 = performance.now(); let t = 0;
  const shots = cut.shots.map((x) => { const r = all[Number(x.cam)], q = { a: x.a, b: x.b, who: r?.who ?? '', wide: r?.role === 'wide', t }; t += x.b - x.a; return q; });
  return { line: lining(ds, ps), score: judge(s, c, shots, cut.from, cut.to, names, wish.length!), cut, ready, all, wish, script: s, ds, ms: [t1 - t0, t2 - t1] };
};
