// "Record now": the cameras and microphones plugged into this computer are recorded, and the talk is edited while it goes on.
// Three steps: what is plugged in, the recording, the finished cut. See docs/podcast-mode.md, "Live".
import { useEffect, useRef, useState } from 'react';
import { fmtTime } from '../../core/model.ts';
import { Icon } from '../icons.tsx';
import { Btn } from '../kit.tsx';
import { usePhone } from '../phone.ts';
import { player, set, toast } from '../store.ts';
import { closePodcast, introReady, openIntro, openPodcast, useLiveOpen } from './open.ts';
import { Mixer } from './Mixer.tsx';
import { type Found, type Seat, bringBack, canRecord, cutOff, forgetTape, openDevice, roomFor, startTape, stopTape, throwAway, useTape } from './tape.ts';
import '../panels/fx.css';
import '../copy/copy.css';
import './podcast.css';

type Row = Seat & { on: boolean };
const ROLES = [{ id: 'camera', name: 'Shows one person' }, { id: 'wide', name: 'Shows everyone' }];
const why = (e: unknown) => { const n = (e as Error).name; return n === 'NotAllowedError' ? 'The browser may not use the cameras and microphones. Allow it next to the address and try again.' : n === 'NotFoundError' ? 'No camera or no microphone was found. Plug one in and try again.' : n === 'NotReadableError' ? 'A camera or microphone is in use by another program, or the plug cannot carry so many at once. Close the other program or use another plug.' : 'The cameras and microphones could not be opened. Try it again.'; };
const long = (s: number) => (s < 60 ? `${Math.round(s)} s` : s < 3570 ? `${Math.round(s / 60)} min` : `${Math.floor((s + 30) / 3600)} h ${Math.round((s % 3600) / 60) % 60} min`);

/** The picture of a camera as it is now. */
const Look = ({ row }: { row: Seat }) => {
  const v = useRef<HTMLVideoElement>(null), [bad, setBad] = useState(false);
  useEffect(() => { let s: MediaStream | null = null, gone = false; void openDevice('video', row.device).then((x) => { s = x; if (gone) { for (const t of x.getTracks()) t.stop(); return; } if (v.current) { v.current.srcObject = x; void v.current.play().catch(() => {}); } }, () => setBad(true)); return () => { gone = true; for (const t of s?.getTracks() ?? []) t.stop(); }; }, [row.device]);
  return <figure><video ref={v} muted playsInline aria-label={`Picture of ${row.label}`} /><figcaption>{bad ? `${row.label}: no picture` : row.role === 'wide' ? 'Everyone' : row.who || row.label}</figcaption></figure>;
};
/** How loud a microphone is, so that everybody can see that it hears the right person. */
const Loud = ({ row }: { row: Seat }) => {
  const bar = useRef<HTMLElement>(null);
  useEffect(() => { let s: MediaStream | null = null, c: AudioContext | null = null, t = 0, gone = false; void openDevice('audio', row.device).then((x) => { s = x; if (gone) { for (const q of x.getTracks()) q.stop(); return; } c = new AudioContext(); const a = c.createAnalyser(), v = new Float32Array(1024); a.fftSize = 1024; c.createMediaStreamSource(x).connect(a); t = window.setInterval(() => { a.getFloatTimeDomainData(v); let q = 0; for (const y of v) q += y * y; bar.current?.style.setProperty('--loud', String(Math.min(1, Math.sqrt(q / v.length) * 5))); }, 100); }, () => {}); return () => { gone = true; clearInterval(t); for (const q of s?.getTracks() ?? []) q.stop(); void c?.close(); }; }, [row.device]);
  return <li><span>{row.who || row.label}</span><i ref={bar} role="img" aria-label={`How loud ${row.who || row.label} is`} /></li>;
};

