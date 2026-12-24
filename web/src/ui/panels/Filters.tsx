// Filters: a colour look for one clip or for all of them.
import type { ReactNode } from 'react';
import { FILTERS } from '../../core/catalog.ts';
import { type Clip, clipEnd, mainTrack } from '../../core/model.ts';
import { Btn, Empty, Slider } from '../kit.tsx';
import { usePhone } from '../phone.ts';
import { edit, editClip, get, player, set, toast, useClip, useStore, useTime } from '../store.ts';
import { Grid } from './fx/Grid.tsx';
import { Compare } from './fx/Compare.tsx';

export const FilterPicker = ({ value, amount, onChange, strength, more, bare }: { bare?: boolean; value: string; amount: number; strength?: ReactNode; more?: ReactNode; onChange: (id: string, amount: number) => void }) => (
  <Grid kind="filter" bare={bare} items={FILTERS} value={value} none onPick={(id) => onChange(id, amount || 1)}>
    {value && (strength ?? <Slider label="Strength" value={amount} min={0} max={1} reset={1} onChange={(v) => onChange(value, v)} />)}{value && more}
  </Grid>
);
const picture = (c: Clip | null | undefined) => (c && (c.kind === 'video' || c.kind === 'image' || c.kind === 'fx') ? c : null);

/** Gives every video and picture the filter of this clip. */
export const filterAll = (c: Clip) => { edit((p) => { for (const k of p.tracks) if (k.kind === 'main' || k.kind === 'overlay') for (const x of k.clips) { x.filter = c.filter; x.filterAmount = c.filterAmount; } }); toast(c.filter ? 'This filter is now on every clip.' : 'Filters removed from every clip.'); };

export const Filters = () => {
  useTime();
  const sel = picture(useClip()), cs = useStore((s) => mainTrack(s.project).clips), phone = usePhone(), t = player.now();
  const c = sel ?? picture(cs.find((x) => t >= x.start && t < clipEnd(x)) ?? cs.at(-1));
  if (!c) return <Empty icon="filters">Add a video or a picture first, then give it a look here.</Empty>;
  return (
    <>
      <FilterPicker bare={!phone} value={c.filter} amount={c.filterAmount} more={<Compare id={c.id} part="filter" />} onChange={(id, k) => { editClip(c.id, (x) => { x.filter = id; x.filterAmount = k; }, id === c.filter ? 'filter' : ''); if (!phone) set({ inspect: 'filter', ...(get().sel.includes(c.id) ? {} : { sel: [c.id] }) }); }} />
      {phone && <div className="fx-acts"><Btn icon="copy" onClick={() => filterAll(c)}>{c.filter ? 'Use on all clips' : 'Remove from all clips'}</Btn></div>}
    </>
  );
};
