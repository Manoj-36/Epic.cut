import { useSyncExternalStore } from 'react';
/** What was found by the search over everything, for the picker that opens next: it begins with that name in its own search. */
export const find: { want: { kind: string; name: string } | null } = { want: null };
/** A picker that is open already is told as well that it should show something else. */
let asks = 0; const ears = new Set<() => void>();
export const ask = (kind: string, name: string) => { find.want = { kind, name }; asks++; for (const f of ears) f(); };
export const useAsks = () => useSyncExternalStore((f) => { ears.add(f); return () => ears.delete(f); }, () => asks);
export const wanted = (kind: string): string => { const w = find.want; if (w?.kind !== kind) return ''; find.want = null; return w.name; };
/** As typed or as named, both ways to write color are the same. */
export const plain = (s: string) => s.toLowerCase().replace(/colour/g, 'color');
