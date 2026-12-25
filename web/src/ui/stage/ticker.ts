import { useEffect } from 'react';
import { headTime, slow } from '../timeline/clock.ts';
import { player, subscribe } from '../store.ts';

/** Calls `f` with the playhead time every frame while playing and on every change otherwise, without React. */
export const useHead = (f: (t: number) => void, deps: unknown[] = []) => useEffect(() => {
  let raf = 0, odd = false;
  const run = () => { raf = 0; if (!(player.playing && slow() && (odd = !odd))) f(headTime()); if (player.playing) raf = requestAnimationFrame(run); };
  const wake = () => { if (!raf) raf = requestAnimationFrame(run); };
  const a = player.subscribe(wake), b = subscribe(wake); wake();
  return () => { a(); b(); cancelAnimationFrame(raf); };
}, deps); // eslint-disable-line
export const clock = (t: number, fps: number) => { t = Math.max(0, t); const f = Math.floor(t * fps + 1e-4), s = Math.floor(f / fps), p = (n: number) => String(n).padStart(2, '0'); return `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${p(Math.floor(s / 60) % 60)}:${p(s % 60)}.${p(f - s * fps)}`; };
export const short = (t: number) => { const s = Math.round(t), p = (n: number) => String(n).padStart(2, '0'); return `${s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${p(s % 60)}`; };
