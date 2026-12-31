// The React side of the timeline: the elements the canvas is drawn into, track headers, and the menu.
import { useEffect, useRef, useState } from 'react';
import { findClip } from '../../core/model.ts';
import { Icon } from '../icons.tsx';
import { usePhone } from '../phone.ts';
import { groupOf } from '../../core/groups.ts';
import { act, addAssets, askLook, copiedLook, copy, copyLook, edit, get, importFiles, paste, player, select, set, splitScenes, toast, useStore } from '../store.ts';
import { addMedia, jump, openTab, soundOf, toggleKey, toggleMarker } from './actions.ts';
import { flipSound } from './Dock.tsx';
import { keySel, setKeySel } from '../keysel.ts';
import { rowsOf } from './layout.ts';
import { clipName, secs } from './paint.ts';
import { type MenuAt, TimelineView, live } from './view.ts';
import './timeline.css';

const KIND: Record<string, [string, string]> = { main: ['media', 'Main video'], overlay: ['overlay', 'Overlay'], text: ['text', 'Text'], fx: ['effects', 'Effects'], audio: ['audio', 'Sound'] };

const Heads = ({ box }: { box: React.RefObject<HTMLDivElement | null> }) => {
  // A string of what matters, so dragging a clip does not redraw this.
  const sig = useStore((s) => s.project.tracks.map((t) => `${t.id}:${+t.muted}${+t.hidden}${+t.locked}${t.clips.length ? 1 : 0}`).join());
  void sig;
  const rows = rowsOf(get().project, false);
  const flip = (id: string, k: 'muted' | 'hidden' | 'locked') => edit((p) => { const t = p.tracks.find((q) => q.id === id)!; t[k] = !t[k]; });
  return (
    <div className="tl-heads"><div ref={box}>{rows.map(({ id, kind, y, h, track: t }) => {
      const name = KIND[kind][1], b = (k: 'muted' | 'hidden' | 'locked', on: string, off: string, a: string, z: string) => <button type="button" className={t[k] ? 'on' : ''} aria-pressed={t[k]} aria-label={`${t[k] ? z : a} ${name.toLowerCase()} track`} title={t[k] ? z : a} onClick={() => flip(id, k)}><Icon n={t[k] ? on : off} s={16} /></button>;
      return <div key={id} className={`tl-headrow row-${kind}`} style={{ top: y, height: h }} title={name}><Icon n={KIND[kind][0]} s={17} /><span className="grow" />{(kind === 'main' || kind === 'overlay' || kind === 'audio') && b('muted', 'mute', 'volume', 'Mute', 'Unmute')}{kind !== 'audio' && b('hidden', 'eyeOff', 'eye', 'Hide', 'Show')}{b('locked', 'lock', 'lock', 'Lock', 'Unlock')}</div>;
    })}</div></div>
  );
};

/** Opens the menu of the chosen clip from a button. */
export const clipMenu: { open: ((at: MenuAt) => void) | null } = { open: null };

