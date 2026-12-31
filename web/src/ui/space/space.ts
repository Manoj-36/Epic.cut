// The state of the 3D text window: which footage, how far the scan is, and which points are marked. What it makes are layers of the project.
import { useSyncExternalStore } from 'react';
import { type Clip, type Project, type Space, assetOf, clamp, clipEnd, findClip, mainTrack, newClip, timelineTime, DEFAULT_TEXT } from '../../core/model.ts';
import { isSurface, newSurface, onSame, placeOn, shareSheet, sheetOnly, sizeOf, surfaceOf } from '../../core/surface.ts';
import { type SceneFile, knows, readScene, slipped, stretchAt } from '../../core/space.ts';
import type { FromSpace, ToSpace } from '../../ai/space/protocol.ts';
import { solvedOf } from '../../ai/space/keep.ts';
import { seenAt } from '../../ai/space/surface.ts';
import { askNewer } from '../newer.ts';
import { addClip, addExtra, between, edit, editClip, get, landing, player, quietly, select, set, settle, toast } from '../store.ts';
import { baseSize } from '../stage/shape.ts';
import { canFollow, footage, under } from '../track/track.ts';
import { type Spot, type Target, dotsAt, grips, settled, sheetFor, targetAt, targetOf } from './marks.ts';
import { type Look, type StandOn, carried, found, lookAt, standing } from './place.ts';

interface S {
  foot: string | null; // the clip chosen by hand; else the one under the playhead
  job: { clip: string; at: number; left: number | null } | null; // left: seconds
  wrong: string; add: 'sticker' | null;
  shot: number; marks: readonly number[]; // the marked points, by their numbers in one shot of the scene
  spot: Look | null; // a place without a point that was tapped instead
  target: Target | null; // the surface that these give
  n: number; // goes up when a scene is ready
}
const NONE = { shot: 0, marks: [], spot: null, target: null }, REST: S = { foot: null, job: null, wrong: '', add: null, ...NONE, n: 0 };
let s = REST; const subs = new Set<() => void>();
export const say = (p: Partial<S>) => { s = { ...s, ...p }; for (const f of subs) f(); };
export const useSpace = <T,>(f: (s: S) => T): T => useSyncExternalStore((g) => { subs.add(g); return () => { subs.delete(g); }; }, () => f(s));
export const spaceState = () => s;

// ---------- the scenes ----------
const open = new Map<string, SceneFile>(), reading = new Set<string>();
/** What is kept of a footage clip's camera, once it is read. */
export const sceneFor = (c: Clip | null): SceneFile | null => {
  const id = c?.scene; if (!id) return null; const f = open.get(id); if (f) return f; const b = player.blobs.get(id);
  if (b && !reading.has(id)) { reading.add(id); void b.text().then((t) => { open.set(id, readScene(t)); say({ n: s.n + 1 }); }, () => {}).finally(() => reading.delete(id)); } return null;
};
/** The clip whose scene is shown. */
export const footNow = (p: Project = get().project, t = player.time): Clip | null => { const c = s.foot ? findClip(p, s.foot)?.clip : null; return c && canFollow(c) && t >= c.start - 1e-3 && t < clipEnd(c) + 1e-3 ? c : under(p, t); };
export const footages = (p: Project): Clip[] => p.tracks.filter((k) => !k.hidden && (k.kind === 'main' || k.kind === 'overlay')).flatMap((k) => k.clips.filter((c) => canFollow(c) && !c.space && !c.off));
/** Worked out, and for all of what the clip shows. */
export const ready = (c: Clip | null) => { const f = sceneFor(c); return !!f && !!c && knows(f, c) && !slipped(f); };

