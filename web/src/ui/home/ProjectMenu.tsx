// Project name and actions in the editor's top bar.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons.tsx';
import { Btn } from '../kit.tsx';
import { set, toast, useStore } from '../store.ts';
import { type Item, Menu } from './Menu.tsx';
import { introReady, openIntro } from '../podcast/open.ts';
import { saveFile } from './save.ts';
import { deleteProject, duplicateProject, findMissing, makeBackup, openProject, renameProject, sizeText, useShelf } from './storage.ts';

export const backup = async (id: string) => {
  try { const f = await makeBackup(id); if (f) { await saveFile(f, f.name); toast(`Saved "${f.name}" (${sizeText(f.size)})`); } } catch (e) { toast(`The backup could not be saved. ${(e as Error).message}`, { bad: true }); }
};

/** Whether the work is kept on this device. Quiet while it is. */
export const Saved = () => {
  const saved = useShelf((s) => s.saved), copying = useShelf((s) => s.copying), mode = useShelf((s) => s.mode), files = useStore((s) => s.project.assets), loose = useShelf((s) => files.some((a) => s.loose.includes(a.id)));
  const state = mode === 'memory' ? 'Kept only until you close this page' : loose ? 'Saved, but a file could not be kept on this device' : copying ? `Keeping "${copying.name}" on this device, ${Math.round(copying.at * 100)}%` : saved === 'saving' ? 'Saving' : saved === 'no' ? 'Not saved' : 'Saved on this device';
  return <span className={`pstate ${mode === 'memory' || saved === 'no' || loose ? 'warn' : ''}`} title={state} role="status">{mode === 'memory' ? <Icon n="info" s={16} /> : copying ? <i className="ring" style={{ '--p': copying.at } as React.CSSProperties} /> : saved === 'saving' ? <i className="dot" /> : saved === 'no' || loose ? <Icon n="info" s={16} /> : <Icon n="check" s={15} />}<span className="sr">{state}</span></span>;
};

/** What can be done with the open project. */
const useItems = (rename: () => void): Item[] => {
  const id = useStore((s) => s.project.id), podcast = useStore((s) => !!s.project.angles?.length && s.project.tracks.some((t) => t.clips.length > 0)), missing = useShelf((s) => s.missing.length);
  return [
    { name: 'Rename', icon: 'edit', run: rename },
    { name: 'Duplicate', icon: 'duplicate', run: () => void duplicateProject(id).then((n) => { if (n) void openProject(n); }) },
    ...(podcast && introReady() ? [{ name: 'Make an intro', icon: 'voice', run: openIntro }] : []),
    { name: 'Save a backup file', icon: 'download', run: () => void backup(id) },
    ...(missing ? [{ name: `Find ${missing} missing file${missing > 1 ? 's' : ''}`, icon: 'search', run: () => void findMissing() }] : []),
    { name: 'Delete project', icon: 'trash', danger: true, run: () => void deleteProject(id) },
  ];
};

/** The same on a phone, as a sheet from the row of tools: the name is a field, the rest a list. */
export const ProjectSheet = () => {
  const id = useStore((s) => s.project.id), name = useStore((s) => s.project.name), input = useRef<HTMLInputElement>(null), close = () => set({ sheet: null });
  const keep = () => { const v = input.current?.value ?? name; if (v.trim() && v !== name) void renameProject(id, v); };
  const items = useItems(() => input.current?.focus()).slice(1);
  return (
    <div className="sheet proj-sheet" role="dialog" aria-label="Project"><header><h2>Project</h2><Btn icon="check" title="Done" onClick={() => { keep(); close(); }} /></header>
      <div className="sheet-body"><input key={name} ref={input} className="px-in" defaultValue={name} maxLength={80} aria-label="Project name" enterKeyHint="done" onBlur={keep} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { keep(); close(); } }} />
        {items.map((i) => <button type="button" key={i.name} className={i.danger ? 'bad' : ''} onClick={() => { close(); i.run(); }}><Icon n={i.icon} s={21} />{i.name}</button>)}</div>
    </div>
  );
};

export const ProjectMenu = () => {
  const id = useStore((s) => s.project.id), name = useStore((s) => s.project.name);
  const [editing, setEditing] = useState(false), items = useItems(() => setEditing(true)), input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (editing) { input.current?.focus(); input.current?.select(); } }, [editing]);
  const done = (keep: boolean) => { const v = input.current?.value ?? name; setEditing(false); if (keep && v.trim() && v !== name) void renameProject(id, v); };
  return (
    <div className="pmenu">
      {editing
        ? <input ref={input} className="pname-edit" defaultValue={name} maxLength={80} aria-label="Project name" enterKeyHint="done" onBlur={() => done(true)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); }} />
        : <Menu label="Project" side="start" items={items}><span className="pname">{name}</span><Icon n="down" s={15} /></Menu>}
      <Saved />
    </div>
  );
};
