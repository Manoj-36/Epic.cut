// Desktop toolbar over the timeline.
import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react';
import { Menu } from '../home/Menu.tsx';
import { Btn } from '../kit.tsx';
import { get, set, useStore } from '../store.ts';
import { flipProject } from '../edit/switches.ts';
import { toggleMarker } from './actions.ts';
import { setLayers, useLayers, wanted } from './layers.ts';
import { Icon } from '../icons.tsx';
import { ClipBar } from './ClipBar.tsx';
import { live } from './view.ts';
import './timeline.css';

const LO = Math.log(4), HI = Math.log(600);
const ZoomBar = () => {
  const zoom = useStore((s) => s.zoom), at = Math.min(1, Math.max(0, (Math.log(zoom) - LO) / (HI - LO)));
  const to = (z: number) => (live.view ? live.view.setZoom(z) : set({ zoom: z }));
  return (
    <div className="tbar-zoom">
      <Btn small icon="zoomOut" title="Zoom out (minus key)" onClick={() => to(get().zoom / 1.4)} />
      <input type="range" aria-label="Timeline zoom" min={0} max={1} step={0.002} value={at} style={{ '--a': '0%', '--b': `${at * 100}%` } as CSSProperties} onChange={(e) => to(Math.exp(LO + +e.target.value * (HI - LO)))} />
      <Btn small icon="zoomIn" title="Zoom in (equals key)" onClick={() => to(get().zoom * 1.4)} />
      <Btn small icon="fit" title="Fit the whole project (Shift Z)" onClick={() => live.view?.fit()} />
    </div>
  );
};

/** How the timeline behaves, in one place. */
const Ways = () => {
  const snap = useStore((s) => s.snap), linked = useStore((s) => s.project.linked), gaps = useStore((s) => s.project.gaps);
  return <Menu label="How the timeline works" side="end" className="tbar-ways" items={[
    { name: 'Snap to cuts and beats', icon: 'magnet', on: snap, hint: snap ? 'On' : 'Off', run: () => set({ snap: !snap }) },
    { name: 'Texts and sounds follow their clip', icon: 'link', on: linked, hint: linked ? 'On' : 'Off', run: () => flipProject('linked') },
    { name: 'Close gaps between clips', icon: 'pack', on: !gaps, hint: gaps ? 'Off' : 'On', run: () => flipProject('gaps') },
    { name: 'Marker at the playhead', icon: 'marker', hint: 'M', run: toggleMarker },
    { name: 'Keyboard shortcuts', icon: 'keys', hint: '?', run: () => set({ sheet: 'keys' }) },
  ]}><Icon n="adjust" s={18} /></Menu>;
};

/** What the parts take, in points: a video's fourteen quick signs, its fourteen tools with their names and without, and what stands beside them, with the slider for the zoom and without it. Counted for a video whatever is chosen, so that the bar keeps its height. */
const QUICK = 14 * 32 + 15, NAMED = 800, PLAIN = 14 * 32, WIDE = 520, SLIM = 300;
export const TimelineBar = () => {
  const open = useLayers(), typing = useStore((s) => s.sheet === 'type'), box = useRef<HTMLDivElement>(null), [room, setRoom] = useState(2000);
  useLayoutEffect(() => { const fit = () => { if (box.current?.clientWidth) setRoom(box.current.clientWidth); }; fit(); const o = new ResizeObserver(fit); o.observe(box.current!); return () => o.disconnect(); }, []);
  // Names while there is room, else signs alone: never a menu that hides them.
  const names = room >= QUICK + NAMED + SLIM, slim = room < QUICK + (names ? NAMED : PLAIN) + WIDE;
  return (
    <div className={`tbar${names ? ' names' : ''}${slim ? ' slim' : ''}`} role="toolbar" aria-label="Edit" ref={box}>
      <button type="button" className="under-btn" aria-expanded={open} title={open ? 'Fold layers' : 'Layers'} aria-label={open ? 'Fold layers' : 'Layers'} onClick={() => setLayers(!wanted())}><Icon n="rows" s={18} />{!slim && (open ? 'Fold layers' : 'Layers')}</button>
      <i />
      <ClipBar names={names} />
      <i />
      <Btn small icon="captions" title="Transcript: cut the video by its words" onClick={() => set({ sheet: 'transcript' })} />
      <Btn small icon="cover" title="Cover" onClick={() => set({ sheet: 'cover' })} />
      <Btn small icon="typed" title="Type an edit (Ctrl K)" on={typing} onClick={() => set({ sheet: typing ? null : 'type' })} />
      <ZoomBar />
      <Ways />
    </div>
  );
};
