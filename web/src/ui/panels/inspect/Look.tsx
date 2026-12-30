// Colour adjustments, masks, colour key and background removal.
import { useState } from 'react';
import { type Adjust, type Asset, type Clip, type KfProp, type MaskShape, ZERO_ADJUST, assetOf, clamp, findClip, keyed, newTrack, retime, uid } from '../../../core/model.ts';
import { clipFromAsset, setProp } from '../../../core/ops.ts';
import { pasteLook } from '../../../core/look.ts';
import { Btn, Section, Slider, Swatch, Toggle } from '../../kit.tsx';
import { edit, get, select, set, settle, toast, useStore } from '../../store.ts';
import { Glyph, Hint, KeyBar, KeySlider, change, localOf, once, useLocal } from './shared.tsx';
import { Colours, Curves, type GradeTab, GradeTabs, Tables, Wheels } from '../../edit/Grade.tsx';
import { Compare } from '../fx/Compare.tsx';
import { autoColour } from '../fx/auto.ts';
import { Presets } from './Presets.tsx';
import { Icon } from '../../icons.tsx';
import { AssetPic } from './AssetPic.tsx';
import { CutTool } from '../../track/cut.tsx';

const ADJ: { id: keyof Adjust; name: string; one?: boolean }[] = [ // the order people know from other editors
  { id: 'bright', name: 'Brightness' }, { id: 'contrast', name: 'Contrast' }, { id: 'saturation', name: 'Saturation' }, { id: 'exposure', name: 'Exposure' }, { id: 'sharpen', name: 'Sharpen', one: true }, { id: 'highlights', name: 'Highlights' }, { id: 'shadows', name: 'Shadows' },
  { id: 'whites', name: 'Whites' }, { id: 'blacks', name: 'Blacks' }, { id: 'brilliance', name: 'Brilliance' }, { id: 'temp', name: 'Temp' }, { id: 'tint', name: 'Hue' }, { id: 'fade', name: 'Fade', one: true }, { id: 'vignette', name: 'Vignette', one: true }, { id: 'grain', name: 'Grain', one: true }, { id: 'clarity', name: 'Clarity' },
];
const seen = (c: Clip) => c.kind !== 'audio';
let lastTab: GradeTab = 'basic';
const SMART = [{ id: 'all', name: 'Auto adjust', icon: 'wand' }, { id: 'color', name: 'Color correction', icon: 'adjust' }] as const;
/** What the app sets from the picture itself, each with a strength. Tapping one again takes it off. */
const Smart = ({ c }: { c: Clip }) => {
  const [busy, setBusy] = useState('');
  if (c.kind !== 'video' && c.kind !== 'image') return null;
  const pic = (q: Clip) => q.kind === 'video' || q.kind === 'image', set = (q: Clip, id: 'all' | 'color', v: number | undefined) => { if (!q.auto) return; const a = { ...q.auto, [id]: v }; if (a.all === undefined && a.color === undefined) delete q.auto; else q.auto = a; };
  const tap = async (id: 'all' | 'color') => {
    if (c.auto?.[id] !== undefined) { once((q) => set(q, id, undefined), pic); return; }
    setBusy(id); try { if (!(await autoColour([...get().sel], id))) toast('This picture could not be read yet. Try again in a moment.'); } finally { setBusy(''); }
  };
  return (
    <>
      <div className="px-smart">{SMART.map((x) => <button type="button" key={x.id} className={c.auto?.[x.id] !== undefined ? 'on' : ''} aria-pressed={c.auto?.[x.id] !== undefined} disabled={!!busy} onClick={() => void tap(x.id)}><Icon n={x.icon} s={20} /><span>{busy === x.id ? 'Looking at the picture' : x.name}</span></button>)}</div>
      {SMART.map((x) => c.auto?.[x.id] !== undefined && <Slider key={x.id} label={x.name} value={c.auto[x.id]!} min={0} max={1} reset={1} onChange={(v) => change((q) => set(q, x.id, v), `auto${x.id}`, pic)} />)}
    </>
  );
};

