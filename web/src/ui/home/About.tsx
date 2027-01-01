// "About and licences": the one place for the names of what the app is built with.
import { times, troubles } from '../track/chip.ts';
import { useEffect, useRef, useState } from 'react';
import { Btn } from '../kit.tsx';
import { appBase } from '../player.ts';
import { CREDITS } from './credits.ts';
import { stops } from './stops.ts';
import { lostFiles, visits } from './mirror.ts';
import { langOf } from '../../ai/speech/languages.ts';
import { forgetModel, lookUp, useSpeech } from '../panels/inspect/speech.ts';

/** What captions keep on this device, and how much. The one place where that is said. */
const Kept = () => {
  const { langs, job } = useSpeech(); useEffect(lookUp, []);
  const sets = new Map<string, { names: string[]; size: number; here: boolean }>(); for (const l of langs ?? []) if (l.model) { const s = sets.get(l.model.id) ?? { names: [], size: 0, here: false }; s.names.push(langOf(l.lang).name); s.size = Math.max(s.size, l.model.size); s.here ||= !l.model.left; sets.set(l.model.id, s); }
  if (!sets.size) return null;
  return <section><h3>Files for captions</h3><p>They are brought in the first time captions are made in a language, stay on this device, and then work without internet.</p><ul>{[...sets].map(([id, s]) => <li key={id} className="ab-kept"><b>{s.names.join(', ')}</b><span>{Math.round(s.size / 1e6)} MB{s.here ? ', on this device' : ', not on this device yet'}</span>{s.here && <Btn small disabled={!!job} onClick={() => forgetModel(id)}>Remove</Btn>}</li>)}</ul></section>;
};

/** When the phone closed the page by itself, and during what. Stays on this device, to be read off when something keeps going wrong. */
const Stops = () => { const l = stops(); return l.length ? <section><h3>Closed by the {matchMedia('(pointer: coarse)').matches ? 'phone' : 'browser'}</h3><p>The last times the phone or browser closed Epic Cut by itself, and what was going on. Only this device knows.</p><ul>{l.map((x, i) => <li key={i}><b>{x.doing}</b><span>{x.when ? new Date(x.when).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'before the last update'}</span></li>)}</ul></section> : null; };

/** How long the last cut-outs took here. */
const Times = () => { const l = times(), s = (v: number) => `${v < 10 ? v.toFixed(1) : Math.round(v)} s`; return l.length ? <section><h3>Cut out, how long it took</h3><ul>{l.map((x) => <li key={x.when}><b>{s(x.took)}{x.fast ? ', the fast way' : ''}</b><span>for {s(x.clip)} of video, {new Date(x.when).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></li>)}</ul></section> : null; };

/** What went wrong in Cut out lately, in the words of the program: to be read off when it keeps failing. */
const Wrong = () => { const l = troubles(); return l.length ? <section><h3>Cut out, what went wrong</h3><ul>{l.map((x) => <li key={x.when}><b>{x.why}</b><span>{new Date(x.when).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></li>)}</ul></section> : null; };

/** What this browser remembers from one visit to the next, and which clips it lost. Read off when clips go missing: a place with a lower number was emptied. */
const Memory = () => {
  const [q, setQ] = useState<StorageEstimate & { kept?: boolean }>({}), v = visits, l = lostFiles(), day = (t: number) => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }), gb = (n = 0) => (n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.round(n / 1e6)} MB`);
  useEffect(() => { void Promise.all([navigator.storage?.estimate?.(), navigator.storage?.persisted?.()]).then(([e, kept]) => setQ({ ...e, kept }), () => {}); }, []);
  return <section><h3>What stays here between visits</h3><p>Visits each place remembers. All should say the same.</p><ul>
    <li><b>Clips</b><span>{v.files || 'not possible here'}</span></li><li><b>Projects</b><span>{v.database || 'not possible here'}</span></li><li><b>Second list</b><span>{v.cache || 'not possible here'}</span></li><li><b>Small notes</b><span>{v.notes}, since {day(v.since || Date.now())}</span></li>
    <li><b>Room</b><span>{gb(q.usage)} of {gb(q.quota)}{q.kept ? ', safe from cleaning' : ''}{window.top === window ? '' : ', page inside a page'}</span></li>
    {l.map((x) => <li key={x.t + x.name}><b>{x.name}</b><span>missing {day(x.t)} ({x.why}{x.kept ? `, kept ${day(x.kept)}` : ''})</span></li>)}</ul></section>;
};

/** When this version was made, put in by the build: to tell an open page that is older from the newest. */
declare const __BUILT__: number;
export const About = ({ close }: { close: () => void }) => {
  const box = useRef<HTMLDivElement>(null), [full, setFull] = useState<string | null>(null);
  useEffect(() => { const was = document.activeElement as HTMLElement | null; box.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; addEventListener('keydown', k); return () => { removeEventListener('keydown', k); was?.focus?.(); }; }, []);
  const show = () => { setFull('Opening'); void fetch(new URL('licences.txt', appBase())).then((r) => (r.ok ? r.text() : Promise.reject())).then(setFull, () => setFull('The texts could not be opened. Check the connection and try again.')); };
  return (
    <div className="xback" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="fx-over about" role="dialog" aria-modal="true" aria-labelledby="ab-h" tabIndex={-1} ref={box}>
        <header><h2 id="ab-h">About and licences</h2><Btn icon="close" title="Close" onClick={close} /></header>
        <div className="fx-over-in">
          <p>Epic Cut edits on this device. Nothing you add leaves it. Faces are found, never recognised.</p>
          <p>It is built with the work of others. Thank you.</p>
          <p>This version is from {new Date(typeof __BUILT__ === 'number' ? __BUILT__ : Date.now()).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.</p>
          {CREDITS.map((g) => <section key={g.title}><h3>{g.title}</h3><ul>{g.items.map((i) => <li key={i.name}><b>{i.name}{i.by ? <small> by {i.by}</small> : null}</b><span>{i.use}. {i.licence}</span></li>)}</ul></section>)}
          <Kept /><Memory /><Times /><Wrong /><Stops />
          {full === null ? <Btn onClick={show}>Show the full licence texts</Btn> : <pre tabIndex={0} aria-label="Licence texts">{full}</pre>}
        </div>
      </div>
    </div>
  );
};
