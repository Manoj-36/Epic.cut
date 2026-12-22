// Small bits of screen state that belong to the stage alone, so they do not sit in the project store.
import { useSyncExternalStore } from 'react';

interface StageUi { full: boolean; ratio: number } // ratio: locked crop shape, 0 for free
let s: StageUi = { full: false, ratio: 0 };
const subs = new Set<() => void>();
export const stageUi = () => s;
export const setStageUi = (p: Partial<StageUi>) => { s = { ...s, ...p }; for (const f of subs) f(); };
export const useStageUi = <T,>(f: (s: StageUi) => T): T => useSyncExternalStore((g) => { subs.add(g); return () => { subs.delete(g); }; }, () => f(s));

/** Full-screen preview. Browsers that allow it also hide their own bars; an iPhone does not, so the page fills itself. */
export const openFull = (on: boolean) => {
  setStageUi({ full: on });
  const d = document as Document & { webkitFullscreenElement?: Element };
  try { if (on) void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}); else if (d.fullscreenElement) void document.exitFullscreen().catch(() => {}); } catch { /* the page still fills itself */ }
};
if (typeof document !== 'undefined') document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && s.full) setStageUi({ full: false }); });
