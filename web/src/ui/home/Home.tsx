// The first screen: start something, or carry on with what is on this device.
import './home.css';
import { type CSSProperties, useEffect, useState } from 'react';
import { RATIOS } from '../../core/model.ts';
import { Btn } from '../kit.tsx';
import { Brand } from '../Brand.tsx';
import { Icon } from '../icons.tsx';
import { usePhone } from '../phone.ts';
import { openSpace } from '../space/space.ts';
import { get, select, set, toast, useStore } from '../store.ts';
import { openTab } from '../timeline/actions.ts';
import { MakerDialog } from '../panels/fx/Maker.tsx';
import { comeBack, openCopy, openMaker, takeShared } from '../panels/fx/make.ts';
import { About } from './About.tsx';
import { applyUpdate, install, installed, isApple, startOffline, useInstall, useOfflineReady, useUpdate } from './offline.ts';
import { openPodcast } from '../podcast/open.ts';
import { Cover, Shelf } from './Shelf.tsx';
import { MEDIA, createProject, freeSpace, openBackup, openProject, openSample, pickFiles, sizeText, useShelf } from './storage.ts';

void startOffline();
void takeShared(); comeBack();

/** Tools of the phone's first screen that begin with a video or a picture. Each opens right at its settings. */
const begin = async (accept: string, then: () => void) => { const [f] = await pickFiles(accept, false); if (!f) return; await createProject('auto', [f]); if (get().project.tracks.some((t) => t.clips.length)) then(); };
const VIDEO = 'video/*,.mp4,.mov,.webm,.mkv,.m4v', PICTURE = `${VIDEO},image/*`, SPOKEN = `${VIDEO},audio/*,.m4a`;
const first = () => get().project.tracks.flatMap((t) => t.clips)[0]?.id ?? null;
const sheet = (id: string) => () => set({ panel: id, sheet: id });
const clip = (id: string) => () => { select(first()); openTab(id); };
const TOOLS: [icon: string, name: string, run: () => void][] = [
  ['captions', 'Captions', () => void begin(SPOKEN, sheet('captions'))], ['cutout', 'Remove background', () => void begin(PICTURE, clip('cutout'))], ['templates', 'Templates', () => openMaker()],
  ['adjust', 'Adjust', () => void begin(PICTURE, sheet('adjust'))], ['voice', 'Podcast', openPodcast], ['space', '3D space', () => void begin(VIDEO, openSpace)],
  ['speed', 'Speed', () => void begin(VIDEO, clip('speed'))], ['effects', 'Effects', () => void begin(PICTURE, sheet('effects'))], ['filters', 'Filters', () => void begin(PICTURE, sheet('filters'))],
  ['follow', 'Follow', () => void begin(VIDEO, clip('track'))], ['text', 'Text', () => void begin(PICTURE, () => set({ sheet: 'text', panel: 'text', texts: false }))], ['canvas', 'Empty project', () => void createProject('9:16')],
];
type Page = 'edit' | 'library' | 'about';
let page: Page = 'edit'; // kept while a project is open, so that coming back lands where you were

const SIZES = [{ id: 'auto', w: 1080, h: 1080, hint: 'Same as clip' }, ...RATIOS];

