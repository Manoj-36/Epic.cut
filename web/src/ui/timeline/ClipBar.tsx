// What the chosen clip can be given, side by side over the timeline of a computer: first the quick cuts and copies as signs, then the tools
// whose settings open on the right. With nothing chosen they work on the clip under the playhead. Effects and filters are not here: they
// have their one place in the library on the left.
import { useLayoutEffect, useRef, useState } from 'react';
import type { Clip } from '../../core/model.ts';
import { findClip } from '../../core/model.ts';
import { groupOf } from '../../core/groups.ts';
import { Icon } from '../icons.tsx';
import { showing, tabsFor } from '../panels/Inspector.tsx';
import { act, askLook, copy, copyLook, get, primary, select, set, splitScenes, toast, useStore } from '../store.ts';
import { seekInto, soundOf, underHead } from './actions.ts';

interface One { id: string; icon: string; name: string; tip?: string; run: () => void; off?: boolean; on?: boolean; bad?: boolean }
/** What is reached for most stands first. */
const ORDER = ['text', 'basic', 'effect', 'filter', 'speed', 'track', 'cutout', 'anim', 'say', 'audio', 'adjust', 'mask', 'chroma', 'retouch', 'quality', 'relight', 'kf', 'layer'];
const FX = new Set(['effect', 'filter']), SHORT: Record<string, string> = { quality: 'Quality' };
/** The clip a button works on: the chosen one, else the one under the playhead, which is chosen then. */
const aim = (): Clip | null => { const c = primary() ?? underHead(); if (!c) { toast('Add a clip first.'); return null; } if (!get().sel.length) select(c.id); return c; };
const on = (f: () => void) => () => { if (aim()) f(); };

/** The quick ones, in the order of their work: cut, take away, copy, change. What a clip of this kind cannot do is left out. */
const quick = (c: Clip | null, looks: number, sel: string[]): One[] => {
  const video = !c || c.kind === 'video', moves = video && !c?.still, pic = video || c?.kind === 'image', none = !c, main = !c || findClip(get().project, c.id)?.track.kind === 'main';
  const l: (One | false)[] = [
    { id: 'split', icon: 'split', name: 'Split', tip: 'Split at the playhead (S)', run: act.split },
    { id: 'trimL', icon: 'trimL', name: 'Delete left of the playhead', tip: 'Delete left of the playhead (Q)', run: () => act.trimToHead('l') },
    { id: 'trimR', icon: 'trimR', name: 'Delete right of the playhead', tip: 'Delete right of the playhead (W)', run: () => act.trimToHead('r') },
    { id: 'del', icon: 'trash', name: 'Delete', tip: 'Delete (Del)', run: on(act.remove), off: none },
    { id: 'dup', icon: 'duplicate', name: 'Duplicate', tip: 'Duplicate (Ctrl D)', run: on(act.duplicate), off: none },
    { id: 'copy', icon: 'clipboard', name: 'Copy', tip: 'Copy (Ctrl C)', run: on(copy), off: none },
    video && { id: 'freeze', icon: 'freeze', name: 'Freeze this frame', run: on(act.freeze), off: none },
    moves && { id: 'reverse', icon: 'reverse', name: c?.reverse ? 'Play forwards' : 'Reverse', run: on(act.reverse), off: none, on: !!c?.reverse },
    moves && { id: 'scenes', icon: 'wand', name: 'Split at scene changes', run: on(() => void splitScenes()), off: none },
    video && (none || (soundOf(c) && !c.muted)) && { id: 'detach', icon: 'detach', name: 'Detach sound', run: on(act.detach), off: none },
    pic && { id: 'over', icon: 'overlay', name: main ? 'Move to an overlay' : 'Move to main track', run: on(act.toOverlay), off: none },
    !main && c?.kind !== 'audio' && { id: 'up', icon: 'raise', name: 'Layer up', run: on(() => act.restack('up')) },
    !main && c?.kind !== 'audio' && { id: 'down', icon: 'down', name: 'Layer down', run: on(() => act.restack('down')) },
    sel.length > 1 && !groupOf(get().project, sel) && { id: 'group', icon: 'group', name: 'Group', tip: 'Group (Ctrl G)', run: act.group },
    !!c?.group && { id: 'ungroup', icon: 'ungroup', name: 'Ungroup', tip: 'Ungroup (Ctrl Shift G)', run: act.ungroup },
    { id: 'look', icon: 'brush', name: 'Copy look', tip: 'Copy look (Ctrl Alt C)', run: on(copyLook), off: none },
    looks > 0 && { id: 'paste', icon: 'lookOn', name: 'Paste look', tip: 'Paste look (Ctrl Alt V)', run: on(askLook), off: none },
    { id: 'off', icon: c?.off ? 'eye' : 'eyeOff', name: c?.off ? 'Switch on' : 'Switch off', tip: `${c?.off ? 'Switch on' : 'Switch off'} (V)`, run: on(act.toggleOff), off: none, on: !!c?.off },
  ];
  return l.filter((x): x is One => !!x);
};
/** The tools with settings of their own. */
const tools = (c: Clip | null, open: string): One[] => tabsFor(c ?? 'video').filter((t) => !FX.has(t.id) || (c?.kind === 'fx' && !!c[t.id as 'effect' | 'filter'])).sort((x, y) => ORDER.indexOf(x.id) - ORDER.indexOf(y.id))
  .map((t) => ({ id: t.id, icon: t.icon, name: t.name, on: c ? open === t.id : t.id === 'layer' && get().inspect === 'layer', run: t.id === 'layer' ? () => set({ inspect: 'layer', mode: 'none' }) : on(() => { const q = primary()!; if (q.kind !== 'audio' && t.id !== 'audio') seekInto(q); set({ inspect: t.id, mode: 'none' }); }) }));

