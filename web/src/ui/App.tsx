// The shell. Desktop: tools down the left edge, library, player in the middle, inspector on the right, timeline
// across the bottom, with lines between the panes that can be dragged. Phone: player on top, timeline under it, tools along the bottom edge,
// and panels that slide over the timeline so the picture is always in view.
import { learnFrom } from './panels/fx/lessons.ts';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { Btn } from './kit.tsx';
import { Grip, usePanes } from './Grip.tsx';
import { Icon } from './icons.tsx';
import { usePhone, useSideways } from './phone.ts';
import { flipProject } from './edit/switches.ts';
import { act, askLook, copy, copyLook, cutOut, get, hasCopy, paste, player, redo, select, set, undo, useClip, useStore, primary } from './store.ts';
import { Stage, shown } from './stage/Stage.tsx';
import { Transport } from './stage/Transport.tsx';
import { Timeline } from './timeline/Timeline.tsx';
import { TimelineBar } from './timeline/TimelineBar.tsx';
import { useLayers } from './timeline/layers.ts';
import { Dock } from './timeline/Dock.tsx';
import { LIBRARY, Library } from './panels/Library.tsx';
import { Inspector, sheetFor } from './panels/Inspector.tsx';
import { SpaceSwitch, SpaceWindow } from './space/SpaceWindow.tsx';
import { closeSpace } from './space/space.ts';
import { CopyEdit } from './copy/CopyEdit.tsx';
import { Works } from './work.tsx';
import { PickPage } from './media/PickPage.tsx';
import { WritePage } from './type/WritePage.tsx';
import { ImportCard, watchPicking } from './importing.tsx';
import { Home } from './home/Home.tsx';
import { Podcast } from './podcast/Podcast.tsx';
import { Intro } from './podcast/Intro.tsx';
import { ExportDialog, SizeButton, exportNow } from './home/ExportDialog.tsx';
import { Live } from './podcast/Live.tsx';
import { ProjectMenu, Saved } from './home/ProjectMenu.tsx';
import { EditSheets } from './edit/Sheets.tsx';
import { startStorage } from './home/storage.ts';
import { lookBack } from './home/stops.ts';
import { carryOn } from './track/cutting.ts';
import { bringSoon } from './track/ready.ts';
import { letGo } from './letgo.ts';

const Toasts = () => {
  const ts = useStore((s) => s.toasts);
  return <div className="toasts" role="status">{ts.map((t) => <div key={t.id} className={`toast${t.bad ? ' bad' : ''}`}>{t.bad && <Icon n="info" s={18} />}<span>{t.text}</span>{t.action && <button type="button" onClick={t.action.run}>{t.action.label}</button>}</div>)}</div>;
};

const useKeys = () => useEffect(() => {
  const f = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && (el as HTMLInputElement).type !== 'range' || get().view !== 'editor' || get().exportOpen) return;
    if (e.key === ' ' && el.matches('button:focus-visible, [role=button]:focus-visible, input:focus-visible')) return; // Space presses what the keyboard is on
    const m = e.metaKey || e.ctrlKey, k = e.altKey && /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : e.key.toLowerCase(), fps = get().project.fps;
    const run: Record<string, () => void> = {
      ' ': () => player.toggle(), arrowleft: () => player.seek(player.now() - (e.shiftKey ? 1 : 1 / fps)), arrowright: () => player.seek(player.now() + (e.shiftKey ? 1 : 1 / fps)),
      home: () => player.seek(0), end: () => player.seek(player.duration), s: act.split, b: act.split, delete: act.remove, backspace: act.remove, q: () => act.trimToHead('l'), w: () => act.trimToHead('r'),
      escape: () => { if (get().space) { if (get().sel.length) select(null); else closeSpace(); } else if (get().sheet === 'look' || get().sheet === 'keys' || get().sheet === 'rows' || get().sheet === 'type') set({ sheet: null }); else if (get().mode !== 'none') set({ mode: 'none' }); else select(null); }, '=': () => set({ zoom: Math.min(600, get().zoom * 1.3) }), '-': () => set({ zoom: Math.max(4, get().zoom / 1.3) }), n: () => set({ snap: !get().snap }), v: act.toggleOff, '?': () => set({ sheet: 'keys' }), l: () => flipProject('linked'), p: () => flipProject('gaps'),
    };
    const meta: Record<string, () => void> = { k: () => set({ sheet: get().sheet === 'type' ? null : 'type' }), z: () => (e.shiftKey ? redo() : undo()), y: redo, c: copy, v: paste, d: act.duplicate, x: cutOut, g: () => (e.shiftKey ? act.ungroup() : act.group()), a: () => set({ sel: get().project.tracks.flatMap((t) => t.clips.map((c) => c.id)) }), e: () => set({ exportOpen: true }), b: act.split };
    if (m && e.altKey) { if (k === 'c') copyLook(); else if (k === 'v') askLook(); else return; e.preventDefault(); return; }
    if (m && k === 'v' && !hasCopy()) return; // let the browser paste pictures and files into Media
    const g = (m ? meta : run)[k];
    if (g) { e.preventDefault(); g(); }
  };
  addEventListener('keydown', f);
  return () => removeEventListener('keydown', f);
}, []);

