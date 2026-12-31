// Music, sound effects, voice-over and the person's own sound files.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { type Asset, fmtTime, newClip } from '../../core/model.ts';
import { VOICES } from '../../core/voices.ts';
import { MUSIC, SOUNDS, type SoundInfo } from '../../core/sounds.ts';
import { Btn, Chips, Empty, Section, Slider, Tabs, Toggle } from '../kit.tsx';
import { Icon } from '../icons.tsx';
import { addClip, importFiles, toast, useStore } from '../store.ts';
import { FilePick } from './inspect/FilePick.tsx';
import { Glyph, Hint, secs } from './inspect/shared.tsx';
import { useAsks, wanted } from '../edit/find.ts';
import { flipKept, useKept } from './inspect/favs.ts';
import { hear, hearFile, placeSound, putSound, quiet, swapFor, usePreview, useSwap } from './inspect/preview.ts';
import { Aloud } from './inspect/Aloud.tsx';
import { Prompter, keepPrompter, prompterStart } from './inspect/Prompter.tsx';
import { level, recording, startTake, stopTake } from './inspect/recorder.ts';

const Row = ({ id, name, sub, onHear, onAdd, keep }: { id: string; name: string; sub: string; onHear: () => void; onAdd: () => void; keep?: boolean }) => {
  const kept = useKept().includes(id), swap = useSwap();
  const now = usePreview(), on = now?.id === id, st = on ? now.state : null;
  return (
    <div className={`px-snd${on ? ' on' : ''}`}>
      <button type="button" className="px-hear" onClick={onHear} aria-label={st === 'playing' ? `Stop ${name}` : `Play ${name}`}><span className="px-disc">{st === 'making' || st === 'adding' ? <span className="px-spin" /> : st === 'playing' ? <Glyph n="stop" s={18} solid /> : <Icon n="play" s={18} />}</span><span className="px-cut"><b>{name}</b><small>{st === 'making' ? 'Making it now' : st === 'adding' ? 'Adding' : sub}</small></span></button>
      {keep && <button type="button" className={`px-add px-fav${kept ? ' on' : ''}`} aria-pressed={kept} title={kept ? 'Remove from favorites' : 'Add to favorites'} aria-label={`${name}: ${kept ? 'remove from favorites' : 'add to favorites'}`} onClick={() => flipKept(id)}><Icon n="bookmark" s={19} /></button>}
      <button type="button" className="px-add" onClick={onAdd} disabled={st === 'adding'} title={swap ? 'Use this sound' : 'Add to the timeline'} aria-label={swap ? `Use ${name}` : `Add ${name} to the timeline`}><Icon n={swap ? 'replace' : 'plus'} s={20} /></button>
      {st === 'playing' && <i className="px-run" style={{ animationDuration: `${now!.dur}s` }} />}
    </div>
  );
};

