// "Podcast": a folder with all cameras, microphones and pictures becomes a first cut on the timeline. Three steps: the
// folder, what the files are and how long it should be, the finished cut. See docs/podcast-mode.md.
import { useEffect, useRef, useState } from 'react';
import { fmtTime, mainTrack } from '../../core/model.ts';
import { type Role, understand } from '../../core/podcast/roles.ts';
import { createProject, deleteProject } from '../home/storage.ts';
import { Icon } from '../icons.tsx';
import { Btn, Chips, Toggle } from '../kit.tsx';
import { usePhone } from '../phone.ts';
import { edit, get, importFiles, player, set, toast } from '../store.ts';
import { closePodcast, introReady, liveReady, openIntro, openLive, usePodcastOpen } from './open.ts';
import { type Row, Stopped, firstCut, pickFolder, putCut, remembers } from './run.ts';
import '../panels/fx.css';
import '../copy/copy.css';
import './podcast.css';

const ROLES: { id: Role; name: string; for: string }[] = [
  { id: 'camera', name: 'Camera on one person', for: 'video' }, { id: 'wide', name: 'Camera on everyone', for: 'video' }, { id: 'mic', name: 'Microphone', for: 'video audio' },
  { id: 'overlay', name: 'Picture on top', for: 'video image' }, { id: 'music', name: 'Music', for: 'audio' }, { id: 'skip', name: 'Leave out', for: 'video audio image' },
];
const LENGTHS = [{ id: '0', name: 'All of it' }, { id: '10', name: '10 min' }, { id: '20', name: '20 min' }, { id: '40', name: '40 min' }, { id: '60', name: '1 hour' }];
/** "4 h 50 min", "42 min", "50 s" */
const long = (s: number) => (s < 90 ? `${Math.round(s)} s` : s < 3570 ? `${Math.round(s / 60)} min` : `${Math.floor((s + 30) / 3600)} h ${Math.round((s % 3600) / 60) % 60} min`);

