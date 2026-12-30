// One small store. The project is immutable from the outside: every edit clones it, changes the copy,
// tidies it and pushes the old one onto the undo stack.
import { useSyncExternalStore } from 'react';
import { type Asset, type Clip, type Extra, type Project, assetOf, clipEnd, findClip, mainTrack, newProject, projectDuration, sourceTime, timelineTime, twin, uid } from '../core/model.ts';
import * as ops from '../core/ops.ts';
import { attached, relink, flipLink } from '../core/link.ts';
import * as groups from '../core/groups.ts';
import { resheet } from '../core/surface.ts';
import { type LookPart, partsFor, pasteLook } from '../core/look.ts';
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
  /** Files on their way into the project, those done of the same batch included. `quiet`: made by the app, not brought by the person. */
  importing: { name: string; done: boolean; size: number; quiet?: boolean }[];
  /** The device's file chooser is open, or it has given files that are not being read yet. */
  picking: null | 'open' /* perhaps still choosing */ | 'wait' | 'got';
  toasts: Toast[];
  mode: 'none' | 'crop' | 'mask' | 'pick' | 'detail' | 'match'; // what the stage handles do
  space: boolean; // the 3D window is open (ui/space)
  exportOpen: boolean;
  work: { name: string; at: number; stop: () => void } | null; // a longer job of the engine
  adding: boolean; // phone: taps add clips to the selection
  looks: number; // goes up when a look is copied
  texts: boolean; // the text panel shows the list of all texts
  onClip: { effect: boolean; text: boolean }; // desktop: what the library offers goes onto the selected clip, not into a new one
  fxBody: boolean; // the effects picker shows those for people
  stored: boolean; // project and media are kept on this device between visits
}

let state: State = {
  view: 'home', project: newProject(), past: [], future: [], sel: [], panel: 'media', inspect: 'basic', sheet: null, zoom: 60, snap: true,
  sound: {}, importing: [], picking: null, toasts: [], mode: 'none', space: false, exportOpen: false, work: null, adding: false, looks: 0, texts: false, onClip: { effect: false, text: false }, fxBody: false, stored: false,
};
const subs = new Set<() => void>();
export const get = () => state;
export const set = (p: Partial<State>) => { state = { ...state, ...p }; if (state.adding && !state.sel.length) state.adding = false; for (const f of subs) f(); };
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
/** The same for colour tables and fonts. */
export const onExtra = new Set<(x: Extra, b: Blob) => void>();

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
export const edit = (fn: (p: Project) => void | false, merge = '') => { const next = twin(state.project); if (fn(next) !== false) commit(next, merge); };
/** While one typed sentence is carried out, all its edits become one step to undo. */
let one: { any: boolean } | null = null;
export const asOne = async <T,>(fn: () => Promise<T>): Promise<T> => { const mine = (one = { any: false }); lastMerge = ''; try { return await fn(); } finally { if (one === mine) one = null; lastMerge = ''; } };
const commit = (next: Project, merge: string) => {
  ops.normalize(next);
  const more = !!one?.any, now = performance.now(), join = merge !== '' && merge === lastMerge && (held || now - lastAt < 1200);
  if (relink((join && state.past.at(-1)) || state.project, state.project, next)) ops.normalize(next);
  next.modified = Date.now();
  lastMerge = merge; lastAt = now; if (one) one.any = true;
  const ids = new Set(next.tracks.flatMap((t) => t.clips.map((c) => c.id)));
  set({ project: next, past: join || more ? state.past : [...state.past.slice(-99), state.project], future: [], sel: state.sel.filter((x) => ids.has(x)) });
  push();
  for (const f of onProject) f(next);
};
/** Ends a gesture so the next edit starts a new undo step. */
/** What the app found out about a clip by itself is no step of the person's: it goes into the project as it is, and into every state undo and redo lead to. */
export const learn = (id: string, fn: (c: Clip) => boolean) => {
  const one = (p: Project) => { const f = findClip(p, id); if (!f) return p; const q = twin(p); return fn(findClip(q, id)!.clip) ? q : p; }, next = one(state.project); if (next === state.project) return;
  set({ project: next, past: state.past.map(one), future: state.future.map(one) }); push(); for (const g of onProject) g(next);
};
export const settle = () => { lastMerge = ''; held = false; };
/** Starts a gesture: until settle(), edits with the same merge key stay one undo step however long the finger rests. */
export const hold = () => { lastMerge = ''; held = true; };
// Sliders everywhere: one drag is one undo step, however slow the device or the finger.
addEventListener('pointerdown', (e) => { if ((e.target as Element).matches?.('input[type=range]')) hold(); }, true);
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, (e) => { if (held && (e.target as Element).matches?.('input[type=range]')) { held = false; lastAt = performance.now(); } }, true);