const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const Menu = ({ at, close }: { at: MenuAt; close: () => void }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!, r = el.getBoundingClientRect();
    el.style.left = `${Math.max(6, Math.min(at.x, innerWidth - r.width - 8))}px`; el.style.top = `${Math.max(6, Math.min(at.y, innerHeight - r.height - 8))}px`; el.style.visibility = 'visible';
    (el.querySelector('button:not(:disabled)') as HTMLElement | null)?.focus();
    const off = (e: PointerEvent) => { if (!el.contains(e.target as Node)) close(); };
    addEventListener('pointerdown', off, true); addEventListener('blur', close); addEventListener('resize', close);
    return () => { removeEventListener('pointerdown', off, true); removeEventListener('blur', close); removeEventListener('resize', close); };
  }, [at, close]);
  const f = findClip(get().project, at.id), c = f?.clip;
  type Item = [string, string, () => void, string?, boolean?] | null;
  const items: Item[] = c ? [
    ['Split', 'split', act.split, 'S'], ['Duplicate', 'duplicate', act.duplicate, 'Ctrl D'], ['Copy', 'copy', copy, 'Ctrl C'], null,
    ['Copy look', 'brush', copyLook, 'Ctrl Alt C'], ...(copiedLook() ? [['Paste look', 'lookOn', askLook, 'Ctrl Alt V']] as Item[] : []),
    ...(get().sel.length > 1 && !groupOf(get().project, get().sel) ? [['Group', 'group', act.group, 'Ctrl G']] as Item[] : []), ...(c.group ? [['Ungroup', 'ungroup', act.ungroup, 'Ctrl Shift G']] as Item[] : []),
    [c.off ? 'Switch on' : 'Switch off', c.off ? 'eye' : 'eyeOff', act.toggleOff, 'V'], null,
    ['Trim start to playhead', 'trimL', () => act.trimToHead('l'), 'Q'], ['Trim end to playhead', 'trimR', () => act.trimToHead('r'), 'W'], null,
    ...(c.kind === 'video' ? [['Freeze this frame', 'freeze', act.freeze], ...(c.still ? [] : [['Split at scene changes', 'wand', () => void splitScenes()]] as Item[]), [c.reverse ? 'Play forwards' : 'Reverse', 'reverse', act.reverse]] as Item[] : []),
    ...(c.kind === 'video' && soundOf(c) && !c.muted ? [['Detach sound', 'detach', act.detach]] as Item[] : []),
    ...(c.kind === 'video' || c.kind === 'image' ? [[f!.track.kind === 'main' ? 'Move to an overlay' : 'Move to main track', 'overlay', act.toOverlay]] as Item[] : []),
    ...(f!.track.kind !== 'main' && f!.track.kind !== 'audio' ? [['Layer up', 'raise', () => act.restack('up')], ['Layer down', 'down', () => act.restack('down')], ['All layers', 'rows', () => openTab('layer')]] as Item[] : []),
    null, ['Delete', 'trash', act.remove, 'Del', true],
  ] : [
    ['Paste', 'copy', () => { player.seek(at.t); paste(); }, 'Ctrl V'],
    at.marker !== null ? ['Remove marker', 'close', () => edit((p) => { p.markers.splice(at.marker!, 1); })] : ['Add a marker here', 'marker', () => edit((p) => { p.markers.push(at.t); p.markers.sort((a, b) => a - b); }), 'M'],
    ['Add media here', 'plus', () => { player.seek(at.t); addMedia(); }], null,
    ['Fit to window', 'fit', () => live.view?.fit(), 'Shift Z'],
  ];
  return (
    <div className="tl-menu" ref={ref} role="menu" onContextMenu={(e) => e.preventDefault()} onKeyDown={(e) => {
      const bs = [...ref.current!.querySelectorAll('button')], i = bs.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'Escape') close(); else if (e.key === 'ArrowDown') bs[(i + 1) % bs.length].focus(); else if (e.key === 'ArrowUp') bs[(i - 1 + bs.length) % bs.length].focus(); else if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Tab') return;
      e.stopPropagation(); if (e.key.startsWith('Arrow')) e.preventDefault();
    }}>{items.map((m, i) => m ? <button type="button" role="menuitem" key={m[0]} className={m[4] ? 'bad' : ''} onClick={() => { close(); m[2](); }}><Icon n={m[1]} s={17} /><span>{m[0]}</span>{m[3] && <kbd>{MAC ? m[3].replace('Ctrl ', '⌘').replace('Alt ', '⌥') : m[3]}</kbd>}</button> : <hr key={i} />)}</div>
  );
};

/** Tells a screen reader what is selected, since the clips themselves are only a drawing. */
const Said = () => <p className="tl-said" role="status">{useStore((s) => { const f = findClip(s.project, s.sel.at(-1)); return !f ? '' : s.sel.length > 1 ? `${s.sel.length} clips selected` : `${clipName(s.project, f.clip)}, ${KIND[f.track.kind][1]} clip ${f.index + 1} of ${f.track.clips.length}, ${secs(f.clip.dur)}`; })}</p>;

