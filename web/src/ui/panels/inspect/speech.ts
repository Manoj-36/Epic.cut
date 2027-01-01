// The page's side of captions from speech: what can be done for each language, the one job that may run, and
// putting its words on the timeline. The work itself happens in ai/speech/worker.ts.
import { useSyncExternalStore } from 'react';
import { type Clip, type Project, clamp, clipEnd, findClip, mainTrack } from '../../../core/model.ts';
import { remove } from '../../../core/ops.ts';
import { type Fit, type Line, type Word, linesOf } from '../../../core/words.ts';
import type { FromSpeech, LangState, Stretch, ToSpeech } from '../../../ai/speech/protocol.ts';
import { appBase } from '../../player.ts';
import { isApple } from '../../home/offline.ts';
import { isPhone } from '../../home/apple.ts';
import { roomFor } from '../../../ai/speech/manifest.ts';
import { edit, get, player, settle } from '../../store.ts';
import { endWork, showWork } from '../../work.tsx';
import { langOf } from '../../../ai/speech/languages.ts';
import { NEWER, askNewer } from '../../newer.ts';
import { addCaps, capsOf, spotsFirst } from './captions.ts';
import { putPieces } from '../../../core/spots.ts';
import { prepare } from './spots.ts';
import { timelineOf } from './timing.ts';
import { Whole } from './whole.ts';

export type Scope = 'sel' | 'main' | 'all';
export interface Job { id: number; lang: string; stage: 'fetch' | 'open' | 'hear'; done: number; total: number; lines: Line[]; one: string | null } // `one`: the caption that is being heard again
interface S { langs: LangState[] | null; job: Job | null }

let s: S = { langs: null, job: null };
const subs = new Set<() => void>(), put = (p: Partial<S>) => {
  s = { ...s, ...p }; for (const f of subs) f(); if (!('job' in p)) return; const j = s.job; player.tight('speech', !!j);
  if (j) showWork({ id: 'speech', say: j.one ? 'Listening again' : `${langOf(j.lang).name} captions`, at: null, live: wholeNow, stop: stopSpeech, hide: true, note: 'You can go on editing.' }); else endWork('speech');
};
export const useSpeech = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => s);
export const speechState = () => s;

// ---------- which sound ----------

/** Clips in which somebody may speak. Library music, muted and frozen clips are left out, and reversed ones: speech played backwards is not speech. */
export const talking = (p: Project, scope: Scope, sel: string[]): Clip[] => {
  const can = (c: Clip) => { const a = p.assets.find((x) => x.id === c.assetId); return !!a && !a.builtin && (a.hasAudio || a.kind === 'audio') && !c.muted && !c.still && !c.reverse && (c.kind === 'audio' || c.kind === 'video'); };
  const main = mainTrack(p);
  return p.tracks.filter((t) => !t.muted && (scope !== 'main' || t === main)).flatMap((t) => t.clips).filter((c) => can(c) && (scope !== 'sel' || sel.includes(c.id)));
};

/** Each second of a file is heard once, even when a clip was cut into many or used twice. */
export const stretches = (cs: Clip[]): Stretch[] => {
  const out: Stretch[] = [];
  for (const c of [...cs].sort((a, b) => (a.assetId! < b.assetId! ? -1 : a.assetId! > b.assetId! ? 1 : a.in - b.in))) {
    const last = out[out.length - 1];
    if (last && last.asset === c.assetId && c.in <= last.to + 0.5) last.to = Math.max(last.to, c.in + c.span); else out.push({ asset: c.assetId!, from: c.in, to: c.in + c.span });
  }
  // What is seen first is heard first.
  const first = (x: Stretch) => Math.min(...cs.filter((c) => c.assetId === x.asset && c.in < x.to && c.in + c.span > x.from).map((c) => c.start));
  return out.sort((a, b) => first(a) - first(b));
};

/** Words in source time to caption lines on the timeline, through every clip that plays them, at any speed. */
export const placeWords = (cs: Clip[], heard: { asset: string; words: Word[] }[], fit?: Fit): Line[] => {
  const out: Line[] = [];
  let run: Word[] = [], end: Clip | null = null;
  const flush = () => { out.push(...linesOf(run, fit)); run = []; };
  for (const c of [...cs].sort((a, b) => a.start - b.start)) {
    // A sentence goes on over a cut only when the sound does.
    if (!end || end.assetId !== c.assetId || Math.abs(clipEnd(end) - c.start) > 0.05 || Math.abs(end.in + end.span - c.in) > 0.3) flush();
    for (const h of heard) if (h.asset === c.assetId) for (const w of h.words) {
      const m = (w.start + w.end) / 2; if (m < c.in || m >= c.in + c.span) continue;
      const a = timelineOf(c, clamp(w.start, c.in, c.in + c.span))!, b = timelineOf(c, clamp(w.end, c.in, c.in + c.span))!;
      run.push({ ...w, start: a, end: Math.max(a, b) });
    }
    end = c;
  }
  flush();
  return out.sort((a, b) => a.start - b.start);
};

