// The filter and effect pickers live with their library panels. Until a panel exports one, a plain list stands in.
import type { FC, ReactNode } from 'react';
import { EFFECTS, FILTERS } from '../../../core/catalog.ts';
import { Chips, Slider } from '../../kit.tsx';
import * as Filters from '../Filters.tsx';
import * as Effects from '../Effects.tsx';

export type Picker = FC<{ value: string; amount: number; onChange: (id: string, amount: number) => void; strength?: ReactNode; more?: ReactNode }>;
const plain = (list: { id: string; name: string }[]): Picker => ({ value, amount, onChange, strength }) => (
  <>
    {value && (strength ?? <Slider label="Strength" value={amount} min={0} max={1} reset={1} onChange={(v) => onChange(value, v)} />)}
    <div className="px-wrap"><Chips items={[{ id: '', name: 'None' }, ...list]} value={value} onChange={(id) => onChange(id, amount || 1)} /></div>
  </>
);
const from = (m: object, name: string) => (m as Record<string, unknown>)[name] as Picker | undefined;
export const FilterPicker = from(Filters, 'FilterPicker') ?? plain(FILTERS);
export const EffectPicker = from(Effects, 'EffectPicker') ?? plain(EFFECTS);
