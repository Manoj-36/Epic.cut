// A sideways swipe over a wall of pictures goes to the tab beside it. The pictures follow the finger, so it is clear at
// once that something lies there; up and down stay the browser's own scrolling.
import { type RefObject, useEffect, useRef } from 'react';
import { tick } from './phone.ts';
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** `to(1)`: the next tab, `to(-1)`: the one before. `has` says whether there is one. The element needs `touch-action: pan-y`. */
export const useSwipe = (box: RefObject<HTMLElement | null>, has: (way: 1 | -1) => boolean, to: (way: 1 | -1) => void) => {
  const me = useRef({ has, to }); me.current = { has, to };
  useEffect(() => {
    const e = box.current; if (!e) return; let id = -1, x0 = 0, y0 = 0, t0 = 0, dx = 0, on = false, late = 0;
    const put = (x: number, ms: number, o = 1) => { e.style.transition = ms ? `transform ${ms}ms cubic-bezier(.2,.8,.2,1), opacity ${ms}ms` : 'none'; e.style.transform = x ? `translateX(${x}px)` : ''; e.style.opacity = o === 1 ? '' : `${o}`; };
    const down = (v: PointerEvent) => { if (v.pointerType === 'mouse' || (id !== -1 && v.isPrimary === false)) return; id = v.pointerId; x0 = v.clientX; y0 = v.clientY; t0 = v.timeStamp; dx = 0; on = false; };
    const move = (v: PointerEvent) => {
      if (v.pointerId !== id) return; dx = v.clientX - x0; const dy = v.clientY - y0;
      if (!on) { if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { id = -1; return; } if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2) return; on = true; try { e.setPointerCapture(id); } catch { /* the finger has gone */ } }
      const way = dx < 0 ? 1 : -1; put(me.current.has(way) ? dx * 0.85 : dx * 0.2, 0);
    };
    const up = (v: PointerEvent) => {
      if (v.pointerId !== id) return; id = -1; if (!on) return; on = false; late = performance.now(); const way = dx < 0 ? 1 : -1, quick = Math.abs(dx) / Math.max(1, v.timeStamp - t0) > 0.35 && Math.abs(dx) > 24;
      if (v.type === 'pointercancel' || !me.current.has(way) || (Math.abs(dx) < e.clientWidth * 0.22 && !quick)) { put(0, 180); return; }
      tick(); me.current.to(way); if (still()) { put(0, 0); return; } put(way * e.clientWidth * 0.35, 0, 0); requestAnimationFrame(() => requestAnimationFrame(() => put(0, 220)));
    };
    const click = (v: MouseEvent) => { if (performance.now() - late < 350) { v.preventDefault(); v.stopPropagation(); } }; // the end of a swipe is not a tap
    e.addEventListener('pointerdown', down); e.addEventListener('pointermove', move); e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up); e.addEventListener('click', click, true);
    return () => { e.removeEventListener('pointerdown', down); e.removeEventListener('pointermove', move); e.removeEventListener('pointerup', up); e.removeEventListener('pointercancel', up); e.removeEventListener('click', click, true); };
  }, []);
};
