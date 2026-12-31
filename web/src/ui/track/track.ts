// The page's side of following: which clip is looked at, what was marked on it, the one job that may run, and what came
// out. Results live here until the page closes. What stays in the project are the keys made from them.
import { useSyncExternalStore } from 'react';
import { type Asset, type Clip, type Project, assetOf, clamp, clipEnd, findClip, isTimed, mainTrack, sourceTime, timelineTime } from '../../core/model.ts';
import { type Found, type Mark, type Path, type Person, type Pick, type What, byHand, choose, nearest, pathOf, pickSide } from '../../core/follow.ts';
import type { Effort, FromTrack, ToTrack } from '../../ai/track/protocol.ts';
import { twoHere } from './chip.ts';
import { isApple } from '../home/offline.ts';
import { appBase } from '../player.ts';
import { left } from '../kit.tsx';
import { endWork, showWork } from '../work.tsx';
import { NEWER, isOld } from '../newer.ts';
import { get, player, toast } from '../store.ts';

type Box = [number, number, number, number];
export interface Job { name: string; at: number; left: number | null; stop: () => void; cut?: string } // left: seconds, null while that is not known; cut: the clip something is being cut out of
export interface Result { found: Found; marks: Mark[]; picks: Pick[]; unsure: number[] }
interface S {
  what: What; part: string;
  marking: string | null; // the clip on which something is being pointed out on the stage
  boxes: { t: number; list: Box[]; looking: boolean } | null; // what was found at a moment of the file
  mark: Mark | null; // the one chosen or drawn
  pair: boolean; // two points instead of one
  grip: { grip: number; better: [number, number] | null } | null; // how good the first point is
  job: Job | null;
  wear: { id: string; say: string } | null; // an effect on somebody waits for what is being looked for
  hide: boolean; // Blur Object was chosen: what is followed next is hidden
  n: number; // goes up with each result
}
let s: S = { what: 'face', part: 'face', marking: null, boxes: null, mark: null, pair: false, grip: null, job: null, wear: null, hide: false, n: 0 };
const subs = new Set<() => void>();
export const put = (p: Partial<S>) => {
  s = { ...s, ...p }; for (const f of subs) f(); if (!('job' in p) && !('wear' in p)) return; const j = s.job; player.tight('track', !!j);
  if (j) showWork({ id: 'track', say: s.wear?.say ?? j.name, at: j.at, stop: j.stop, hide: true, note: j.left !== null && j.left > 20 ? `${left(j.left)}. You can go on editing.` : 'You can go on editing.' }); else endWork('track');
};
export const useTrack = <T,>(f: (s: S) => T): T => useSyncExternalStore((g) => { subs.add(g); return () => { subs.delete(g); }; }, () => f(s));
export const trackState = () => s;

const results = new Map<string, Result>();
const keyOf = (a: string, w: What) => `${a}|${w}`;
export const resultOf = (c: Clip | null, w = s.what) => (c?.assetId ? results.get(keyOf(c.assetId, w)) ?? null : null);
export const pathFor = (c: Clip, part = s.part, w = s.what): Path | null => { const r = resultOf(c, w); return r && pathOf(r.found, r.picks, part); };
/** The result covers the whole clip, so nothing has to be looked at again. */
export const covers = (c: Clip, w = s.what) => { const t = resultOf(c, w)?.found.t; return !!t && t.length > 0 && c.in > t[0] - 0.2 && c.in + c.span < t[t.length - 1] + 0.2; };

export const canFollow = (c: Clip | null | undefined): c is Clip => !!c && c.kind === 'video' && isTimed(c) && !!c.assetId;
/** The video under a text, a sticker or a patch at a moment. */
export const under = (p: Project, t: number, not?: string, asset?: string): Clip | null => {
  const at = (c: Clip) => canFollow(c) && c.id !== not && t >= c.start - 1e-3 && t < clipEnd(c) + 1e-3 && !c.off && (!asset || c.assetId === asset);
  return mainTrack(p).clips.find(at) ?? p.tracks.flatMap((k) => (k.kind === 'overlay' && !k.hidden ? k.clips : [])).find(at) ?? null;
};
export const fileTime = (c: Clip, t = player.time) => sourceTime(c, clamp(t, c.start, clipEnd(c) - 1e-3));

