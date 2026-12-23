// Everything is kept on this device. Projects, covers and waveforms go to IndexedDB; the video, photo and sound
// files go to the browser's private file system, copied in the background so editing never waits for them.
import { useSyncExternalStore } from 'react';
import { type Asset, type Clip, type Extra, type Project, RATIOS, newClip, newProject, projectDuration, uid } from '../../core/model.ts';
import { type Sound, addAssets, get, importFiles, listen, load, onAsset, onExtra, onProject, player, set, subscribe, toast } from '../store.ts';
import { fontId, ownFont } from '../../engine/fonts.ts';
import { erase, openDb, read, readAll, write } from './db.ts';

/** What Home shows of a project without opening it. */
export interface Card { id: string; name: string; created: number; modified: number; duration: number; width: number; height: number; clips: number; bytes: number; cover: Blob | null; assets: string[]; deleted?: number }
interface FileRecord { id: string; name: string; type: string; size: number; where: 'opfs' | 'db'; idle?: number /* since when no project uses it */ }
export interface Shelf {
  ready: boolean;
  /** 'device': kept between visits. 'memory': gone when the tab closes. */
  mode: 'device' | 'memory';
  cards: Card[];
  usage: number; quota: number;
  saved: 'yes' | 'saving' | 'no';
  copying: { name: string; at: number } | null;
  /** Assets of the open project whose file is not on this device. */
  missing: Asset[];
  opening: string | null;
  /** Files that could not be stored: they work until the page is closed. */
  loose: string[];
}
let shelf: Shelf = { ready: false, mode: 'memory', cards: [], usage: 0, quota: 0, saved: 'yes', copying: null, missing: [], opening: null, loose: [] };
const subs = new Set<() => void>();
const put = (p: Partial<Shelf>) => { shelf = { ...shelf, ...p }; for (const f of subs) f(); };
export const useShelf = <T,>(f: (s: Shelf) => T): T => useSyncExternalStore((g) => { subs.add(g); return () => { subs.delete(g); }; }, () => f(shelf));
export const getShelf = () => shelf;

const OPEN = 'epic.open', TRY = 'epic.opening';
const local = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* blocked */ } } };
const mb = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
export const sizeText = mb;

