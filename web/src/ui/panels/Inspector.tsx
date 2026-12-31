// Controls for the selected clip. A column on desktop; on the phone each tab opens as its own sheet.
import type { Clip } from '../../core/model.ts';
import { EFFECTS, FILTERS } from '../../core/catalog.ts';
import { Icon } from '../icons.tsx';
import { needOf } from '../../core/wear.ts';
import { usePhone } from '../phone.ts';
import { set, toast, useClip, useStore } from '../store.ts';
import { Basic } from './inspect/Basic.tsx';
import { LayerTab } from './inspect/Layer.tsx';
import { Speed } from './inspect/Speed.tsx';
import { Keys } from './inspect/Keys.tsx';
import { Animate } from './inspect/Anim.tsx';
import { AdjustTab, ChromaTab, CutoutTab, MaskTab } from './inspect/Look.tsx';
import { BeatsTab, CleanTab, IsolateTab, EnhanceTab, FadeTab, LoudTab, Sound, VoiceTab } from './inspect/Sound.tsx';
import { Words } from './inspect/Words.tsx';
import { AloudTab } from './inspect/Aloud.tsx';
import { ProjectTab } from './inspect/ProjectTab.tsx';
import { EffectPicker, FilterPicker } from './inspect/pickers.tsx';
import { TrackTab } from '../track/TrackTab.tsx';
import { HIDER, hideThing } from '../track/hide.ts';
import { forgetWish, putOn, wantsClip, wearer } from '../track/wear.ts';
import { KeySlider, change, once } from './inspect/shared.tsx';
import { Compare } from './fx/Compare.tsx';
import { EffectMore, setEffect } from './fx/More.tsx';
import { Chosen } from './fx/Chosen.tsx';
import { Btn } from '../kit.tsx';
import { LookTop } from './fx/LookTabs.tsx';
import { AllClips, FilterWhere } from './Filters.tsx';
import { OnMain } from './fx/OnMain.tsx';
import { BlendTab, QualityTab, RelightTab, RetouchTab, SteadyTab } from './inspect/Better.tsx';

const seen = (c: Clip) => c.kind !== 'audio';
// On a computer the library on the left is the place to choose; here are only the settings of what was chosen. A phone shows one at a time.
/** Phone: the other side of the filter sheet, with the way to a layer that covers several clips. */
const AdjustSide = ({ c }: { c: Clip }) => (usePhone() ? <><LookTop at="adjust" /><AdjustTab c={c} />{c.kind === 'fx' && !c.effect && !c.filter && <OnMain c={c} />}{c.kind !== 'fx' && <Btn icon="adjust" onClick={() => set({ sel: [], sheet: 'adjust' })}>Adjust everything under a layer</Btn>}</> : <AdjustTab c={c} />);
const FilterTab = ({ c }: { c: Clip }) => (usePhone() ? <FilterPicker strength={<KeySlider c={c} prop="filterAmount" label="Strength" min={0} max={1} reset={1} />} more={<><Compare id={c.id} part="filter" />{c.kind !== 'fx' && <AllClips c={c} />}<FilterWhere c={c} /></>} value={c.filter} amount={c.filterAmount} onChange={(id, k) => { const f = (q: Clip) => { q.filter = id; q.filterAmount = k; }; if (id === c.filter) change(f, 'filter', seen); else once(f, seen); }} /> : <Chosen kind="filter" c={c}><KeySlider c={c} prop="filterAmount" label="Strength" min={0} max={1} reset={1} /></Chosen>);
const EffectTab = ({ c }: { c: Clip }) => (usePhone() ? <EffectPicker strength={<KeySlider c={c} prop="effectAmount" label="Strength" min={0} max={1} reset={0.6} />} more={<EffectMore c={c} />} value={c.effect} amount={c.effectAmount} onChange={(id, k) => { if (needOf(id) && id !== c.effect) { if (wearer(id, c)?.id === c.id) void putOn(c, id, k); else toast(wantsClip(id)); return; } if (id === HIDER && c.kind !== 'fx') { hideThing(c); return; } forgetWish(); const f = (q: Clip) => setEffect(q, id, k); if (id === c.effect) change(f, 'effect', seen); else once(f, seen); }} /> : <Chosen kind="effect" c={c}><KeySlider c={c} prop="effectAmount" label="Strength" min={0} max={1} reset={0.6} /><EffectMore c={c} all /></Chosen>);

