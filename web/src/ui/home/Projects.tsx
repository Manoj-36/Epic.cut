// Every project on this device, in its own shape, by when it was last touched. A tap opens one, holding it starts choosing
// several. What was deleted stays in "Recently deleted" for a while, the last line of the page.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Btn } from '../kit.tsx';
import { Icon } from '../icons.tsx';
import { tick } from '../phone.ts';
import { set, toast } from '../store.ts';
import { Cover } from './Hero.tsx';
import { Menu } from './Menu.tsx';
import { backup } from './ProjectMenu.tsx';
import { groupOf, long, rowsOf, shape } from './rows.ts';
import { type Card, KEPT_DAYS, deleteProjects, duplicateProject, freeSpace, openBackup, openProject, pickFiles, purge, renameProject, restoreProject, sizeText, useShelf } from './storage.ts';

export const bringBackup = () => void pickFiles('.epiccut,application/octet-stream', false).then((f) => f[0] && openBackup(f[0]));
const ORDERS = { newest: ['Last edited', (a: Card, b: Card) => b.modified - a.modified], created: ['Newest first', (a: Card, b: Card) => b.created - a.created], name: ['Name', (a: Card, b: Card) => a.name.localeCompare(b.name, undefined, { numeric: true })], long: ['Longest first', (a: Card, b: Card) => b.duration - a.duration], big: ['Largest first', (a: Card, b: Card) => b.bytes - a.bytes] } as const;
type Order = keyof typeof ORDERS;
const many = (n: number) => `${n} project${n === 1 ? '' : 's'}`;
const daysLeft = (c: Card) => { const n = Math.max(1, Math.ceil(KEPT_DAYS - (Date.now() - c.deleted!) / 864e5)); return `${n} day${n === 1 ? '' : 's'} left`; };
/** What deleting these for good gives back: files another project uses stay. */
const spaceOf = (gone: Card[], all: Card[]) => { const used = new Set(all.filter((c) => !gone.includes(c)).flatMap((c) => c.assets)); let sum = 0; for (const c of gone) { if (c.assets.length && c.assets.every((a) => used.has(a))) continue; sum += c.bytes; for (const a of c.assets) used.add(a); } return sum; };

/** A question before something that cannot be taken back. */
const Ask = ({ title, text, yes, onYes, close }: { title: string; text: string; yes: string; onYes: () => void; close: () => void }) => {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const was = document.activeElement as HTMLElement | null; box.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }; addEventListener('keydown', k, true); return () => { removeEventListener('keydown', k, true); was?.focus?.(); }; }, []); // eslint-disable-line
  return <div className="xback" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}><div className="ask" role="alertdialog" aria-modal="true" aria-labelledby="ask-h" aria-describedby="ask-p" tabIndex={-1} ref={box}><h2 id="ask-h">{title}</h2><p id="ask-p">{text}</p><div><Btn onClick={close}>Keep</Btn><Btn kind="danger" onClick={() => { close(); onYes(); }}>{yes}</Btn></div></div></div>;
};

interface One { c: Card; h: number; picking: boolean; on: boolean; naming: boolean; bin: boolean; pick: () => void; hold: () => void; name: (v: string | null) => void; startName: () => void }
const Piece = ({ c, h, picking, on, naming, bin, pick, hold, name, startName }: One) => {
  const opening = useShelf((s) => s.opening === c.id), timer = useRef(0), held = useRef(false), from = useRef([0, 0]);
  const stop = () => { clearTimeout(timer.current); timer.current = 0; };
  useEffect(() => stop, []);
  return (
    <li className={`card${opening ? ' busy' : ''}${on ? ' on' : ''}`} style={{ width: h * shape(c) }}>
      <button type="button" className="card-open" style={{ height: h }} aria-pressed={picking ? on : undefined} aria-label={picking ? `Choose ${c.name}` : bin ? `${c.name}, deleted, ${daysLeft(c)}` : `Open ${c.name}, ${long(c.duration)}`}
        onPointerDown={(e) => { held.current = false; from.current = [e.clientX, e.clientY]; if (e.button || picking) return; stop(); timer.current = window.setTimeout(() => { held.current = true; tick(); hold(); }, 420); }}
        onPointerMove={(e) => { if (Math.hypot(e.clientX - from.current[0], e.clientY - from.current[1]) > 9) stop(); }} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop}
        onContextMenu={(e) => { e.preventDefault(); if (!picking && !held.current) { stop(); hold(); } }}
        onClick={() => { if (held.current) { held.current = false; return; } if (picking) pick(); else if (bin) toast(`"${c.name}" was deleted.`, { action: { label: 'Bring back', run: () => void restoreProject(c.id) } }); else void openProject(c.id); }}>
        <Cover c={c} />{opening && <i className="spin" />}{picking && <em className={on ? 'on' : ''}>{on && <Icon n="check" s={18} />}</em>}
      </button>
      <div className="card-foot">
        {naming ? <input autoFocus defaultValue={c.name} maxLength={80} aria-label="Project name" enterKeyHint="done" onFocus={(e) => e.target.select()} onBlur={(e) => name(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = c.name; e.currentTarget.blur(); } }} />
          : <span><strong>{c.name}</strong><small>{bin ? daysLeft(c) : long(c.duration)}</small></span>}
        {!picking && !naming && <Menu label={`Actions for ${c.name}`} items={bin ? [{ name: 'Bring back', icon: 'undo', run: () => void restoreProject(c.id) }, { name: 'Select', icon: 'check', run: hold }] : [
          { name: 'Rename', icon: 'edit', run: startName }, { name: 'Duplicate', icon: 'duplicate', run: () => void duplicateProject(c.id) }, { name: 'Select', icon: 'check', run: hold },
          { name: 'Save a backup file', icon: 'download', hint: c.bytes ? sizeText(c.bytes) : undefined, run: () => void backup(c.id) }, { name: 'Delete', icon: 'trash', danger: true, run: () => void deleteProjects([c.id]) },
        ]}><Icon n="more" s={20} /></Menu>}
      </div>
    </li>
  );
};

