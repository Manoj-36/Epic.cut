// Whether the Podcast window or the window for its intro is open. Kept apart, so the first screen does not load the windows themselves.
import { useSyncExternalStore } from 'react';
let on: '' | 'podcast' | 'intro' = ''; const subs = new Set<() => void>(), put = (v: typeof on) => { on = v; for (const f of subs) f(); }, use = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => on);
export const openPodcast = () => put('podcast');
export const openIntro = () => put('intro');
export const closePodcast = () => put('');
export const usePodcastOpen = () => use() === 'podcast';
export const useIntroOpen = () => use() === 'intro';
/** The intro has not been seen through to its end in a browser yet, so its two buttons stay hidden. To try it: localStorage.setItem('epic-try-intro', '1'). To show them to everybody: return true. */
export const introReady = () => { try { return localStorage.getItem('epic-try-intro') === '1'; } catch { return false; } };
