// One small store. The project is immutable from the outside: every edit clones it, changes the copy,
// tidies it and pushes the old one onto the undo stack.
import { useSyncExternalStore } from 'react';
import { type Asset, type Clip, type Project, assetOf, clipEnd, findClip, mainTrack, newProject, projectDuration, sourceTime, uid } from '../core/model.ts';
import * as ops from '../core/ops.ts';
import { attached, relink } from '../core/link.ts';
import * as groups from '../core/groups.ts';
import { Player } from './player.ts';

export interface Sound { peaks: Uint8Array; bpm: number; beats: number[] }
export interface Toast { id: number; text: string; bad?: boolean; action?: { label: string; run: () => void } }
export interface State {
  view: 'home' | 'editor';
  project: Project;
  past: Project[]; future: Project[];
  sel: string[]; // selected clip ids, last one is the primary
  panel: string; // open library panel: media audio text stickers effects transitions captions filters adjust templates
  inspect: string; // open inspector tab: basic speed anim adjust mask audio text ...
  sheet: string | null; // phone: panel or inspector tab shown over the timeline, null for none
  zoom: number; // pixels per second on the timeline
  snap: boolean;
  sound: Record<string, Sound>; // by asset id
  importing: { name: string; done: boolean }[];
  toasts: Toast[];
  mode: 'none' | 'crop' | 'mask' | 'pick'; // what the stage handles do
  exportOpen: boolean;
  stored: boolean; // project and media are kept on this device between visits
}

let state: State = {
  view: 'home', project: newProject(), past: [], future: [], sel: [], panel: 'media', inspect: 'basic', sheet: null, zoom: 60, snap: true,
  sound: {}, importing: [], toasts: [], mode: 'none', exportOpen: false, stored: false,
};
const subs = new Set<() => void>();
export const get = () => state;
export const set = (p: Partial<State>) => { state = { ...state, ...p }; for (const f of subs) f(); };
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** Selector must return a stable value (a primitive or something already in the state). */
export const useStore = <T,>(f: (s: State) => T): T => useSyncExternalStore(subscribe, () => f(state));

export const player = new Player();
export const usePlaying = () => useSyncExternalStore(player.subscribe, () => player.playing);
/** Time that updates when paused or seeking; for smooth motion while playing read player.now() in an animation frame. */
export const useTime = () => useSyncExternalStore(player.subscribe, () => player.time);

/** Told about every change to the project; storage hooks in here to save. */
export const onProject = new Set<(p: Project) => void>();
/** Told about every new asset with its file; storage hooks in here to keep it. */
export const onAsset = new Set<(a: Asset, b: Blob) => void>();

let sending = 0;
/** While the stage crops, masks or picks a colour it shows a variant of the project. Set `f`, then call showPreview(). */
export const previewAs: { f: ((p: Project) => Project) | null } = { f: null };
const push = () => {
  if (sending) return;
  sending = requestAnimationFrame(() => { sending = 0; player.setProject(previewAs.f?.(state.project) ?? state.project, projectDuration(state.project)); });
};
export const showPreview = push;

let lastMerge = '', lastAt = 0, held = false;
/** Changes the project. Calls with the same `merge` key in quick succession become one undo step. */
/** Return `false` from `fn` when nothing could be done: the project and the undo steps stay as they are. */
export const edit = (fn: (p: Project) => void | false, merge = '') => { const next = structuredClone(state.project); if (fn(next) !== false) commit(next, merge); };
const commit = (next: Project, merge: string) => {
  ops.normalize(next);
  const now = performance.now(), join = merge !== '' && merge === lastMerge && (held || now - lastAt < 1200);
  if (relink((join && state.past.at(-1)) || state.project, state.project, next)) ops.normalize(next);
  next.modified = Date.now();
  lastMerge = merge; lastAt = now;
  const ids = new Set(next.tracks.flatMap((t) => t.clips.map((c) => c.id)));
  set({ project: next, past: join ? state.past : [...state.past.slice(-99), state.project], future: [], sel: state.sel.filter((x) => ids.has(x)) });
  push();
  for (const f of onProject) f(next);
};
/** Ends a gesture so the next edit starts a new undo step. */
export const settle = () => { lastMerge = ''; held = false; };
/** Starts a gesture: until settle(), edits with the same merge key stay one undo step however long the finger rests. */
export const hold = () => { lastMerge = ''; held = true; };

/** Changes the primary selected clip, or the given one. */
export const editClip = (id: string, fn: (c: Clip) => void, merge = '') => {
  // Copies only this clip and the lists around it, so a slider stays instant in a project with hundreds of clips.
  const f = findClip(state.project, id);
  if (!f) return;
  const clip = structuredClone(f.clip);
  fn(clip);
  commit({ ...state.project, tracks: state.project.tracks.map((t) => (t.id === f.track.id ? { ...t, clips: t.clips.map((c) => (c.id === id ? clip : c)) } : { ...t, clips: [...t.clips] })) }, merge && `${merge}:${id}`);
};