// ---------- the worker ----------

let w: Worker | null = null, bye = 0, n = 0, wait: { id: number; ok: (m: FromTrack) => void; no: (e: Error) => void; stage?: (m: Extract<FromTrack, { type: 'stage' }>) => void; part?: (m: Extract<FromTrack, { type: 'part' | 'held' }>) => void } | null = null;
export const quit = () => { clearTimeout(bye); w?.terminate(); w = null; const q = wait; wait = null; q?.no(new Error('cancelled')); };
// A browser may keep a page that was left for a while, together with a worker that holds hundreds of megabytes: the next page then found no room
// (iPhone 17 Pro Max, the second cut-out after a reload). Nothing is called cancelled on the way out, so a cut-out goes on from its note.
globalThis.addEventListener?.('pagehide', () => { clearTimeout(bye); w?.terminate(); }); globalThis.addEventListener?.('pageshow', (e) => { if ((e as PageTransitionEvent).persisted) quit(); });
let alone = false, gentle = false;
/** A start that failed is tried once more with nothing but the plainest way of working. */
export const startOver = (plain: boolean) => { gentle = plain; quit(); };
let short = -1e9;
/** After a failure. No memory right after the page was opened again is mostly the last page's, which comes back within a moment: then once more the usual way, or everything would stay slow until the page is closed. */
export const again = async (why: string) => { const wait = /out of memory/i.test(why) && !gentle && performance.now() - short > 60000; startOver(!wait); if (wait) { short = performance.now(); await new Promise((r) => setTimeout(r, 1500)); } };
/** One worker for the graphics chip or one for everything else, never both: the memory of an engine only comes back when its worker ends. */
export const onChip = (v: boolean) => { if (alone === v) return; alone = v; quit(); };
const wake = () => {
  clearTimeout(bye); if (w) return;
  w = new Worker(new URL('../../ai/track/worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (e: MessageEvent<FromTrack>) => { const m = e.data; if (!wait || m.id !== wait.id) return; if (m.type === 'stage') { wait.stage?.(m); return; } if (m.type === 'part' || m.type === 'held') { wait.part?.(m); return; } const q = wait; wait = null; if (m.type === 'failed') q.no(new Error(m.message)); else q.ok(m); rest(); };
  w.onerror = (e) => { const q = wait; wait = null; quit(); void isOld().then((old) => q?.no(new Error(old ? NEWER : `This tool stopped: ${e.message || 'unknown error'}`))); };
  w.postMessage({ type: 'look', base: appBase(), careful: careful(), alone, two: !gentle && twoHere(), plain: gentle } satisfies ToTrack);
};
/** Phones that close a page at a fixed amount of memory, however fast they are. */
export const careful = () => isApple() || player.device?.tier === 'low';
/** When the question before has its answer. */
export const idle = async () => { while (wait) await new Promise((r) => setTimeout(r, 25)); };
/** The memory of a model only comes back when its worker ends. */
const rest = () => { clearTimeout(bye); bye = window.setTimeout(() => { if (!wait) quit(); }, careful() ? 8000 : 60000); };
type Ask = Extract<ToTrack, { id: number }>;
export const ask = (m: Ask extends infer A ? (A extends Ask ? Omit<A, 'id'> : never) : never, stage?: NonNullable<typeof wait>['stage'], part?: NonNullable<typeof wait>['part']) => new Promise<FromTrack>((ok, no) => { if (wait) { no(new Error('busy')); return; } wake(); wait = { id: ++n, ok, no, stage, part }; w!.postMessage({ ...m, id: n }); });

export const footage = (a: Asset) => { const file = player.blobs.get(a.id); if (!file) throw new Error(`"${a.name}" is not on this device any more.`); return { id: a.id, file, info: a }; };
/** Weak phones look at every second picture of a smaller copy; what lies between is filled in evenly. */
export const effort = (what: What): Effort => { const tier = player.device?.tier ?? 'mid'; if (what === 'point') return { every: 1, side: tier === 'low' ? 360 : 480, ...(tier === 'low' ? {} : { looks: 8 }) }; /* the shorter side */ if (what === 'hands') return { every: tier === 'high' ? 1 : 2, side: tier === 'low' ? 640 : 960 }; /* hands are small */ return tier === 'low' ? { every: 2, side: 480 } : tier === 'mid' ? { every: what === 'body' ? 2 : 1, side: 640, looks: 2 } : { every: 1, side: 720, looks: 2 }; };
const PACE = 'epic.track';
/** Goes up when the work itself has become faster: what an earlier version noted would be far off. */
const CUT = 'cut3';
export type Work = What | 'cut';
export const paces = (): Partial<Record<Work, number>> => { try { const l = JSON.parse(localStorage.getItem(PACE) ?? '{}') as Record<string, number>; return { ...l, cut: l[CUT] } as Partial<Record<Work, number>>; } catch { return {}; } };
export const notePace = (w: Work, ms: number) => { if (ms) try { localStorage.setItem(PACE, JSON.stringify({ ...paces(), [w === 'cut' ? CUT : w]: Math.round(ms * 10) / 10 })); } catch { /* private window */ } };
/** Seconds a run over this clip will take, from the last run on this device. Null before the first. */
export const guessOf = (c: Clip, what: What) => { const ms = paces()[what], a = assetOf(get().project, c); return ms && a ? (Math.min(a.fps || 30, 31) / effort(what).every) * c.span * ms / 1000 : null; };

// ---------- pointing at something ----------

let finding = '';
/** Looks for faces or people in the picture at the playhead, so that one can be tapped. */
export const lookHere = async (c: Clip) => {
  const what = s.what, a = assetOf(get().project, c), t = fileTime(c), key = `${c.id}|${what}|${t.toFixed(3)}`;
  if (!a || byHand(what) || s.job || finding === key) return;
  if (wait) quit(); // an older look nobody needs any more
  finding = key; put({ boxes: { t, list: [], looking: true }, mark: null });
  try {
    const r = await ask({ type: 'find', from: footage(a), what, t, side: what === 'hands' ? effort(what).side : 640 });
    if (finding !== key || s.what !== what || r.type !== 'found') return; // meanwhile something else may have been drawn
    const list = r.boxes.sort((x, y) => (y[2] - y[0]) * (y[3] - y[1]) - (x[2] - x[0]) * (x[3] - x[1])).slice(0, 12);
    put({ boxes: { t, list, looking: false }, mark: list.length === 1 ? { t, box: list[0] } : null });
  } catch (e) { if (finding === key && s.what === what) { put({ boxes: { t, list: [], looking: false } }); if ((e as Error).message !== 'cancelled') toast((e as Error).message, { bad: true }); } } finally { if (finding === key) finding = ''; }
};
let kept: { id: string; mark: Mark } | null = null; // what was drawn before a run that was stopped
/** Whether a point is a good one. A plain spot, such as clear sky, slips. */
export const judge = async (c: Clip) => {
  const a = assetOf(get().project, c), m = s.mark; put({ grip: null }); if (!a || !m || s.what !== 'point' || s.job) return; if (wait) quit();
  try { const r = await ask({ type: 'spot', from: footage(a), t: m.t, x: (m.box[0] + m.box[2]) / 2, y: (m.box[1] + m.box[3]) / 2 }); if (r.type === 'spotted' && s.mark === m) put({ grip: { grip: r.grip, better: r.better } }); } catch { /* only a hint */ }
};
export const startMarking = (c: Clip) => {
  player.pause(); if (player.time < c.start || player.time >= clipEnd(c)) player.seek(clamp(player.time, c.start + 0.001, clipEnd(c) - 0.02));
  put({ marking: c.id, boxes: null, grip: null, mark: byHand(s.what) && kept?.id === c.id && Math.abs(kept.mark.t - fileTime(c)) < 1e-3 ? kept.mark : null }); void lookHere(c);
};
export const stopMarking = () => { finding = ''; if (s.marking) put({ marking: null, boxes: null, mark: null, grip: null }); };

// ---------- the run ----------

const cutsOf = new Map<string, number[]>();
/** Follows what was marked through the clip, or through a part of it (`range`, in seconds of the file), which then is not kept as the clip's result.
 *  `quiet` is called instead of a message when nobody was there. */
export const follow = async (c: Clip, marks: Mark[], o: { what?: What; range?: [number, number]; quiet?: (nobody: boolean) => void } = {}): Promise<Result | null> => {
  const what = o.what ?? s.what, a = assetOf(get().project, c); if (!a || s.job) { if (s.job) toast('One thing at a time. Wait for the other job or stop it.'); return null; }
  let stopped = false, cutJob = 0; const say = (at: number, left: number | null, name = 'Following') => { if (!stopped) put({ job: { name, at, left, stop } }); };
  const stop = () => { stopped = true; if (cutJob) void player.remote.call('cancel', [cutJob]); quit(); put({ job: null }); };
  if (wait) quit();
  if (marks.length) kept = { id: c.id, mark: marks[marks.length - 1] };
  say(0, guessOf(c, what)); stopMarking(); player.pause();
  try {
    const from = footage(a), key = `${a.id}|${c.in.toFixed(2)}|${c.span.toFixed(2)}`, b = c.in + c.span;
    let cuts = cutsOf.get(key);
    if (!cuts) {
      const j = player.remote.call<number[]>('cuts', [a.id, c.in, b], ((v: number) => say(v * 0.12, null, 'Looking for cuts')) as never); cutJob = j.id;
      cuts = await j.then((x) => { cutsOf.set(key, x); return x; }, (e: Error) => { if (stopped) throw e; console.info('follow: could not look for cuts:', e.message); return []; }); cutJob = 0; // a look that failed is not kept: the next run tries again
    }
    if (stopped) return null;
    const r = await ask({ type: 'track', from, what, a: o.range?.[0] ?? c.in, b: o.range?.[1] ?? b, cuts, marks, effort: effort(what) }, (m) => {
      if (m.stage === 'fetch') say(0.12, null, 'Analyzing the video'); else if (m.stage === 'track') say(0.12 + 0.88 * (m.done / Math.max(1, m.total)), m.ms ? ((m.total - m.done) * m.ms) / 1000 : null);
    });
    if (r.type !== 'done' || stopped) return null;
    notePace(what, r.ms);
    const out: Result = { found: r.found, marks, ...choose(r.found, marks) };
    if (!out.picks.length && o.quiet) { o.quiet(true); return null; }
    if (!out.picks.length) throw new Error(what === 'face' ? 'No face was found in this clip.' : what === 'body' ? 'Nobody was found in this clip.' : what === 'hands' ? 'No hands were found in this clip.' : 'It could not be followed.');
    if (!o.range) { results.set(keyOf(a.id, what), out); put({ n: s.n + 1, ...(what === 'point' ? { pair: !!r.found.pair } : {}) }); kept = null; }
    return out;
  } catch (e) { const m = (e as Error).message; if (!stopped && m !== 'cancelled') toast(m, { bad: true }); return null; } finally { if (!stopped) put({ job: null }); }
};
/** Another person is meant from this moment on, or the thing was lost and is marked again. Faces need no new run. */
export const markAgain = async (c: Clip, m: Mark): Promise<Result | null> => {
  const r = resultOf(c), what = s.what, marks = [...(r?.marks ?? []).filter((q) => Math.abs(q.t - m.t) > 0.02), m].sort((a, b) => a.t - b.t);
  if (!r || (what !== 'face' && what !== 'hands')) return follow(c, marks);
  const out = { ...r, marks, ...choose(r.found, marks) }; results.set(keyOf(c.assetId!, what), out); stopMarking(); put({ n: s.n + 1 }); return out;
};
/** Which hand is chosen, and changing over to the other one. Both were followed. */
export const sideOf = (r: Result) => (r.picks.length ? r.found.people[r.picks[0].n].side : undefined);
export const otherHand = (c: Clip, side: Person['side']) => { const r = resultOf(c, 'hands'), picks = r ? pickSide(r.found, side) : []; if (!r || !picks.length) return; results.set(keyOf(c.assetId!, 'hands'), { ...r, marks: [], picks, unsure: [] }); put({ n: s.n + 1 }); };
/** Where the thing is at the playhead. */
export const spotNow = (c: Clip, part = s.part) => { const p = pathFor(c, part); if (!p?.t.length) return null; const t = fileTime(c), i = nearest(p.t, t); return Math.abs(p.t[i] - t) < 0.2 ? p.s[i] : null; };
export const onTimeline = (c: Clip, t: number) => clamp(timelineTime(c, t), c.start, clipEnd(c) - 0.01);
export const clipNow = (id: string | null) => findClip(get().project, id)?.clip ?? null;
