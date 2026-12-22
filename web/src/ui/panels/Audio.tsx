// Music, sound effects, voice-over and the person's own sound files.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { type Asset, fmtTime, newClip } from '../../core/model.ts';
import { MUSIC, SOUNDS, type SoundInfo } from '../../core/sounds.ts';
import { Btn, Chips, Empty, Section, Tabs, Toggle } from '../kit.tsx';
import { Icon } from '../icons.tsx';
import { addAssets, addClip, importFiles, toast, useStore } from '../store.ts';
import { FilePick } from './inspect/FilePick.tsx';
import { Glyph, Hint, secs } from './inspect/shared.tsx';
import { hear, hearFile, placeSound, quiet, usePreview } from './inspect/preview.ts';
import { level, recording, startTake, stopTake } from './inspect/recorder.ts';

const Row = ({ id, name, sub, onHear, onAdd }: { id: string; name: string; sub: string; onHear: () => void; onAdd: () => void }) => {
  const now = usePreview(), on = now?.id === id, st = on ? now.state : null;
  return (
    <div className={`px-snd${on ? ' on' : ''}`}>
      <button type="button" className="px-hear" onClick={onHear} aria-label={st === 'playing' ? `Stop ${name}` : `Play ${name}`}><span className="px-disc">{st === 'making' || st === 'adding' ? <span className="px-spin" /> : st === 'playing' ? <Glyph n="stop" s={18} solid /> : <Icon n="play" s={18} />}</span><span className="px-cut"><b>{name}</b><small>{st === 'making' ? 'Making it now' : st === 'adding' ? 'Adding' : sub}</small></span></button>
      <button type="button" className="px-add" onClick={onAdd} disabled={st === 'adding'} title="Add to the timeline" aria-label={`Add ${name} to the timeline`}><Icon n="plus" s={20} /></button>
      {st === 'playing' && <i className="px-run" style={{ animationDuration: `${now!.dur}s` }} />}
    </div>
  );
};

const Shelf = ({ list, find }: { list: SoundInfo[]; find: string }) => {
  const groups = useMemo(() => ['All', ...new Set(list.map((s) => s.group))], [list]), [g, setG] = useState('All'), [q, setQ] = useState('');
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const show = list.filter((s) => (g === 'All' || s.group === g || words.length) && words.every((w) => `${s.name} ${s.group} ${s.words}`.toLowerCase().includes(w)));
  return (
    <>
      <label className="px-find"><Icon n="search" s={18} /><input type="search" value={q} placeholder={find} aria-label={find} onChange={(e) => setQ(e.target.value)} /></label>
      {!words.length && <Chips items={groups.map((x) => ({ id: x, name: x }))} value={g} onChange={setG} />}
      <div className="px-list">{show.map((s) => <Row key={s.id} id={s.id} name={s.name} sub={`${s.group}, ${secs(s.dur)}${s.bpm ? `, ${s.bpm} beats a minute` : ''}`} onHear={() => void hear(s)} onAdd={() => void placeSound(s)} />)}</div>
      {!show.length && <Empty icon="search">Nothing matches. Try another word, such as rain, click or drums.</Empty>}
    </>
  );
};

