// Templates: study a finished video and keep its edit, fill the places of the one in use, take a ready-made one, or save your own.
import { useEffect, useRef, useState } from 'react';
import { fmtTime, mainTrack } from '../../core/model.ts';
import { packTable, tablesIn } from '../../core/carry.ts';
import { readCube } from '../../core/grade.ts';
import { type Template, readTemplate, templateOf } from '../../core/template.ts';
import { Btn, Chips, Section } from '../kit.tsx';
import { get, player, toast, useStore } from '../store.ts';
import { AutoTools } from './fx/AutoTools.tsx';
import { Fill } from './fx/Fill.tsx';
import { Learned } from './fx/Learned.tsx';
import { Maker, many } from './fx/Maker.tsx';
import { FileBtn } from './fx/PickMedia.tsx';
import { READY } from './fx/builtin.ts';
import { layOut, openCopy, useMakeOpen } from './fx/make.ts';
import { takeSample, usePreview } from './fx/preview.ts';
import { download, dropTemplate, saveTemplate, useMine } from './fx/saved.ts';
import './fx.css';

const Preview = ({ t, live }: { t: Template; live: boolean }) => { const r = useRef<HTMLCanvasElement>(null); usePreview(r, 'template', t.id || 'new', live, t); return <canvas ref={r} width={8} height={8} />; };
const Card = ({ t, on, onClick }: { t: Template; on: boolean; onClick: () => void }) => {
  const [over, setOver] = useState(false);
  return <button type="button" className={`tile fx-tile fx-tpl${on ? ' on' : ''}`} title={t.about ?? t.name} onClick={onClick} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOver(true); }} onPointerLeave={() => setOver(false)}><span className="tile-pic"><Preview t={t} live={over} /><b>{many(t.clipCount, 'clip')}</b></span><span className="tile-name">{t.name}</span></button>;
};

/** The colour tables of the open project that a template of it needs. */
const packed = () => Promise.all(tablesIn(get().project).flatMap((id) => { const b = player.blobs.get(id), x = get().project.files.find((f) => f.id === id); return b && x ? [b.text().then((s) => packTable(id, x.name, readCube(s)))] : []; }));
export const saveEdit = async () => templateOf(get().project, `${get().project.name} style`, '', await packed());

const Detail = ({ t, own, onUse, onClose }: { t: Template; own: boolean; onUse: () => void; onClose: () => void }) => (
  <div className="fx-detail">
    <div className="fx-screen" style={{ aspectRatio: t.ratio.replace(':', '/') }}><Preview t={t} live /></div>
    <div className="fx-facts"><header><h3>{t.name}</h3><Btn icon="close" title="Close" onClick={onClose} /></header><p>{t.about ?? 'Your own template.'}</p><p className="fx-small">{many(t.clipCount, 'clip')} · {fmtTime(t.duration)} · {t.ratio}{t.bpm ? ` · ${t.bpm} beats a minute` : ''}</p>
      <div className="fx-acts"><Btn kind="primary" onClick={onUse}>Use it</Btn><Btn icon="download" title="Save as a file" onClick={() => download(t)} />{own && <Btn icon="trash" title="Delete" onClick={() => { dropTemplate(t.id); onClose(); toast(`${t.name} deleted.`, { action: { label: 'Undo', run: () => saveTemplate(t) } }); }} />}</div></div>
  </div>
);

export const Templates = () => {
  const mine = useMine(), edited = useStore((s) => s.project.tracks.some((t) => t.kind === 'main' && t.clips.length > 0)), filling = useStore((s) => s.project.tracks.some((t) => t.clips.some((c) => c.place)));
  const [group, setGroup] = useState('all'), [open, setOpen] = useState<Template | null>(null);
  const copying = useMakeOpen() === 'copy';
  const from = useStore((s) => mainTrack(s.project).clips.map((c) => c.assetId).join());
  useEffect(() => { void takeSample(); }, [from]);
  const keep = (t: Template) => { const r = saveTemplate(t); toast(r.kept ? `${r.t.name} is saved under Mine.` : 'This browser will not keep it after the page closes. Save it as a file too.'); };
  const load = async (f: File[]) => { try { keep(readTemplate(await f[0].text())); setGroup('mine'); } catch (e) { toast((e as Error).message, { bad: true }); } };
  const groups = [...new Set(READY.map((t) => t.group!))], list = group === 'mine' ? mine : group === 'all' ? [...mine, ...READY] : READY.filter((t) => t.group === group);
  return (
    <div className="fx fx-templates">
      {filling && <Fill />}
      <Section title="Copy an edit"><p className="fx-small">Not used to editing? Show a video you like, choose what to copy, add your own shots. Epic Cut builds the same edit.</p><div className="fx-acts"><Btn icon="copy" onClick={openCopy}>Copy an edit step by step</Btn></div></Section>
      <Section title="Make a template from a video"><p className="fx-small">Choose a finished reel. Epic Cut finds its cuts, transitions, layers, looks, texts and beats on this device, and makes an edit you can fill with your own clips.</p>{!copying && <Maker />}</Section>
      <Section title="Templates">
        <div className="fx-chips"><Chips value={group} onChange={(g) => { setGroup(g); setOpen(null); }} items={[{ id: 'all', name: 'All' }, { id: 'mine', name: `Mine${mine.length ? ` ${mine.length}` : ''}` }, ...groups.map((g) => ({ id: g, name: g }))]} /></div>
        {open && <Detail key={open.id} t={open} own={mine.some((t) => t.id === open.id)} onUse={() => { void layOut(open); setOpen(null); }} onClose={() => setOpen(null)} />}
        <div className="grid fx-grid-tpl">{list.map((t) => <Card key={t.id} t={t} on={t.id === open?.id} onClick={() => setOpen(t.id === open?.id ? null : t)} />)}</div>
        {!list.length && <p className="fx-note">Nothing here yet. Study a video, or save the edit you are working on.</p>}
        <div className="fx-acts"><Btn icon="star" disabled={!edited} onClick={() => void saveEdit().then((t) => { keep(t); setGroup('mine'); })}>Save this edit</Btn><FileBtn accept=".json,application/json" icon="upload" onFiles={(f) => void load(f)}>Open a template file</FileBtn></div>
      </Section>
      <AutoTools />
      <Learned />
    </div>
  );
};
