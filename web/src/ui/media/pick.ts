// Choosing clips: what the page for it (PickPage.tsx) shows and does. A browser may not look into the photo library, so
// new files come through the phone's own chooser; what Epic Cut already keeps on this device is there at once.
import { useSyncExternalStore } from 'react';
import { type Asset, uid } from '../../core/model.ts';
import { MEDIA, type Known, createWith, fileFor, knownFiles, pickFiles } from '../home/storage.ts';
import { read, write } from '../home/db.ts';
import { addAssets, get, player, set, settle, takeIn, toast } from '../store.ts';
import { posterOf } from '../panels/inspect/poster.ts';

export interface Ask {
  title: string; go: string; // the heading, and what the button says
  one?: boolean; // exactly one
  photos?: boolean; // false: only videos
  sounds?: boolean; // also what has only sound
  ratio?: string; // begins a new project in this shape
  to?: 'main' | 'overlay' | 'audio'; at?: number;
  take?: (a: Asset) => void; // instead of putting it on the timeline
  then?: () => void;
}
export interface Item { a: Asset; blob: Blob | null; fresh: boolean } // blob: null until it is needed; fresh: not kept on this device yet
interface S { ask: Ask | null; known: Known[] | null; fresh: Item[]; waiting: number; picked: string[]; busy: boolean }
const REST: S = { ask: null, known: null, fresh: [], waiting: 0, picked: [], busy: false };
let s = REST, turn = 0; const subs = new Set<() => void>(), say = (p: Partial<S>) => { s = { ...s, ...p }; for (const f of subs) f(); };
export const usePick = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => s);

const fits = (a: Asset) => a.kind === 'video' || (a.kind === 'image' && s.ask?.photos !== false) || (a.kind === 'audio' && !!s.ask?.sounds);
export const itemsOf = (q: S): Item[] => { const seen = new Set(q.fresh.map((x) => x.a.id)); return [...q.fresh, ...(q.known ?? []).filter((k) => !seen.has(k.a.id)).map((k) => ({ a: k.a, blob: null, fresh: false }))].filter((x) => fits(x.a)); };
/** Opens the page. With nothing on this device yet, the phone's own chooser opens over it at once: it has to come from the same tap. */
export const openPick = (ask: Ask, empty = false) => { player.pause(); const mine = ++turn; s = { ...REST, ask }; say({}); void knownFiles().then((known) => { if (mine === turn) say({ known }); }, () => { if (mine === turn) say({ known: [] }); }); if (empty) void bringIn(); };
export const closePick = () => { const l = s.fresh; turn++; say(REST); const here = new Set(get().project.assets.map((a) => a.id)); for (const x of l) if (!here.has(x.a.id)) void player.forget(x.a.id).catch(() => {}); };
export const toggle = (id: string) => { const on = s.picked.includes(id); say({ picked: on ? s.picked.filter((x) => x !== id) : s.ask?.one ? [id] : [...s.picked, id] }); };

/** The phone's own chooser. What comes back is chosen right away, in the order it came. */
export const bringIn = async () => {
  const mine = turn, ask = s.ask!, l = await pickFiles(ask.sounds ? MEDIA : ask.photos === false ? 'video/*,.mp4,.mov,.webm,.mkv,.m4v' : 'video/*,image/*,.mov,.heic,.mkv', !ask.one); if (mine === turn) await takeFiles(l);
};
export const takeFiles = async (l: File[]) => {
  const mine = turn; if (!l.length) return; say({ waiting: s.waiting + l.length }); set({ picking: null });
  for (const f of l) {
    let x: Item | null = null; try { const a = await player.importFile(uid('a'), f, f.name); x = { a, blob: f, fresh: true }; } catch (e) { toast((e as Error).message, { bad: true }); }
    if (mine !== turn) { if (x) void player.forget(x.a.id).catch(() => {}); continue; }
    if (x && !fits(x.a)) { toast(x.a.kind === 'audio' ? 'Sound goes in with Audio, in the bar below.' : 'Choose a video here.'); void player.forget(x.a.id).catch(() => {}); x = null; }
    say({ waiting: Math.max(0, s.waiting - 1), ...(x ? { fresh: [x, ...s.fresh], picked: s.ask?.one ? [x.a.id] : [...s.picked, x.a.id] } : {}) });
  }
};

/** Puts what is chosen where it was asked for. */
export const finish = async () => {
  const ask = s.ask; if (!ask || s.busy || !s.picked.length) return; const all = itemsOf(s), chosen = s.picked.map((id) => all.find((x) => x.a.id === id)).filter((x): x is Item => !!x); say({ busy: true });
  const use: { a: Asset; blob: Blob; fresh: boolean }[] = []; for (const x of chosen) { const blob = x.blob ?? await fileFor(x.a); if (blob) use.push({ a: x.a, blob, fresh: x.fresh }); else toast(`"${x.a.name}" could not be read just now.`, { bad: true }); }
  if (!use.length) { say({ busy: false }); return; }
  try {
    if (ask.ratio !== undefined) await createWith(ask.ratio, use);
    else { for (const x of use) await takeIn(x.a, x.blob, x.fresh); const as = use.map((x) => x.a); if (ask.take) ask.take(as[0]); else { addAssets(as, ask.to, ask.at); settle(); } }
    turn++; const left = s.fresh.filter((x) => !use.some((u) => u.a.id === x.a.id)); say(REST); if (ask.ratio === undefined) for (const x of left) void player.forget(x.a.id).catch(() => {});
    ask.then?.();
  } catch (e) { say({ busy: false }); toast((e as Error).message, { bad: true }); }
};

// ---------- the small pictures ----------
// Made once for every file and kept, so that the page is full of pictures the moment it opens.
const pics = new Map<string, string | null>(), queue: Item[] = []; let at = false;
const look = async (x: Item): Promise<string | null> => {
  const old = posterOf(x.a.id); if (old) return old; const key = `pic-${x.a.id}`, kept = await read<ArrayBuffer>('blobs', key).catch(() => undefined); if (kept) return URL.createObjectURL(new Blob([kept], { type: 'image/jpeg' }));
  const here = player.blobs.has(x.a.id), blob = x.blob ?? await fileFor(x.a); if (!blob) return null;
  try { if (!here) await player.restore(x.a, blob); const b = await player.remote.call<Blob | null>('poster', [x.a.id, Math.min(0.1, x.a.duration / 2), 240]); if (!b) return null; void b.arrayBuffer().then((v) => write('blobs', key, v)).catch(() => {}); return URL.createObjectURL(b); }
  catch { return null; } finally { if (!here && !x.fresh && !get().project.assets.some((a) => a.id === x.a.id)) void player.forget(x.a.id).catch(() => {}); }
};
const run = async () => { if (at) return; at = true; for (let x = queue.shift(); x; x = queue.shift()) { if (!pics.has(x.a.id)) pics.set(x.a.id, await look(x)); for (const f of subs) f(); s = { ...s }; for (const f of subs) f(); } at = false; };
/** Asked for by a tile that has come into view. The newest wish comes first. */
export const wantPic = (x: Item) => { if (pics.has(x.a.id) || x.a.kind === 'audio' || queue.some((q) => q.a.id === x.a.id)) return; queue.unshift(x); void run(); };
export const picOf = (id: string) => pics.get(id) ?? null;

