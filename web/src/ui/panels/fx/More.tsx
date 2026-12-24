// What an effect offers besides its strength: speed, size and colours, as the catalogue says.
import { useState } from 'react';
import { EFFECTS, FX_SIZE, FX_SPEED, effectSets } from '../../../core/catalog.ts';
import type { Clip } from '../../../core/model.ts';
import { Btn, Slider, Swatch } from '../../kit.tsx';
import { isPhone } from '../../phone.ts';
import { change } from '../inspect/shared.tsx';
import { Compare } from './Compare.tsx';

const seen = (c: Clip) => c.kind !== 'audio';
const times = (v: number) => `${v.toFixed(2).replace(/\.?0+$/, '')}×`;
/** Puts another effect on a clip. Settings made for the last one do not carry over. */
export const setEffect = (c: Clip, id: string, amount: number) => { if (c.effect !== id) { delete c.effectSpeed; delete c.effectSize; delete c.tones; } c.effect = id; c.effectAmount = amount; };

export const EffectMore = ({ c, all }: { c: Clip; all?: boolean /* every setting in the open, no button for more */ }) => {
  const [open, setOpen] = useState(() => !isPhone() && innerHeight > 900), s = effectSets(c.effect), tones = c.tones ?? ['#10241f', '#ffe3a8'];
  if (!EFFECTS.some((e) => e.id === c.effect)) return null;
  const some = s.speed || s.size || s.tones, set = (k: 'effectSpeed' | 'effectSize', v: number) => change((q) => { if (Math.abs(v - 1) < 0.02) delete q[k]; else q[k] = v; }, k, seen);
  const tone = (i: 0 | 1, v: string) => change((q) => { const t: [string, string] = [...(q.tones ?? tones)]; t[i] = v; q.tones = t; }, `tone${i}`, seen);
  return (
    <>
      {some && !all && <Btn icon="adjust" title={open ? 'Fewer settings' : 'More settings'} on={open} onClick={() => setOpen(!open)} />}
      {!all && <Compare id={c.id} part="effect" />}
      {some && (open || all) && <div className="fx-sets">
        {s.speed && <Slider label="Speed" value={c.effectSpeed ?? 1} min={FX_SPEED[0]} max={FX_SPEED[1]} step={0.05} reset={1} fmt={times} parse={parseFloat} onChange={(v) => set('effectSpeed', v)} />}
        {s.size && <Slider label={s.size} value={c.effectSize ?? 1} min={FX_SIZE[0]} max={FX_SIZE[1]} step={0.05} reset={1} fmt={times} parse={parseFloat} onChange={(v) => set('effectSize', v)} />}
        {s.tones && <><Swatch label="Dark colour" value={tones[0]} onChange={(v) => tone(0, v)} /><Swatch label="Light colour" value={tones[1]} onChange={(v) => tone(1, v)} /></>}
      </div>}
    </>
  );
};