const TopBar = () => {
  const can = useStore((s) => (s.past.length ? 1 : 0) + (s.future.length ? 2 : 0));
  return (
    <header className="top">
      <Btn icon="back" title="All projects" onClick={leave} />
      <ProjectMenu />
      <Btn icon="undo" title="Undo" disabled={!(can & 1)} onClick={undo} /><Btn icon="redo" title="Redo" disabled={!(can & 2)} onClick={redo} />
      <span className="grow" />
      <SpaceSwitch on={false} /><span className="grow" />
      <Btn icon="search" title="Search tools, effects and sounds" onClick={() => set({ sheet: 'find' })} />
      <span className="onlyhere" title="Your videos stay on this device. Nothing is uploaded."><Icon n="shield" s={17} />On this device only</span>
      <SizeButton />
      <button type="button" className="go" onClick={() => set({ exportOpen: true })}>Export</button>
    </header>
  );
};

const Sheet = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="sheet"><header><h2>{title}</h2><Btn icon="check" title="Done" onClick={() => set({ sheet: null, mode: 'none' })} /></header><div className="sheet-body" key={title}>{children}</div></div>
);

/** Effects and filters are chosen on the left; the one the clip wears already shows its strength on the right then. */
const goTo = (panel: string) => { const c = primary(), id = panel === 'effects' ? 'effect' : panel === 'filters' ? 'filter' : null; set({ panel, ...(id && c?.[id] ? { inspect: id } : {}) }); };

const Desktop = () => {
  const panel = useStore((s) => s.panel), box = useRef<HTMLDivElement>(null), layers = useLayers();
  usePanes(box); useGlide(box, `${layers}`);
  return (
    <div className={`desk${layers ? '' : ' thin'}`} ref={box}>
      <TopBar />
      <nav className="rail">{LIBRARY.map((t) => <button type="button" key={t.id} className={t.id === panel ? 'on' : ''} aria-pressed={t.id === panel} onClick={() => goTo(t.id)}><Icon n={t.icon} /><span>{t.name}</span></button>)}</nav>
      <aside className="lib"><Library id={panel} /></aside>
      <main className="mid"><Stage /><Transport /></main>
      <aside className="insp"><Inspector /></aside>
      <Grip box={box} pane="lib" label="Width of the library" /><Grip box={box} pane="insp" label="Width of the settings" /><Grip box={box} pane="time" label="Height of the timeline" />
      <section className="time"><TimelineBar /><Timeline /></section>
    </div>
  );
};

