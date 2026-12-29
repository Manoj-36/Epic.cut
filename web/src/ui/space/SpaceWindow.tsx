// The 3D text window: a place of its own beside the normal editor. The clip above, and below it one step at a time: scan the video, mark
// points, make a surface or put a text there, set how it looks and lies. The phone has the tools under the picture, the desktop beside it.
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type Clip, type Space, assetOf, clipEnd, DEFAULT_TEXT } from '../../core/model.ts';
import { clipFromAsset } from '../../core/ops.ts';
import { type SceneFile, slipped } from '../../core/space.ts';
import { isSurface, onSame, setSize, sizeOf, surfaceOf } from '../../core/surface.ts';
import { Icon } from '../icons.tsx';
import { WorkFace } from '../work.tsx';
import { Btn, Chips, Slider, Swatch, Tabs, Toggle } from '../kit.tsx';
import { usePhone } from '../phone.ts';
import { act, addClip, canStep, editClip, get, hold, importFiles, player, redo, select, set, settle, undo, usePlaying, useStore, useTime } from '../store.ts';
import { Stage } from '../stage/Stage.tsx';
import { Transport } from '../stage/Transport.tsx';
import { Stickers } from '../panels/Stickers.tsx';
import { openTab, pickFiles } from '../timeline/actions.ts';
import { SpaceStage, seat } from './SpaceStage.tsx';
import { LayerTab } from '../panels/inspect/Layer.tsx';
import { holdsAt, lookAt, moveTo, movedBy } from './place.ts';
import { addText, change, changeSheet, closeSpace, createSurface, footNow, footages, holdAgain, openSpace, putAt, ready, say, sceneFor, stopWork, things, unmark, useSpace, workOut } from './space.ts';
import './space.css';

/** The switch at the top of the editor and of this window. */
export const SpaceSwitch = ({ on }: { on: boolean }) => (
  <div className="sp-switch" role="tablist" aria-label="Window"><button type="button" role="tab" aria-selected={!on} className={on ? '' : 'on'} onClick={() => on && closeSpace()}>Edit</button><button type="button" role="tab" aria-selected={on} className={on ? 'on' : ''} onClick={() => !on && openSpace()}><Icon n="space" s={17} />3D text</button></div>
);

const nameOf = (c: Clip) => (isSurface(c) ? 'Surface' : c.kind === 'text' ? c.text?.text.split('\n')[0].slice(0, 18) || 'Text' : c.kind === 'sticker' ? (c.sticker?.startsWith('shape:') ? 'Shape' : c.sticker!) : assetOf(get().project, c)?.name.slice(0, 18) ?? 'Picture');
const iconOf = (c: Clip) => (isSurface(c) ? 'surface' : c.kind === 'text' ? 'text' : c.kind === 'sticker' ? 'stickers' : 'media');
const sec = (v: number) => (v < 60 ? `about ${Math.max(1, Math.round(v))} s left` : `about ${Math.round(v / 60)} min left`);

const addPicture = async () => { const fs = await pickFiles('image/*', false); if (!fs.length) return; const [a] = await importFiles(fs); if (a && a.kind !== 'audio') addClip(clipFromAsset(a)); };

/** Three things to put down. On a surface the text is the blue one, since that is what is made there. */
const Adding = ({ on }: { on?: boolean }) => {
  const open = useSpace((q) => q.add);
  return <>
    <div className="sp-add"><button type="button" className={on ? 'make' : ''} onClick={addText}><Icon n="text" />{on ? 'Add text' : 'Text'}</button><button type="button" onClick={() => void addPicture()}><Icon n="media" />Picture</button><button type="button" aria-pressed={open === 'sticker'} className={open === 'sticker' ? 'on' : ''} onClick={() => say({ add: open === 'sticker' ? null : 'sticker' })}><Icon n="stickers" />Sticker</button></div>
    {open === 'sticker' && <Stickers />}
  </>;
};

