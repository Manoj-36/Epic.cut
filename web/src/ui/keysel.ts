// The keys a person has chosen, shared by the timeline, the Keys panel and the keyboard, and everything that can be done with them.
import { useSyncExternalStore } from 'react';
import { type Clip, type KfProp, clamp, findClip, keyed } from '../core/model.ts';
import * as K from '../core/keys.ts';
import type { EaseId, Handles } from '../core/ease.ts';
import { nearest } from './timeline/layout.ts';
import { edit, editClip, get, hold, player, primary, settle, toast } from './store.ts';

/** `lane`: the one property the panel works on, '' for all together. `several`: taps add keys to the choice. */
interface Chosen { clip: string; picks: K.Pick[]; lane: KfProp | ''; several: boolean; auto: boolean; copied: number }
let st: Chosen = { clip: '', picks: [], lane: '', several: false, auto: false, copied: 0 };
const subs = new Set<() => void>();
export const keySel = () => st;
export const setKeySel = (p: Partial<Chosen>) => { st = { ...st, ...p }; K.auto.on = st.auto; for (const f of subs) f(); };
export const onKeySel = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useKeySel = () => useSyncExternalStore(onKeySel, keySel);

/** The chosen keys of a clip that still exist: an undo or a trim may have taken some away. */
export const chosenOf = (c: Clip | null): K.Pick[] => (c && st.clip === c.id && st.picks.length ? st.picks.filter((q) => K.keyOf(c, q.prop, q.t)) : []);
export const clearKeys = () => { if (st.picks.length) setKeySel({ picks: [] }); };
const has = (a: K.Pick[], b: K.Pick) => a.some((q) => q.prop === b.prop && Math.abs(q.t - b.t) < K.NEAR);
/** Chooses keys. With `add` they join the choice, or leave it when all of them were in it. */
export const chooseKeys = (c: Clip, picks: K.Pick[], add = false) => {
  const was = add ? chosenOf(c) : [];
  setKeySel({ clip: c.id, picks: add && picks.every((q) => has(was, q)) ? was.filter((q) => !has(picks, q)) : [...was, ...picks.filter((q) => !has(was, q))] });
};

const free = (id: string) => { const f = findClip(get().project, id); if (f?.track.locked) toast('This track is locked.'); return !!f && !f.track.locked; };
const change = (c: Clip, fn: (q: Clip) => void, merge = '') => { if (!free(c.id)) return false; editClip(c.id, fn, merge); if (!merge) settle(); return true; };
export const allOf = (c: Clip, lane: KfProp | '' = st.lane) => K.allPicks(c, lane || undefined);
export const localNow = (c: Clip) => clamp(player.now() - c.start, 0, c.dur);

/** What an action works on: the chosen keys, or the ones that lead the movement at the playhead. */
export const leading = (c: Clip, l: number, lane: KfProp | '' = st.lane): K.Pick[] => {
  const picks = chosenOf(c); if (picks.length) return picks;
  return K.movingProps(c).filter((p) => !lane || p === lane).flatMap((prop) => { const ks = c.kf[prop]!, i = ks.findLastIndex((k) => k.t <= l + K.NEAR), at = i < 0 ? 0 : i === ks.length - 1 && i > 0 && l > ks[i].t + K.NEAR ? -1 : i; return at < 0 ? [] : [{ prop, t: ks[at].t }]; });
};
export const shapeKeys = (c: Clip, picks: K.Pick[], e: EaseId, b?: Handles, merge = '') => change(c, (q) => K.easeKeys(q, picks, e, b), merge);
export const deleteChosen = (c: Clip) => { const picks = chosenOf(c); if (picks.length && change(c, (q) => K.deleteKeys(q, picks))) setKeySel({ picks: [] }); };
export const addKey = (c: Clip, prop: KfProp) => { const l = localNow(c); if (change(c, (q) => K.setKey(q, prop, l, keyed(q, prop, l)))) chooseKeys(findClip(get().project, c.id)!.clip, [{ prop, t: l }]); };

let copied: K.KeyClip | null = null, last = false; // last: keys were copied after the last clip was
export const copyChosen = (c: Clip) => { const got = K.copyKeys(c, chosenOf(c)); if (!got) return; copied = got; last = true; setKeySel({ copied: got.keys.length }); toast(got.keys.length > 1 ? `Copied ${got.keys.length} keys. Paste them here or on another clip.` : 'Copied 1 key. Paste it here or on another clip.'); };
/** Puts the copied keys at the playhead, on every selected clip under it. Clips elsewhere get them where they stood in their own clip. */
export const pasteChosen = () => {
  const from = copied, first = primary(); if (!from || !first) return;
  const t = player.now(), ids = get().sel.filter(free); let made: K.Pick[] = [], n = 0; if (!ids.length) return;
  edit((p) => {
    for (const id of ids) { const c = findClip(p, id)!.clip, l = t - c.start, got = K.pasteKeys(c, from, l >= -K.NEAR && l <= c.dur + K.NEAR ? clamp(l, 0, c.dur) : from.from); if (id === first.id) made = got; n += got.length; }
    return n ? undefined : false;
  });
  settle();
  if (n) setKeySel({ clip: first.id, picks: made }); else toast('This clip has nothing these keys could move, or it ends before them.');
};

