import { useSyncExternalStore } from 'react';
const q = typeof matchMedia === 'function' ? matchMedia('(max-width: 860px), (max-height: 520px) and (pointer: coarse)') : null;
/** True for the phone layout. */
export const isPhone = () => !!q?.matches;
export const usePhone = () => useSyncExternalStore((f) => { q?.addEventListener('change', f); return () => q?.removeEventListener('change', f); }, isPhone);
/** A tiny tick on phones that support it, for snaps and toggles. */
export const tick = () => { try { navigator.vibrate?.(8); } catch { /* not allowed */ } };