/** Nothing is chosen: marking points, and what can be made from them. */
const Marking = ({ any }: { any: boolean }) => {
  const n = useSpace((q) => q.marks.length), spot = useSpace((q) => !!q.spot), t = useSpace((q) => q.target), off = t?.off.size ?? 0;
  if (!n && !spot) return <div className="sp-how"><p><b>Tap points that lie on one flat thing</b>, such as the ground, a wall or a door. Or draw a loop around them.</p>{!any && <p>Bright blue points are the surest, yellow ones the least sure.</p>}</div>;
  return <>
    <div className="sp-line"><p role="status"><b>{spot ? 'A place is marked' : n === 1 ? '1 point marked' : `${n} points marked`}</b>{t?.flat && !spot && n < 3 ? '. Three or more are more exact.' : ''}</p><Btn small icon="close" onClick={unmark}>Clear</Btn></div>
    {!t && <p className="sp-hint warn">No surface was found here. Mark other points.</p>}
    {t && !t.flat && <p className="sp-hint warn">These points do not lie on one flat surface. {off === 0 ? 'Mark' : off === 1 ? 'The red one is off it. Tap it to unmark it, or mark' : 'The red ones are off it. Tap them to unmark them, or mark'} points that are closer together.</p>}
    {!!t?.flat && off > 0 && <p className="sp-hint">{off === 1 ? 'The red one lies off the surface and is left out.' : `The ${off} red ones lie off the surface and are left out.`}</p>}
    {t?.flat && t.far && <p className="sp-hint">This is far away, so the surface faces you.</p>}
    {t && <><button type="button" className="sp-make" onClick={createSurface}><Icon n="surface" />Create surface</button><p className="sp-or">Or without a surface</p><Adding /></>}
  </>;
};

const COLORS = ['#ffffff', '#141414', '#2b6cf0', '#ff6a3d', '#ffd23f', '#3fcf8e', '#c64c84'];
const degrees = { step: 1, reset: 0, fmt: (v: number) => `${Math.round(v)}°`, parse: parseFloat };

type Way = { v: number; min: number; max: number; set: (v: number) => void };
/** Three sliders, X, Y and Z, that move or tilt something. A tap on the arrow puts all three back. */
const Three = ({ name, of, say: [x, y, z], turn }: { name: 'Move' | 'Tilt'; of: Way[]; say: [string, string, string]; turn?: boolean }) => <div className="sp-three" role="group" aria-label={name}>
  <div className="sp-line"><h3>{name}</h3>{of.some((w) => Math.abs(w.v) > 1e-3) && <Btn small icon="undo" title={name === 'Move' ? 'Back to where it was put' : 'No tilt'} onClick={() => { hold(); of.forEach((w) => w.set(0)); settle(); }} />}</div>
  {of.map((w, i) => <Slider key={i} label={`${name} ${'XYZ'[i]}`} extra={<small>{[x, y, z][i]}</small>} value={w.v} min={w.min} max={w.max} {...(turn ? degrees : { step: 0.005, reset: 0 })} onChange={w.set} />)}
</div>;
const round = (v: number) => Math.round(v * 1000) / 1000;
/**
 * Where something is and how it is tilted, along X, Y and Z. What lies on a surface goes along that surface and off it, and tilts against it.
 * A surface with all that is on it, or a thing without one, goes along the scene's own directions.
 */