/** Changes the primary selected clip, or the given one. */
export const editClip = (id: string, fn: (c: Clip) => void, merge = '') => {
  // Copies only this clip and the lists around it, so a slider stays instant in a project with hundreds of clips.
  const f = findClip(state.project, id);
  if (!f) return;
  const clip = structuredClone(f.clip);
  fn(clip);
  commit({ ...state.project, tracks: state.project.tracks.map((t) => (t.id === f.track.id ? { ...t, clips: t.clips.map((c) => (c.id === id ? clip : c)) } : { ...t, clips: [...t.clips] })) }, merge && `${merge}:${id}`);
};

export const load = (p: Project, view: State['view'] = 'editor') => { lastMerge = ''; set({ project: p, past: [], future: [], sel: [], view, sheet: null, mode: 'none', space: false }); push(); player.pause(); player.time = 0; player.remote.send({ type: 'seek', t: 0 }); player.emit(); };
const swap = (p: Project, past: Project[], future: Project[]) => { lastMerge = ''; if (one) one.any = false; const ids = new Set(p.tracks.flatMap((t) => t.clips.map((c) => c.id))); set({ project: p, past, future, sel: state.sel.filter((x) => ids.has(x)) }); push(); for (const f of onProject) f(p); };
/** Steps that a window keeps of its own between those of the project, such as the marked points of the 3D window. undo and redo say whether they had one to take. moved: the project went a step, `from` is what it was. can: 1 one to undo, 2 one to redo. */
export const between: { undo?: () => boolean; redo?: () => boolean; moved?: (from: Project) => void; can?: () => number } = {};
export const canStep = (s: State) => (s.past.length ? 1 : 0) | (s.future.length ? 2 : 0) | (between.can?.() ?? 0);
export const undo = () => { if (between.undo?.()) return; const p = state.past.at(-1), was = state.project; if (p) { swap(p, state.past.slice(0, -1), [was, ...state.future]); between.moved?.(was); } };
export const redo = () => { if (between.redo?.()) return; const p = state.future[0], was = state.project; if (p) { swap(p, [...state.past, was], state.future.slice(1)); between.moved?.(was); } };

