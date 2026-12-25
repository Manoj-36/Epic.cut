// The library: every project on this device as a list, with search, order and kinds, and the Trash they stay in for a while.
import { useEffect, useMemo, useRef, useState } from 'react';
import { type Origin, fmtTime } from '../../core/model.ts';
import { Btn } from '../kit.tsx';
import { Icon } from '../icons.tsx';
import { toast } from '../store.ts';
import { type Item, Menu } from './Menu.tsx';
import { backup } from './ProjectMenu.tsx';
import { type Card, TRASH_DAYS, deleteProject, duplicateProject, freeSpace, openBackup, openProject, pickFiles, purge, renameProject, restoreProject, sizeText, useShelf } from './storage.ts';

export const Cover = ({ c }: { c: Card }) => {
  const [url, setUrl] = useState('');
  useEffect(() => { if (!c.cover) return; const u = URL.createObjectURL(c.cover); setUrl(u); return () => URL.revokeObjectURL(u); }, [c.cover]);
  return <span className="cover">{url ? <img src={url} alt="" draggable={false} /> : <Icon n="media" s={24} />}</span>;
};
export const bringBackup = () => void pickFiles('.epiccut,application/octet-stream', false).then((f) => f[0] && openBackup(f[0]));

type Kind = 'all' | 'video' | Origin;
const KINDS: { id: Kind; name: string; none: string }[] = [{ id: 'all', name: 'All', none: 'No projects yet' }, { id: 'video', name: 'Video', none: 'No videos yet' }, { id: 'template', name: 'Template', none: 'Nothing made from a template yet' }, { id: 'copy', name: 'Match edit', none: 'No matched edits yet' }, { id: 'podcast', name: 'Podcast', none: 'No podcasts yet' }];
const ORDERS = { newest: ['Last edited', (a: Card, b: Card) => b.modified - a.modified], created: ['Newest first', (a: Card, b: Card) => b.created - a.created], name: ['Name', (a: Card, b: Card) => a.name.localeCompare(b.name, undefined, { numeric: true })], long: ['Longest first', (a: Card, b: Card) => b.duration - a.duration], big: ['Largest first', (a: Card, b: Card) => b.bytes - a.bytes] } as const;
type Order = keyof typeof ORDERS;
const when = (t: number) => { const d = new Date(t); return `${d.toLocaleDateString(undefined, { day: '2-digit', month: '2-digit', year: 'numeric' })} ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`; };
const daysLeft = (c: Card) => { const n = Math.max(1, Math.ceil(TRASH_DAYS - (Date.now() - c.deleted!) / 864e5)); return `${n} day${n === 1 ? '' : 's'} left`; };
const many = (n: number) => `${n} project${n === 1 ? '' : 's'}`;

/** A question before something that cannot be taken back. */
const Ask = ({ title, text, yes, onYes, close }: { title: string; text: string; yes: string; onYes: () => void; close: () => void }) => {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const was = document.activeElement as HTMLElement | null; box.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; addEventListener('keydown', k); return () => { removeEventListener('keydown', k); was?.focus?.(); }; }, []); // eslint-disable-line
  return <div className="xback is-ask" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}><div className="ask" role="alertdialog" aria-modal="true" aria-labelledby="ask-h" aria-describedby="ask-p" tabIndex={-1} ref={box}><h2 id="ask-h">{title}</h2><p id="ask-p">{text}</p><div><Btn onClick={close}>Keep</Btn><Btn kind="danger" onClick={() => { close(); onYes(); }}>{yes}</Btn></div></div></div>;
};

