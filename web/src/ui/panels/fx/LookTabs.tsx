// The top line of a sheet with two sides, like Filters and Adjust. On a phone the sheet's tick stands at its end.
import type { Clip } from '../../../core/model.ts';
import { clipEnd, mainTrack } from '../../../core/model.ts';
import { player, get, set } from '../../store.ts';
import '../fx.css';

export const Sides = ({ items, value, onChange }: { items: { id: string; name: string }[]; value: string; onChange: (id: string) => void }) => (
  <div className="fx-sides" role="group">{items.map((i) => <button type="button" key={i.id} className={i.id === value ? 'on' : ''} aria-pressed={i.id === value} onClick={() => onChange(i.id)}>{i.name}</button>)}</div>
);
const picture = (c: Clip | null | undefined) => (c && (c.kind === 'video' || c.kind === 'image' || c.kind === 'fx') ? c : null);
/** The clip a look goes on: the chosen one, else the one in the picture. */
export const wears = (sel: Clip | null | undefined, cs: Clip[], t: number) => picture(sel) ?? picture(cs.find((x) => t >= x.start && t < clipEnd(x)) ?? cs.at(-1));

/** Phone: filters and adjustments are two sides of one sheet. */
export const LookTabs = ({ at }: { at: 'filter' | 'adjust' }) => (
  <Sides value={at} items={[{ id: 'filter', name: 'Filters' }, { id: 'adjust', name: 'Adjust' }]} onChange={(id) => {
    if (id === at) return;
    if (get().sheet?.startsWith('i:')) { set({ sheet: `i:${id}`, inspect: id }); return; }
    const c = id === 'adjust' && wears(null, mainTrack(get().project).clips, player.now());
    if (c) set({ sel: [c.id], sheet: 'i:adjust', inspect: 'adjust' }); else set({ sheet: id === 'filter' ? 'filters' : 'adjust' });
  }} />
);
export const LookTop = ({ at }: { at: 'filter' | 'adjust' }) => <div className="fx-top fx-top-only"><div className="fx-line1"><LookTabs at={at} /></div></div>;
