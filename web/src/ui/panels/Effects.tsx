// Effects: laid over everything as a layer of their own, or put on one clip.
import type { ReactNode } from 'react';
import { EFFECTS } from '../../core/catalog.ts';
import { clipEnd, newClip } from '../../core/model.ts';
import { Slider } from '../kit.tsx';
import { usePhone } from '../phone.ts';
import { act, addClip, editClip, get, player, set, toast, useClip, useStore } from '../store.ts';
import { needOf } from '../../core/wear.ts';
import { HIDER, hideThing } from '../track/hide.ts';
import { forgetWish, putOn, wantsClip, wearer } from '../track/wear.ts';
import { Grid } from './fx/Grid.tsx';
import { Sides } from './fx/LookTabs.tsx';
import { EffectMore, setEffect } from './fx/More.tsx';

export const EffectPicker = ({ value, amount, onChange, strength, more, bare }: { bare?: boolean; value: string; amount: number; strength?: ReactNode; more?: ReactNode; onChange: (id: string, amount: number) => void }) => {
  const phone = usePhone(), body = useStore((s) => s.fxBody); // a phone chooses between the two in its tools
  return <Grid key={`${body}`} kind="effect" set={body ? 'body' : 'effect'} bare={bare} head={!phone && <Sides items={[{ id: 'video', name: 'Video effects' }, { id: 'body', name: 'Body effects' }]} value={body ? 'body' : 'video'} onChange={(id) => set({ fxBody: id === 'body' })} />} items={EFFECTS} value={value} none onPick={(id) => onChange(id, amount || 0.6)}>
    {value && (strength ?? <Slider label="Strength" value={amount} min={0} max={1} reset={0.6} onChange={(v) => onChange(value, v)} />)}{value && more}
  </Grid>;
};

export const Effects = () => {
  const c = useClip(), layer = c?.kind === 'fx', own = c && !layer && c.kind !== 'audio';
  const onClip = useStore((s) => s.onClip.effect), phone = usePhone(), clip = onClip && own, target = layer || clip ? c : null, setOnClip = (effect: boolean) => set({ onClip: { ...get().onClip, effect } });
  const pick = (id: string, amount: number) => {
    if (needOf(id) && !(target?.effect === id && !layer)) {
      const t = player.now(), here = own && t >= c.start && t < clipEnd(c), on = wearer(id, here ? c : null) ?? wearer(id, own ? c : null); /* the one in the picture: that is where the person is seen */ if (!on) { toast(wantsClip(id)); return; }
      setOnClip(true); set({ inspect: 'effect', ...(on.id !== c?.id ? { sel: [on.id] } : {}) }); void putOn(on, id, amount); return;
    }
    if (id === HIDER && !layer) { hideThing(own ? c : null); return; }
    forgetWish();
    if (target) { if (layer && !id) act.remove(); else editClip(target.id, (x) => setEffect(x, id, amount), id === target.effect ? 'effect' : ''); } else if (id) addClip(newClip('fx', { dur: 3, effect: id, effectAmount: amount }));
    if (id) set({ inspect: 'effect' }); // on a computer its settings are on the right
  };
  return (
    <>
      {!phone && <div className="fx-seg" role="group" aria-label="Where the effect goes">
        <button type="button" className={clip ? '' : 'on'} aria-pressed={!clip} onClick={() => setOnClip(false)}>Over everything</button>
        <button type="button" className={clip ? 'on' : ''} aria-pressed={!!clip} disabled={!own} onClick={() => setOnClip(true)}>Selected clip</button>
      </div>}
      <EffectPicker value={target?.effect ?? ''} amount={target?.effectAmount ?? 0.6} onChange={pick} bare={!phone} more={target && <EffectMore c={target} />} />
    </>
  );
};
