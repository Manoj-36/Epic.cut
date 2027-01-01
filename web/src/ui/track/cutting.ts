// Cutting something out, without the screen: which clip is being worked on, its points, what is kept on the picture in
// view, and the run through the clip. The panel (cut.tsx) and the picture with the points on it (CutStage.tsx) show this.
import { useSyncExternalStore } from 'react';
import { type Clip, type Project, type Taps, assetOf, clamp, clipEnd, findClip, mainTrack, timelineTime } from '../../core/model.ts';
import type { CutSize } from '../../ai/track/protocol.ts';
import { readMatte } from '../../engine/matte.ts';
import { doing, dropCut, holdCut } from '../home/stops.ts';
import type { Held, Shape } from '../../ai/track/protocol.ts';
import { isPhone } from '../phone.ts';
import { addExtra, edit, get, player, previewAs, settle, set, showPreview, subscribe, toast } from '../store.ts';
import { type Ground, type Outline, outlineAt, outlineOf } from './outline.ts';
import { bringTool, toolHere } from './ready.ts';
import { type Points, changed, markAt, near, noPoints } from './points.ts';
import { begun as chipBegun, chipHere, noteTime, noteTrouble, said as chipSaid, twoBegun } from './chip.ts';
import { NEWER, askNewer } from '../newer.ts';
import { again as onceMore, ask, onChip, clipNow, fileTime, footage, idle, notePace, paces, put, quit, trackState } from './track.ts';

export type Tool = 'keep' | 'drop' | 'frame';
interface S {
  id: string | null; // the clip whose points are being set
  pts: Points; from: Taps[]; // from: the points its present cut-out was made with
  tool: Tool; brush: boolean; ground: Ground; sel: number | null; // sel: the chosen point of the picture in view
  seen: (Outline & { t: number }) | null;
  way: boolean; // the first question is open: Auto, or Custom with points of one's own
  fresh: string | null; // a clip that was just cut out and waits for the choice where the result goes
  busy: boolean; guess: 'no' | 'looking' | 'found' | 'none'; fetch: number | null;
  still: boolean; // the picture itself has arrived
  wrong: false | 'failed' | 'old'; // the last look failed, so nothing is known about what is kept; old: because the page is older than its files
}
const REST: S = { id: null, pts: noPoints(), from: [], tool: 'keep', brush: false, ground: 'dim', sel: null, seen: null, busy: false, guess: 'no', fetch: null, still: false, fresh: null, way: false, wrong: false };
let s = REST;
/** The points the tool set by itself when it opened. They are not shown: somebody who never tapped takes them for leftovers of another project. */
const own = new Set<string>(); const placeOf = (q: readonly number[]) => `${q[0].toFixed(2)},${q[1].toFixed(2)},${q[2]}`;
export const byItself = (q: readonly number[]) => own.has(placeOf(q));
const subs = new Set<() => void>();
export const say = (p: Partial<S>) => { s = { ...s, ...p }; for (const f of subs) f(); };
export const useCut = <T,>(f: (s: S) => T): T => useSyncExternalStore((g) => { subs.add(g); return () => { subs.delete(g); }; }, () => f(s));
export const cutState = () => s;

const SIZE: CutSize = 0; // the worker chooses
export const isStill = (c: Clip) => c.kind === 'image' || c.still;
export const timeIn = (c: Clip, t = player.time) => (c.kind === 'image' ? 0 : fileTime(c, t));
export const tolOf = (c: Clip) => near(assetOf(get().project, c)?.fps || 30);
const inClip = (c: Clip, t: number) => c.kind === 'image' || (t > c.in - 0.02 && t < c.in + Math.max(c.span, 0.02) + 0.02);
/** Points on pictures that this clip shows. A clip cut in two keeps all points in both halves. */
export const marksIn = (c: Clip, l: Taps[]) => l.filter((m) => inClip(c, m.t));
export const goTo = (c: Clip, t: number) => { player.pause(); player.seek(clamp(timelineTime(c, t) + 1e-4, c.start, clipEnd(c) - 1e-3)); };

// ---------- the outline of a finished cut-out ----------

let open: { id: string; m: ReturnType<typeof readMatte> } | null = null;
const stored = async (c: Clip, t: number): Promise<Outline | null> => {
  const b = c.matte && player.blobs.get(c.matte), a = assetOf(get().project, c); if (!b || !a) return null;
  const o = open?.id === c.matte ? open! : (open = { id: c.matte!, m: readMatte(b) });
  return outlineAt(await o.m, t, a.width, a.height);
};
/** Times at which the model was unsure, by outline. Known until the page closes. */
const unsure = new Map<string, number[]>();
export const weakOf = (c: Clip) => (c.matte ? marksIn(c, (unsure.get(c.matte) ?? []).map((t) => ({ t, taps: [] }))).map((m) => m.t) : []);

