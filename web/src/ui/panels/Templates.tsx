// Templates: study a finished video and keep its edit, use a ready-made one, or save your own.
import { useEffect, useRef, useState } from 'react';
import { FILTERS, TRANSITIONS } from '../../core/catalog.ts';
import { type Asset, fmtTime, mainTrack } from '../../core/model.ts';
import { cubeOf, packTable, tablesIn } from '../../core/carry.ts';
import { readCube } from '../../core/grade.ts';
import { type Study, type Template, applyTemplate, readTemplate, templateFrom, templateOf } from '../../core/template.ts';
import { Btn, Chips, Section } from '../kit.tsx';
import { Icon } from '../icons.tsx';
import { isPhone } from '../phone.ts';
import { addExtra, edit, get, importFiles, player, set, toast, undo, useStore } from '../store.ts';
import { AutoTools } from './fx/AutoTools.tsx';
import { FileBtn, Pic, PickMedia } from './fx/PickMedia.tsx';
import { READY } from './fx/builtin.ts';
import { takeSample, usePreview } from './fx/preview.ts';
import { download, dropTemplate, saveTemplate, useMine } from './fx/saved.ts';
import './fx.css';

const many = (n: number, one: string, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const nameOf = (id: string) => TRANSITIONS.find((t) => t.id === id)?.name ?? id;

const Preview = ({ t, live }: { t: Template; live: boolean }) => { const r = useRef<HTMLCanvasElement>(null); usePreview(r, 'template', t.id || 'new', live, t); return <canvas ref={r} width={8} height={8} />; };
const Card = ({ t, on, onClick }: { t: Template; on: boolean; onClick: () => void }) => {
  const [over, setOver] = useState(false);
  return <button type="button" className={`tile fx-tile fx-tpl${on ? ' on' : ''}`} title={t.about ?? t.name} onClick={onClick} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOver(true); }} onPointerLeave={() => setOver(false)}><span className="tile-pic"><Preview t={t} live={over} /><b>{many(t.clipCount, 'clip')}</b></span><span className="tile-name">{t.name}</span></button>;
};

/** What the study found, in words a person would use. */
export const findings = (s: Study, t: Template): { icon: string; text: string }[] => {
  const out: { icon: string; text: string }[] = [{ icon: 'split', text: `${many(s.shots.length, 'shot')} in ${fmtTime(s.duration)}, ${(s.duration / s.shots.length).toFixed(1)} seconds each on average` }];
  const cuts = s.shots.slice(1), count = new Map<string, number>(); for (const c of cuts) count.set(c.trans, (count.get(c.trans) ?? 0) + 1);
  const kinds = [...count].sort((a, b) => b[1] - a[1]).map(([id, n]) => (id ? `${nameOf(id)}${n > 1 ? ` × ${n}` : ''}` : many(n, 'plain cut'))); if (kinds.length) out.push({ icon: 'transitions', text: kinds.slice(0, 5).join(', ') + (kinds.length > 5 ? ` and ${kinds.length - 5} more kinds` : '') });
  if (s.bpm) { let at = 0; const on = cuts.filter((_, i) => { at += s.shots[i].dur; return s.beats.some((b) => Math.abs(b - at) < 0.08); }).length; out.push({ icon: 'beats', text: `Music at ${s.bpm} beats a minute${cuts.length ? `, ${on} of ${cuts.length} cuts on the beat` : ''}` }); }
  const moves = s.shots.filter((q) => Math.abs(q.zoom - 1) > 0.055 || Math.abs(q.dx) > 0.06 || Math.abs(q.dy) > 0.06).length, shaky = s.shots.filter((q) => q.shaky).length, ramps = s.shots.filter((q) => q.ramp).length, flash = s.shots.reduce((a, q) => a + q.flashes, 0);
  const life = [moves && `${many(moves, 'shot')} with a zoom or pan`, shaky && `${many(shaky, 'shaky shot')}`, ramps && many(ramps, 'speed change'), flash && many(flash, 'flash', 'flashes')].filter(Boolean); if (life.length) out.push({ icon: 'anim', text: life.join(', ') });
  const f = FILTERS.find((x) => x.id === t.filter); out.push({ icon: 'filters', text: f ? `Colours close to our filter ${f.name}` : Object.values(t.adjust).some(Boolean) ? 'A light colour change' : 'Natural colours' });
  if (t.texts?.length) out.push({ icon: 'text', text: `Words in ${many(t.texts.length, 'place')}, ready for yours` });
  if (s.bars?.kind === 'color') out.push({ icon: 'crop', text: 'Cinema bars' }); if (s.bars?.kind === 'blur') out.push({ icon: 'background', text: 'A blurred frame round the picture' });
  return out;
};

