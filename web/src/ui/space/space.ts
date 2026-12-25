// The state of the 3D window: which footage, how far the camera is worked out, and what the finger is on. What it makes are layers of the project.
import { useSyncExternalStore } from 'react';
import { type Clip, type Project, type Space, assetOf, clamp, clipEnd, findClip, mainTrack, timelineTime } from '../../core/model.ts';
import { type SceneFile, knows, readScene, stretchAt } from '../../core/space.ts';
import type { FromSpace, ToSpace } from '../../ai/space/protocol.ts';
import { askNewer } from '../newer.ts';
import { addExtra, editClip, get, landing, player, quietly, select, set, settle, toast } from '../store.ts';
import { canFollow, footage, under } from '../track/track.ts';
import { type Look, type StandOn, found, lookAt, standing } from './place.ts';

interface S {
  foot: string | null; // the clip chosen by hand; else the one under the playhead
  job: { clip: string; at: number; left: number | null } | null; // left: seconds
  wrong: string; add: 'sticker' | 'shape' | null;
  spot: [number, number]; // where the next thing goes, on the canvas
  n: number; // goes up when a scene is ready
}
const REST: S = { foot: null, job: null, wrong: '', add: null, spot: [0.5, 0.55], n: 0 };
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
export const ready = (c: Clip | null) => { const f = sceneFor(c); return !!f && !!c && knows(f, c); };

