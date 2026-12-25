// A page that stays open while Epic Cut is updated can lose what it has not loaded yet: the host may have put the files of
// the new version in the place of the old ones. A tool that starts then finds nothing. This finds that out, and offers to
// open the page again. The project is saved first and comes back by itself.
import { toast } from './store.ts';

let said = false, over = false; const save: { f: () => Promise<unknown> } = { f: () => Promise.resolve() };
/** What has to be written before the page goes (storage.ts). */
export const beforeReload = (f: () => Promise<unknown>) => { save.f = f; };
export const reopen = () => void save.f().catch(() => {}).finally(async () => {
  // Where the app keeps a copy of itself, a reload alone would open the old one again: the new one has to take over first. The page then reloads by itself (home/offline.ts).
  const r = await worker(), w = r?.waiting ?? r?.installing; if (!w) { location.reload(); return; }
  if (w.state === 'installing') await new Promise<void>((ok) => { w.addEventListener('statechange', () => ok(), { once: true }); setTimeout(ok, 20000); });
  w.postMessage('update'); setTimeout(() => location.reload(), 5000);
});
const worker = async () => (import.meta.env.MODE === 'page' ? undefined : navigator.serviceWorker?.controller ? navigator.serviceWorker.getRegistration().catch(() => undefined) : undefined);
/** Whether the files this page was started with are gone. Without a connection nobody can tell, so then no. An installed copy answers for its own files
 *  whatever the host has, so there the question is whether a newer version is waiting. */
export const isOld = async (): Promise<boolean> => { if (over || !import.meta.env.PROD) return over; try { const own = await worker(); if (own) { if (!own.waiting && !own.installing) await own.update(); return (over = !!(own.waiting ?? own.installing)); } const r = await fetch(import.meta.url, { cache: 'no-store', credentials: 'same-origin' }); over = r.status === 404 || r.status === 410; } catch { /* no connection */ } return over; };
export const NEWER = 'Epic Cut was updated while it was open. Open it again to go on.';
/** Something could not be started. Says so if the page is an old one, once. */
export const askNewer = async () => { if (!(await isOld())) return false; if (!said) { said = true; toast(NEWER, { bad: true, action: { label: 'Open again', run: reopen } }); } return true; };
export const watchNewer = () => { addEventListener('vite:preloadError', () => void askNewer()); };
