// The page for choosing clips, the same for a new video and for adding to one: pictures of everything at hand, a tick on
// each, what is chosen in a strip below, and one button that takes it.
import { giveBack } from '../giveback.ts';
import { useEffect, useRef, useState } from 'react';
import { long } from '../home/rows.ts';
import { Btn } from '../kit.tsx';
import { Icon } from '../icons.tsx';
import { useSwipe } from '../swipe.ts';
import { Turning } from '../work.tsx';
import { type Item, bringIn, closePick, finish, itemsOf, picOf, shoot, takeFiles, toggle, usePick, wantPic } from './pick.ts';
import { isApple } from '../home/apple.ts';
import { fileFor } from '../home/storage.ts';
import { useStore } from '../store.ts';
import './pick.css';

/** An iPhone hands a video over only when it has made a copy of it, and shows nothing meanwhile. The page hears of it afterwards, so it is said before. */
const SLOW = 'After you tap the tick, your iPhone gets the video ready first. That can take about as long as the video runs. Stay there, it comes in by itself.';
const TABS = [['all', 'All'], ['video', 'Videos'], ['image', 'Photos']] as const;
type Tab = (typeof TABS)[number][0];
const plain = (n: string) => n.replace(/\.\w{2,4}$/, '');

const Tile = ({ x, n, one, used, look }: { x: Item; n: number; one: boolean; used: boolean; look: () => void }) => {
  const e = useRef<HTMLButtonElement>(null), p = picOf(x.a.id);
  useEffect(() => { if (p !== null) return; const o = new IntersectionObserver((l) => { if (l.some((q) => q.isIntersecting)) { wantPic(x); o.disconnect(); } }, { rootMargin: '200px' }); o.observe(e.current!); return () => o.disconnect(); }, [x.a.id, p]); // eslint-disable-line
  return (
    <div className="pk-cell"><button type="button" ref={e} className={`pk-tile${n ? ' on' : ''}`} aria-pressed={!!n} aria-label={`${plain(x.a.name)}${x.a.kind === 'video' ? `, ${long(x.a.duration)}` : ''}`} onClick={() => toggle(x.a.id)}>
      {p ? <img src={p} alt="" draggable={false} /> : <Icon n={x.a.kind === 'audio' ? 'audio' : 'media'} s={24} />}
      <i className="pk-tick">{n ? (one ? <Icon n="check" s={15} /> : n) : null}</i>{x.a.kind !== 'image' && <b>{long(x.a.duration)}</b>}{used && <em>In use</em>}
    </button><button type="button" className="pk-look" aria-label={`Look at ${plain(x.a.name)}`} onClick={look}><Icon n="full" s={16} /></button></div>
  );
};

/** One clip as large as the page, playing, before it is chosen. */
const Look = ({ x, on, shut }: { x: Item; on: boolean; shut: () => void }) => {
  const [url, setUrl] = useState(''); useEffect(() => { let off = false, u = ''; void Promise.resolve(x.blob ?? fileFor(x.a)).then((b) => { if (off || !b) return; u = URL.createObjectURL(b); setUrl(u); }); return () => { off = true; giveBack(u); }; }, [x]);
  return <div className="pk-big" role="dialog" aria-modal="true" aria-label={plain(x.a.name)}><header><Btn icon="back" title="Back" onClick={shut} /><span>{plain(x.a.name)}</span><i /></header><div onClick={shut}>{!url ? <Turning at={0} s={44} /> : x.a.kind === 'image' ? <img src={url} alt="" /> : x.a.kind === 'video' ? <video src={url} autoPlay loop playsInline controls onClick={(e) => e.stopPropagation()} /> : <audio src={url} autoPlay controls onClick={(e) => e.stopPropagation()} />}</div><footer><button type="button" className="pk-add" onClick={() => { toggle(x.a.id); shut(); }}>{on ? 'Take out' : 'Choose'}</button></footer></div>;
};

