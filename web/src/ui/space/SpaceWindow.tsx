// The 3D window: a place of its own beside the normal editor. The clip above, and below it one step at a time: work out the camera,
// add something, set how it stands. The phone has the tools under the picture, the desktop beside it.
import { useEffect } from 'react';
import { type Clip, assetOf, clipEnd, DEFAULT_TEXT, newClip } from '../../core/model.ts';
import { clipFromAsset } from '../../core/ops.ts';
import type { SceneFile } from '../../core/space.ts';
import { Icon } from '../icons.tsx';
import { Btn, Chips, Slider, Toggle } from '../kit.tsx';
import { usePhone } from '../phone.ts';
import { act, addClip, editClip, get, importFiles, player, redo, select, set, settle, undo, usePlaying, useStore, useTime } from '../store.ts';
import { Stage } from '../stage/Stage.tsx';
import { Transport } from '../stage/Transport.tsx';
import { Stickers } from '../panels/Stickers.tsx';
import { openTab, pickFiles } from '../timeline/actions.ts';
import { SpaceStage, seat } from './SpaceStage.tsx';
import { farOf, holdsAt, lookAt, putFar } from './place.ts';
import { change, closeSpace, footNow, footages, openSpace, putAt, ready, say, sceneFor, stopWork, things, useSpace, workOut } from './space.ts';
import './space.css';

/** The switch at the top of the editor and of this window. */
export const SpaceSwitch = ({ on }: { on: boolean }) => (
  <div className="sp-switch" role="tablist" aria-label="Window"><button type="button" role="tab" aria-selected={!on} className={on ? '' : 'on'} onClick={() => on && closeSpace()}>Edit</button><button type="button" role="tab" aria-selected={on} className={on ? 'on' : ''} onClick={() => !on && openSpace()}><Icon n="space" s={17} />3D space</button></div>
);

const nameOf = (c: Clip) => (c.kind === 'text' ? c.text?.text.split('\n')[0].slice(0, 18) || 'Text' : c.kind === 'sticker' ? (c.sticker?.startsWith('shape:') ? 'Shape' : c.sticker!) : assetOf(get().project, c)?.name.slice(0, 18) ?? 'Picture');
const iconOf = (c: Clip) => (c.kind === 'text' ? 'text' : c.kind === 'sticker' ? 'stickers' : 'media');
const sec = (v: number) => (v < 60 ? `about ${Math.max(1, Math.round(v))} s left` : `about ${Math.round(v / 60)} min left`);

const addText = () => { addClip(newClip('text', { text: { ...DEFAULT_TEXT } })); };
const addPicture = async () => { const fs = await pickFiles('image/*', false); if (!fs.length) return; const [a] = await importFiles(fs); if (a && a.kind !== 'audio') addClip(clipFromAsset(a)); };

const Adding = () => {
  const open = useSpace((q) => q.add);
  return <>
    <p className="sp-hint">Tap a place in the picture, then choose what to put there.</p>
    <div className="sp-add"><button type="button" onClick={addText}><Icon n="text" />Text</button><button type="button" onClick={() => void addPicture()}><Icon n="media" />Picture</button><button type="button" aria-pressed={open === 'sticker'} className={open === 'sticker' ? 'on' : ''} onClick={() => say({ add: open === 'sticker' ? null : 'sticker' })}><Icon n="stickers" />Sticker or shape</button></div>
    {open === 'sticker' && <Stickers />}
  </>;
};

const Thing = ({ c, f, foot }: { c: Clip; f: SceneFile; foot: Clip }) => {
  const p = get().project, l = lookAt(p, f, foot, player.time, 0.5, 0.5), sp = c.space!, deep = !!l && f.shots[l.shot]?.kind === 'moves', far = l ? farOf(f, sp, l) : 0;
  const stand = (on: typeof sp.stand) => { const s = seat(c); if (on === sp.stand || !s) return; const foot = on === 'ground' && sp.stand === 'wall'; /* what stands upright touches the ground with its foot */ putAt(c.id, foot ? (s.at[2][0] + s.at[3][0]) / 2 : s.mid[0], foot ? (s.at[2][1] + s.at[3][1]) / 2 : s.mid[1], on); };
  return <>
    {c.kind === 'text' && <textarea className="sp-words" rows={2} aria-label="Words" placeholder="Type your words" dir="auto" value={c.text!.text} onFocus={(e) => { if (c.text!.text === DEFAULT_TEXT.text) e.currentTarget.select(); }} onChange={(e) => { const v = e.target.value; editClip(c.id, (q) => { q.text!.text = v; }, 'type'); }} onBlur={settle} onKeyDown={(e) => e.stopPropagation()} />}
    <Chips items={[{ id: 'wall', name: 'Upright' }, { id: 'ground', name: 'On the ground' }, { id: 'free', name: 'Free' }]} value={sp.stand} onChange={stand} />
    <Slider label="Size" value={c.scale} min={0.1} max={4} reset={1} onChange={(v) => change(c.id, (_, q) => { q.scale = v; }, 'space-scale')} />
    <Slider label="Turn" value={c.rotation} min={-180} max={180} step={1} reset={0} fmt={(v) => `${Math.round(v)}°`} parse={parseFloat} onChange={(v) => change(c.id, (_, q) => { q.rotation = v; }, 'space-turn')} />
    <Slider label="Swing left or right" value={sp.swing ?? 0} min={-85} max={85} step={1} reset={0} fmt={(v) => `${Math.round(v)}°`} parse={parseFloat} onChange={(v) => change(c.id, (s) => { s.swing = v; }, 'space-swing')} />
    {deep && <Slider label="Nearer or farther" value={far + 3} min={0} max={6} fmt={(v) => String(Math.round((v / 6) * 100))} parse={(s) => (parseFloat(s) * 6) / 100} onChange={(v) => l && change(c.id, (s) => { s.at = putFar(f, s, l, v - 3); delete s.hold; }, 'space-far')} />}
    <Toggle label="People walk in front" hint={foot.matte ? 'What you cut out of this clip stays in front.' : 'Found by itself. Cut the person out first for clean edges.'} value={!!sp.behind} onChange={(v) => { settle(); change(c.id, (s) => { s.behind = v; }); }} />
    <div className="sp-row"><Btn icon="plus" onClick={() => select(null)}>Add another</Btn><Btn icon="brush" onClick={() => { closeSpace(); select(c.id); if (c.kind === 'text') openTab('text'); else openTab('basic'); }}>Look and moves</Btn><Btn icon="trash" kind="danger" title="Delete" onClick={act.remove} /></div>
  </>;
};

