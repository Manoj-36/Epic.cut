// Colour adjustments, masks, colour key and background removal.
import { useState } from 'react';
import { type Adjust, type Asset, type Clip, type MaskShape, ZERO_ADJUST, assetOf, clamp, findClip, newTrack, retime, uid } from '../../../core/model.ts';
import { clipFromAsset } from '../../../core/ops.ts';
import { Btn, Section, Slider, Swatch, Toggle } from '../../kit.tsx';
import { edit, select, set, settle, toast, useStore } from '../../store.ts';
import { Glyph, Hint, change, once } from './shared.tsx';
import { AssetPic } from './AssetPic.tsx';

const ADJ: { id: keyof Adjust; name: string; one?: boolean }[] = [
  { id: 'exposure', name: 'Brightness' }, { id: 'contrast', name: 'Contrast' }, { id: 'saturation', name: 'Colour strength' }, { id: 'temp', name: 'Warmth' }, { id: 'tint', name: 'Tint' },
  { id: 'highlights', name: 'Highlights' }, { id: 'shadows', name: 'Shadows' }, { id: 'fade', name: 'Fade', one: true }, { id: 'vignette', name: 'Dark edges', one: true }, { id: 'sharpen', name: 'Sharpen', one: true }, { id: 'grain', name: 'Grain', one: true },
];
const seen = (c: Clip) => c.kind !== 'audio';
export const AdjustTab = ({ c }: { c: Clip }) => {
  const dirty = Object.values(c.adjust).some(Boolean);
  const all = () => { let n = 0; edit((p) => { for (const t of p.tracks) for (const q of t.clips) if (q.kind === 'video' || q.kind === 'image') { q.adjust = { ...c.adjust }; n++; } }); settle(); toast(n === 1 ? 'Applied to 1 clip' : `Applied to ${n} clips`); };
  return (
    <>
      <div className="px-line"><Btn small disabled={!dirty} onClick={() => once((q) => { q.adjust = { ...ZERO_ADJUST }; })}>Reset</Btn><span className="grow" />{c.kind !== 'fx' && <Btn small icon="copy" onClick={all}>Apply to all clips</Btn>}</div>
      {ADJ.map((a) => <Slider key={a.id} label={a.name} value={c.adjust[a.id]} min={a.one ? 0 : -1} max={1} reset={0} onChange={(v) => change((q) => { q.adjust[a.id] = Math.abs(v) < 0.015 ? 0 : v; }, a.id, seen)} />)}
    </>
  );
};

const SHAPES: { id: MaskShape; name: string }[] = [{ id: 'none', name: 'None' }, { id: 'linear', name: 'Split' }, { id: 'mirror', name: 'Band' }, { id: 'circle', name: 'Circle' }, { id: 'rect', name: 'Box' }, { id: 'heart', name: 'Heart' }, { id: 'star', name: 'Star' }];
export const MaskTab = ({ c }: { c: Clip }) => {
  const editing = useStore((s) => s.mode === 'mask'), m = c.mask, on = m.shape !== 'none', box = !['none', 'linear'].includes(m.shape);
  return (
    <>
      <div className="px-shapes">{SHAPES.map((s) => <button type="button" key={s.id} className={m.shape === s.id ? 'on' : ''} aria-pressed={m.shape === s.id} onClick={() => { once((q) => { q.mask.shape = s.id; }); set({ mode: s.id === 'none' ? 'none' : 'mask' }); }}><Glyph n={`m_${s.id}`} s={26} /><span>{s.name}</span></button>)}</div>
      {!on && <Hint>Show only part of the picture. Pick a shape, then drag it on the picture.</Hint>}
      {on && <>
        <div className="px-line"><Btn icon={editing ? 'check' : 'mask'} on={editing} onClick={() => set({ mode: editing ? 'none' : 'mask' })}>{editing ? 'Done moving' : 'Move on picture'}</Btn><span className="grow" /><Btn kind="ghost" onClick={() => once((q) => { Object.assign(q.mask, { x: 0, y: 0, w: 0.6, h: 0.6, rotation: 0, feather: 0.05, invert: false }); })}>Reset</Btn></div>
        <Slider label="Soft edge" value={m.feather} min={0} max={1} reset={0.05} onChange={(v) => change((q) => { q.mask.feather = v; }, 'feather')} />
        {box && <Slider label="Size" value={m.shape === 'mirror' ? m.h : Math.max(m.w, m.h)} min={0.05} max={2} reset={0.6} onChange={(v) => change((q) => { const k = v / Math.max(0.01, q.mask.shape === 'mirror' ? q.mask.h : Math.max(q.mask.w, q.mask.h)); q.mask.w = clamp(q.mask.w * k, 0.02, 3); q.mask.h = clamp(q.mask.h * k, 0.02, 3); }, 'msize')} />}
        {box && m.shape !== 'mirror' && <Slider label="Width" value={m.w} min={0.05} max={2} reset={0.6} onChange={(v) => change((q) => { q.mask.w = v; }, 'mw')} />}
        {box && m.shape !== 'mirror' && <Slider label="Height" value={m.h} min={0.05} max={2} reset={0.6} onChange={(v) => change((q) => { q.mask.h = v; }, 'mh')} />}
        <Slider label="Rotation" value={m.rotation} min={-180} max={180} step={1} reset={0} fmt={(v) => `${Math.round(v)}°`} parse={parseFloat} onChange={(v) => change((q) => { q.mask.rotation = v; }, 'mrot')} />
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
        <Swatch label="Colour to remove" value={k.color} onChange={(v) => change((q) => { q.chroma.color = v; }, 'key')} />
        <Slider label="Strength" value={k.similarity} min={0.02} max={1} reset={0.35} onChange={(v) => change((q) => { q.chroma.similarity = v; }, 'sim')} />
        <Slider label="Soft edge" value={k.smooth} min={0} max={1} reset={0.1} onChange={(v) => change((q) => { q.chroma.smooth = v; }, 'smooth')} />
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
    <>
      <Toggle label="Remove background" hint="Keeps people and hides everything around them." value={c.cutout} onChange={(v) => once((q) => { q.cutout = v; }, (q) => q.kind === 'video' || q.kind === 'image')} />
      <Hint>This runs on your device. Your video is not uploaded. It works best when the person stands out from what is behind them.</Hint>
      <Section title="Behind the person">
        <div className="px-stack">
          <Btn icon="background" onClick={() => { lift(c.id, (under) => { under.effect = 'blur'; under.effectAmount = 0.6; }); toast('The blurred picture and the person are now two layers.'); }}>Blur the background</Btn>
          <Btn icon="media" on={pick} onClick={() => setPick(!pick)}>Use a picture or video</Btn>
          {pick && <BackPicker c={c} done={() => setPick(false)} />}
        </div>
        {main && <Swatch label="Use a colour" value={bg.color} onChange={(v) => { edit((p) => { p.bg = { ...p.bg, type: 'color', color: v }; const f = findClip(p, c.id); if (f) f.clip.cutout = true; }, 'cutbg'); }} />}
      </Section>
    </>
  );
};
