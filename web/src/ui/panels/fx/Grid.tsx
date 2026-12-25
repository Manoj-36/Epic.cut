// The picker used for effects, filters and transitions: groups, search, favourites and living tiles.
import { type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Btn, Chips } from '../../kit.tsx';
import { Icon } from '../../icons.tsx';
import { usePhone } from '../../phone.ts';
import { ALSO } from '../../../core/catalog.ts';
import { mainTrack } from '../../../core/model.ts';
import { useStore } from '../../store.ts';
import { takeSample, usePreview } from './preview.ts';
import type { Kind } from './preview.worker.ts';
import '../fx.css';

export interface Item { id: string; name: string; group: string }
/** Effects for people come first: they are what most look for. The rest stays in the order of the catalogue. */
const FIRST = ['Eyes and face', 'Body', 'Clones'];
export const inRow = (groups: string[]) => [...FIRST.filter((g) => groups.includes(g)), ...groups.filter((g) => !FIRST.includes(g))];
const read = (k: string): string[] => { try { const v = JSON.parse(localStorage.getItem(k) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } };
const write = (k: string, v: string[]) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage is off: kept until the page closes */ } };
const memory = new Map<string, string[]>();
const watchers = new Set<() => void>(), watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
/** The favourites of one kind, the same everywhere: the star beside the settings and the list in the library. */
export const useStars = (kind: Kind) => {
  const k = `epic-stars-${kind}`, v = useSyncExternalStore(watch, () => { let q = memory.get(k); if (!q) memory.set(k, (q = read(k))); return q; });
  return { stars: v, toggle: (id: string) => { const next = v.includes(id) ? v.filter((x) => x !== id) : [id, ...v]; memory.set(k, next); write(k, next); for (const f of watchers) f(); } };
};

/** The last ones used, newest first. */
const useRecent = (kind: Kind) => {
  const k = `epic-recent-${kind}`, [v, set] = useState(() => memory.get(k) ?? read(k));
  return { recent: v, used: (id: string) => { const next = [id, ...v.filter((x) => x !== id)].slice(0, 12); memory.set(k, next); write(k, next); set(next); } };
};

const FIRST_TILES = 24;
const FxTile = ({ kind, item, on, star, onPick }: { kind: Kind; item: Item; on: boolean; star: boolean; onPick: () => void }) => {
  const cv = useRef<HTMLCanvasElement>(null), [over, setOver] = useState(false);
  usePreview(cv, kind, item.id, over || on);
  return (
    <button type="button" className={`tile fx-tile${on ? ' on' : ''}`} aria-pressed={on} onClick={onPick} title={item.name}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOver(true); }} onPointerLeave={() => setOver(false)}>
      <span className="tile-pic"><canvas ref={cv} width={8} height={8} />{star && <i className="fx-star"><Icon n="star" s={13} /></i>}</span><span className="tile-name">{item.name}</span>
    </button>
  );
};

export const Grid = ({ kind, items, value, onPick, none, bare, children }: { bare?: boolean /* what is chosen has its settings elsewhere */; kind: Kind; items: Item[]; value: string; onPick: (id: string) => void; none?: boolean; children?: ReactNode }) => {
  const [group, setGroup] = useState('all'), [q, setQ] = useState(''), { stars, toggle } = useStars(kind), { recent, used } = useRecent(kind), phone = usePhone(), [looking, setLooking] = useState(false), [shown, setShown] = useState(recent) /* stands still while choosing from it */, box = !phone || looking;
  const from = useStore((s) => `${mainTrack(s.project).clips.map((c) => c.assetId).join()}|${s.sel.at(-1)}`);
  useEffect(() => { void takeSample(); }, [from]);
  const grid = useRef<HTMLDivElement>(null); useEffect(() => { if (value) grid.current?.querySelector('.tile.on')?.scrollIntoView({ block: phone ? 'center' : 'nearest' }); }, []);
  // Recent joins the row with the first choice and would push the chosen group out of sight.
  const row = useRef<HTMLDivElement>(null), again = recent.length > 0; useEffect(() => { row.current?.querySelector('.chips .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [group, again]);
  const groups = useMemo(() => inRow([...new Set(items.map((i) => i.group))]), [items]), find = q.trim().toLowerCase();
  const list = find ? items.filter((i) => `${i.name} ${i.group} ${kind in ALSO ? ALSO[kind as 'effect' | 'transition'][i.id] ?? '' : ''}`.toLowerCase().includes(find)) : group === 'stars' || group === 'recent' ? (group === 'stars' ? stars : shown).map((s) => items.find((i) => i.id === s)).filter((i): i is Item => !!i) : group === 'all' ? items : items.filter((i) => i.group === group);
  // A weak phone needs half a second to build all of them at once, so the first screenful comes alone and the rest right after it.
  const [some, setSome] = useState(FIRST_TILES), upTo = Math.max(some, list.findIndex((i) => i.id === value) + 9), more = upTo < list.length;
  useEffect(() => { if (!more) return; const h = setTimeout(() => setSome(upTo * 3), 50); return () => clearTimeout(h); }, [more, upTo]);
  return (
    <div className="fx">
      {box && <label className="fx-find"><Icon n="search" s={18} /><input type="search" autoFocus={looking} placeholder={`Search ${items.length} ${kind === 'effect' ? 'effects' : kind === 'filter' ? 'filters' : 'transitions'}`} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} aria-label="Search" />{looking && <Btn icon="close" title="Close search" onClick={() => { setLooking(false); setQ(''); }} />}</label>}
      {!find && !(phone && looking) && <div className="fx-chips" ref={row}>{phone && <Btn icon="search" title="Search" onClick={() => setLooking(true)} />}<Chips value={group} onChange={(g) => { const b = grid.current?.closest('.sheet-body'), f = grid.current?.closest('.fx'); if (b && f) b.scrollTop += f.getBoundingClientRect().top - b.getBoundingClientRect().top; /* the new group from its top, with all the room there is */ setGroup(g); setSome(FIRST_TILES); setShown(recent); }} items={[{ id: 'all', name: 'All' }, { id: 'stars', name: 'Favourites' }, ...(recent.length ? [{ id: 'recent', name: 'Recent' }] : []), ...groups.map((g) => ({ id: g, name: g }))]} /></div>}
      <div className="grid fx-grid" ref={grid}>
        {none && !find && group !== 'stars' && group !== 'recent' && <button type="button" className={`tile${value ? '' : ' on'}`} aria-pressed={!value} onClick={() => onPick('')}><span className="tile-pic fx-none"><Icon n="close" s={24} /></span><span className="tile-name">None</span></button>}
        {(more ? list.slice(0, upTo) : list).map((i) => <FxTile key={i.id} kind={kind} item={i} on={i.id === value} star={stars.includes(i.id)} onPick={() => { if (i.id !== value) used(i.id); onPick(i.id); }} />)}
      </div>
      {!list.length && <p className="fx-note">{find ? 'Nothing by that name.' : 'Choose one you like, then tap the star to keep it here.'}</p>}
      {!bare && (value || children) && <div className="fx-bar">{value && <div className="fx-bar-top"><b>{items.find((i) => i.id === value)?.name ?? ''}</b><button type="button" className={`fx-fav${stars.includes(value) ? ' on' : ''}`} aria-pressed={stars.includes(value)} title={stars.includes(value) ? 'Remove from favourites' : 'Add to favourites'} aria-label="Favourite" onClick={() => toggle(value)}><Icon n="star" s={20} /></button></div>}{children}</div>}
    </div>
  );
};
