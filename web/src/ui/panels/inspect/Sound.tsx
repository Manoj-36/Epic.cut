// Volume, fades, voice effects, and the tools that listen to the clip.
import { useMemo, useState } from 'react';
import { type Asset, type Clip, type Voice, assetOf, clamp } from '../../../core/model.ts';
import * as ops from '../../../core/ops.ts';
import { MUSIC } from '../../../core/sounds.ts';
import { Btn, Chips, Section, Slider, Toggle } from '../../kit.tsx';
import { act, edit, get, listen, settle, toast, useStore } from '../../store.ts';
import { Hint, KeyBar, KeySlider, change, once, secs } from './shared.tsx';
import { duck, speech, voices } from '../../../core/duck.ts';
import { beatsOf, silenceIn } from './timing.ts';

const VOICES: { id: Voice; name: string }[] = [{ id: 'none', name: 'Natural' }, { id: 'deep', name: 'Deep' }, { id: 'high', name: 'High' }, { id: 'echo', name: 'Echo' }, { id: 'robot', name: 'Robot' }, { id: 'radio', name: 'Radio' }];
const loud = (c: Clip) => c.kind === 'audio' || c.kind === 'video';

/** The app's own songs have a known tempo, so their beats need no guessing. */
const known = (a?: Asset) => {
  const m = a?.builtin ? MUSIC.find((x) => `${x.name}.wav` === a.name) : undefined;
  return m?.bpm ? { bpm: m.bpm, peaks: [1], beats: Array.from({ length: Math.round((m.dur * m.bpm) / 60) }, (_, i) => (i * 60) / m.bpm!) } : undefined;
};

const Beats = ({ c }: { c: Clip }) => {
  const heard = useStore((s) => s.sound[c.assetId!]), file = useStore((s) => assetOf(s.project, c)), snd = useMemo(() => known(file) ?? heard, [file, heard]), marks = useStore((s) => s.project.markers.length), many = useStore((s) => (s.project.tracks.find((t) => t.kind === 'main')?.clips.length ?? 0) > 1);
  const [every, setEvery] = useState('4');
  const on = beatsOf(c, snd?.beats ?? []), n = +every;
  if (!snd || (!snd.beats.length && !snd.peaks.length)) return <Hint>Still listening to this file.</Hint>;
  if (!snd.beats.length) return <Hint>No steady beat was found in this sound.</Hint>;
  return (
    <>
      <div className="px-line"><span className="px-dim">{snd.bpm} BPM</span><span className="grow" /><Chips items={[{ id: '1', name: 'All' }, { id: '2', name: '2nd' }, { id: '4', name: '4th' }]} value={every} onChange={setEvery} /></div>
      <div className="px-stack">
        <Btn icon="beats" onClick={() => { const add = on.filter((_, i) => i % n === 0); edit((p) => { p.markers = add; }); settle(); toast(`Marked ${add.length} beats on the timeline`); }}>Mark beats</Btn>
        <Btn icon="split" disabled={!many} onClick={() => { edit((p) => ops.cutToBeats(p, on, n)); settle(); toast('Every cut now lands on a beat'); }}>Cut clips to the beat</Btn>
        {marks > 0 && <Btn kind="ghost" onClick={() => { edit((p) => { p.markers = []; }); settle(); }}>Clear beat marks</Btn>}
      </div>
      {many && <Hint>Cutting shortens each clip so the next one starts on the {n === 1 ? 'next' : n === 2 ? 'second' : 'fourth'} beat, about every {secs((n * 60) / snd.bpm)}.</Hint>}
      {!many && <Hint>Put two or more clips on the main track to cut them to the beat.</Hint>}
    </>
  );
};

const Quiet = ({ c }: { c: Clip }) => {
  const peaks = useStore((s) => s.sound[c.assetId!]?.peaks), [thr, setThr] = useState(0.05), [gap, setGap] = useState(0.35);
  const ok = !c.reverse && !c.curve, found = useMemo(() => (peaks?.length && ok ? silenceIn(get().project, c.id, peaks, thr, gap) : null), [peaks, c, thr, gap, ok]);
  if (!peaks?.length) return <Hint>Still listening to this file.</Hint>;
  if (!ok) return <Hint>Set the clip to an even speed, playing forwards, to remove its silences.</Hint>;
  return (
    <>
      <Slider label="Quieter than" value={thr} min={0.01} max={0.3} step={0.005} reset={0.05} onChange={setThr} fmt={(v) => `${Math.round(v * 100)}%`} />
      <Slider label="Longer than" value={gap} min={0.1} max={1.5} step={0.05} reset={0.35} fmt={(v) => `${v.toFixed(2)} s`} parse={parseFloat} onChange={setGap} />
      <div className="px-stack"><Btn icon="silence" disabled={!found?.saved} onClick={() => { let saved = 0; edit((p) => { saved = ops.removeSilence(p, c.id, peaks, 50, thr, gap); }); settle(); toast(`Took out ${secs(saved)} of silence`); }}>{found?.saved ? `Remove ${secs(found.saved)} of silence` : 'No silence to remove'}</Btn></div>
      {!!found?.saved && <Hint>Leaves {found.parts} {found.parts === 1 ? 'piece' : 'pieces'}.</Hint>}
    </>
  );
};