const Place = ({ c, f, only }: { c: Clip; f: SceneFile; only?: 'move' | 'tilt' }) => {
  const p = get().project, sp = c.space!, wide = p.width / p.height, again = useRef(0), id = c.id; useEffect(() => () => clearTimeout(again.current), []);
  const own = !!sp.on && !isSurface(c), tilt = (k: string, v: number, set: (s: Space, w: number) => void): Way => ({ v, min: -180, max: 180, set: (w) => changeSheet(id, (s) => set(s, w), `space-${k}`) }), mine = (k: string, v: number, min: number, max: number, set: (s: Space, q: Clip, w: number) => void): Way => ({ v, min, max, set: (w) => change(id, (s, q) => set(s, q, w), `space-${k}`) });
  const flat = mine('turn', c.rotation, -180, 180, (_, q, v) => { q.rotation = v; }), tip = (i: 0 | 1) => mine(`tip${i}`, sp.tip?.[i] ?? 0, -180, 180, (s, _, v) => { const t: [number, number] = [...(s.tip ?? [0, 0])]; t[i] = v; if (t[0] || t[1]) s.tip = t; else delete s.tip; });
  const m = own ? null : movedBy(f, sp), far = (i: 0 | 1 | 2): Way => ({ v: round(m!.by[i]), min: i === 2 ? -6 : -3, max: i === 2 ? round(m!.near) : 3, set: (v) => { changeSheet(id, (s) => moveTo(f, s, i, v), `space-move${i}`); clearTimeout(again.current); again.current = window.setTimeout(() => holdAgain(id), 500); } });
  return <>
    {only === 'tilt' ? null : own ? <Three name="Move" say={['left, right', 'down, up', 'off the surface']} of={[mine('x', c.x, -1.5, 1.5, (_, q, v) => { q.x = v; }), mine('y', -c.y / wide, -1.5, 1.5, (_, q, v) => { q.y = -v * wide; }), mine('z', sp.lift ?? 0, -1, 1, (s, _, v) => { if (v) s.lift = v; else delete s.lift; })]} />
      : m && <Three name="Move" say={['left, right', 'down, up', 'farther, nearer']} of={[far(0), far(1), far(2)]} />}
    {only !== 'move' && <Three name="Tilt" turn say={['back, forward', 'left, right', 'round']} of={own ? [tip(0), tip(1), flat] : [tilt('lean', sp.lean ?? 0, (s, v) => { s.lean = v; }), tilt('swing', sp.swing ?? 0, (s, v) => { s.swing = v; }), isSurface(c) ? tilt('spin', sp.spin ?? 0, (s, v) => { s.spin = v; }) : flat]} />}
  </>;
};
type Part = 'own' | 'move' | 'tilt' | 'layer';
/** The settings of what is chosen. A computer has room for all of them under each other; a phone shows one part at a time, so that the picture stays large. */
const Parts = ({ c, f, foot, name, own, size }: { c: Clip; f: SceneFile; foot: Clip; name: string; own: ReactNode; size?: ReactNode }) => {
  const [at, setAt] = useState<Part>('own'); if (!usePhone()) return <>{own}{size}<Place c={c} f={f} /><Order c={c} /><Behind c={c} foot={foot} /></>;
  return <><Tabs items={[{ id: 'own', name, icon: iconOf(c) }, { id: 'move', name: 'Move', icon: 'move' }, { id: 'tilt', name: 'Tilt', icon: 'space' }, { id: 'layer', name: 'Layer', icon: 'raise' }]} value={at} onChange={setAt} />
    {at === 'own' ? own : at === 'layer' ? <><Behind c={c} foot={foot} /><LayerTab c={c} /></> : <><Place c={c} f={f} only={at} />{at === 'move' && size}</>}</>;
};
/** Which layer is in front, folded away until it is asked for. */
const Order = ({ c }: { c: Clip }) => { const [open, setOpen] = useState(false); return <div className="sp-order"><button type="button" className="sp-fold" aria-expanded={open} onClick={() => setOpen(!open)}><Icon n="raise" s={19} /><span>Layer</span><small>What is in front of what</small><Icon n={open ? 'down' : 'next'} s={16} /></button>{open && <LayerTab c={c} />}</div>; };
const Behind = ({ c, foot }: { c: Clip; foot: Clip }) => <Toggle label="People walk in front" hint={foot.matte ? 'What you cut out of this clip stays in front.' : 'Found by itself. Cut the person out first for clean edges.'} value={!!c.space!.behind} onChange={(v) => { settle(); changeSheet(c.id, (s) => { s.behind = v; }); }} />;