// ---- files ----
let filesOk = false; // private file system available
let copier: Worker | null = null, jobs = 0;
const open = new Map<number, { ok: () => void; no: (e: Error) => void; at?: (v: number) => void }>();
const failed: typeof queue = []; // tried again once there is more room
const disk = (path: string, blob: Blob | null, at?: (v: number) => void) => new Promise<void>((ok, no) => {
  if (!copier) {
    copier = new Worker(new URL('../../engine/files.worker.ts', import.meta.url), { type: 'module' });
    copier.onmessage = (e: MessageEvent<{ id: number; ok?: boolean; at?: number; name?: string; message?: string }>) => { const m = e.data, j = open.get(m.id); if (m.at !== undefined) { j?.at?.(m.at); return; } open.delete(m.id); if (m.ok) j?.ok(); else { const x = new Error(m.message); x.name = m.name ?? 'Error'; j?.no(x); } };
    copier.onerror = () => { for (const j of open.values()) j.no(new Error('The copy stopped.')); open.clear(); copier = null; };
  }
  const id = ++jobs; open.set(id, { ok, no, at }); copier.postMessage({ id, path, blob });
});
const root = () => navigator.storage.getDirectory();
const dir = async (name: string) => { try { return await (await root()).getDirectoryHandle(name); } catch { return null; } };
const listDir = async (name: string) => { const d = await dir(name), out: { name: string; size: number; at: number }[] = []; if (d) for await (const [n, h] of (d as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) if (h.kind === 'file') { const f = await (h as FileSystemFileHandle).getFile(); out.push({ name: n, size: f.size, at: f.lastModified }); }; return out; };

const queue: { a: { id: string; name: string }; b: Blob }[] = [];
let copying = false;
const keepNext = async () => {
  if (copying || shelf.mode !== 'device') return;
  copying = true;
  while (queue.length) {
    const { a, b } = queue.shift()!;
    try {
      // On the list is not enough: the copy itself may be gone while its entry stayed.
      const r = await read<FileRecord>('files', a.id), there = r && (r.where === 'db' ? await read<Blob>('blobs', a.id) : await stored(a.id).catch(() => null)); if (there && there.size === b.size && r.size === b.size) continue;
      put({ copying: { name: a.name, at: 0 } });
      if (filesOk) { await disk(`media/${a.id}`, b, (at) => put({ copying: { name: a.name, at } })); if (!(await same(b, await stored(a.id)))) throw new Error('The copy cannot be read back.'); }
      else await write('blobs', a.id, b);
      await write('files', a.id, { id: a.id, name: a.name, type: b.type, size: b.size, where: filesOk ? 'opfs' : 'db' } satisfies FileRecord);
      if (shelf.loose.includes(a.id)) put({ loose: shelf.loose.filter((x) => x !== a.id) });
    } catch (e) {
      // Some browsers give a full disk another name, so the room that is left counts too.
      const left = await navigator.storage?.estimate?.().then((q) => (q.quota ?? Infinity) - (q.usage ?? 0), () => Infinity) ?? Infinity, full = (e as Error).name === 'QuotaExceededError' || left < b.size * 1.02;
      put({ loose: [...new Set([...shelf.loose, a.id])] }); failed.push({ a, b });
      toast(full ? `Not enough space to keep "${a.name}". You can edit with it now, but it will be missing next time.` : `"${a.name}" could not be kept on this device. It works until you close this page.`, { bad: true, action: full ? { label: 'Free up space', run: () => void freeSpace() } : undefined });
    }
  }
  copying = false;
  put({ copying: null });
  void measure();
};

const nap = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const stored = async (id: string) => (await (await (await root()).getDirectoryHandle('media')).getFileHandle(id)).getFile();
/** The same size, beginning and end: enough to know that a copy was written and can be read. */
const same = async (a: Blob, b: Blob) => { if (a.size !== b.size) return false; for (const at of [0, Math.max(0, a.size - 4096)]) { const [x, y] = await Promise.all([a, b].map(async (f) => new Uint8Array(await f.slice(at, at + 4096).arrayBuffer()))); if (x.some((v, i) => v !== y[i])) return false; } return true; };
/** Files that are here but could not be read this time. Phones refuse now and then, right after waking up for example. */
const shy = new Set<string>();
const fileOf = async (id: string, was?: { name: string; size: number }): Promise<Blob | null> => {
  const held = player.blobs.get(id);
  if (held) return held;
  shy.delete(id);
  for (let n = 0; n < 3; n++) {
    if (n) await nap(250 * n);
    try {
      const r = await read<FileRecord>('files', id);
      if (r?.where === 'db') { const b = await read<Blob>('blobs', id); return b && b.size === r.size ? new File([b], r.name, { type: r.type }) : null; }
      // A copy whose entry in the list was never written, because the page was closed at that moment, counts too.
      if (!r && (!was || !filesOk)) return null;
      const f = await stored(id), size = r?.size ?? was!.size; if (f.size !== size) return null;
      if (!r) await write('files', id, { id, name: was!.name, type: '', size, where: 'opfs' } satisfies FileRecord);
      return new File([f], r?.name ?? was!.name, { type: r?.type ?? '' });
    } catch (e) { if ((e as Error).name === 'NotFoundError') return null; }
  }
  shy.add(id); return null;
};

const measure = async () => { try { const e = await navigator.storage.estimate(); put({ usage: e.usage ?? 0, quota: e.quota ?? 0 }); } catch { /* not told */ } };

// ---- saving ----
let dirty: Project | null = null, timer = 0, writing: Promise<void> = Promise.resolve();
const cardOf = (p: Project, cover: Blob | null): Card => {
  return { id: p.id, name: p.name, created: p.created, modified: p.modified, duration: projectDuration(p), width: p.width, height: p.height, clips: p.tracks.reduce((n, t) => n + t.clips.length, 0), bytes: p.assets.reduce((n, a) => n + a.size, 0), cover, assets: [...p.assets, ...p.files].map((a) => a.id) };
};
/** Writes the latest state now. Edits in between are gathered for a moment so dragging a slider is one save. */
export const flush = () => {
  clearTimeout(timer); timer = 0;
  const p = dirty; dirty = null;
  if (!p) return writing;
  const card = cardOf(p, shelf.cards.find((c) => c.id === p.id)?.cover ?? null);
  put({ cards: [card, ...shelf.cards.filter((c) => c.id !== p.id)] });
  if (shelf.mode !== 'device') { memory.set(p.id, p); put({ saved: 'yes' }); return writing; }
  writing = writing.then(async () => {
    try { await write('projects', p.id, p); await write('cards', p.id, card); if (!dirty) put({ saved: 'yes' }); } catch (e) { put({ saved: 'no' }); toast((e as Error).name === 'QuotaExceededError' ? 'This device is out of space, so the last changes are not saved.' : 'The last changes could not be saved.', { bad: true }); dirty ??= p; timer = window.setTimeout(flush, 5000); }
  });
  return writing;
};
const memory = new Map<string, Project>();
const changed = (p: Project) => { dirty = p; if (shelf.saved !== 'saving') put({ saved: 'saving' }); clearTimeout(timer); timer = window.setTimeout(flush, 500); };

const saveCover = async () => {
  const p = get().project, card = shelf.cards.find((c) => c.id === p.id);
  if (!card || !projectDuration(p)) return;
  try {
    const cover = await player.remote.call<Blob>('cover'), now = shelf.cards.find((c) => c.id === p.id);
    if (!now || get().project.id !== p.id) return;
    const next = { ...now, cover };
    put({ cards: shelf.cards.map((c) => (c.id === p.id ? next : c)) });
    if (shelf.mode === 'device') await write('cards', p.id, next);
  } catch { /* keeps the old cover */ }
};

// ---- waveforms, so reopening a project does not listen to every file again ----
let sounds: Record<string, Sound> = {};
const keepSounds = () => {
  const now = get().sound;
  if (now === sounds || shelf.mode !== 'device') return;
  const was = sounds; sounds = now;
  for (const a of get().project.assets) { const s = now[a.id]; if (s && s !== was[a.id] && s.peaks.length >= a.duration * 50 * 0.96 - 5) void write('sounds', a.id, s).catch(() => {}); }
};

// ---- opening ----
/** Fills in whatever a project saved by an older version does not have yet. */
const upgrade = (p: Project): Project => {
  const base = newProject(), out: Project = { ...base, ...p, bg: { ...base.bg, ...p.bg }, assets: p.assets ?? [], files: p.files ?? [], markers: p.markers ?? [] };
  out.tracks = (p.tracks ?? base.tracks).map((t) => ({ ...t, clips: t.clips.map((c): Clip => { const d = newClip(c.kind); return { ...d, ...c, adjust: { ...d.adjust, ...c.adjust }, mask: { ...d.mask, ...c.mask }, chroma: { ...d.chroma, ...c.chroma }, crop: { ...d.crop, ...c.crop }, kf: c.kf ?? {} }; }) }));
  if (!out.tracks.some((t) => t.kind === 'main')) out.tracks.unshift(base.tracks[0]);
  return out;
};

let lock: (() => void) | null = null;
/** Two tabs saving the same project would overwrite each other, so say so. */
const claim = async (id: string) => {
  lock?.(); lock = null;
  if (!navigator.locks) return;
  await new Promise<void>((go) => { navigator.locks.request(`epic-project-${id}`, { ifAvailable: true }, (l) => { go(); if (!l) { toast('This project is open in another tab too. Close one of them, or changes will be lost.', { bad: true }); return; } return new Promise<void>((free) => { lock = free; }); }).catch(() => go()); });
};

let turn = 0; // the project asked for last wins, also over the one that opens by itself at the start
const enter = async (p: Project, my = ++turn): Promise<boolean> => {
  if (my !== turn) return false;
  local.set(OPEN, p.id);
  void claim(p.id);
  put({ missing: [], opening: p.id, saved: 'yes' });
  await player.clear();
  if (my !== turn) return false;
  set({ sound: {} }); sounds = get().sound;
  load(p);
  return true;
};

export const createProject = async (ratio: string, files: File[] = []) => {
  await flush();
  const n = shelf.cards.filter((c) => !c.deleted).length + 1, p = newProject(`Project ${n}`, ratio);
  await enter(p);
  put({ opening: null });
  void navigator.storage?.persist?.().catch(() => false);
  if (!files.length) return p;
  const as = await importFiles(files), v = as.find((a) => a.kind !== 'audio');
  if (ratio === 'auto' && v) { const r = RATIOS.reduce((x, y) => (Math.abs(Math.log((y.w / y.h) * (v.height / v.width))) < Math.abs(Math.log((x.w / x.h) * (v.height / v.width))) ? y : x)); set({ project: { ...get().project, width: r.w, height: r.h } }); }
  if (as.length) addAssets(as, undefined, 0);
  return p;
};

export const openProject = async (id: string) => {
  const my = ++turn;
  if (get().project.id === id && player.blobs.size) { local.set(OPEN, id); set({ view: 'editor' }); return; }
  await flush();
  const raw = shelf.mode === 'device' ? await read<Project>('projects', id) : memory.get(id);
  if (!raw) { toast('That project could not be found on this device.', { bad: true }); return; }
  const p = upgrade(raw);
  local.set(TRY, id); // if opening it brings the tab down, the next visit starts at Home instead of trying again
  if (!(await enter(p, my))) return;
  const cut = new Set(p.tracks.flatMap((t) => t.clips.map((c) => c.matte))); p.files = p.files.filter((x) => x.kind !== 'matte' || cut.has(x.id)); // older tries
  for (const x of p.files) { const b = await fileOf(x.id, x); if (b) await player.giveExtra(x, b).catch(() => {}); }
  const used = new Set(p.tracks.flatMap((t) => t.clips.map((c) => c.assetId)));
  // What is on the timeline first, so there is a picture as soon as possible.
  const order = [...p.assets].sort((a, b) => +used.has(b.id) - +used.has(a.id)), missing: Asset[] = [];
  for (const a of order) {
    if (get().project.id !== id) return;
    const b = await fileOf(a.id, a);
    if (!b) { missing.push(a); continue; }
    try { await player.restore(a, b); } catch { missing.push(a); player.blobs.delete(a.id); }
  }
  put({ missing, opening: null });
  local.set(TRY, null);
  if (missing.some((a) => shy.has(a.id))) toast('Some files could not be read just now. They are still here.', { bad: true, action: { label: 'Try again', run: () => void retry() } });
  else if (!missing.length) mend();
  for (const a of p.assets) { if (get().project.id !== id) return; if (missing.includes(a) || (!a.hasAudio && a.kind !== 'audio')) continue; const s = await read<Sound>('sounds', a.id).catch(() => undefined); if (s) { sounds = { ...get().sound, [a.id]: s }; set({ sound: sounds }); } else listen(a); }
};

export const pickFiles = (accept: string, many = true) => new Promise<File[]>((ok) => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = many; i.style.display = 'none';
  // iPhone only reports the choice when the field is part of the page.
  document.body.append(i);
  const end = (f: File[]) => { i.remove(); ok(f); };
  i.onchange = () => end([...(i.files ?? [])]); i.addEventListener('cancel', () => end([]));
  i.click();
});
export const MEDIA = 'video/*,image/*,audio/*,.mov,.mp4,.m4v,.webm,.mkv,.mp3,.m4a,.wav,.aac,.flac,.ogg,.heic';

