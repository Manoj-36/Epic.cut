// Small windows of the editor: which parts of a look to paste, the timeline's switches, and the list of keys.
// On the phone they slide over the timeline like every other sheet; on a computer they stand in the middle.
import { type ReactNode, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { LOOK_PARTS, type LookPart, partsFor } from '../../core/look.ts';
import { Btn, Toggle } from '../kit.tsx';
import { Icon } from '../icons.tsx';
import { endWork, showWork } from '../work.tsx';
import { isPhone, usePhone } from '../phone.ts';
import { applyLook, copiedLook, edit, lookTargets, set, useStore } from '../store.ts';
import { flipProject } from './switches.ts';
import { KEYS } from './keys.ts';
import { Transcript } from './Transcript.tsx';
import { CollagePanel } from './CollageSheet.tsx';
import { CoverPanel } from './CoverSheet.tsx';
import { Motion } from '../motion/Motion.tsx';
import { FindPanel } from './FindSheet.tsx';
import './edit.css';

/** Its word list is only loaded when somebody types an edit. */
/** The sheet is there at once, its contents a moment later. */
const Coming = () => (isPhone() ? <div className="sheet ed-sheet" style={{ height: 'calc(46% + var(--sab))' }}><header><h2>Type an edit</h2></header></div> : null);
const TypeEdit = lazy(() => import('../type/TypeEdit.tsx').then((m) => ({ default: m.TypeEdit })));
const close = () => set({ sheet: null });
export const Panel = ({ title, children }: { title: string; children: ReactNode }) => {
  const phone = usePhone(), box = useRef<HTMLDivElement>(null);
  useEffect(() => { const was = document.activeElement as HTMLElement | null; box.current?.focus(); return () => was?.focus?.({ preventScroll: true }); }, []);
  const inner = <><header><h2>{title}</h2><Btn icon={phone ? 'check' : 'close'} title={phone ? 'Done' : 'Close'} onClick={close} /></header><div className="sheet-body">{children}</div></>;
  if (phone) return <div className="sheet ed-sheet" role="dialog" aria-label={title} tabIndex={-1} ref={box}>{inner}</div>;
  return <div className="ed-back" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}><div className="ed-card" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>{inner}</div></div>;
};

let remembered: LookPart[] = ['colour', 'effect', 'motion', 'text'];
const LookSheet = () => {
  const sel = useStore((s) => s.sel), project = useStore((s) => s.project), look = copiedLook(), [on, setOn] = useState(remembered);
  void sel; void project;
  if (!look) return null;
  const some = lookTargets(false), all = lookTargets(true), fits = partsFor(look, all), parts = on.filter((k) => fits.includes(k));
  const flip = (k: LookPart, v: boolean) => { remembered = v ? [...on, k] : on.filter((x) => x !== k); setOn(remembered); };
  const go = (ids: string[]) => { applyLook(ids, parts); close(); };
  return (
    <Panel title="Paste look">
      {LOOK_PARTS.filter((p) => fits.includes(p.id)).map((p) => <Toggle key={p.id} label={p.name} hint={p.hint} value={on.includes(p.id)} onChange={(v) => flip(p.id, v)} />)}
      <div className="ed-go">
        <Btn kind="primary" disabled={!some.length || !parts.length} onClick={() => go(some.map((c) => c.id))}>{some.length === 1 ? 'Paste on this clip' : `Paste on ${some.length} clips`}</Btn>
        {all.length > some.length && <Btn disabled={!parts.length} onClick={() => go(all.map((c) => c.id))}>Paste on all {all.length}</Btn>}
      </div>
    </Panel>
  );
};