const useKeys = () => useEffect(() => {
  const f = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || e.metaKey || e.ctrlKey || e.altKey || get().view !== 'editor' || get().exportOpen || document.querySelector('.tl-menu')) return;
    const k = e.key.toLowerCase();
    const run = k === 'm' ? toggleMarker : k === 'k' ? (e.shiftKey ? () => { setKeySel({ auto: !keySel().auto }); toast(keySel().auto ? 'Every change now sets a key.' : 'Changes no longer set keys by themselves.'); } : toggleKey) : k === 'z' && e.shiftKey ? () => live.view?.fit() : k === 'arrowup' ? () => jump(-1) : k === 'arrowdown' ? () => jump(1) : k === ',' || k === '.' ? () => step(k === '.' ? 1 : -1) : null;
    if (run) { e.preventDefault(); run(); }
  };
  addEventListener('keydown', f);
  return () => removeEventListener('keydown', f);
}, []);
/** Selects the clip after or before the selected one. */
const step = (d: 1 | -1) => { const all = rowsOf(get().project, false).flatMap((r) => r.track.clips), i = all.findIndex((c) => c.id === get().sel.at(-1)), c = all[(i + d + all.length) % all.length]; if (c) { select(c.id); player.seek(c.start + 0.001); } };

export const Timeline = () => {
  const phone = usePhone(), host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), head = useRef<HTMLDivElement>(null), tip = useRef<HTMLDivElement>(null), side = useRef<HTMLCanvasElement>(null), heads = useRef<HTMLDivElement>(null), plus = useRef<HTMLButtonElement>(null), lead = useRef<HTMLDivElement>(null), quiet = useStore((s) => !!s.project.tracks.find((t) => t.kind === 'main')?.muted), add = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const [close] = useState(() => () => setMenu(null));
  useKeys();
  useEffect(() => {
    const v = new TimelineView({ host: host.current!, canvas: canvas.current!, head: head.current!, tip: tip.current!, side: side.current, heads: heads.current, plus: plus.current, add: add.current, lead: lead.current }, phone, { menu: setMenu, addMedia: () => addMedia() });
    v.onFiles = (fs, t, main) => { void importFiles(fs).then((as) => { if (as.length) addAssets(as, main ? undefined : as[0].kind === 'audio' ? 'audio' : 'overlay', t); }); };
    v.onAsset = (id, t, main) => { const a = get().project.assets.find((q) => q.id === id); if (a) addAssets([a], a.kind === 'audio' ? 'audio' : main ? 'main' : 'overlay', t); };
    live.view = v; clipMenu.open = setMenu;
    (window.epic as { timeline?: TimelineView }).timeline = v; // for tests
    return () => { live.view = null; clipMenu.open = null; v.close(); };
  }, [phone]);
  return (
    <div className={`timeline${phone ? ' fixed' : ''}`}>
      {!phone && <Heads box={heads} />}
      <div className="tl" ref={host} tabIndex={0} role="application" aria-label="Timeline. Comma and full stop choose a clip, up and down arrows jump between cuts, S splits.">
        <canvas ref={canvas} aria-hidden="true" />
        {phone && <canvas className="tl-side" ref={side} aria-hidden="true" />}
        <div className="tl-head" ref={head}></div>
        <div className="tl-tip" ref={tip} />
        <button type="button" className="tl-plus piece" ref={plus} aria-label="Add clips" title="Add clips" onPointerDown={(e) => e.stopPropagation()} onClick={() => addMedia()}><Icon n="plus" s={24} /></button>
        {phone && <div className="tl-lead" ref={lead} hidden><button type="button" data-soft aria-pressed={quiet} onClick={flipSound}><Icon n={quiet ? 'mute' : 'volume'} s={18} />{quiet ? 'Unmute' : 'Mute'}</button><button type="button" data-soft onClick={() => set({ sheet: 'cover' })}><Icon n="cover" s={18} />Cover</button></div>}
        {phone && <div className="tl-add" ref={add} hidden><button type="button" data-soft onClick={() => set({ sheet: 'audio', panel: 'audio' })}><Icon n="plus" s={14} />Add audio</button><button type="button" data-soft onClick={() => set({ sheet: 'text', panel: 'text', texts: false })}><Icon n="plus" s={14} />Add text</button></div>}
      </div>
      <Said />
      {menu && <Menu at={menu} close={close} />}
    </div>
  );
};
export { set };
