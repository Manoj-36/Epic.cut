// Desktop toolbar over the timeline.
import { type CSSProperties } from 'react';
import { findClip } from '../../core/model.ts';
import { Btn } from '../kit.tsx';
import { act, get, set, useStore } from '../store.ts';
import { soundOf, toggleMarker } from './actions.ts';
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

export const TimelineBar = () => {
  // Only what the buttons depend on, as one string, so drags do not redraw the bar.
  const [any, kind, sound] = useStore((s) => { const c = findClip(s.project, s.sel.at(-1))?.clip; return `${s.sel.length ? 1 : 0}|${c?.kind ?? ''}|${c && c.kind === 'video' && soundOf(c) && !c.muted ? 1 : 0}`; }).split('|');
  const snap = useStore((s) => s.snap), video = kind === 'video';
  return (
    <div className="tbar" role="toolbar" aria-label="Edit">
      <Btn small icon="split" title="Split at the playhead (S)" onClick={act.split} />
      <Btn small icon="trimL" title="Delete left of the playhead (Q)" onClick={() => act.trimToHead('l')} />
      <Btn small icon="trimR" title="Delete right of the playhead (W)" onClick={() => act.trimToHead('r')} />
      <Btn small icon="trash" title="Delete (Del)" disabled={any === '0'} onClick={act.remove} />
      <i />
      <Btn small icon="duplicate" title="Duplicate (Ctrl D)" disabled={any === '0'} onClick={act.duplicate} />
      <Btn small icon="freeze" title="Freeze the frame under the playhead" disabled={any === '1' && !video} onClick={act.freeze} />
      <Btn small icon="reverse" title="Reverse" disabled={!video} onClick={act.reverse} />
      <Btn small icon="detach" title="Detach sound from the video" disabled={sound === '0'} onClick={act.detach} />
      <Btn small icon="key" title="Marker at the playhead (M)" onClick={toggleMarker} />
      <span className="grow" />
      <Btn small icon="magnet" title={`Snapping is ${snap ? 'on' : 'off'} (N)`} on={snap} onClick={() => set({ snap: !snap })} />
      <i />
      <ZoomBar />
    </div>
  );
};