const TRACK: Record<string, [string, string]> = { main: ['media', 'Main video'], overlay: ['overlay', 'Overlay'], text: ['text', 'Text'], fx: ['effects', 'Effects'], audio: ['audio', 'Sound'] };
/** Every track with its switches: on a phone they are here and not beside the clips. */
const Tracks = () => {
  const tracks = useStore((s) => s.project.tracks), rows = [...tracks.filter((t) => t.kind !== 'audio').reverse(), ...tracks.filter((t) => t.kind === 'audio')].filter((t) => t.clips.length);
  const flip = (id: string, k: 'muted' | 'hidden' | 'locked') => edit((p) => { const t = p.tracks.find((q) => q.id === id)!; t[k] = !t[k]; });
  if (!rows.length) return null;
  return <div className="ed-tracks"><h3>Tracks</h3>{rows.map((t) => { const n = TRACK[t.kind][1], b = (k: 'muted' | 'hidden' | 'locked', on: string, off: string, a: string, z: string) => <button type="button" aria-pressed={t[k]} className={t[k] ? 'on' : ''} aria-label={`${t[k] ? z : a} ${n.toLowerCase()} track`} onClick={() => flip(t.id, k)}><Icon n={t[k] ? on : off} s={19} /></button>;
    return <div key={t.id}><Icon n={TRACK[t.kind][0]} s={19} /><span>{n}<small>{t.clips.length === 1 ? '1 clip' : `${t.clips.length} clips`}</small></span>{(t.kind === 'main' || t.kind === 'overlay' || t.kind === 'audio') && b('muted', 'mute', 'volume', 'Mute', 'Unmute')}{t.kind !== 'audio' && b('hidden', 'eyeOff', 'eye', 'Hide', 'Show')}{b('locked', 'lock', 'lock', 'Lock', 'Unlock')}</div>; })}</div>;
};
const RowsSheet = () => {
  const linked = useStore((s) => s.project.linked), gaps = useStore((s) => s.project.gaps), snap = useStore((s) => s.snap);
  return (
    <Panel title="Timeline">
      <Tracks />
      <Toggle label="Linked clips" hint="Texts, stickers, overlays and sounds follow the main clip under them when you cut, move or speed it up." value={linked} onChange={() => flipProject('linked')} />
      <Toggle label="Close gaps" hint="Main clips always sit end to end. Off: they can be moved apart, and gaps show the background." value={!gaps} onChange={() => flipProject('gaps')} />
      <Toggle label="Snapping" hint="Edges stick to cuts, markers, beats and the playhead." value={snap} onChange={(v) => set({ snap: v })} />
    </Panel>
  );
};

const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const KeysSheet = () => (
  <Panel title="Keyboard shortcuts">
    <div className="ed-keys">{KEYS.map((g) => <section key={g.name}><h3>{g.name}</h3><dl>{g.keys.map(([k, what]) => <div key={k}><dt>{what}</dt><dd>{k.split(' ').map((x, i) => <kbd key={i}>{MAC ? x.replace('Ctrl', '⌘').replace('Alt', '⌥') : x}</kbd>)}</dd></div>)}</dl></section>)}</div>
  </Panel>
);

const Work = () => {
  const w = useStore((s) => s.work); useEffect(() => { if (w) showWork({ id: 'job', say: w.name, at: w.at, stop: w.stop, hide: true }); else endWork('job'); }, [w]); useEffect(() => () => endWork('job'), []); return null;
};
const Sheet = () => { const s = useStore((q) => q.sheet); return s === 'look' ? <LookSheet /> : s === 'rows' ? <RowsSheet /> : s === 'keys' ? <KeysSheet /> : s === 'collage' ? <Panel title="Layout"><CollagePanel /></Panel> : s === 'transcript' ? <Panel title="Transcript"><Transcript /></Panel> : s === 'motion' ? <Panel title="Auto motion graphics"><Motion /></Panel> : s === 'cover' ? <Panel title="Cover"><CoverPanel /></Panel> : s === 'find' ? <Panel title="Search"><FindPanel /></Panel> : s === 'type' ? <Suspense fallback={<Coming />}><TypeEdit /></Suspense> : null; };
export const EditSheets = () => <><Sheet /><Work /></>;