export const load = (p: Project, view: State['view'] = 'editor') => { lastMerge = ''; set({ project: p, past: [], future: [], sel: [], view, sheet: null, mode: 'none' }); push(); player.pause(); player.time = 0; player.remote.send({ type: 'seek', t: 0 }); player.emit(); };
const swap = (p: Project, past: Project[], future: Project[]) => { lastMerge = ''; const ids = new Set(p.tracks.flatMap((t) => t.clips.map((c) => c.id))); set({ project: p, past, future, sel: state.sel.filter((x) => ids.has(x)) }); push(); for (const f of onProject) f(p); };
export const undo = () => { const p = state.past.at(-1); if (p) swap(p, state.past.slice(0, -1), [state.project, ...state.future]); };
export const redo = () => { const p = state.future[0]; if (p) swap(p, [...state.past, state.project], state.future.slice(1)); };

let tn = 1;
export const toast = (text: string, o: { bad?: boolean; action?: Toast['action'] } = {}) => { const id = tn++; set({ toasts: [...state.toasts.slice(-2), { id, text, ...o }] }); setTimeout(() => set({ toasts: state.toasts.filter((t) => t.id !== id) }), o.bad || o.action ? 7000 : 3200); };
player.onNote = (_k, m) => toast(m, { bad: true });

/** Selects a clip and everything grouped with it. */
export const select = (id: string | null, add = false) => {
  if (id === null) { set({ sel: [] }); return; }
  const ids = groups.withGroups(state.project, [id]);
  set({ sel: !add ? ids : state.sel.includes(id) ? state.sel.filter((x) => !ids.includes(x)) : [...state.sel.filter((x) => !ids.includes(x)), ...ids] });
};
/** A tap: first the whole group, then the one clip in it, then the group again. */
export const tapSelect = (id: string) => { if (state.sel.length > 1 && state.sel.includes(id) && groups.groupOf(state.project, state.sel)) set({ sel: [id] }); else select(id); };
export const primary = (s: State = state) => findClip(s.project, s.sel.at(-1))?.clip ?? null;
export const useClip = () => useStore((s) => findClip(s.project, s.sel.at(-1))?.clip ?? null);

// ---------- media ----------

/** Reads the waveform and beats of an asset once. */
export const listen = (a: Asset) => {
  if (!a.hasAudio && a.kind !== 'audio') return;
  if (state.sound[a.id]) return;
  const put = (s: Sound) => set({ sound: { ...state.sound, [a.id]: s } });
  put({ peaks: new Uint8Array(0), bpm: 0, beats: [] });
  player.remote.call<Sound>('peaks', [a.id], ((v: Uint8Array) => put({ peaks: v, bpm: 0, beats: [] })) as never).then(put, () => {});
};

/** Adds files to the project's library. Returns the assets that worked. */
export const importFiles = async (files: (File | { blob: Blob; name: string; builtin?: boolean })[]): Promise<Asset[]> => {
  const out: Asset[] = [];
  for (const f of files) {
    const blob = f instanceof File ? f : f.blob, name = f.name;
    const row = { name, done: false };
    set({ importing: [...state.importing, row] });
    try {
      const a = await player.importFile(uid('a'), blob, name);
      if (!(f instanceof File) && f.builtin) a.builtin = true;
      const p = structuredClone(state.project); p.assets.push(a); // not an undo step: the library stays when edits are undone
      set({ project: p, past: state.past.map((q) => ({ ...q, assets: [...q.assets, a] })), future: state.future.map((q) => ({ ...q, assets: [...q.assets, a] })) });
      push();
      for (const g of onProject) g(p);
      for (const g of onAsset) g(a, blob);
      out.push(a);
      listen(a);
    } catch (e) { toast((e as Error).message, { bad: true }); }
    set({ importing: state.importing.filter((r) => r !== row) });
  }
  return out;
};

/** Puts assets on the timeline at the playhead and selects the first. */
export const addAssets = (as: Asset[], to?: 'main' | 'overlay' | 'audio', at = player.now()) => {
  let first: string | null = null;
  edit((p) => { let i = ops.insertIndexAt(p, at), t = at; for (const a of as) { const id = ops.addAsset(p, a, t, to, i); first ??= id; if (a.kind !== 'audio' && to !== 'overlay') i++; else t += a.duration || 3; } });
  if (first) select(first);
  return first;
};
/** Puts a ready-made clip (text, sticker, effect layer) at the playhead. */
export const addClip = (c: Clip) => { edit((p) => { c.start = Math.max(0, player.now()); ops.place(p, c); }); select(c.id); return c.id; };

// ---------- common edits, shared by buttons, keys and the phone toolbar ----------