const Row = ({ c, picking, on, pick, ask }: { c: Card; picking: boolean; on: boolean; pick: () => void; ask: () => void }) => {
  const opening = useShelf((s) => s.opening === c.id), [naming, setNaming] = useState(false);
  const rename = (v: string) => { setNaming(false); if (v.trim() && v !== c.name) void renameProject(c.id, v); };
  const items: Item[] = c.deleted ? [{ name: 'Bring back', icon: 'undo', run: () => void restoreProject(c.id) }, { name: 'Delete for good', icon: 'trash', danger: true, run: ask }] : [
    { name: 'Rename', icon: 'edit', run: () => setNaming(true) }, { name: 'Duplicate', icon: 'duplicate', run: () => void duplicateProject(c.id) },
    { name: 'Save a backup file', icon: 'download', run: () => void backup(c.id) }, { name: 'Delete', icon: 'trash', danger: true, run: () => void deleteProject(c.id) },
  ];
  const facts = <><small>{c.deleted ? daysLeft(c) : when(c.modified)}</small><small className="row-signs"><Icon n="scissors" s={13} />{fmtTime(c.duration).replace(/\.\d+$/, '')}{c.bytes > 0 && <><i />{sizeText(c.bytes)}</>}</small></>;
  return (
    <li className={`card row${opening ? ' busy' : ''}${on ? ' on' : ''}`}>
      <button type="button" className="card-open" aria-pressed={picking ? on : undefined} disabled={naming} onClick={() => { if (picking) pick(); else if (c.deleted) toast(`"${c.name}" is in the Trash.`, { action: { label: 'Bring back', run: () => void restoreProject(c.id) } }); else void openProject(c.id); }} aria-label={picking ? `Choose ${c.name}` : c.deleted ? `${c.name}, in the Trash` : `Open ${c.name}`}>
        <span className="row-pic"><Cover c={c} />{opening && <i className="spin" />}</span>{!naming && <span className="row-text"><strong>{c.name}</strong>{facts}</span>}
      </button>
      {naming && <input autoFocus defaultValue={c.name} maxLength={80} aria-label="Project name" enterKeyHint="done" onFocus={(e) => e.target.select()} onBlur={(e) => rename(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = c.name; e.currentTarget.blur(); } }} />}
      {picking ? <span className={`tickbox${on ? ' on' : ''}`} aria-hidden="true">{on && <Icon n="check" s={16} />}</span> : <Menu label={`Actions for ${c.name}`} items={items}><Icon n="more" s={20} /></Menu>}
    </li>
  );
};