/** Turns this clip down while somebody speaks in the others. */
const Under = ({ c }: { c: Clip }) => {
  const project = useStore((s) => s.project), sound = useStore((s) => s.sound), [to, setTo] = useState(0.3);
  const parts = useMemo(() => speech(project, c.id, (a) => sound[a]?.peaks), [project, sound, c.id]), said = project.tracks.some((t) => t.clips.some((x) => x.caption));
  const wait = !said && voices(project, c.id).some((x) => !sound[x.assetId!]?.peaks.length), n = parts.filter(([a, b]) => b > c.start && a < c.start + c.dur).length;
  const run = (v: number) => { edit((p) => { duck(p, c.id, parts, v); }); settle(); toast(v < 1 ? `Turned down in ${n} ${n === 1 ? 'place' : 'places'}` : 'The volume is even again'); };
  return (
    <>
      <Slider label="Down to" value={to} min={0} max={0.9} step={0.05} reset={0.3} onChange={setTo} fmt={(v) => `${Math.round(v * 100)}%`} />
      <div className="px-stack"><Btn icon="voice" disabled={wait || !n} onClick={() => run(to)}>{wait ? 'Listening to the other clips' : n ? `Turn down in ${n} ${n === 1 ? 'place' : 'places'}` : 'No speech found'}</Btn>{!!c.kf.volume?.length && <Btn kind="ghost" onClick={() => run(1)}>Even volume again</Btn>}</div>
      <Hint>{said ? 'Goes by your captions.' : 'Goes by how loud the other clips are, so loud noise counts as speech too. With captions it goes by the words.'} It sets volume keyframes, which you can change.</Hint>
    </>
  );
};

export const Sound = ({ c }: { c: Clip }) => {
  const a = useStore((s) => assetOf(s.project, c)), [tool, setTool] = useState<'' | 'beats' | 'quiet' | 'under'>('');
  const max = clamp(c.dur, 0.1, 10), s = (v: number) => `${v.toFixed(1)} s`;
  if (!a?.hasAudio && a?.kind !== 'audio') return <Hint>This clip has no sound.</Hint>;
  if (c.still) return <Hint>A frozen frame is silent.</Hint>;
  const open = (t: 'beats' | 'quiet' | 'under') => { listen(a); if (t === 'under') for (const x of voices(get().project, c.id)) { const f = assetOf(get().project, x); if (f) listen(f); } setTool(tool === t ? '' : t); };
  return (
    <>
      <KeyBar c={c} />
      <KeySlider c={c} prop="volume" label="Volume" min={0} max={2} reset={1} fmt={(v) => `${Math.round(v * 100)}%`} />
      <Slider label="Fade in" value={Math.min(c.fadeIn, max)} min={0} max={max} step={0.1} reset={0} fmt={s} parse={parseFloat} onChange={(v) => change((q) => { q.fadeIn = v; }, 'fadein', loud)} />
      <Slider label="Fade out" value={Math.min(c.fadeOut, max)} min={0} max={max} step={0.1} reset={0} fmt={s} parse={parseFloat} onChange={(v) => change((q) => { q.fadeOut = v; }, 'fadeout', loud)} />
      <Toggle label="Mute" value={c.muted} onChange={(v) => once((q) => { q.muted = v; }, loud)} />
      <Section title="Voice"><div className="px-wrap"><Chips items={VOICES} value={c.voice} onChange={(v) => once((q) => { q.voice = v; }, loud)} /></div></Section>
      <Section title="Tools">
        <div className="px-stack">
          {c.kind === 'video' && <Btn icon="detach" disabled={c.muted} onClick={act.detach}>Separate the sound</Btn>}
          <Btn icon="beats" on={tool === 'beats'} onClick={() => open('beats')}>Find beats</Btn>
          {tool === 'beats' && <div className="px-box"><Beats c={c} /></div>}
          {c.kind === 'audio' && <Btn icon="voice" on={tool === 'under'} onClick={() => open('under')}>Lower under speech</Btn>}
          {tool === 'under' && c.kind === 'audio' && <div className="px-box"><Under c={c} /></div>}
          <Btn icon="silence" on={tool === 'quiet'} onClick={() => open('quiet')}>Remove silences</Btn>
          {tool === 'quiet' && <div className="px-box"><Quiet c={c} /></div>}
        </div>
      </Section>
    </>
  );
};
