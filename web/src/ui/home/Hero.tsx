// The top of the first screen: the project you were in, large, with the earlier ones a swipe away.
// The browser does the swiping (a row that snaps), so it stays smooth on a weak phone. Only the row of names is moved by
// hand, with a transform, and only the pictures next to the one you see are loaded.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Mark } from '../Brand.tsx';
import { Icon } from '../icons.tsx';
import { type Card, openProject, useShelf } from './storage.ts';
import first from './first.webp';

/** A picture of a project as an address, made when it is shown and let go afterwards. */
const useCover = (c: Card, on = true) => { const [url, setUrl] = useState(''); useEffect(() => { if (!c.cover || !on) return; const u = URL.createObjectURL(c.cover); setUrl(u); return () => { URL.revokeObjectURL(u); setUrl(''); }; }, [c.cover, on]); return url; };
export const Cover = ({ c, on = true }: { c: Card; on?: boolean }) => { const url = useCover(c, on); return <span className="cover">{url ? <img src={url} alt="" draggable={false} decoding="async" /> : <Icon n="media" s={26} />}</span>; };
export const long = (s: number) => { const n = Math.max(0, Math.round(s)), h = Math.floor(n / 3600), m = Math.floor(n / 60) % 60, z = String(n % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${z}` : `${m}:${z}`; };
export const ago = (t: number, now = Date.now()) => {
  const m = Math.floor((now - t) / 6e4), n = (v: number, w: string) => `${v} ${w}${v === 1 ? '' : 's'} ago`, day = (x: number) => new Date(x).setHours(0, 0, 0, 0), days = Math.round((day(now) - day(t)) / 864e5);
  return m < 1 ? 'just now' : m < 60 ? n(m, 'minute') : days < 1 ? n(Math.floor(m / 60), 'hour') : days === 1 ? 'yesterday' : days < 7 ? n(days, 'day') : `on ${new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(new Date(t).getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) })}`;
};

const MANY = 12;
export const Hero = ({ cards, busy, top }: { cards: Card[]; busy: boolean; top: React.ReactNode }) => {
  const list = cards.slice(0, MANY), row = useRef<HTMLDivElement>(null), names = useRef<HTMLDivElement>(null), [at, setAt] = useState(0), opening = useShelf((s) => s.opening), n = list.length, c = list[Math.min(at, n - 1)];
  const place = () => {
    const r = row.current, t = names.current; if (!r || !t) return;
    const f = Math.max(0, Math.min(n - 1, r.scrollLeft / Math.max(1, r.clientWidth))), i = Math.floor(f), b = t.children, x = (k: number) => (b[Math.min(n - 1, k)] as HTMLElement | undefined)?.offsetLeft ?? 0;
    t.style.transform = `translate3d(${-(x(i) + (x(i + 1) - x(i)) * (f - i)).toFixed(1)}px,0,0)`; setAt(Math.round(f));
  };
  const lead = list[0]?.id;
  useLayoutEffect(() => { if (row.current) row.current.scrollLeft = 0; place(); }, [lead]); // eslint-disable-line
  useLayoutEffect(place); useEffect(() => { addEventListener('resize', place); void document.fonts?.ready.then(place); return () => removeEventListener('resize', place); }, []); // eslint-disable-line
  const to = (i: number) => { const r = row.current; if (r) r.scrollTo({ left: Math.max(0, Math.min(n - 1, i)) * r.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  const open = () => { if (!busy) void openProject(c.id); };
  return (
    <section className="hero" aria-label="Your last projects">
      <div className="hero-row" ref={row} onScroll={place}>
        <div className="hero-in" style={{ width: `${n * 100}%` }}>
          {list.map((p, i) => <div className="hero-pic" key={p.id} style={{ left: `${(i / n) * 100}%`, width: `${100 / n}%` }} onClick={() => { if (i === at) open(); }}><Cover c={p} on={Math.abs(i - at) < 2} /></div>)}
          <div className="hero-text" style={{ width: `${100 / n}%` }}>
            <div className="hero-names" ref={names} onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); const i = Math.max(0, Math.min(n - 1, at + d)); to(i); (names.current?.children[i] as HTMLElement).focus({ preventScroll: true }); }}>
              {list.map((p, i) => <button type="button" key={p.id} className={i === at ? 'on' : ''} tabIndex={i === at ? 0 : -1} aria-current={i === at} aria-label={i === at ? p.name : `Show ${p.name}`} onClick={() => (i === at ? open() : to(i))}>{p.name}</button>)}
            </div>
            <p className="hero-facts" aria-live="polite"><span className="sr">{c.name}, </span>{long(c.duration)}, edited {ago(c.modified)}</p>
            <button type="button" className="go hero-go" disabled={busy} onClick={open} aria-label={`Carry on with ${c.name}`}>{opening === c.id ? <i className="spin" /> : <Icon n="play" s={20} />}Carry on</button>
          </div>
        </div>
      </div>
      {top}
    </section>
  );
};
/** Before there is anything to carry on with. */
export const First = ({ busy, sample, start, demo, top, phone }: { busy: boolean; sample: number; start: () => void; demo: () => void; top: React.ReactNode; phone: boolean }) => (
  <section className="hero is-first" aria-label="Start">
    <div className="hero-pic"><span className="cover"><img src={first} alt="" draggable={false} /></span></div>
    <div className="hero-text"><div className="hero-names"><h2>Your first video</h2></div><p className="hero-facts">Pick clips and photos from your {phone ? 'phone' : 'computer'}. They never leave it.</p>
      <div className="hero-two"><button type="button" className="go hero-go" disabled={busy} onClick={start}><Icon n="plus" s={20} />Choose clips</button><button type="button" className="hero-try" disabled={sample >= 0 || busy} onClick={demo}>{sample >= 0 ? `Drawing the clips ${Math.round(sample * 100)}%` : 'Try a sample'}</button></div></div>
    {top}
  </section>
);
export const Logo = () => <h1 className="brand"><Mark s={28} /><span className="brand-name">Epic Cut</span></h1>;