let tn = 1;
/** Errors of the machine room are of no use to anyone reading them. They wait behind Details, for a report. */
const RAW = /https?:|\bURL\b|undefined|\bnull\b|not a function|TypeError|Failed to|wasm|\.(json|js|onnx|bin)\b|\[object|0x[0-9a-f]/i;
export const toast = (text: string, o: { bad?: boolean; raw?: boolean; action?: Toast['action'] } = {}) => {
  if (o.bad && !o.raw && RAW.test(text)) { const full = text; console.error('shown as a short message:', full); text = 'That did not work. Try it again.'; o = { ...o, action: o.action ?? { label: 'Details', run: () => toast(full, { bad: true, raw: true }) } }; }
  const id = tn++; set({ toasts: [...state.toasts.filter((t) => t.text !== text && !(o.bad && t.bad)).slice(-2), { id, text, bad: o.bad, action: o.action }] }); setTimeout(() => set({ toasts: state.toasts.filter((t) => t.id !== id) }), o.bad || o.action ? 7000 : 3200); };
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

/** Listening jobs by asset, for those who need to know when one is over. */
export const listening = new Map<string, Promise<void>>();
/** Reads the waveform and beats of an asset once. */
export const listen = (a: Asset) => {
  if (!a.hasAudio && a.kind !== 'audio') return;
  if (state.sound[a.id]) return;
  const put = (s: Sound) => set({ sound: { ...state.sound, [a.id]: s } });
  put({ peaks: new Uint8Array(0), bpm: 0, beats: [] });
  listening.set(a.id, player.peaks<Sound>(a, (v) => put({ peaks: v, bpm: 0, beats: [] })).then(put, () => {}));
};

/** Files on their way in, for the box that shows how far they are. The whole batch stays listed until its last file is in, so "2 of 3" stays true. */
export const onTheWay = (l: { name: string; size: number; quiet?: boolean }[]) => {
  const rows = l.map((f) => ({ name: f.name, done: false, size: f.size, quiet: f.quiet })); set({ importing: [...state.importing, ...rows], picking: null });
  return { step: (i: number) => { const was = rows[i]; if (!was || was.done) return; rows[i] = { ...was, done: true }; set({ importing: state.importing.map((r) => (r === was ? rows[i] : r)) }); }, end: () => set({ importing: state.importing.filter((r) => !rows.includes(r as (typeof rows)[number])), picking: null }) };
};

/** Adds files to the project's library. Returns the assets that worked. */
export const importFiles = async (files: (File | { blob: Blob; name: string; builtin?: boolean })[]): Promise<Asset[]> => {
  const out: Asset[] = [], way = onTheWay(files.map((f) => ({ name: f.name, size: (f instanceof File ? f : f.blob).size, quiet: !(f instanceof File) && !!f.builtin })));
  for (const [i, f] of files.entries()) {
    const blob = f instanceof File ? f : f.blob, name = f.name;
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
    way.step(i);
  }
  way.end();
  return out;
};

/** Takes a file into the library that was looked at before, on the page for choosing clips. `fresh`: it is not kept on this device yet. */
export const takeIn = async (a: Asset, blob: Blob, fresh: boolean) => {
  if (!player.blobs.has(a.id)) await player.restore(a, blob); if (state.project.assets.some((x) => x.id === a.id)) return; const more = (q: Project) => ({ ...q, assets: [...q.assets, a] });
  set({ project: more(state.project), past: state.past.map(more), future: state.future.map(more) }); push(); for (const g of onProject) g(state.project); if (fresh) for (const g of onAsset) g(a, blob); listen(a);
};

/** Adds a colour table or a font from a file to the project. Like footage it stays when edits are undone. */
export const addExtra = async (kind: Extra['kind'], file: File): Promise<Extra | null> => {
  const x: Extra = { id: uid('x'), kind, name: file.name.replace(/\.\w{2,5}$/, '').slice(0, 60), size: file.size }, more = (p: Project) => ({ ...p, files: [...p.files, x] });
  try { await player.giveExtra(x, file); } catch (e) { toast(kind === 'font' ? `${file.name}: ${(e as Error).message}` : (e as Error).message, { bad: true }); return null; }
  set({ project: more(state.project), past: state.past.map(more), future: state.future.map(more) }); push();
  for (const g of onProject) g(state.project);
  for (const g of onExtra) g(x, file);
  return x;
};

/** A song that goes on after the last picture would leave a black ending. Said once, with the way out; nothing changes by itself. */
const offerEnd = () => { if (ops.soundOver(state.project) > 0.5) toast('This sound is longer than your video.', { action: { label: 'End it with the video', run: () => edit(ops.endWithFilm) } }); };

/** Puts assets on the timeline at the playhead and selects the first. */
export const addAssets = (as: Asset[], to?: 'main' | 'overlay' | 'audio', at = player.now()) => {
  let first: string | null = null;
  edit((p) => { let i = ops.insertIndexAt(p, at), t = at; for (const a of as) { const id = ops.addAsset(p, a, t, to, i); first ??= id; if (a.kind !== 'audio' && to !== 'overlay') i++; else t += a.duration || 3; } });
  if (first) select(first);
  if (as.some((a) => a.kind === 'audio')) offerEnd();
  return first;
};
/** Set while the 3D window is open: it stands a new layer in the scene before it is added, and says between which other layers it goes. */
export const landing: { f: ((c: Clip) => void) | null; put?: (p: Project, c: Clip) => void } = { f: null };
/** Changes the project in all steps at once, for what was found out about a file rather than done to the edit: undo leaves it alone. */
export const quietly = (fn: (p: Project) => Project) => { set({ project: fn(state.project), past: state.past.map(fn), future: state.future.map(fn) }); push(); for (const g of onProject) g(state.project); };
/** Puts a ready-made clip (text, sticker, effect layer) at the playhead. One that flies in cannot be seen in its first
 *  moment, so the playhead goes on to where it has arrived. */
export const addClip = (c: Clip) => {
  c.start = Math.max(0, player.now()); landing.f?.(c); edit((p) => { (landing.put ?? ops.place)(p, c); }); select(c.id);
  if (!player.playing && c.animIn && !c.space) player.seek(c.start + Math.min(c.animInDur, c.dur / 2) + 1e-3);
  return c.id;
};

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
    edit((p) => { if (ids.length > 1) made = groups.duplicateAll(p, ids); else { const n = ops.duplicate(p, ids[0]); if (n) { made = [n]; delete findClip(p, n)!.clip.group; } } resheet(made.map((id) => findClip(p, id)!.clip)); });
    if (made.length) set({ sel: made });
  },
  trimToHead: (edge: 'l' | 'r') => {
    const t = player.now(), ids = targets(), whole = groups.groupOf(state.project, ids);
    edit((p) => {
      if (whole) { const cs = ids.map((id) => findClip(p, id)!.clip), a = Math.min(...cs.map((c) => c.start)), b = Math.max(...cs.map(clipEnd)); if (t <= a || t >= b) return false; groups.trimAll(p, ids, edge, edge === 'l' ? t - a : t - b); return; }
      let did = false; for (const id of ids) { const f = findClip(p, id); if (f && t > f.clip.start && t < clipEnd(f.clip)) { ops.trim(p, id, edge, edge === 'l' ? t - f.clip.start : t - clipEnd(f.clip)); did = true; } } return did ? undefined : false;
    });
  },
  group: () => { const ids = state.sel; if (ids.length < 2) return toast('Choose two or more clips to group them.'); set({ adding: false }); edit((p) => groups.group(p, ids)); toast('Grouped. Tap a clip again to choose just that one.'); },
  ungroup: () => { const ids = state.sel; if (ids.length < 2) return toast('Choose two or more clips to group them.'); set({ adding: false }); edit((p) => groups.ungroup(p, ids)); },
  /** Moves the selected clips in front of or behind the other layers. */
  restack: (to: 'up' | 'down' | 'top' | 'bottom') => { const ids = to === 'up' || to === 'top' ? state.sel : [...state.sel].reverse(); let n = 0; edit((p) => { for (const id of ids) if (ops.restack(p, id, to)) n++; return n ? undefined : false; }); settle(); if (!n) toast(to === 'up' || to === 'top' ? 'It is already in front.' : 'It is already behind the other layers.'); },
  /** Switches clips off without taking them out, or on again. */
  toggleOff: () => { const ids = targets(), on = ids.every((id) => findClip(state.project, id)?.clip.off); if (ids.length) edit((p) => { for (const id of ids) { const c = findClip(p, id)?.clip; if (c) { if (on) delete c.off; else c.off = true; } } }); },
  freeze: () => { const c = primary() ?? findClip(state.project, targets()[0])?.clip; if (!c || c.kind !== 'video') return toast('Select a video clip to freeze a frame.'); const t = Math.min(Math.max(player.now(), c.start), clipEnd(c) - 0.01), a = assetOf(state.project, c); let n: string | null = null; edit((p) => { n = ops.freeze(p, c.id, t, Math.min(sourceTime(c, t), (a?.duration ?? 1e9) - 0.02)); }); if (n) select(n); },
  reverse: () => { const ids = targets(); if (ids.length) edit((p) => { for (const id of ids) ops.reverse(p, id); }); },
  detach: () => { const c = primary(); let n: string | null = null; if (c) edit((p) => { n = ops.detachAudio(p, c.id); }); if (n) select(n); },
  recover: () => { const c = primary(); if (c) edit((p) => (ops.recoverAudio(p, c.id) ? undefined : false)); },
  /** Lets go of what lies over the main track, or ties it again. */
  link: () => { const c = primary(); if (!c) return; let on = false; edit((p) => { on = flipLink(p, c.id); }); const main = findClip(state.project, c.id)?.track.kind === 'main'; toast(main ? (on ? 'What lies over this clip follows it again.' : 'What lies over this clip now stays where it is.') : on ? 'It follows the main clip under it again.' : 'It now stays where it is when the main clips change.'); },
  toOverlay: () => { const c = primary(); if (c) edit((p) => { const f = findClip(p, c.id)!; if (f.track.kind === 'main') ops.move(p, c.id, c.start, 'new'); else ops.move(p, c.id, c.start, 'main'); }); },
};
// ---------- longer jobs of the engine ----------
/** Runs an engine call with a progress line and a Stop button. Nothing comes back when it was stopped or failed. */
export const working = async <T,>(name: string, call: string, args: unknown[]): Promise<T | null> => {
  if (state.work) { toast('One thing at a time. Wait for the other job or stop it.'); return null; }
  player.pause();
  const job = player.remote.call<T>(call, args, ((at: number) => { if (state.work) set({ work: { ...state.work, at } }); }) as never);
  set({ work: { name, at: 0, stop: () => void player.remote.call('cancel', [job.id]) } });
  try { return await job; } catch (e) { const m = (e as Error).message; if (m !== 'cancelled') toast(m, { bad: true }); return null; } finally { set({ work: null }); }
};
export const splitScenes = async () => {
  const c = primary(); if (!c || c.kind !== 'video' || c.still || !c.assetId) return toast('Select a video clip to split it at its scene changes.');
  const cuts = await working<number[]>('Looking for scene changes', 'cuts', [c.assetId, c.in, c.in + c.span]); if (!cuts) return;
  let n = 0; edit((p) => { const now = findClip(p, c.id)?.clip; if (now) n = ops.splitAt(p, c.id, cuts.filter((s) => s > now.in + 0.1 && s < now.in + now.span - 0.1).map((s) => timelineTime(now, s))); return n ? undefined : false; });
  settle(); toast(n ? `Split into ${n + 1} clips` : 'No scene change was found in this clip.');
};