const Level = () => {
  const r = useRef<HTMLElement>(null);
  useEffect(() => { let h = 0, v = 0; const f = () => { v = Math.max(level(), v * 0.9); if (r.current) r.current.style.transform = `scaleX(${v.toFixed(3)})`; h = requestAnimationFrame(f); }; f(); return () => cancelAnimationFrame(h); }, []);
  return <div className="px-bar px-level"><i ref={r} /></div>;
};
const Since = ({ t }: { t: number }) => {
  const [, tick] = useState(0);
  useEffect(() => { const h = setInterval(() => tick((n) => n + 1), 200); return () => clearInterval(h); }, []);
  return <>{fmtTime((performance.now() - t) / 1000)}</>;
};
const Record = () => {
  const s = useSyncExternalStore(recording.sub, recording.get), [aloud, setAloud] = useState(false), [clean, setClean] = useState(true);
  const live = s.step === 'on' || s.step === 'count';
  return (
    <div className="px-rec">
      <button type="button" className={`px-recbtn${live ? ' live' : ''}`} disabled={s.step === 'asking' || s.step === 'saving'} aria-label={live ? 'Stop recording' : 'Start recording'} onClick={() => { if (live) stopTake(); else { quiet(); void startTake({ hear: aloud, clean }); } }}>{s.step === 'count' ? <b>{s.n}</b> : live ? <Glyph n="stop" s={34} solid /> : <Icon n="mic" s={34} />}</button>
      <p role="status">{s.step === 'idle' ? 'Tap to record from the playhead' : s.step === 'asking' ? 'Waiting for the microphone' : s.step === 'count' ? 'Get ready' : s.step === 'saving' ? 'Saving your take' : <Since t={s.since} />}</p>
      {live ? <Level /> : <div className="px-bar px-level" />}
      <Toggle label="Hear the video while recording" hint="Use headphones, or the video ends up in your take." value={aloud} disabled={live} onChange={setAloud} />
      <Toggle label="Reduce background noise" value={clean} disabled={live} onChange={setClean} />
      <Hint>The video plays as you talk. Your take lands where the playhead was.</Hint>
    </div>
  );
};

/** Uses only the sound of a video. The file is not copied or changed. */
const soundOf = (a: Asset) => addClip(newClip('audio', { assetId: a.id, dur: a.duration, span: a.duration }));
const Mine = () => {
  const assets = useStore((s) => s.project.assets), own = assets.filter((a) => a.kind === 'audio' && !a.builtin), vids = assets.filter((a) => a.kind === 'video' && a.hasAudio), rows = useStore((s) => s.importing);
  const take = async (fs: File[]) => { for (const a of await importFiles(fs)) { if (a.kind === 'video' && a.hasAudio) soundOf(a); else if (a.kind === 'audio') addAssets([a], 'audio'); else toast(`${a.name} has no sound.`); } };
  return (
    <>
      <div className="px-line px-first"><FilePick kind="primary" icon="plus" accept="audio/*" multiple onFiles={(f) => void take(f)}>Add sound</FilePick><FilePick icon="detach" accept="video/*" onFiles={(f) => void take(f)}>From a video</FilePick></div>
      {rows.map((r, i) => <div className="px-row" key={i}><span className="px-spin" /><span className="px-cut">{r.name}</span><span className="px-dim">Reading</span></div>)}
      {own.length > 0 && <div className="px-list">{own.map((a) => <Row key={a.id} id={a.id} name={a.name.replace(/\.\w{2,4}$/, '')} sub={secs(a.duration)} onHear={() => hearFile(a)} onAdd={() => addAssets([a], 'audio')} />)}</div>}
      {vids.length > 0 && <Section title="Sound from your videos"><div className="px-list">{vids.map((a) => <Row key={a.id} id={a.id} name={a.name.replace(/\.\w{2,4}$/, '')} sub={secs(a.duration)} onHear={() => hearFile(a)} onAdd={() => soundOf(a)} />)}</div></Section>}
      {!own.length && !vids.length && !rows.length && <Empty icon="audio">Add songs or voice notes from this device, or take the sound out of a video.</Empty>}
    </>
  );
};

type Part = 'music' | 'sounds' | 'record' | 'files';
let lastPart: Part = 'music';
export const Audio = () => {
  const [part, setPart] = useState<Part>(lastPart);
  useEffect(() => () => quiet(), []);
  return (
    <div className="px">
      <div className="px-top"><Tabs items={[{ id: 'music', name: 'Music' }, { id: 'sounds', name: 'Sounds' }, { id: 'record', name: 'Record' }, { id: 'files', name: 'Your files' }]} value={part} onChange={(v) => { quiet(); lastPart = v; setPart(v); }} /></div>
      {part === 'music' ? <Shelf key="m" list={MUSIC} find="Find music" /> : part === 'sounds' ? <Shelf key="s" list={SOUNDS} find="Find a sound" /> : part === 'record' ? <Record /> : <Mine />}
      {part !== 'record' && part !== 'files' && <Hint>Made by Epic Cut on this device, free to use in any video.</Hint>}
    </div>
  );
};
