// Effects: laid over everything as a layer of their own, or put on one clip.
import { type ReactNode, useState } from 'react';
import { EFFECTS } from '../../core/catalog.ts';
import { newClip } from '../../core/model.ts';
import { Btn, Slider } from '../kit.tsx';
import { act, addClip, editClip, set, toast, useClip } from '../store.ts';
import { needOf } from '../../core/wear.ts';
import { forgetWish, putOn, wantsClip, wearer } from '../track/wear.ts';
import { Grid } from './fx/Grid.tsx';
import { EffectMore, setEffect } from './fx/More.tsx';

export const EffectPicker = ({ value, amount, onChange, strength, more }: { value: string; amount: number; strength?: ReactNode; more?: ReactNode; onChange: (id: string, amount: number) => void }) => (
  <Grid kind="effect" items={EFFECTS} value={value} none onPick={(id) => onChange(id, amount || 0.6)}>
    {value && (strength ?? <Slider label="Strength" value={amount} min={0} max={1} reset={0.6} onChange={(v) => onChange(value, v)} />)}{value && more}
  </Grid>
);

export const Effects = () => {
  const c = useClip(), layer = c?.kind === 'fx', own = c && !layer && c.kind !== 'audio';
  const [onClip, setOnClip] = useState(false), clip = onClip && own, target = layer || clip ? c : null;
  const pick = (id: string, amount: number) => {
    if (needOf(id) && !(target?.effect === id && !layer)) {
      const on = wearer(id, own ? c : null); if (!on) { toast(wantsClip(id)); return; }
      setOnClip(true); if (on.id !== c?.id) set({ sel: [on.id] }); void putOn(on, id, amount); return;
    }
    forgetWish();
    if (target) { if (layer && !id) act.remove(); else editClip(target.id, (x) => setEffect(x, id, amount), id === target.effect ? 'effect' : ''); } else if (id) addClip(newClip('fx', { dur: 3, effect: id, effectAmount: amount }));
  };
  return (
    <>
      <div className="fx-seg" role="group" aria-label="Where the effect goes">
        <button type="button" className={clip ? '' : 'on'} aria-pressed={!clip} onClick={() => setOnClip(false)}>Over everything</button>
        <button type="button" className={clip ? 'on' : ''} aria-pressed={!!clip} disabled={!own} onClick={() => setOnClip(true)}>Selected clip</button>
      </div>
      <EffectPicker value={target?.effect ?? ''} amount={target?.effectAmount ?? 0.6} onChange={pick} more={target && <EffectMore c={target} />} />
      {layer && <div className="fx-acts"><Btn icon="trash" onClick={act.remove}>Remove this layer</Btn></div>}
    </>
  );
};
