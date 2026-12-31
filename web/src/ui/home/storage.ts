// Everything is kept on this device. Projects, covers and waveforms go to IndexedDB; the video, photo and sound
// files go to the browser's private file system, copied in the background so editing never waits for them.
// Safari on iOS 18 can refuse that file system and refuse Blobs in IndexedDB (seen in private tabs). Numbers it takes, so covers
// are kept as an ArrayBuffer, and files, as a second way, as ArrayBuffers of a few megabytes each.
import { useSyncExternalStore } from 'react';
import { type Asset, type Clip, type Extra, type Origin, type Project, RATIOS, newClip, newProject, projectDuration, uid } from '../../core/model.ts';
import { edit, type Sound, addAssets, get, importFiles, listen, load, takeIn, onAsset, onExtra, onProject, onTheWay, player, select, set, subscribe, toast } from '../store.ts';
import { isPhone } from '../phone.ts';
import { fontId, ownFont } from '../../engine/fonts.ts';
import { fitOf, pairUp } from './match.ts';
import { long } from './rows.ts';
import { erase, keys, openDb, read, readAll, write } from './db.ts';
import { type FileRecord, area, cacheSweep, cameFrom, copyIn, disk, dropCopy, further, idOf, isFull, isKept, isWhole, leaveIn, listDir, ownerOf, readBack, root, strayOf, worth } from './keep.ts';
import { bringLists, mirror, mirrorNow, noteLost, noteVisit } from './mirror.ts';
import { isApple } from './apple.ts';
export { type Place, cameFrom } from './keep.ts';

/** What Home shows of a project without opening it. */
export interface Card { id: string; name: string; created: number; modified: number; duration: number; width: number; height: number; clips: number; bytes: number; cover: Blob | null; assets: string[]; photo?: boolean; deleted?: number; from?: Origin }
export interface Shelf {
  ready: boolean;
  /** 'device': kept between visits. 'memory': gone when the tab closes. */
  mode: 'device' | 'memory';
  cards: Card[];
  usage: number; quota: number;
  saved: 'yes' | 'saving' | 'no';
  copying: { id: string; name: string; size: number; at: number } | null;
  /** Assets of the open project whose file is not on this device. */
  missing: Asset[];
  trying: boolean; // some of them are here and only could not be opened: it is tried again by itself
  opening: string | null;
  /** Files that could not be stored: they work until the page is closed. */
  loose: string[];
}
let shelf: Shelf = { ready: false, mode: 'memory', cards: [], usage: 0, quota: 0, saved: 'yes', copying: null, missing: [], trying: false, opening: null, loose: [] };
const subs = new Set<() => void>();
const put = (p: Partial<Shelf>) => { shelf = { ...shelf, ...p }; for (const f of subs) f(); };
export const useShelf = <T,>(f: (s: Shelf) => T): T => useSyncExternalStore((g) => { subs.add(g); return () => { subs.delete(g); }; }, () => f(shelf));
export const getShelf = () => shelf;

const OPEN = 'epic.open', TRY = 'epic.opening';
const local = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* blocked */ } } };
/**
 * Which project is open, and which is being opened. Chrome on Android writes the quick store down up to a minute late: closed by
 * then, the last project was forgotten or an older one came up. The database has it at once, so it is asked first. Safari's quick store is quick.
 */
const NOTE = { open: 'open-now', opening: 'opening-now' } as const; interface Now { open: string | null; opening: string | null } let now: Now = { open: null, opening: null }, noted: Promise<unknown> = Promise.resolve();
const place = (p: Partial<Now>) => {
  now = { ...now, ...p };
  for (const k of ['open', 'opening'] as const) if (k in p) { const v = now[k]; local.set(k === 'open' ? OPEN : TRY, v); if (shelf.mode === 'device' && !isApple()) noted = noted.then(() => write('blobs', NOTE[k], { id: v })).catch(() => {}); }
};
const placed = async (): Promise<Now> => { const of = async (k: keyof Now, old: string) => { const n = shelf.mode === 'device' && !isApple() ? await read<{ id: string | null }>('blobs', NOTE[k]).catch(() => undefined) : undefined; return n ? n.id : local.get(old); }; return { open: await of('open', OPEN), opening: (await of('opening', TRY)) === local.get(TRY) ? local.get(TRY) : null }; }; // leaving in the middle of opening takes the note back, but the database may not get that word in time: both have to say so
const mb = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
export const sizeText = mb;