// ---------- setting points ----------

let shown: { at: Taps; t: number; prior: string | undefined } | null = null; // the question the outline in view answers
const drafts = new Map<string, { pts: Points; from: Taps[] }>(); // left without finishing, for coming back while the project is open
/** While points are set the engine shows the bare picture: whole, upright and without any look. */
const bare = (id: string) => (p: Project): Project => {
  const c = findClip(p, id)?.clip, a = c && assetOf(p, c); if (!c || !a) return p;
  return { ...p, width: a.width, height: a.height, bg: { ...p.bg, type: 'color', color: '#000000' }, tracks: [{ ...mainTrack(p), hidden: false, clips: [{ ...c, kf: {}, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, flipH: false, flipV: false, fit: 'contain', crop: { l: 0, t: 0, r: 0, b: 0 }, mask: { ...c.mask, shape: 'none' }, chroma: { ...c.chroma, on: false }, cutout: false, matte: undefined, blend: 'normal', trans: null, effect: '', animIn: '', animOut: '', animLoop: '', motion: undefined }] }] };
};
export const startCut = (c: Clip) => {
  if (trackState().job) return; player.pause();
  if (player.time < c.start || player.time >= clipEnd(c)) player.seek(clamp(player.time, c.start + 0.001, clipEnd(c) - 0.02));
  const d = drafts.get(c.id), from = c.matte ? c.cutMarks ?? [] : [];
  say({ ...REST, brush: s.brush, ground: s.ground, id: c.id, ...(d && !changed(d.from, from).length ? d : { pts: noPoints(from), from, way: !from.length }) });
  previewAs.f = bare(c.id); showPreview(); void look();
};
/** Leaves the points. They wait for the next time unless `forget`. */
export const stopCut = (forget = false) => {
  if (!s.id) return;
  if (forget) drafts.delete(s.id); else if (s.pts.past.length) drafts.set(s.id, { pts: s.pts, from: s.from });
  say({ ...REST, brush: s.brush, ground: s.ground }); previewAs.f = null; showPreview();
};
/** Points belong to one clip of one project: with another project all of them are gone, and so is a run that still works on the old one. */
let mine = get().project.id; subscribe(() => {
  const id = get().project.id; if (id === mine) return; mine = id;
  drafts.clear(); unsure.clear(); shown = null; open = null; previewAs.f = null; s = { ...REST, brush: s.brush, ground: s.ground }; for (const f of subs) f();
  const j = trackState().job; if (j) { j.stop(); toast(`${j.name === 'Cutting out' ? 'The cut-out' : j.name} was stopped, because another project was opened.`); }
});
export const setPoints = (pts: Points, more: Partial<S> = {}) => { say({ pts, ...more, ...(pts.past.length ? { way: false } : {}) }); void look(); };
export const hereOf = (c: Clip, l = s.pts.marks) => markAt(l, timeIn(c), tolOf(c));
/** Undo and redo lead to the picture they change. */
export const stepPoints = (c: Clip, to: Points) => { if (to === s.pts) return; const t = changed(s.pts.marks, to.marks)[0]; if (t !== undefined && Math.abs(t - timeIn(c)) > tolOf(c) && inClip(c, t)) goTo(c, t); setPoints(to, { sel: null }); };

/** The first picture that was marked says what the thing is; all others only correct. An outline from before points were kept can only be corrected. */
const correcting = (m: Taps) => m !== s.pts.marks[0] || !s.from.length;
/** What the buttons offer: the time from which on a new run is needed, and whether only that part can be done again. */
export const plan = (c: Clip): { from: number | null; part: boolean; whole: boolean } => { const d = changed(s.from, s.pts.marks), first = s.from[0]; if (!c.matte || isStill(c)) return { from: null, part: false, whole: true }; const same = !first || !d.some((t) => Math.abs(t - first.t) < 1e-3); return { from: d[0] ?? null, part: !!d.length && !!s.pts.marks.length && same, whole: !!d.length && !!first }; };

