// Play, time, keyframes, project shape. The time is written straight into the page, so playing never redraws React.
import { useEffect, useRef, useState } from 'react';
import { clipEnd, findClip, projectDuration, RATIOS } from '../../core/model.ts';
import { Btn } from '../kit.tsx';
import { Icon } from '../icons.tsx';
import { usePhone } from '../phone.ts';
import { canStep, get, player, primary, redo, set, undo, usePlaying, useStore } from '../store.ts';
import { canKey, jump, jumpKey, keyAt, toggleKey } from '../timeline/actions.ts';
import { layersOpen, setLayers, useLayers } from '../timeline/layers.ts';
import { useKeySel } from '../keysel.ts';
import { CanvasPanel } from './CanvasSheet.tsx';
import { ModeBar } from './ModeBar.tsx';
import { clock, short, useHead } from './ticker.ts';
import { openFull } from './ui.ts';
import './stage.css';

export const Time = ({ phone }: { phone: boolean }) => {
  const a = useRef<HTMLSpanElement>(null), dur = useStore((s) => projectDuration(s.project)), fps = useStore((s) => s.project.fps);
  useHead((t) => { const s = phone ? short(Math.floor(t + 1e-3)) : clock(t, fps); if (a.current && a.current.textContent !== s) a.current.textContent = s; }, [fps, phone]);
  return <span className={`tp-time${dur >= 600 ? ' long' : ''}`}><span ref={a} style={{ width: `${phone ? short(dur).length - 0.35 : dur >= 3600 ? 9 : 7.2}ch` }}>{phone ? '0:00' : '00:00.00'}</span><small>{phone ? short(dur) : clock(dur, fps)}</small></span>;
};

/** Adds or removes a keyframe at the playhead; filled when one is there. */
const Keys = ({ phone }: { phone: boolean }) => {
  const { auto } = useKeySel();
  const was = useRef(''), [at, setAt] = useState(''); // off | none | some | here
  useHead((t) => { const c = primary(), n = !c || !canKey(c) || t < c.start - 0.01 || t > clipEnd(c) + 0.01 ? 'off' : keyAt(c, t) !== undefined ? 'here' : Object.keys(c.kf).length ? 'some' : 'none'; const o = was.current; if (n !== o && !(player.playing && o)) setAt((was.current = n)); });
  const keyed = useStore((s) => { const c = findClip(s.project, s.sel.at(-1))?.clip; return !!c && Object.keys(c.kf).length > 0; });
  return (
    <span className="tp-keys">
      {!phone && keyed && <Btn icon="back" title="Previous keyframe" onClick={() => jumpKey(-1)} />}
      <button type="button" className={`btn plain square${at === 'here' ? ' here' : ''}${auto ? ' auto' : ''}`} disabled={at === 'off' || !at} title={at === 'here' ? 'Remove this keyframe' : 'Add a keyframe'} aria-label={at === 'here' ? 'Remove this keyframe' : 'Add a keyframe'} onClick={toggleKey}><Icon n={at === 'here' ? 'key' : 'keyAdd'} s={20} /></button>
      {!phone && keyed && <Btn icon="next" title="Next keyframe" onClick={() => jumpKey(1)} />}
    </span>
  );
};

const Shape = () => {
  const [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null);
  const name = useStore((s) => RATIOS.find((r) => r.w === s.project.width && r.h === s.project.height)?.id ?? 'Original');
  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) { e.stopPropagation(); setOpen(false); } };
    addEventListener('pointerdown', off, true); addEventListener('keydown', off as EventListener, true);
    return () => { removeEventListener('pointerdown', off, true); removeEventListener('keydown', off as EventListener, true); };
  }, [open]);
  return <div className="tp-shape" ref={ref}><button type="button" className="btn ghost" aria-expanded={open} title={`Shape and background, ${name}`} onClick={() => setOpen(!open)}><Icon n="ratio" s={18} /><span>{name}</span></button>{open && <div className="tp-pop" role="dialog" aria-label="Aspect ratio and background"><CanvasPanel back /></div>}</div>;
};

/** Says so when the device could not keep up and the preview was made smaller. The export is not affected. */
const Quality = () => {
  const was = useRef(100), [n, setN] = useState(100);
  useHead(() => { const r = player.playing && player.stats ? Math.round(player.stats.scale * 100) : 100, q = r >= 99 ? 100 : r; if (q !== was.current) setN((was.current = q)); });
  return n < 100 ? <span className="tp-note" title="Playing at a smaller size to stay smooth. Exports are always full quality.">Preview {n}%</span> : null;
};

/** On a phone a keyframe can be set while something is chosen that can move. */
const PhoneKeys = () => { const keys = useStore((s) => canKey(findClip(s.project, s.sel.at(-1))?.clip ?? null)), mode = useStore((s) => s.mode); return keys && mode === 'none' ? <Keys phone /> : null; };

/** On a phone: unfolds the thin lines of text, effects and sound into rows, and folds them again. */
const Layers = () => {
  const open = useLayers(), some = useStore((s) => s.project.tracks.some((t) => t.kind !== 'main' && t.clips.length));
  return some ? <Btn icon="rows" title={open ? 'Fold layers' : 'Layers'} on={open} onClick={() => { setLayers(!open); if (open && layersOpen()) set({ sel: [], adding: false }); /* a chosen layer holds them open */ }} /> : null;
};

export const Transport = () => {
  const phone = usePhone(), playing = usePlaying(), [loop, setLoop] = useState(player.loop), mode = useStore((s) => s.mode), can = useStore(canStep);
  const empty = useStore((s) => projectDuration(s.project) === 0);
  const play = <button type="button" className="tp-play" disabled={empty} aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause (Space)' : 'Play (Space)'} onClick={() => player.toggle()}><Icon n={playing ? 'pause' : 'play'} s={phone ? 26 : 22} /></button>;
  if (phone) return (
    <div className="transport"><div className="tp-side"><Btn icon="undo" title="Undo" disabled={!(can & 1)} onClick={undo} /><Btn icon="redo" title="Redo" disabled={!(can & 2)} onClick={redo} /><PhoneKeys /></div>{play}<div className="tp-side end"><Quality /><Time phone /><Btn icon="full" title="Full-screen preview" disabled={empty} onClick={() => openFull(true)} /><Layers /></div></div>
  );
  if (mode !== 'none') return <div className={`transport mode${mode === 'detail' || mode === 'match' || mode === 'crop' ? ' fr' : ''}`}><ModeBar /></div>;
  return (
    <div className="transport">
      <div className="tp-side"><Time phone={false} /><Quality /></div>
      <div className="tp-mid"><Btn icon="back" title="Previous cut (Up)" onClick={() => jump(-1)} />{play}<Btn icon="next" title="Next cut (Down)" onClick={() => jump(1)} /></div>
      <div className="tp-side end"><Keys phone={false} /><Btn icon="loop" title={loop ? 'Loop is on' : 'Loop is off'} on={loop} onClick={() => { player.loop = !loop; setLoop(!loop); }} /><Shape /><Btn icon="full" title="Full-screen preview" disabled={empty} onClick={() => openFull(true)} /></div>
    </div>
  );
};
export { get };
