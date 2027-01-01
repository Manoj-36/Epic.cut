// Choosing clips: what the page for it (PickPage.tsx) shows and does. A browser may not look into the photo library, so
// new files come through the phone's own chooser; what Epic Cut already keeps on this device is there at once.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { type Asset, uid } from '../../core/model.ts';
import { MEDIA, type Known, createWith, fileFor, keepEarly, knownFiles, pickFiles } from '../home/storage.ts';
import { read, write } from '../home/db.ts';
import { opening } from './opening.ts';
import { onIphone } from '../importing.tsx';
import { addAssets, get, onAsset, onTheWay, player, settle, takeIn, toast } from '../store.ts';
import { posterOf } from '../panels/inspect/poster.ts';

export interface Ask {
  title: string; go: string; // the heading, and what the button says
  one?: boolean; // exactly one
  photos?: boolean; // false: only videos
  videos?: boolean; // false: only photos
  sounds?: boolean; // also what has only sound
  ratio?: string; // begins a new project in this shape
  to?: 'main' | 'overlay' | 'audio'; at?: number;
  take?: (a: Asset) => void; // instead of putting it on the timeline
  then?: () => void;
}
export interface Item { a: Asset; blob: Blob | null; fresh: boolean } // blob: null until it is needed; fresh: not kept on this device yet
interface S { ask: Ask | null; known: Known[] | null; gone: Asset[]; fresh: Item[]; waiting: number; picked: string[]; busy: boolean }
const REST: S = { ask: null, known: null, gone: [], fresh: [], waiting: 0, picked: [], busy: false };
let s = REST, turn = 0; const subs = new Set<() => void>(), say = (p: Partial<S>) => { s = { ...s, ...p }; for (const f of subs) f(); };
export const usePick = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => s);

const fits = (a: Asset) => (a.kind === 'video' && s.ask?.videos !== false) || (a.kind === 'image' && s.ask?.photos !== false) || (a.kind === 'audio' && !!s.ask?.sounds);
export const itemsOf = (q: S): Item[] => { const seen = new Set(q.fresh.map((x) => x.a.id)); return [...q.fresh, ...(q.known ?? []).filter((k) => !seen.has(k.a.id)).map((k) => ({ a: k.a, blob: null, fresh: false }))].filter((x) => fits(x.a)); };
/** Opens the page. With nothing on this device yet, the phone's own chooser opens over it at once: it has to come from the same tap. */
export const openPick = (ask: Ask, empty = false) => { player.pause(); const mine = ++turn; for (const [id, u] of pics) if (!u) { pics.delete(id); tries.delete(id); } /* one that failed is tried again */ s = { ...REST, ask }; say({}); void knownFiles().then(({ here, gone }) => { if (mine === turn) say({ known: here, gone }); }, () => { if (mine === turn) say({ known: [] }); }); if (empty) void bringIn(); };
export const closePick = () => { const l = s.fresh; turn++; say(REST); const here = new Set(get().project.assets.map((a) => a.id)); for (const x of l) if (!here.has(x.a.id)) void player.forget(x.a.id).catch(() => {}); };
export const toggle = (id: string) => { const on = s.picked.includes(id); say({ picked: on ? s.picked.filter((x) => x !== id) : s.ask?.one ? [id] : [...s.picked, id] }); };

/** The phone's own chooser. What comes back is chosen right away, in the order it came. */
export const bringIn = async () => {
  const mine = turn, ask = s.ask!, l = await pickFiles(ask.sounds ? MEDIA : ask.photos === false ? 'video/*,.mp4,.mov,.webm,.mkv,.m4v' : ask.videos === false ? 'image/*,.heic' : 'video/*,image/*,.mov,.heic,.mkv', !ask.one); if (mine !== turn) return; const first = !s.picked.length; await takeFiles(l);
  // On an iPhone the gallery's tick was the choice. After that wait nobody should have to tap Add as well, unless something else was chosen here before.
  if (first && mine === turn && onIphone() && s.picked.length) await finish(true);
};
/** The phone's own camera: a video, or a photo where only photos are asked for. */
export const shoot = async () => { const mine = turn, l = await pickFiles(s.ask!.videos === false ? 'image/*' : 'video/*', false, true); if (mine === turn) await takeFiles(l); };
export const takeFiles = async (l: File[]) => {
  const mine = turn; if (!l.length) return; say({ waiting: s.waiting + l.length }); const way = onTheWay(l);
  try { for (const [i, f] of l.entries()) {
    let x: Item | null = null; try { const a = await player.importFile(uid('a'), f, f.name); x = { a, blob: f, fresh: true }; } catch (e) { toast((e as Error).message, { bad: true }); }
    if (mine !== turn) { if (x) void player.forget(x.a.id).catch(() => {}); continue; }
    if (x && !fits(x.a)) { toast(x.a.kind === 'audio' ? 'Sound goes in with Audio, in the bar below.' : x.a.kind === 'video' ? 'Choose a photo here.' : 'Choose a video here.'); void player.forget(x.a.id).catch(() => {}); x = null; }
    if (x) keepEarly(x.a, f); /* now, not after Add: whoever closes the page a moment later still has it next time */
    say({ waiting: Math.max(0, s.waiting - 1), ...(x ? { fresh: [x, ...s.fresh], picked: s.ask?.one ? [x.a.id] : [...s.picked, x.a.id] } : {}) }); way.step(i);
  } } finally { way.end(); }
};