// ---------- how far it is ----------

const RATE = 'epic.captions.rate';
/** Seconds of work for a second of sound: what was measured here the last time, else a guess for the device. */
const rateOf = (lang: string) => { try { const v = Number(JSON.parse(localStorage.getItem(RATE) ?? '{}')[lang]); if (v > 0.02 && v < 30) return v; } catch { /* private window */ } return { low: 3, mid: 1.6, high: 0.8 }[player.device?.tier ?? 'mid']; };
const learnRate = (lang: string, v: number) => { try { localStorage.setItem(RATE, JSON.stringify({ ...JSON.parse(localStorage.getItem(RATE) ?? '{}'), [lang]: +v.toFixed(3) })); } catch { /* private window */ } };
let whole: Whole | null = null;
/** The one bar of the running job, 0 to 0.99. Ask it as often as the screen is drawn. */
export const wholeNow = () => whole?.at(performance.now()) ?? 0;

// ---------- the worker ----------

let w: Worker | null = null, bye = 0, jobs = 0, on: ((m: FromSpeech) => void) | null = null;
const send = (m: ToSpeech, tr: Transferable[] = []) => w?.postMessage(m, tr);
const LESS = 'epic.hear.less', less = (now?: true) => { try { if (now) localStorage.setItem(LESS, '1'); return !!localStorage.getItem(LESS); } catch { return false; } };
/** Memory a browser tab can be expected to give a model on this device. A guess: iPhones tell nothing and close tabs that take
 *  too much, others tell their memory roughly, and for the rest the device class has to do. */