/** Reads files of the open project again that were refused before. */
const retry = async () => {
  const left: Asset[] = []; for (const a of shelf.missing) { const b = await fileOf(a.id, a); if (!b) { left.push(a); continue; } try { await player.restore(a, b); listen(a); } catch { left.push(a); player.blobs.delete(a.id); } }
  put({ missing: left }); toast(left.length ? 'Still not readable. Close this page and open it again.' : 'All files are back.', { bad: !!left.length }); if (!left.length) mend();
};
/** What a file is, without taking it into the project. */
const lookAt = async (f: File): Promise<Asset | null> => { const id = uid('q'); try { return await player.importFile(id, f, f.name); } catch { return null; } finally { await player.forget(id).catch(() => {}); } };
/**
 * Lets the person choose files again whose copy here is gone. A phone hands a video out under another name and size than
 * last time, so kind, length and shape count where those do not fit. All edits stay.
 */
export const findMissing = async () => {
  const files = await pickFiles(shelf.missing.some((a) => a.kind === 'audio') ? MEDIA : 'video/*,image/*'), left: Asset[] = [];
  if (!files.length) return;
  const seen = new Map<File, Asset | null>(), look = async (f: File) => { if (!seen.has(f)) seen.set(f, await lookAt(f)); return seen.get(f)!; };
  const like = (a: Asset, b: Asset) => a.kind === b.kind && Math.abs(a.duration - b.duration) < 0.15 && (a.kind === 'audio' || Math.abs(Math.log((a.width / a.height) * (b.height / b.width))) < 0.03);
  for (const a of shelf.missing) {
    let f = files.find((x) => x.name === a.name && x.size === a.size) ?? files.find((x) => x.size === a.size), now: Asset = a;
    if (!f) for (const x of files) { const b = await look(x); if (b && like(a, b)) { f = x; now = { ...b, id: a.id, name: a.name }; break; } }
    if (!f) { left.push(a); continue; }
    try {
      await player.restore(now, f);
      if (now !== a) { const swap = (p: Project): Project => ({ ...p, assets: p.assets.map((x) => (x.id === a.id ? now : x)) }); set({ project: swap(get().project), past: get().past.map(swap), future: get().future.map(swap) }); changed(get().project); }
      queue.push({ a, b: f }); void keepNext(); listen(now);
    } catch { left.push(a); player.blobs.delete(a.id); }
  }
  put({ missing: left });
  const one = left[0], n = one && Math.round(one.duration);
  toast(!one ? 'Your files are back, with all edits.' : left.length > 1 ? `${left.length} files are still missing.` : `That is another file. Choose ${one.kind === 'image' ? `the picture "${one.name}"` : `"${one.name}", which is ${n < 90 ? `${n} s` : `${Math.round(n / 60)} min`} long`}.`, { bad: !!left.length });
  if (!left.length) mend();
};
/** An outline that is gone can be worked out again from the points it was made with. */
const mend = () => {
  const p = get().project, cs = p.tracks.flatMap((t) => t.clips).filter((c) => c.matte && !player.blobs.has(c.matte) && c.cutMarks?.length && c.assetId && player.blobs.has(c.assetId)); if (!cs.length) return;
  toast(cs.length > 1 ? `${cs.length} cut-outs have to be made again. Your points are still here.` : 'The cut-out has to be made again. Your points are still here.', { bad: true, action: { label: 'Make it again', run: () => void import('../track/cutting.ts').then((m) => m.again(cs.map((c) => c.id))) } });
};