const Tools = () => {
  useTime(); const playing = usePlaying(), p = useStore((s) => s.project), sel = useStore((s) => s.sel.at(-1)); useSpace((q) => q.n);
  const job = useSpace((q) => q.job), wrong = useSpace((q) => q.wrong), hand = useSpace((q) => q.foot), foot = footNow(p), f = sceneFor(foot), all = footages(p), mine = things(p, foot), c = mine.find((q) => q.id === sel) ?? null, l = foot && f ? lookAt(p, f, foot, player.time, 0.5, 0.5) : null;
  const pick = all.length > 1 && !job && <div className="sp-clips" role="group" aria-label="Clip">{all.map((q, i) => <button type="button" key={q.id} className={foot?.id === q.id ? 'on' : ''} aria-pressed={foot?.id === q.id} onClick={() => { say({ foot: hand === q.id ? null : q.id, wrong: '' }); if (player.time < q.start || player.time >= clipEnd(q)) player.seek(q.start + 1e-3); }}>{ready(q) && <Icon n="check" s={15} />}Clip {i + 1}</button>)}</div>;
  if (job) return <div className="sp-work" role="status"><h3>Working out the camera</h3><div className="sp-bar"><i style={{ width: `${Math.max(2, job.at * 100)}%` }} /></div><p>{Math.round(job.at * 100)}%{job.left !== null ? `, ${sec(job.left)}` : ''}. Only once for this clip.</p><Btn onClick={stopWork}>Cancel</Btn></div>;
  if (!foot) return <>{pick}<p className="sp-hint">There is no video at this moment. Choose a clip, or move to one.</p></>;
  if (!f || !ready(foot)) return <>{pick}<div className="sp-work"><h3>{f ? 'This clip shows more than before' : 'Put things into the scene of this clip'}</h3><p>{wrong || (f ? 'The camera has to be worked out for the new part too.' : 'Text and pictures then stay where you put them while the camera moves. First, the way the camera moved is worked out, on this device.')}</p><Btn kind="primary" icon="space" onClick={() => void workOut(foot)}>{wrong ? 'Try again' : 'Work out the camera'}</Btn></div></>;
  const lost = l && !holdsAt(f, l), kind = l ? f.shots[l.shot]?.kind : 'moves';
  return <>
    {pick}
    {lost && !playing && <p className="sp-hint warn">The picture shakes or blurs too much at this moment. Move to another one to place things.</p>}
    {!lost && kind === 'turns' && !c && <p className="sp-hint">The camera only turns here, so distances cannot be told. Things still stay in place.</p>}
    {mine.length > 0 && <div className="sp-clips" role="group" aria-label="In this scene">{mine.map((q) => <button type="button" key={q.id} className={q.id === c?.id ? 'on' : ''} aria-pressed={q.id === c?.id} onClick={() => { select(q.id); if (player.time < q.start || player.time >= clipEnd(q)) player.seek(q.start + 1e-3); }}><Icon n={iconOf(q)} s={16} />{nameOf(q)}</button>)}</div>}
    {c ? <Thing c={c} f={f} foot={foot} /> : <Adding />}
  </>;
};

export const SpaceWindow = () => {
  const phone = usePhone(), can = useStore((s) => (s.past.length ? 1 : 0) + (s.future.length ? 2 : 0));
  // A panel of the normal editor that something asked for has no place here.
  const sheet = useStore((s) => s.sheet); useEffect(() => { if (sheet?.startsWith('i:')) set({ sheet: null }); }, [sheet]);
  return (
    <div className={`sp ${phone ? 'small' : 'wide'}`}>
      <header className="top"><SpaceSwitch on /><span className="grow" />{!phone && <><Btn icon="undo" title="Undo" disabled={!(can & 1)} onClick={undo} /><Btn icon="redo" title="Redo" disabled={!(can & 2)} onClick={redo} /></>}<Btn kind="accent" onClick={closeSpace}>Done</Btn></header>
      <main className="mid"><Stage /><SpaceStage /></main>
      <Transport />
      <section className="sp-tools"><Tools /></section>
    </div>
  );
};
