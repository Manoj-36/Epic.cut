// Project name and actions in the editor's top bar.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons.tsx';
import { toast, useStore } from '../store.ts';
import { Menu } from './Menu.tsx';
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

export const ProjectMenu = () => {
  const id = useStore((s) => s.project.id), podcast = useStore((s) => !!s.project.angles?.length && s.project.tracks.some((t) => t.clips.length > 0)), name = useStore((s) => s.project.name), missing = useShelf((s) => s.missing.length);
  const [editing, setEditing] = useState(false), input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (editing) { input.current?.focus(); input.current?.select(); } }, [editing]);
  const done = (keep: boolean) => { const v = input.current?.value ?? name; setEditing(false); if (keep && v.trim() && v !== name) void renameProject(id, v); };
  return (
    <div className="pmenu">
      {editing
        ? <input ref={input} className="pname-edit" defaultValue={name} maxLength={80} aria-label="Project name" enterKeyHint="done" onBlur={() => done(true)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); }} />
        : <Menu label="Project" side="start" items={[
          { name: 'Rename', icon: 'edit', run: () => setEditing(true) },
          { name: 'Duplicate', icon: 'duplicate', run: () => void duplicateProject(id).then((n) => { if (n) void openProject(n); }) },
          ...(podcast && introReady() ? [{ name: 'Make an intro', icon: 'voice', run: openIntro }] : []),
          { name: 'Save a backup file', icon: 'download', run: () => void backup(id) },
          ...(missing ? [{ name: `Find ${missing} missing file${missing > 1 ? 's' : ''}`, icon: 'search', run: () => void findMissing() }] : []),
          { name: 'Delete project', icon: 'trash', danger: true, run: () => void deleteProject(id) },
        ]}><span className="pname">{name}</span><Icon n="down" s={15} /></Menu>}
      <Saved />
    </div>
  );
};
