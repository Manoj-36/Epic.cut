// Whether the layers over and under the clips lie folded into thin lines or stand as full rows. Remembered for every project
// on this device. Choosing a text, an effect or a sound opens them for as long as it is chosen.
import { useSyncExternalStore } from 'react';
import { findClip } from '../../core/model.ts';
import { isPhone } from '../phone.ts';
import { get, subscribe } from '../store.ts';

const KEY = 'epic.layers', KEEP = 60;
let kept: Record<string, 0 | 1> | null = null; // also holds them where the browser refuses to store anything
const all = () => { if (!kept) { try { kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, 0 | 1>; } catch { kept = {}; } } return kept; };
const subs = new Set<() => void>();
export const onLayers = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

/** What the person wants for this project. A phone starts folded, a computer has room for the rows. */
export const wanted = () => { const v = all()[get().project.id]; return v === undefined ? !isPhone() : v === 1; };
/** What is shown now. */
export const layersOpen = () => { if (wanted()) return true; const s = get(), f = findClip(s.project, s.sel.at(-1)); return !!f && f.track.kind !== 'main'; };
export const setLayers = (open: boolean) => {
  const id = get().project.id, { [id]: _, ...rest } = all(), ids = Object.keys(rest);
  for (const old of ids.slice(0, Math.max(0, ids.length - KEEP))) delete rest[old];
  kept = { ...rest, [id]: open ? 1 : 0 };
  try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* blocked */ }
  for (const f of subs) f();
};
const both = (f: () => void) => { const a = onLayers(f), b = subscribe(f); return () => { a(); b(); }; };
export const useLayers = () => useSyncExternalStore(both, layersOpen);