/** Shows what is kept on the picture in view. While one look runs, only the last wish waits. */
export const look = async (again = 0): Promise<void> => {
  if (s.busy || !s.id) return; const id = s.id; let retry = false; say({ busy: true, wrong: false });
  const stage = (m: { stage: string; done: number; total: number }) => { if (s.id === id) say({ fetch: m.stage === 'fetch' && m.done < m.total ? m.done / m.total : null }); };
  try {
    // The tool's files come by themselves as soon as a project is open. If they are still on their way, this waits for the same ones.
    if (!toolHere()) await bringTool((v) => { if (s.id === id) say({ fetch: v }); }); if (s.id === id) say({ fetch: null });
    await idle();
    for (;;) {
      const c = clipNow(id), a = c && assetOf(get().project, c); if (!c || !a || s.id !== id) return;
      const t = timeIn(c), pts = s.pts, at = hereOf(c), still = () => { const q = clipNow(id); return s.id === id && s.pts === pts && !!q && Math.abs(timeIn(q) - t) < 1e-3; };
      if (at && s.seen && shown?.at === at && shown.t === t && shown.prior === c.matte) { /* already in view */ } else if (at) {
        const other = pts.marks.filter((m) => m !== at), old = c.matte && correcting(at) ? player.blobs.get(c.matte) : undefined; // one tap then changes what is kept there already
        const r = await ask({ type: 'peek', from: footage(a), at, size: SIZE, ...(old ? { prior: { matte: old } } : at !== pts.marks[0] ? { prior: { marks: other } } : {}) }, stage);
        if (s.id !== id) return; if (r.type === 'peeked' && (still() || (hereOf(c) && Math.abs(timeIn(clipNow(id)!) - t) < 1e-3))) { shown = { at, t, prior: c.matte }; say({ seen: { ...outlineOf(r), t }, fetch: null }); }
      } else if (!pts.marks.length && !pts.past.length && s.guess === 'no') {
        say({ guess: 'looking', seen: null }); let taps: Taps['taps'] = [];
        try { const r = await ask({ type: 'suggest', from: footage(a), t }, stage); if (r.type === 'suggested') taps = r.taps; } catch (e) { if ((e as Error).message === 'cancelled') return; if ((e as Error).message === NEWER) throw e; } // without a suggestion a tap does it
        if (s.id !== id) return;
        if (taps.length && !s.pts.marks.length && !s.pts.past.length) { own.clear(); for (const q of taps) own.add(placeOf(q)); say({ guess: 'found', pts: noPoints([{ t, taps }]) }); } else say({ guess: taps.length ? 'no' : 'none' });
        continue;
      } else if (c.matte) { const o = await stored(c, t); if (s.id !== id) return; if (still()) say({ seen: o && { ...o, t } }); } else say({ seen: null });
      if (still()) break;
    }
  } catch (e) {
    const why = (e as Error).message; if (s.id !== id || why === 'cancelled') return; console.warn('look', e); shown = null; if (again || why === NEWER) noteTrouble(why); const full = /out of memory/i.test(why);
    // Once more from the start, and in the plainest way, before anybody is told. Without memory twice: the second time after a pause, the third time in the plainest way.
    if (again < (full ? 2 : 1) && why !== NEWER) { retry = true; await onceMore(why); return; }
    const old = why === NEWER || (await askNewer()); if (s.id === id) say({ wrong: old ? 'old' : 'failed', seen: null });
  } finally { if (s.id === id) say({ busy: false, fetch: null }); if (retry) void look(again + 1); }
};

// ---------- the run ----------

/** Seconds a run will take, from the last one on this device. */
export const guessOf = (c: Clip, from?: number) => { const ms = paces().cut, a = assetOf(get().project, c); return ms && a && !isStill(c) ? Math.min(a.fps || 30, 31) * (from === undefined ? c.span : Math.max(0, c.in + c.span - from)) * ms / 1000 : null; };
export interface Made { id: string; name: string; gone: number; looked: number; weak: number[] }

/** Finished stretches of a running cut-out are shown right away, by handing the engine a variant of the project. */
const parts = (id: string) => {
  const l: { from: number; to: number; id: string }[] = []; let on = '', n = 0;
  const now = () => { const c = clipNow(id); if (!c) return ''; const t = timeIn(c); return l.findLast((q) => t >= q.from - 1e-3 && t <= q.to + 1e-3)?.id ?? ''; };
  const show = (p: Project): Project => (on ? { ...p, tracks: p.tracks.map((k) => (k.clips.some((c) => c.id === id) ? { ...k, clips: k.clips.map((c) => (c.id === id ? { ...c, cutout: true, matte: on } : c)) } : k)) } : p);
  const turn = () => { if (previewAs.f && previewAs.f !== show) return; const q = now(); if (q !== on || (q && !previewAs.f)) { on = q; previewAs.f = q ? show : null; showPreview(); } }, off = player.subscribe(turn);
  return {
    add: async (from: number, to: number, b: Blob) => { const x = { id: `part-${id}-${n++}`, kind: 'matte' as const, name: 'part', size: b.size }; try { await player.giveExtra(x, new File([b], 'part')); } catch { return; } l.push({ from, to, id: x.id }); turn(); },
    end: () => { off(); if (previewAs.f === show) { previewAs.f = null; showPreview(); } for (const q of l) player.blobs.delete(q.id); l.length = 0; },
  };
};