const Table = ({ rows, setRows }: { rows: Row[]; setRows: (r: Row[]) => void }) => {
  const people = [...new Set(rows.map((r) => r.who).filter(Boolean))], change = (id: string, o: Partial<Row>) => setRows(rows.map((r) => (r.id === id ? { ...r, ...o } : r)));
  return (
    <ul className="pod-rows">
      {rows.map((r) => { const who = r.role === 'camera' || r.role === 'mic' || r.role === 'overlay'; return (
        <li key={r.id} className={r.role === 'skip' ? 'off' : ''}>
          <span className="pod-file"><Icon n={r.asset.kind === 'video' ? 'camera' : r.asset.kind === 'audio' ? 'voice' : 'media'} s={18} /><b title={r.asset.name}>{r.asset.name}</b><small>{r.asset.kind === 'image' ? 'Picture' : fmtTime(r.asset.duration)}</small></span>
          <select value={r.role} aria-label={`What ${r.asset.name} is`} onChange={(e) => { const role = e.target.value as Role; change(r.id, { role, who: role === 'camera' || role === 'mic' ? r.who || people[0] || 'Person 1' : '', source: role === 'wide' ? 'wide' : `${role}:${r.id}` }); }}>{ROLES.filter((x) => x.for.includes(r.asset.kind)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          {who ? <input value={r.who} list="pod-people" maxLength={40} placeholder={r.role === 'overlay' ? 'Whose name' : 'Who'} aria-label={`Person of ${r.asset.name}`} onChange={(e) => change(r.id, { who: e.target.value })} /> : <i />}
        </li>); })}
      <datalist id="pod-people">{people.map((p) => <option key={p} value={p} />)}</datalist>
    </ul>
  );
};

type Work = { what: string; at: number } | null;
const Flow = () => {
  const [step, setStep] = useState(0), [rows, setRows] = useState<Row[]>([]), [mins, setMins] = useState('40'), [own, setOwn] = useState(''), [pauses, setPauses] = useState(true), [work, setWork] = useState<Work>(null), [done, setDone] = useState<{ from: number; to: number; lost: string[]; cuts: number; unsure: boolean } | null>(null);
  const phone = usePhone(), box = useRef<HTMLDivElement>(null), halt = useRef<(() => void) | null>(null), ours = useRef('');
  useEffect(() => { const was = document.activeElement as HTMLElement | null; box.current?.focus(); return () => { was?.focus?.(); }; }, []);
  // While files are being opened, the window closes once the one in hand is through, so that nothing is left behind.
  const opening = !!work && step === 0, leave = () => { closePodcast(); const p = get().project; if (ours.current && p.id === ours.current && !mainTrack(p).clips.length) { set({ view: 'home' }); void deleteProject(ours.current); } }, close = () => { halt.current?.(); if (!opening) leave(); };

  const folder = async () => {
    let files: File[] | null = null; try { files = await pickFolder(); } catch (e) { console.error(e); toast('The folder could not be read. Try it again.', { bad: true }); } if (!files) return;
    if (!files.length) { toast('No videos, sounds or pictures were found in this folder.', { bad: true }); return; }
    let go = true; halt.current = () => { go = false; setWork({ what: 'Stopping', at: 0 }); }; const names = files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })), out: Row['asset'][] = [];
    const p = await createProject('16:9'); ours.current = p.id; edit((q) => { q.name = 'Podcast'; q.from = 'podcast'; });
    for (let i = 0; i < names.length && go; i++) { setWork({ what: `Opening ${names[i].name}`, at: i / names.length }); out.push(...(await importFiles([names[i]]))); }
    halt.current = null; setWork(null); if (!go) { leave(); return; } if (!out.length) return;
    const roles = understand(out.map((a) => ({ id: a.id, name: a.name, kind: a.kind }))); setRows(out.map((asset, i) => ({ ...roles[i], asset }))); setStep(1);
    const most = Math.max(...out.map((a) => a.duration)); setMins(most < 900 ? '0' : most < 2400 ? '10' : most < 5400 ? '20' : '40');
  };
  const wished = own ? Math.max(0.2, parseFloat(own.replace(',', '.')) || 0) * 60 : Number(mins) * 60;
  const start = async () => {
    setWork({ what: 'Listening to the files', at: 0 });
    try {
      const r = await firstCut(rows, { ...(wished ? { length: wished } : {}), pause: pauses ? undefined : 1e9 }, (what, at) => setWork({ what, at }), (f) => { halt.current = f; }), to = putCut(rows, r); player.seek(0); set({ sel: [], panel: 'captions' });
      setDone({ from: Math.max(...rows.filter((x) => r.ready.placed.has(x.asset.id)).map((x) => x.asset.duration)), to, lost: r.ready.lost.map((id) => rows.find((x) => x.asset.id === id)?.asset.name ?? ''), cuts: mainTrack(get().project).clips.length, unsure: r.ready.talk.sure < 0.25 && r.ready.people.length > 1 }); setStep(2);
    } catch (e) { if (!(e instanceof Stopped)) toast((e as Error).message, { bad: true }); } finally { halt.current = null; setWork(null); }
  };
  const hears = rows.some((r) => (r.role === 'camera' || r.role === 'wide' || r.role === 'mic') && (r.asset.hasAudio || r.asset.kind === 'audio')), title = phone ? 'Podcast' : ['Podcast', 'What is in the folder', 'Your first cut'][step];
  return (
    <div className="xback ce-back">
      <div className="fx-over ce pod" role="dialog" aria-modal="true" aria-labelledby="pod-h" tabIndex={-1} ref={box} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape' && !work && step !== 1) close(); }}>
        <header><i /><div><h2 id="pod-h">{title}</h2></div><Btn icon="close" title="Close" onClick={close} /></header>
        <div className="fx-over-in">
          {phone ? <p className="pod-say">Podcast needs a laptop or a desktop computer. Hours of video from several cameras are too much for a phone. Open Epic Cut there and choose Podcast.</p>
            : work ? <div className="pod-work" role="status"><p>{work.what}</p><progress max={1} value={work.at} aria-label={work.what} /><small>{`${Math.round(work.at * 100)}%`}</small><Btn onClick={() => halt.current?.()}>Cancel</Btn></div>
            : step === 0 ? <>
              <p className="pod-say">Put everything into one folder: the videos of all cameras, the sound of the microphones, and pictures such as a logo. Epic Cut lines them up by their sound, starts where the talk starts, cuts the pauses and shows whoever is talking.</p>
              <ul className="pod-tips"><li><b>cam1-asha.mp4, cam2-ravi.mp4</b>A camera on one person</li><li><b>wide.mp4</b>A camera on everyone</li><li><b>mic-asha.wav, mic-ravi.wav</b>One microphone for each person works best</li><li><b>logo.png, name-asha.png</b>Pictures on top</li></ul>
              <p className="fx-small">Names like these save you work, but any name will do. You can change what each file is in the next step.{!remembers() && ' This browser cannot remember a folder, so large files have to be chosen again next time. Chrome and Edge can.'}</p></>
            : step === 1 ? <>
              <Table rows={rows} setRows={setRows} />
              <h3 className="pod-h">How long should it be?</h3>
              <div className="pod-long"><Chips items={LENGTHS} value={own ? '' : mins} onChange={(v) => { setMins(v); setOwn(''); }} /><label><input className="num" inputMode="decimal" value={own} placeholder="Other" aria-label="Another length in minutes" onChange={(e) => setOwn(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))} />min</label></div>
              <Toggle label="Cut the pauses" hint="Leaves a short breath between sentences" value={pauses} onChange={setPauses} /></>
            : done && <div className="pod-done"><p className="pod-big">{`${long(done.to)} from ${long(done.from)}`}</p><p>{`${done.cuts} shots are on the timeline. Every one can be moved, shortened or taken out, with its sound. To show another camera, choose a shot and pick one under Camera.`}</p>
              {wished > 0 && done.to < wished * 0.9 && <p className="pod-note"><Icon n="info" s={17} />{`There was less talk than you wished for, so all of it is in.`}</p>}
              {done.unsure && <p className="pod-note"><Icon n="info" s={17} />The sound does not tell clearly who is talking, so the cameras take turns. A microphone for each person helps.</p>}
              {done.lost.length > 0 && <p className="pod-note"><Icon n="info" s={17} />{`Left out, because the sound fits to none of the others: ${done.lost.join(', ')}.`}</p>}</div>}
        </div>
        {!phone && !work && <footer>{step === 0 ? (liveReady() ? <div className="pod-two"><Btn icon="camera" onClick={openLive}>Record now</Btn><Btn kind="accent" icon="folder" onClick={() => void folder()}>Choose a folder</Btn></div> : <Btn kind="accent" icon="folder" onClick={() => void folder()}>Choose a folder</Btn>) : step === 1 ? <Btn kind="accent" disabled={!hears || (own !== '' && !(parseFloat(own.replace(',', '.')) > 0))} onClick={() => void start()}>Make the first cut</Btn> : <div className="pod-end"><Btn onClick={() => setStep(1)}>Change something</Btn><Btn onClick={() => { closePodcast(); set({ panel: 'captions', sheet: 'captions' }); }}>Add captions</Btn>{introReady() && done && done.to >= 40 && <Btn onClick={openIntro}>Make an intro</Btn>}<Btn kind="accent" onClick={closePodcast}>Open the timeline</Btn></div>}</footer>}
      </div>
    </div>
  );
};
export const Podcast = () => (usePodcastOpen() ? <Flow /> : null);
