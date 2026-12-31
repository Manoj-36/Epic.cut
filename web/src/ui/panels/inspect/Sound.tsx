// Volume, fades, audio effects, noise reduction, loudness, and the tools that listen to the clip.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { type Asset, type Clip, assetOf, clamp, clipEnd, findClip } from '../../../core/model.ts';
import * as ops from '../../../core/ops.ts';
import { VOICES, VOICE_KINDS, type VoiceKind, treated, voiceOf } from '../../../core/voices.ts';
import { MUSIC } from '../../../core/sounds.ts';
import { Btn, Chips, Section, Slider, Toggle } from '../../kit.tsx';
import { Icon } from '../../icons.tsx';
import { usePhone } from '../../phone.ts';
import { act, edit, get, listen, player, settle, toast, useStore, useTime } from '../../store.ts';
import { soundOf, toggleMarker } from '../../timeline/actions.ts';
import { WHAT } from './props.ts';
import { Hint, KeyBar, KeySlider, change, once, openTab, secs } from './shared.tsx';
import { heardAll, setParts, twoClips } from '../../voice/part.ts';
import { duck, speech, voices } from '../../../core/duck.ts';
import { beatsOf, silenceIn } from './timing.ts';

const loud = (c: Clip) => c.kind === 'audio' || c.kind === 'video';

/** The app's own songs have a known tempo, so their beats need no guessing. */
const known = (a?: Asset) => {
  const m = a?.builtin ? MUSIC.find((x) => `${x.name}.wav` === a.name) : undefined;
  return m?.bpm ? { bpm: m.bpm, peaks: [1], beats: Array.from({ length: Math.round((m.dur * m.bpm) / 60) }, (_, i) => (i * 60) / m.bpm!) } : undefined;
};

const Beats = ({ c }: { c: Clip }) => {
  const heard = useStore((s) => s.sound[c.assetId!]), file = useStore((s) => assetOf(s.project, c)), snd = useMemo(() => known(file) ?? heard, [file, heard]), marks = useStore((s) => s.project.markers.length), many = useStore((s) => (s.project.tracks.find((t) => t.kind === 'main')?.clips.length ?? 0) > 1);
  const [every, setEvery] = useState('4');
  const t = useTime(), here = useStore((s) => s.project.markers.some((m) => Math.abs(m - t) < 0.05)), own = <div className="px-stack"><Btn icon={here ? 'minus' : 'plus'} onClick={toggleMarker}>{here ? 'Delete beat' : 'Add beat'}</Btn></div>;
  const on = beatsOf(c, snd?.beats ?? []), n = +every;
  if (!snd || (!snd.beats.length && !snd.peaks.length)) return <>{own}<Hint>Still listening to this file.</Hint></>;
  if (!snd.beats.length) return <>{own}<Hint>No steady beat was found in this sound. Move to a beat and tap Add beat.</Hint></>;
  return (
    <>
      {own}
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
      <Hint>{said ? 'Goes by your captions.' : 'Loud noise counts as speech too, unless there are captions.'} It sets volume keyframes, which you can change.</Hint>
    </>
  );
};

/** Lets the change be heard at once: from the playhead, or from the start of the clip when the playhead is elsewhere, for a few seconds. */
let turn = 0;
export const hearClip = (id: string) => {
  const c = findClip(get().project, id)?.clip; if (!c || c.muted) return;
  const t = player.now(), inside = t >= c.start && t < clipEnd(c) - 0.4; if (player.playing && inside) return;
  const from = inside ? t : c.start, mine = ++turn; player.play(from);
  setTimeout(() => { if (mine === turn && player.playing && Math.abs(player.now() - from - 4) < 1.5) { player.pause(); player.seek(from); } }, Math.min(4, clipEnd(c) - from) * 1000);
};
const mute = (c: Clip) => (c.muted ? <Hint>This clip is muted.</Hint> : null);
const evened = (c: Clip) => c.even && void bringTo(c, c.even.to);

