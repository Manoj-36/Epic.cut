// Everything is kept on this device. Projects, covers and waveforms go to IndexedDB; the video, photo and sound
// files go to the browser's private file system, copied in the background so editing never waits for them.
// Safari on iOS 18 can refuse that file system and refuse Blobs in IndexedDB (seen in private tabs). Numbers it takes, so covers
// are kept as an ArrayBuffer, and files, as a second way, as ArrayBuffers of a few megabytes each.
import { useSyncExternalStore } from 'react';
import { type Asset, type Clip, type Extra, type Origin, type Project, RATIOS, newClip, newProject, projectDuration, uid } from '../../core/model.ts';
import { type Sound, addAssets, get, importFiles, listen, load, takeIn, onAsset, onExtra, onProject, player, select, set, subscribe, toast } from '../store.ts';
import { isPhone } from '../phone.ts';
import { fontId, ownFont } from '../../engine/fonts.ts';
import { erase, keys, openDb, read, readAll, write } from './db.ts';

/** What Home shows of a project without opening it. */
export interface Card { id: string; name: string; created: number; modified: number; duration: number; width: number; height: number; clips: number; bytes: number; cover: Blob | null; assets: string[]; deleted?: number; from?: Origin }
interface FileRecord { id: string; name: string; type: string; size: number; where: 'opfs' | 'db' | 'folder' /* read where it lies, in a folder the person opened */; parts?: number /* kept in the database in so many pieces */; idle?: number /* since when no project uses it */ }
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

// The second way: pieces in the database. Only one is in the page's memory at a time. Read back, they may all be, so there is a limit.
const PIECE = 4 * 2 ** 20, MOST = 300e6;
const inPieces = async (id: string, b: Blob, at: (v: number) => void) => {
  if (b.size > MOST) throw new Error('Too large for the second way.');
  const n = Math.max(1, Math.ceil(b.size / PIECE));
  try { for (let i = 0; i < n; i++) { await write('blobs', `${id}/${i}`, await b.slice(i * PIECE, (i + 1) * PIECE).arrayBuffer()); at((i + 1) / n); } } catch (e) { await dropPieces(id, n).catch(() => {}); throw e; }
  return n;
};
const dropPieces = async (id: string, n = 0) => { await erase('blobs', id); for (let i = 0; i < n; i++) await erase('blobs', `${id}/${i}`); };
const fromDb = async (r: FileRecord): Promise<Blob | null> => {
  if (!r.parts) return (await read<Blob>('blobs', r.id)) ?? null; // as older versions kept it
  const l: Blob[] = []; for (let i = 0; i < r.parts; i++) { const x = await read<ArrayBuffer>('blobs', `${r.id}/${i}`); if (!x) return null; l.push(new Blob([x])); }
  return new Blob(l, { type: r.type });
};
const inPlace = async (r: FileRecord) => { if (r.where === 'folder') return !!(await read('blobs', r.id)); if (r.where === 'db') return r.parts ? !!(await read('blobs', `${r.id}/${r.parts - 1}`)) : (await read<Blob>('blobs', r.id))?.size === r.size; return (await stored(r.id).catch(() => null))?.size === r.size; };
const isFull = (e: unknown) => (e as Error).name === 'QuotaExceededError';
const TAB = 'This may be a private tab. To keep your work, open Epic Cut in an ordinary tab, or save a backup before you close this one.';
let saidLoose = false; // said once, not for every file

/** Files from a folder the person opened (Podcast). Hours of video are not copied: the browser remembers where they lie. Null when it cannot. */
export const cameFrom = new WeakMap<Blob, Place | null>();
export interface Place { dir: FileSystemDirectoryHandle; file: FileSystemFileHandle }
type Asks = FileSystemHandle & { queryPermission?(o: object): Promise<string>; requestPermission?(o: object): Promise<string> };
/** Reads a file in its folder. After a restart the browser asks the person once whether the page may look into the folder again; without a tap it may not ask. */
const inFolder = async (id: string): Promise<File | null> => { const at = await read<Place>('blobs', id); if (!at) return null; const d = at.dir as Asks, may = { mode: 'read' }; if (d.queryPermission && (await d.queryPermission(may)) !== 'granted' && (await d.requestPermission!(may)) !== 'granted') throw new Error('Not allowed to read the folder.'); return at.file.getFile(); };

