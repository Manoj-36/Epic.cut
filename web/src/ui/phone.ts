import { useSyncExternalStore } from 'react';
const q = typeof matchMedia === 'function' ? matchMedia('(max-width: 860px), (max-height: 520px) and (pointer: coarse)') : null;
/** True for the phone layout. */
export const isPhone = () => !!q?.matches;
export const usePhone = () => useSyncExternalStore((f) => { q?.addEventListener('change', f); return () => q?.removeEventListener('change', f); }, isPhone);
const l = typeof matchMedia === 'function' ? matchMedia('(max-height: 520px) and (orientation: landscape)') : null;
/** True while a phone lies on its side. */
export const useSideways = () => useSyncExternalStore((f) => { l?.addEventListener('change', f); return () => l?.removeEventListener('change', f); }, () => !!l?.matches);
/** A tiny tick on phones that support it, for snaps and toggles. */
export const tick = () => { try { navigator.vibrate?.(8); } catch { /* not allowed */ } };