const keyOf = (c: Clip, use: Taps[]) => JSON.stringify([c.assetId, c.in, c.span, use]);
/** Cuts the thing out through the clip and stores the outline. `from`: pictures before that time keep the outline they have. `back`: goes on with a run that the closing of the page cut short. */
export const cutThrough = async (c: Clip, marks: Taps[], from?: number, back?: Held): Promise<Made | null> => {
  const a = assetOf(get().project, c), use = marksIn(c, marks); if (!a || !use.length) return null; if (trackState().job) { toast('One thing at a time. Wait for the other job or stop it.'); return null; }
  let stopped = false; const show = parts(c.id), stop = () => { stopped = true; doing(''); dropCut(); show.end(); quit(); put({ job: null }); }, tell = (at: number, left: number | null, name = 'Cutting out') => { if (stopped) return; put({ job: { name, at, left, stop, cut: c.id } }); doing(`Cut out, at ${Math.round(at * 100)}%`); };
  const key = keyOf(c, use), project = get().project.id; if (back?.key !== key) back = undefined;
  tell(back?.at ?? 0, guessOf(c, from)); await idle(); // The preview gives back what it does not need right now.
  if (stopped) return null; if (player.device?.tier !== 'high') await player.remote.call('rest').catch(() => {});
  const old = from !== undefined && c.matte ? player.blobs.get(c.matte) : undefined;
  let sofar: Held | undefined; const go = (first: Taps[], proof?: Shape, one?: number) => ask({ type: 'cut', from: footage(a), a: c.in, b: c.in + (c.still ? 0.02 : c.span), marks: first, size: SIZE, every: 0, ...(proof ? { proof } : {}), ...(one ? { one } : {}), ...(old ? { keepBefore: { t: from!, matte: old } } : back ? { back } : {}) },
    (m) => { if (m.stage === 'track') tell(m.done / m.total, m.ms ? ((m.total - m.done) * m.ms) / 1000 : null); }, (m) => { if (stopped) return; if (m.type === 'part') void show.add(m.from, m.to, m.matte); else { sofar = { ...m.held, key }; holdCut({ project, clip: c.id, held: sofar }); } });
  /** On the graphics chip, alone in its worker. Null: it is not there or no help, and the processor does it. */
  const quick = async () => {
    if (isStill(c) || !(await chipHere())) return null; const [m, ...rest] = use, known = chipSaid() === 'gpu'; let first = use, proof: Shape | undefined, one: number | undefined;
    // What a single tap means is found out by the processor's tools, and on the first run so is what the chip must see.
    if (!known || (m.taps[0]?.[2] === 1 && !m.taps.some((q) => q[2] > 1))) { const r = await ask({ type: 'peek', from: footage(a), at: m, size: SIZE }); if (r.type !== 'peeked') return null; first = [{ ...m, taps: r.meant }, ...rest]; one = r.one; if (!known) proof = r; }
    if (stopped) return null; onChip(true); const over = chipBegun();
    try { const r = await go(first, proof, one); over(); chipSaid('gpu'); return r; } catch (e) { over(); if (stopped || (e as Error).message === 'cancelled') throw e; console.info('cut-out goes on without the graphics chip:', String(e).slice(0, 160)); chipSaid('cpu'); return null; } finally { onChip(false); }
  };
  const start = performance.now(); let fast = false;
  try {
    let r = await quick(); fast = !!r; if (!r && !stopped) { const over = twoBegun(); try { for (let tries = 0; !r; tries++) try { r = await go(use); } catch (e) {
      // Once more in the plainest way, from where it was. Without memory twice, as above.
      const why = (e as Error).message; if (stopped || why === 'cancelled' || why === NEWER || /^(This (video|picture)|There is n|"|busy)/.test(why) || tries >= (/out of memory/i.test(why) ? 2 : 1)) throw e; noteTrouble(why); await onceMore(why); if (stopped) return null; back = sofar ?? back;
    } } finally { over(); } }
    if (!r || r.type !== 'cut' || stopped) return null; notePace('cut', r.ms); if (!isStill(c) && !back && !old) noteTime({ when: Date.now(), clip: c.span, took: (performance.now() - start) / 1000, fast: fast || r.ran.on === 'webgpu' });
    const x = await addExtra('matte', new File([r.matte], `Cut-out of ${a.name}`)); if (!x) return null;
    unsure.set(x.id, r.weak); return { id: x.id, name: a.name, gone: r.gone, looked: r.looked, weak: r.weak };
  } catch (e) { const m = (e as Error).message; if (!stopped && m !== 'cancelled') { noteTrouble(m); if (m === NEWER) { await askNewer(); return null; } throw e; } return null; } finally { show.end(); if (!stopped) { put({ job: null }); doing(''); dropCut(); } }
};
const took = (ms: number) => (ms < 90e3 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.round(ms / 60e3)} min`);
/** Goes on with a cut-out during which the browser closed the page. */
export const carryOn = async (id: string, held: Held) => {
  const c = clipNow(id); let use: Taps[] = []; try { use = (JSON.parse(held.key) as [string, number, number, Taps[]])[3]; } catch { /* another version wrote it */ }
  if (!c || !use.length || keyOf(c, use) !== held.key) { toast('The clip was changed meanwhile. Start the cut-out again.'); dropCut(); return; } await run(c, undefined, { marks: use, held });
};
/** The button: cut out with the points as they are, one step to undo. */
export const run = async (c: Clip, from?: number, back?: { marks: Taps[]; held: Held }) => {
  const marks = back?.marks ?? s.pts.marks, was = new Set(get().project.tracks.flatMap((t) => t.clips.map((q) => q.id))), a = c.in, b = c.in + c.span; if (!marks.length) return;
  stopCut(); const shut = isPhone() && get().sheet === 'i:cutout'; if (shut) set({ sheet: null }); const begun = performance.now(); // the box in the middle shows how far it is, and the screen is free for other edits // the points wait there if this is stopped
  try {
    const r = await cutThrough(c, marks, from, back?.held); if (!r) { if (shut && !get().sheet && get().view === 'editor') set({ sel: [c.id], inspect: 'cutout', sheet: 'i:cutout' }); return; } drafts.delete(c.id);
    // Clips that were split off meanwhile get the same outline.
    const all = get().project.tracks.flatMap((t) => t.clips).filter((q) => q.id === c.id || (!was.has(q.id) && q.assetId === c.assetId && q.kind === c.kind && q.in >= a - 0.01 && q.in + q.span <= b + 0.01)); if (!all.length) return;
    settle(); edit((p) => { for (const q of all) { const k = findClip(p, q.id)?.clip; if (k) { k.cutout = true; k.matte = r.id; k.cutMarks = marks; } } }); settle(); say({ fresh: c.id });
    if (isPhone() && !get().sheet && !player.playing && (!get().sel.length || get().sel.at(-1) === c.id)) set({ sel: [c.id], inspect: 'cutout', sheet: 'i:cutout' }); // where the result goes is chosen there
    toast(r.gone > r.looked * 0.02 ? 'Cut out. In some pictures it was not seen and is empty there. Play it once to check.' : isStill(c) ? 'Cut out.' : `Cut out in ${took(performance.now() - begun)}. Play it once to check the edges.`);
  } catch (e) { toast((e as Error).message, { bad: true, action: { label: 'Try again', run: () => { const q = clipNow(c.id); if (q) startCut(q); } } }); }
};
/** Makes outlines again whose file is gone, from the points they were made with. */
export const again = async (ids: string[]) => {
  try { for (const id of ids) { const c = clipNow(id); if (!c?.cutMarks?.length) continue; const r = await cutThrough(c, c.cutMarks); if (!r) return; settle(); edit((p) => { const k = findClip(p, id)?.clip; if (k) k.matte = r.id; }); settle(); } toast('The cut-out is back.'); } catch (e) { toast((e as Error).message, { bad: true, action: { label: 'Try again', run: () => void again(ids) } }); }
};
/** Without any tap: the main person or thing at the first picture where one is found. For typed edits. */
export const cutByItself = async (c: Clip): Promise<(Made & { marks: Taps[] }) | null> => {
  const a = assetOf(get().project, c); if (!a) return null; await idle();
  for (const u of isStill(c) ? [0] : [0.02, 0.35, 0.7]) { const t = c.kind === 'image' ? 0 : c.in + (c.still ? 0 : c.span * u), r = await ask({ type: 'suggest', from: footage(a), t }); if (r.type !== 'suggested' || !r.taps.length) continue; const marks = [{ t, taps: r.taps }], m = await cutThrough(c, marks); return m && { ...m, marks }; }
  return null;
};
