// Whether the Podcast window is open. Kept apart, so the first screen does not load the window itself.
import { useSyncExternalStore } from 'react';
let on = false; const subs = new Set<() => void>(), put = (v: boolean) => { on = v; for (const f of subs) f(); };
export const openPodcast = () => put(true);
export const closePodcast = () => put(false);
export const usePodcastOpen = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => on);