/** Puts what is chosen where it was asked for. */
export const finish = async (atOnce = false) => {
  const ask = s.ask; if (!ask || s.busy || !s.picked.length) return; const all = itemsOf(s), chosen = s.picked.map((id) => all.find((x) => x.a.id === id)).filter((x): x is Item => !!x); say({ busy: true });
  const use: { a: Asset; blob: Blob; fresh: boolean }[] = []; for (const x of chosen) { const blob = x.blob ?? await fileFor(x.a); if (blob) use.push({ a: x.a, blob, fresh: x.fresh }); else toast(`"${x.a.name}" could not be read just now.`, { bad: true }); }
  if (!use.length) { say({ busy: false }); return; }
  const box = opening(use.map((x) => x.a.id), use.every((x) => x.a.kind === 'video'), atOnce);
  try {
    if (ask.ratio !== undefined) await createWith(ask.ratio, use);
    else { for (const x of use) await takeIn(x.a, x.blob, x.fresh); const as = use.map((x) => x.a); if (ask.take) ask.take(as[0]); else { addAssets(as, ask.to, ask.at); settle(); } }
    box.ready(); turn++; const left = s.fresh.filter((x) => !use.some((u) => u.a.id === x.a.id)); say(REST); if (ask.ratio === undefined) for (const x of left) void player.forget(x.a.id).catch(() => {});
    ask.then?.();
  } catch (e) { box.stop(); say({ busy: false }); toast((e as Error).message, { bad: true }); }
};

// ---------- the small pictures ----------
// Made once for every file and kept, so that the page is full of pictures the moment it opens.
const pics = new Map<string, string | null>(), queue: Item[] = []; let at = false;
const look = async (x: Item): Promise<string | null> => {
  const key = `pic-${x.a.id}`, kept = await read<ArrayBuffer>('blobs', key).catch(() => undefined); if (kept) return URL.createObjectURL(new Blob([kept], { type: 'image/jpeg' }));
  const old = posterOf(x.a.id); if (old) { void fetch(old).then((r) => r.arrayBuffer()).then((v) => write('blobs', key, v)).catch(() => {}); return old; }
  const here = player.blobs.has(x.a.id), blob = x.blob ?? await fileFor(x.a); if (!blob) return null;
  try { if (!here) await player.restore(x.a, blob); const b = await player.remote.call<Blob | null>('poster', [x.a.id, Math.min(0.1, x.a.duration / 2), 240]); if (!b) return null; void b.arrayBuffer().then((v) => write('blobs', key, v)).catch(() => {}); return URL.createObjectURL(b); }
  catch { return null; } finally { if (!here && !x.fresh && !get().project.assets.some((a) => a.id === x.a.id)) void player.forget(x.a.id).catch(() => {}); }
};
const tries = new Map<string, number>();
const run = async () => { if (at) return; at = true; for (let x = queue.shift(); x; x = queue.shift()) {
  if (!pics.has(x.a.id)) { const p = await look(x), n = (tries.get(x.a.id) ?? 0) + 1; tries.set(x.a.id, n); if (p || n > 2) pics.set(x.a.id, p); else { const again = { ...x, blob: null }; setTimeout(() => { queue.push(again); void run(); }, 1500 * n); continue; } } // another project was opened meanwhile, or the phone was busy
  for (const f of subs) f(); s = { ...s }; for (const f of subs) f(); } at = false; };
/** Asked for by a tile that has come into view. The newest wish comes first. */
export const wantPic = (x: Item) => { if (pics.has(x.a.id) || x.a.kind === 'audio' || queue.some((q) => q.a.id === x.a.id)) return; queue.unshift(x); void run(); };
/** What comes in gets its picture at once: should its copy ever be lost, one still sees what it was. */
onAsset.add((a, blob) => { if (a.kind !== 'audio' && !a.builtin) setTimeout(() => { queue.push({ a, blob, fresh: false }); void run(); }, 900); });
/** The kept picture of a file whose copy is gone. */
export const useKept = (ids: string[]): (string | null)[] => { const key = ids.join(), [l, put] = useState<(string | null)[]>([]); useEffect(() => { let on = true; void Promise.all(ids.map(async (id) => { const b = await read<ArrayBuffer>('blobs', `pic-${id}`).catch(() => undefined); return b ? URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })) : null; })).then((x) => { if (on) put(x); }); return () => { on = false; }; }, [key]); return l; }; // eslint-disable-line
export const picOf = (id: string) => pics.get(id) ?? null;

/** A picture of one of these files, the kept one or one that is made just now. */
export const usePic = (ids: string[]): string | null => { const kept = useKept(ids); usePick(); return kept.find(Boolean) ?? ids.map(picOf).find(Boolean) ?? null; };