// ---- files ----
const failed: typeof queue = []; // tried again once there is more room
const TAB = 'This may be a private tab. To keep your work, open Epic Cut in an ordinary tab, or save a backup before you close this one.';
let saidLoose = false; // said once, not for every file

const queue: { a: { id: string; name: string }; b: Blob }[] = [];
let copying = false, hand = ''; // hand: what is being copied right now
const keepNext = async () => {
  if (copying || shelf.mode !== 'device') return;
  copying = true;
  while (queue.length) {
    const { a, b } = queue.shift()!; hand = a.id;
    try {
      // On the list is not enough: the copy itself may be gone while its entry stayed.
      const r = await read<FileRecord>('files', a.id); if (r && r.size === b.size && (await isWhole(r))) continue;
      const from = cameFrom.get(b);
      if (from === null) { put({ loose: [...new Set([...shelf.loose, a.id])] }); continue; }
      if (from) { await write('files', a.id, await leaveIn(a, b, from)); mirror(); continue; }
      const now = await copyIn(a, b, (v) => put({ copying: { id: a.id, name: a.name, size: b.size, at: v } })); await write('files', a.id, now); if (r) await dropCopy(r, now).catch(() => {}); mirror();
      if (shelf.loose.includes(a.id)) put({ loose: shelf.loose.filter((x) => x !== a.id) });
    } catch (e) {
      // Some browsers give a full disk another name, so the room that is left counts too.
      const left = await navigator.storage?.estimate?.().then((q) => (q.quota ?? Infinity) - (q.usage ?? 0), () => Infinity) ?? Infinity, full = isFull(e) || left < b.size * 1.02;
      put({ loose: [...new Set([...shelf.loose, a.id])] }); failed.push({ a, b });
      if (full) toast(`Not enough space to keep "${a.name}". You can edit with it now, but it will be missing next time.`, { bad: true, action: { label: 'Free up space', run: () => void freeSpace() } });
      else if (!saidLoose) { saidLoose = true; toast(`"${a.name}" works now, but it cannot be kept after you close this page. ${TAB}`, { bad: true }); }
    }
  }
  copying = false; hand = '';
  put({ copying: null });
  void measure();
};

/** Begins to keep a file before it is in a project. */
export const keepEarly = (a: { id: string; name: string }, b: Blob) => { queue.push({ a, b }); void keepNext(); };
/** How much of these files is kept already, 0 to 1. What cannot be kept here counts too: nothing more will come of it. */
export const keptShare = (ids: string[]) => { if (shelf.mode !== 'device' || !ids.length) return 1; let n = 0; for (const id of ids) n += hand === id ? (shelf.copying?.id === id ? shelf.copying.at : 0) : queue.some((q) => q.a.id === id) ? 0 : 1; return n / ids.length; };
const nap = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
/** Files that are here but could not be read this time. */
const shy = new Set<string>();
export const stillHere = (id: string) => shy.has(id);
/** What the last try to read a file said, for the list in About and licences. */
const whys = new Map<string, string>();
const fileOf = async (id: string, was?: { name: string; size: number }): Promise<Blob | null> => {
  const held = player.blobs.get(id);
  if (held) return held;
  shy.delete(id); whys.delete(id); let why = '', shut = false, r: FileRecord | undefined;
  for (let n = 0; n < 4; n++) {
    if (n) await nap(250 * n);
    try {
      r = await read<FileRecord>('files', id); shut = false;
      if (!r) { const path = was && (await strayOf(id, was.size)); if (!path) { why = 'never kept'; break; } r = { id, name: was!.name, type: '', size: was!.size, where: 'opfs', path }; await write('files', id, r); }
      const got = await readBack(r); if (got.file) { if (got.hurt) { queue.push({ a: { id, name: r.name }, b: got.file }); void keepNext(); } return got.file; }
      why = got.why; shut = got.refused; if (!shut) break;
    } catch (e) { shut = true; why = `list: ${(e as Error).name}`; }
  }
  whys.set(id, why); if (shut) shy.add(id); noteLost({ name: r?.name ?? was?.name ?? id, why, kept: r?.at }); return null;
};