/** The shape of each sound, as a row of bars from 0 to 9. */
const WAVE: Record<string, string> = { none: '24685796424', high: '39393939393', kid: '26482648262', deep: '12469996421', monster: '99599499599', giant: '15999999951', robot: '99119911991', android: '77117711771', alien: '27491749274', ghost: '13575313531', whisper: '21312213121', sweet: '24678876420', pitch: '12345678900', echo: '96030201010', micecho: '97064032010', room: '98643211000', bathroom: '99786543210', hall: '98765443221', cathedral: '99887766554', stadium: '96093062030', concert: '89786756453', cave: '97568453423', tunnel: '95847362514', plate: '99999754320', air: '12345432123', dream: '34565434565',
  telephone: '00799999700', megaphone: '01689998610', walkie: '30999909993', radio: '01478874110', broadcast: '57899998750', lofi: '45465354645', vinyl: '91456154691', gramophone: '19463964391', arcade: '33996633996', distorted: '99999999999', muffled: '99864210000', underwater: '46764346764', warm: '88776655443', bright: '34455667788', crisp: '22222224999', bass: '99975433222', sub: '99900000000', treble: '11112235799', chorus: '56765567655', flanger: '96321236996', phaser: '59595159595', tremolo: '90909090909', vibrato: '37373737373', orbit: '98642024689' };
const Bars = ({ id }: { id: string }) => <svg viewBox="0 0 44 24" aria-hidden="true">{[...(WAVE[id] ?? WAVE.none)].map((n, i) => { const h = 2 + +n * 2.1; return <rect key={i} x={i * 4 + 0.75} y={12 - h / 2} width={2.5} height={h} rx={1.25} style={{ animationDelay: `${(i * 67) % 400}ms` }} />; })}</svg>;

/** Audio effects: a tap lays one on and plays the clip. */
export const VoiceTab = ({ c }: { c: Clip }) => {
  const [kind, setKind] = useState<VoiceKind | 'All'>(() => voiceOf(c.voice)?.kind ?? 'All'), [q, setQ] = useState(''), words = q.trim().toLowerCase().split(/\s+/).filter(Boolean), now = voiceOf(c.voice);
  const playing = useSyncExternalStore(player.subscribe, () => player.playing);
  const list = VOICES.filter((x) => (words.length ? words.every((w) => `${x.name} ${x.kind} ${x.words}`.toLowerCase().includes(w)) : kind === 'All' || x.kind === kind));
  const put = (id: string) => { once((k) => { k.voice = id; delete k.voiceAmount; delete k.voiceMore; }, loud); evened(c); if (id !== 'none') hearClip(c.id); };
  const slide = (key: 'voiceAmount' | 'voiceMore', [label, start]: [string, number]) => <Slider key={key} label={label} value={c[key] ?? start} min={0} max={1} reset={start} {...(c.voice === 'pitch' ? { step: 1 / 24, fmt: (v: number) => { const n = Math.round((v - 0.5) * 24); return n > 0 ? `+${n}` : String(n); }, parse: (s: string) => parseFloat(s) / 24 + 0.5 } : {})} onChange={(v) => change((k) => { k[key] = v; }, key, loud)} />;
  return (
    <>
      {mute(c)}
      {now && <div className="px-voice-now">{slide('voiceAmount', now.a)}{now.b && slide('voiceMore', now.b)}</div>}
      <label className="px-find"><Icon n="search" s={18} /><input type="search" value={q} placeholder="Find an audio effect" aria-label="Find an audio effect" onChange={(e) => setQ(e.target.value)} /></label>
      {!words.length && <Chips items={(['All', ...VOICE_KINDS] as const).map((x) => ({ id: x, name: x }))} value={kind} onChange={setKind} />}
      <div className="px-voices">
        {!words.length && <button type="button" className={c.voice === 'none' ? 'on' : ''} aria-pressed={c.voice === 'none'} onClick={() => put('none')}><span><Icon n="ban" s={22} /></span>None</button>}
        {list.map((x) => <button type="button" key={x.id} className={`${c.voice === x.id ? 'on' : ''}${c.voice === x.id && playing ? ' live' : ''}`} aria-pressed={c.voice === x.id} onClick={() => (c.voice === x.id ? hearClip(c.id) : put(x.id))}><span><Bars id={x.id} /></span>{x.name}</button>)}
      </div>
      {!list.length && <Hint>Nothing matches. Try another word, such as phone, church or deep.</Hint>}
    </>
  );
};

