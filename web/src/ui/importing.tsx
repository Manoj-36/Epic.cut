// From the moment files are picked until they are in the project, one card says so. Picking needs watching too: an iPhone
// first turns a video from Photos into a file, which takes seconds and is told to nobody but the person looking at a still screen.
import { useEffect, useRef, useState } from 'react';
import { Icon } from './icons.tsx';
import { get, set, useStore } from './store.ts';

const FOOTAGE = /video|image|audio/;
/** Does this browser say when somebody closes the chooser without choosing? */
const tellsCancel = typeof HTMLInputElement !== 'undefined' && 'oncancel' in HTMLInputElement.prototype;
let turn = 0;
const calm = () => { turn++; if (get().picking) set({ picking: null }); };
/** Watches every field for footage in the app, however it was opened. */
export const watchPicking = () => {
  addEventListener('click', (e) => {
    const i = e.target as HTMLInputElement; if (!(i instanceof HTMLInputElement) || i.type !== 'file' || !FOOTAGE.test(i.accept)) return;
    let here = false; // a small file can be in before the card was due: then it must not come any more
    const mine = ++turn, wait = () => { if (mine === turn && !here && !get().picking) set({ picking: 'wait' }); };
    const got = () => { if (mine !== turn) return; here = true; if (!i.files?.length) { calm(); return; } set({ picking: 'got' }); setTimeout(() => { if (mine === turn && !get().importing.length) calm(); }, 2500); };
    // Before the field's own handler, which empties it.
    i.addEventListener('change', got, { once: true, capture: true }); i.addEventListener('cancel', () => { if (mine === turn) calm(); }, { once: true });
    // A phone covers the page with its chooser, so the card waits behind it. On a computer it only comes when the window is back and the files are not.
    if (matchMedia('(pointer: coarse)').matches) { setTimeout(wait, 500); if (!tellsCancel) setTimeout(() => addEventListener('pointerdown', () => { if (mine === turn && get().picking === 'wait') calm(); }, { once: true, capture: true }), 700); } else addEventListener('focus', () => setTimeout(wait, 300), { once: true });
  }, true);
};

/** 0 to 1 for a batch: what is done, and a share of the file at work that grows with time and never quite reaches its end. */
export const batch = (done: number, n: number, ms: number, bytes: number) => (n ? Math.min(0.98, (done + 0.92 * (1 - Math.exp(-ms / (500 + bytes / 4e5)))) / n) : 0);

export const ImportCard = () => {
  const picking = useStore((s) => s.picking), rows = useStore((s) => s.importing).filter((r) => !r.quiet), bar = useRef<HTMLElement>(null), num = useRef<HTMLElement>(null), [long, setLong] = useState(false);
  const done = rows.filter((r) => r.done).length, now = rows.find((r) => !r.done), on = !!picking || !!now, at = useRef({ row: now, t: 0, top: 0 });
  useEffect(() => { setLong(false); at.current.top = 0; if (!on) return; const h = setTimeout(() => setLong(true), 4000); return () => clearTimeout(h); }, [on]);
  useEffect(() => {
    if (!now) return; at.current.row = now; at.current.t = performance.now(); let h = 0;
    const f = () => { const a = at.current, k = (a.top = Math.max(a.top, batch(done, rows.length, performance.now() - a.t, now.size))); if (bar.current) bar.current.style.transform = `scaleX(${k})`; if (num.current) num.current.textContent = `${Math.floor(k * 100)}%`; h = requestAnimationFrame(f); }; f(); return () => cancelAnimationFrame(h);
  }, [now, done, rows.length]);
  if (!on) return null;
  const say = now ? (rows.length > 1 ? `Importing ${done + 1} of ${rows.length}` : 'Importing') : picking === 'got' ? 'Importing' : 'Getting your files';
  return (
    <div className="imp" role="status">
      <div className="imp-top"><b>{say}</b>{now ? <span ref={num} aria-hidden="true" /> : picking === 'wait' && <button type="button" aria-label="Hide this" onClick={calm}><Icon n="close" s={18} /></button>}</div>
      <div className={`imp-bar${now ? '' : ' wait'}`} aria-hidden="true"><i ref={bar} /></div>
      <small>{now ? now.name : long && picking === 'wait' ? `${matchMedia('(pointer: coarse)').matches ? 'Your phone' : 'This device'} is getting them ready. Long videos take a moment.` : 'This takes a moment.'}</small>
    </div>
  );
};