/** What went wrong at first, for tests. */
const tries: string[] = []; Object.assign(window.epic as object, { tries });
/** Hands a kept file to the player. A phone that has just started may have no decoder free for a moment, and says then that it cannot play the file at all. */
const back = async (a: Asset, b: Blob, mine: () => boolean): Promise<boolean> => {
  let why = ''; for (let n = 0; n < 4; n++) { if (n) await nap(700 * n); if (!mine()) return false; try { await player.restore(a, b); return true; } catch (e) { why = String((e as Error)?.message ?? e).slice(0, 120); console.warn('open again', n, why); tries.push(why); } }
  noteLost({ name: a.name, why: `opening: ${why}` }); return false;
};

const measure = async () => { try { const e = await navigator.storage.estimate(); put({ usage: e.usage ?? 0, quota: e.quota ?? 0 }); } catch { /* not told */ } };

// ---- saving ----
let dirty: Project | null = null, timer = 0, writing: Promise<void> = Promise.resolve();
const cardOf = (p: Project, cover: Blob | null): Card => {
  return { id: p.id, name: p.name, created: p.created, modified: p.modified, duration: projectDuration(p), width: p.width, height: p.height, clips: p.tracks.reduce((n, t) => n + t.clips.length, 0), bytes: p.assets.reduce((n, a) => n + a.size, 0), cover, assets: [...p.assets, ...p.files].map((a) => a.id), ...(p.photo ? { photo: true } : {}), from: p.from ?? (p.angles?.length ? 'podcast' : p.template ? 'template' : undefined) };
};
/** A card as it is stored: the cover as plain numbers. Older versions stored the picture itself. */
type Kept = Omit<Card, 'cover'> & { cover: Blob | { type: string; bytes: ArrayBuffer } | null };
/** A cover never stops a card from being saved: without it the card is still there. */
const writeCard = async (c: Card) => {
  const cover = await c.cover?.arrayBuffer().then((bytes) => ({ type: c.cover!.type, bytes }), () => null) ?? null;
  try { await write('cards', c.id, { ...c, cover } satisfies Kept); } catch (e) { if (!cover) throw e; await write('cards', c.id, { ...c, cover: null } satisfies Kept); }
};
const readCards = async (): Promise<Card[]> => (await readAll<Kept>('cards')).map((c) => ({ ...c, cover: c.cover && !(c.cover instanceof Blob) ? new Blob([c.cover.bytes], { type: c.cover.type }) : c.cover ?? null }));
/** The page is going away and may not live to see its last write end. That project is noted in the one place that is written at once. */
const LAST = 'epic.last-edit'; let landing: Project | null = null;
const noteLast = () => {
  const p = dirty ?? landing; if (!p || shelf.mode !== 'device') return;
  try { const text = JSON.stringify({ p, open: get().view === 'editor' }, (_, v: unknown) => { if (v instanceof ArrayBuffer || ArrayBuffer.isView(v) || v instanceof Blob) throw new Error('not as text'); return v; }); if (text.length < 1.5e6) local.set(LAST, text); } catch { /* the ordinary write is all there is */ }
};
/** The next visit: what was noted is written properly, unless something as new is there already. */
const bringLast = async () => {
  const text = local.get(LAST); if (!text) return; local.set(LAST, null);
  const { p, open } = JSON.parse(text) as { p: Project; open: boolean }, had = await read<Project>('projects', p.id), card = (await readCards()).find((c) => c.id === p.id);
  if (!p.id || (had && had.modified >= p.modified) || card?.deleted) return;
  await write('projects', p.id, p); await writeCard(cardOf(p, card?.cover ?? null)); if (open) now = { ...now, open: p.id };
};
let saidUnsaved = false; // once until saving works again; the sign at the top stays
/** Writes the latest state now. Edits in between are gathered for a moment so dragging a slider is one save. */
export const flush = () => {
  clearTimeout(timer); timer = 0;
  const p = dirty; dirty = null;
  if (!p) return writing;
  const card = cardOf(p, shelf.cards.find((c) => c.id === p.id)?.cover ?? null);
  put({ cards: [card, ...shelf.cards.filter((c) => c.id !== p.id)] });
  if (shelf.mode !== 'device') { memory.set(p.id, p); put({ saved: 'yes' }); return writing; }
  landing = p;
  writing = writing.then(async () => {
    try { await write('projects', p.id, p); await writeCard(card); if (landing === p) { landing = null; local.set(LAST, null); } saidUnsaved = false; if (!dirty) put({ saved: 'yes' }); mirror(); }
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
  if (!card || !projectDuration(p) || (card.cover && shelf.missing.length)) return; // without its files the picture would be black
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
  place({ open: p.id });
  void claim(p.id);
  put({ missing: [], trying: false, opening: p.id, saved: 'yes' });
  await player.clear();
  if (my !== turn) return false;
  set({ sound: {} }); sounds = get().sound;
  load(p);
  return true;
};

export const createProject = async (ratio: string, files: File[] = [], name = '', from?: Origin) => {
  await Promise.race([started, nap(4000)]); // on a slow phone the list may still be on its way when the first video is picked
  await flush();
  const n = 1 + Math.max(0, ...shelf.cards.filter((c) => !c.deleted).map((c) => +(/^Project (\d+)$/.exec(c.name)?.[1] ?? 0))), p = newProject(name || `Project ${n}`, ratio);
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
/** A photo keeps its own shape, its long side at most 1920 while it is edited. */
export const photoProject = () => { const a = get().project.assets.find((x) => x.kind === 'image'); if (!a) return; const k = Math.min(1, 1920 / Math.max(a.width, a.height)), even = (v: number) => Math.max(2, Math.round((v * k) / 2) * 2); edit((q) => { q.photo = true; q.width = even(a.width); q.height = even(a.height); }); };
const shapeLike = (v: Asset) => { const r = RATIOS.reduce((x, y) => (Math.abs(Math.log((y.w / y.h) * (v.height / v.width))) < Math.abs(Math.log((x.w / x.h) * (v.height / v.width))) ? y : x)); set({ project: { ...get().project, width: r.w, height: r.h } }); };

/** Every video, photo and sound that some project on this device uses and whose file is here, the last used project first. */
export interface Known { a: Asset; bytes: number }
/** `gone`: what projects use and this device has no copy of any more. */
export const knownFiles = async (): Promise<{ here: Known[]; gone: Asset[] }> => {
  const have = new Map((await readAll<FileRecord>('files').catch(() => [])).map((r) => [r.id, r])), out = new Map<string, Known>(), gone = new Map<string, Asset>(), now = get().project;
  for (const id of [now.id, ...shelf.cards.filter((c) => !c.deleted && c.id !== now.id).sort((x, y) => y.modified - x.modified).map((c) => c.id)]) {
    const p = id === now.id ? now : await projectOf(id).catch(() => undefined); if (p) for (const a of [...(p.assets ?? [])].reverse()) if (!a.builtin && !out.has(a.id) && !gone.has(a.id) && have.get(a.id)?.where !== 'folder') { const r = have.get(a.id); if (player.blobs.has(a.id) || (r && (await isKept(r)))) out.set(a.id, { a, bytes: a.size }); else gone.set(a.id, a); }
  }
  // Nothing is called missing on one look: what is still being copied, or what the phone would not hand out just now, is
  // here. The same way of finding a file is used as when a project is opened.
  for (const a of [...gone.values()]) if (onItsWay(a.id) || (await isThere(a))) { gone.delete(a.id); out.set(a.id, { a, bytes: a.size }); }
  return { here: [...out.values()], gone: [...gone.values()] };
};
const onItsWay = (id: string) => hand === id || queue.some((q) => q.a.id === id) || failed.some((q) => q.a.id === id);
const isThere = async (a: Asset): Promise<boolean> => {
  for (let n = 0; n < 3; n++) {
    if (n) await nap(300 * n);
    try { const r = await read<FileRecord>('files', a.id); if (!r) return onItsWay(a.id) || !!(await strayOf(a.id, a.size)); const got = await readBack(r); if (got.file) return true; if (!got.refused) return false; } catch { /* the list itself would not open: ask again */ }
  }
  return true; // it was refused each time, which is not the same as gone
};
export const fileFor = (a: Asset) => fileOf(a.id, a);
/** A new project with files that were already looked at. `fresh` ones are copied to this device, the others are here. */
export const createWith = async (ratio: string, use: { a: Asset; blob: Blob; fresh: boolean }[]) => {
  const p = await createProject(ratio); for (const x of use) await takeIn(x.a, x.blob, x.fresh); const as = use.map((x) => x.a), v = as.find((a) => a.kind !== 'audio');
  if (ratio === 'auto' && v) shapeLike(v); addAssets(as, undefined, 0); if (isPhone()) select(null); void flush(); /* not in a moment: the page may be closed at once */ return p;
};

export const openProject = async (id: string) => {
  const my = ++turn;
  if (get().project.id === id && player.blobs.size) { place({ open: id }); set({ view: 'editor' }); return; }
  await flush();
  const raw = await projectOf(id);
  if (!raw) { toast('That project could not be found on this device.', { bad: true }); return; }
  const p = upgrade(raw);
  place({ opening: id }); // if opening it brings the tab down, the next visit starts at Home instead of trying again
  if (!(await enter(p, my))) return;
  const cut = new Set(p.tracks.flatMap((t) => t.clips.flatMap((c) => [c.matte, c.scene, c.space?.scene, c.steady?.id, c.parts?.id]))); p.files = p.files.filter((x) => (x.kind !== 'matte' && x.kind !== 'scene' && x.kind !== 'steady' && x.kind !== 'voice') || cut.has(x.id)); // older tries
  for (const x of p.files) { const b = await fileOf(x.id, x); if (b) await player.giveExtra(x, b).catch(() => {}); }
  const used = new Set(p.tracks.flatMap((t) => t.clips.map((c) => c.assetId)));
  // What is on the timeline first, so there is a picture as soon as possible.
  const order = [...p.assets].sort((a, b) => +used.has(b.id) - +used.has(a.id)), missing: Asset[] = [];
  const mine = () => my === turn && get().project.id === id; // another project was opened meanwhile: its player is not ours, and what fails there is not missing here
  for (const a of order) {
    if (!mine()) return;
    const b = await fileOf(a.id, a); if (!mine()) return;
    if (!b) { missing.push(a); continue; }
    if (await back(a, b, mine)) continue; if (!mine()) return; missing.push(a); player.blobs.delete(a.id); shy.add(a.id); // it is here, only not to be opened just now
  }
  if (!mine()) return;
  put({ missing, opening: null });
  place({ opening: null });
  if (missing.some((a) => shy.has(a.id))) keepTrying(id);
  else if (!missing.length) mend();
  for (const a of p.assets) { if (get().project.id !== id) return; if (missing.includes(a) || (!a.hasAudio && a.kind !== 'audio')) continue; const s = await read<Sound>('sounds', a.id).catch(() => undefined); if (s) { sounds = { ...get().sound, [a.id]: s }; set({ sound: sounds }); } else listen(a); }
};

export const pickFiles = (accept: string, many = true, camera = false) => new Promise<File[]>((ok) => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = many; if (camera) i.capture = 'environment'; i.style.display = 'none';
  // iPhone only reports the choice when the field is part of the page.
  document.body.append(i);
  const end = (f: File[]) => { i.remove(); ok(f); };
  i.onchange = () => end([...(i.files ?? [])]); i.addEventListener('cancel', () => end([]));
  i.click();
});
export const MEDIA = 'video/*,image/*,audio/*,.mov,.mp4,.m4v,.webm,.mkv,.mp3,.m4a,.wav,.aac,.flac,.ogg,.heic';

/** Whether a missing file was never copied, because the page was closed before that. */
export const neverKept = (id: string) => whys.get(id) === 'never kept';
/** A phone that hands a file out only later is no reason to call it missing: it is asked again by itself, for a minute and whenever the page comes back. */
let asks = 0;
const keepTrying = (project: string) => {
  const mine = ++asks; put({ trying: true });
  void (async () => { for (const ms of [1000, 2500, 5000, 10000, 20000, 25000]) { await nap(ms); while (document.hidden) await nap(500); if (mine !== asks || get().project.id !== project || !shelf.missing.some((a) => shy.has(a.id))) break; await retry(true); } if (mine === asks) put({ trying: false }); })();
};
globalThis.document?.addEventListener('visibilitychange', () => { if (!document.hidden && !shelf.opening && !shelf.trying && shelf.missing.some((a) => shy.has(a.id))) keepTrying(get().project.id); });
/** Reads files of the open project again that were refused before. */
export const retry = async (quiet = false) => {
  const left: Asset[] = []; for (const a of shelf.missing) { const b = await fileOf(a.id, a); if (!b) { left.push(a); continue; } if (await back(a, b, () => true)) { shy.delete(a.id); listen(a); } else { left.push(a); player.blobs.delete(a.id); shy.add(a.id); } }
  put({ missing: left }); if (!quiet) toast(left.length ? 'Still not readable. Close this page and open it again.' : 'All files are back.', { bad: !!left.length }); if (!left.length) mend();
};
/** What a file is, without taking it into the project. */
const lookAt = async (f: File): Promise<Asset | string> => { const id = uid('q'); try { return await player.importFile(id, f, f.name); } catch (e) { return (e as Error).message; } finally { await player.forget(id).catch(() => {}); } };
const told = (a: Asset) => (a.kind === 'image' ? 'a photo' : `a ${a.kind === 'audio' ? 'sound' : 'video'} of ${long(a.duration)}`), list = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] ?? '');
/** Puts a file in the place of a missing one, with everything that was done to it. */
export const standIn = async (a: Asset, f: File, b: Asset | null) => {
  const now: Asset = b ? { ...b, id: a.id, name: a.name } : a; await player.restore(now, f);
  if (b) { const swap = (p: Project): Project => ({ ...p, assets: p.assets.map((x) => (x.id === a.id ? now : x)) }); set({ project: swap(get().project), past: get().past.map(swap), future: get().future.map(swap) }); changed(get().project); }
  queue.push({ a: now, b: f }); void keepNext(); listen(now); put({ missing: shelf.missing.filter((x) => x.id !== a.id) }); if (!shelf.missing.length) mend();
};
/** Lets the person choose files again whose copy here is gone. One of them is enough to go on with that one. All edits stay. */
export const findMissing = async () => {
  const files = await pickFiles(shelf.missing.some((a) => a.kind === 'audio') ? MEDIA : 'video/*,image/*'); if (!files.length) return;
  const way = onTheWay(files), got: { f: File; b: Asset | null; why?: string }[] = [];
  try {
    for (const [i, f] of files.entries()) { const b = shelf.missing.some((a) => fitOf(a, f, null) !== null) ? null : await lookAt(f); got.push(typeof b === 'string' ? { f, b: null, why: b } : { f, b }); if (i < files.length - 1) way.step(i); }
    const before = shelf.missing.length, pairs = pairUp(shelf.missing, got); for (const [a, x] of pairs) try { await standIn(a, x.f, x.b); } catch (e) { x.b = null; toast((e as Error).message, { bad: true }); player.blobs.delete(a.id); }
    const left = shelf.missing, back = before - left.length, spare = got.filter((x) => ![...pairs.values()].some((q) => q.f === x.f)), odd = spare[0]; if (!left.length) { toast('Your clips are back, with all edits.'); return; }
    const need = `Still missing: ${list(left.slice(0, 3).map(told))}${left.length > 3 ? ` and ${left.length - 3} more` : ''}.`;
    if (back) { toast(`${back === 1 ? 'One clip is' : `${back} clips are`} back. ${need}`, { action: { label: 'Choose', run: () => void findMissing() } }); return; }
    if (odd?.why) { toast(odd.why, { bad: true }); return; }
    const one = odd?.b && left.filter((a) => a.kind === odd.b!.kind), may = one?.length === 1 ? one[0] : null; // somebody who trimmed the original in Photos means it all the same
    toast(`${odd?.b ? `You chose ${told(odd.b)}. ` : ''}${need}`, { bad: true, action: may ? { label: 'Use it anyway', run: () => void standIn(may, odd.f, odd.b).catch((e: Error) => toast(e.message, { bad: true })) } : { label: 'Choose', run: () => void findMissing() } });
  } finally { way.end(); }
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
  if (ids.includes(get().project.id)) { player.pause(); set({ view: 'home' }); place({ open: null }); }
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
  await sweep(own); mirror();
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
    freed += r.size; await erase('files', r.id); await erase('sounds', r.id); await erase('blobs', `pic-${r.id}`); await dropCopy(r);
  }
  const known = new Set(files.map((r) => r.id)), paths = new Map(files.filter((r) => r.where === 'opfs').map((r) => [r.id, r.path ?? r.id]));
  if (!copying) for (const k of await keys('blobs').catch(() => [])) { const id = ownerOf(k); if (id !== 'cut-held' && id !== NOTE.open && id !== NOTE.opening && !known.has(id) && !used.has(id)) await erase('blobs', k); } // the same, in pieces
  if (!copying) await cacheSweep(new Set([...known, ...used]));
  if (area.ok && !copying) {
    const old = sure === 'all' ? 6e5 : DAY;
    for (const f of await listDir('media')) if (now - f.at > old && f.name !== paths.get(idOf(f.name)) && (known.has(idOf(f.name)) || !used.has(idOf(f.name)))) { freed += f.size; await disk(`media/${f.name}`, null).catch(() => {}); } // left by a copy that was cut short
    for (const f of await listDir('light')) if (!used.has(f.name.replace(/\.2\.mp4$/, ''))) { freed += f.size; await disk(`light/${f.name}`, null).catch(() => {}); }
  }
  return freed;
};

