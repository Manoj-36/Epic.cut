// Songs and sound effects somebody keeps at hand, on this device.
import { useSyncExternalStore } from 'react';
const KEY = 'epic-sounds';
let kept: string[] = (() => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } })();
const subs = new Set<() => void>();
export const useKept = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => kept);
export const flipKept = (id: string) => { kept = kept.includes(id) ? kept.filter((x) => x !== id) : [id, ...kept]; for (const f of subs) f(); try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* lasts until the page closes */ } };
export const isKept = (id: string) => kept.includes(id);