// ---- the shelf ----
export const renameProject = async (id: string, name: string) => {
  name = name.trim().slice(0, 80) || 'Untitled';
  if (get().project.id === id) { const p = { ...get().project, name, modified: Date.now() }; set({ project: p }); changed(p); await flush(); return; }
  const p = shelf.mode === 'device' ? await read<Project>('projects', id) : memory.get(id), card = shelf.cards.find((c) => c.id === id);
  if (!p || !card) return;
  const next = { ...card, name };
  put({ cards: shelf.cards.map((c) => (c.id === id ? next : c)) });
  if (shelf.mode === 'device') { await write('projects', id, { ...p, name }); await write('cards', id, next); } else memory.set(id, { ...p, name });
};

export const duplicateProject = async (id: string) => {
  await flush();
  const p = get().project.id === id ? get().project : shelf.mode === 'device' ? await read<Project>('projects', id) : memory.get(id), card = shelf.cards.find((c) => c.id === id);
  if (!p) return;
  const q: Project = { ...structuredClone(p), id: uid('p'), name: `${p.name} copy`, created: Date.now(), modified: Date.now() }, next = cardOf(q, card?.cover ?? null);
  put({ cards: [next, ...shelf.cards] });
  if (shelf.mode === 'device') { await write('projects', q.id, q); await write('cards', q.id, next); } else memory.set(q.id, q);
  toast(`Made "${q.name}"`);
  return q.id;
};