/** Everything that can be made again, or that nothing uses. Projects and their files stay. */
export const freeSpace = async () => {
  if (shelf.mode !== 'device') return 0;
  let freed = await sweep('all');
  if (area.ok) {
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
    p.bg.assetId = own(p.bg.assetId); if (p.cover?.assetId) p.cover.assetId = own(p.cover.assetId);
    for (const t of p.tracks) for (const c of t.clips) { if (c.bg?.assetId) c.bg.assetId = own(c.bg.assetId); if (c.assetId) c.assetId = own(c.assetId); if (c.grade?.lut) c.grade.lut.id = own(c.grade.lut.id)!; if (c.matte) c.matte = own(c.matte); if (c.scene) c.scene = own(c.scene); if (c.steady) c.steady.id = own(c.steady.id)!; if (c.parts) c.parts.id = own(c.parts.id)!; if (c.space) c.space.scene = own(c.space.scene)!; if (c.follow) c.follow.asset = own(c.follow.asset)!; if (c.text) c.text.font = ownFont(own(fontId(c.text.font)), c.text.font); }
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
    try { await (await root()).getDirectoryHandle('media', { create: true }); area.ok = true; } catch { area.ok = false; }
    // Some private tabs open the database and then refuse every word in it. Better to know before any work is done.
    try { await Promise.race([write('blobs', '~try', 'x').then(() => erase('blobs', '~try')), nap(5000)]); /* no answer is not a no: another page may still hold the store, and what is saved now is written when it lets go */ shelf = { ...shelf, mode: 'device' }; } catch (e) { if (isFull(e)) shelf = { ...shelf, mode: 'device' }; }
  } catch { put({ ready: true, mode: 'memory' }); hook(); return; }
  if (shelf.mode === 'device') set({ stored: true });
  now = await placed();
  const back = shelf.mode === 'device' ? await bringLists().catch(() => 0) : 0; if (back) toast(back > 1 ? `${back} projects are back. The browser had emptied its list.` : 'Your project is back. The browser had emptied its list.');
  void noteVisit().catch(() => {});
  void navigator.storage?.persist?.().catch(() => false);
  hook();
  await bringLast().catch(() => {});
  const cards = await readCards().catch(() => [] as Card[]);
  put({ cards: cards.sort((a, b) => b.modified - a.modified) });
  const last = now.open, tried = now.opening;
  if (tried && tried === last) { place({ open: null, opening: null }); toast('Epic Cut closed while opening the last project. It is still here.', {}); }
  else if (last && get().view === 'home' && cards.some((c) => c.id === last && !c.deleted)) await openProject(last).catch(() => put({ opening: null }));
  put({ ready: true });
  void measure();
  if (shelf.mode === 'device') setTimeout(() => { void (async () => { for (const c of shelf.cards.filter((x) => x.deleted && Date.now() - x.deleted > (x.clips ? KEPT_DAYS * DAY : 15000))) await purge(c.id); if (area.ok) for (const f of await listDir('exports')) await disk(`exports/${f.name}`, null).catch(() => {}); await sweep(); await measure(); await protect(); await mirrorNow(); })().catch(() => {}); }, 6000);
};
/** Files kept by an older version have one copy. Where a second one is worth having they get it, one after the other, while nothing plays. */
const protect = async () => {
  if (!isApple()) return; const live = new Set(shelf.cards.filter((c) => !c.deleted).flatMap((c) => c.assets));
  for (const r of await readAll<FileRecord>('files')) { if (((r.twin || !worth.database) && (r.cached || !worth.cache)) || r.where === 'folder' || !live.has(r.id)) continue; while (player.playing || copying || document.hidden) await nap(1500); const got = await readBack(r); if (!got.file || copying || (await read<FileRecord>('files', r.id))?.at !== r.at) continue; copying = true; try { if (await further(r, got.file)) await write('files', r.id, r); } catch { return; } finally { copying = false; } }
};
const hook = () => {
  // What came in before anyone listened. Without this such a video was edited, saved with its project, and never kept itself.
  const p = get().project, early = [...p.assets, ...p.files].filter((a) => player.blobs.has(a.id));
  for (const a of early) queue.push({ a, b: player.blobs.get(a.id)! });
  if (early.length) { changed(p); void keepNext(); }
  onProject.add(changed);
  onAsset.add((a, b) => { queue.push({ a, b }); void keepNext(); });
  onExtra.add((a, b) => { queue.push({ a, b }); void keepNext(); });
  let view = get().view, sound = get().sound;
  subscribe(() => {
    const s = get();
    if (s.sound !== sound) { sound = s.sound; keepSounds(); }
    if (s.view !== view) { const was = view; view = s.view; if (was === 'editor') { place({ open: null }); void flush(); void saveCover(); } else place({ open: s.project.id }); }
  });
  // Phones may close a hidden tab without warning, so everything is written the moment it is left.
  // Leaving in the middle of opening is not a crash: the next visit goes on with the same project.
  const left = () => { noteLast(); place({ opening: null }); void flush().then(mirrorNow); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) left(); else if (shelf.opening && now.open === shelf.opening) place({ opening: shelf.opening }); });
  addEventListener('pagehide', left);
  setInterval(() => { if (get().view === 'editor' && !player.playing && shelf.cards.find((c) => c.id === get().project.id)?.cover === null) void saveCover(); }, 8000);
};
Object.assign(window.epic as object, { createProject, openProject }); // for tests