// ---------- dragging keys ----------
export interface KeyDrag { id: string; at: number; kf: Clip['kf']; picks: K.Pick[]; pts: number[]; d: number; snap: number | null }
/** Takes hold of the chosen keys by the one at `at`. */
export const grabKeys = (c: Clip, at: number): KeyDrag | null => {
  if (!free(c.id)) return null;
  const picks = chosenOf(c), still = K.allPicks(c).filter((q) => !has(picks, q)).map((q) => q.t);
  if (player.playing) player.pause(); hold();
  return { id: c.id, at, kf: structuredClone(c.kf), picks, pts: [...still, player.now() - c.start, ...get().project.markers.map((m) => m - c.start), 0, c.dur].sort((a, b) => a - b), d: 0, snap: null };
};
/** Moves them by `d` seconds from where they were: onto a picture, or onto a moment that matters when it is within `tol`. Returns where the held key is. */
export const dragKeys = (g: KeyDrag, d: number, tol: number): number => {
  const c = findClip(get().project, g.id)?.clip; if (!c) return g.at;
  const fps = get().project.fps, want = g.at + d; g.snap = get().snap ? nearest(g.pts, want, tol) : null;
  const to = (g.snap ?? Math.round((c.start + want) * fps) / fps - c.start) - g.at;
  if (Math.abs(to - g.d) > 1e-6) { let got = 0; editClip(g.id, (q) => { q.kf = structuredClone(g.kf); got = K.shiftKeys(q, g.picks, to); }, 'keymove'); g.d = got; setKeySel({ clip: g.id, picks: g.picks.map((q) => ({ ...q, t: q.t + got })) }); }
  if (g.snap !== null && Math.abs(g.at + g.d - g.snap) > 1e-6) g.snap = null;
  return g.at + g.d;
};
export const dropKeys = (g: KeyDrag, keep = true) => {
  if (!keep && g.d) { editClip(g.id, (q) => { q.kf = structuredClone(g.kf); }, 'keymove'); setKeySel({ clip: g.id, picks: g.picks }); }
  settle();
  const c = findClip(get().project, g.id)?.clip; if (keep && c) player.seek(c.start + g.at + g.d); // what was moved, or held without moving, is what one looks at
};
export const nudge = (c: Clip, frames: number) => { const g = grabKeys(c, chosenOf(c)[0].t); if (g) { dragKeys(g, frames / get().project.fps, 0); dropKeys(g); } };

export const jumpKey = (dir: 1 | -1, only = st.lane) => {
  const c = primary(); if (!c) return;
  const t = player.now() - c.start, ks = K.keyTimes(c, only || undefined), k = dir > 0 ? ks.find((x) => x > t + K.NEAR) : ks.filter((x) => x < t - K.NEAR).at(-1);
  if (k !== undefined) { player.seek(c.start + k); if (!st.several) chooseKeys(c, K.picksAt(c, k, only || undefined)); }
};

/** While keys are chosen, the usual editing keys work on them and not on the clip. */
const pressed = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement;
  if (el.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && (el as HTMLInputElement).type !== 'range') || get().view !== 'editor' || get().exportOpen) return;
  const c = primary(), k = e.key.toLowerCase(), m = e.metaKey || e.ctrlKey, some = chosenOf(c).length > 0;
  const run = m && e.altKey ? null
    : m && k === 'c' ? (some ? () => copyChosen(c!) : ((last = false), null)) : m && k === 'x' ? (some ? () => { copyChosen(c!); deleteChosen(c!); } : ((last = false), null)) : m && k === 'v' ? (last && copied && c ? pasteChosen : null)
    : m ? null : e.altKey ? (some && k.startsWith('arrow') && (k === 'arrowleft' || k === 'arrowright') ? () => nudge(c!, (k === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 5 : 1)) : null)
    : k === 'delete' || k === 'backspace' ? (some ? () => deleteChosen(c!) : null) : k === 'escape' ? (some ? clearKeys : null)
    : e.code === 'BracketLeft' ? () => jumpKey(-1, '') : e.code === 'BracketRight' ? () => jumpKey(1, '') : null;
  if (run) { e.preventDefault(); e.stopImmediatePropagation(); run(); }
};
addEventListener('keydown', pressed);
Object.assign(window.epic as object, { keys: keySel }); // for tests
