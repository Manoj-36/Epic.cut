// A button to hold: the picture shows without the filter, effect or colour work until it is let go. Nothing is changed.
import { useEffect, useRef } from 'react';
import { type Clip, type Project, ZERO_ADJUST } from '../../../core/model.ts';
import { Icon } from '../../icons.tsx';
import { previewAs, settle, showPreview } from '../../store.ts';

export type Part = 'filter' | 'effect' | 'colour';
const without: Record<Part, (c: Clip) => Clip> = { filter: (c) => ({ ...c, filter: '' }), effect: (c) => ({ ...c, effect: '' }), colour: (c) => ({ ...c, adjust: { ...ZERO_ADJUST }, auto: undefined, grade: undefined }) };

export const Compare = ({ id, part }: { id: string; part: Part }) => {
  const mine = useRef<((p: Project) => Project) | null>(null);
  const show = (on: boolean) => {
    if (on === !!mine.current) return;
    if (on) {
      if (previewAs.f) return; // something else is being tried out
      settle(); previewAs.f = mine.current = (p) => ({ ...p, tracks: p.tracks.map((t) => (t.clips.some((c) => c.id === id) ? { ...t, clips: t.clips.map((c) => (c.id === id ? without[part](c) : c)) } : t)) });
    } else { if (previewAs.f === mine.current) previewAs.f = null; mine.current = null; }
    showPreview();
  };
  const off = useRef(show); off.current = show;
  useEffect(() => { const up = () => off.current(false); addEventListener('blur', up); return () => { removeEventListener('blur', up); up(); }; }, [id, part]);
  return (
    <button type="button" className="btn plain fx-compare" aria-label="Hold to compare with the picture before" title="Hold to compare" onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); show(true); }} onPointerUp={() => show(false)} onPointerCancel={() => show(false)} onLostPointerCapture={() => show(false)}
      onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); show(true); } }} onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.stopPropagation(); show(false); } }} onBlur={() => show(false)}><Icon n="flipH" s={20} /><span>Compare</span></button>
  );
};
