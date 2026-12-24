// State of the two framing tools. Nothing is written into the project until Done, so each is one step to undo and Cancel costs nothing.
import { useSyncExternalStore } from 'react';
import { type Clip, type Project, assetOf, clipEnd, findClip, sourceTime } from '../../core/model.ts';
import { type Box, type How, NONE, QUICK, type Shift, ZOOM, coverAll, detailShot, fitOver, ghost, lineUp, matchCut, matchRun, runAt, sharpest, shotBefore } from '../../core/framing.ts';
import { inPicture, onCanvas } from '../../core/follow.ts';
import { ask, footage } from '../track/track.ts';
import { edit, get, player, previewAs, select, set, settle, showPreview, toast } from '../store.ts';

interface S { id: string; t: number; spot: [number, number] | null; zoom: number; how: How; shift: Shift; veil: number; busy: boolean; /** Shots that can be lined up together, how many are taken, and the one looked at. */ row: string[]; whole: boolean; n: number; at: number }
let s: S = { id: '', t: 0, spot: null, zoom: 2.5, how: 'short', shift: NONE, veil: 0.5, busy: false, row: [], whole: false, n: 0, at: 0 }, run = 0;
const subs = new Set<() => void>();
export const framing = () => s;
export const useFraming = <T,>(f: (s: S) => T): T => useSyncExternalStore((g) => { subs.add(g); return () => { subs.delete(g); }; }, () => f(s));
const picture = (c?: Clip | null) => !!c && (c.kind === 'video' || c.kind === 'image');

/** The stage shows what Done would make of the project, from the entered values. */
export const show = () => {
  const { id, t, spot, zoom, shift, veil } = s, mode = get().mode;
  previewAs.f = mode === 'match' && s.whole ? null : mode === 'match' ? (p) => ghost(p, id, shift, veil) : mode === 'detail' && spot ? (p) => { const q = structuredClone(p); return detailShot(q, id, t, spot, zoom, 'clip') ? q : p; } : null; showPreview();
};
export const put = (o: Partial<S>) => { s = { ...s, ...o }; for (const f of subs) f(); show(); };