export const Shelf = ({ title, empty }: { title: string; empty: React.ReactNode }) => {
  const all = useShelf((s) => s.cards), ready = useShelf((s) => s.ready), mode = useShelf((s) => s.mode);
  const [trash, setTrash] = useState(false), [kind, setKind] = useState<Kind>('all'), [order, setOrder] = useState<Order>('newest'), [find, setFind] = useState<string | null>(null), [picked, setPicked] = useState<Set<string> | null>(null), [ask, setAsk] = useState<Card[] | null>(null);
  const here = useMemo(() => all.filter((c) => !c.deleted), [all]), bin = useMemo(() => all.filter((c) => c.deleted && c.clips).sort((a, b) => b.deleted! - a.deleted!), [all]);
  const word = (find ?? '').trim().toLowerCase();
  const list = useMemo(() => { const l = (trash ? bin : here.filter((c) => kind === 'all' || (c.from ?? 'video') === kind)).filter((c) => !word || c.name.toLowerCase().includes(word)); return trash ? l : [...l].sort(ORDERS[order][1]); }, [trash, bin, here, kind, word, order]);
  const chosen = list.filter((c) => picked?.has(c.id)), pick = (id: string) => setPicked((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const go = (t: boolean) => { setTrash(t); setPicked(null); };
  const each = async (f: (id: string) => unknown) => { const l = chosen; setPicked(null); for (const c of l) await f(c.id); return l.length; };
  return (
    <section className={`shelf${trash ? ' is-bin' : ''}`} aria-labelledby="yours-h">
      <header>
        <h2 id="yours-h">{title}</h2><span className="grow" />
        <Btn icon="search" title="Search projects" on={find !== null} onClick={() => setFind(find === null ? '' : null)} />
        {!trash && <Menu label="Order" items={(Object.keys(ORDERS) as Order[]).map((o) => ({ name: ORDERS[o][0], icon: o === order ? 'check' : 'none', on: o === order, run: () => setOrder(o) }))}><Icon n="sort" s={21} /></Menu>}
        <Menu label="More" items={[{ name: 'Open a backup', icon: 'folder', run: bringBackup }, ...(mode === 'device' ? [{ name: 'Free up space', icon: 'wand', run: () => void freeSpace() }] : [])]}><Icon n="more" s={21} /></Menu>
      </header>
      {find !== null && <label className="shelf-find"><Icon n="search" s={18} /><input autoFocus type="search" value={find} placeholder="Name of a project" aria-label="Name of a project" onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setFind(null); }} /></label>}
      <div className="shelf-tabs" role="tablist">{[false, true].map((t) => <button type="button" key={+t} role="tab" aria-selected={t === trash} onClick={() => go(t)}>{t ? 'Trash' : 'Projects'}</button>)}</div>
      {!trash && here.length > 0 && <div className="shelf-kinds">{KINDS.map((k) => <button type="button" key={k.id} aria-pressed={k.id === kind} onClick={() => { setKind(k.id); setPicked(null); }}>{k.name}</button>)}</div>}
      {(trash ? bin : here).length > 0 && <div className="shelf-count"><span>{picked ? `${chosen.length} chosen` : many(list.length)}</span>{list.length > 0 && <button type="button" onClick={() => setPicked(picked ? null : new Set())}>{picked ? 'Done' : 'Select'}</button>}{!picked && trash && bin.length > 0 && <button type="button" onClick={() => setAsk(bin)}>Empty</button>}</div>}
      {trash && bin.length > 0 && <p className="shelf-say">Deleted projects stay here for {TRASH_DAYS} days, then they go for good.</p>}
      {list.length > 0 ? <ul className="rows">{list.map((c) => <Row key={c.id} c={c} picking={!!picked} on={!!picked?.has(c.id)} pick={() => pick(c.id)} ask={() => setAsk([c])} />)}</ul>
        : ready && (trash ? !bin.length ? <p className="shelf-none">The Trash is empty. Deleted projects stay here for {TRASH_DAYS} days.</p> : <p className="shelf-none">Nothing with this name.</p> : !here.length ? empty : <p className="shelf-none">{word ? 'Nothing with this name.' : KINDS.find((k) => k.id === kind)!.none}</p>)}
      {picked && <div className="shelf-do" role="toolbar" aria-label="Chosen projects">
        <Btn onClick={() => setPicked(chosen.length === list.length ? new Set() : new Set(list.map((c) => c.id)))}>{chosen.length === list.length ? 'None' : 'All'}</Btn><span className="grow" />
        {trash ? <><Btn icon="undo" disabled={!chosen.length} onClick={() => void each(restoreProject).then((n) => toast(`Brought back ${many(n)}`))}>Bring back</Btn><Btn kind="danger" icon="trash" disabled={!chosen.length} onClick={() => setAsk(chosen)}>Delete for good</Btn></>
          : <Btn kind="danger" icon="trash" disabled={!chosen.length} onClick={() => { const ids = chosen.map((c) => c.id); void each((id) => deleteProject(id, true)).then((n) => toast(`Moved ${many(n)} to the Trash`, { action: { label: 'Undo', run: () => { for (const i of ids) void restoreProject(i); } } })); }}>Delete</Btn>}
      </div>}
      {ask && <Ask title={ask.length === 1 ? `Delete "${ask[0].name}" for good?` : `Delete ${many(ask.length)} for good?`} text="The project and its files leave this device. This cannot be taken back." yes="Delete for good" close={() => setAsk(null)} onYes={() => { const ids = ask.map((c) => c.id); setPicked(null); void (async () => { for (const i of ids) await purge(i); })(); }} />}
    </section>
  );
};
