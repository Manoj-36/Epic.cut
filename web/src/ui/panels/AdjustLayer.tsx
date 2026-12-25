// An adjustment layer changes the colour of everything under it for as long as it lasts.
import { type Adjust, ZERO_ADJUST, newClip } from '../../core/model.ts';
import { lookOf } from '../../core/catalog.ts';
import { Btn, Section } from '../kit.tsx';
import { usePhone } from '../phone.ts';
import { addClip } from '../store.ts';
import { LookTop } from './fx/LookTabs.tsx';
import { Hint, openTab } from './inspect/shared.tsx';

const STARTS: { name: string; adjust: Partial<Adjust> }[] = [
  { name: 'Brighter', adjust: { exposure: 0.22, shadows: 0.2 } }, { name: 'Punchier', adjust: { contrast: 0.28, saturation: 0.2, sharpen: 0.2 } }, { name: 'Warmer', adjust: { temp: 0.35, highlights: -0.1 } }, { name: 'Cooler', adjust: { temp: -0.35, contrast: 0.05 } },
  { name: 'Softer', adjust: { contrast: -0.2, highlights: -0.2, fade: 0.15 } }, { name: 'Faded', adjust: { fade: 0.4, saturation: -0.2 } }, { name: 'Moody', adjust: { exposure: -0.15, contrast: 0.25, vignette: 0.4, saturation: -0.15 } }, { name: 'No colour', adjust: { saturation: -1, contrast: 0.15 } },
];
const add = (adjust: Partial<Adjust> = {}) => { addClip(newClip('fx', { dur: 5, adjust: { ...ZERO_ADJUST, ...adjust } })); openTab('adjust'); };
const css = (a: Partial<Adjust>) => { const k = lookOf({ ...ZERO_ADJUST, ...a }, '', 0); return `brightness(${1 + k.exposure * 0.9}) contrast(${1 + k.contrast * 0.8 - k.fade * 0.35}) saturate(${1 + k.saturation}) sepia(${Math.max(0, k.temp) * 0.8}) hue-rotate(${Math.min(0, k.temp) * -40}deg)`; };

export const AdjustLayer = () => (
  <div className="px">
    {usePhone() && <LookTop at="adjust" />}
    <div className="px-line px-first px-wide"><Btn kind="primary" icon="plus" onClick={() => add()}>Add adjustment layer</Btn></div>
    <Hint>It changes the colour of everything under it. Drag it on the timeline to choose where it applies.</Hint>
    <Section title="Start from">
      <div className="grid">{STARTS.map((s) => <button type="button" className="tile" key={s.name} onClick={() => add(s.adjust)}><span className="tile-pic"><svg viewBox="0 0 60 60" className="px-scene" style={{ filter: css(s.adjust) }} aria-hidden="true"><path fill="#9cc7e8" d="M0 0h60v60H0z" /><circle cx="43" cy="17" r="8" fill="#ffd27a" /><path fill="#5f8f6b" d="M0 44 17 24l13 15 9-9 21 20v10H0z" /><path fill="#d98a5f" d="M0 52q30-10 60 0v8H0z" /></svg></span><span className="tile-name">{s.name}</span></button>)}</div>
    </Section>
  </div>
);