export const Home = () => {
  const [ratio, setRatio] = useState('9:16'), [over, setOver] = useState(false), [sample, setSample] = useState(-1), [tip, setTip] = useState(false), [about, setAbout] = useState(false);
  const ready = useShelf((s) => s.ready), mode = useShelf((s) => s.mode), usage = useShelf((s) => s.usage), opening = useShelf((s) => s.opening), all = useShelf((s) => s.cards), importing = useStore((s) => s.importing.length);
  const canInstall = useInstall(), offline = useOfflineReady(), update = useUpdate();
  const cards = all.filter((c) => !c.deleted), phone = usePhone(), [tab, setTab] = useState<Page>(page), busy = !!opening || importing > 0;
  const start = async (shape = ratio) => { const f = await pickFiles(MEDIA); if (f.length) await createProject(shape, f); };
  const go = (t: Page) => { page = t; setTab(t); };
  const demo = async () => { setSample(0); try { await openSample(setSample); } catch (e) { toast(`The sample could not be made here. ${(e as Error).message}`, { bad: true }); } setSample(-1); };
  const drop = (e: React.DragEvent) => { e.preventDefault(); setOver(false); const f = [...e.dataTransfer.files]; if (f.length === 1 && f[0].name.endsWith('.epiccut')) void openBackup(f[0]); else if (f.length) void createProject(ratio, f); };
  const notes = <>
    {mode === 'memory' && ready && <p className="note"><Icon n="info" s={18} />This tab cannot keep your projects. It may be a private tab: open Epic Cut in an ordinary tab, or save a backup before you close this one.</p>}
    {update && <p className="note"><Icon n="info" s={18} /><span>A new version of Epic Cut is ready.</span><Btn small onClick={applyUpdate}>Update</Btn></p>}
  </>;
  const none = (
    <div className="none">
      <span className="cover"><i className="hills" /></span>
      <div><strong>No projects yet</strong><p>What you make is kept here, on this device. To look around first, open a sample with three short clips.</p>
        <Btn disabled={sample >= 0 || busy} onClick={() => void demo()}>{sample >= 0 ? `Drawing the clips ${Math.round(sample * 100)}%` : 'Open a sample'}</Btn></div>
    </div>);
  const foot = (
    <footer className="home-foot">
      {mode === 'device' && <span>{sizeText(Math.max(1, usage))} used on this device</span>}
      {mode === 'device' && <button type="button" onClick={() => void freeSpace()}>Free up space</button>}
      <span className="grow" />
      {offline && <span>Works without internet</span>}
      {!installed() && (canInstall ? <button type="button" onClick={() => void install()}>Install the app</button> : isApple() ? <button type="button" aria-expanded={tip} onClick={() => setTip(!tip)}>Put it on your Home Screen</button> : null)}
      <button type="button" onClick={() => setAbout(true)}>About and licences</button>
      {tip && <p>In Safari, tap Share, then "Add to Home Screen". It opens full screen, works offline, and the iPhone keeps your projects longer.</p>}
    </footer>
  );
  const over_ = { onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(true); }, onDragLeave: (e: React.DragEvent) => { if (e.currentTarget === e.target) setOver(false); }, onDrop: drop };
  if (phone) return (
    <div className="hp">
      <div className={`home hp-${tab}`} key={tab} {...over_}>
        {tab === 'edit' && <div className="home-in">
          <header className="home-top"><Brand tag="h1" /><span className="grow" /><span className="onlyhere"><Icon n="shield" s={17} />Only on this device</span></header>
          <h2 className="hp-h"><small>Video editing</small>Get started</h2>
          <div className="hp-two">
            <button type="button" disabled={busy} onClick={() => void start('auto')}><i><Icon n="plus" s={18} /></i>New video</button>
            <button type="button" disabled={busy} onClick={openCopy}><i><Icon n="copy" s={18} /></i>Match edit</button>
          </div>
          {notes}
          {cards.length > 0 ? <div className="hp-last">
            {cards.slice(0, 8).map((c) => <button type="button" className="card" key={c.id} disabled={busy} aria-label={`Open ${c.name}`} onClick={() => void openProject(c.id)}><Cover c={c} />{opening === c.id && <i className="spin" />}<b><Icon n="scissors" s={11} /><span>{c.name}</span></b></button>)}
            <button type="button" className="hp-all" aria-label="All projects" onClick={() => go('library')}><Icon n="next" s={20} /></button>
          </div> : ready && none}
          <div className="hp-tools">{TOOLS.map(([icon, name, run]) => <button type="button" key={name} disabled={busy} onClick={run}><Icon n={icon} s={26} /><span>{name}</span></button>)}</div>
        </div>}
        {tab === 'library' && <div className="home-in">{notes}<Shelf title="Library" empty={none} /></div>}
        {tab === 'about' && <div className="home-in"><header className="home-top"><Brand tag="h1" /></header><p className="hp-say">Everything you add and make stays on this device. Nothing is uploaded, there is no account, and every tool is free.</p>{notes}{foot}</div>}
      </div>
      {tab === 'library' && <button type="button" className="hp-new" disabled={busy} onClick={() => void start('auto')}><Icon n="plus" s={20} />Create</button>}
      <nav className="hp-nav" aria-label="Pages">
        {([['edit', 'scissors', 'Edit'], ['templates', 'templates', 'Templates'], ['library', 'folder', 'Library'], ['about', 'info', 'About']] as const).map(([id, icon, name]) => <button type="button" key={id} aria-current={id === tab ? 'page' : undefined} onClick={() => (id === 'templates' ? openMaker() : go(id))}><Icon n={icon} s={24} /><span>{name}</span></button>)}
      </nav>
      <MakerDialog />
      {about && <About close={() => setAbout(false)} />}
    </div>
  );
  return (
    <div className="home" {...over_}>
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
          <button type="button" className="way" disabled={busy} onClick={() => void begin(SPOKEN, sheet('captions'))}><span className="way-pic"><Icon n="captions" s={24} /></span><strong>Captions</strong><small>Speech becomes text you can style, on this device</small></button>
          <button type="button" className="way way-wide" disabled={busy} onClick={openPodcast}><span className="way-pic"><Icon n="voice" s={24} /></span><strong>Podcast</strong><small>A folder with all cameras and microphones becomes a first cut</small></button>
        </div>

        {notes}
        <Shelf title="Your projects" empty={none} />
        {foot}
      </div>
      <MakerDialog />
      {about && <About close={() => setAbout(false)} />}
    </div>
  );
};