export const deleteProject = async (id: string) => {
  const card = shelf.cards.find((c) => c.id === id);
  if (!card) return;
  if (dirty?.id === id) await flush();
  if (get().project.id === id) { player.pause(); set({ view: 'home' }); local.set(OPEN, null); }
  const mark = async (deleted?: number) => { const c = { ...shelf.cards.find((x) => x.id === id)!, deleted }; put({ cards: shelf.cards.map((x) => (x.id === id ? c : x)) }); if (shelf.mode === 'device') await write('cards', id, c); };
  await mark(Date.now());
  const last = window.setTimeout(() => void purge(id), 9000);
  toast(`Deleted "${card.name}"`, { action: { label: 'Undo', run: () => { clearTimeout(last); void mark(undefined); } } });
};
const purge = async (id: string) => {
  const own = new Set(shelf.cards.find((c) => c.id === id)?.assets);
  put({ cards: shelf.cards.filter((c) => c.id !== id) });
  memory.delete(id);
  if (get().project.id === id) { await player.clear(); set({ project: newProject(), past: [], future: [], sel: [], sound: {} }); }
  if (shelf.mode !== 'device') return;
  await erase('projects', id); await erase('cards', id);
  await sweep(own);
  void measure();
};

/**
 * Removes files no project uses and returns how many bytes that gave back. What is used is read from the saved projects
 * at that moment: this page's own list can be behind another page's, or empty after a failed read, and must never decide
 * what goes. A file nobody uses waits a day, except `sure` ones, whose project was just deleted, or all when asked to.
 */
