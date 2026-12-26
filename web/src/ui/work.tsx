// Everything that takes a while shows itself the same way: a small box in the middle with the Epic Cut mark at work inside
// a ring, a line that says what is happening, and how far it is. Minimize makes it a small chip; the work goes on, and so
// can the person. One count from 0 to 100, whatever it is made of, and never a word about downloads.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { BLUES, CUT, LETTER } from './Brand.tsx';
import { Icon } from './icons.tsx';

export interface Work {
  id: string; say: string;
  at: number | null; // 0 to 1, null while nothing is known
  live?: () => number; // a finer place to read it from, asked a few times a second
  stop?: () => void; // the cross. Without it the work cannot be stopped half way
  hide?: boolean; // Minimize makes sense: other things can be done meanwhile
  note?: string; // one more quiet line
  open?: () => void; // where a tap on the chip leads, for work that has its own window. Without it the box opens
}
interface Row extends Work { mini: boolean; since: number }
let rows: Row[] = []; const subs = new Set<() => void>(), tell = () => { for (const f of subs) f(); };
/** Shows or renews the box of one piece of work. `mini`: it begins as a chip. */
export const showWork = (w: Work, mini = false) => { const old = rows.find((r) => r.id === w.id); rows = old ? rows.map((r) => (r === old ? { ...r, ...w } : r)) : [...rows, { ...w, mini, since: performance.now() }]; tell(); };
export const endWork = (id: string) => { if (!rows.some((r) => r.id === id)) return; rows = rows.filter((r) => r.id !== id); tell(); };
const mini = (id: string, on: boolean) => { rows = rows.map((r) => (r.id === id ? { ...r, mini: on } : r)); tell(); };
const useRows = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => rows);

/** What is shown runs a little ahead while nothing new is heard, by a few percent at most, so that it never seems to have stopped. */
export const glide = () => { let top = 0, base = 0, t = performance.now(), was = t; return (v: number, now = performance.now()) => { if (v > base) { base = v; t = now; } const ahead = Math.min(0.99, base + 0.045 * (1 - Math.exp(-(now - t) / 9000))); const u = 1 - Math.exp(-(now - was) / 160); was = now; top = v >= 1 ? 1 : Math.max(top, top + (ahead - top) * u); return top; }; };

const R = 46, ROUND = 2 * Math.PI * R, MARK = 'translate(52 52) scale(.148) translate(-268 -256)';
/** The mark at work: its two parts slide apart along the cut and close again, inside the ring that fills. While it shows, the
 *  processor is busy with the work itself: the parts are pictures of their own that only the screen moves, and the ring is drawn anew a few times a second. */
export const Turning = ({ at, live, num, s = 76 }: { at: number | null; live?: () => number; num?: React.RefObject<HTMLElement | null>; s?: number }) => {
  const ring = useRef<SVGCircleElement>(null), me = useRef({ at, live }); me.current = { at, live };
  useEffect(() => {
    const g = glide(); let h = 0, said = -1, off = ''; const f = () => { const { at, live } = me.current, k = g(live ? live() : at ?? 0); const at1 = (ROUND * (1 - Math.max(0.012, k))).toFixed(1); if (ring.current && at1 !== off) ring.current.style.strokeDashoffset = off = at1; const p = Math.floor(k * 100); if (p !== said && num?.current) { said = p; num.current.textContent = `${p}%`; } h = window.setTimeout(f, 120); };
    f(); return () => clearTimeout(h);
  }, []);
  return (
    <span className="wk-turn" style={{ width: s, height: s }} aria-hidden="true">
      <svg viewBox="0 0 104 104"><defs><linearGradient id="wk-g" x1="0" y1="0" x2="0.35" y2="1"><stop stopColor={BLUES[0]} /><stop offset="1" stopColor={BLUES[1]} /></linearGradient></defs>
        <circle cx="52" cy="52" r={R} className="wk-rail" /><circle ref={ring} cx="52" cy="52" r={R} className="wk-ring" stroke="url(#wk-g)" strokeDasharray={ROUND} strokeDashoffset={ROUND} transform="rotate(-90 52 52)" /></svg>
      <svg viewBox="0 0 104 104" className="wk-a"><g transform={MARK}><path d={LETTER} fill="var(--ink)" /></g></svg><svg viewBox="0 0 104 104" className="wk-b"><g transform={MARK}><path d={CUT} fill="url(#wk-g)" /></g></svg>
    </span>
  );
};
/** Mark, line and count together, for the box and for windows that show their own work. */
export const WorkFace = ({ say, at, live, note }: { say: string; at: number | null; live?: () => number; note?: string }) => {
  const num = useRef<HTMLElement>(null);
  return <div className="wk-face" role="status"><Turning at={at} live={live} num={num} /><p>{say} <b ref={num} aria-hidden="true" hidden={at === null && !live}>0%</b></p>{note && <small>{note}</small>}</div>;
};

const Box = ({ w }: { w: Row }) => {
  const box = useRef<HTMLDivElement>(null); useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);
  return (
    <div className="wk-back" onPointerDown={(e) => { if (e.target === e.currentTarget && w.hide) mini(w.id, true); }}>
      <div className="wk" role="dialog" aria-label={w.say} tabIndex={-1} ref={box} onKeyDown={(e) => { if (e.key === 'Escape' && w.hide) { e.stopPropagation(); mini(w.id, true); } }}>
        {w.stop && <button type="button" className="wk-x" title="Stop" aria-label="Stop" onClick={w.stop}><Icon n="close" s={20} /></button>}
        <WorkFace say={w.say} at={w.at} live={w.live} note={w.note} />
        {w.hide && <button type="button" className="wk-min" onClick={() => mini(w.id, true)}>Minimize</button>}
      </div>
    </div>
  );
};
const Chip = ({ w }: { w: Row }) => {
  const num = useRef<HTMLElement>(null);
  return <button type="button" className="wk-chip" aria-label={`${w.say}. Show it large`} onClick={() => { if (w.open) w.open(); else mini(w.id, false); }}><Turning at={w.at} live={w.live} num={num} s={26} /><span>{w.say}</span><b ref={num} aria-hidden="true" hidden={w.at === null && !w.live}>0%</b></button>;
};
/** Lies over everything. Of several works one box is open; the others wait as chips. */
export const Works = () => { const l = useRows(), big = l.findLast((r) => !r.mini), small = l.filter((r) => r !== big); return <>{small.length > 0 && <div className="wk-chips">{small.map((w) => <Chip key={w.id} w={w} />)}</div>}{big && <Box key={big.id} w={big} />}</>; };