const Shelf = ({ list, find }: { list: SoundInfo[]; find: string }) => {
  const groups = useMemo(() => ['All', 'Favorites', ...new Set(list.map((s) => s.group))], [list]), kept = useKept(), [g, setG] = useState('All'), [q, setQ] = useState(() => wanted('sound'));
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const show = list.filter((s) => (g === 'All' || (g === 'Favorites' ? kept.includes(s.id) : s.group === g) || words.length) && words.every((w) => `${s.name} ${s.group} ${s.words}`.toLowerCase().includes(w)));
  return (
    <>
      <label className="px-find"><Icon n="search" s={18} /><input type="search" value={q} placeholder={find} aria-label={find} onChange={(e) => setQ(e.target.value)} /></label>
      {!words.length && <div className="px-kinds"><Chips items={groups.map((x) => ({ id: x, name: x }))} value={g} onChange={setG} /></div>}
      <div className="px-list">{show.map((s) => <Row keep key={s.id} id={s.id} name={s.name} sub={`${s.group}, ${secs(s.dur)}${s.bpm ? `, ${s.bpm} BPM` : ''}`} onHear={() => void hear(s)} onAdd={() => void placeSound(s)} />)}</div>
      {!show.length && (g === 'Favorites' && !words.length ? <Empty icon="bookmark">Tap the bookmark beside a sound to keep it here.</Empty> : <Empty icon="search">Nothing matches. Try another word, such as rain, click or drums.</Empty>)}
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
  const s = useSyncExternalStore(recording.sub, recording.get), [aloud, setAloud] = useState(false), [clean, setClean] = useState(true), [voice, setVoice] = useState('none'), [say, setSay] = useState(prompterStart);
  const words = (o: Partial<typeof say>) => { const v = { ...say, ...o }; setSay(v); keepPrompter(v); };
  const live = s.step === 'on' || s.step === 'count';
  return (
    <div className="px-rec">
      <button type="button" className={`px-recbtn${live ? ' live' : ''}`} disabled={s.step === 'asking' || s.step === 'saving'} aria-label={live ? 'Stop recording' : 'Start recording'} onClick={() => { if (live) stopTake(); else { quiet(); void startTake({ hear: aloud, clean, voice }); } }}>{s.step === 'count' ? <b>{s.n}</b> : live ? <Glyph n="stop" s={34} solid /> : <Icon n="mic" s={34} />}</button>
      <p role="status">{s.step === 'idle' ? 'Tap to record from the playhead' : s.step === 'asking' ? 'Waiting for the microphone' : s.step === 'count' ? 'Get ready' : s.step === 'saving' ? 'Saving your take' : <Since t={s.since} />}</p>
      {live ? <Level /> : <div className="px-bar px-level" />}
      <Toggle label="Hear the video while recording" hint="Use headphones, or the video ends up in your take." value={aloud} disabled={live} onChange={setAloud} />
      <Toggle label="Reduce background noise" value={clean} disabled={live} onChange={setClean} />
      <Toggle label="Teleprompter" hint={say.on ? undefined : 'Your words scroll over the picture while you record.'} value={say.on} disabled={live} onChange={(on) => words({ on })} />
      {say.on && !live && <><textarea className="px-say" rows={4} value={say.text} placeholder="Type or paste what you want to say" aria-label="Words for the teleprompter" onChange={(e) => words({ text: e.target.value })} />
        <Slider label="Words a minute" value={say.pace} min={60} max={240} step={5} reset={130} fmt={(v) => String(Math.round(v))} parse={parseFloat} onChange={(pace) => words({ pace })} /></>}
      {say.on && live && !!say.text.trim() && <Prompter text={say.text} pace={say.pace} since={s.step === 'on' ? s.since : null} />}
      {!live && <Section title="Voice changer"><Chips items={[{ id: 'none', name: 'None' }, ...VOICES.filter((x) => x.kind === 'Voice').map((x) => ({ id: x.id, name: x.name }))]} value={voice} onChange={setVoice} /></Section>}
      <Hint>The video plays as you talk. Your take lands where the playhead was.</Hint>
    </div>
  );
};

/** Uses only the sound of a video. The file is not copied or changed. */
const soundOf = (a: Asset, swap: string | null) => swap ? putSound(a) : addClip(newClip('audio', { assetId: a.id, dur: a.duration, span: a.duration }));
const Mine = () => {
  const swap = useSwap();
  const assets = useStore((s) => s.project.assets), own = assets.filter((a) => a.kind === 'audio' && !a.builtin), vids = assets.filter((a) => a.kind === 'video' && a.hasAudio), rows = useStore((s) => s.importing);
  const take = async (fs: File[]) => { for (const a of await importFiles(fs)) { if (a.kind === 'video' && a.hasAudio) soundOf(a, swap); else if (a.kind === 'audio') putSound(a); else toast(`${a.name} has no sound.`); } };
  return (
    <>
      <div className="px-line px-first"><FilePick kind="primary" icon="plus" accept="audio/*" multiple onFiles={(f) => void take(f)}>Add sound</FilePick><FilePick icon="detach" accept="video/*" onFiles={(f) => void take(f)}>Extract audio</FilePick></div>
      {own.length > 0 && <div className="px-list">{own.map((a) => <Row key={a.id} id={a.id} name={a.name.replace(/\.\w{2,4}$/, '')} sub={secs(a.duration)} onHear={() => hearFile(a)} onAdd={() => putSound(a)} />)}</div>}
      {vids.length > 0 && <Section title="Extract from your videos"><div className="px-list">{vids.map((a) => <Row key={a.id} id={a.id} name={a.name.replace(/\.\w{2,4}$/, '')} sub={secs(a.duration)} onHear={() => hearFile(a)} onAdd={() => soundOf(a, swap)} />)}</div></Section>}
      {!own.length && !vids.length && !rows.length && <Empty icon="audio">Add songs or voice notes from this device, or take the sound out of a video.</Empty>}
    </>
  );
};

type Part = 'music' | 'sounds' | 'say' | 'record' | 'files';
let lastPart: Part = 'music';
/** Which part of the sounds opens next. */
export const startWith = (p: Part) => { lastPart = p; };
export const Audio = () => {
  const asks = useAsks(), [was, setWas] = useState(asks), [part, setPart] = useState<Part>(lastPart); if (was !== asks) { setWas(asks); setPart(lastPart); }
  const swap = useSwap();
  useEffect(() => () => { quiet(); swapFor(null); }, []);
  return (
    <div className="px">
      {swap && <div className="px-line px-swap"><Icon n="replace" s={18} /><span className="grow">Choose the new sound</span><Btn small onClick={() => swapFor(null)}>Cancel</Btn></div>}
      <div className="px-top"><Tabs items={[{ id: 'music', name: 'Music' }, { id: 'sounds', name: 'Sound FX' }, { id: 'say', name: 'Text to speech' }, { id: 'record', name: 'Record' }, { id: 'files', name: 'Yours' }]} value={part} onChange={(v) => { quiet(); lastPart = v; setPart(v); }} /></div>
      {part === 'music' ? <Shelf key={`m${asks}`} list={MUSIC} find="Find music" /> : part === 'sounds' ? <Shelf key={`s${asks}`} list={SOUNDS} find="Find a sound effect" /> : part === 'say' ? <Aloud /> : part === 'record' ? <Record /> : <Mine />}
      {part !== 'record' && part !== 'say' && part !== 'files' && <Hint>Made by Epic Cut on this device, free to use in any video.</Hint>}
    </div>
  );
};
