// Whether the Podcast window or the window for its intro is open. Kept apart, so the first screen does not load the windows themselves.
import { useSyncExternalStore } from 'react';
let on: '' | 'podcast' | 'intro' | 'live' = ''; const subs = new Set<() => void>(), put = (v: typeof on) => { on = v; for (const f of subs) f(); }, use = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => on);
export const openPodcast = () => put('podcast');
export const openIntro = () => put('intro');
export const openLive = () => put('live');
export const closePodcast = () => put('');
export const usePodcastOpen = () => use() === 'podcast';
export const useIntroOpen = () => use() === 'intro';
export const useLiveOpen = () => use() === 'live';
/** Whether recording live is offered. Only after its browser test (`90-live`) has passed as a whole. */
export const liveReady = () => localStorage.getItem('epic-try-live') === '1';
/** Whether the intro is offered. */
export const introReady = () => true;