const DAY = 864e5;
const sweep = async (sure: Set<string> | 'all' = new Set()) => {
  const used = new Set<string>(), now = Date.now(); let freed = 0, files: FileRecord[];
  try {
    const ps = await readAll<Project>('projects'), cs = await readAll<Card>('cards'); files = await readAll<FileRecord>('files');
    if (!ps.length && cs.some((c) => !c.deleted)) return 0;
    for (const p of ps) for (const a of [...(p.assets ?? []), ...(p.files ?? [])]) used.add(a.id);
    for (const c of [...cs, ...shelf.cards]) for (const a of c.assets ?? []) used.add(a);
  } catch { return 0; }
  for (const a of [...get().project.assets, ...get().project.files]) used.add(a.id); for (const q of queue) used.add(q.a.id);
  for (const r of files) {
    if (used.has(r.id)) { if (r.idle) await write('files', r.id, { ...r, idle: undefined }); continue; }
    if (sure !== 'all' && !sure.has(r.id) && now - (r.idle ?? now) < DAY) { if (!r.idle) await write('files', r.id, { ...r, idle: now }); continue; }
    freed += r.size; await erase('files', r.id); await erase('sounds', r.id); if (r.where === 'db') await erase('blobs', r.id); else await disk(`media/${r.id}`, null).catch(() => {});
  }
  if (filesOk && !copying) {
    const known = new Set(files.map((r) => r.id)), old = sure === 'all' ? 6e5 : DAY;
    for (const f of await listDir('media')) if (!known.has(f.name) && !used.has(f.name) && now - f.at > old) { freed += f.size; await disk(`media/${f.name}`, null).catch(() => {}); } // left by a copy that was cut short
    for (const f of await listDir('light')) if (!used.has(f.name.replace(/\.2\.mp4$/, ''))) { freed += f.size; await disk(`light/${f.name}`, null).catch(() => {}); }
  }
  return freed;
};