/** `names`: each tool has its name under its sign. What finds no room is reached by scrolling sideways, with an arrow at that end. */
export const ClipBar = ({ names }: { names: boolean }) => {
  // Only what the buttons depend on, as one string: dragging a clip edits it every frame and must not draw this again.
  useStore((s) => { const f = findClip(s.project, s.sel.at(-1)), c = f?.clip; return c ? `${c.id}${c.kind}${f!.track.kind}${+c.still}${+c.reverse}${+c.muted}${+!!c.off}${c.group ?? ''}${c.effect}|${c.filter}|${c.assetId}` : `${s.project.tracks.some((t) => t.clips.length)}`; });
  const looks = useStore((s) => s.looks), sel = useStore((s) => s.sel), want = useStore((s) => s.inspect), row = useRef<HTMLDivElement>(null), [ends, setEnds] = useState(0);
  const c = primary(), some = useStore((s) => s.project.tracks.some((t) => t.clips.length)), a = quick(c ?? null, looks, sel).map((x) => (c || !some ? x : { ...x, off: false })), b = tools(c, showing(c, want)), key = [...a, ...b].map((x) => x.id).join();
  const look = () => { const r = row.current; if (r) setEnds((r.scrollLeft > 4 ? 1 : 0) | (r.scrollLeft + r.clientWidth < r.scrollWidth - 4 ? 2 : 0)); };
  useLayoutEffect(() => { look(); const o = new ResizeObserver(look); o.observe(row.current!); return () => o.disconnect(); }, [key, names]);
  const go = (d: number) => row.current?.scrollBy({ left: d * row.current.clientWidth * 0.7, behavior: 'smooth' });
  const one = (x: One, named: boolean) => <button type="button" key={x.id} data-tool={x.id} className={`cbar-b${named ? ' named' : ''}${x.on ? ' on' : ''}`} title={x.tip ?? x.name} aria-label={x.tip ?? x.name} aria-pressed={x.on === undefined ? undefined : x.on} disabled={x.off || (!some && x.id !== 'split')} onClick={x.run}><Icon n={x.icon} s={named ? 18 : 17} />{named && <span>{SHORT[x.id] ?? x.name}</span>}</button>;
  return (
    <div className={`cbar${ends & 1 ? ' l' : ''}${ends & 2 ? ' r' : ''}`}>
      {!!(ends & 1) && <button type="button" className="cbar-go" aria-label="Tools before" onClick={() => go(-1)}><Icon n="back" s={16} /></button>}
      <div className="cbar-row" ref={row} onScroll={look} onWheel={(e) => { if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY; }}>
        {a.map((x) => one(x, false))}<i />{b.map((x) => one(x, names))}
      </div>
      {!!(ends & 2) && <button type="button" className="cbar-go end" aria-label="More tools" onClick={() => go(1)}><Icon n="next" s={16} /></button>}
    </div>
  );
};