const Flow = () => {
  const tape = useTape(), phone = usePhone(), box = useRef<HTMLDivElement>(null), [rows, setRows] = useState<Row[] | null>(null), [busy, setBusy] = useState(''), [found, setFound] = useState<Found[]>([]), [room, setRoom] = useState(Infinity), [now, setNow] = useState(Date.now()), able = canRecord(), [pauses, setPauses] = useState(true);
  useEffect(() => { box.current?.focus(); }, []);
  // Asked again every two seconds: a tab that has just ended may hold its recording a moment longer.
  useEffect(() => { if (tape.state !== 'off') return; let on = true; const look = () => void cutOff().then((l) => { if (on) setFound((was) => (was.map((x) => x.id).join() === l.map((x) => x.id).join() ? was : l)); }); look(); const id = setInterval(look, 2000); return () => { on = false; clearInterval(id); }; }, [tape.state]);
  useEffect(() => { if (tape.state !== 'on') return; const t = window.setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, [tape.state]);
  const use = (rows ?? []).filter((r) => r.on), mics = use.filter((r) => r.role === 'mic'), cams = use.filter((r) => r.role !== 'mic'), people = [...new Set((rows ?? []).map((r) => r.who).filter(Boolean))];
  useEffect(() => { if (use.length) void roomFor(use).then(setRoom); }, [use.length]);
  const change = (i: number, o: Partial<Row>) => setRows((rs) => rs!.map((r, n) => (n === i ? { ...r, ...o } : r)));
  const look = async () => {
    setBusy('Looking for cameras and microphones');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: true }); for (const t of s.getTracks()) t.stop();
      const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications'), v = all.filter((d) => d.kind === 'videoinput'), a = all.filter((d) => d.kind === 'audioinput'), name = (d: MediaDeviceInfo, n: number, w: string) => d.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '') || `${w} ${n + 1}`;
      // One microphone for each person; a camera more than there are people shows everyone.
      setRows([...v.map((d, i): Row => { const wide = v.length > a.length && i === v.length - 1; return { on: true, source: `camera:${i}`, role: wide ? 'wide' : 'camera', who: wide ? '' : `Person ${i + 1}`, device: d.deviceId, label: name(d, i, 'Camera') }; }), ...a.map((d, i): Row => ({ on: true, source: `mic:${i}`, role: 'mic', who: `Person ${i + 1}`, device: d.deviceId, label: name(d, i, 'Microphone') }))]);
    } catch (e) { toast(why(e), { bad: true }); } finally { setBusy(''); }
  };
  const start = async () => { setBusy('Starting'); try { const seats = use.map(({ on: _, ...s }) => s); setRows([]); await new Promise((ok) => setTimeout(ok, 300)); await startTape(seats, pauses ? undefined : 1e6); setNow(Date.now()); } catch (e) { setRows(rows); toast(why(e), { bad: true }); } finally { setBusy(''); } };
  const back = async (id: string) => { setFound([]); await bringBack(id).catch(() => toast('This recording could not be opened.', { bad: true })); };
  const close = () => { if (tape.state === 'on' || tape.state === 'ending') return; forgetTape(); closePodcast(); }, secs = Math.max(0, (now - tape.since) / 1000), step = tape.state === 'off' ? (rows ? 1 : 0) : tape.state === 'done' ? 3 : 2;
  return (
    <div className="xback ce-back">
      <div className={`fx-over ce pod${step === 2 && tape.state === 'on' ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="live-h" tabIndex={-1} ref={box} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape' && step === 0) close(); }}>
        <header><i /><div><h2 id="live-h">{['Record now', 'What is plugged in', tape.state === 'ending' ? 'Finishing' : 'Recording', 'Your first cut'][step]}</h2></div>{step === 2 ? <i /> : <Btn icon="close" title="Close" onClick={close} />}</header>
        <div className="fx-over-in">
          {phone ? <p className="pod-say">Recording with several cameras needs a laptop or a desktop computer. Open Epic Cut there and choose Podcast.</p>
            : !able ? <p className="pod-say">This browser cannot record several cameras. Open Epic Cut in Chrome or Edge on a computer.</p>
            : busy ? <div className="pod-work" role="status"><p>{busy}</p><i className="pod-busy" /></div>
            : step === 0 ? <>
              {found.map((f) => <div key={f.id} className="live-back"><p>{`A recording of ${long(f.secs)} from ${new Date(f.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} was cut off. It is still on this computer.`}</p><Btn onClick={() => { setFound(found.filter((x) => x !== f)); void throwAway(f.id); }}>Delete it</Btn><Btn kind="accent" onClick={() => void back(f.id)}>Bring it back</Btn></div>)}
              <p className="pod-say">Plug all cameras and microphones into this computer. While you talk, Epic Cut records everything and edits what is already finished: it cuts the pauses and shows whoever is talking. You can choose a camera yourself at any time.</p>
              <ul className="pod-tips"><li><b>One microphone for each person</b>Then it is clear who talks</li><li><b>A camera for each person, or one for everyone</b>Two or three are enough</li><li><b>Plugged into power, lid open</b>A long talk needs a lot of the battery</li></ul>
              <p className="fx-small">Everything stays on this computer. Nothing is sent anywhere.</p></>
            : step === 1 ? <>
              <ul className="pod-rows">{rows!.map((r, i) => (
                <li key={r.source} className={r.on ? '' : 'off'}><span className="pod-file"><input type="checkbox" checked={r.on} aria-label={`Use ${r.label}`} onChange={(e) => change(i, { on: e.target.checked })} /><Icon n={r.role === 'mic' ? 'voice' : 'camera'} s={18} /><b title={r.label}>{r.label}</b></span>
                  {r.role === 'mic' ? <span>Microphone of</span> : <select value={r.role} aria-label={`What ${r.label} shows`} onChange={(e) => change(i, { role: e.target.value as Row['role'], who: e.target.value === 'wide' ? '' : people[0] ?? 'Person 1' })}>{ROLES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
                  {r.role === 'wide' ? <i /> : <input value={r.who} list="live-people" maxLength={40} placeholder="Who" aria-label={`Person of ${r.label}`} onChange={(e) => change(i, { who: e.target.value })} />}</li>))}
                <datalist id="live-people">{people.map((p) => <option key={p} value={p} />)}</datalist></ul>
              <div className="live-cams">{cams.map((r) => <Look key={r.source} row={r} />)}</div>
              <ul className="live-mics">{mics.map((r) => <Loud key={r.source} row={r} />)}</ul>
              {mics.length < 2 && <p className="pod-note"><Icon n="info" s={17} />With one microphone the sound does not tell who is talking, so the cameras take turns. You can choose one at any time while it records.</p>}
              <label className="live-pause"><input type="checkbox" checked={pauses} onChange={(e) => setPauses(e.target.checked)} />Cut the pauses in the finished video</label>
              {room < 4 * 3600 && <p className="pod-note"><Icon n="info" s={17} />{`There is room for about ${long(room)} on this computer.`}</p>}</>
            : step === 2 ? <>
              {tape.state === 'on' && <Mixer seats={tape.seats} gone={tape.gone} />}
              <div className="live-now"><b><i className="live-dot" />{fmtTime(tape.state === 'on' ? secs : Math.max(secs, tape.edited))}</b><p>{tape.programme > 0 ? `The first ${long(tape.edited)} are edited: ${long(tape.programme)} in ${tape.shots} shots.` : tape.state === 'on' ? 'The first part is edited once the talk has run for some minutes.' : 'The talk is being edited.'}<br /><small>{tape.state === 'on' ? `Everything is saved on this computer every second.${tape.room < Infinity ? ` There is room for ${long(Math.max(0, tape.room))} more.` : ''}` : 'The last part is being edited. This takes a moment.'}</small></p></div>
              {tape.state === 'on' && tape.room < 600 && <p className="pod-note"><Icon n="info" s={17} />{`The disk is nearly full: about ${long(tape.room)} are left.`}</p>}
              {tape.gone.map((g) => <p key={g} className="pod-note"><Icon n="info" s={17} />{`${g} was unplugged. The others go on recording.`}</p>)}{tape.late && <p className="pod-note"><Icon n="info" s={17} />This computer is busy, so some pictures are left out. The sound is complete. Closing other programs helps.</p>}{tape.bad && <p className="pod-note"><Icon n="info" s={17} />{tape.bad}</p>}</>
            : <div className="pod-done"><p className="pod-big">{tape.programme > 0 ? long(tape.programme) : 'Nothing was said'}</p><p>{tape.programme > 0 ? `${tape.shots} shots are on the timeline. Every one can be moved, shortened or taken out, with its sound. To show another camera, choose a shot and pick one under Camera.` : 'The recording is in your project, but nobody was heard in it.'}</p>{tape.unsure && <p className="pod-note"><Icon n="info" s={17} />The sound does not tell clearly who is talking, so the cameras take turns. A microphone for each person helps.</p>}{tape.bad && <p className="pod-note"><Icon n="info" s={17} />{tape.bad}</p>}</div>}
        </div>
        {!phone && able && !busy && <footer>{step === 0 ? <div className="pod-two"><Btn onClick={openPodcast}>Back</Btn><Btn kind="accent" icon="camera" onClick={() => void look()}>Find cameras and microphones</Btn></div> : step === 1 ? <Btn kind="accent" disabled={!cams.length || !mics.length} onClick={() => void start()}>Start recording</Btn> : step === 2 ? <Btn kind="accent" disabled={tape.state !== 'on'} onClick={() => void stopTape()}>Stop recording</Btn> : <div className="pod-end"><Btn onClick={() => { forgetTape(); closePodcast(); set({ panel: 'captions', sheet: 'captions' }); }}>Add captions</Btn>{introReady() && tape.programme >= 40 ? <Btn onClick={() => { forgetTape(); openIntro(); }}>Make an intro</Btn> : <i />}<Btn kind="accent" onClick={() => { player.seek(0); close(); }}>Open the timeline</Btn></div>}</footer>}
      </div>
    </div>
  );
};
export const Live = () => (useLiveOpen() ? <Flow /> : null);