const Surface = ({ c, f, foot }: { c: Clip; f: SceneFile; foot: Clip }) => {
  const p = useStore((s) => s.project), [w, h] = sizeOf(p, c), on = onSame(p, c).length - 1, size = (W: number, H: number, k: string) => editClip(c.id, (q) => setSize(p, q, W, H), k);
  return <Parts key={c.id} c={c} f={f} foot={foot} name="Surface" own={<>
    <Adding on />
    <div className="px-colors sp-colors" role="group" aria-label="Colour of the surface">{COLORS.map((k) => <button type="button" key={k} className={`px-dot${k === c.solid ? ' on' : ''}`} style={{ background: k }} aria-label={`Colour ${k}`} aria-pressed={k === c.solid} onClick={() => { editClip(c.id, (q) => { q.solid = k; }); settle(); }} />)}<Swatch label="" value={c.solid!} onChange={(v) => editClip(c.id, (q) => { q.solid = v; }, 'space-colour')} /></div>
    <Toggle label="Show the surface" hint={on ? 'Off, only what lies on it is seen.' : undefined} value={!c.off} onChange={(v) => { settle(); editClip(c.id, (q) => { if (v) delete q.off; else q.off = true; }); settle(); }} />
    <Slider label="See-through" value={1 - c.opacity} min={0} max={1} reset={0.1} onChange={(v) => editClip(c.id, (q) => { q.opacity = 1 - v; }, 'space-op')} />
    <Slider label="Round corners" value={c.mask.round ?? 0} min={0} max={1} reset={0.12} onChange={(v) => editClip(c.id, (q) => { q.mask = { ...q.mask, round: v }; }, 'space-round')} />
    <Slider label="Width" value={w} min={0.05} max={3} onChange={(v) => size(v, h, 'space-w')} />
    <Slider label="Height" value={h} min={0.05} max={3} onChange={(v) => size(w, v, 'space-h')} />
    <div className="sp-row"><Btn icon="trash" kind="danger" onClick={act.remove}>Delete surface</Btn></div>
  </>} />;
};

const Thing = ({ c, f, foot }: { c: Clip; f: SceneFile; foot: Clip }) => {
  const p = useStore((s) => s.project), sp = c.space!, under = surfaceOf(p, c);
  const stand = (on: typeof sp.stand) => { const s = seat(c); if (on === sp.stand || !s) return; const foot = on === 'ground' && sp.stand === 'wall' && sp.foot; /* what stands upright touches the ground with its foot */ putAt(c.id, foot ? (s.at[2][0] + s.at[3][0]) / 2 : s.mid[0], foot ? (s.at[2][1] + s.at[3][1]) / 2 : s.mid[1], on); };
  const words = c.kind === 'text' && <textarea className="sp-words" rows={2} aria-label="Words" placeholder="Type your words" dir="auto" value={c.text!.text} onFocus={(e) => { if (c.text!.text === DEFAULT_TEXT.text) e.currentTarget.select(); }} onChange={(e) => { const v = e.target.value; editClip(c.id, (q) => { q.text!.text = v; }, 'type'); }} onBlur={settle} onKeyDown={(e) => e.stopPropagation()} />;
  return <Parts key={c.id} c={c} f={f} foot={foot} name={c.kind === 'text' ? 'Text' : c.kind === 'sticker' ? 'Sticker' : 'Picture'} own={<>
    {words}
    <div className="sp-row"><Btn icon="brush" onClick={() => { closeSpace(); select(c.id); if (c.kind === 'text') openTab('text'); else openTab('basic'); }}>Look and moves</Btn>{sp.on && <Btn onClick={() => { const s = under ?? c; select(s.id); addText(); }}>Add text</Btn>}<Btn icon="trash" kind="danger" title="Delete" onClick={act.remove} /></div>
    {!sp.on && <Chips items={[{ id: 'wall', name: 'Upright' }, { id: 'ground', name: 'On the ground' }, { id: 'free', name: 'Free' }]} value={sp.stand} onChange={stand} />}
  </>} size={<Slider label="Size" value={c.scale} min={0.03} max={4} reset={1} onChange={(v) => change(c.id, (_, q) => { q.scale = v; }, 'space-scale')} />} />;
};

