// The preview: the engine's canvas fitted to the project's shape, a soft glow behind it, and the handles on top.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { findClip } from '../../core/model.ts';
import { Icon } from '../icons.tsx';
import { isPhone } from '../phone.ts';
import { editClip, player, set, settle, useStore } from '../store.ts';
import { FullBar } from './FullBar.tsx';
import { useStageUi } from './ui.ts';
import { StageView } from './view.ts';
import { Marks } from '../track/Marks.tsx';
import './stage.css';

const CORNERS = ['tl', 'tr', 'br', 'bl'], EDGES = ['clt', 'ct', 'crt', 'cr', 'crb', 'cb', 'clb', 'cl'];

/** Typing on the desktop: a small field by the picture. Phones use the text sheet, where the keyboard has room. */
const Inline = ({ id, close }: { id: string; close: () => void }) => {
  const text = useStore((s) => findClip(s.project, id)?.clip.text?.text), ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); return settle; }, []);
  if (text === undefined) return null;
  return <div className="st-inline"><textarea ref={ref} rows={2} value={text} aria-label="Text" onChange={(e) => { const v = e.target.value; editClip(id, (c) => { c.text!.text = v; }, 'type'); }} onBlur={close} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) close(); }} /><button type="button" aria-label="Done" onPointerDown={(e) => { e.preventDefault(); close(); }}><Icon n="check" s={20} /></button></div>;
};

export const Stage = () => {
  const root = useRef<HTMLDivElement>(null), view = useRef<StageView | null>(null), full = useStageUi((s) => s.full);
  const [typing, setTyping] = useState<string | null>(null), blank = useStore((s) => !s.project.tracks.some((t) => t.clips.length));
  const [stop] = useState(() => () => setTyping(null));
  useEffect(() => {
    const h = root.current!, q = <T extends HTMLElement = HTMLElement>(s: string) => h.querySelector<T>(s)!, all = (s: string) => [...h.querySelectorAll<HTMLElement>(s)];
    q('.st-frame').prepend(player.canvas);
    const v = new StageView({ host: h, frame: q('.st-frame'), glow: q<HTMLCanvasElement>('.st-glow'), layer: q('.st-layer'), box: q('.st-box'), dots: CORNERS.map((c) => q(`.st-dot.d-${c}`)), rot: q('.st-rot'), gx: q('.st-gx'), gy: q('.st-gy'), tip: q('.st-tip'), mask: q('.st-mask'), maskDots: all('.st-mdot'), crop: q('.st-crop'), cropBox: q('.st-cropbox'), loupe: q('.st-loupe') },
      (id) => { if (isPhone()) set({ sheet: 'i:text', inspect: 'text' }); else { set({ inspect: 'text' }); setTyping(id); } });
    view.current = v;
    return () => { v.close(); view.current = null; };
  }, []);
  useLayoutEffect(() => { view.current?.relayout(); }, [full]);
  return (
    <div className={`stage${full ? ' full' : ''}${blank ? ' blank' : ''}`} ref={root}>
      <canvas className="st-glow" width={24} height={24} aria-hidden="true" />
      <div className="st-frame"><i className="st-gx" /><i className="st-gy" /></div>
      <div className="st-layer">
        <div className="st-box"><div className="st-mask"><i className="st-mdot" data-h="msize" /><i className="st-mdot rot" data-h="mrot"><Icon n="rotate" s={15} /></i></div></div>
        {CORNERS.map((c) => <i key={c} className={`st-dot d-${c}`} data-h={c} />)}
        <i className="st-rot" data-h="rot"><Icon n="rotate" s={17} /></i>
        <div className="st-crop"><div className="st-cropbox" data-h="cmove"><b /><b />{EDGES.map((c) => <i key={c} className={c} data-h={c} />)}</div></div>
        <i className="st-loupe" />
      </div>
      <Marks host={root} />
      <span className="st-tip" />
      {typing && <Inline id={typing} close={stop} />}
      {full && <FullBar />}
    </div>
  );
};
