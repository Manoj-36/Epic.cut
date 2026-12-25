// The first screen: carry on with the last project, or say what you want to make. Everything else is one tap further:
// "All tools", "Projects", "Templates", and the three dots.
import './home.css';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { RATIOS } from '../../core/model.ts';
import { Btn } from '../kit.tsx';
import { Icon } from '../icons.tsx';
import { usePhone } from '../phone.ts';
import { openSpace } from '../space/space.ts';
import { get, select, set, toast, useStore } from '../store.ts';
import { openTab } from '../timeline/actions.ts';
import { MakerDialog } from '../panels/fx/Maker.tsx';
import { comeBack, openCopy, openMaker, takeShared } from '../panels/fx/make.ts';
import { openPodcast } from '../podcast/open.ts';
import { About } from './About.tsx';
import { First, Hero, Logo } from './Hero.tsx';
import { type Item, Menu } from './Menu.tsx';
import { applyUpdate, install, installed, isApple, startOffline, useInstall, useOfflineReady, useUpdate } from './offline.ts';
import { Projects, bringBackup } from './Projects.tsx';
import { openPick } from '../media/pick.ts';
import { createProject, freeSpace, getShelf, openBackup, openSample, sizeText, useShelf } from './storage.ts';

void startOffline();
void takeShared(); comeBack();

/** Tools that begin with a video or a picture. Each opens right at its settings, with the project in the shape of the file. */
const none = () => !getShelf().cards.some((c) => !c.deleted);
const begin = (accept: string, name: string, then: () => void) => openPick({ title: name, go: 'Next', one: true, ratio: 'auto', photos: accept === PICTURE, sounds: accept === SPOKEN, then: () => { if (get().project.tracks.some((t) => t.clips.length)) then(); } }, none());
const VIDEO = 'video/*,.mp4,.mov,.webm,.mkv,.m4v', PICTURE = `${VIDEO},image/*`, SPOKEN = `${VIDEO},audio/*,.m4a`;
const sheet = (id: string) => () => set({ panel: id, sheet: id });
const clip = (id: string) => () => { select(get().project.tracks.flatMap((t) => t.clips)[0]?.id ?? null); openTab(id); };
const TOOLS: [icon: string, name: string, run: () => void][] = [
  ['cutout', 'Remove background', () => begin(PICTURE, 'Remove background', clip('cutout'))], ['effects', 'Effects', () => begin(PICTURE, 'Effects', sheet('effects'))], ['filters', 'Filters', () => begin(PICTURE, 'Filters', sheet('filters'))],
  ['text', 'Text', () => begin(PICTURE, 'Text', () => set({ sheet: 'text', panel: 'text', texts: false }))], ['adjust', 'Adjust colours', () => begin(PICTURE, 'Adjust colours', sheet('adjust'))], ['speed', 'Speed', () => begin(VIDEO, 'Speed', clip('speed'))],
  ['follow', 'Follow something', () => begin(VIDEO, 'Follow something', clip('track'))], ['space', '3D space', () => begin(VIDEO, '3D space', openSpace)],
];
const WAYS: [icon: string, name: string, run: () => void][] = [['copy', 'Copy the edit of a reel', openCopy], ['captions', 'Add captions', () => begin(SPOKEN, 'Add captions', sheet('captions'))], ['mic', 'Edit a podcast', openPodcast]];
const SIZES = [{ id: 'auto', w: 1080, h: 1080, hint: 'Same as clip' }, ...RATIOS];

/** Every other way to begin: with one tool, or with a shape. */
const Tools = ({ close, start, busy }: { close: () => void; start: (ratio: string) => void; busy: boolean }) => {
  const box = useRef<HTMLDivElement>(null), [ratio, setRatio] = useState('9:16'), go = (f: () => void) => () => { close(); f(); };
  useEffect(() => { const was = document.activeElement as HTMLElement | null; box.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; addEventListener('keydown', k); return () => { removeEventListener('keydown', k); was?.focus?.(); }; }, []); // eslint-disable-line
  return (
    <div className="xback at-foot" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}><div className="tools" role="dialog" aria-modal="true" aria-labelledby="tools-h" tabIndex={-1} ref={box}>
      <header><h2 id="tools-h">All tools</h2><Btn icon="close" title="Close" onClick={close} /></header>
      <div className="tools-in">
        <p>Pick a video or a photo, and the tool opens with it.</p>
        <div className="tools-list">{TOOLS.map(([icon, name, run]) => <button type="button" key={name} disabled={busy} onClick={go(run)}><Icon n={icon} s={24} />{name}</button>)}</div>
        <h3 id="shape-h">Start with a shape</h3>
        <div className="frames" role="radiogroup" aria-labelledby="shape-h">
          {SIZES.map((r) => { const k = 1 / Math.max(r.w, r.h); return (
            <button type="button" key={r.id} role="radio" aria-checked={r.id === ratio} className={r.id === ratio ? 'on' : ''} onClick={() => setRatio(r.id)}>
              <span className="frame"><i className={r.id === 'auto' ? 'auto' : ''} style={{ '--w': r.w * k, '--h': r.h * k } as CSSProperties} /></span><b>{r.id === 'auto' ? 'Auto' : r.id}</b><small>{r.hint}</small>
            </button>); })}
        </div>
        <div className="start-go"><button type="button" className="go" disabled={busy} onClick={go(() => start(ratio))}>Choose clips</button><Btn kind="ghost" disabled={busy} onClick={go(() => void createProject(ratio))}>Start empty</Btn></div>
      </div>
    </div></div>
  );
};