export const Projects = ({ back, start, busy, notes }: { back: () => void; start: () => void; busy: boolean; notes: React.ReactNode }) => {
  const all = useShelf((s) => s.cards), ready = useShelf((s) => s.ready), mode = useShelf((s) => s.mode), box = useRef<HTMLDivElement>(null), [width, setWidth] = useState(0);
  const [bin, setBin] = useState(false), [order, setOrder] = useState<Order>('newest'), [find, setFind] = useState<string | null>(null), [picked, setPicked] = useState<Set<string> | null>(null), [naming, setNaming] = useState(''), [ask, setAsk] = useState<Card[] | null>(null);
  useLayoutEffect(() => { const b = box.current!, f = () => setWidth(b.clientWidth); f(); const o = new ResizeObserver(f); o.observe(b); return () => o.disconnect(); }, []);
  const gone = useMemo(() => all.filter((c) => c.deleted && c.clips).sort((a, b) => b.deleted! - a.deleted!), [all]), here = useMemo(() => all.filter((c) => !c.deleted), [all]);
  const word = (find ?? '').trim().toLowerCase(), list = useMemo(() => { const l = (bin ? gone : here).filter((c) => !word || c.name.toLowerCase().includes(word)); return bin ? l : [...l].sort(ORDERS[order][1]); }, [bin, gone, here, word, order]);
  const chosen = list.filter((c) => picked?.has(c.id)), one = chosen.length === 1 ? chosen[0] : null;
  const pick = (id: string) => setPicked((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const leave = () => { if (picked) setPicked(null); else if (find !== null) setFind(null); else if (bin) setBin(false); else back(); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key !== 'Escape' || ask || document.querySelector('[aria-modal=true],[role=menu]')) return; leave(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  useEffect(() => { if (bin && !gone.length) { setBin(false); setPicked(null); } }, [bin, gone.length]);
  const each = async (f: (id: string) => unknown) => { const l = chosen; setPicked(null); for (const c of l) await f(c.id); return l.length; };
  const wide = width > 700, gap = wide ? 16 : 8, tall = wide ? 250 : Math.min(240, Math.max(200, width * 0.64));
  const groups = useMemo(() => { const g: [string, Card[]][] = []; for (const c of list) { const n = bin || order !== 'newest' ? '' : groupOf(c.modified); if (g.at(-1)?.[0] === n) g.at(-1)![1].push(c); else g.push([n, [c]]); } return g; }, [list, bin, order]);
  const act = (icon: string, name: string, run: () => void, off = false, danger = false) => <button type="button" className={danger ? 'danger' : ''} disabled={off || !chosen.length} onClick={run}><Icon n={icon} s={24} /><span>{name}</span></button>;
  return (
    <main data-at={`${bin} ${!!picked} ${find !== null}`} className={`shelf${picked ? ' is-picking' : ''}`} aria-labelledby="yours-h">
      <header className="shelf-top">{picked
        ? <><button type="button" className="word dim" onClick={() => setPicked(null)}>Cancel</button><h1 id="yours-h" className="count" aria-live="polite">{chosen.length} selected</h1><button type="button" className="word" onClick={() => setPicked(chosen.length === list.length ? new Set() : new Set(list.map((c) => c.id)))}>{chosen.length === list.length && list.length ? 'None' : 'All'}</button></>
        : <><Btn icon="back" title={bin ? 'Back to projects' : 'Back'} onClick={leave} /><h1 id="yours-h">{bin ? 'Recently deleted' : 'Projects'}</h1>
          <Btn icon="search" title="Search projects" on={find !== null} onClick={() => setFind(find === null ? '' : null)} />
          <Menu label="Select, order, space" items={bin ? [{ name: 'Select', icon: 'check', run: () => setPicked(new Set()) }, { name: 'Delete all for good', icon: 'trash', danger: true, run: () => setAsk(gone) }] : [
            ...(list.length ? [{ name: 'Select', icon: 'check', run: () => setPicked(new Set()) }] : []), ...(Object.keys(ORDERS) as Order[]).map((o) => ({ name: ORDERS[o][0], icon: o === order ? 'check' : 'none', on: o === order, run: () => setOrder(o) })),
            { name: 'Open a backup', icon: 'folder', run: bringBackup }, ...(mode === 'device' ? [{ name: 'Free up space', icon: 'wand', run: () => void freeSpace() }] : []),
          ]}><Icon n="more" s={24} /></Menu></>}
      </header>
      <div className="shelf-in">
        {find !== null && !picked && <label className="shelf-find"><Icon n="search" s={20} /><input autoFocus type="search" value={find} placeholder="Name of a project" aria-label="Name of a project" onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setFind(null); } }} /></label>}
        {notes}
        {bin && <p className="shelf-say">Kept for {KEPT_DAYS} days. {spaceOf(gone, all) > 0 && `They take ${sizeText(spaceOf(gone, all))}.`}</p>}
        <div ref={box} className="shelf-groups">{width > 0 && groups.map(([name, cards], i) => <section key={name || i} aria-label={name || (bin ? 'Recently deleted' : 'Projects')}>{name && <h2>{name}</h2>}
          {rowsOf(cards, width - 0.5, tall, gap).map((r) => <ul className="cards" key={r.items[0].id} style={{ gap }}>{r.items.map((c) => <Piece key={c.id} c={c} h={r.h} picking={!!picked} on={!!picked?.has(c.id)} naming={naming === c.id} bin={bin} pick={() => pick(c.id)} hold={() => setPicked(new Set([c.id]))} startName={() => setNaming(c.id)} name={(v) => { setNaming(''); if (v?.trim() && v !== c.name) void renameProject(c.id, v); }} />)}</ul>)}</section>)}</div>
        {!list.length && ready && <p className="shelf-none">{word ? 'No project with this name.' : <>What you make is kept here, on this device.<button type="button" className="go" disabled={busy} onClick={start}><Icon n="plus" s={20} />Choose clips</button></>}</p>}
        {!bin && !picked && !word && gone.length > 0 && <button type="button" className="shelf-gone" onClick={() => { setBin(true); setFind(null); box.current?.closest('.home')?.scrollTo(0, 0); }}>Recently deleted <span>{gone.length}{spaceOf(gone, all) > 0 && `, ${sizeText(spaceOf(gone, all))}`}</span></button>}
      </div>
      {picked ? <div className="shelf-do" role="toolbar" aria-label="Selected projects">{bin
        ? <>{act('undo', 'Bring back', () => void each(restoreProject).then((n) => toast(`Brought back ${many(n)}`)))}{act('trash', 'Delete for good', () => setAsk(chosen), false, true)}</>
        : <>{act('edit', 'Rename', () => { setNaming(one!.id); setPicked(null); }, !one)}{act('copy', 'Copy', () => void each(duplicateProject))}{act('export', 'Export', () => { const id = one!.id; setPicked(null); void openProject(id).then(() => set({ exportOpen: true })); }, !one)}{act('folder', 'Save file', () => void each(backup))}{act('trash', 'Delete', () => { const ids = chosen.map((c) => c.id); setPicked(null); void deleteProjects(ids); }, false, true)}</>}</div>
        : !bin && <button type="button" className="piece shelf-new" disabled={busy} aria-label="New video" title="New video" onClick={start}><Icon n="plus" s={30} /></button>}
      {ask && <Ask title={ask.length === 1 ? `Delete "${ask[0].name}" for good?` : `Delete ${many(ask.length)} for good?`} text="The project and its files leave this device. This cannot be taken back." yes="Delete for good" close={() => setAsk(null)} onYes={() => { const ids = ask.map((c) => c.id); setPicked(null); void (async () => { for (const i of ids) await purge(i); })(); }} />}
    </main>
  );
};
