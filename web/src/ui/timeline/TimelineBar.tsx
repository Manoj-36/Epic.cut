// Desktop toolbar over the timeline.
import { type CSSProperties } from 'react';
import { Menu } from '../home/Menu.tsx';
import { Btn } from '../kit.tsx';
import { act, get, player, set, useStore } from '../store.ts';
import { flipProject } from '../edit/switches.ts';
import { toggleMarker } from './actions.ts';
import { setLayers, useLayers, wanted } from './layers.ts';
import { Icon } from '../icons.tsx';
import { clipMenu } from './Timeline.tsx';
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

export const TimelineBar = () => {
  const any = useStore((s) => s.sel.length > 0), open = useLayers(), typing = useStore((s) => s.sheet === 'type');
  // Everything else a clip can do stands in its menu: a right click on it, or this button.
  const more = () => { const r = document.querySelector('.tbar [title^="More for this clip"]')!.getBoundingClientRect(), id = get().sel.at(-1); if (id) clipMenu.open?.({ x: r.left, y: r.bottom + 6, id, marker: null, t: player.time }); };
  return (
    <div className="tbar" role="toolbar" aria-label="Edit">
      <button type="button" className="under-btn" aria-expanded={open} onClick={() => setLayers(!wanted())}><Icon n="rows" s={18} />{open ? 'Fold layers' : 'Layers'}</button>
      <i />
      <Btn small icon="split" title="Split at the playhead (S)" onClick={act.split}>Split</Btn>
      <Btn small icon="trimL" title="Delete left of the playhead (Q)" onClick={() => act.trimToHead('l')} />
      <Btn small icon="trimR" title="Delete right of the playhead (W)" onClick={() => act.trimToHead('r')} />
      <Btn small icon="duplicate" title="Duplicate (Ctrl D)" disabled={!any} onClick={act.duplicate} />
      <Btn small icon="trash" title="Delete (Del)" disabled={!any} onClick={act.remove} />
      <Btn small icon="more" title="More for this clip (right click)" disabled={!any} onClick={more} />
      <span className="grow" />
      <Btn small icon="search" title="Search tools, effects and sounds" onClick={() => set({ sheet: 'find' })} />
      <Btn small icon="captions" title="Transcript: cut the video by its words" onClick={() => set({ sheet: 'transcript' })} />
      <Btn small icon="cover" title="Cover" onClick={() => set({ sheet: 'cover' })} />
      <Btn small icon="typed" title="Type an edit (Ctrl K)" on={typing} onClick={() => set({ sheet: typing ? null : 'type' })}>Type an edit</Btn>
      <i />
      <ZoomBar />
      <Ways />
    </div>
  );
};