export const PickPage = () => {
  const s = usePick(), [tab, setTab] = useState<Tab>('all'), box = useRef<HTMLDivElement>(null), wall = useRef<HTMLDivElement>(null), strip = useRef<HTMLDivElement>(null), n = s.picked.length, tabs = s.ask?.videos === false ? TABS.filter((t) => t[0] === 'image') : TABS.filter((t) => t[0] !== 'image' || s.ask?.photos !== false);
  const to = (w: 1 | -1) => tabs[tabs.findIndex((t) => t[0] === tab) + w]?.[0], open = !!s.ask, touch = matchMedia('(pointer: coarse)').matches, from = touch ? 'From your phone' : 'From this computer', slow = touch && isApple() && s.ask?.videos !== false;
  useEffect(() => { if (!open) return; setTab(tabs[0][0]); const was = document.activeElement as HTMLElement | null; box.current?.focus({ preventScroll: true }); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); if (document.querySelector('.pk-big')) setBig(null); else closePick(); } }; addEventListener('keydown', k, true); return () => { removeEventListener('keydown', k, true); was?.focus?.({ preventScroll: true }); }; }, [open]);
  useEffect(() => { const e = strip.current; if (e) e.scrollTo({ left: e.scrollWidth, behavior: 'smooth' }); }, [n]);
  const [big, setBig] = useState<string | null>(null), used = useStore((q) => (s.ask && s.ask.ratio === undefined ? [...new Set(q.project.tracks.flatMap((t) => t.clips.map((c) => c.assetId)))].join() : '')); useEffect(() => setBig(null), [open]);
  if (!s.ask) return null;
  const all = itemsOf(s), list = all.filter((x) => tab === 'all' || x.a.kind === tab), chosen = s.picked.map((id) => all.find((x) => x.a.id === id)).filter((x): x is Item => !!x), time = chosen.reduce((t, x) => t + (x.a.kind === 'image' ? 3 : x.a.duration), 0);
  const empty = !all.length && !s.waiting && !s.gone.length && s.known !== null;
  return (
    <div className="pk-back" onPointerDown={(e) => { if (e.target === e.currentTarget) closePick(); }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void takeFiles([...e.dataTransfer.files]); }}>
      <div className="pk" role="dialog" aria-modal="true" aria-labelledby="pk-h" tabIndex={-1} ref={box}>
        <header><Btn icon="close" title="Close" onClick={closePick} /><h2 id="pk-h" className="sr">{s.ask.title}</h2><div className="pk-tabs" role="tablist">{tabs.map(([id, name]) => <button type="button" key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{name}</button>)}</div><i /></header>
        <Wall box={wall} to={to} set={setTab}>
          <button type="button" className={empty ? 'pk-first' : 'pk-tile pk-more'} aria-label={from} onClick={() => void bringIn()}><span className="pk-plus"><Icon n="plus" s={20} /></span><span>{from}</span>{empty && <small>{slow ? SLOW : 'Clips you bring in stay here for your next video.'}</small>}</button>
          {slow && !empty && !s.waiting && <p className="pk-slow">{SLOW}</p>}
          {touch && !empty && <button type="button" className="pk-tile pk-more pk-cam" aria-label="Camera" onClick={() => void shoot()}><Icon n="camera" s={24} /><span>Camera</span></button>}
          {s.waiting > 0 && Array.from({ length: Math.min(6, s.waiting) }, (_, i) => <div key={`w${i}`} className="pk-tile pk-wait"><Turning at={0} s={40} /></div>)}
          {list.map((x) => <Tile key={x.a.id} x={x} n={s.picked.indexOf(x.a.id) + 1} one={!!s.ask!.one} used={used.split(',').includes(x.a.id)} look={() => setBig(x.a.id)} />)}
          {s.gone.length > 0 && !s.waiting && <p className="pk-gone">{s.gone.length === 1 ? 'One clip of an earlier video is' : `${s.gone.length} clips of earlier videos are`} not kept here any more. The originals should still be {matchMedia('(pointer: coarse)').matches ? 'in your Photos' : 'where you took them from'}: open the video and choose them again.</p>}
        </Wall>
        <footer className={n ? 'has' : ''}>
          {n > 0 && <div className="pk-strip" ref={strip}>{chosen.map((x) => <button type="button" key={x.a.id} aria-label={`Take out ${plain(x.a.name)}`} onClick={() => toggle(x.a.id)}>{picOf(x.a.id) ? <img src={picOf(x.a.id)!} alt="" /> : <Icon n={x.a.kind === 'audio' ? 'audio' : 'media'} s={20} />}<i><Icon n="close" s={12} /></i></button>)}</div>}
          <div className="pk-go"><span>{n ? `${n} ${n === 1 ? 'clip' : 'clips'}, ${long(time)}` : empty ? 'Nothing picked yet' : 'Tap what you want, in order'}</span><button type="button" className="pk-add" disabled={!n || s.busy || s.waiting > 0} onClick={() => void finish()}>{s.ask.go}{n > 0 && !s.ask.one && ` ${n}`}</button></div>
        </footer>
        {big && all.some((x) => x.a.id === big) && <Look x={all.find((x) => x.a.id === big)!} on={s.picked.includes(big)} shut={() => setBig(null)} />}
      </div>
    </div>
  );
};
const Wall = ({ box, to, set, children }: { box: React.RefObject<HTMLDivElement | null>; to: (w: 1 | -1) => Tab | undefined; set: (t: Tab) => void; children: React.ReactNode }) => {
  useSwipe(box, (w) => !!to(w), (w) => { const t = to(w); if (t) set(t); });
  return <div className="pk-scroll"><div className="pk-wall" ref={box}>{children}</div></div>;
};
