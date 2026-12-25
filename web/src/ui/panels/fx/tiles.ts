// The finished pictures of the pickers. They lie packed in a few files (tools/cards.mjs) that the service worker keeps,
// so they are there offline too. A look without one gets the live picture instead (preview.ts).
import { type RefObject, useEffect, useState, useSyncExternalStore } from 'react';
import { appBase } from '../../player.ts';
import type { Kind } from './preview.worker.ts';

type At = [file: number, from: number, size: number];
interface Index { files: string[]; tiles: Record<string, At>; loops: Record<string, [...At, n: number, cols: number, fps: number]>; bands: Record<string, string> }
const NONE: Index = { files: [], tiles: {}, loops: {}, bands: {} };
let index: Index | null = null, asked = false;
const subs = new Set<() => void>(), bins = new Map<number, Promise<Blob>>(), urls = new Map<string, Promise<string>>();
const start = () => {
  if (asked) return; asked = true;
  void fetch(`${appBase()}previews/index.json`).then((r) => (r.ok ? r.json() as Promise<Index> : NONE)).catch(() => { asked = false; return NONE; }).then((v) => { index = v; for (const f of subs) f(); });
};
/** What there is, or null while that is not known yet. */
export const useTiles = () => { useEffect(start, []); return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => index); };

const cut = (key: string, [f, from, size]: At) => {
  let u = urls.get(key);
  if (!u) {
    let b = bins.get(f);
    if (!b) { b = fetch(`${appBase()}previews/${index!.files[f]}`).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.blob(); }); bins.set(f, b); b.catch(() => bins.delete(f)); }
    u = b.then((q) => URL.createObjectURL(q.slice(from, from + size, 'image/webp'))); urls.set(key, u); u.catch(() => urls.delete(key));
  }
  return u;
};
const quiet = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The picture of a tile once it is near the screen, and its moving one while `live`, or with `wall` while it is in sight. `failed`: the live picture has to stand in. */
export const useTile = (ref: RefObject<HTMLElement | null>, kind: Kind, id: string, live: boolean, wall = false) => {
  const all = useTiles(), at = all?.tiles[`${kind}/${id}`], roll = all?.loops[`${kind}/${id}`], [near, setNear] = useState(false), [src, setSrc] = useState(''), [film, setFilm] = useState(''), [failed, setFailed] = useState(false), [sight, setSight] = useState(false), move = live || (wall && sight);
  useEffect(() => {
    if (!at || near || !ref.current) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); setNear(true); } }, { rootMargin: '160px' });
    io.observe(ref.current); return () => io.disconnect();
  }, [ref, at, near]);
  useEffect(() => { if (!at || !near) return; let on = true; cut(`${kind}/${id}`, at).then((u) => { if (on) setSrc(u); }, () => { if (on) setFailed(true); }); return () => { on = false; }; }, [at, near, kind, id]);
  // A moment after it came into sight: tiles that fly past while scrolling stay as they are.
  useEffect(() => {
    if (!wall || !roll || !ref.current) { setSight(false); return; } let h = 0;
    const io = new IntersectionObserver((es) => { clearTimeout(h); const e = es.at(-1)!; if (e.intersectionRatio < 0.5) setSight(false); else h = window.setTimeout(() => setSight(true), 280); }, { threshold: [0, 0.5] });
    io.observe(ref.current); return () => { clearTimeout(h); io.disconnect(); };
  }, [ref, wall, roll]);
  useEffect(() => { if (!move || !roll || quiet()) { setFilm(''); return; } let on = true; cut(`loop/${kind}/${id}`, [roll[0], roll[1], roll[2]]).then((u) => { if (on) setFilm(u); }, () => {}); return () => { on = false; }; }, [move, roll, kind, id]);
  return { ready: !!all, has: !!at && !failed, src: failed ? '' : src, film, roll, bad: () => setFailed(true) };
};
