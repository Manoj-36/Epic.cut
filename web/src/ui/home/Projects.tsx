// The lower part of Home: every project on this device, a row each, by when it was last touched. A tap opens one, holding it
// starts choosing several. What was deleted stays in "Recently deleted" for a while, the last line of the list.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Btn } from '../kit.tsx';
import { Icon } from '../icons.tsx';
import { tick } from '../phone.ts';
import { set, toast } from '../store.ts';
import { usePic, wantPic } from '../media/pick.ts';
import { Cover } from './Cover.tsx';
import { Menu } from './Menu.tsx';
import { backup } from './ProjectMenu.tsx';
import { long, when } from './rows.ts';
import { type Card, KEPT_DAYS, deleteProjects, duplicateProject, knownFiles, openBackup, openProject, pickFiles, purge, renameProject, restoreProject, sizeText, useShelf } from './storage.ts';

export const bringBackup = () => void pickFiles('.epiccut,application/octet-stream', false).then((f) => f[0] && openBackup(f[0]));
export const ORDERS = { newest: ['Last edited', (a: Card, b: Card) => b.modified - a.modified], created: ['Newest first', (a: Card, b: Card) => b.created - a.created], name: ['Name', (a: Card, b: Card) => a.name.localeCompare(b.name, undefined, { numeric: true })], long: ['Longest first', (a: Card, b: Card) => b.duration - a.duration], big: ['Largest first', (a: Card, b: Card) => b.bytes - a.bytes] } as const;
export type Order = keyof typeof ORDERS;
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

interface One { c: Card; lost: number; picking: boolean; on: boolean; naming: boolean; bin: boolean; pick: () => void; hold: () => void; name: (v: string | null) => void; startName: () => void }
const NONE: string[] = [];
const Row = ({ c, lost, picking, on, naming, bin, pick, hold, name, startName }: One) => {
  const opening = useShelf((s) => s.opening === c.id), timer = useRef(0), held = useRef(false), from = useRef([0, 0]), kept = usePic(lost || !c.cover ? c.assets : NONE);
  const stop = () => { clearTimeout(timer.current); timer.current = 0; };
  useEffect(() => stop, []);
  const facts = bin ? daysLeft(c) : `${c.photo ? 'Photo' : long(c.duration)} · ${lost ? `${lost} ${lost === 1 ? 'clip' : 'clips'} missing` : when(c.modified)}`;
  return (
    <li className={`row${opening ? ' busy' : ''}${on ? ' on' : ''}`}>
      <button type="button" className="row-open" tabIndex={naming ? -1 : 0} aria-pressed={picking ? on : undefined} aria-label={picking ? `Choose ${c.name}` : bin ? `${c.name}, deleted, ${daysLeft(c)}` : `Open ${c.name}, ${facts}`}
        onPointerDown={(e) => { held.current = false; from.current = [e.clientX, e.clientY]; if (e.button || picking) return; stop(); timer.current = window.setTimeout(() => { held.current = true; tick(); hold(); }, 420); }}
        onPointerMove={(e) => { if (Math.hypot(e.clientX - from.current[0], e.clientY - from.current[1]) > 9) stop(); }} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop}
        onContextMenu={(e) => { e.preventDefault(); if (!picking && !held.current) { stop(); hold(); } }}
        onClick={() => { if (held.current) { held.current = false; return; } if (picking) pick(); else if (bin) toast(`"${c.name}" was deleted.`, { action: { label: 'Bring back', run: () => void restoreProject(c.id) } }); else void openProject(c.id); }}>
        <span className="row-pic"><Cover c={c} kept={kept} />{opening && <i className="spin" />}</span>
        {!naming && <span className="row-text"><strong>{c.name}</strong><small className={lost && !bin ? 'warn' : ''}>{facts}</small></span>}
      </button>
      {naming && <input autoFocus defaultValue={c.name} maxLength={80} aria-label="Project name" enterKeyHint="done" onFocus={(e) => e.target.select()} onBlur={(e) => name(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = c.name; e.currentTarget.blur(); } }} />}
      {picking ? <em className={on ? 'on' : ''} aria-hidden="true">{on && <Icon n="check" s={16} />}</em> : !naming && <Menu label={`Actions for ${c.name}`} items={bin ? [{ name: 'Bring back', icon: 'undo', run: () => void restoreProject(c.id) }, { name: 'Select', icon: 'check', run: hold }] : [
        { name: 'Rename', icon: 'edit', run: startName }, { name: 'Duplicate', icon: 'duplicate', run: () => void duplicateProject(c.id) }, { name: 'Select', icon: 'check', run: hold },
        { name: 'Save a backup file', icon: 'download', hint: c.bytes ? sizeText(c.bytes) : undefined, run: () => void backup(c.id) }, { name: 'Delete', icon: 'trash', danger: true, run: () => void deleteProjects([c.id]) },
      ]}><Icon n="more" s={20} /></Menu>}
    </li>
  );
};

