// The preview: the engine's canvas fitted to the project's shape, and the handles on top.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { findClip, fmtTime } from '../../core/model.ts';
import { Icon } from '../icons.tsx';
import { isPhone } from '../phone.ts';
import { editClip, player, set, settle, useStore } from '../store.ts';
import { FullBar } from './FullBar.tsx';
import { useStageUi } from './ui.ts';
import { StageView } from './view.ts';
import { FramingStage } from './Framing.tsx';
import { Marks } from '../track/Marks.tsx';
import { findMissing, retry, neverKept, stillHere, useShelf } from '../home/storage.ts';
import { useKept } from '../media/pick.ts';
import { Btn } from '../kit.tsx';
import './stage.css';

const CORNERS = ['tl', 'tr', 'br', 'bl'], EDGES = ['clt', 'ct', 'crt', 'cr', 'crb', 'cb', 'clb', 'cl'];

/** Typing on the desktop: a small field by the picture. Phones use the text sheet, where the keyboard has room. */
const Inline = ({ id, close }: { id: string; close: () => void }) => {
  const text = useStore((s) => findClip(s.project, id)?.clip.text?.text), ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); return settle; }, []);
  if (text === undefined) return null;
  return <div className="st-inline"><textarea ref={ref} rows={2} value={text} aria-label="Text" onChange={(e) => { const v = e.target.value; editClip(id, (c) => { c.text!.text = v; }, 'type'); }} onBlur={close} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) close(); }} /><button type="button" aria-label="Done" onPointerDown={(e) => { e.preventDefault(); close(); }}><Icon n="check" s={20} /></button></div>;
};

/** A project whose files are no longer kept here. Says which, shows them where a small picture is left, and leads straight to the picker. */
const Gone = () => {
  const has = useStore((s) => s.project.assets), l = useShelf((s) => s.missing).filter((a) => has.some((b) => b.id === a.id)) /* never those of a project shown before this one */, opening = useShelf((s) => s.opening), trying = useShelf((s) => s.trying), pics = useKept(l.slice(0, 4).map((a) => a.id)), n = l.length; if (!n || opening) return null; if (trying && l.every((a) => stillHere(a.id))) return <div className="st-coming" role="status"><i className="spin" />{n > 1 ? 'Your clips are' : 'Your clip is'} being opened</div>; const early = l.every((a) => neverKept(a.id)), gone = l.filter((a) => !stillHere(a.id)); const [some, these] = n > 1 ? [`${n} clips are`, 'them'] : ['This clip is', 'it'];
  return <div className="st-gone" role="alert"><div className="st-lost" aria-hidden="true">{l.slice(0, 4).map((a, i) => <span key={a.id}>{pics[i] ? <img src={pics[i]!} alt="" /> : <Icon n={a.kind === 'audio' ? 'audio' : 'media'} s={20} />}{a.kind !== 'image' && <b>{fmtTime(a.duration)}</b>}</span>)}{n > 4 && <span>+{n - 4}</span>}</div>
    {l.every((a) => stillHere(a.id)) ? <><b>{n > 1 ? `${n} clips` : 'This clip'} could not be opened just now</b><p>{n > 1 ? 'They are' : 'It is'} still here, and so are your edits.</p><Btn kind="primary" icon="media" onClick={() => void retry()}>Try again</Btn></> : <><b>{gone.length && early ? (n > 1 ? 'These clips were not saved in time' : 'This clip was not saved in time') : `${some} not kept in Epic Cut any more`}</b><p>{early ? 'The page was closed while it was still being imported. ' : 'The browser cleared its copy. The original is not touched. '}{isPhone() ? 'Look in your Photos' : 'Look where you took it from'} and choose {these} again. {n > 1 ? 'One is enough to go on with that one. ' : ''}Your edits are all here.</p><Btn kind="primary" icon="media" onClick={() => void findMissing()}>Choose again</Btn></>}</div>;
};

/** A slow phone may need a while for the first picture. A black screen without a word looks broken. */
const Coming = () => {
  const since = useSyncExternalStore(player.subscribe, () => player.waits), [late, setLate] = useState(false);
  useEffect(() => { if (!since) { setLate(false); return; } const a = setTimeout(() => setLate(true), Math.max(0, since + 700 - performance.now())), b = setTimeout(() => setLate(false), 60000); return () => { clearTimeout(a); clearTimeout(b); }; }, [since]);
  return late && since ? <div className="st-coming" role="status"><i className="spin" />Your picture is coming</div> : null;
};

/** The picture on the screen, for whoever changes the room it has. */
export const shown: { view: StageView | null } = { view: null };
export const Stage = () => {
  const root = useRef<HTMLDivElement>(null), view = useRef<StageView | null>(null), full = useStageUi((s) => s.full);
  const [typing, setTyping] = useState<string | null>(null), blank = useStore((s) => !s.project.tracks.some((t) => t.clips.length));
  const [stop] = useState(() => () => setTyping(null));
  useEffect(() => {
    const h = root.current!, q = <T extends HTMLElement = HTMLElement>(s: string) => h.querySelector<T>(s)!, all = (s: string) => [...h.querySelectorAll<HTMLElement>(s)];
    q('.st-frame').prepend(player.canvas);
    const v = new StageView({ host: h, frame: q('.st-frame'), layer: q('.st-layer'), box: q('.st-box'), dots: CORNERS.map((c) => q(`.st-dot.d-${c}`)), rot: q('.st-rot'), gx: q('.st-gx'), gy: q('.st-gy'), tip: q('.st-tip'), mask: q('.st-mask'), maskDots: all('.st-mdot'), crop: q('.st-crop'), cropBox: q('.st-cropbox'), loupe: q('.st-loupe') },
      (id) => { if (isPhone()) set({ sheet: 'i:text', inspect: 'text' }); else { set({ inspect: 'text' }); setTyping(id); } });
    view.current = shown.view = v;
    return () => { v.close(); view.current = shown.view = null; };
  }, []);
  useLayoutEffect(() => { view.current?.relayout(); }, [full]);
  return (
    <div className={`stage${full ? ' full' : ''}${blank ? ' blank' : ''}`} ref={root}>
      <div className="st-frame"><i className="st-gx" /><i className="st-gy" /></div>
      <div className="st-layer">
        <div className="st-box"><div className="st-mask"><i className="st-mdot" data-h="msize" /><i className="st-mdot rot" data-h="mrot"><Icon n="rotate" s={15} /></i></div></div>
        {CORNERS.map((c) => <i key={c} className={`st-dot d-${c}`} data-h={c}><Icon n="close" s={15} /><Icon n="edit" s={15} /><Icon n="anim" s={15} /><Icon n="duplicate" s={15} /></i>)}
        <i className="st-rot" data-h="rot"><Icon n="rotate" s={17} /></i>
        <div className="st-crop"><div className="st-cropbox" data-h="cmove"><b /><b />{EDGES.map((c) => <i key={c} className={c} data-h={c} />)}</div></div>
        <i className="st-loupe" />
      </div>
      <Gone />
      <Coming />
      <Marks host={root} />
      <FramingStage host={root} />
      <span className="st-tip" />
      {typing && <Inline id={typing} close={stop} />}
      {full && <FullBar />}
    </div>
  );
};