/** Rounded down to what the number beside the slider shows, so that it never claims more than stays sharp. */
export const tenth = (v: number) => Math.floor(v * 10 + 0.01) / 10;
export const startDetail = (c: Clip) => {
  if (!picture(c)) return; player.pause(); if (player.time < c.start || player.time >= clipEnd(c)) player.seek(c.start + 0.001);
  put({ id: c.id, t: player.time, spot: null, zoom: Math.max(ZOOM[0], tenth(Math.min(2.5, sharpest(get().project, c)))), how: 'short' }); set({ mode: 'detail', sheet: null });
};
/** A tap on the stage, in project pixels. */
export const aimAt = (x: number, y: number) => {
  const p = get().project, c = findClip(p, s.id)?.clip, a = c && assetOf(p, c), q = c && inPicture(p, c, [x, y, 1, 1, 0], s.t); if (!c || !a || !q) return;
  if (q[0] < 0 || q[1] < 0 || q[0] > a.width || q[1] > a.height) { toast('Tap inside the picture.'); return; }
  put({ spot: [q[0], q[1]] });
};
export const startMatch = (c: Clip, chosen: string[] = [], whole = false) => {
  const a = shotBefore(get().project, c.id); if (!a || !picture(a) || !picture(c)) { toast('Choose a cut with a picture on both sides.'); return; }
  player.pause(); select(c.id); player.seek(c.start + 0.001); const r = runAt(get().project, c.id, chosen); put({ id: c.id, t: c.start, shift: NONE, veil: 0.5, busy: false, row: r.shots.map((q) => q.id), n: r.n, whole: whole && r.n > 2, at: 0 }); set({ mode: 'match', sheet: null });
};
export const cancel = () => { run++; set({ mode: 'none' }); };
export const done = () => {
  const { id, t, spot, zoom, how, shift } = s, mode = get().mode; let made: string | null = null; run++; settle();
  if (mode === 'detail' && spot) edit((p) => { made = detailShot(p, id, t, spot, zoom, how); return made ? undefined : false; });
  if (mode === 'match') edit((p) => (matchCut(p, id, shift) ? undefined : false));
  settle(); set({ mode: 'none' }); if (made) { select(made); const c = findClip(get().project, made)!.clip; player.seek(c.start + 0.02); }
};
const largest = async (p: Project, c: Clip, t: number, what: 'face' | 'body'): Promise<Box | null> => {
  const f = assetOf(p, c); if (!f) return null; const r = await ask({ type: 'find', from: footage(f), what, t: sourceTime(c, t), side: 640 }); if (r.type !== 'found' || !r.boxes.length) return null;
  const [x, y, X, Y] = r.boxes.reduce((m, q) => ((q[2] - q[0]) * (q[3] - q[1]) > (m[2] - m[0]) * (m[3] - m[1]) ? q : m)), q = onCanvas(p, c, [(x + X) / 2, (y + Y) / 2, X - x, Y - y, 0], t); return q && [q[0] / p.width, q[1] / p.height, q[2] / p.width, q[3] / p.height];
};
const failed = (e: unknown) => toast((e as Error).message === 'busy' ? 'Something is being followed right now. Try again when it is done.' : (e as Error).message, { bad: true });
/** Looks for a face, then a person, in both pictures and lays the largest over each other. */
export const auto = async () => {
  const p = get().project, b = findClip(p, s.id)?.clip, a = b && shotBefore(p, b.id); if (!a || !b || s.busy) return; const mine = ++run; put({ busy: true });
  try {
    let hit: Shift | null = null;
    for (const what of ['face', 'body'] as const) { const x = await largest(p, a, clipEnd(a) - 1 / (p.fps || 30), what), y = x && (await largest(p, b, b.start, what)); if (mine !== run) return; if (x && y) { hit = fitOver(x, y); break; } }
    if (hit) put({ shift: hit }); else toast('No person found in both pictures. Drag the picture and set its size by hand.');
  } catch (e) { if (mine === run) failed(e); } finally { if (mine === run) put({ busy: false }); }
};
/** Ends the looking. What was found so far is thrown away: a run is lined up whole or not at all. */
export const stop = () => { run++; put({ busy: false, at: 0 }); };
/** Lines up every cut of the chosen run in one go, as one step to undo. */
export const allCuts = async () => {
  const p = get().project, ids = s.row.slice(0, s.n), shots = ids.map((id) => findClip(p, id)?.clip); if (s.busy || shots.length < 2 || shots.some((c) => !c)) return;
  const cs = shots as Clip[], mine = ++run, known = new Map<string, Box | null>(); put({ busy: true, at: 0 });
  const look = async (i: number, what: 'face' | 'body', end: boolean) => {
    const c = cs[i], quick = c.dur <= QUICK || c.kind === 'image' || c.still, key = `${i}|${what}|${quick ? '' : end}`; if (mine !== run) throw new Error('stopped');
    if (!known.has(key)) known.set(key, await largest(p, c, quick ? c.start + c.dur / 2 : end ? clipEnd(c) - 1 / (p.fps || 30) : c.start, what)); if (mine !== run) throw new Error('stopped'); return known.get(key)!;
  };
  try {
    const found = await lineUp(cs.length, look, (at) => { if (mine === run) put({ at }); }); if (mine !== run) return;
    const miss = found.flatMap((q, i) => (q ? [] : [i + 1])), { by, whole } = coverAll(p, cs, found), got = found.length - miss.length;
    if (got < 2 || (got === 2 && found[1] === NONE)) { toast('No person found in these shots. Line them up one cut at a time.'); return; }
    settle(); let n = 0; edit((q) => { n = matchRun(q, ids, found, by); return n ? undefined : false; }); settle(); set({ mode: 'none' }); player.seek(cs[0].start + 0.001);
    toast(`${miss.length ? `${got} of ${ids.length} shots lined up. Nobody found in shot ${miss.join(', ')}.` : n ? `All ${ids.length} shots lined up.` : 'These shots were lined up already.'}${whole ? '' : ' An edge may show in some.'}`);
  } catch (e) { if (mine === run) failed(e); } finally { if (mine === run) put({ busy: false }); }
};