// ---------- the worker ----------
let w: Worker | null = null, bye = 0, n = 0, wait: { id: number; ok: (m: FromSpace) => void; no: (e: Error) => void; at?: (part: number) => void } | null = null;
const quit = () => { clearTimeout(bye); w?.terminate(); w = null; const q = wait; wait = null; q?.no(new Error('cancelled')); };
type Ask = ToSpace extends infer A ? (A extends ToSpace ? Omit<A, 'id'> : never) : never;
const ask = (m: Ask, at?: (part: number) => void) => new Promise<FromSpace>((ok, no) => {
  if (wait) { no(new Error('busy')); return; } clearTimeout(bye);
  if (!w) {
    w = new Worker(new URL('../../ai/space/worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<FromSpace>) => { const r = e.data; if (!wait || r.id !== wait.id) return; if (r.type === 'at') { wait.at?.(r.part); return; } const q = wait; wait = null; bye = window.setTimeout(() => { if (!wait) quit(); }, 20000); if (r.type === 'failed') q.no(new Error(r.message)); else q.ok(r); };
    w.onerror = (e) => { console.warn('space', e.message); const q = wait; wait = null; quit(); void askNewer(); q?.no(new Error('stopped')); };
  }
  wait = { id: ++n, ok, no, at }; w.postMessage({ ...m, id: n });
});
/** Longer side of the copies that are looked at. */
const side = () => (player.device?.tier === 'low' ? 640 : 854);
/** What may be told as it is; anything else is an inside matter. */
const plain = (e: Error) => (/^(This (clip|device|works)|The picture|")/.test(e.message) ? e.message : 'That did not work. Please try again.');

export const workOut = async (c: Clip) => {
  const a = assetOf(get().project, c); if (!a || s.job) return; player.pause(); const from = performance.now(), home = get().project.id; say({ job: { clip: c.id, at: 0, left: null }, wrong: '' });
  try {
    const r = await ask({ type: 'solve', from: footage(a), a: c.in, b: c.in + c.span, side: side() }, (part) => say({ job: { clip: c.id, at: part, left: part > 0.08 ? ((performance.now() - from) / 1000 / part) * (1 - part) : null } }));
    if (r.type !== 'solved' || get().project.id !== home) return; console.info(`3D space: ${(r.ms / 1000).toFixed(1)} s for ${c.span.toFixed(1)} s`);
    const text = JSON.stringify(r.file), x = await addExtra('scene', new File([text], `Camera of ${a.name}`)); if (!x) return; open.set(x.id, r.file);
    // Kept with every piece of this footage that it covers, whatever is undone later: it is found out about the footage, not a change to it.
    const old = c.scene; quietly((q) => ({ ...q, tracks: q.tracks.map((k) => ({ ...k, clips: k.clips.map((d) => (d.assetId === c.assetId && d.kind === 'video' && !d.still && (d.id === c.id || (!d.scene && knows(r.file, d))) && (d.id !== c.id || d.scene === old) ? { ...d, scene: x.id } : d)) })) }));
    say({ n: s.n + 1 }); if (!get().space) toast('The camera of your clip is worked out.', { action: { label: 'Open 3D space', run: openSpace } });
  } catch (e) { if ((e as Error).message !== 'cancelled') { console.warn('space', e); say({ wrong: plain(e as Error) }); } } finally { say({ job: null }); }
};
export const stopWork = () => quit();

// ---------- things ----------
/** What stands in the scene of a clip. */
export const things = (p: Project, c: Clip | null): Clip[] => (c?.scene ? p.tracks.flatMap((k) => k.clips.filter((d) => d.space?.scene === c.scene)) : []);
/** The part of the timeline in which places around a moment of the file hold, in a clip. */
export const seenIn = (f: SceneFile, shot: number, t: number, c: Clip): [number, number] => { const q = f.shots[shot], [a, b] = stretchAt(q, t) ?? [q.t[0], q.t[q.t.length - 1]], x = timelineTime(c, clamp(a, c.in, c.in + c.span)), y = timelineTime(c, clamp(b, c.in, c.in + c.span)); return [clamp(Math.min(x, y), c.start, clipEnd(c)), clamp(Math.max(x, y) + 0.05, c.start, clipEnd(c))]; };
export const half = (c: Clip) => (c.kind === 'text' ? 0.06 * c.scale : c.kind === 'sticker' ? 0.15 * c.scale : 0.25 * c.scale);

/** A new layer lands in the scene, at the marked spot. */
const land = (c: Clip) => {
  const p = get().project, t = player.now(), foot = footNow(p, t), f = sceneFor(foot); if (!foot || !f || !['text', 'sticker', 'image', 'video'].includes(c.kind)) return;
  const l = lookAt(p, f, foot, t, s.spot[0], s.spot[1]); if (!l) return; const u = found(f, l), on: StandOn = f.shots[l.shot].kind === 'moves' ? 'wall' : 'free';
  if (c.kind === 'image' || c.kind === 'video') c.scale = 0.5; c.space = standing(f, l, u, on, foot.scene!, undefined, half(c));
  const [a, b] = seenIn(f, l.shot, c.space.t, foot); if (b - a > 0.2 && c.kind !== 'video') { c.dur = b - a; c.start = a; }
  void exact(c.id, l, on);
};
/** The same place to a fine point, a moment later: its distance from the pictures beside this one, then the small slips of the whole clip. */
export const exact = async (id: string, l: Look, on: StandOn) => {
  const p = get().project, foot = footNow(p), f = sceneFor(foot), a = foot && assetOf(p, foot), of = () => findClip(get().project, id)?.clip.space?.at.join(); if (!foot || !f || !a || !f.shots[l.shot].whole.length) return;
  await new Promise((r) => setTimeout(r, 60)); let was = of(); const mine = (last = ++turn), same = () => !!was && mine === last && was === of(); while (wait && same()) await new Promise((r) => setTimeout(r, 80)); if (!same()) return; // only the last wish counts
  const from = footage(a), rest = { from, file: f, shot: l.shot, i: l.i, u: l.u, v: l.v, side: side() }, put = (fn: (s: Space) => Space) => { const at = was; quietly((q) => ({ ...q, tracks: q.tracks.map((k) => (k.clips.some((d) => d.id === id && d.space?.at.join() === at) ? { ...k, clips: k.clips.map((d) => (d.id === id ? { ...d, space: fn(d.space!) } : d)) } : k)) })); was = of(); };
  let u = found(f, l); if (f.shots[l.shot].kind === 'moves') {
    const r = await ask({ type: 'spot', ...rest }).catch(() => null); if (r?.type !== 'spot' || !same()) return;
    if (r.at.sure >= 0.3) { u = r.at; const c = findClip(get().project, id)!.clip, next = standing(f, l, u, on, foot.scene!, undefined, half(c)); put((s) => ({ ...s, at: next.at, turn: next.turn, size: next.size, foot: next.foot })); }
  }
  const h = await ask({ type: 'hold', ...rest, at: [...u.p] }).catch(() => null); if (h?.type === 'held' && same()) put((s) => ({ ...s, hold: h.hold }));
};
let turn = 0, last = 0;
/** Puts a thing on another spot, or on the same one in another way. */
export const putAt = (id: string, x: number, y: number, on?: StandOn) => {
  const p = get().project, c = findClip(p, id)?.clip, foot = footNow(p), f = sceneFor(foot); if (!c?.space || !foot || !f) return; const l = lookAt(p, f, foot, player.time, x, y); if (!l) return;
  const how = on ?? c.space.stand, next = standing(f, l, found(f, l), how, c.space.scene, undefined, half(c)); settle(); editClip(id, (q) => { q.space = { ...next, swing: on ? 0 : q.space!.swing, behind: q.space!.behind }; }); settle(); void exact(id, l, how);
};
export const change = (id: string, fn: (s: Space, c: Clip) => void, merge = '') => editClip(id, (c) => {
  if (!c.space) return; const h = half(c), at = c.space.at; fn(c.space, c); const by = (half(c) - h) * c.space.size, up = by && c.space.foot && c.space.at === at ? sceneFor(footNow(get().project))?.shots[c.space.shot]?.up : null;
  if (up) c.space.at = at.map((v, i) => v + up[i] * by) as typeof at; // what stands on the ground grows from its foot
}, merge);

// ---------- in and out ----------
export const openSpace = () => {
  const p = get().project; if (!footages(p).length) { toast('Add a video first. Then text and pictures can stand in it.'); return; } player.pause();
  const c = findClip(p, get().sel.at(-1))?.clip, foot = c && canFollow(c) && !c.space ? c : null; say({ ...REST, job: s.job, n: s.n, foot: foot?.id ?? null });
  const at = foot ?? under(p, player.time) ?? mainTrack(p).clips.find(canFollow) ?? footages(p)[0]; if (player.time < at.start || player.time >= clipEnd(at)) player.seek(at.start + 1e-3);
  if (!c?.space) select(null); landing.f = land; set({ space: true, sheet: null, mode: 'none' });
};
export const closeSpace = () => { landing.f = null; say({ add: null, wrong: '' }); set({ space: false, sheet: null, mode: 'none' }); };