const targets = () => {
  if (state.sel.length) return state.sel;
  const t = player.now(), c = mainTrack(state.project).clips.find((x) => t >= x.start && t < clipEnd(x));
  return c ? [c.id] : [];
};
export const act = {
  split: () => {
    const t = player.now(), ids = targets(), made: string[] = [];
    edit((p) => { for (const id of ids) { const n = ops.split(p, id, t); if (n) made.push(n); } if (!made.length) return false; groups.remark(made.map((id) => findClip(p, id)!.clip)); });
    if (made.length) select(made.at(-1)!); else toast('Move the playhead over a clip to split it.');
  },
  remove: () => {
    const ids = targets(), more = attached(state.project, ids).length; if (!ids.length) return;
    edit((p) => ops.remove(p, ids));
    if (more) toast(more > 1 ? `Also removed ${more} linked clips that were over it` : 'Also removed the linked clip that was over it', { action: { label: 'Undo', run: undo } });
  },
  duplicate: () => {
    const ids = targets(); let made: string[] = []; if (!ids.length) return;
    edit((p) => { if (ids.length > 1) made = groups.duplicateAll(p, ids); else { const n = ops.duplicate(p, ids[0]); if (n) { made = [n]; delete findClip(p, n)!.clip.group; } } });
    if (made.length) set({ sel: made });
  },
  trimToHead: (edge: 'l' | 'r') => {
    const t = player.now(), ids = targets(), whole = groups.groupOf(state.project, ids);
    edit((p) => {
      if (whole) { const cs = ids.map((id) => findClip(p, id)!.clip), a = Math.min(...cs.map((c) => c.start)), b = Math.max(...cs.map(clipEnd)); if (t <= a || t >= b) return false; groups.trimAll(p, ids, edge, edge === 'l' ? t - a : t - b); return; }
      let did = false; for (const id of ids) { const f = findClip(p, id); if (f && t > f.clip.start && t < clipEnd(f.clip)) { ops.trim(p, id, edge, edge === 'l' ? t - f.clip.start : t - clipEnd(f.clip)); did = true; } } return did ? undefined : false;
    });
  },
  group: () => { const ids = state.sel; edit((p) => groups.group(p, ids)); if (ids.length > 1) toast('Grouped. Tap a clip again to choose just that one.'); },
  ungroup: () => { const ids = state.sel; edit((p) => groups.ungroup(p, ids)); },
  /** Switches clips off without taking them out, or on again. */
  toggleOff: () => { const ids = targets(), on = ids.every((id) => findClip(state.project, id)?.clip.off); if (ids.length) edit((p) => { for (const id of ids) { const c = findClip(p, id)?.clip; if (c) { if (on) delete c.off; else c.off = true; } } }); },
  freeze: () => { const c = primary() ?? findClip(state.project, targets()[0])?.clip; if (!c || c.kind !== 'video') return toast('Select a video clip to freeze a frame.'); const t = Math.min(Math.max(player.now(), c.start), clipEnd(c) - 0.01), a = assetOf(state.project, c); let n: string | null = null; edit((p) => { n = ops.freeze(p, c.id, t, Math.min(sourceTime(c, t), (a?.duration ?? 1e9) - 0.02)); }); if (n) select(n); },
  reverse: () => { for (const id of targets()) editClip(id, (c) => { c.reverse = !c.reverse; }); },
  detach: () => { const c = primary(); let n: string | null = null; if (c) edit((p) => { n = ops.detachAudio(p, c.id); }); if (n) select(n); },
  toOverlay: () => { const c = primary(); if (c) edit((p) => { const f = findClip(p, c.id)!; if (f.track.kind === 'main') ops.move(p, c.id, c.start, 'new'); else ops.move(p, c.id, c.start, 'main'); }); },
};
let clipboard: Clip[] = [];
export const hasCopy = () => clipboard.length > 0;
export const copy = () => { clipboard = structuredClone(state.sel.map((id) => findClip(state.project, id)?.clip).filter((c): c is Clip => !!c)); if (clipboard.length) toast(clipboard.length > 1 ? `Copied ${clipboard.length} clips` : 'Copied'); };
export const paste = () => { if (!clipboard.length) return; const t = player.now(), base = Math.min(...clipboard.map((c) => c.start)); const made = structuredClone(clipboard); groups.remark(made); edit((p) => { for (const c of made) { c.id = uid(); c.start = t + c.start - base; c.trans = null; ops.place(p, c); } }); set({ sel: made.map((c) => c.id) }); };
export const cutOut = () => { const more = attached(state.project, state.sel); if (more.length) set({ sel: [...more, ...state.sel] }); copy(); const ids = state.sel; if (ids.length) edit((p) => ops.remove(p, ids)); };

declare global { interface Window { epic: unknown } }
window.epic = { get, set, edit, editClip, player, importFiles, addAssets, ops, groups, act, load, select };