/** `alone`: tells the page around it that only the deleted ones are shown now, so the tools step aside. */
export const Projects = ({ order, alone, start, demo, sample, busy, phone }: { order: Order; alone: (on: boolean) => void; start: () => void; demo: () => void; sample: number; busy: boolean; phone: boolean }) => {
  const all = useShelf((s) => s.cards), ready = useShelf((s) => s.ready), box = useRef<HTMLElement>(null), mark = useRef<HTMLSpanElement>(null), [stuck, setStuck] = useState(false), [lost, setLost] = useState<Set<string>>(new Set());
  const [bin, setBin] = useState(false), [only, setOnly] = useState<'all' | 'video' | 'photo'>('all'), [find, setFind] = useState<string | null>(null), [picked, setPicked] = useState<Set<string> | null>(null), [naming, setNaming] = useState(''), [ask, setAsk] = useState<Card[] | null>(null);
  const gone = useMemo(() => all.filter((c) => c.deleted && c.clips).sort((a, b) => b.deleted! - a.deleted!), [all]), here = useMemo(() => all.filter((c) => !c.deleted), [all]);
  const word = (find ?? '').trim().toLowerCase(), both = here.some((c) => c.photo) && here.some((c) => !c.photo), kind = both ? only : 'all', list = useMemo(() => { const l = (bin ? gone : here).filter((c) => bin || kind === 'all' || (kind === 'photo') === !!c.photo).filter((c) => !word || c.name.toLowerCase().includes(word)); return bin ? l : [...l].sort(ORDERS[order][1]); }, [bin, gone, here, word, order, kind]);
  const chosen = list.filter((c) => picked?.has(c.id)), one = chosen.length === 1 ? chosen[0] : null;
  const pick = (id: string) => setPicked((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; }), up = () => box.current?.closest('.home')?.scrollTo(0, 0);
  const leave = () => { if (picked) setPicked(null); else if (find !== null) setFind(null); else if (bin) setBin(false); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key !== 'Escape' || ask || document.querySelector('[aria-modal=true],[role=menu]')) return; leave(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  useEffect(() => { if (bin && !gone.length) { setBin(false); setPicked(null); } }, [bin, gone.length]);
  useEffect(() => { alone(bin); }, [bin]); // eslint-disable-line
  // Scrolled past the tools, the line above the list stays, and brings a small button for a new video along.
  useEffect(() => { const o = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top <= (e.rootBounds?.top ?? 0))); o.observe(mark.current!); return () => o.disconnect(); }, []);
  // Which clips have no copy any more: said on the row, before somebody opens the project for work.
  const copies = useShelf((s) => !s.copying), names = here.map((c) => c.id).join(); useEffect(() => { if (!ready) return; let on = true; void knownFiles().then((k) => { if (on) setLost(new Set(k.gone.map((a) => a.id))); for (const c of here) if (!c.cover) { const x = c.assets.map((id) => k.here.find((h) => h.a.id === id)).find((h) => h && h.a.kind !== 'audio'); if (x) wantPic({ a: x.a, blob: null, fresh: false }); } }, () => {}); return () => { on = false; }; }, [ready, names, copies]); // eslint-disable-line
  const each = async (f: (id: string) => unknown) => { const l = chosen; setPicked(null); for (const c of l) await f(c.id); return l.length; };
  const act = (icon: string, name: string, run: () => void, off = false, danger = false) => <button type="button" className={danger ? 'danger' : ''} disabled={off || !chosen.length} onClick={run}><Icon n={icon} s={22} /><span>{name}</span></button>;
  return (
    <section ref={box} data-at={`${bin} ${!!picked} ${find !== null}`} className={`shelf${picked ? ' is-picking' : ''}`} aria-labelledby="yours-h">
      <span ref={mark} className="shelf-mark" />
      <header className={`shelf-top${stuck ? ' stuck' : ''}`}>{picked
        ? <><button type="button" className="word dim" onClick={() => setPicked(null)}>Cancel</button><h2 id="yours-h" className="count" aria-live="polite">{chosen.length} selected</h2><button type="button" className="word" onClick={() => setPicked(chosen.length === list.length ? new Set() : new Set(list.map((c) => c.id)))}>{chosen.length === list.length && list.length ? 'None' : 'All'}</button></>
        : <>{bin && <Btn icon="back" title="Back to projects" onClick={leave} />}<h2 id="yours-h">{bin ? 'Recently deleted' : 'Projects'}</h2>{list.length > 0 && <span className="shelf-n">{list.length}</span>}<span className="grow" />
          {bin ? <Menu label="Select or delete" items={[{ name: 'Select', icon: 'check', run: () => setPicked(new Set()) }, { name: 'Delete all for good', icon: 'trash', danger: true, run: () => setAsk(gone) }]}><Icon n="more" s={20} /></Menu>
            : here.length > 0 && <Btn icon="search" title="Search projects" on={find !== null} onClick={() => setFind(find === null ? '' : null)} />}
          {!bin && <button type="button" className="shelf-plus" hidden={!stuck} disabled={busy} aria-label="Start a new video" title="New video" onClick={start}><Icon n="plus" s={18} /></button>}</>}
      </header>
      {find !== null && !picked && <label className="shelf-find"><Icon n="search" s={18} /><input autoFocus type="search" value={find} placeholder="Name of a project" aria-label="Name of a project" onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setFind(null); } }} /></label>}
      {both && !bin && !picked && <div className="shelf-kinds" role="radiogroup" aria-label="Which projects">{([['all', 'All'], ['video', 'Videos'], ['photo', 'Photos']] as const).map(([id, name]) => <button type="button" key={id} role="radio" aria-checked={kind === id} className={kind === id ? 'on' : ''} onClick={() => setOnly(id)}>{name}</button>)}</div>}
      {bin && <p className="shelf-say">Kept for {KEPT_DAYS} days. {spaceOf(gone, all) > 0 && `They take ${sizeText(spaceOf(gone, all))}.`}</p>}
      {list.length > 0 && <ul className="rows">{list.map((c) => <Row key={c.id} c={c} lost={c.assets.filter((a) => lost.has(a)).length} picking={!!picked} on={!!picked?.has(c.id)} naming={naming === c.id} bin={bin} pick={() => pick(c.id)} hold={() => setPicked(new Set([c.id]))} startName={() => setNaming(c.id)} name={(v) => { setNaming(''); if (v?.trim() && v !== c.name) void renameProject(c.id, v); }} />)}</ul>}
      {!list.length && ready && (word ? <p className="shelf-say">No project with this name.</p> : <div className="shelf-none"><strong>No projects yet</strong><p>What you make is kept here, on this {phone ? 'phone' : 'computer'}.</p><button type="button" disabled={sample >= 0 || busy} onClick={demo}>{sample >= 0 ? `Drawing the clips ${Math.round(sample * 100)}%` : 'Try a sample'}</button></div>)}
      {!bin && !picked && !word && gone.length > 0 && <button type="button" className="shelf-gone" onClick={() => { setBin(true); setFind(null); up(); }}>Recently deleted <span>{gone.length}{spaceOf(gone, all) > 0 && `, ${sizeText(spaceOf(gone, all))}`}</span></button>}
      {picked && <div className="shelf-do" role="toolbar" aria-label="Selected projects">{bin
        ? <>{act('undo', 'Bring back', () => void each(restoreProject).then((n) => toast(`Brought back ${many(n)}`)))}{act('trash', 'Delete for good', () => setAsk(chosen), false, true)}</>
        : <>{act('edit', 'Rename', () => { setNaming(one!.id); setPicked(null); }, !one)}{act('copy', 'Copy', () => void each(duplicateProject))}{act('export', 'Export', () => { const id = one!.id; setPicked(null); void openProject(id).then(() => set({ exportOpen: true })); }, !one)}{act('folder', 'Save file', () => void each(backup))}{act('trash', 'Delete', () => { const ids = chosen.map((c) => c.id); setPicked(null); void deleteProjects(ids); }, false, true)}</>}</div>}
      {ask && <Ask title={ask.length === 1 ? `Delete "${ask[0].name}" for good?` : `Delete ${many(ask.length)} for good?`} text="The project and its files leave this device. This cannot be taken back." yes="Delete for good" close={() => setAsk(null)} onYes={() => { const ids = ask.map((c) => c.id); setPicked(null); void (async () => { for (const i of ids) await purge(i); })(); }} />}
    </section>
  );
};