type Page = 'home' | 'projects';
let page: Page = 'home'; // kept while a project is open, so that coming back lands where you were

export const Home = () => {
  const [over, setOver] = useState(false), [sample, setSample] = useState(-1), [tip, setTip] = useState(false), [about, setAbout] = useState(false), [tools, setTools] = useState(false), [at, setAt] = useState<Page>(page);
  const ready = useShelf((s) => s.ready), mode = useShelf((s) => s.mode), usage = useShelf((s) => s.usage), opening = useShelf((s) => s.opening), all = useShelf((s) => s.cards), importing = useStore((s) => s.importing.length);
  const canInstall = useInstall(), offline = useOfflineReady(), update = useUpdate(), phone = usePhone();
  const cards = all.filter((c) => !c.deleted), busy = !!opening || importing > 0, go = (p: Page) => { page = p; setAt(p); };
  const start = (ratio = 'auto') => openPick({ title: 'New video', go: 'Start', ratio }, none());
  const demo = async () => { setSample(0); try { await openSample(setSample); } catch (e) { toast(`The sample could not be made here. ${(e as Error).message}`, { bad: true }); } setSample(-1); };
  const drop = (e: React.DragEvent) => { e.preventDefault(); setOver(false); const f = [...e.dataTransfer.files]; if (f.length === 1 && f[0].name.endsWith('.epiccut')) void openBackup(f[0]); else if (f.length) void createProject('auto', f); };
  const more: Item[] = [
    ...(!installed() && (canInstall || isApple()) ? [{ name: 'Install the app', icon: 'download', run: () => (canInstall ? void install() : setTip(true)) }] : []),
    ...(mode === 'device' ? [{ name: 'Free up space', icon: 'wand', hint: sizeText(Math.max(1, usage)), run: () => void freeSpace() }] : []),
    { name: 'Open a backup', icon: 'folder', run: bringBackup },
    ...(cards.length ? [{ name: 'Try the sample', icon: 'play', run: () => void demo() }] : []),
    { name: 'About and licences', icon: 'info', run: () => setAbout(true) },
  ];
  const top = <header className="hero-top"><Logo /><span className="grow" /><Menu label="More" items={more} foot={<>Everything you add stays on this device.{offline ? ' Works without internet.' : ''}</>}><Icon n="more" s={26} /></Menu></header>;
  const notes = <>
    {mode === 'memory' && ready && <p className="note"><Icon n="info" s={18} /><span>This tab cannot keep your projects. It may be a private tab: open Epic Cut in an ordinary tab, or save a backup before you close this one.</span></p>}
    {update && <p className="note"><Icon n="info" s={18} /><span>A new version of Epic Cut is ready.</span><Btn small onClick={applyUpdate}>Update</Btn></p>}
    {tip && <p className="note is-tip"><Icon n="info" s={18} /><span>In Safari, tap Share, then "Add to Home Screen". It opens full screen, works offline, and the iPhone keeps your projects longer.</span><Btn small onClick={() => setTip(false)}>OK</Btn></p>}
  </>;
  return (
    <div className="home" onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={drop}>
      {at === 'projects' ? <Projects back={() => go('home')} start={() => start()} busy={busy} notes={notes} /> : (
        <main className="front">
          {cards.length ? <Hero cards={cards} busy={busy} top={top} /> : ready ? <First busy={busy} sample={sample} start={() => start()} demo={() => void demo()} top={top} phone={phone} /> : <section className="hero">{top}</section>}
          <div className="front-side">
            {notes}
            <div className="front-ask"><h2>What are you making?</h2><button type="button" onClick={() => setTools(true)}>All tools</button></div>
            <nav className="ways" aria-label="What are you making?">{([['media', 'Edit clips', () => start()], ...WAYS] as typeof WAYS).map(([icon, name, run]) => <button type="button" key={name} disabled={busy} onClick={run}><span>{name}</span><Icon n={icon} s={24} /></button>)}</nav>
            <footer className="front-foot"><button type="button" onClick={() => go('projects')}>Projects</button><button type="button" className="piece" disabled={busy} aria-label="New video" title="New video" onClick={() => start()}><Icon n="plus" s={30} /></button><button type="button" onClick={() => openMaker()}>Templates</button></footer>
          </div>
        </main>)}
      {over && <div className="drop-here" aria-hidden="true">Let go to start with these files</div>}
      {tools && <Tools close={() => setTools(false)} start={(r) => start(r)} busy={busy} />}
      <MakerDialog />
      {about && <About close={() => setAbout(false)} />}
    </div>
  );
};