/** Everything that can be made again, or that nothing uses. Projects and their files stay. */
export const freeSpace = async () => {
  if (shelf.mode !== 'device') return 0;
  let freed = await sweep('all');
  if (filesOk) {
    const open = new Set(player.light.keys());
    for (const f of await listDir('light')) if (!open.has(f.name.replace(/\.2\.mp4$/, ''))) { freed += f.size; await disk(`light/${f.name}`, null).catch(() => {}); }
    if (!get().exportOpen) for (const f of await listDir('exports')) { freed += f.size; await disk(`exports/${f.name}`, null).catch(() => {}); }
  }
  if (failed.length) { queue.push(...failed.splice(0)); await keepNext(); }
  await measure();
  toast(freed > 5e5 ? `Freed ${mb(freed)}` : 'Nothing to clean up. Deleting old projects frees the most.');
  return freed;
};

// ---- one-file backup ----
// "EPICCUT1", length of the description in 4 bytes, the description as JSON, then every file one after the other.
const MAGIC = 'EPICCUT1';
export const makeBackup = async (id: string): Promise<File | null> => {
  await flush();
  const p = get().project.id === id ? get().project : shelf.mode === 'device' ? await read<Project>('projects', id) : memory.get(id);
  if (!p) return null;
  const files: { id: string; size: number; type: string; name: string }[] = [], parts: Blob[] = [];
  for (const a of [...p.assets, ...(p.files ?? [])]) { const b = await fileOf(a.id); if (b) { files.push({ id: a.id, size: b.size, type: b.type, name: a.name }); parts.push(b); } }
  const head = new TextEncoder().encode(JSON.stringify({ project: p, files })), len = new DataView(new ArrayBuffer(4)); len.setUint32(0, head.length, true);
  // The files are only referred to, not read, so even a very large backup needs hardly any memory.
  return new File([MAGIC, len.buffer, head, ...parts], `${p.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'Project'}.epiccut`, { type: 'application/octet-stream' });
};
export const openBackup = async (f: File) => {
  try {
    const top = new Uint8Array(await f.slice(0, 12).arrayBuffer());
    if (new TextDecoder().decode(top.subarray(0, 8)) !== MAGIC) throw new Error('This is not an Epic Cut backup.');
    const n = new DataView(top.buffer).getUint32(8, true);
    if (n > 64 * 2 ** 20 || 12 + n > f.size) throw new Error('This backup is damaged.');
    const { project, files } = JSON.parse(await f.slice(12, 12 + n).text()) as { project: Project; files: { id: string; size: number; type: string; name: string }[] };
    if (project?.v !== 1 || !Array.isArray(project.tracks) || !Array.isArray(files)) throw new Error('This backup comes from a newer Epic Cut. Update the app first.');
    const p = upgrade(project), swap = new Map<string, string>();
    p.id = uid('p'); p.modified = Date.now();
    if (shelf.cards.some((c) => c.name === p.name)) p.name += ' (backup)';
    // New ids throughout, so a backup can sit next to the project it was made from.
    for (const a of p.assets) { const id = uid('a'); swap.set(a.id, id); a.id = id; }
    for (const x of p.files) { const id = uid('x'); swap.set(x.id, id); x.id = id; }
    const own = (id?: string) => (id ? swap.get(id) ?? id : id);
    p.bg.assetId = own(p.bg.assetId);
    for (const t of p.tracks) for (const c of t.clips) { if (c.assetId) c.assetId = own(c.assetId); if (c.grade?.lut) c.grade.lut.id = own(c.grade.lut.id)!; if (c.matte) c.matte = own(c.matte); if (c.follow) c.follow.asset = own(c.follow.asset)!; if (c.text) c.text.font = ownFont(own(fontId(c.text.font)), c.text.font); }
    await flush();
    await enter(p);
    let at = 12 + n; const missing = new Set(p.assets);
    for (const r of files) {
      const b = f.slice(at, at + r.size, r.type); at += r.size;
      const a = p.assets.find((x) => x.id === swap.get(r.id));
      const x: Extra | undefined = p.files.find((q) => q.id === swap.get(r.id));
      if (x && b.size === r.size) { const file = new File([b], x.name, { type: r.type }); await player.giveExtra(x, file).catch(() => {}); queue.push({ a: x, b: file }); }
      if (!a || b.size !== r.size) continue;
      const file = new File([b], a.name, { type: r.type });
      await player.restore(a, file); missing.delete(a); queue.push({ a, b: file }); listen(a);
    }
    put({ missing: [...missing], opening: null });
    dirty = p; await flush(); void keepNext();
    toast(`Opened "${p.name}"`);
  } catch (e) { put({ opening: null }); toast((e as Error).message, { bad: true }); }
};

