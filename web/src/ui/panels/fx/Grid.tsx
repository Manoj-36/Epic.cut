// The picker used for effects, filters and transitions: tabs by theme, search, favorites and a wall of pictures.
// On a phone its top line stands in the line of the sheet's tick (fx.css), and everything else scrolls under it.
import { find as sought, plain, useAsks, wanted } from '../../edit/find.ts';
import { type CSSProperties, type ReactNode, createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Btn } from '../../kit.tsx';
import { Icon } from '../../icons.tsx';
import { usePhone } from '../../phone.ts';
import { useSwipe } from '../../swipe.ts';
import { ALSO, GROUP_WORDS } from '../../../core/catalog.ts';
import { mainTrack } from '../../../core/model.ts';
import { SHELVES, type ShelfSet } from '../../../core/shelves.ts';
import { guess } from '../../../engine/device.ts';
import { usePlaying, useStore } from '../../store.ts';
import { takeSample, usePreview } from './preview.ts';
import { useTile, useTiles } from './tiles.ts';
import type { Kind } from './preview.worker.ts';
import '../fx.css';

export interface Item { id: string; name: string; group: string }
const read = (k: string): string[] => { try { const v = JSON.parse(localStorage.getItem(k) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } };
const write = (k: string, v: string[]) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage is off: kept until the page closes */ } };
const memory = new Map<string, string[]>();
const watchers = new Set<() => void>(), watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
/** The favorites of one kind, the same everywhere: the bookmark beside the settings and the list in the library. */
export const useStars = (kind: Kind | 'move-in' | 'move-loop') => {
  const k = `epic-stars-${kind}`, v = useSyncExternalStore(watch, () => { let q = memory.get(k); if (!q) memory.set(k, (q = read(k))); return q; });
  return { stars: v, toggle: (id: string) => { const next = v.includes(id) ? v.filter((x) => x !== id) : [id, ...v]; memory.set(k, next); write(k, next); for (const f of watchers) f(); } };
};

/** The last ones used, newest first. */
const useRecent = (kind: Kind) => {
  const k = `epic-recent-${kind}`, [v, set] = useState(() => memory.get(k) ?? read(k));
  return { recent: v, used: (id: string) => { const next = [id, ...v.filter((x) => x !== id)].slice(0, 12); memory.set(k, next); write(k, next); set(next); } };
};

/** Whether all settings of the chosen look are in the open. A second tap on its tile opens and closes them. */
const Open = createContext<[boolean, (v: boolean) => void] | null>(null);
export const useOpen = (first: () => boolean) => { const own = useState(first); return useContext(Open) ?? own; };

/** The colour under a filter's picture where none was made for it. */
const BAND: Record<string, string> = { Life: '#4f7fa3', Portrait: '#9a6250', Food: '#a8642a', Scenery: '#2f7a78', Night: '#3a3a78', Festival: '#a3541f', Movies: '#1f5a5c', Film: '#7a5a34', 'Black & white': '#565656', Stylized: '#8a2f6a' };

/** A look without a finished picture is shown on the person's own clip. Only then is a frame of it read: that takes a decoder away from the film. */
const Live = ({ kind, id, on }: { kind: Kind; id: string; on: boolean }) => {
  const cv = useRef<HTMLCanvasElement>(null);
  const from = useStore((s) => `${mainTrack(s.project).clips.map((c) => c.assetId).join()}|${s.sel.at(-1)}`);
  useEffect(() => { void takeSample(); }, [from]);
  usePreview(cv, kind, id, on); return <canvas ref={cv} width={8} height={8} />;
};
/** One clock for all moving pictures, so that they are drawn in one go. It only runs while there are some. */
const reels = new Set<(i: number) => void>(); let turns = 0, clock = 0;
const reel = (f: (i: number) => void) => { reels.add(f); if (!clock) clock = window.setInterval(() => { turns++; for (const g of reels) g(turns); }, 1000 / 12); return () => { reels.delete(f); if (!reels.size) { clearInterval(clock); clock = 0; } }; };
/** The moving picture: frames in one sheet, shown one after another. */
const Film = ({ src, n, cols }: { src: string; n: number; cols: number }) => {
  const box = useRef<HTMLElement>(null), rows = Math.ceil(n / cols);
  useEffect(() => { const from = turns; return reel((k) => { const i = (k - from) % n, x = i % cols, y = Math.floor(i / cols); if (box.current) box.current.style.backgroundPosition = `${cols > 1 ? (x / (cols - 1)) * 100 : 0}% ${rows > 1 ? (y / (rows - 1)) * 100 : 0}%`; }); }, [n, cols, rows]);
  return <i ref={box} className="fx-film" style={{ backgroundImage: `url(${src})`, backgroundSize: `${cols * 100}% ${rows * 100}%` }} />;
};
/** Moving pictures on the wall of a phone, where no mouse can point at one. Not beside a playing film, which needs the phone for itself, and not on a weak one. */
const useWall = () => { const phone = usePhone(), playing = usePlaying(), weak = useMemo(() => guess().tier === 'low', []); return phone && !playing && !weak; };
/** The picture of a look: the finished one, else a live one. */
export const Pic = ({ kind, id, live = false, wall = false, children }: { kind: Kind; id: string; live?: boolean; wall?: boolean /* moves while it is in sight */; children?: ReactNode }) => {
  const box = useRef<HTMLSpanElement>(null), { ready, has, src, film, roll, bad } = useTile(box, kind, id, live, wall);
  return <span className="tile-pic" ref={box}>{ready && !has && <Live kind={kind} id={id} on={live} />}{src && <img src={src} alt="" draggable={false} onError={bad} />}{film && roll && <Film key={film} src={film} n={roll[3]} cols={roll[4]} />}{children}</span>;
};