const memory = () => { const d = player.device, gb = d?.memory ?? { low: 2, mid: 4, high: 8 }[d?.tier ?? 'mid']; return Math.min(less() ? 1200 : 9999, roomFor({ apple: isApple(), phone: isPhone(), gb })); };
const wake = () => {
  clearTimeout(bye);
  if (w) return;
  w = new Worker(new URL('../../../ai/speech/worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = async (e: MessageEvent<FromSpeech>) => {
    const m = e.data;
    if (m.type === 'seen') { put({ langs: m.langs }); rest(); } else if (m.type === 'less') less(true); else if (m.type === 'need') {
      const r = await player.piece(m.asset, m.from, m.to).catch(() => null);
      send({ type: 'sound', n: m.n, x: r?.x ?? null, rate: r?.rate ?? 48000, skip: r?.skip ?? 0 }, r ? [r.x.buffer] : []);
    } else { if (m.type === 'failed') void askNewer(); on?.(m); }
  };
  w.onerror = (e) => { const f = on, id = jobs; quit(); void askNewer().then((old) => f?.({ type: 'failed', id, message: old ? NEWER : 'Listening stopped. Try again.' })); console.error('speech', e.message); };
  send({ type: 'look', base: appBase(), memoryMB: memory(), tight: isApple() || (player.device?.tier ?? 'mid') !== 'high' });
};
const quit = () => { clearTimeout(bye); w?.terminate(); w = null; };
globalThis.addEventListener?.('pagehide', () => { clearTimeout(bye); w?.terminate(); }); globalThis.addEventListener?.('pageshow', (e) => { if ((e as PageTransitionEvent).persisted) { const f = on, id = jobs; quit(); f?.({ type: 'failed', id, message: 'Listening stopped. Try again.' }); } }); // its memory is needed by the page that comes next
/** Memory taken for a model only comes back when its worker ends. Soon on small devices, a little later on others, in case another line is tried. */
const rest = () => { clearTimeout(bye); if (!s.job) bye = window.setTimeout(() => { if (!s.job) quit(); }, isApple() || player.device?.tier === 'low' ? 4000 : 45000); };
/** Finds out which languages work here. Costs a small file, no model. */
export const lookUp = () => { if (!s.langs && !w) wake(); };
export const forgetModel = (id: string) => { wake(); send({ type: 'forget', model: id }); };

const run = (lang: string, st: Stretch[], careful: boolean, one: string | null, words: (stretch: number, ws: Word[]) => Line[]): Promise<boolean> => new Promise((ok, no) => {
  wake();
  const id = ++jobs;
  put({ job: { id, lang, stage: 'open', done: 0, total: 1, lines: [], one } });
  const sound = st.reduce((n, x) => n + x.to - x.from, 0); let began = 0;
  whole = null; const see = (m: { stage: Job['stage']; done: number; total: number }) => { (whole ??= new Whole(m.stage === 'fetch' ? m.total : 0, sound, rateOf(lang))).report(m); if (m.stage === 'hear') began ||= performance.now(); };
  const end = () => { on = null; stopJob = null; whole = null; put({ job: null }); rest(); };
  on = (m) => {
    if (!s.job || !('id' in m) || m.id !== id) return;
    if (m.type === 'stage') see(m);
    if (m.type === 'stage') put({ job: { ...s.job, stage: m.stage, done: m.done, total: m.total } });
    else if (m.type === 'words') put({ job: { ...s.job, lines: words(m.stretch, m.words) } });
    else if (m.type === 'end') { if (began && sound > 3) learnRate(lang, (performance.now() - began) / 1000 / sound); end(); ok(true); } else if (m.type === 'failed') { end(); no(new Error(m.message)); }
  };
  // A model in the middle of a step hears nothing, so stopping means ending the worker. Downloaded parts are kept.
  // The new one looks at once how much is still to be downloaded.
  stopJob = () => { quit(); end(); wake(); ok(false); };
  send({ type: 'start', id, lang, stretches: st, careful });
});
let stopJob: (() => void) | null = null;
export const stopSpeech = () => stopJob?.();

/** Writes captions for the clips in `scope`. Everything arrives as one step to undo. What was heard before a stop or a failure is kept. */
export const generate = async (o: { lang: string; scope: Scope; fit?: Fit; replace: boolean }): Promise<{ made: number; finished: boolean; heard: boolean }> => {
  const ids = talking(get().project, o.scope, get().sel).map((c) => c.id), now = () => ids.map((i) => findClip(get().project, i)?.clip).filter((c): c is Clip => !!c && !c.reverse);
  const st = stretches(now()), heard = st.map((x) => ({ asset: x.asset, words: [] as Word[] }));
  let finished = false, wrong: unknown = null, reached = 0;
  try { finished = await run(o.lang, st, false, null, (i, ws) => { heard[i].words.push(...ws); reached = i; return placeWords(now(), heard, o.fit); }); } catch (e) { wrong = e; }
  const lines = placeWords(now(), heard, o.fit), look = spotsFirst();
  let made = 0;
  if (lines.length) {
    // Where each word goes is settled first, so that everything arrives as one step to undo.
    const pieces = look ? await prepare(lines, look) : null;
    edit((p) => {
      if (o.replace) {
        // Only what was listened to is replaced, so stopping early does not wipe the rest.
        const upTo = heard[reached].words.at(-1)?.end ?? 0, seen = now().filter((c) => { const i = st.findIndex((x) => x.asset === c.assetId && c.in >= x.from - 1e-6 && c.in < x.to); return finished || i < reached || (i === reached && c.in < upTo); });
        const until = (c: Clip) => (finished || !(st[reached].asset === c.assetId && c.in + c.span > upTo) ? clipEnd(c) : timelineOf(c, clamp(upTo, c.in, c.in + c.span))!);
        remove(p, capsOf(p).filter((q) => seen.some((c) => q.start < until(c) - 0.05 && clipEnd(q) > c.start + 0.05)).map((q) => q.id));
      }
      made = pieces ? putPieces(p, pieces, look!, new Set()).length : addCaps(p, lines).length;
    });
    settle();
  }
  if (wrong) throw wrong;
  return { made, finished, heard: lines.length > 0 };
};

/** The clip whose speech a caption belongs to: on the main track when it speaks there. */
export const speakerOf = (p: Project, c: Clip): Clip | null => {
  const mid = c.start + c.dur / 2, over = (q: Clip) => q.start <= mid && clipEnd(q) > mid;
  return talking(p, 'main', []).find(over) ?? talking(p, 'all', []).find(over) ?? null;
};
/** Hears one caption again, searching harder. Its place in time stays, only the words change. Returns what changed. */
export const again = async (id: string, lang: string): Promise<'changed' | 'same' | 'nothing' | 'stopped'> => {
  const p = get().project, c = findClip(p, id)?.clip, from = c && speakerOf(p, c);
  if (!c || !from) return 'nothing';
  const src = (t: number) => from.in + (from.curve ? ((t - from.start) / from.dur) * from.span : (t - from.start) * (from.span / from.dur));
  // With a speed curve the straight line is only near, so take more on both sides; words outside the caption are dropped below.
  const pad = from.curve ? 2 : 0.35, a = Math.max(from.in, src(Math.max(from.start, c.start)) - pad), b = Math.min(from.in + from.span, src(Math.min(clipEnd(from), clipEnd(c))) + pad), words: Word[] = [];
  const done = await run(lang, [{ asset: from.assetId!, from: a, to: b }], true, id, (_i, ws) => { words.push(...ws); return []; });
  if (!done) return 'stopped';
  const mine = placeWords([from], [{ asset: from.assetId!, words }]).flatMap((l) => l.words!).filter((x) => { const m = (x.start + x.end) / 2; return m >= c.start - 0.05 && m <= clipEnd(c) + 0.05; });
  if (!mine.length) return 'nothing';
  const text = mine.map((x) => x.text).join(' '), before = findClip(get().project, id)?.clip;
  if (!before) return 'stopped';
  const same = before.text!.text === text;
  edit((q) => { const t = findClip(q, id)!.clip; t.text!.text = text; t.words = mine.map((x) => ({ ...x, start: x.start - t.start, end: x.end - t.start })); }); settle();
  return same ? 'same' : 'changed';
};