/** Noise out, voice clearer: a switch and how much. */
const Treat = ({ c, of }: { c: Clip; of: 'clean' | 'enhance' }) => {
  const [name, start, hint] = of === 'clean' ? ['Reduce noise', 0.8, 'Takes hiss, hum, fans and traffic out from under a voice. Music would lose its quiet parts.'] as const : ['Enhance voice', 0.6, 'Takes rumble out, brings quiet words nearer to loud ones, softens sharp s sounds and makes speech clearer.'] as const, v = c[of] ?? 0;
  return (
    <>
      <Toggle label={name} hint={v ? undefined : hint} value={v > 0} onChange={(on) => { once((q) => { if (on) q[of] = start; else delete q[of]; if (on && of === 'clean') delete q.parts; /* one of the two takes the noise out */ }, loud); evened(c); hearClip(c.id); }} />
      {v > 0 && <Slider label="Strength" value={v} min={0.05} max={1} reset={start} onChange={(x) => change((q) => { q[of] = x; }, of, loud)} />}
    </>
  );
};
export const CleanTab = ({ c }: { c: Clip }) => <>{mute(c)}<Treat c={c} of="clean" />{!!c.clean && <><Hint>Still noisy? Isolate voice takes out far more, such as a busy street.</Hint><div className="px-stack"><Btn icon="isolate" onClick={() => openTab('isolate')}>Isolate voice</Btn></div></>}</>;

const APART = [{ id: 'all', name: 'Original', icon: 'ban' }, { id: 'voice', name: 'Voice only', icon: 'voice' }, { id: 'back', name: 'Background only', icon: 'crowd' }] as const;
/** Voice and background apart: only one of them, or both as loud as wanted, or each in a clip of its own. */
const Isolate = ({ c }: { c: Clip }) => {
  const p = c.parts, all = useStore((s) => { const k = c.parts?.id; return !k || (s.project.files.some((x) => x.id === k) && heardAll(c)); });
  const now = !p ? 'all' : !p.back && p.voice ? 'voice' : !p.voice && p.back ? 'back' : '';
  const put = async (id: string) => { if (!(await setParts([...get().sel], id === 'all' ? null : id === 'voice' ? { voice: 1, back: 0 } : { voice: 0, back: 1 }))) return; const d = findClip(get().project, c.id)?.clip; if (d) { evened(d); hearClip(d.id); } };
  const slide = (label: string, key: 'voice' | 'back') => <Slider label={label} value={p![key]} min={0} max={2} step={0.01} reset={1} fmt={(v) => `${Math.round(v * 100)}%`} parse={(s) => parseFloat(s) / 100} onChange={(v) => void setParts([...get().sel], { [key]: v }, `parts-${key}`)} />;
  return (
    <>
      <div className="px-levels three" role="radiogroup" aria-label="Isolate voice">{APART.map((l) => <button type="button" key={l.id} role="radio" aria-checked={now === l.id} className={now === l.id ? 'on' : ''} onClick={() => void put(l.id)}><Icon n={l.icon} s={22} /><span>{l.name}</span></button>)}</div>
      {!p ? <Hint>Sets a voice apart from traffic, wind, crowds and other noise. You can then turn the background down or take it out.</Hint> : <>
        {!all && <><Hint>The clip is longer now than what was separated.</Hint><div className="px-stack"><Btn icon="voice" onClick={() => void setParts([c.id], {})}>Separate the rest too</Btn></div></>}
        {slide('Voice', 'voice')}{slide('Background', 'back')}
        <div className="px-stack"><Btn icon="detach" onClick={() => void twoClips(c.id)}>Background as its own clip</Btn></div>
      </>}
    </>
  );
};
export const IsolateTab = ({ c }: { c: Clip }) => <>{mute(c)}<Isolate c={c} />{!!c.parts && <Treat c={c} of="enhance" />}</>;
export const EnhanceTab = ({ c }: { c: Clip }) => <>{mute(c)}<Treat c={c} of="enhance" /></>;