export const AdjustTab = ({ c }: { c: Clip }) => {
  const [tab, setTab] = useState(lastTab), dirty = Object.values(c.adjust).some(Boolean) || Object.keys(c.kf).some((k) => k.startsWith('adjust')), some = dirty || !!c.grade || !!c.auto;
  const all = () => { let n = 0; edit((p) => { for (const t of p.tracks) for (const q of t.clips) if (q.kind === 'video' || q.kind === 'image') { if (q.id !== c.id) { const { filter, filterAmount } = q, keys = q.kf.filterAmount; pasteLook(c, q, ['colour']); q.filter = filter; q.filterAmount = filterAmount; if (keys) q.kf.filterAmount = keys; else delete q.kf.filterAmount; } n++; } }); settle(); toast(n === 1 ? 'Applied to 1 clip' : `Applied to ${n} clips`); };
  return (
    <>
      <div className="px-line px-acts"><Btn small disabled={!some} onClick={() => once((q) => { q.adjust = { ...ZERO_ADJUST }; delete q.auto; delete q.grade; delete q.adjustAmount; for (const k of Object.keys(q.kf)) if (k.startsWith('adjust')) delete q.kf[k as KfProp]; }, seen)}>Reset</Btn><span className="grow" />{some && <Compare id={c.id} part="colour" />}{c.kind !== 'fx' && <Btn small icon="copy" onClick={all}>Apply to all</Btn>}</div>
      <GradeTabs value={tab} onChange={(t) => { lastTab = t; setTab(t); }} />
      {tab === 'wheels' && <Wheels c={c} />}{tab === 'curves' && <Curves c={c} />}{tab === 'colours' && <Colours c={c} />}{tab === 'table' && <Tables c={c} />}{tab === 'presets' && <Presets c={c} />}
      {tab === 'basic' && <Smart c={c} />}
      {tab !== 'presets' && <KeyBar c={c} />}
      {tab === 'basic' && ADJ.map((a) => <KeySlider key={a.id} c={c} prop={`adjust.${a.id}`} label={a.name} min={a.one ? 0 : -1} max={1} reset={0} still={0.015} back />)}
      {some && tab !== 'presets' && <><KeySlider c={c} prop="adjustAmount" label="Strength of all of this" min={0} max={1} reset={1} /></>}
    </>
  );
};

const SHAPES: { id: MaskShape; name: string }[] = [{ id: 'none', name: 'None' }, { id: 'linear', name: 'Split' }, { id: 'mirror', name: 'Filmstrip' }, { id: 'circle', name: 'Circle' }, { id: 'rect', name: 'Rectangle' }, { id: 'heart', name: 'Heart' }, { id: 'star', name: 'Star' }];
export const MaskTab = ({ c }: { c: Clip }) => {
  const editing = useStore((s) => s.mode === 'mask'), m = c.mask, on = m.shape !== 'none', box = !['none', 'linear'].includes(m.shape), at = useLocal(c), mw = keyed(c, 'maskW', at), mh = keyed(c, 'maskH', at);
  return (
    <>
      <div className="px-shapes">{SHAPES.map((s) => <button type="button" key={s.id} className={m.shape === s.id ? 'on' : ''} aria-pressed={m.shape === s.id} onClick={() => { once((q) => { q.mask.shape = s.id; }); set({ mode: s.id === 'none' ? 'none' : 'mask' }); }}><Glyph n={`m_${s.id}`} s={26} /><span>{s.name}</span></button>)}</div>
      {!on && <Hint>Show only part of the picture. Pick a shape, then drag it on the picture.</Hint>}
      {on && <>
        <div className="px-line"><Btn icon={editing ? 'check' : 'mask'} on={editing} onClick={() => set({ mode: editing ? 'none' : 'mask' })}>{editing ? 'Done moving' : 'Move on picture'}</Btn><span className="grow" /><Btn kind="ghost" onClick={() => once((q) => { Object.assign(q.mask, { x: 0, y: 0, w: 0.6, h: 0.6, rotation: 0, feather: 0.05, invert: false }); for (const k of ['maskX', 'maskY', 'maskW', 'maskH', 'maskR', 'maskF'] as const) delete q.kf[k]; })}>Reset</Btn></div>
        <KeyBar c={c} />
        <KeySlider c={c} prop="maskX" label="Left to right" min={-1} max={1} reset={0} />
        <KeySlider c={c} prop="maskY" label="Up and down" min={-1} max={1} reset={0} />
        <KeySlider c={c} prop="maskF" label="Soft edge" min={0} max={1} reset={0.05} />
        {box && <Slider label="Size" value={m.shape === 'mirror' ? mh : Math.max(mw, mh)} min={0.05} max={2} reset={0.6} onChange={(v) => change((q) => { const l = localOf(q), w = keyed(q, 'maskW', l), h = keyed(q, 'maskH', l), k = v / Math.max(0.01, q.mask.shape === 'mirror' ? h : Math.max(w, h)); setProp(q, 'maskW', clamp(w * k, 0.02, 3), l); setProp(q, 'maskH', clamp(h * k, 0.02, 3), l); }, 'msize')} />}
        {box && m.shape !== 'mirror' && <KeySlider c={c} prop="maskW" label="Width" min={0.05} max={2} reset={0.6} />}
        {box && m.shape !== 'mirror' && <KeySlider c={c} prop="maskH" label="Height" min={0.05} max={2} reset={0.6} />}
        {m.shape === 'rect' && <Slider label="Round corners" value={m.round ?? 0} min={0} max={1} reset={0} onChange={(v) => change((q) => { if (v) q.mask.round = v; else delete q.mask.round; }, 'mround')} />}
        <KeySlider c={c} prop="maskR" label="Rotation" min={-180} max={180} step={1} reset={0} fmt={(v) => `${Math.round(v)}°`} parse={parseFloat} />
        <Toggle label="Invert" hint="Hide the inside instead." value={m.invert} onChange={(v) => once((q) => { q.mask.invert = v; })} />
      </>}
    </>
  );
};