/** The colour tables of the open project that a template of it needs. */
const packed = () => Promise.all(tablesIn(get().project).flatMap((id) => { const b = player.blobs.get(id), x = get().project.files.find((f) => f.id === id); return b && x ? [b.text().then((s) => packTable(id, x.name, readCube(s)))] : []; }));
/** Adds the tables a template brings to this project, unless they are there already. */
export const bringTables = async (t: Template) => {
  const to = new Map<string, string>();
  for (const x of t.tables ?? []) { if (get().project.files.some((f) => f.id === x.id)) continue; const made = await addExtra('lut', new File([cubeOf(x)], `${x.name}.cube`)); if (made) to.set(x.id, made.id); }
  return to;
};
export const saveEdit = async () => templateOf(get().project, `${get().project.name} style`, '', await packed());

const Use = ({ t, onBack, onDone }: { t: Template; onBack: () => void; onDone: () => void }) => {
  const songs = useStore((s) => s.project.assets).filter((a) => a.kind === 'audio'), has = useStore((s) => s.project.tracks.some((k) => k.clips.length));
  const [picked, setPicked] = useState<Asset[]>([]), [song, setSong] = useState('');
  const go = async () => {
    player.pause();
    const tables = await bringTables(t);
    edit((p) => applyTemplate(p, t, picked, { music: songs.find((a) => a.id === song) ?? null, tables }));
    player.seek(0); toast(`${t.name} is on the timeline. Change anything you like.`, { action: { label: 'Undo', run: undo } });
    if (isPhone()) set({ sheet: null }); onDone();
  };
  return (
    <div className="fx-use">
      <header><Btn icon="back" title="Back" onClick={onBack} /><h3>{t.name}</h3></header>
      <PickMedia value={picked} onChange={setPicked} hint={`This edit has ${many(t.clipCount, 'place')} for clips. Choose them in the order you want.`} />
      {songs.length > 0 && <Section title="Music"><Chips value={song} onChange={setSong} items={[{ id: '', name: 'No music' }, ...songs.map((a) => ({ id: a.id, name: a.name.replace(/\.\w+$/, '') }))]} /></Section>}
      <div className="fx-bar"><p className="fx-small">{picked.length === 0 ? 'Nothing chosen yet.' : picked.length < t.clipCount ? `${picked.length} of ${t.clipCount} chosen. They will repeat to fill the rest.` : `${many(picked.length, 'clip')} chosen${picked.length > t.clipCount ? `; the first ${t.clipCount} will be used` : ''}.`}{has && ' This replaces what is on the timeline.'}</p><Btn kind="primary" disabled={!picked.length} onClick={go}>Make the edit</Btn></div>
    </div>
  );
};

const Detail = ({ t, own, onUse, onClose }: { t: Template; own: boolean; onUse: () => void; onClose: () => void }) => (
  <div className="fx-detail">
    <div className="fx-screen" style={{ aspectRatio: t.ratio.replace(':', '/') }}><Preview t={t} live /></div>
    <div className="fx-facts"><header><h3>{t.name}</h3><Btn icon="close" title="Close" onClick={onClose} /></header><p>{t.about ?? 'Your own template.'}</p><p className="fx-small">{many(t.clipCount, 'clip')} · {fmtTime(t.duration)} · {t.ratio}{t.bpm ? ` · ${t.bpm} beats a minute` : ''}</p>
      <div className="fx-acts"><Btn kind="primary" onClick={onUse}>Use it</Btn><Btn icon="download" title="Save as a file" onClick={() => download(t)} />{own && <Btn icon="trash" title="Delete" onClick={() => { dropTemplate(t.id); onClose(); toast(`${t.name} deleted.`, { action: { label: 'Undo', run: () => saveTemplate(t) } }); }} />}</div></div>
  </div>
);