const FxTile = ({ kind, item, on, kept, band, wall, onPick }: { kind: Kind; item: Item; on: boolean; kept: boolean; band?: string; wall: boolean; onPick: () => void }) => {
  const [over, setOver] = useState(false);
  return (
    <button type="button" className={`tile fx-tile${band ? ' fx-card' : ''}${on ? ' on' : ''}`} style={band ? { '--band': band } as CSSProperties : undefined} aria-pressed={on} onClick={onPick} title={item.name}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOver(true); }} onPointerLeave={() => setOver(false)}>
      <Pic kind={kind} id={item.id} live={over} wall={wall}>{kept && <i className="fx-kept"><Icon n="bookmark" s={12} /></i>}{on && <i className="fx-set"><Icon n="adjust" s={24} /></i>}</Pic><span className="tile-name">{item.name}</span>
    </button>
  );
};

/** What a word finds: names first, then other words, then whole groups. */
const search = (kind: Kind, items: Item[], find: string) => {
  const also = ALSO[kind as keyof typeof ALSO] ?? {}, rank = (i: Item) => { const n = plain(i.name), w = `|${plain(also[i.id] ?? '')}`; return n.startsWith(find) ? 0 : n.includes(find) ? 1 : w.includes(`|${find}`) ? 2 : w.includes(find) ? 3 : `${i.group} ${kind === 'filter' ? GROUP_WORDS[i.group] ?? '' : ''}`.toLowerCase().includes(find) ? 4 : 9; };
  return items.map((i): [Item, number] => [i, rank(i)]).filter((x) => x[1] < 9).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
};