// ---------- the look of a clip ----------
let look: Clip | null = null;
export const copiedLook = () => look;
export const copyLook = () => { const c = primary(); if (!c) return; look = structuredClone(c); toast('Look copied. Select other clips and paste it.'); set({ looks: state.looks + 1 }); };
/** Clips a look can go to: the ones selected now, or every clip it fits. */
export const lookTargets = (all: boolean): Clip[] => (all ? state.project.tracks.filter((t) => !t.locked).flatMap((t) => t.clips) : state.sel.map((id) => findClip(state.project, id)?.clip).filter((c): c is Clip => !!c)).filter((c) => !!look && c.id !== look.id && partsFor(look, [c]).length > 0);
export const applyLook = (ids: string[], parts: LookPart[]) => {
  let n = 0; const from = look; if (!from) return;
  edit((p) => { for (const id of ids) { const c = findClip(p, id)?.clip; if (c && pasteLook(from, c, parts)) n++; } return n ? undefined : false; });
  settle(); if (n) toast(n === 1 ? 'Look pasted on 1 clip' : `Look pasted on ${n} clips`);
};
export const askLook = () => { if (!look) toast('Copy the look of a clip first.'); else if (!lookTargets(false).length) toast('Select the clips that should get this look.'); else set({ sheet: 'look' }); };

let clipboard: Clip[] = [];
export const hasCopy = () => clipboard.length > 0;
export const copy = () => { clipboard = structuredClone(state.sel.map((id) => findClip(state.project, id)?.clip).filter((c): c is Clip => !!c)); if (clipboard.length) toast(clipboard.length > 1 ? `Copied ${clipboard.length} clips` : 'Copied'); };
export const paste = () => { if (!clipboard.length) return; const t = player.now(), base = Math.min(...clipboard.map((c) => c.start)); const made = structuredClone(clipboard); groups.remark(made); resheet(made); edit((p) => { for (const c of made) { c.id = uid(); c.start = t + c.start - base; c.trans = null; ops.place(p, c); } }); set({ sel: made.map((c) => c.id) }); };
export const cutOut = () => { const more = attached(state.project, state.sel); if (more.length) set({ sel: [...more, ...state.sel] }); copy(); const ids = state.sel; if (ids.length) edit((p) => ops.remove(p, ids)); };

declare global { interface Window { epic: unknown } }
window.epic = { get, set, edit, editClip, player, importFiles, addAssets, ops, groups, act, load, select, addExtra, splitScenes, look: { copyLook, applyLook } };
