// The lines between the desktop panes. Drag one, or focus it and use the arrow keys; a double click puts it back.
// Sizes live in CSS variables on the frame and are kept for the next visit.
import { type PointerEvent, type RefObject, useLayoutEffect, useRef } from 'react';

type Pane = 'lib' | 'insp' | 'time';
const KEY = 'epic.panes', AREA: Record<Pane, string> = { lib: 'v1', insp: 'v2', time: 'hz' };
const read = (): Partial<Record<Pane, number>> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };
let sizes = read();
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(sizes)); } catch { /* blocked: they last until the page closes */ } };
/** The picture always keeps enough room, whatever the window's size. */
const limits = (el: HTMLElement, p: Pane): [number, number] => (p === 'time' ? [180, el.clientHeight - 330] : [200, Math.min(620, el.clientWidth - 72 - 340 - (el.querySelector(p === 'lib' ? '.insp' : '.lib') as HTMLElement).offsetWidth)]);
const put = (el: HTMLElement, p: Pane, px?: number) => {
  if (px === undefined) { delete sizes[p]; el.style.removeProperty(`--${p}`); return; }
  const [a, b] = limits(el, p); sizes[p] = Math.round(Math.max(a, Math.min(Math.max(a, b), px))); el.style.setProperty(`--${p}`, `${sizes[p]}px`);
};

export const usePanes = (box: RefObject<HTMLDivElement | null>) => useLayoutEffect(() => {
  const fit = () => { const want = { ...sizes }; for (const p of ['lib', 'insp', 'time'] as const) if (want[p] !== undefined) put(box.current!, p, want[p]); sizes = want; };
  fit(); addEventListener('resize', fit); return () => removeEventListener('resize', fit);
}, [box]);

export const Grip = ({ box, pane, label }: { box: RefObject<HTMLDivElement | null>; pane: Pane; label: string }) => {
  const from = useRef<{ at: number; size: number } | null>(null), high = pane === 'time', way = pane === 'lib' ? 1 : -1;
  const now = () => { const e = box.current!.querySelector(`.${pane}`) as HTMLElement; return high ? e.offsetHeight : e.offsetWidth; };
  const end = (e: PointerEvent<HTMLDivElement>) => { if (!from.current) return; from.current = null; e.currentTarget.classList.remove('held'); keep(); };
  return (
    <div className={`grip ${high ? 'h' : 'v'}`} style={{ gridArea: AREA[pane] }} role="separator" aria-orientation={high ? 'horizontal' : 'vertical'} aria-label={label} title="Drag to resize, double-click to reset" tabIndex={0}
      onPointerDown={(e) => { from.current = { at: high ? e.clientY : e.clientX, size: now() }; e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.classList.add('held'); }}
      onPointerMove={(e) => { const f = from.current; if (f) put(box.current!, pane, f.size + ((high ? e.clientY : e.clientX) - f.at) * way); }}
      onPointerUp={end} onPointerCancel={end} onDoubleClick={() => { put(box.current!, pane); keep(); }}
      onKeyDown={(e) => { const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (!d || /Up|Down/.test(e.key) !== high) return; e.preventDefault(); e.stopPropagation(); put(box.current!, pane, now() + d * way * 16); keep(); }} />
  );
};
