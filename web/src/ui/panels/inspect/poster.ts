// Small still pictures of the person's files for the media grid. Made once per file, one at a time.
import { useSyncExternalStore } from 'react';
import type { Asset } from '../../../core/model.ts';
import { player } from '../../store.ts';

type Poster = string | null; // null: this file has no picture we can show
const done = new Map<string, Poster>();
const asked = new Set<string>();
const subs = new Set<() => void>();
const queue: Asset[] = [];
let busy = false;
const SIZE = 240;

const run = async () => {
  if (busy) return;
  busy = true;
  for (let a = queue.shift(); a; a = queue.shift()) {
    const blob = player.blobs.get(a.id);
    let p: Poster = null;
    if (blob) try { const b = await player.remote.call<Blob | null>('poster', [a.id, Math.min(0.1, a.duration / 2), SIZE]); p = b && URL.createObjectURL(b); } catch { p = null; }
    if (blob) { done.set(a.id, p); for (const f of subs) f(); } else asked.delete(a.id);
  }
  busy = false;
};

/** The picture for a file: undefined while it is being made, null when there is none. */
export const usePoster = (a: Asset): Poster | undefined => {
  const p = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => done.get(a.id));
  if (a.kind !== 'audio' && p === undefined && !asked.has(a.id) && player.blobs.has(a.id)) { asked.add(a.id); queue.push(a); void run(); }
  return a.kind === 'audio' ? null : p;
};
export const posterOf = (id: string) => done.get(id) ?? null;
