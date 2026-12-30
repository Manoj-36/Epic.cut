// The first screen: a new video, the tools that begin with a clip, and every project below them. On a computer the same two
// parts stand side by side.
import './home.css';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { RATIOS } from '../../core/model.ts';
import { collect } from '../../core/collage.ts';
import { Btn } from '../kit.tsx';
import { Icon } from '../icons.tsx';
import { usePhone } from '../phone.ts';
import { openSpace } from '../space/space.ts';
import { act, edit, get, select, set, settle, toast, useStore } from '../store.ts';
import { openTab } from '../timeline/actions.ts';
import { MakerDialog } from '../panels/fx/Maker.tsx';
import { comeBack, openCopy, openMaker, takeShared } from '../panels/fx/make.ts';
import { startWith } from '../panels/Audio.tsx';
import { startAuto } from '../panels/fx/AutoTools.tsx';
import { nextExport } from './ExportDialog.tsx';
import { openPodcast } from '../podcast/open.ts';
import { About } from './About.tsx';
import { Mark } from '../Brand.tsx';
import { type Item, Menu } from './Menu.tsx';
import { applyUpdate, install, installed, isApple, startOffline, useInstall, useOfflineReady, useUpdate } from './offline.ts';
import { ORDERS, type Order, Projects, bringBackup } from './Projects.tsx';
import { openPick, shoot } from '../media/pick.ts';
import { createProject, flush, freeSpace, getShelf, openBackup, openSample, photoProject, sizeText, useShelf } from './storage.ts';
import { beforeReload, watchNewer } from '../newer.ts';

void startOffline(); beforeReload(() => flush()); watchNewer();
void takeShared(); comeBack();

/** Tools that begin with a video or a picture. Each opens right at its settings, with the project in the shape of the file. */
const none = () => !getShelf().cards.some((c) => !c.deleted);
const begin = (accept: string, name: string, then: () => void) => openPick({ title: name, go: 'Next', one: true, ratio: 'auto', photos: accept === PICTURE, sounds: accept === SPOKEN, then: () => { if (get().project.tracks.some((t) => t.clips.length)) then(); } }, none());
const VIDEO = 'video/*,.mp4,.mov,.webm,.mkv,.m4v', PICTURE = `${VIDEO},image/*`, SPOKEN = `${VIDEO},audio/*,.m4a`;
const sheet = (id: string) => () => set({ panel: id, sheet: id });
const clip = (id: string) => () => { select(get().project.tracks.flatMap((t) => t.clips)[0]?.id ?? null); openTab(id); };
type Way = [icon: string, name: string, run: () => void];
/** The eight small ones on Home. "All tools" is the last. */
const SMALL: Way[] = [
  ['captions', 'Captions', () => begin(SPOKEN, 'Captions', sheet('captions'))], ['cutout', 'Remove BG', () => begin(PICTURE, 'Remove BG', clip('cutout'))], ['mic', 'Podcast', openPodcast], ['templates', 'Templates', () => openMaker()],
  ['effects', 'Effects', () => begin(PICTURE, 'Effects', sheet('effects'))], ['filters', 'Filters', () => begin(PICTURE, 'Filters', sheet('filters'))], ['text', 'Text', () => begin(PICTURE, 'Text', () => set({ sheet: 'text', panel: 'text', texts: false }))],
];
const TOOLS: Way[] = [
  ...SMALL, ['photo', 'Edit photo', () => openPick({ title: 'Edit photo', go: 'Next', one: true, ratio: 'auto', videos: false, then: () => { photoProject(); settle(); clip('basic')(); set({ sheet: null }); } }, none())],
  ...(matchMedia('(pointer: coarse)').matches ? [['camera', 'Camera', () => { openPick({ title: 'New video', go: 'Add', ratio: 'auto' }); void shoot(); }] as Way] : []), ['collage', 'Collage', () => openPick({ title: 'Collage, 2 to 9', go: 'Next', ratio: '1:1', photos: true, then: () => { let ok = false; edit((p) => { ok = collect(p); }); settle(); if (ok) set({ sheet: 'collage' }); } }, none())], ['retouch', 'Retouch', () => begin(PICTURE, 'Retouch', clip('retouch'))], ['quality', 'Video quality', () => begin(PICTURE, 'Video quality', clip('quality'))], ['steady', 'Stabilize', () => begin(VIDEO, 'Stabilize', clip('steady'))], ['relight', 'Relight', () => begin(PICTURE, 'Relight', clip('relight'))], ['clean', 'Reduce noise', () => begin(SPOKEN, 'Reduce noise', clip('clean'))], ['mic', 'Voiceover', () => begin(PICTURE, 'Voiceover', () => { startWith('record'); sheet('audio')(); })], ['detach', 'Extract audio', () => begin(VIDEO, 'Extract audio', () => { clip('audio')(); act.detach(); set({ sheet: null }); })], ['camera', 'Frame capture', () => begin(VIDEO, 'Frame capture', () => { nextExport.what = 'picture'; set({ exportOpen: true }); })], ['cover', 'Cover', () => begin(PICTURE, 'Cover', () => set({ sheet: 'cover' }))], ['captions', 'Transcript', () => begin(SPOKEN, 'Transcript', () => set({ sheet: 'transcript' }))], ['copy', 'Match edit', openCopy], ['adjust', 'Adjust colors', () => begin(PICTURE, 'Adjust colors', sheet('adjust'))], ['speed', 'Speed', () => begin(VIDEO, 'Speed', clip('speed'))],
  ['templates', 'AutoCut', () => openPick({ title: 'AutoCut', go: 'Next', ratio: '9:16', photos: true, sounds: true, then: () => { startAuto('reel'); set({ sheet: 'templates', panel: 'templates' }); } }, none())], ['follow', 'Tracking', () => begin(VIDEO, 'Tracking', clip('track'))], ['space', '3D text', () => begin(VIDEO, '3D text', openSpace)],
];
const SIZES = [{ id: 'auto', w: 1080, h: 1080, hint: 'Same as clip' }, ...RATIOS];

