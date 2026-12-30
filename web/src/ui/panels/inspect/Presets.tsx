// Looks of the person's own: everything set under Adjust, and the filter, kept by name on this device for any project.
import { useState, useSyncExternalStore } from 'react';
import { FILTERS } from '../../../core/catalog.ts';
import { type Clip, ZERO_ADJUST, live } from '../../../core/model.ts';
import { cleanMore } from '../../../core/carry.ts';
import { Btn } from '../../kit.tsx';
import { Icon } from '../../icons.tsx';
import { get, toast } from '../../store.ts';
import { Hint, localOf, once } from './shared.tsx';

const PARTS = ['adjust', 'auto', 'adjustAmount', 'grade', 'filter', 'filterAmount'] as const;
type Look = Partial<Pick<Clip, (typeof PARTS)[number]>>;
export interface Preset { id: string; name: string; look: Look }
const KEY = 'epic-adjust-presets';
let mine: Preset[] = (() => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x?.id === 'string' && typeof x.name === 'string').map((x) => ({ id: x.id, name: x.name.slice(0, 40), look: (cleanMore(x.look) ?? {}) as Look })) : []; } catch { return []; } })();
const subs = new Set<() => void>();
const put = (v: Preset[]) => { mine = v; for (const f of subs) f(); try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch { return false; } };

/** What a clip looks like at the playhead. A colour table belongs to its project's files, so it stays there. */
export const lookNow = (c: Clip): Look => {
  const q = live(c, localOf(c)), o: Record<string, unknown> = {};
  for (const k of PARTS) if (q[k] !== undefined && !(k === 'filterAmount' && !q.filter)) o[k] = structuredClone(q[k]);
  if (o.grade) { const g = o.grade as NonNullable<Clip['grade']>; delete g.lut; if (!Object.keys(g).length) delete o.grade; }
  return o;
};
const says = (l: Look) => {
  const n = Object.values(l.adjust ?? {}).filter(Boolean).length, f = FILTERS.find((x) => x.id === l.filter);
  return [f?.name, l.auto && (l.auto.all !== undefined ? 'Auto adjust' : 'Color correction'), n && `${n} ${n === 1 ? 'setting' : 'settings'}`, l.grade?.hsl && 'HSL', l.grade?.curves && 'Curves', l.grade?.wheels && 'Color wheel'].filter(Boolean).join(', ');
};
const pic = (c: Clip) => c.kind === 'video' || c.kind === 'image' || c.kind === 'fx';
/** Puts a preset on the chosen clips, in place of the colours they have. */
export const usePreset = (l: Look) => once((q) => {
  for (const k of Object.keys(q.kf)) if (k.startsWith('adjust') || k === 'filterAmount') delete q.kf[k as keyof Clip['kf']];
  const lut = q.grade?.lut, a = structuredClone(l); delete q.auto; delete q.adjustAmount; delete q.grade;
  Object.assign(q, a, { adjust: { ...ZERO_ADJUST, ...a.adjust }, filter: a.filter ?? '', filterAmount: a.filterAmount ?? 1 }); if (lut) q.grade = { ...(q.grade ?? {}), lut };
}, pic);

export const Presets = ({ c }: { c: Clip }) => {
  const list = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => mine), [name, setName] = useState(''), [edit, setEdit] = useState('');
  const now = says(lookNow(c)), free = () => { let n = 1; while (list.some((x) => x.name === `Preset ${n}`)) n++; return `Preset ${n}`; };
  const save = () => { const p = { id: `p${Date.now().toString(36)}`, name: name.trim() || free(), look: lookNow(c) }; const kept = put([p, ...list]); setName(''); toast(kept ? `${p.name} is saved on this device.` : 'This browser keeps nothing: the preset lasts until you close the page.'); };
  const drop = (p: Preset) => { const was = mine; put(mine.filter((x) => x.id !== p.id)); toast(`${p.name} deleted.`, { action: { label: 'Undo', run: () => put(was) } }); };
  return (
    <div className="px-looks">
      <div className="px-line"><input className="px-in" value={name} maxLength={40} placeholder={free()} aria-label="Name of the preset" disabled={!now} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && now) save(); e.stopPropagation(); }} /><Btn kind="primary" disabled={!now} onClick={save}>Save preset</Btn></div>
      <Hint>{now ? `Saves what this clip has now: ${now}.` : 'Change something under Basic first, or choose a filter. Then save it here for your other videos.'}</Hint>
      {list.map((p) => (
        <div className="px-preset" key={p.id}>
          {edit === p.id ? <input className="px-in" autoFocus defaultValue={p.name} maxLength={40} aria-label={`New name for ${p.name}`} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); e.stopPropagation(); }} onBlur={(e) => { const v = e.target.value.trim(); if (v) put(mine.map((x) => (x.id === p.id ? { ...x, name: v } : x))); setEdit(''); }} />
            : <button type="button" onClick={() => { usePreset(p.look); toast(`${p.name} is on ${get().sel.length > 1 ? 'the chosen clips' : 'this clip'}.`); }}><b>{p.name}</b><small>{says(p.look)}</small></button>}
          <Btn icon="edit" title={`Rename ${p.name}`} onClick={() => setEdit(p.id)} /><button type="button" className="btn square plain" title={`Delete ${p.name}`} aria-label={`Delete ${p.name}`} onClick={() => drop(p)}><Icon n="trash" /></button>
        </div>
      ))}
    </div>
  );
};
