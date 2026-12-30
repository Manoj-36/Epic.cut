/** What was found by the search over everything, for the picker that opens next: it begins with that name in its own search. */
export const find: { want: { kind: string; name: string } | null } = { want: null };
export const wanted = (kind: string): string => { const w = find.want; if (w?.kind !== kind) return ''; find.want = null; return w.name; };
/** As typed or as named, both ways to write color are the same. */
export const plain = (s: string) => s.toLowerCase().replace(/colour/g, 'color');