export const ChromaTab = ({ c }: { c: Clip }) => {
  const picking = useStore((s) => s.mode === 'pick'), k = c.chroma;
  return (
    <>
      <Toggle label="Remove a colour" hint="For green screens and flat backgrounds." value={k.on} onChange={(v) => { once((q) => { q.chroma.on = v; }); if (!v) set({ mode: 'none' }); }} />
      {k.on && <>
        <div className="px-line"><Btn icon="chroma" on={picking} onClick={() => set({ mode: picking ? 'none' : 'pick' })}>{picking ? 'Tap the picture' : 'Pick from picture'}</Btn><span className="grow" />{[['#00ff00', 'Green'], ['#0047ff', 'Blue']].map(([v, n]) => <button type="button" key={v} className={`px-dot${k.color === v ? ' on' : ''}`} style={{ background: v }} aria-label={n} title={n} aria-pressed={k.color === v} onClick={() => once((q) => { q.chroma.color = v; })} />)}</div>
        <Swatch label="Color to remove" value={k.color} onChange={(v) => change((q) => { q.chroma.color = v; }, 'key')} />
        <KeySlider c={c} prop="chroma.similarity" label="Strength" min={0.02} max={1} reset={0.35} />
        <KeySlider c={c} prop="chroma.smooth" label="Shadow" min={0} max={1} reset={0.1} />
        <Slider label="Feather edge" value={k.feather ?? 0} min={0} max={1} reset={0} onChange={(v) => change((q) => { if (v) q.chroma.feather = v; else delete q.chroma.feather; }, 'keyf')} />
        <Slider label="Clean up edge" value={k.clean ?? 0.5} min={0} max={1} reset={0.5} onChange={(v) => change((q) => { q.chroma.clean = v; }, 'keyc')} />
        <Hint>Put this clip over another one to see through it.</Hint>
      </>}
    </>
  );
};

/** Lifts the person onto a new layer right above the clip, so something else can sit behind them. */
const lift = (id: string, behind: (under: Clip, top: Clip, swap: (c: Clip) => void) => void) => {
  let made = '';
  edit((p) => {
    const f = findClip(p, id);
    if (!f) return;
    const top: Clip = structuredClone(f.clip);
    top.id = made = uid(); top.cutout = true; top.trans = null; top.muted = true; top.start = f.clip.start;
    const t = newTrack('overlay'); t.clips.push(top);
    p.tracks.splice(p.tracks.indexOf(f.track) + 1, 0, t);
    f.clip.cutout = false;
    behind(f.clip, top, (c) => { c.start = f.clip.start; c.trans = f.clip.trans; f.track.clips[f.index] = c; });
  });
  settle();
  if (made) select(made);
};

const BackPicker = ({ c, done }: { c: Clip; done: () => void }) => {
  const assets = useStore((s) => s.project.assets), list = assets.filter((a) => a.kind !== 'audio' && a.id !== c.assetId);
  const use = (a: Asset) => {
    lift(c.id, (under, top, swap) => {
      const b = clipFromAsset(a);
      b.fit = 'cover'; b.muted = true;
      if (a.kind === 'image') b.dur = under.dur;
      else { b.span = Math.min(a.duration, under.dur); b.speed = Math.max(0.1, b.span / under.dur); retime(b); b.dur = under.dur; }
      top.muted = under.muted; if (top.effect === 'blur') top.effect = ''; // left over from Blur the background
      swap(b);
    });
    done();
  };
  if (!list.length) return <Hint>Add the picture or video you want behind the person to Media first, then come back here.</Hint>;
  return <div className="grid px-gap">{list.map((a) => <button type="button" className="tile" key={a.id} onClick={() => use(a)}><span className="tile-pic"><AssetPic a={a} /></span><span className="tile-name">{a.name}</span></button>)}</div>;
};

export const CutoutTab = ({ c }: { c: Clip }) => {
  const bg = useStore((s) => s.project.bg), main = useStore((s) => findClip(s.project, c.id)?.track.kind === 'main'), [pick, setPick] = useState(false);
  const has = useStore((s) => assetOf(s.project, c)?.kind !== 'audio');
  if (!has) return null;
  return (
    <CutTool c={c} own={() => { lift(c.id, (under) => { delete under.matte; delete under.cutMarks; delete under.cutEdge; }); toast('The cut-out is a layer of its own now, above the clip.'); }} behind={
      <Section title="Behind it">
        <div className="px-stack">
          <Btn icon="background" onClick={() => { lift(c.id, (under) => { under.effect = 'blur'; under.effectAmount = 0.6; }); toast('The blurred picture and what was cut out are now two layers.'); }}>Blur the background</Btn>
          <Btn icon="media" on={pick} onClick={() => setPick(!pick)}>Use a picture or video</Btn>
          {pick && <BackPicker c={c} done={() => setPick(false)} />}
        </div>
        {main && <Swatch label="Use a colour" value={bg.color} onChange={(v) => { edit((p) => { p.bg = { ...p.bg, type: 'color', color: v }; const f = findClip(p, c.id); if (f) f.clip.cutout = true; }, 'cutbg'); }} />}
      </Section>
    } />
  );
};
