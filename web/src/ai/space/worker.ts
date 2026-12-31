// Works out how the camera moved, away from the page: reads the stretch once as small copies, carries corners through it, and does
// the sums, one stretch between two cuts after the other. Stopping it is ending the worker.
import { Media } from '../../engine/media.ts';
import type { Footage } from '../track/protocol.ts';
import { Reader, plan } from '../track/reader.ts';
import { CutFinder } from './cuts.ts';
import { fileOf, solvedOf } from './keep.ts';
import { type Held, holdOf } from './hold.ts';
import { beside, probe } from './probe.ts';
import type { FromSpace, ToSpace } from './protocol.ts';
import { PointTracker } from '../track/point.ts';
import { solve } from './solve.ts';
import { Light, wayOf } from './steady.ts';
import { TrailMaker } from './trails.ts';

const post = (m: FromSpace) => self.postMessage(m);
let held: { id: string; m: Media } | null = null;
const media = async (f: Footage) => { if (held?.id !== f.id) { held?.m.close(); held = null; held = { id: f.id, m: await Media.open(f.file, f.info.name, f.id, f.info) }; } if (!held.m.packets) throw new Error('This works with videos only.'); return held.m; };
const READ = 0.6; // share of the time that goes into looking at the pictures

const work = async (q: Extract<ToSpace, { type: 'solve' }>) => {
  const begun = performance.now(), m = await media(q.from), s = await plan(m, q.a, q.b, 1), src = new Reader(m, s, q.side), trails = new TrailMaker(src.w, src.h), cuts = new CutFinder(), n = s.t.length, t: number[] = []; if (n < 8) throw new Error('This clip is too short for 3D text.');
  let said = 0; const say = (part: number) => { const now = performance.now(); if (now - said > 120 || part >= 1) { said = now; post({ type: 'at', id: q.id, part }); } };
  for await (const p of src.forward(0, n - 1)) { const pic = { w: p.width, h: p.height, d: p.data }; trails.add(pic); cuts.add(pic, s.t[p.i]); t.push(s.t[p.i]); say((READ * t.length) / n); }
  trails.out.cuts = cuts.done(m.info.width / m.info.height, trails.out.cuts);
  const file = fileOf(trails.out, t, m.info.width, m.info.height, q.a, q.b, (part, done, share) => solve(part, { tell: (v) => say(READ + (1 - READ) * (done + share * v)) }));
  if (!file.shots.some((x) => x.whole.length)) throw new Error('The picture shakes or blurs too much here. Try another clip, or a calmer part of this one.');
  post({ type: 'solved', id: q.id, file, ms: performance.now() - begun });
};
/** How the picture moved and how bright it was, for a calmer camera and even light. */
const steady = async (q: Extract<ToSpace, { type: 'steady' }>) => {
  const begun = performance.now(), m = await media(q.from), s = await plan(m, q.a, q.b, 1), src = new Reader(m, s, q.side), trails = new TrailMaker(src.w, src.h, 200), cuts = new CutFinder(), light = new Light(), n = s.t.length, t: number[] = []; if (n < 4) throw new Error('This clip is too short for that.');
  let said = 0; for await (const p of src.forward(0, n - 1)) { const pic = { w: p.width, h: p.height, d: p.data }; trails.add(pic); cuts.add(pic, s.t[p.i]); light.add(pic); t.push(s.t[p.i]); const now = performance.now(); if (now - said > 120) { said = now; post({ type: 'at', id: q.id, part: t.length / n }); } }
  trails.out.cuts = cuts.done(m.info.width / m.info.height, trails.out.cuts); const r = (v: number) => Math.round(v * 1e6) / 1e6;
  post({ type: 'steadied', id: q.id, file: { v: 1, w: m.info.width, h: m.info.height, from: q.a, to: q.b, t: t.map((v) => Math.round(v * 1e5) / 1e5), way: wayOf(trails.out).map(r), light: light.out.map(r), cuts: trails.out.cuts }, ms: performance.now() - begun });
};
const NEAR = 64; // pictures to each side; farther ones cost more to read than they add
const spot = async (q: Extract<ToSpace, { type: 'spot' }>) => {
  const m = await media(q.from), shot = q.file.shots[q.shot], s = solvedOf(shot), want = beside(s, q.i, q.u, q.v).filter((k) => Math.abs(k - q.i) <= NEAR), all = [q.i, ...want].sort((a, b) => a - b), src = new Reader(m, { t: shot.t, use: all }, q.side), got = new Map<number, { w: number; h: number; d: Uint8ClampedArray }>();
  for await (const p of src.forward(all[0], all[all.length - 1])) got.set(p.i, { w: p.width, h: p.height, d: p.data });
  const here = got.get(q.i); if (!here) throw new Error('This picture could not be read.');
  post({ type: 'spot', id: q.id, at: probe(s, q.i, q.u, q.v, here, want.filter((k) => got.has(k)).map((i) => ({ i, s: got.get(i)! })), q.known) });
};
const LONG = 30; // seconds to each side of the spot that are looked through once more
const hold = async (q: Extract<ToSpace, { type: 'hold' }>) => {
  const m = await media(q.from), shot = q.file.shots[q.shot], { t } = shot, src = new Reader(m, { t, use: t.map((_, i) => i) }, q.side), L = Math.max(src.w, src.h), out: Held[][] = q.spots.map(() => []), to = (v: number, w: number) => v * L + w / 2;
  let a = q.i, b = q.i; while (a > 0 && t[q.i] - t[a - 1] <= LONG) a--; while (b < t.length - 1 && t[b + 1] - t[q.i] <= LONG) b++;
  for (const end of [b, a]) {
    if (end === q.i) continue; const all = q.spots.map((s, k) => ({ s, k, f: new PointTracker() })); let first = true, left = all;
    for await (const p of end > q.i ? src.forward(q.i, end) : src.backward(end, q.i)) { const pic = { w: p.width, h: p.height, d: p.data }; if (first) { for (const { s, f } of all) f.start(pic, to(s.u, src.w), to(s.v, src.h)); first = false; continue; } for (const { k, f } of left) { const s = f.next(pic); if (f.lost <= 45) out[k].push({ i: p.i, u: (s.x - src.w / 2) / L, v: (s.y - src.h / 2) / L, sure: s.sure }); } left = left.filter(({ f }) => f.lost <= 45); if (!left.length) break; }
  }
  post({ type: 'held', id: q.id, ...holdOf(solvedOf(shot), q.spots.map(({ at, from, to }, k) => ({ at, from, to, l: out[k] })), t, q.i, q.at) });
};
self.onmessage = async (e: MessageEvent<ToSpace>) => {
  const q = e.data;
  try { await (q.type === 'solve' ? work(q) : q.type === 'steady' ? steady(q) : q.type === 'spot' ? spot(q) : hold(q)); } catch (x) { console.warn('space', x); post({ type: 'failed', id: q.id, message: /out of memory|allocat/i.test(String(x)) ? 'This device ran out of memory. Close other apps and tabs, then try again.' : String((x as Error)?.message ?? x) }); }
};
