// Filters: a colour look for one clip or for all of them.
import { type ReactNode, useRef } from 'react';
import { Icon } from '../icons.tsx';
import { FILTERS } from '../../core/catalog.ts';
import { type Clip, clipEnd, findClip, mainTrack, newClip } from '../../core/model.ts';
import { Btn, Empty, Slider } from '../kit.tsx';
import { isPhone, usePhone } from '../phone.ts';
import { act, addClip, addExtra, asOne, edit, editClip, get, player, set, settle, toast, useClip, useStore, useTime } from '../store.ts';
import { Grid } from './fx/Grid.tsx';
import { Compare } from './fx/Compare.tsx';
import { onMain } from './fx/OnMain.tsx';
import { LookTabs, wears } from './fx/LookTabs.tsx';

/** Looks from .cube files: a button beside the search brings one in, and those of this project stand above the filters. */
const useCubes = () => {
  const files = useStore((s) => s.project.files), list = files.filter((x) => x.kind === 'lut'), sel = useClip(), cs = useStore((s) => mainTrack(s.project).clips), c = wears(sel, cs, player.now()), now = c?.grade?.lut;
  const put = (id: string) => { if (!c) return; editClip(c.id, (q) => { const g = { ...(q.grade ?? {}) }; if (id && now?.id !== id) g.lut = { id, amount: now?.amount ?? 1 }; else delete g.lut; if (Object.keys(g).length) q.grade = g; else delete q.grade; }); settle(); };
  const bring = async (fs: File[]) => { let last = ''; for (const f of fs) { const x = await addExtra('lut', f); if (x) last = x.id; } if (last) { put(last); toast('Your look is on this clip. You find it above the filters.'); } };
  return {
    tool: <FileSign accept=".cube,.CUBE,application/octet-stream,text/plain" title="Import a look (.cube file)" onFiles={(f) => void bring(f)} />,
    lead: c && list.length > 0 && <div className="fx-cubes"><div className="chips" role="group" aria-label="Imported looks">{list.map((x) => <button type="button" key={x.id} className={now?.id === x.id ? 'on' : ''} aria-pressed={now?.id === x.id} onClick={() => put(x.id)}><Icon n="upload" s={16} />{x.name}</button>)}</div>
      {now && list.some((x) => x.id === now.id) && <Slider label="Strength of the imported look" value={now.amount} min={0} max={1} reset={1} onChange={(v) => editClip(c.id, (q) => { if (q.grade?.lut) q.grade = { ...q.grade, lut: { ...q.grade.lut, amount: v } }; }, 'lut')} />}</div>,
  };
};
const FileSign = ({ accept, title, onFiles }: { accept: string; title: string; onFiles: (f: File[]) => void }) => { const r = useRef<HTMLInputElement>(null); return <><Btn icon="upload" title={title} onClick={() => r.current!.click()} /><input ref={r} type="file" hidden multiple accept={accept} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) onFiles(f); }} /></>; };

export const FilterPicker = ({ value, amount, onChange, strength, more, bare }: { bare?: boolean; value: string; amount: number; strength?: ReactNode; more?: ReactNode; onChange: (id: string, amount: number) => void }) => {
  const phone = usePhone(), cubes = useCubes();
  return <Grid kind="filter" bare={bare} tool={cubes.tool} lead={cubes.lead} head={phone && <LookTabs at="filter" />} items={FILTERS} value={value} none onPick={(id) => onChange(id, amount || 1)}>
    {value && (strength ?? <Slider label="Strength" value={amount} min={0} max={1} reset={1} onChange={(v) => onChange(value, v)} />)}{value && more}
  </Grid>;
};

/** Gives every video and picture the filter of this clip. */
export const filterAll = (c: Clip) => { edit((p) => { for (const k of p.tracks) if (k.kind === 'main' || k.kind === 'overlay') for (const x of k.clips) { x.filter = c.filter; x.filterAmount = c.filterAmount; } }); toast(c.filter ? 'This filter is now on every clip.' : 'Filters removed from every clip.'); };

/** Moves a filter between the clip and a row of its own, which lies over everything for as long as it is long. One step to undo. */
const moveFilter = (c: Clip, own: boolean, mainOnly?: boolean) => {
  const { filter, filterAmount } = c;
  if (own) { void asOne(async () => { player.seek(Math.min(Math.max(player.now(), c.start), clipEnd(c) - 0.01)); editClip(c.id, (q) => { q.filter = ''; delete q.kf.filterAmount; }); const id = addClip(newClip('fx', { filter, filterAmount, ...(mainOnly ? { mainOnly } : {}) })); edit((p) => { const f = findClip(p, id); if (f && f.track.clips.length === 1) { f.clip.start = c.start; f.clip.dur = f.clip.span = c.dur; } }); set({ sel: [id], sheet: isPhone() ? 'i:filter' : null, inspect: 'filter' }); }); return; }
  const t = Math.min(Math.max(player.now(), c.start), clipEnd(c) - 0.01), on = mainTrack(get().project).clips.find((x) => t >= x.start && t < clipEnd(x)); if (!on) { toast('There is no clip under this filter.'); return; }
  void asOne(async () => { if (c.effect || c.grade || Object.values(c.adjust).some(Boolean)) editClip(c.id, (q) => { q.filter = ''; }); else act.remove(); editClip(on.id, (q) => { q.filter = filter; q.filterAmount = filterAmount; }); set({ sel: [on.id], sheet: isPhone() ? 'i:filter' : null, inspect: 'filter' }); });
};
export const FilterWhere = ({ c }: { c: Clip }) => { const own = c.kind === 'fx'; return (
  <div className="fx-seg" role="group" aria-label="Where the filter goes">
    <button type="button" className={own && !c.mainOnly ? 'on' : ''} aria-pressed={own && !c.mainOnly} onClick={() => { if (own) onMain(c, false); else moveFilter(c, true); }}>Over everything</button>
    <button type="button" className={own && c.mainOnly ? 'on' : ''} aria-pressed={!!(own && c.mainOnly)} onClick={() => { if (own) onMain(c, true); else moveFilter(c, true, true); }}>Main video</button>
    <button type="button" className={own ? '' : 'on'} aria-pressed={!own} onClick={() => { if (own) moveFilter(c, false); }}>This clip</button>
  </div>); };

export const AllClips = ({ c }: { c: Clip }) => <Btn icon="copy" title="Apply to all" onClick={() => filterAll(c)} />;

export const Filters = () => {
  useTime();
  const sel = useClip(), cs = useStore((s) => mainTrack(s.project).clips), phone = usePhone(), t = player.now();
  const c = wears(sel, cs, t);
  if (!c) return <Empty icon="filters">Add a video or a picture first, then give it a look here.</Empty>;
  return (
    <>
      <FilterPicker bare={!phone} value={c.filter} amount={c.filterAmount} more={<><Compare id={c.id} part="filter" /><AllClips c={c} /><FilterWhere c={c} /></>} onChange={(id, k) => { editClip(c.id, (x) => { x.filter = id; x.filterAmount = k; }, id === c.filter ? 'filter' : ''); if (!phone) set({ inspect: 'filter', ...(get().sel.includes(c.id) ? {} : { sel: [c.id] }) }); }} />
      {phone && !c.filter && cs.some((x) => x.filter) && <div className="fx-acts"><Btn icon="copy" onClick={() => filterAll(c)}>Remove from all clips</Btn></div>}
    </>
  );
};