/** Every other way to begin: with one tool, or with a shape. */
const Tools = ({ close, start, busy }: { close: () => void; start: (ratio: string) => void; busy: boolean }) => {
  const box = useRef<HTMLDivElement>(null), [ratio, setRatio] = useState('9:16'), go = (f: () => void) => () => { close(); f(); };
  useEffect(() => { const was = document.activeElement as HTMLElement | null; box.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; addEventListener('keydown', k); return () => { removeEventListener('keydown', k); was?.focus?.(); }; }, []); // eslint-disable-line
  return (
    <div className="xback at-foot" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}><div className="tools" role="dialog" aria-modal="true" aria-labelledby="tools-h" tabIndex={-1} ref={box}>
      <header><h2 id="tools-h">All tools</h2><Btn icon="close" title="Close" onClick={close} /></header>
      <div className="tools-in">
        <p>Pick a clip, and the tool opens with it.</p>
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

const NEXT = Object.keys(ORDERS) as Order[];
let order: Order = 'newest', down = 0; // both kept while a project is open, so that coming back lands where you were

export const Home = () => {
  const [over, setOver] = useState(false), [sample, setSample] = useState(-1), [tip, setTip] = useState(false), [about, setAbout] = useState(false), [tools, setTools] = useState(false), [by, setBy] = useState(order), [alone, setAlone] = useState(false), box = useRef<HTMLDivElement>(null);
  const ready = useShelf((s) => s.ready), mode = useShelf((s) => s.mode), usage = useShelf((s) => s.usage), opening = useShelf((s) => s.opening), some = useShelf((s) => s.cards.filter((c) => !c.deleted).length), importing = useStore((s) => s.importing.length);
  const canInstall = useInstall(), offline = useOfflineReady(), update = useUpdate(), phone = usePhone(), busy = !!opening || importing > 0;
  useEffect(() => { const e = box.current!; if (ready) e.scrollTop = down; const f = () => { down = e.scrollTop; }; e.addEventListener('scroll', f, { passive: true }); return () => e.removeEventListener('scroll', f); }, [ready]);
  const start = (ratio = 'auto') => openPick({ title: 'New video', go: 'Add', ratio }, none());
  const demo = async () => { setSample(0); try { await openSample(setSample); } catch (e) { toast(`The sample could not be made here. ${(e as Error).message}`, { bad: true }); } setSample(-1); };
  const drop = (e: React.DragEvent) => { e.preventDefault(); setOver(false); const f = [...e.dataTransfer.files]; if (f.length === 1 && f[0].name.endsWith('.epiccut')) void openBackup(f[0]); else if (f.length) void createProject('auto', f); };
  const more: Item[] = [
    ...(!installed() && (canInstall || isApple()) ? [{ name: 'Install the app', icon: 'download', run: () => (canInstall ? void install() : setTip(true)) }] : []),
    ...(some > 1 ? [{ name: 'Order projects by', icon: 'sort', hint: ORDERS[by][0], run: () => { order = NEXT[(NEXT.indexOf(by) + 1) % NEXT.length]; setBy(order); toast(`Projects: ${ORDERS[order][0].toLowerCase()}`); } }] : []),
    ...(mode === 'device' ? [{ name: 'Free up space', icon: 'wand', hint: sizeText(Math.max(1, usage)), run: () => void freeSpace() }] : []),
    { name: 'Open a backup', icon: 'folder', run: bringBackup },
    ...(some ? [{ name: 'Try the sample', icon: 'play', run: () => void demo() }] : []),
    { name: 'About and licences', icon: 'info', run: () => setAbout(true) },
  ];
  return (
    <div className="home" ref={box} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={drop}>
      <main className={`front${alone ? ' alone' : ''}`}>
        <div className="front-make">
          <header className="front-top"><h1 className="brand"><Mark s={24} /><span>Epic Cut</span></h1><span className="grow" /><Menu label="More" items={more} foot={<>Everything you add stays on this device.{offline ? ' Works without internet.' : ''}</>}><Icon n="more" s={22} /></Menu></header>
          {mode === 'memory' && ready && <p className="note"><Icon n="info" s={18} /><span>This tab cannot keep your projects. It may be a private tab: open Epic Cut in an ordinary tab, or save a backup before you close this one.</span></p>}
          {update && <p className="note"><Icon n="info" s={18} /><span>A new version of Epic Cut is ready.</span><Btn small onClick={applyUpdate}>Update</Btn></p>}
          {tip && <p className="note is-tip"><Icon n="info" s={18} /><span>In Safari, tap Share, then "Add to Home Screen". It opens full screen, works offline, and the iPhone keeps your projects longer.</span><Btn small onClick={() => setTip(false)}>OK</Btn></p>}
          <div className="make-two"><button type="button" className="make-new" disabled={busy} onClick={() => start()}><i><Icon n="plus" s={18} /></i>New video</button><button type="button" disabled={busy} onClick={openCopy}><i><Icon n="copy" s={26} /></i>Match edit</button></div>
          <nav className="make-tools" aria-label="Tools">{SMALL.map(([icon, name, run]) => <button type="button" key={name} disabled={busy} onClick={run}><i><Icon n={icon} s={21} /></i>{name}</button>)}<button type="button" onClick={() => setTools(true)}><i><Icon n="grid" s={21} /></i>All tools</button></nav>
        </div>
        <Projects order={by} alone={setAlone} start={() => start()} demo={() => void demo()} sample={sample} busy={busy} phone={phone} />
      </main>
      {over && <div className="drop-here" aria-hidden="true">Let go to start with these files</div>}
      {tools && <Tools close={() => setTools(false)} start={(r) => start(r)} busy={busy} />}
      <MakerDialog />
      {about && <About close={() => setAbout(false)} />}
    </div>
  );
};
