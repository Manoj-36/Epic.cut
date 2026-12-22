// Keeps the app itself on the device, so it opens without a network, and says when a newer version is ready.
import { useSyncExternalStore } from 'react';
import { player, toast } from '../store.ts';
import { flush } from './storage.ts';

let ready = false; // every file of the app is on this device
let ask: (Event & { prompt(): Promise<unknown> }) | null = null; // Chrome's own install question, kept for our button
const subs = new Set<() => void>();
const tell = () => { for (const f of subs) f(); };
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useOfflineReady = () => useSyncExternalStore(sub, () => ready);
export const useInstall = () => useSyncExternalStore(sub, () => ask);
export const install = async () => { const a = ask; ask = null; tell(); await a?.prompt(); };
export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
export const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e as typeof ask; tell(); });
addEventListener('appinstalled', () => { ask = null; tell(); });

let fresh: ServiceWorker | null = null; // a newer version, waiting
export const useUpdate = () => useSyncExternalStore(sub, () => fresh);
/** Saves, then lets the waiting version take over. The page reloads by itself. */
export const applyUpdate = () => { player.pause(); void flush().finally(() => fresh?.postMessage('update')); };
const offer = (w: ServiceWorker) => { if (fresh === w) return; fresh = w; tell(); toast('A new version of Epic Cut is ready.', { action: { label: 'Update', run: applyUpdate } }); };

export const startOffline = async () => {
  // Not while developing, and not where the page is shown inside a frame that forbids it.
  if (!import.meta.env.PROD || import.meta.env.MODE === 'page' || !('serviceWorker' in navigator)) return;
  try {
    const sw = navigator.serviceWorker; let had = !!sw.controller;
    const reg = await sw.register(new URL('sw.js', document.baseURI), { updateViaCache: 'none' });
    if (reg.waiting && sw.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && sw.controller) offer(w); }); });
    // The first worker taking charge of a first visit changes nothing. Any later change means the files are new, in other
    // open tabs too, so save and load again.
    sw.addEventListener('controllerchange', () => { if (had) void flush().finally(() => location.reload()); had = true; });
    await sw.ready;
    ready = true; tell();
    // Look for a new version when the app comes back after a while, never in the middle of work.
    let last = Date.now();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 36e5 && navigator.onLine) { last = Date.now(); void reg.update().catch(() => {}); } });
  } catch { /* the app works without it, only not offline */ }
};