const Tools = () => {
  // Another thing is chosen: its settings begin at the top, and its button in the row is in sight.
  const top = useRef<HTMLSpanElement>(null), chosen = useStore((s) => s.sel.at(-1) ?? ''); useEffect(() => { const e = top.current?.parentElement; if (!e) return; e.scrollTop = 0; const r = e.querySelector<HTMLElement>('.sp-mine'), b = r?.querySelector<HTMLElement>('.on'); if (r && b) r.scrollLeft = b.offsetLeft - (r.clientWidth - b.offsetWidth) / 2; }, [chosen]);
  useTime(); const playing = usePlaying(), p = useStore((s) => s.project), sel = useStore((s) => s.sel.at(-1)); useSpace((q) => q.n);
  const job = useSpace((q) => q.job), wrong = useSpace((q) => q.wrong), hand = useSpace((q) => q.foot), foot = footNow(p), f = sceneFor(foot), all = footages(p), mine = things(p, foot), c = mine.find((q) => q.id === sel) ?? null, l = foot && f ? lookAt(p, f, foot, player.time, 0.5, 0.5) : null;
  const pick = all.length > 1 && !job && <div className="sp-clips" role="group" aria-label="Clip">{all.map((q, i) => <button type="button" key={q.id} className={foot?.id === q.id ? 'on' : ''} aria-pressed={foot?.id === q.id} onClick={() => { say({ foot: hand === q.id ? null : q.id, wrong: '' }); if (player.time < q.start || player.time >= clipEnd(q)) player.seek(q.start + 1e-3); }}>{ready(q) && <Icon n="check" s={15} />}Clip {i + 1}</button>)}</div>;
  if (job) return <div className="sp-work"><WorkFace say="Scanning your video" at={job.at} note={`${job.left !== null ? `${sec(job.left)}. ` : ''}Only once for this clip.`} /><Btn onClick={stopWork}>Cancel</Btn></div>;
  if (!foot) return <>{pick}<p className="sp-hint">There is no video at this moment. Choose a clip, or move to one.</p></>;
  if (!f || !ready(foot)) return <>{pick}<div className="sp-work"><h3>{f ? (slipped(f) ? 'Scan this clip once more' : 'This clip shows more than before') : 'Text that stays in the scene'}</h3><p>{wrong || (f ? (slipped(f) ? 'The scan got better: your text then stays for the whole clip and does not shake. What you made stays.' : 'The new part has to be scanned too.') : 'The scan finds points on the things in your video. You mark some, and your text lies there while the camera moves.')}</p><button type="button" className="sp-make" onClick={() => void workOut(foot)}><Icon n="points" />{wrong ? 'Try again' : 'Scan the video'}</button></div></>;
  const lost = l && !holdsAt(f, l), kind = l ? f.shots[l.shot]?.kind : 'moves';
  return <><span ref={top} hidden />
    {pick}
    {mine.length > 0 && <div className="sp-clips sp-mine" role="group" aria-label="In this scene"><button type="button" className={c ? '' : 'on'} aria-pressed={!c} onClick={() => select(null)}><Icon n="points" s={16} />Points</button>{mine.map((q) => <button type="button" key={q.id} className={`${q.id === c?.id ? 'on' : ''}${q.off ? ' off' : ''}`} aria-pressed={q.id === c?.id} onClick={() => { select(q.id); if (player.time < q.start || player.time >= clipEnd(q)) player.seek(q.start + 1e-3); }}><Icon n={iconOf(q)} s={16} />{nameOf(q)}</button>)}</div>}
    {lost && !playing && <p className="sp-hint warn">The picture shakes or blurs too much at this moment. Move to another one to mark points.</p>}
    {!lost && kind !== 'moves' && !c && <p className="sp-hint">The camera does not move from its place here, so distances cannot be told. Surfaces face you, and still stay in place.</p>}
    {c ? isSurface(c) ? <Surface c={c} f={f} foot={foot} /> : <Thing c={c} f={f} foot={foot} /> : !lost && <Marking any={mine.length > 0} />}
  </>;
};

export const SpaceWindow = () => {
  const phone = usePhone(), can = useStore(canStep);
  // A panel of the normal editor that something asked for has no place here.
  const sheet = useStore((s) => s.sheet); useEffect(() => { if (sheet?.startsWith('i:')) set({ sheet: null }); }, [sheet]);
  return (
    <div className={`sp ${phone ? 'small' : 'wide'}`}>
      <header className="top"><SpaceSwitch on /><span className="grow" />{!phone && <><Btn icon="undo" title="Undo" disabled={!(can & 1)} onClick={undo} /><Btn icon="redo" title="Redo" disabled={!(can & 2)} onClick={redo} /></>}<button type="button" className="go sp-done" onClick={closeSpace}>Done</button></header>
      <main className="mid"><Stage /><SpaceStage /></main>
      <Transport />
      <section className="sp-tools"><Tools /></section>
    </div>
  );
};
