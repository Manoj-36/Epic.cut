// From the moment files are picked until they are in the project, one box says so. Picking needs watching too: an iPhone
// first turns a video from Photos into a file, which takes seconds and is told to nobody but the person looking at a still screen.
import { useEffect, useRef, useState } from 'react';
import { endWork, showWork } from './work.tsx';
import { isApple } from './home/apple.ts';
import { useShelf } from './home/storage.ts';
import { isOpening } from './media/opening.ts';
import { get, set, useStore } from './store.ts';

const FOOTAGE = /video|image|audio/;
/** Does this browser say when somebody closes the chooser without choosing? */
const tellsCancel = typeof HTMLInputElement !== 'undefined' && 'oncancel' in HTMLInputElement.prototype;
let turn = 0;
export const onIphone = () => isApple() && matchMedia('(pointer: coarse)').matches;
/** The gallery's own setting "Current" hands a video over as it is, in seconds instead of minutes, and the iPhone keeps that setting. The page is not told of it, but a
 *  video that comes in the camera's own format was not turned into another one. Then the advice has done its work. */
const AS_IS = 'epic.as-it-is', asItIs = () => { try { return localStorage.getItem(AS_IS) === '1'; } catch { return false; } };
const calm = () => { turn++; if (get().picking) set({ picking: null }); };
/** Watches every field for footage in the app, however it was opened. */
export const watchPicking = () => {
  addEventListener('click', (e) => {
    const i = e.target as HTMLInputElement; if (!(i instanceof HTMLInputElement) || i.type !== 'file' || !FOOTAGE.test(i.accept)) return;
    let here = false; // a small file can be in before the card was due: then it must not come any more
    const mine = ++turn, wait = () => { if (mine === turn && !here && get().picking !== 'wait') set({ picking: 'wait' }); };
    const got = () => { if (mine !== turn) return; here = true; if (!i.files?.length) { calm(); return; } set({ picking: 'got' }); setTimeout(() => { if (mine === turn && !get().importing.length) calm(); }, 2500); };
    // An iPhone copies the video while its gallery still lies over the page, and nothing can be shown there. So the page says it before, beside the phone's
    // small menu, and the same box is what one comes back to. Inside an app the page is told nothing at all: not that the gallery opened, nor that it closed.
    if (onIphone()) {
      if (/video/.test(i.accept) && !i.hasAttribute('capture')) set({ picking: 'open' }); setTimeout(() => { if (mine === turn && !here && get().picking === 'open') set({ picking: 'wait' }); }, 9000);
    }
    // Before the field's own handler, which empties it.
    i.addEventListener('change', got, { once: true, capture: true }); i.addEventListener('cancel', () => { if (mine === turn) calm(); }, { once: true });
    // Nothing before something was chosen: a phone's menu leaves the page in sight. The box comes when the window is back and the files are not, or with the files.
    // Not every phone gives the window back its focus: the first touch on the page says just as well that the menu is gone.
    addEventListener('focus', () => setTimeout(wait, 300), { once: true }); const back = () => { if (document.hidden) return; removeEventListener('visibilitychange', back, true); setTimeout(wait, 300); }; addEventListener('visibilitychange', back, true); setTimeout(() => addEventListener('pointerdown', () => { if (mine === turn && !tellsCancel && get().picking) calm(); else setTimeout(wait, 300); }, { once: true, capture: true }), 700);
  }, true);
};

/** 0 to 1 for a batch: what is done, and a share of the file at work that grows with time and never quite reaches its end. */
export const batch = (done: number, n: number, ms: number, bytes: number) => (n ? Math.min(0.98, (done + 0.92 * (1 - Math.exp(-ms / (500 + bytes / 4e5)))) / n) : 0);

/** Says it in the box all long work has. A small file is in before the box is due. */
export const ImportCard = () => {
  const picking = useStore((s) => s.picking), all = useStore((s) => s.importing), rows = all.filter((r) => !r.quiet), at = useRef({ row: null as unknown, t: 0, top: 0, done: 0, n: 0, size: 0 }), [long, setLong] = useState(false), [due, setDue] = useState(false);
  const raw = useStore((s) => onIphone() && s.project.assets.some((x) => x.codec === 'hevc')); useEffect(() => { if (raw) try { localStorage.setItem(AS_IS, '1'); } catch { /* the advice stays */ } }, [raw]);
  const done = rows.filter((r) => r.done).length, now = rows.find((r) => !r.done), on = !!picking || !!now, a = at.current; if (now && a.row !== now) { a.row = now; a.t = performance.now(); a.size = now.size; } a.done = done; a.n = rows.length;
  useEffect(() => { setLong(false); setDue(false); at.current.top = 0; if (!on) return; const h = setTimeout(() => setLong(true), 4000), k = setTimeout(() => setDue(true), get().picking && get().picking !== 'got' ? 0 : 400); return () => { clearTimeout(h); clearTimeout(k); }; }, [on]);
  const phone = onIphone(), say = now && rows.length > 1 ? `Importing ${done + 1} of ${rows.length}` : now || picking === 'got' ? 'Importing' : phone ? (picking === 'open' ? 'Pick your video, then tap the tick' : 'Importing your video') : 'Preparing your clips', name = now?.name, busy = !!now;
  const note = name ?? (phone && picking !== 'got' ? asItIs() ? 'It opens here by itself.' : picking === 'open' ? 'Your iPhone copies it first, which can take minutes. To skip that from now on, tap the three dots in the gallery, then Options, then Current. You only do this once.' : 'Your iPhone copies it first, and the gallery stays open until then. The small circle on the video shows how far it is. Then it opens here by itself.' : long && picking === 'wait' ? `${matchMedia('(pointer: coarse)').matches ? 'Your phone' : 'This device'} is getting them ready. Long videos take a moment.` : 'This takes a moment.');
  useEffect(() => {
    if (!on || !due || document.querySelector('.fx-work, .pod-work')) { endWork('import'); return; }
    showWork({ id: 'import', say, note, at: busy ? 0 : null, live: busy ? () => { const q = at.current; return (q.top = Math.max(q.top, batch(q.done, q.n, performance.now() - q.t, q.size))); } : undefined, stop: busy ? undefined : calm, hide: true });
  }, [on, due, say, note, busy]);
  useEffect(() => () => endWork('import'), []);
  // The clip is there already; its copy for the next visit takes a little longer. Whoever closes the page meanwhile should know.
  const copy = useShelf((q) => q.copying), id = copy?.id, [slow, setSlow] = useState(false); useEffect(() => { setSlow(false); if (!id) return; const h = setTimeout(() => setSlow(true), 1500); return () => clearTimeout(h); }, [id]);
  useEffect(() => { if (copy && slow && !isOpening()) showWork({ id: 'copy', say: 'Keeping your clips here', note: 'Stay until this is done, and they are there next time too.', at: copy.at, hide: true }, true); else endWork('copy'); }, [copy, slow]);
  return null;
};