const CALM = matchMedia('(prefers-reduced-motion: reduce)');
/** When the layers open or fold, the picture and the rows glide to their new places. The page is laid out once; only transforms move. */
const useGlide = (box: React.RefObject<HTMLDivElement | null>, key: string) => {
  const was = useRef(key), old = useRef<DOMRect[] | null>(null), parts = () => ['.st-frame', '.transport', '.time'].map((q) => box.current?.querySelector<HTMLElement>(q));
  if (was.current !== key) old.current = parts().map((e) => e?.getBoundingClientRect() ?? new DOMRect());
  useLayoutEffect(() => {
    was.current = key; const from = old.current; old.current = null; if (!from) return;
    shown.view?.relayout(); if (CALM.matches) return;
    parts().forEach((e, i) => {
      if (!e || !from[i].width) return;
      const a = from[i], b = e.getBoundingClientRect(), k = i ? 1 : a.width / b.width; if (!b.width) return;
      e.animate([{ transformOrigin: '0 0', transform: `translate(${i ? 0 : a.left - b.left}px, ${a.top - b.top}px) scale(${k})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2, .8, .3, 1)' });
    });
  }, [key]); // eslint-disable-line
};

const leave = () => { player.pause(); learnFrom(get().project, false); set({ view: 'home', sheet: null }); };
/** An upright picture leaves room at its sides, so nothing lies over it: the way back and Export stand beside it. A wide one gets a slim line on top, and so do the settings for the export. */
const PhoneTop = ({ tall }: { tall: boolean }) => {
  const open = useStore((s) => s.exportOpen), name = useStore((s) => s.project.name), beside = tall && !open;
  return (
    <header className={`top${beside ? ' beside' : ''}`}>
      <Btn icon="back" title={open ? 'Back to the timeline' : 'All projects'} onClick={() => (open ? set({ exportOpen: false }) : leave())} />
      {beside ? <Saved /> : open ? <b className="top-name">{name}</b> : <ProjectMenu />}
      <span className="grow" />
      <button type="button" className="go" onClick={() => (open ? exportNow() : set({ exportOpen: true }))}>Export</button>
    </header>
  );
};

const Phone = () => {
  const sheet = useStore((s) => s.sheet), clip = useClip(), box = useRef<HTMLDivElement>(null), layers = useLayers(), land = useSideways();
  const tall = useStore((s) => s.project.width < s.project.height * 0.9) && !land;
  // Some ids name both a library and an inspector tab ("text", "audio", "adjust"); "i:text" always means the inspector.
  const own = sheet?.startsWith('i:'), id = own ? sheet!.slice(2) : sheet;
  const lib = !own && LIBRARY.find((t) => t.id === id), tab = clip ? sheetFor(clip, id ?? null) : own && id === 'layer' ? { id, name: 'Layers' } : null;
  const open = lib || tab;
  const roomy = layers && !open; // a panel needs the picture large more than the rows
  useGlide(box, `${roomy}${tall}${!!open}`);
  return (
    <div className={`phone${open ? ' open' : ''}${tall ? ' tall' : ''}${roomy ? ' layers' : ''}`} ref={box}>
      <PhoneTop tall={tall} />
      <main className="mid"><Stage /></main>
      <Transport />
      <section className="time"><Timeline /></section>
      <Dock />
      {open && <Sheet title={open.name}>{lib ? <Library id={lib.id} /> : <Inspector only={tab!.id} />}</Sheet>}
    </div>
  );
};

export const App = () => {
  const phone = usePhone(), view = useStore((s) => s.view), exp = useStore((s) => s.exportOpen), space = useStore((s) => s.space);
  const fatal = useSyncExternalStore(player.subscribe, () => player.fatal);
  useKeys();
  useEffect(() => { void startStorage().then(() => lookBack((id, h) => void carryOn(id, h))); watchPicking(); bringSoon(); letGo(); }, []);
  useEffect(() => { player.away(view === 'home'); }, [view]);
  useEffect(() => { if (view === 'home' && exp) set({ exportOpen: false }); }, [view, exp]); // left with the settings open
  if (fatal) return <div className="fatal"><Icon n="info" s={34} /><h1>Epic Cut can't start here</h1><p>{fatal}</p></div>;
  return <>{view === 'home' ? <Home /> : space ? <SpaceWindow /> : phone ? <Phone /> : <Desktop />}{view === 'editor' && <EditSheets />}{exp && <ExportDialog />}<CopyEdit /><Podcast /><Intro /><Live /><PickPage /><WritePage /><ImportCard /><Works /><Toasts /></>;
};