// ---- sample ----
export const openSample = async (progress: (v: number) => void) => {
  const made = await player.remote.call<{ name: string; blob: Blob }[]>('demo', [], progress as never);
  await flush();
  const p = newProject('Sample project', '9:16');
  await enter(p); put({ opening: null });
  const as = await importFiles(made.map((m) => ({ ...m, builtin: true })));
  addAssets(as, 'main', 0);
  player.seek(0);
};

// ---- start ----
let started: Promise<void> | null = null;
export const startStorage = () => (started ??= start());
const start = async () => {
  try {
    await openDb();
    try { await (await root()).getDirectoryHandle('media', { create: true }); filesOk = true; } catch { filesOk = false; }
    shelf = { ...shelf, mode: 'device' };
  } catch { put({ ready: true, mode: 'memory' }); hook(); return; }
  set({ stored: true });
  void navigator.storage?.persist?.().catch(() => false);
  hook();
  const cards = await readAll<Card>('cards').catch(() => [] as Card[]);
  put({ cards: cards.sort((a, b) => b.modified - a.modified) });
  const last = local.get(OPEN), tried = local.get(TRY);
  if (tried && tried === last) { local.set(OPEN, null); local.set(TRY, null); toast('Epic Cut closed while opening the last project. It is still here.', {}); }
  else if (last && get().view === 'home' && cards.some((c) => c.id === last && !c.deleted)) await openProject(last).catch(() => put({ opening: null }));
  put({ ready: true });
  void measure();
  setTimeout(() => { void (async () => { for (const c of shelf.cards.filter((x) => x.deleted && Date.now() - x.deleted > 15000)) await purge(c.id); if (filesOk) for (const f of await listDir('exports')) await disk(`exports/${f.name}`, null).catch(() => {}); await sweep(); await measure(); })().catch(() => {}); }, 6000);
};
const hook = () => {
  onProject.add(changed);
  onAsset.add((a, b) => { queue.push({ a, b }); void keepNext(); });
  onExtra.add((a, b) => { queue.push({ a, b }); void keepNext(); });
  let view = get().view, sound = get().sound;
  subscribe(() => {
    const s = get();
    if (s.sound !== sound) { sound = s.sound; keepSounds(); }
    if (s.view !== view) { const was = view; view = s.view; if (was === 'editor') { local.set(OPEN, null); void flush(); void saveCover(); } else local.set(OPEN, s.project.id); }
  });
  // Phones may close a hidden tab without warning, so everything is written the moment it is left.
  document.addEventListener('visibilitychange', () => { if (document.hidden) { void flush(); } });
  addEventListener('pagehide', () => void flush());
  setInterval(() => { if (get().view === 'editor' && !player.playing && shelf.cards.find((c) => c.id === get().project.id)?.cover === null) void saveCover(); }, 8000);
};
Object.assign(window.epic as object, { createProject, openProject }); // for tests