const TABS: Record<string, { name: string; icon: string; view: (p: { c: Clip }) => React.JSX.Element | null }> = {
  text: { name: 'Text', icon: 'text', view: Words }, basic: { name: 'Basic', icon: 'canvas', view: Basic }, layer: { name: 'Layers', icon: 'raise', view: LayerTab }, speed: { name: 'Speed', icon: 'speed', view: Speed }, anim: { name: 'Animations', icon: 'anim', view: Animate },
  audio: { name: 'Sound', icon: 'volume', view: Sound }, adjust: { name: 'Adjust', icon: 'adjust', view: AdjustSide }, filter: { name: 'Filter', icon: 'filters', view: FilterTab }, effect: { name: 'Effect', icon: 'effects', view: EffectTab },
  kf: { name: 'Keyframes', icon: 'key', view: Keys }, track: { name: 'Tracking', icon: 'follow', view: TrackTab }, cutout: { name: 'Remove BG', icon: 'cutout', view: CutoutTab }, mask: { name: 'Mask', icon: 'mask', view: MaskTab }, chroma: { name: 'Chroma key', icon: 'chroma', view: ChromaTab },
  say: { name: 'Text to speech', icon: 'say', view: AloudTab }, retouch: { name: 'Retouch', icon: 'retouch', view: RetouchTab }, quality: { name: 'Video quality', icon: 'quality', view: QualityTab }, relight: { name: 'Relight', icon: 'relight', view: RelightTab },
};
const FOR: Record<Clip['kind'], string[]> = {
  video: ['basic', 'layer', 'kf', 'speed', 'anim', 'audio', 'adjust', 'filter', 'effect', 'retouch', 'quality', 'relight', 'track', 'cutout', 'mask', 'chroma'],
  image: ['basic', 'layer', 'kf', 'anim', 'adjust', 'filter', 'effect', 'quality', 'relight', 'track', 'cutout', 'mask', 'chroma'],
  audio: ['audio', 'kf', 'speed'], text: ['text', 'basic', 'layer', 'kf', 'anim', 'say', 'effect', 'track'], sticker: ['basic', 'layer', 'kf', 'anim', 'effect', 'track'], fx: ['effect', 'filter', 'adjust', 'layer', 'kf', 'mask', 'track'],
};
/** On a phone these have a sheet of their own; on a computer they stand together under Sound. */
const OWN: typeof TABS = {
  blend: { name: 'Blend', icon: 'blend', view: BlendTab }, steady: { name: 'Stabilize', icon: 'steady', view: SteadyTab },
  voice: { name: 'Audio effects', icon: 'voice', view: VoiceTab }, fade: { name: 'Fade', icon: 'fade', view: FadeTab }, isolate: { name: 'Isolate voice', icon: 'isolate', view: IsolateTab }, clean: { name: 'Reduce noise', icon: 'clean', view: CleanTab }, enhance: { name: 'Enhance voice', icon: 'enhance', view: EnhanceTab }, loud: { name: 'Loudness', icon: 'loud', view: LoudTab }, beats: { name: 'Beats', icon: 'beats', view: BeatsTab },
};
export const sheetFor = (c: Clip, id: string | null): { id: string; name: string } | undefined => tabsFor(c).find((t) => t.id === id) ?? (id && Object.hasOwn(OWN, id) && (c.kind === 'audio' || c.kind === 'video' || id === 'blend') ? { id, name: OWN[id].name } : undefined);
const lists = new Map<Clip['kind'], { id: string; name: string; icon: string }[]>();
export const tabsFor = (c: Clip | Clip['kind']): { id: string; name: string; icon: string }[] => {
  const kind = typeof c === 'string' ? c : c.kind; let l = lists.get(kind);
  if (!l) lists.set(kind, (l = FOR[kind].map((id) => ({ id, name: TABS[id].name, icon: TABS[id].icon }))));
  return l;
};

/** On a computer: which settings are open for a clip. Those of an effect or a filter only while it wears one; a layer opens on what it is there for. */
export const showing = (c: Clip | null, want: string): string => {
  if (!c) return ''; const bare = (id: string) => (id === 'effect' && !c.effect) || (id === 'filter' && !c.filter);
  if (Object.hasOwn(OWN, want) && sheetFor(c, want)) return want; if (tabsFor(c).some((t) => t.id === want) && !bare(want)) return want;
  return c.kind === 'fx' ? (c.effect ? 'effect' : c.filter ? 'filter' : 'adjust') : tabsFor(c)[0].id;
};
/** What the clip wears stands above its first settings, one tap from its strength. Choosing another one happens in the library on the left. */
const Worn = ({ c }: { c: Clip }) => {
  const l = (['effect', 'filter'] as const).flatMap((k) => { const x = c[k] && (k === 'effect' ? EFFECTS : FILTERS).find((q) => q.id === c[k]); return x ? [{ k, name: x.name }] : []; });
  return l.length ? <div className="px-worn">{l.map(({ k, name }) => <button type="button" key={k} onClick={() => set({ inspect: k, panel: k === 'effect' ? 'effects' : 'filters' })}><Icon n={k === 'effect' ? 'effects' : 'filters'} s={17} /><span><small>{k === 'effect' ? 'Effect' : 'Filter'}</small>{name}</span><Icon n="next" s={16} /></button>)}</div> : null;
};

export const Inspector = ({ only }: { only?: string }) => {
  const c = useClip(), want = useStore((s) => s.inspect), many = useStore((s) => s.sel.length);
  if (!c && (only ?? want) === 'layer') return <div className="px">{!only && <h2 className="px-head"><Icon n="raise" s={18} />Layers<span className="grow" /><Btn icon="close" title="Close the layers" onClick={() => set({ inspect: 'basic' })} /></h2>}<LayerTab c={null} /></div>;
  if (!c) return only ? null : <div className="px"><h2>Project</h2><ProjectTab /></div>;
  const id = only ?? showing(c, want), T = TABS[id] ?? OWN[id], V = T?.view;
  return (
    <div className="px">
      {!only && <h2 className="px-head"><Icon n={T?.icon ?? 'canvas'} s={18} />{T?.name}</h2>}
      {many > 1 && <p className="px-many">{many} clips selected. Changes go to all of them.</p>}
      {!only && c.kind !== 'fx' && id === tabsFor(c)[0].id && <Worn c={c} />}
      {V && <V key={c.id} c={c} />}
    </div>
  );
};
