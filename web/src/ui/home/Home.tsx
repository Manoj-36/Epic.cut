// The first screen: start something, or carry on with what is on this device.
import './home.css';
import { type CSSProperties, useEffect, useState } from 'react';
import { RATIOS, fmtTime } from '../../core/model.ts';
import { Btn } from '../kit.tsx';
import { Brand } from '../Brand.tsx';
import { Icon } from '../icons.tsx';
import { set, toast, useStore } from '../store.ts';
import { MakerDialog } from '../panels/fx/Maker.tsx';
import { comeBack, openCopy, openMaker, takeShared } from '../panels/fx/make.ts';
import { About } from './About.tsx';
import { Menu } from './Menu.tsx';
import { applyUpdate, install, installed, isApple, startOffline, useInstall, useOfflineReady, useUpdate } from './offline.ts';
import { openPodcast } from '../podcast/open.ts';
import { isPhone } from '../phone.ts';
import { backup } from './ProjectMenu.tsx';
import { type Card, MEDIA, createProject, deleteProject, duplicateProject, freeSpace, openBackup, openProject, openSample, pickFiles, renameProject, sizeText, useShelf } from './storage.ts';

void startOffline();
void takeShared(); comeBack();

const ago = (t: number) => { const m = (Date.now() - t) / 6e4; return m < 1 ? 'Just now' : m < 60 ? `${Math.floor(m)} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : m < 10080 ? `${Math.floor(m / 1440)} day${m < 2880 ? '' : 's'} ago` : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };

const Cover = ({ c }: { c: Card }) => {
  const [url, setUrl] = useState('');
  useEffect(() => { if (!c.cover) return; const u = URL.createObjectURL(c.cover); setUrl(u); return () => URL.revokeObjectURL(u); }, [c.cover]);
  return <span className="cover">{url ? <img src={url} alt="" draggable={false} /> : <Icon n="media" s={26} />}</span>;
};

const ProjectCard = ({ c }: { c: Card }) => {
  const opening = useShelf((s) => s.opening === c.id), [naming, setNaming] = useState(false);
  const rename = (v: string) => { setNaming(false); if (v.trim() && v !== c.name) void renameProject(c.id, v); };
  return (
    <li className={`card${opening ? ' busy' : ''}`}>
      <button type="button" className="card-open" onClick={() => void openProject(c.id)} aria-label={`Open ${c.name}`}><Cover c={c} /><b>{fmtTime(c.duration)}</b>{opening && <i className="spin" />}</button>
      <div className="card-foot">
        {naming ? <input autoFocus defaultValue={c.name} maxLength={80} aria-label="Project name" enterKeyHint="done" onFocus={(e) => e.target.select()} onBlur={(e) => rename(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = c.name; e.currentTarget.blur(); } }} />
          : <span><strong>{c.name}</strong><small>{ago(c.modified)}{c.bytes ? `, ${sizeText(c.bytes)}` : ''}</small></span>}
        <Menu label={`Actions for ${c.name}`} items={[
          { name: 'Rename', icon: 'edit', run: () => setNaming(true) }, { name: 'Duplicate', icon: 'duplicate', run: () => void duplicateProject(c.id) },
          { name: 'Save a backup file', icon: 'download', run: () => void backup(c.id) }, { name: 'Delete', icon: 'trash', danger: true, run: () => void deleteProject(c.id) },
        ]}><Icon n="more" s={20} /></Menu>
      </div>
    </li>
  );
};

const SIZES = [{ id: 'auto', w: 1080, h: 1080, hint: 'Same as clip' }, ...RATIOS];

export const Home = () => {
  const [ratio, setRatio] = useState('9:16'), [over, setOver] = useState(false), [sample, setSample] = useState(-1), [tip, setTip] = useState(false), [about, setAbout] = useState(false);
  const ready = useShelf((s) => s.ready), mode = useShelf((s) => s.mode), usage = useShelf((s) => s.usage), opening = useShelf((s) => s.opening), all = useShelf((s) => s.cards), importing = useStore((s) => s.importing.length);
  const canInstall = useInstall(), offline = useOfflineReady(), update = useUpdate();
  const cards = all.filter((c) => !c.deleted), busy = !!opening || importing > 0;
  const start = async () => { const f = await pickFiles(MEDIA); if (f.length) await createProject(ratio, f); };
  /** Captions start with a video to listen to. */
  const captions = async () => { const [f] = await pickFiles('video/*,audio/*,.mp4,.mov,.webm,.mkv,.m4v,.m4a', false); if (f) { await createProject('auto', [f]); set({ panel: 'captions', sheet: 'captions' }); } };
  const demo = async () => { setSample(0); try { await openSample(setSample); } catch (e) { toast(`The sample could not be made here. ${(e as Error).message}`, { bad: true }); } setSample(-1); };
  const drop = (e: React.DragEvent) => { e.preventDefault(); setOver(false); const f = [...e.dataTransfer.files]; if (f.length === 1 && f[0].name.endsWith('.epiccut')) void openBackup(f[0]); else if (f.length) void createProject(ratio, f); };
  return (
    <div className="home" onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false); }} onDrop={drop}>
      <div className="home-in">
        <header className="home-top"><Brand tag="h1" /><span className="grow" /><span className="onlyhere"><Icon n="shield" s={17} />Everything stays on this device</span></header>

        <div className="begin">
          <section className={`start${over ? ' over' : ''}`} aria-labelledby="new-h">
            <div className="start-text"><h2 id="new-h">New project</h2><p>{over ? 'Let go to start with these files.' : 'Pick a shape. You can change it later.'}</p></div>
            <div className="frames" role="radiogroup" aria-label="Shape of the video">
              {SIZES.map((r) => { const k = 1 / Math.max(r.w, r.h); return (
                <button type="button" key={r.id} role="radio" aria-checked={r.id === ratio} className={r.id === ratio ? 'on' : ''} onClick={() => setRatio(r.id)}>
                  <span className="frame"><i className={r.id === 'auto' ? 'auto' : ''} style={{ '--w': r.w * k, '--h': r.h * k } as CSSProperties} /></span><b>{r.id === 'auto' ? 'Auto' : r.id}</b><small>{r.hint}</small>
                </button>); })}
            </div>
            <div className="start-go">
              <Btn kind="accent" icon="plus" disabled={busy} onClick={() => void start()}>Choose clips</Btn>
              <Btn kind="ghost" disabled={busy} onClick={() => void createProject(ratio)}>Start empty</Btn>
            </div>
          </section>
          <button type="button" className="way way-copy" disabled={busy} onClick={openCopy}><span className="way-pic"><Icon n="copy" s={24} /></span><strong>Match edit</strong><small>Pick a video you love and add your own clips. The whole edit is done for you.</small></button>
          <button type="button" className="way" disabled={busy} onClick={() => openMaker()}><span className="way-pic"><Icon n="templates" s={24} /></span><strong>Templates</strong><small>Create a template or use one. Fill the same frame again and again.</small></button>
          <button type="button" className="way" disabled={busy} onClick={() => void captions()}><span className="way-pic"><Icon n="captions" s={24} /></span><strong>Captions</strong><small>Speech becomes text you can style, on this device</small></button>
          <button type="button" className="way way-wide" disabled={busy} onClick={openPodcast}><span className="way-pic"><Icon n="voice" s={24} /></span><strong>Podcast</strong><small>{isPhone() ? 'On a laptop: a' : 'A'} folder with all cameras and microphones becomes a first cut</small></button>
        </div>

        {mode === 'memory' && ready && <p className="note"><Icon n="info" s={18} />This tab cannot keep your projects. It may be a private tab: open Epic Cut in an ordinary tab, or save a backup before you close this one.</p>}
        {update && <p className="note"><Icon n="info" s={18} /><span>A new version of Epic Cut is ready.</span><Btn small onClick={applyUpdate}>Update</Btn></p>}

        <section className="shelf" aria-labelledby="yours-h">
          <header><h2 id="yours-h">Your projects</h2><span className="grow" /><Btn icon="folder" onClick={() => void pickFiles('.epiccut,application/octet-stream', false).then((f) => f[0] && openBackup(f[0]))}>Open a backup</Btn></header>
          {cards.length > 0 ? <ul className="cards">{cards.map((c) => <ProjectCard key={c.id} c={c} />)}</ul> : ready && (
            <div className="none">
              <span className="cover"><i className="hills" /></span>
              <div><strong>No projects yet</strong><p>What you make is kept here, on this device. To look around first, open a sample with three short clips.</p>
                <Btn disabled={sample >= 0 || busy} onClick={() => void demo()}>{sample >= 0 ? `Drawing the clips ${Math.round(sample * 100)}%` : 'Open a sample'}</Btn></div>
            </div>)}
        </section>

        <footer className="home-foot">
          {mode === 'device' && <span>{sizeText(Math.max(1, usage))} used on this device</span>}
          {mode === 'device' && <button type="button" onClick={() => void freeSpace()}>Free up space</button>}
          <span className="grow" />
          {offline && <span>Works without internet</span>}
          {!installed() && (canInstall ? <button type="button" onClick={() => void install()}>Install the app</button> : isApple() ? <button type="button" aria-expanded={tip} onClick={() => setTip(!tip)}>Put it on your Home Screen</button> : null)}
          <button type="button" onClick={() => setAbout(true)}>About and licences</button>
          {tip && <p>In Safari, tap Share, then "Add to Home Screen". It opens full screen, works offline, and the iPhone keeps your projects longer.</p>}
        </footer>
      </div>
      <MakerDialog />
      {about && <About close={() => setAbout(false)} />}
    </div>
  );
};
