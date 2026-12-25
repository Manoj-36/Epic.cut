// How a video, photo or sound is kept on this device. The browser's private file system is first: large files cost no memory
// there. A phone's browser has lost whole files from it that were read back whole a moment after writing, so on phones by Apple a
// second copy goes into the database. For a page inside another page the browser may empty the database when the app around it
// closes, so there one lies in the page cache too. A file is only called gone when none of them is there. Nothing is ever copied onto itself:
// every copy gets a name of its own, and the old one goes when the new one was read back.
import { erase, read, write } from './db.ts';
import { isApple } from './apple.ts';

export interface FileRecord {
  id: string; name: string; type: string; size: number;
  where: 'opfs' | 'db' | 'folder' /* read where it lies, in a folder the person opened */;
  path?: string; // its name in the private file system; older ones have the name of the asset
  parts?: number; // kept in the database in so many pieces
  twin?: boolean; // a second copy lies in the database
  cached?: boolean; // a copy lies in the page cache
  at?: number; // when it was kept
  idle?: number; // since when no project uses it
}
export const area = { ok: false }; // private file system available
/** Which places are worth a further copy. The count of visits in mirror.ts corrects this: a place that was emptied before gets none. */
export const worth = { database: true, cache: window.top !== window };

let copier: Worker | null = null, jobs = 0;
const open = new Map<number, { ok: () => void; no: (e: Error) => void; at?: (v: number) => void }>();
export const disk = (path: string, blob: Blob | null, at?: (v: number) => void) => new Promise<void>((ok, no) => {
  if (!copier) {
    copier = new Worker(new URL('../../engine/files.worker.ts', import.meta.url), { type: 'module' });
    copier.onmessage = (e: MessageEvent<{ id: number; ok?: boolean; at?: number; name?: string; message?: string }>) => { const m = e.data, j = open.get(m.id); if (m.at !== undefined) { j?.at?.(m.at); return; } open.delete(m.id); if (m.ok) j?.ok(); else { const x = new Error(m.message); x.name = m.name ?? 'Error'; j?.no(x); } };
    copier.onerror = () => { for (const j of open.values()) j.no(new Error('The copy stopped.')); open.clear(); copier = null; };
  }
  const id = ++jobs; open.set(id, { ok, no, at }); copier.postMessage({ id, path, blob });
});
export const root = () => navigator.storage.getDirectory();
const dir = async (name: string) => { try { return await (await root()).getDirectoryHandle(name); } catch { return null; } };
export const listDir = async (name: string) => { const d = await dir(name), out: { name: string; size: number; at: number }[] = []; if (d) for await (const [n, h] of (d as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) if (h.kind === 'file') { const f = await (h as FileSystemFileHandle).getFile(); out.push({ name: n, size: f.size, at: f.lastModified }); }; return out; };
/** Which asset a file in the private file system belongs to. */
export const idOf = (name: string) => name.split('~')[0];
const nameOf = (r: Pick<FileRecord, 'id' | 'path'>) => r.path ?? r.id;
const stored = async (name: string) => (await (await (await root()).getDirectoryHandle('media')).getFileHandle(name)).getFile();
/** The same size, beginning and end: enough to know that a copy was written and can be read. */
const same = async (a: Blob, b: Blob | null | undefined) => { if (!b || a.size !== b.size) return false; for (const at of [0, Math.max(0, a.size - 4096)]) { const [x, y] = await Promise.all([a, b].map(async (f) => new Uint8Array(await f.slice(at, at + 4096).arrayBuffer()))); if (x.some((v, i) => v !== y[i])) return false; } return true; };
export const isFull = (e: unknown) => (e as Error).name === 'QuotaExceededError';

// In the database a file is one Blob where the browser takes it, which lies on the disk like any file. Private tabs of iOS 18 only
// take numbers: there it is cut into pieces. Only one is in the page's memory at a time. Read back, they may all be, so there is a limit.
const PIECE = 4 * 2 ** 20, MOST = 300e6, second = (id: string) => `${id}~2`;
const inPieces = async (id: string, b: Blob, at: (v: number) => void) => {
  if (b.size > MOST) throw new Error('Too large for the second way.');
  const n = Math.max(1, Math.ceil(b.size / PIECE));
  try { for (let i = 0; i < n; i++) { await write('blobs', `${id}/${i}`, await b.slice(i * PIECE, (i + 1) * PIECE).arrayBuffer()); at((i + 1) / n); } } catch (e) { for (let i = 0; i < n; i++) await erase('blobs', `${id}/${i}`).catch(() => {}); throw e; }
  return n;
};
const whole = async (key: string, b: Blob) => { if (await same(b, await read<Blob>('blobs', key).catch(() => null)).catch(() => false)) return; try { await write('blobs', key, b); if (!(await same(b, await read<Blob>('blobs', key)))) throw new Error('The copy cannot be read back.'); } catch (e) { await erase('blobs', key).catch(() => {}); throw e; } };

const FILES = 'epic-files', page = (id: string) => new URL(`epic-file-${id}`, document.baseURI).href;
const inCache = async (id: string) => (await (await caches.open(FILES)).match(page(id)))?.blob();
const toCache = async (id: string, b: Blob) => { const c = await caches.open(FILES); try { await c.put(page(id), new Response(b, { headers: { 'content-type': b.type || 'application/octet-stream', 'x-size': String(b.size) } })); if (!(await c.match(page(id)))) throw new Error('The copy cannot be read back.'); } catch (e) { await c.delete(page(id)).catch(() => {}); throw e; } };

/** Files from a folder the person opened (Podcast). Hours of video are not copied: the browser remembers where they lie. Null when it cannot. */
export const cameFrom = new WeakMap<Blob, Place | null>();
export interface Place { dir: FileSystemDirectoryHandle; file: FileSystemFileHandle }
type Asks = FileSystemHandle & { queryPermission?(o: object): Promise<string>; requestPermission?(o: object): Promise<string> };
/** Reads a file in its folder. After a restart the browser asks the person once whether the page may look into the folder again; without a tap it may not ask. */
const inFolder = async (id: string): Promise<File | null> => { const at = await read<Place>('blobs', id); if (!at) return null; const d = at.dir as Asks, may = { mode: 'read' }; if (d.queryPermission && (await d.queryPermission(may)) !== 'granted' && (await d.requestPermission!(may)) !== 'granted') throw new Error('Not allowed to read the folder.'); return at.file.getFile(); };
/** A recording made here lies in the browser's own space and goes with its project. A file in a folder of the person is never touched. */
const dropOwn = async (id: string) => { try { const at = await read<Place>('blobs', id); if (at && (await (await root()).resolve(at.file))) await at.dir.removeEntry(at.file.name); } catch { /* gone already */ } };

const room = async (size: number) => { const e = await navigator.storage?.estimate?.().catch(() => null); return !e?.quota || e.quota - (e.usage ?? 0) > size; };
/** Adds the further copies that are worth having. One copy is what others have too, so nothing here can fail. True when there are more than before. */
export const further = async (r: FileRecord, b: Blob): Promise<boolean> => {
  let more = false;
  if (r.where === 'opfs' && !r.twin && worth.database && b.size < 1.5e9 && (await room(b.size * 2))) try { await whole(second(r.id), b); more = r.twin = true; } catch { /* no second copy there */ }
  if (r.where !== 'folder' && !r.cached && worth.cache && b.size < 6e8 && (await room(b.size * 2))) try { await toCache(r.id, b); more = r.cached = true; } catch { /* nor there */ }
  return more;
};
/** Copies in the page cache that no list speaks of. */
export const cacheSweep = async (ids: Set<string>) => { try { if (!(await caches.has(FILES))) return; const c = await caches.open(FILES); for (const q of await c.keys()) { const id = /epic-file-([^/?]+)$/.exec(q.url)?.[1]; if (id && !ids.has(id)) await c.delete(q); } } catch { /* no cache here */ } };
/** Copies a file to this device and reads it back. Returns how it is kept, or throws when it is not. */
export const copyIn = async (a: { id: string; name: string }, b: Blob, at: (v: number) => void, double = isApple()): Promise<FileRecord> => {
  const r: FileRecord = { id: a.id, name: a.name, type: b.type, size: b.size, where: 'opfs', at: Date.now() }, part = double && area.ok ? 0.8 : 1; let full: unknown = null;
  if (area.ok) {
    r.path = `${a.id}~${Date.now().toString(36)}`;
    try { await disk(`media/${r.path}`, b, (v) => at(v * part)); if (!(await same(b, await stored(r.path)))) throw new Error('The copy cannot be read back.'); }
    catch (e) { await disk(`media/${r.path}`, null).catch(() => {}); if (isFull(e)) full = e; delete r.path; }
  }
  if (r.path) { if (double) await further(r, b); at(1); return r; }
  if (full) throw full;
  // A copy cut short by a full disk comes back under many names, and the database takes a file first and finds out later.
  if (!(await room(b.size))) throw new DOMException('Not enough room on this device.', 'QuotaExceededError');
  try { await whole(a.id, b); } catch (e) { if (isFull(e)) throw e; r.parts = await inPieces(a.id, b, at); }
  r.where = 'db'; if (double) await further(r, b); at(1); return r;
};
/** A file that stays where it is, in a folder of the person. */
export const leaveIn = async (a: { id: string; name: string }, b: Blob, from: Place): Promise<FileRecord> => { await write('blobs', a.id, from); return { id: a.id, name: a.name, type: b.type, size: b.size, where: 'folder', at: Date.now() }; };

/** `refused`: something is there but could not be read just now. Phones do that now and then, right after waking up for example. */
export type Got = { file: File; hurt: boolean /* the first copy is gone, the second one served */ } | { file: null; refused: boolean; why: string };
/** Reads a file back, from whichever copy there is. */
export const readBack = async (r: FileRecord): Promise<Got> => {
  const why: string[] = []; let refused = false;
  const one = async (way: string, f: () => Promise<Blob | null | undefined>) => {
    try { const b = await f(); if (b && b.size === r.size) return b; why.push(b ? `${way}: ${b.size} of ${r.size}` : `${way}: not there`); } catch (e) { const n = (e as Error).name; if (n !== 'NotFoundError') refused = true; why.push(`${way}: ${n === 'NotFoundError' ? 'not there' : n}`); }
    return null;
  }, as = (b: Blob) => (b instanceof File && b.name === r.name && b.type === r.type ? b : new File([b], r.name, { type: r.type }));
  if (r.where === 'folder') { const b = await one('folder', () => inFolder(r.id)); return b ? { file: b as File, hurt: false } : { file: null, refused, why: why.join(', ') }; }
  const first = await one(r.where === 'opfs' ? 'files' : 'database', async () => {
    if (r.where === 'opfs') return stored(nameOf(r)); if (!r.parts) return read<Blob>('blobs', r.id);
    const l: Blob[] = []; for (let i = 0; i < r.parts; i++) { const x = await read<ArrayBuffer>('blobs', `${r.id}/${i}`); if (!x) return null; l.push(new Blob([x])); } return new Blob(l, { type: r.type });
  }); if (first) return { file: as(first), hurt: false };
  const other = (r.twin ? await one('second copy', () => read<Blob>('blobs', second(r.id))) : null) ?? (r.cached ? await one('page cache', () => inCache(r.id)) : null); return other ? { file: as(other), hurt: !refused } : { file: null, refused, why: why.join(', ') };
};
/** Whether at least one copy is there, without reading it. */
export const isKept = async (r: FileRecord): Promise<boolean> => {
  if (r.where === 'folder') return !!(await read('blobs', r.id).catch(() => null));
  if (r.cached && (await (await caches.open(FILES)).match(page(r.id)).catch(() => null))) return true;
  if (r.where === 'db' && r.parts) return !!(await read('blobs', `${r.id}/${r.parts - 1}`).catch(() => null));
  if (r.where === 'db' ? (await read<Blob>('blobs', r.id).catch(() => null))?.size === r.size : (await stored(nameOf(r)).catch(() => null))?.size === r.size) return true;
  return !!r.twin && (await read<Blob>('blobs', second(r.id)).catch(() => null))?.size === r.size;
};
/** Whether the first copy is whole: only then nothing has to be copied. */
export const isWhole = async (r: FileRecord) => (r.where === 'opfs' ? (await stored(nameOf(r)).catch(() => null))?.size === r.size : isKept({ ...r, cached: false }));
/** Lets go of the copies a record speaks of, but for those a newer record uses too. */
export const dropCopy = async (r: FileRecord, now?: FileRecord) => {
  if (r.where === 'folder' && !now) await dropOwn(r.id);
  if (r.where === 'opfs' && (!now || nameOf(r) !== nameOf(now) || now.where !== 'opfs')) await disk(`media/${nameOf(r)}`, null).catch(() => {});
  if (r.twin && !now?.twin) await erase('blobs', second(r.id)); if (r.cached && !now?.cached) await caches.open(FILES).then((c) => c.delete(page(r.id))).catch(() => {});
  if (r.where !== 'opfs' && now?.where !== r.where) await erase('blobs', r.id); for (let i = now?.parts ?? 0; i < (r.parts ?? 0); i++) await erase('blobs', `${r.id}/${i}`);
};
/** Which asset an entry of the database's file table belongs to. */
export const ownerOf = (key: string) => idOf(key.replace(/^pic-/, '').split('/')[0]);
/** A copy whose entry in the list was never written, because the page was closed at that moment, counts too. */
export const strayOf = async (id: string, size: number): Promise<string | null> => { if (!area.ok) return null; try { return (await listDir('media')).find((f) => idOf(f.name) === id && f.size === size)?.name ?? null; } catch { return null; } };
