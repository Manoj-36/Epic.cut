// A page that stays open while Epic Cut is updated can lose what it has not loaded yet: the host may have put the files of
// the new version in the place of the old ones. A tool that starts then finds nothing. This finds that out, and offers to
// open the page again. The project is saved first and comes back by itself.
import { toast } from './store.ts';

let said = false, over = false; const save: { f: () => Promise<unknown> } = { f: () => Promise.resolve() };
/** What has to be written before the page goes (storage.ts). */
export const beforeReload = (f: () => Promise<unknown>) => { save.f = f; };
export const reopen = () => void save.f().catch(() => {}).finally(() => location.reload());
/** Whether the files this page was started with are gone. Without a connection nobody can tell, so then no. */
export const isOld = async (): Promise<boolean> => { if (over || !import.meta.env.PROD) return over; try { const r = await fetch(import.meta.url, { cache: 'no-store', credentials: 'same-origin' }); over = r.status === 404 || r.status === 410; } catch { /* no connection */ } return over; };
export const NEWER = 'Epic Cut was updated while it was open. Open it again to go on.';
/** Something could not be started. Says so if the page is an old one, once. */
export const askNewer = async () => { if (!(await isOld())) return false; if (!said) { said = true; toast(NEWER, { bad: true, action: { label: 'Open again', run: reopen } }); } return true; };
export const watchNewer = () => { addEventListener('vite:preloadError', () => void askNewer()); };
