// "About and licences": the one place for the names of what the app is built with.
import { useEffect, useRef, useState } from 'react';
import { Btn } from '../kit.tsx';
import { appBase } from '../player.ts';
import { CREDITS } from './credits.ts';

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
          {CREDITS.map((g) => <section key={g.title}><h3>{g.title}</h3><ul>{g.items.map((i) => <li key={i.name}><b>{i.name}{i.by ? <small> by {i.by}</small> : null}</b><span>{i.use}. {i.licence}</span></li>)}</ul></section>)}
          {full === null ? <Btn onClick={show}>Show the full licence texts</Btn> : <pre tabIndex={0} aria-label="Licence texts">{full}</pre>}
        </div>
      </div>
    </div>
  );
};