/** A recording made here lies in the browser's own space and goes with its project. A file in a folder of the person is never touched. */
const dropOwn = async (id: string) => { try { const at = await read<Place>('blobs', id); if (at && (await (await root()).resolve(at.file))) await at.dir.removeEntry(at.file.name); } catch { /* gone already */ } };

const queue: { a: { id: string; name: string }; b: Blob }[] = [];
let copying = false;
const keepNext = async () => {
  if (copying || shelf.mode !== 'device') return;
  copying = true;
  while (queue.length) {
    const { a, b } = queue.shift()!;
    try {
      // On the list is not enough: the copy itself may be gone while its entry stayed.
      const r = await read<FileRecord>('files', a.id); if (r && r.size === b.size && (await inPlace(r))) continue;
      const from = cameFrom.get(b);
      if (from === null) { put({ loose: [...new Set([...shelf.loose, a.id])] }); continue; }
      if (from) { await write('blobs', a.id, from); await write('files', a.id, { id: a.id, name: a.name, type: b.type, size: b.size, where: 'folder' } satisfies FileRecord); continue; }
      const at = (v: number) => put({ copying: { name: a.name, at: v } }); at(0);
      let parts: number | undefined;
      try { if (!filesOk) throw new Error('No private files here.'); await disk(`media/${a.id}`, b, at); if (!(await same(b, await stored(a.id)))) throw new Error('The copy cannot be read back.'); }
      catch (e) { if (isFull(e)) throw e; if (filesOk) await disk(`media/${a.id}`, null).catch(() => {}); parts = await inPieces(a.id, b, at); }
      await write('files', a.id, { id: a.id, name: a.name, type: b.type, size: b.size, where: parts ? 'db' : 'opfs', parts } satisfies FileRecord);
      if (shelf.loose.includes(a.id)) put({ loose: shelf.loose.filter((x) => x !== a.id) });
    } catch (e) {
      // Some browsers give a full disk another name, so the room that is left counts too.
      const left = await navigator.storage?.estimate?.().then((q) => (q.quota ?? Infinity) - (q.usage ?? 0), () => Infinity) ?? Infinity, full = isFull(e) || left < b.size * 1.02;
      put({ loose: [...new Set([...shelf.loose, a.id])] }); failed.push({ a, b });
      if (full) toast(`Not enough space to keep "${a.name}". You can edit with it now, but it will be missing next time.`, { bad: true, action: { label: 'Free up space', run: () => void freeSpace() } });
      else if (!saidLoose) { saidLoose = true; toast(`"${a.name}" works now, but it cannot be kept after you close this page. ${TAB}`, { bad: true }); }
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
      if (r?.where === 'folder') { const f = await inFolder(id); return f && f.size === r.size ? f : null; }
      if (r?.where === 'db') { const b = await fromDb(r); return b && b.size === r.size ? new File([b], r.name, { type: r.type }) : null; }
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
  return { id: p.id, name: p.name, created: p.created, modified: p.modified, duration: projectDuration(p), width: p.width, height: p.height, clips: p.tracks.reduce((n, t) => n + t.clips.length, 0), bytes: p.assets.reduce((n, a) => n + a.size, 0), cover, assets: [...p.assets, ...p.files].map((a) => a.id), from: p.from ?? (p.angles?.length ? 'podcast' : p.template ? 'template' : undefined) };
};
/** A card as it is stored: the cover as plain numbers. Older versions stored the picture itself. */
type Kept = Omit<Card, 'cover'> & { cover: Blob | { type: string; bytes: ArrayBuffer } | null };
/** A cover never stops a card from being saved: without it the card is still there. */
const writeCard = async (c: Card) => {
  const cover = await c.cover?.arrayBuffer().then((bytes) => ({ type: c.cover!.type, bytes }), () => null) ?? null;
  try { await write('cards', c.id, { ...c, cover } satisfies Kept); } catch (e) { if (!cover) throw e; await write('cards', c.id, { ...c, cover: null } satisfies Kept); }
};
const readCards = async (): Promise<Card[]> => (await readAll<Kept>('cards')).map((c) => ({ ...c, cover: c.cover && !(c.cover instanceof Blob) ? new Blob([c.cover.bytes], { type: c.cover.type }) : c.cover ?? null }));
let saidUnsaved = false; // once until saving works again; the sign at the top stays
/** Writes the latest state now. Edits in between are gathered for a moment so dragging a slider is one save. */
export const flush = () => {
  clearTimeout(timer); timer = 0;
  const p = dirty; dirty = null;
  if (!p) return writing;
  const card = cardOf(p, shelf.cards.find((c) => c.id === p.id)?.cover ?? null);
  put({ cards: [card, ...shelf.cards.filter((c) => c.id !== p.id)] });
  if (shelf.mode !== 'device') { memory.set(p.id, p); put({ saved: 'yes' }); return writing; }
  writing = writing.then(async () => {
    try { await write('projects', p.id, p); await writeCard(card); saidUnsaved = false; if (!dirty) put({ saved: 'yes' }); }
    catch (e) { put({ saved: 'no' }); if (!saidUnsaved) { saidUnsaved = true; toast(isFull(e) ? 'This device is out of space, so the last changes are not saved.' : `The last changes could not be saved. ${TAB}`, { bad: true }); } dirty ??= p; timer = window.setTimeout(flush, 5000); }
  });
  return writing;
};
const memory = new Map<string, Project>();
/** Where nothing can be written, what was saved on an earlier visit can still be read. */
const projectOf = async (id: string) => memory.get(id) ?? (await read<Project>('projects', id).catch((e) => { if (shelf.mode === 'device') throw e; return undefined; }));
const changed = (p: Project) => { dirty = p; if (shelf.saved !== 'saving') put({ saved: 'saving' }); clearTimeout(timer); timer = window.setTimeout(flush, 500); };

const saveCover = async () => {
  const p = get().project, card = shelf.cards.find((c) => c.id === p.id);
  if (!card || !projectDuration(p)) return;
  try {
    const cover = await player.remote.call<Blob>('cover'), now = shelf.cards.find((c) => c.id === p.id);
    if (!now || get().project.id !== p.id) return;
    const next = { ...now, cover };
    put({ cards: shelf.cards.map((c) => (c.id === p.id ? next : c)) });
    if (shelf.mode === 'device') await writeCard(next);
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

export const createProject = async (ratio: string, files: File[] = [], name = '', from?: Origin) => {
  await flush();
  const n = shelf.cards.filter((c) => !c.deleted).length + 1, p = newProject(name || `Project ${n}`, ratio);
  if (from) p.from = from;
  await enter(p);
  put({ opening: null });
  void navigator.storage?.persist?.().catch(() => false);
  if (!files.length) return p;
  const as = await importFiles(files), v = as.find((a) => a.kind !== 'audio');
  if (ratio === 'auto' && v) shapeLike(v);
  if (as.length) { addAssets(as, undefined, 0); if (isPhone()) select(null); }
  return p;
};
/** The usual shape nearest to that of a video or photo. */
const shapeLike = (v: Asset) => { const r = RATIOS.reduce((x, y) => (Math.abs(Math.log((y.w / y.h) * (v.height / v.width))) < Math.abs(Math.log((x.w / x.h) * (v.height / v.width))) ? y : x)); set({ project: { ...get().project, width: r.w, height: r.h } }); };

/** Every video, photo and sound that some project on this device uses and whose file is here, the last used project first. */
export interface Known { a: Asset; bytes: number }
export const knownFiles = async (): Promise<Known[]> => {
  const have = new Map((await readAll<FileRecord>('files').catch(() => [])).map((r) => [r.id, r])), out = new Map<string, Known>(), now = get().project;
  for (const id of [now.id, ...shelf.cards.filter((c) => !c.deleted && c.id !== now.id).sort((x, y) => y.modified - x.modified).map((c) => c.id)]) {
    const p = id === now.id ? now : await projectOf(id).catch(() => undefined); if (p) for (const a of [...(p.assets ?? [])].reverse()) if (!a.builtin && !out.has(a.id) && (have.has(a.id) || player.blobs.has(a.id)) && have.get(a.id)?.where !== 'folder') out.set(a.id, { a, bytes: a.size });
  }
  return [...out.values()];
};
export const fileFor = (a: Asset) => fileOf(a.id, a);
/** A new project with files that were already looked at. `fresh` ones are copied to this device, the others are here. */
export const createWith = async (ratio: string, use: { a: Asset; blob: Blob; fresh: boolean }[]) => {
  const p = await createProject(ratio); for (const x of use) await takeIn(x.a, x.blob, x.fresh); const as = use.map((x) => x.a), v = as.find((a) => a.kind !== 'audio');
  if (ratio === 'auto' && v) shapeLike(v); addAssets(as, undefined, 0); if (isPhone()) select(null); return p;
};

export const openProject = async (id: string) => {
  const my = ++turn;
  if (get().project.id === id && player.blobs.size) { local.set(OPEN, id); set({ view: 'editor' }); return; }
  await flush();
  const raw = await projectOf(id);
  if (!raw) { toast('That project could not be found on this device.', { bad: true }); return; }
  const p = upgrade(raw);
  local.set(TRY, id); // if opening it brings the tab down, the next visit starts at Home instead of trying again
  if (!(await enter(p, my))) return;
  const cut = new Set(p.tracks.flatMap((t) => t.clips.flatMap((c) => [c.matte, c.scene, c.space?.scene]))); p.files = p.files.filter((x) => (x.kind !== 'matte' && x.kind !== 'scene') || cut.has(x.id)); // older tries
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
  const p = await projectOf(id), card = shelf.cards.find((c) => c.id === id);
  if (!p || !card) return;
  const next = { ...card, name };
  put({ cards: shelf.cards.map((c) => (c.id === id ? next : c)) });
  if (shelf.mode === 'device') { await write('projects', id, { ...p, name }); await writeCard(next); } else memory.set(id, { ...p, name });
};

/** Keeps a project that was made out of another one, with the same files. */
export const addProject = async (q: Project, cover: Blob | null = null) => {
  const next = cardOf(q, cover); put({ cards: [next, ...shelf.cards] });
  if (shelf.mode === 'device') { await write('projects', q.id, q); await writeCard(next); } else memory.set(q.id, q);
};
export const duplicateProject = async (id: string) => {
  await flush();
  const p = get().project.id === id ? get().project : await projectOf(id), card = shelf.cards.find((c) => c.id === id);
  if (!p) return;
  const q: Project = { ...structuredClone(p), id: uid('p'), name: `${p.name} copy`, created: Date.now(), modified: Date.now() };
  await addProject(q, card?.cover ?? null);
  toast(`Made "${q.name}"`);
  return q.id;
};

/** How long a deleted project can be brought back, in days. */
export const KEPT_DAYS = 30;
const mark = async (id: string, deleted?: number) => { const was = shelf.cards.find((x) => x.id === id); if (!was) return; const c = { ...was, deleted }; put({ cards: shelf.cards.map((x) => (x.id === id ? c : x)) }); if (shelf.mode === 'device') await writeCard(c); };
export const restoreProject = (id: string) => mark(id);
/** Out of the list at once, back with Undo or from Recently deleted. A project with nothing in it only waits for Undo. */
export const deleteProjects = async (ids: string[]) => {
  const gone = shelf.cards.filter((c) => ids.includes(c.id) && !c.deleted); if (!gone.length) return;
  if (dirty && ids.includes(dirty.id)) await flush();
  if (ids.includes(get().project.id)) { player.pause(); set({ view: 'home' }); local.set(OPEN, null); }
  for (const c of gone) await mark(c.id, Date.now());
  const last = window.setTimeout(() => { for (const c of gone) if (!c.clips && shelf.cards.find((x) => x.id === c.id)?.deleted) void purge(c.id); }, 9000);
  toast(gone.length === 1 ? `Deleted "${gone[0].name}"` : `Deleted ${gone.length} projects`, { action: { label: 'Undo', run: () => { clearTimeout(last); void (async () => { for (const c of gone) await mark(c.id); })(); } } });
};
export const deleteProject = (id: string) => deleteProjects([id]);
/** Deletes for good, with the files no other project uses. */
export const purge = async (id: string) => {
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
    const ps = await readAll<Project>('projects'), cs = await readCards(); files = await readAll<FileRecord>('files');
    if (!ps.length && cs.some((c) => !c.deleted)) return 0;
    for (const p of ps) for (const a of [...(p.assets ?? []), ...(p.files ?? [])]) used.add(a.id);
    for (const c of [...cs, ...shelf.cards]) for (const a of c.assets ?? []) used.add(a);
  } catch { return 0; }
  for (const a of [...get().project.assets, ...get().project.files]) used.add(a.id); for (const q of queue) used.add(q.a.id);
  for (const r of files) {
    if (used.has(r.id)) { if (r.idle) await write('files', r.id, { ...r, idle: undefined }); continue; }
    if (sure !== 'all' && !sure.has(r.id) && now - (r.idle ?? now) < DAY) { if (!r.idle) await write('files', r.id, { ...r, idle: now }); continue; }
    freed += r.size; await erase('files', r.id); await erase('sounds', r.id); if (r.where === 'folder') await dropOwn(r.id); if (r.where !== 'opfs') await dropPieces(r.id, r.parts); else await disk(`media/${r.id}`, null).catch(() => {});
  }
  const known = new Set(files.map((r) => r.id));
  if (!copying) for (const k of await keys('blobs').catch(() => [])) { const id = k.split('/')[0]; if (!known.has(id) && !used.has(id)) await erase('blobs', k); } // the same, in pieces
  if (filesOk && !copying) {
    const old = sure === 'all' ? 6e5 : DAY;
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
  toast(freed > 5e5 ? `Freed ${mb(freed)}` : 'Nothing to clean up. Recently deleted projects still take their space until you delete them for good.');
  return freed;
};

// ---- one-file backup ----
// "EPICCUT1", length of the description in 4 bytes, the description as JSON, then every file one after the other.
const MAGIC = 'EPICCUT1';
export const makeBackup = async (id: string): Promise<File | null> => {
  await flush();
  const p = get().project.id === id ? get().project : await projectOf(id);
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
    for (const t of p.tracks) for (const c of t.clips) { if (c.assetId) c.assetId = own(c.assetId); if (c.grade?.lut) c.grade.lut.id = own(c.grade.lut.id)!; if (c.matte) c.matte = own(c.matte); if (c.scene) c.scene = own(c.scene); if (c.space) c.space.scene = own(c.space.scene)!; if (c.follow) c.follow.asset = own(c.follow.asset)!; if (c.text) c.text.font = ownFont(own(fontId(c.text.font)), c.text.font); }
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
    // Some private tabs open the database and then refuse every word in it. Better to know before any work is done.
    try { await write('blobs', '~try', 'x'); await erase('blobs', '~try'); shelf = { ...shelf, mode: 'device' }; } catch (e) { if (isFull(e)) shelf = { ...shelf, mode: 'device' }; }
  } catch { put({ ready: true, mode: 'memory' }); hook(); return; }
  if (shelf.mode === 'device') set({ stored: true });
  void navigator.storage?.persist?.().catch(() => false);
  hook();
  const cards = await readCards().catch(() => [] as Card[]);
  put({ cards: cards.sort((a, b) => b.modified - a.modified) });
  const last = local.get(OPEN), tried = local.get(TRY);
  if (tried && tried === last) { local.set(OPEN, null); local.set(TRY, null); toast('Epic Cut closed while opening the last project. It is still here.', {}); }
  else if (last && get().view === 'home' && cards.some((c) => c.id === last && !c.deleted)) await openProject(last).catch(() => put({ opening: null }));
  put({ ready: true });
  void measure();
  if (shelf.mode === 'device') setTimeout(() => { void (async () => { for (const c of shelf.cards.filter((x) => x.deleted && Date.now() - x.deleted > (x.clips ? KEPT_DAYS * DAY : 15000))) await purge(c.id); if (filesOk) for (const f of await listDir('exports')) await disk(`exports/${f.name}`, null).catch(() => {}); await sweep(); await measure(); })().catch(() => {}); }, 6000);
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
  // Leaving in the middle of opening is not a crash: the next visit goes on with the same project.
  const left = () => { local.set(TRY, null); void flush(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) left(); else if (shelf.opening && local.get(OPEN) === shelf.opening) local.set(TRY, shelf.opening); });
  addEventListener('pagehide', left);
  setInterval(() => { if (get().view === 'editor' && !player.playing && shelf.cards.find((c) => c.id === get().project.id)?.cover === null) void saveCover(); }, 8000);
};
Object.assign(window.epic as object, { createProject, openProject }); // for tests