const FAV = '\u2606', RECENT = 'Recent';
export const Grid = ({ kind, set = kind as ShelfSet, items, value, onPick, none, bare, head, lead, tool, children }: {
  tool?: ReactNode /* a button beside the search */;
  bare?: boolean /* what is chosen has its settings elsewhere */; kind: Kind; set?: ShelfSet /* which tabs */; items: Item[]; value: string; onPick: (id: string) => void; none?: boolean;
  head?: ReactNode /* the top line, in place of the search field */; lead?: ReactNode /* above the pictures, scrolls with them */; children?: ReactNode;
}) => {
  const shelves = SHELVES[set], phone = usePhone(), { stars, toggle } = useStars(kind), { recent, used } = useRecent(kind), bands = useTiles()?.bands, moving = useWall();
  const [tab, setTab] = useState(() => (shelves.find((s) => !value || s.ids.includes(value)) ?? shelves[0]).name), [from] = useState(() => wanted(kind)), [q, setQ] = useState(from), [looking, setLooking] = useState(!!from), [shown, setShown] = useState(recent) /* stands still while choosing from it */, [open, setOpen] = useState(false);
  // Found by the search over everything while this picker is open already.
  const asks = useAsks(), [was, setWas] = useState(asks); if (was !== asks) { setWas(asks); if (sought.want?.kind === kind) { setQ(sought.want.name); setLooking(true); } } useEffect(() => { wanted(kind); }, [asks]);
  const top = useRef<HTMLDivElement>(null), row = useRef<HTMLDivElement>(null), grid = useRef<HTMLDivElement>(null), wall = useRef<HTMLDivElement>(null), again = recent.length > 0;
  useEffect(() => { if (value) grid.current?.querySelector('.tile.on')?.scrollIntoView({ block: phone ? 'center' : 'nearest' }); }, []);
  // The bar with the settings must not lie over what they belong to.
  useEffect(() => {
    const b = grid.current?.closest('.sheet-body'), e = grid.current?.querySelector('.tile.on'), bar = grid.current?.closest('.fx')?.querySelector('.fx-bar'); if (!phone || !value || !b || !e || !bar || !top.current) return;
    const r = e.getBoundingClientRect(), hi = top.current.getBoundingClientRect().bottom + 6, lo = bar.getBoundingClientRect().top - 6;
    if (r.bottom > lo || r.top < hi) b.scrollBy({ top: r.bottom > lo && r.bottom - lo < r.top - hi ? r.bottom - lo : r.top - hi, behavior: 'smooth' });
  }, [open, value, phone]);
  // The chosen tab in the middle of its row, so that the ones beside it can be reached.
  useEffect(() => { const r = row.current, e = r?.querySelector<HTMLElement>('.on'); if (r && e) r.scrollLeft = e.offsetLeft - (r.clientWidth - e.offsetWidth) / 2; }, [tab, again, looking]);
  // A mouse wheel turns the row too.
  useEffect(() => { const r = row.current; if (!r) return; const f = (e: WheelEvent) => { if (!e.deltaX && r.scrollWidth > r.clientWidth) { e.preventDefault(); r.scrollLeft += e.deltaY; } }; r.addEventListener('wheel', f, { passive: false }); return () => r.removeEventListener('wheel', f); }, [looking, !q.trim()]);
  const go = (name: string) => { setTab(name); setShown(recent); const b = grid.current?.closest('.sheet-body, .lib'); if (b && top.current) { const gap = grid.current!.getBoundingClientRect().top - top.current.getBoundingClientRect().bottom; if (gap < 0) b.scrollTop += gap - 4; } };
  const byId = (ids: string[]) => ids.map((s) => items.find((i) => i.id === s)).filter((i): i is Item => !!i), find = plain(q.trim());
  const list = find ? search(kind, items, find) : byId(tab === FAV ? stars : tab === RECENT ? shown : shelves.find((s) => s.name === tab)?.ids ?? shelves[0].ids);
  const names = shelves.map((s) => s.name); if (again) names.splice(1, 0, RECENT); const all = [FAV, ...names], beside = (way: 1 | -1) => (find || looking ? undefined : all[all.indexOf(tab) + way]);
  useSwipe(wall, (way) => beside(way) !== undefined, (way) => { const n = beside(way); if (n) go(n); });
  const what = kind === 'effect' ? 'effects' : kind === 'filter' ? 'filters' : 'transitions', fold = phone && !!head /* the search field takes the place of the tabs */;
  const field = <label className="fx-find"><Icon n="search" s={18} /><input type="search" autoFocus={looking} placeholder={`Search ${what}`} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} aria-label="Search" />{looking && <Btn icon="close" title="Close search" onClick={() => { setLooking(false); setQ(''); }} />}</label>;
  const kept = stars.includes(value);
  return (
    <Open.Provider value={phone ? [open, setOpen] : null}>
      <div className="fx">
        <div className="fx-top" ref={top}>
          {head && <div className="fx-line1">{head}</div>}
          {!fold && <div className="fx-line1">{field}{tool}</div>}
          {fold && looking ? field : !find && <div className="fx-chips">
            {fold && <Btn icon="search" title="Search" onClick={() => setLooking(true)} />}{fold && tool}
            <button type="button" className={`fx-mark${tab === FAV ? ' on' : ''}`} aria-pressed={tab === FAV} title="Favorites" aria-label="Favorites" onClick={() => go(FAV)}><Icon n="bookmark" s={20} /></button>
            <div className="fx-tabs" ref={row}>{names.map((n) => <button type="button" key={n} className={n === tab ? 'on' : ''} aria-pressed={n === tab} onClick={() => go(n)}>{n}</button>)}</div>
          </div>}
        </div>
        {lead && !find && <div className="fx-lead">{lead}</div>}
        <div className="fx-wall" ref={wall}>
        <div className={`grid fx-grid${kind === 'filter' ? ' fx-cards' : ''}`} ref={grid}>
          {none && !find && tab !== FAV && tab !== RECENT && <button type="button" className={`tile fx-no${kind === 'filter' ? ' fx-card' : ''}${value ? '' : ' on'}`} aria-pressed={!value} onClick={() => onPick('')}><span className="tile-pic fx-none"><Icon n="ban" s={26} /></span><span className="tile-name">None</span></button>}
          {list.map((i) => <FxTile key={i.id} kind={kind} item={i} wall={moving} on={i.id === value} kept={stars.includes(i.id)} band={kind === 'filter' ? bands?.[i.id] ?? BAND[i.group] ?? '#4a4a4a' : undefined} onPick={() => { if (i.id === value && phone) { setOpen(!open); return; } if (i.id !== value) used(i.id); onPick(i.id); }} />)}
        </div>
        {!list.length && <p className="fx-note">{find ? 'Nothing by that name.' : 'Choose one you like, then tap the bookmark to keep it here.'}</p>}
        </div>
        {!bare && value && <div className={`fx-bar${open ? ' open' : ''}`}><div className="fx-bar-top"><b>{items.find((i) => i.id === value)?.name ?? ''}</b><button type="button" className={`fx-fav${kept ? ' on' : ''}`} aria-pressed={kept} title={kept ? 'Remove from favorites' : 'Add to favorites'} aria-label="Favorite" onClick={() => toggle(value)}><Icon n="bookmark" s={20} /></button></div>{children}</div>}
      </div>
    </Open.Provider>
  );
};
