// The effect or filter a clip wears, on a computer: its picture and name, a way to another one, and its settings.
// Choosing itself happens in one place, the library on the left.
import type { ReactNode } from 'react';
import { EFFECTS, FILTERS } from '../../../core/catalog.ts';
import type { Clip } from '../../../core/model.ts';
import { forBody } from '../../../core/shelves.ts';
import { Icon } from '../../icons.tsx';
import { Btn } from '../../kit.tsx';
import { act, get, set } from '../../store.ts';
import { FilterWhere, filterAll } from '../Filters.tsx';
import { Hint, once } from '../inspect/shared.tsx';
import { Compare } from './Compare.tsx';
import { OnMain } from './OnMain.tsx';
import { Pic, useStars } from './Grid.tsx';
import { setEffect } from './More.tsx';
import '../fx.css';

export const Chosen = ({ kind, c, children }: { kind: 'effect' | 'filter'; c: Clip; children: ReactNode }) => {
  const id = c[kind], item = (kind === 'effect' ? EFFECTS : FILTERS).find((x) => x.id === id), { stars, toggle } = useStars(kind), layer = c.kind === 'fx';
  const browse = () => { set({ panel: kind === 'effect' ? 'effects' : 'filters', onClip: { ...get().onClip, effect: !layer }, ...(kind === 'effect' ? { fxBody: !!item && forBody(item) } : {}) }); setTimeout(() => document.querySelector<HTMLInputElement>('.lib input[type=search]')?.focus(), 60); };
  if (!item) return <div className="fx-chosen"><Hint>{layer ? `This layer has no ${kind} yet.` : `This clip has no ${kind} yet.`}</Hint><Btn icon={kind === 'effect' ? 'effects' : 'filters'} onClick={browse}>{`Choose ${kind === 'effect' ? 'an effect' : 'a filter'}`}</Btn></div>;
  const off = () => { if (layer && kind === 'effect' && !c.filter && !c.grade && !Object.values(c.adjust).some(Boolean)) act.remove(); else once((q) => { if (kind === 'effect') setEffect(q, '', q.effectAmount); else q.filter = ''; }, (q) => q.kind !== 'audio'); };
  const fav = stars.includes(id);
  return (
    <div className="fx-chosen">
      <header><Pic key={id} kind={kind} id={id} /><span><b>{item.name}</b><small>{item.group}</small></span><button type="button" className={`fx-fav${fav ? ' on' : ''}`} aria-pressed={fav} title={fav ? 'Remove from favorites' : 'Add to favorites'} aria-label="Favorite" onClick={() => toggle(id)}><Icon n="bookmark" s={20} /></button><Btn icon="trash" title={`Remove this ${kind}`} onClick={off} /></header>
      <div className="fx-two"><Btn icon="replace" onClick={browse}>Change</Btn><Compare id={c.id} part={kind} /></div>
      {children}
      {kind === 'filter' ? <FilterWhere c={c} /> : layer && <OnMain c={c} />}
      {kind === 'filter' && !layer && <Btn icon="copy" onClick={() => filterAll(c)}>Apply to all</Btn>}
    </div>
  );
};