// ---------- the worker ----------
let w: Worker | null = null, bye = 0, n = 0, wait: { id: number; ok: (m: FromSpace) => void; no: (e: Error) => void; at?: (part: number) => void } | null = null;
const quit = () => { clearTimeout(bye); w?.terminate(); w = null; const q = wait; wait = null; q?.no(new Error('cancelled')); };
type Ask = ToSpace extends infer A ? (A extends ToSpace ? Omit<A, 'id'> : never) : never;
export const ask = (m: Ask, at?: (part: number) => void) => new Promise<FromSpace>((ok, no) => {
  if (wait) { no(new Error('busy')); return; } clearTimeout(bye);
  if (!w) {
    w = new Worker(new URL('../../ai/space/worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<FromSpace>) => { const r = e.data; if (!wait || r.id !== wait.id) return; if (r.type === 'at') { wait.at?.(r.part); return; } const q = wait; wait = null; bye = window.setTimeout(() => { if (!wait) quit(); }, 20000); if (r.type === 'failed') q.no(new Error(r.message)); else q.ok(r); };
    w.onerror = (e) => { console.warn('space', e.message); const q = wait; wait = null; quit(); void askNewer(); q?.no(new Error('stopped')); };
  }
  wait = { id: ++n, ok, no, at }; w.postMessage({ ...m, id: n });
});
/** Longer side of the copies that are looked at. */
export const side = () => (player.device?.tier === 'low' ? 640 : 854);
/** What may be told as it is; anything else is an inside matter. */
export const plain = (e: Error) => (/^(This (clip|device|works)|The picture|")/.test(e.message) ? e.message : 'That did not work. Please try again.');

export const workOut = async (c: Clip) => {
  const a = assetOf(get().project, c); if (!a || s.job) return; if (wait) quit(); /* a place that is still made finer waits for nobody */ player.pause(); const from = performance.now(), home = get().project.id; say({ job: { clip: c.id, at: 0, left: null }, wrong: '' });
  try {
    const r = await ask({ type: 'solve', from: footage(a), a: c.in, b: c.in + c.span, side: side() }, (part) => say({ job: { clip: c.id, at: part, left: part > 0.08 ? ((performance.now() - from) / 1000 / part) * (1 - part) : null } }));
    if (r.type !== 'solved' || get().project.id !== home) return; console.info(`3D text: ${(r.ms / 1000).toFixed(1)} s for ${c.span.toFixed(1)} s`);
    const text = JSON.stringify(r.file), x = await addExtra('scene', new File([text], `Camera of ${a.name}`)); if (!x) return; open.set(x.id, r.file); clearMarks();
    // Kept with every piece of this footage that it covers, whatever is undone later: it is found out about the footage, not a change to it.
    // Things that stand in the scan before this one move over to it, and look as they did where they were put.
    const old = c.scene, before = old ? open.get(old) ?? null : null, over = new Map<string, Partial<Clip>>(), bad = !!before && slipped(before), takes = (d: Clip) => d.assetId === c.assetId && d.kind === 'video' && !d.still && (d.id === c.id ? d.scene === old : knows(r.file, d) && (!d.scene || (bad && d.scene === old))); if (before) for (const d of things(get().project, c)) {
      const foot = footages(get().project).find((q) => q.scene === old && d.space!.t >= q.in - 0.05 && d.space!.t <= q.in + q.span + 0.05); if (!foot || !takes(foot)) continue; const sp = carried(before, r.file, d.space!, x.id); if (!sp) continue;
      const [a, b] = seenIn(before, d.space!.shot, d.space!.t, foot), [e, g] = seenIn(r.file, sp.shot, sp.t, foot); over.set(d.id, { space: sp, ...(Math.abs(d.start - a) < 0.1 && Math.abs(clipEnd(d) - b) < 0.1 && g - e > 0.2 ? { start: e, dur: g - e } : {}) });
    }
    quietly((q) => ({ ...q, tracks: q.tracks.map((k) => ({ ...k, clips: k.clips.map((d) => (takes(d) ? { ...d, scene: x.id } : over.has(d.id) ? { ...d, ...over.get(d.id) } : d)) })) }));
    say({ n: s.n + 1 }); for (const id of over.keys()) holdAgain(id); if (!get().space) toast('Your clip is scanned.', { action: { label: 'Open 3D text', run: openSpace } });
  } catch (e) { if ((e as Error).message !== 'cancelled') { console.warn('space', e); say({ wrong: plain(e as Error) }); } } finally { say({ job: null }); }
};
export const stopWork = () => quit();

// ---------- marking ----------
type Marked = Pick<S, 'shot' | 'marks' | 'spot' | 'target'>;
/** Marks are steps too: each is remembered with how many steps the project had, so that undo takes everything back in the order it was done. */
let past: { was: Marked; at: number }[] = [], next: { was: Marked; at: number }[] = []; const made = new Map<string, Marked>(); // made: the marks that a surface or a text was made from, by its id
const steps = () => get().past.length, now = (): Marked => ({ shot: s.shot, marks: s.marks, spot: s.spot, target: s.target }), show = (m: Marked) => { say(m); set({}); };
const mark = (m: Marked) => { past = [...past.slice(-60), { was: now(), at: steps() }]; next = []; if (get().sel.length) select(null); show(m); };
export const clearMarks = () => { past = []; next = []; made.clear(); say(NONE); };
const hasClip = (p: Project, id: string) => !!findClip(p, id);
between.undo = () => { if (!get().space) return false; const l = past.at(-1); if (!l || l.at !== steps()) return false; past = past.slice(0, -1); next = [...next, { was: now(), at: l.at }]; show(l.was); return true; };
between.redo = () => { if (!get().space) return false; const l = next.at(-1); if (!l || l.at !== steps()) return false; next = next.slice(0, -1); past = [...past, { was: now(), at: l.at }]; show(l.was); return true; };
between.can = () => (!get().space ? 0 : (past.at(-1)?.at === steps() ? 1 : 0) | (next.at(-1)?.at === steps() ? 2 : 0));
between.moved = (from) => { if (!get().space) return; const p = get().project; for (const [id, m] of made) if (hasClip(from, id) !== hasClip(p, id)) { show(hasClip(p, id) ? NONE : m); return; } };

const here = () => { const p = get().project, foot = footNow(p), f = sceneFor(foot); return foot && f ? { p, foot, f } : null; };
/** Marks these points, together with those marked before when `add` is set. */
export const markPoints = (shot: number, i: number, ks: number[], add: boolean) => { const o = here(); if (!o || !ks.length) return; const marks = [...new Set([...(add && s.shot === shot ? s.marks : []), ...ks])]; mark({ shot, marks, spot: null, target: targetOf(o.f, shot, i, marks) }); };
/** A tap on a point: marked, or not any more. */
export const tapPoint = (shot: number, i: number, k: number) => { const o = here(); if (!o) return; const was = s.shot === shot ? s.marks : [], marks = was.includes(k) ? was.filter((q) => q !== k) : [...was, k]; mark({ shot, marks, spot: null, target: marks.length ? targetOf(o.f, shot, i, marks) : null }); };
/** A tap where no point is: that place itself. */
export const tapPlace = (l: Look) => { const o = here(); if (o) mark({ shot: l.shot, marks: [], spot: l, target: targetAt(o.f, l) }); };
export const unmark = () => { if (s.marks.length || s.spot) mark(NONE); };

// ---------- things ----------
/** What stands in the scene of a clip. */
export const things = (p: Project, c: Clip | null): Clip[] => (c?.scene ? p.tracks.flatMap((k) => k.clips.filter((d) => d.space?.scene === c.scene)) : []);
/** The part of the timeline in which places around a moment of the file hold, in a clip. */
export const seenIn = (f: SceneFile, shot: number, t: number, c: Clip): [number, number] => { const q = f.shots[shot], [a, b] = stretchAt(q, t) ?? [q.t[0], q.t[q.t.length - 1]], x = timelineTime(c, clamp(a, c.in, c.in + c.span)), y = timelineTime(c, clamp(b, c.in, c.in + c.span)); return [clamp(Math.min(x, y), c.start, clipEnd(c)), clamp(Math.max(x, y) + 0.05, c.start, clipEnd(c))]; };
export const half = (c: Clip) => (c.kind === 'text' ? 0.06 * c.scale : c.kind === 'sticker' ? 0.15 * c.scale : 0.25 * c.scale);

/** A surface on what is marked. */
export const createSurface = () => {
  const o = here(), q = s.target; if (!o || !q) return; const { p, foot, f } = o, c = newSurface(p, { ...sheetFor(f, q, foot.scene!) }, q.w, q.h), m = now(); lasts(c, f, foot, q.shot); settle(); made.set(c.id, m);
  edit((x) => { placeOn(x, c); }); say(NONE); select(c.id); settle(); void finer(c.id, q, m);
};
/** A layer of the scene lasts as long as its place holds. */
const lasts = (c: Clip, f: SceneFile, foot: Clip, shot: number) => { const [a, b] = seenIn(f, shot, c.space!.t, foot); if (b - a > 0.2) { c.start = a; c.dur = b - a; } };
/** Fits a layer into a part of its sheet, w by h, and below what lies there already. */
const fitInto = (p: Project, c: Clip, w: number, h: number, on: Clip[]) => {
  const size = (d: Clip) => { const b = baseSize(p, d) ?? [p.width * 0.3, p.width * 0.3]; return [b[0] / p.width, b[1] / p.width]; }, [bw, bh] = size(c), wide = p.width / p.height;
  c.scale = clamp(Math.min((0.8 * w) / bw, ((on.length ? 0.3 : 0.62) * h) / bh), 0.03, 6); const mine = bh * c.scale, taken = on.map((d) => { const k = size(d)[1] * d.scale; return [d.y / wide - k / 2, d.y / wide + k / 2]; });
  for (const y of [0, 1, -1, 2, -2, 3, -3].map((k) => k * mine * 1.15)) if (Math.abs(y) + mine / 2 <= h / 2 + 1e-6 && taken.every(([a, b]) => y + mine / 2 <= a || y - mine / 2 >= b)) { c.y = y * wide; return; } c.y = 0;
};
/** A new layer lands on the chosen surface, or without one on what is marked. */
const land = (c: Clip) => {
  const o = here(); if (!o || !['text', 'sticker', 'image', 'video'].includes(c.kind) || isSurface(c)) return; const { p, foot, f } = o, sel = findClip(p, get().sel.at(-1))?.clip, on = sel?.space?.on ? sel : null;
  if (on) {
    const under = surfaceOf(p, on), [w, h] = under ? sizeOf(p, under) : [0.8, 0.5], first = under ?? on; c.space = sheetOnly(on.space!); fitInto(p, c, w, h, onSame(p, on).filter((d) => !isSurface(d))); if (c.kind !== 'video') { c.start = first.start; c.dur = first.dur; } return;
  }
  const q = s.target ?? middle(o); if (!q) return; const m = now(); c.space = sheetFor(f, q, foot.scene!); fitInto(p, c, Math.max(q.w, 0.5), Math.max(q.h, 0.3), []); if (c.kind !== 'video') lasts(c, f, foot, q.shot); made.set(c.id, m); say(NONE); void finer(c.id, q, m);
};
/** Nothing is marked: a little below the middle of the picture. */
const middle = ({ p, foot, f }: { p: Project; foot: Clip; f: SceneFile }) => { const l = lookAt(p, f, foot, player.now(), 0.5, 0.55); return l && targetAt(f, l); };
export const addText = () => { addClip(newClip('text', { text: { ...DEFAULT_TEXT } })); settle(); };

/** The same place to a fine point, a moment later: how far it is, from the pictures beside this one, then the small slips of the whole clip, from following a spot on it. */
const finer = async (id: string, q: Target, m: Marked) => {
  const o = here(); if (!o) return; const { f } = o, one = !m.marks.length, few = m.marks.length < 3, /* more marks know better how far it is than one look */ look = { shot: q.shot, i: q.i, ...q.look };
  await later(id, f, look, async (put, same, rest) => {
    let to = q; if (f.shots[q.shot].kind === 'moves' && !q.far && few) {
      const r = await ask({ type: 'spot', ...rest, ...(one ? {} : { known: { p: [...q.at], n: q.n, sure: 1 } }) }).catch(() => null); if (r?.type !== 'spot' || !same()) return;
      if (!one) to = settled(f, q, r.at); else if (r.at.sure >= 0.3) to = targetAt(f, look, r.at); const { at, turn, size, stand } = sheetFor(f, to, ''); if (to !== q) put((x) => ({ ...x, at, turn, size, stand }));
    }
    // what is followed: the marked points on the surface nearest to its middle; with few of them the middle too
    const held = grips(f, q, m.marks), h = await hold(rest, held.length > 2 ? held : [...held, { ...q.look, at: [...to.at] }], to.at); if (h && same()) put((x) => ({ ...x, ...h }));
  });
};
type Rest = { from: ReturnType<typeof footage>; file: SceneFile; shot: number; i: number; u: number; v: number; side: number };
const hold = async ({ from, file, shot, i, side }: Rest, spots: Spot[], at: readonly number[]): Promise<Pick<Space, 'hold' | 'grow'> | null> => { const r = await ask({ type: 'hold', from, file, shot, i, side, spots, at: [...at] }).catch(() => null); return r?.type === 'held' ? { hold: r.hold, grow: r.grow } : null; };
let turn = 0, last = 0;
/** Asks the worker about a thing after it was put down. Its answers are taken only while nothing else was wished for and the thing lies where it lay. */
const later = async (id: string, f: SceneFile, l: Look, job: (put: (fn: (s: Space) => Space) => void, same: () => boolean, rest: Rest) => Promise<void>) => {
  const p = get().project, foot = footNow(p), a = foot && assetOf(p, foot), of = () => findClip(get().project, id)?.clip.space?.at.join(); if (!foot || !a || !f.shots[l.shot].whole.length) return;
  await new Promise((r) => setTimeout(r, 60)); let was = of(); const mine = (last = ++turn), same = () => !!was && mine === last && was === of(); while (wait && same()) await new Promise((r) => setTimeout(r, 80)); if (!same()) return; // only the last wish counts
  const put = (fn: (s: Space) => Space) => { const at = was, key = findClip(get().project, id)?.clip.space?.on, hit = (d: Clip) => !!d.space && d.space.at.join() === at && (d.id === id || (!!key && d.space.on === key)); quietly((q) => ({ ...q, tracks: q.tracks.map((k) => (k.clips.some(hit) ? { ...k, clips: k.clips.map((d) => (hit(d) ? { ...d, space: fn(d.space!) } : d)) } : k)) })); was = of(); };
  await job(put, same, { from: footage(a), file: f, shot: l.shot, i: l.i, u: l.u, v: l.v, side: side() });
};
/** Where a thing stands upright, on the ground or free, worked out anew at a spot. */
export const exact = (id: string, l: Look, on: StandOn) => { const p = get().project, foot = footNow(p), f = sceneFor(foot); return !foot || !f ? undefined : later(id, f, l, async (put, same, rest) => {
  let u = found(f, l); if (f.shots[l.shot].kind === 'moves') {
    const r = await ask({ type: 'spot', ...rest }).catch(() => null); if (r?.type !== 'spot' || !same()) return;
    if (r.at.sure >= 0.3) { u = r.at; const c = findClip(get().project, id)!.clip, next = standing(f, l, u, on, foot.scene!, undefined, half(c)); put((s) => ({ ...s, at: next.at, turn: next.turn, size: next.size, foot: next.foot })); }
  }
  const h = await hold(rest, [{ u: l.u, v: l.v, at: [...u.p] }], u.p); if (h && same()) put((s) => ({ ...s, ...h }));
}); };
/** After a thing was moved along its surface by hand: the small slips at its new place, from the points of the scan next to it. */
export const holdAgain = (id: string) => {
  const p = get().project, foot = footNow(p), f = sceneFor(foot), c = findClip(p, id)?.clip; if (!foot || !f || !c?.space || c.space.hold) return; const got = dotsAt(p, f, foot, player.time), v = solvedOf(f.shots[c.space.shot]), z = got && got.shot === c.space.shot && seenAt(v, got.i, c.space.at); if (!got || !z || Math.abs(z[0]) > 0.5 || Math.abs(z[1]) > 0.5) return;
  const near = grips(f, { shot: got.shot, i: got.i, look: { u: z[0], v: z[1] } }, got.dots.flatMap(({ k }) => { const y = seenAt(v, got.i, v.points[k].p.slice(0, 3).map((x) => x / Math.max(v.points[k].p[3], 1e-6))); return y && Math.hypot(y[0] - z[0], y[1] - z[1]) < 0.12 ? [k] : []; })), all: Spot[] = [...near, { u: z[0], v: z[1], at: [...c.space.at] }];
  void later(id, f, { shot: got.shot, i: got.i, u: z[0], v: z[1] }, async (put, same, rest) => { const h = await hold(rest, all, c.space!.at); if (h && same()) put((x) => ({ ...x, ...h })); });
};
/** Puts a thing on another spot, or on the same one in another way. */
export const putAt = (id: string, x: number, y: number, on?: StandOn) => {
  const p = get().project, c = findClip(p, id)?.clip, foot = footNow(p), f = sceneFor(foot); if (!c?.space || !foot || !f) return; const l = lookAt(p, f, foot, player.time, x, y); if (!l) return;
  const how = on ?? c.space.stand, at = found(f, l), next = standing(f, l, at, how, c.space.scene, undefined, half(c)); settle(); editClip(id, (q) => { q.space = { ...next, swing: on ? 0 : q.space!.swing, behind: q.space!.behind, deep: q.space!.deep }; }); settle(); void exact(id, l, how);
};
export const change = (id: string, fn: (s: Space, c: Clip) => void, merge = '') => editClip(id, (c) => {
  if (!c.space) return; const h = half(c), at = c.space.at; fn(c.space, c); const by = (half(c) - h) * c.space.size, up = by && c.space.foot && c.space.at === at ? sceneFor(footNow(get().project))?.shots[c.space.shot]?.up : null;
  if (up) { c.space.at = at.map((v, i) => v + up[i] * by) as typeof at; const h = c.space.home; if (h) c.space.home = [h[0] + up[0] * by, h[1] + up[1] * by, h[2] + up[2] * by, h[3]]; } // what stands on the ground grows from its foot
}, merge);
/** Changes where a sheet is or how it is turned, with everything that lies on it. */
export const changeSheet = (id: string, fn: (s: Space) => void, merge = '') => { const c = findClip(get().project, id)?.clip; if (!c?.space?.on) { change(id, fn, merge); return; } edit((p) => { const d = findClip(p, id)?.clip; if (!d?.space) return false; fn(d.space); shareSheet(p, d); }, merge && `${merge}:${id}`); };

// ---------- in and out ----------
export const openSpace = () => {
  const p = get().project; if (!footages(p).length) { toast('Add a video first. Then text can stand in it.'); return; } player.pause();
  const c = findClip(p, get().sel.at(-1))?.clip, foot = c && canFollow(c) && !c.space ? c : null; clearMarks(); say({ ...REST, job: s.job, n: s.n, foot: foot?.id ?? null });
  const at = foot ?? under(p, player.time) ?? mainTrack(p).clips.find(canFollow) ?? footages(p)[0]; if (player.time < at.start || player.time >= clipEnd(at)) player.seek(at.start + 1e-3);
  if (!c?.space) select(null); landing.f = land; landing.put = placeOn; set({ space: true, sheet: null, mode: 'none' });
};
export const closeSpace = () => { landing.f = null; delete landing.put; clearMarks(); say({ add: null, wrong: '' }); set({ space: false, sheet: null, mode: 'none' }); };