const LEVELS = [{ id: '-23', name: 'Quiet' }, { id: '-16', name: 'Medium' }, { id: '-14', name: 'Loud' }];
const busy = new Set<string>();
/** Listens to a clip and stores the gain that makes it as loud as wanted. Asked again meanwhile, the last wish counts. */
const wish = new Map<string, number>();
const bringTo = async (c: Clip, to: number, tell?: (k: number) => void) => {
  wish.set(c.id, to); if (busy.has(c.id)) return null; busy.add(c.id);
  try {
    for (;;) {
      const want = wish.get(c.id)!, was = findClip(get().project, c.id)?.clip, key = was && treated({ ...was, even: undefined }), r = await player.loudness(c.id, want, tell), now = findClip(get().project, c.id)?.clip;
      if (!r || !now) return null;
      if (wish.get(c.id) !== want || key !== treated({ ...now, even: undefined })) continue; // changed while it listened
      edit((p) => { const f = findClip(p, c.id); if (f) f.clip.even = { to: want, gain: Math.round(r.gain * 1000) / 1000 }; }, `even:${c.id}`); return r;
    }
  } finally { busy.delete(c.id); wish.delete(c.id); }
};
const Level = ({ c }: { c: Clip }) => {
  const [at, setAt] = useState<number | null>(null), others = useStore((s) => s.project.tracks.reduce((n, t) => n + (t.locked ? 0 : t.clips.filter((x) => soundOf(x) && x.id !== c.id && !x.muted).length), 0)), to = c.even?.to ?? -14;
  const run = async (cs: Clip[], want: number) => { let i = 0; try { for (const x of cs) { setAt(i / cs.length); await bringTo(x, want, (k) => setAt((i + k) / cs.length)); i++; } } catch { toast('This sound could not be measured.', { bad: true }); } settle(); setAt(null); };
  return (
    <>
      <Toggle label="Loudness" hint="Gives the clip an even, usual loudness." value={!!c.even || at !== null} disabled={at !== null} onChange={(on) => { if (on) void run([c], to); else once((q) => { delete q.even; }, loud); }} />
      {at !== null ? <div className="px-bar px-smooth" role="progressbar" aria-label="Listening to the clip" aria-valuenow={Math.round(at * 100)}><i style={{ transform: `scaleX(${Math.max(0.03, at)})` }} /></div> : c.even && <>
        <Chips items={LEVELS} value={String(c.even.to)} onChange={(v) => void run([c], +v)} />
        {others > 0 && <div className="px-stack"><Btn icon="volume" onClick={() => void run(get().project.tracks.flatMap((t) => (t.locked ? [] : t.clips.filter((x) => soundOf(x) && !x.muted))), to)}>Make all clips this loud</Btn></div>}
        <Hint>Loud suits online videos, Medium suits talk, Quiet is what television uses.</Hint>
      </>}
    </>
  );
};
export const LoudTab = ({ c }: { c: Clip }) => <>{mute(c)}<Level c={c} /></>;
export const FadeTab = ({ c }: { c: Clip }) => {
  const max = clamp(c.dur / 2, 0.1, 10), s = (v: number) => `${v.toFixed(1)} s`;
  return (
    <>
      <Slider label="Fade in" value={Math.min(c.fadeIn, max)} min={0} max={max} step={0.1} reset={0} fmt={s} parse={parseFloat} onChange={(v) => change((q) => { q.fadeIn = v; }, 'fadein', loud)} />
      <Slider label="Fade out" value={Math.min(c.fadeOut, max)} min={0} max={max} step={0.1} reset={0} fmt={s} parse={parseFloat} onChange={(v) => change((q) => { q.fadeOut = v; }, 'fadeout', loud)} />
    </>
  );
};
const VolumeBar = ({ c }: { c: Clip }) => <><KeyBar c={c} /><KeySlider c={c} prop="volume" label="Volume" {...WHAT.volume} /></>;
export const BeatsTab = ({ c }: { c: Clip }) => { const a = useStore((s) => assetOf(s.project, c)); useEffect(() => { if (a) listen(a); }, [a]); return <Beats c={c} />; };

export const Sound = ({ c }: { c: Clip }) => {
  const a = useStore((s) => assetOf(s.project, c)), [tool, setTool] = useState<'' | 'beats' | 'quiet' | 'under'>('');
  const phone = usePhone();
  if (!a?.hasAudio && a?.kind !== 'audio') return <Hint>This clip has no sound.</Hint>;
  if (c.still) return <Hint>A frozen frame is silent.</Hint>;
  const open = (t: 'beats' | 'quiet' | 'under') => { listen(a); if (t === 'under') for (const x of voices(get().project, c.id)) { const f = assetOf(get().project, x); if (f) listen(f); } setTool(tool === t ? '' : t); };
  return (
    <>
      <VolumeBar c={c} />
      <FadeTab c={c} />
      <Toggle label="Mute" value={c.muted} onChange={(v) => once((q) => { q.muted = v; }, loud)} />
      <Treat c={c} of="enhance" /><Treat c={c} of="clean" /><Level c={c} />
      {!phone && <Section title="Isolate voice"><Isolate c={c} /></Section>}
      {!phone && <Section title="Audio effects"><VoiceTab c={c} /></Section>}
      <Section title="Tools">
        <div className="px-stack">
          {c.kind === 'video' && <Btn icon="detach" disabled={c.muted} onClick={act.detach}>Extract audio</Btn>}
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