export const Templates = () => {
  const mine = useMine(), videos = useStore((s) => s.project.assets).filter((a) => a.kind === 'video'), edited = useStore((s) => s.project.tracks.some((t) => t.kind === 'main' && t.clips.length > 0));
  const [work, setWork] = useState<{ name: string; at: number; id: number } | null>(null), [found, setFound] = useState<{ s: Study; t: Template } | null>(null);
  const [group, setGroup] = useState('all'), [open, setOpen] = useState<Template | null>(null), [use, setUse] = useState<Template | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const from = useStore((s) => mainTrack(s.project).clips.map((c) => c.assetId).join());
  useEffect(() => { void takeSample(); }, [from]);
  const study = async (a: Asset) => {
    player.pause(); setFound(null);
    const name = a.name.replace(/\.\w+$/, ''), job = player.remote.call<Study>('study', [a.id], ((at: number) => setWork((w) => w && { ...w, at })) as never);
    setWork({ name, at: 0, id: job.id });
    try { const s = await job; setFound({ s, t: templateFrom(s, `${name} style`, '') }); } catch (e) { const m = (e as Error).message; if (m !== 'cancelled') toast(m, { bad: true }); }
    setWork(null);
  };
  const file = async (f: File[]) => { const [a] = await importFiles(f.slice(0, 1)); if (a?.kind === 'video') void study(a); else if (a) toast('Choose a video to study.', { bad: true }); };
  const keep = (t: Template, then?: (t: Template) => void) => { const r = saveTemplate(t); toast(r.kept ? `${r.t.name} is saved under Mine.` : 'This browser will not keep it after the page closes. Save it as a file too.'); then?.(r.t); };
  const load = async (f: File[]) => { try { keep(readTemplate(await f[0].text())); setGroup('mine'); } catch (e) { toast((e as Error).message, { bad: true }); } };
  if (use) return <Use t={use} onBack={() => setUse(null)} onDone={() => { setUse(null); setOpen(null); setFound(null); }} />;
  const groups = [...new Set(READY.map((t) => t.group!))], list = group === 'mine' ? mine : group === 'all' ? [...mine, ...READY] : READY.filter((t) => t.group === group);
  return (
    <div className="fx fx-templates" ref={top}>
      <Section title="Copy the edit of a video">
        <p className="fx-small">Choose a finished reel or video. Epic Cut finds its cuts, transitions, moves, colours and timing on this device, and makes a template you can fill with your own clips.</p>
        {work ? (
          <div className="fx-work" role="status"><p>Studying <b>{work.name}</b></p><i className="fx-line"><i style={{ width: `${Math.max(3, work.at * 100)}%` }} /></i><Btn onClick={() => void player.remote.call('cancel', [work.id])}>Stop</Btn></div>
        ) : found ? (
          <div className="fx-found">
            <div className="fx-screen" style={{ aspectRatio: found.t.ratio.replace(':', '/') }}><Preview t={found.t} live /></div>
            <input className="fx-name" value={found.t.name} aria-label="Template name" maxLength={60} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => setFound({ ...found, t: { ...found.t, name: e.target.value } })} />
            <ul>{findings(found.s, found.t).map((x) => <li key={x.text}><Icon n={x.icon} s={18} />{x.text}</li>)}</ul>
            {(found.s.full ?? 0) > found.s.duration + 1 && <p className="fx-small">This video is long, so only the first 3 minutes were studied.</p>}
            <div className="fx-acts"><Btn kind="primary" onClick={() => keep(found.t, (t) => { setFound(null); setUse(t); })}>Use it now</Btn><Btn onClick={() => keep(found.t, () => setFound(null))}>Save</Btn><Btn icon="close" title="Discard" onClick={() => setFound(null)} /></div>
          </div>
        ) : (
          <>
            <div className="fx-acts"><FileBtn accept="video/*" icon="upload" kind="primary" onFiles={(f) => void file(f)}>Choose a video</FileBtn></div>
            {videos.length > 0 && <><p className="fx-small">Or one from this project:</p><div className="fx-strip">{videos.map((a) => <button type="button" key={a.id} title={a.name} aria-label={`Study ${a.name}`} onClick={() => void study(a)}><Pic a={a} /></button>)}</div></>}
            <details className="fx-help"><summary>Have a link instead?</summary><p>A web page is not allowed to read videos from other apps by link. Save the video to your phone first, for example with the app's own save button or a screen recording, then choose the file here. Please copy the style, not someone else's footage or music.</p></details>
          </>
        )}
      </Section>
      <Section title="Templates">
        <div className="fx-chips"><Chips value={group} onChange={(g) => { setGroup(g); setOpen(null); }} items={[{ id: 'all', name: 'All' }, { id: 'mine', name: `Mine${mine.length ? ` ${mine.length}` : ''}` }, ...groups.map((g) => ({ id: g, name: g }))]} /></div>
        {open && <Detail key={open.id} t={open} own={mine.some((t) => t.id === open.id)} onUse={() => setUse(open)} onClose={() => setOpen(null)} />}
        <div className="grid fx-grid-tpl">{list.map((t) => <Card key={t.id} t={t} on={t.id === open?.id} onClick={() => setOpen(t.id === open?.id ? null : t)} />)}</div>
        {!list.length && <p className="fx-note">Nothing here yet. Study a video, or save the edit you are working on.</p>}
        <div className="fx-acts"><Btn icon="star" disabled={!edited} onClick={() => void saveEdit().then((t) => { keep(t); setGroup('mine'); })}>Save this edit</Btn><FileBtn accept=".json,application/json" icon="upload" onFiles={(f) => void load(f)}>Open a template file</FileBtn></div>
      </Section>
      <AutoTools />
    </div>
  );
};
