// The desk during a recording: the programme in large, every camera below it, every microphone. The programme is shown a
// moment later than life, so a change of camera lies in the pause before the first word. A tap on a camera puts it on; it
// stays until "Auto" is tapped. Keys: 1 to 9 for the cameras, 0 for Auto. See core/podcast/switch.ts.
import { useEffect, useRef, useState } from 'react';
import { DELAY } from '../../core/podcast/switch.ts';
import { type Seat, mixer } from './tape.ts';

const FPS = 15, W = 480, H = 270, BEHIND = DELAY + 0.35, KEEP = Math.ceil(FPS * (BEHIND + 0.4));
interface Past { at: number; v: HTMLCanvasElement }
const cover = (x: CanvasRenderingContext2D, s: CanvasImageSource, w: number, h: number) => { const k = Math.max(W / w, H / h); x.drawImage(s, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k); };

export const Mixer = ({ seats, gone }: { seats: Seat[]; gone: string[] }) => {
  const cams = seats.filter((s) => s.role !== 'mic'), mics = seats.filter((s) => s.role === 'mic'), big = useRef<HTMLCanvasElement>(null), films = useRef(new Map<string, HTMLVideoElement>()), bars = useRef(new Map<string, HTMLElement>()), [air, setAir] = useState({ source: '', hand: false });
  const name = (s?: Seat) => (!s ? '' : s.role === 'wide' ? 'Everyone' : s.who || s.label), take = (source: string | null) => { mixer.take(source); setAir({ source: source ?? air.source, hand: source !== null }); };
  useEffect(() => {
    const past = new Map<string, Past[]>(), x = big.current!.getContext('2d')!; let n = 0;
    for (const s of cams) { const v = films.current.get(s.source), m = mixer.stream(s.source); if (v && m) { v.srcObject = m; void v.play().catch(() => {}); } past.set(s.source, Array.from({ length: KEEP }, () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return { at: -1, v: c }; })); }
    const t = window.setInterval(() => {
      const now = mixer.now(), then = now - BEHIND, slot = n++ % KEEP;
      for (const s of cams) { const v = films.current.get(s.source), p = past.get(s.source)![slot]; if (!v?.videoWidth) { p.at = -1; continue; } cover(p.v.getContext('2d')!, v, v.videoWidth, v.videoHeight); p.at = now; }
      const source = mixer.on(Math.max(0, then)), hand = mixer.hand(); let best: Past | null = null; for (const p of past.get(source) ?? []) if (p.at >= 0 && (!best || Math.abs(p.at - then) < Math.abs(best.at - then))) best = p; if (best) x.drawImage(best.v, 0, 0);
      setAir((a) => (a.hand === hand && (a.source === source || hand) ? a : { source, hand }));
      for (const m of mics) bars.current.get(m.source)?.style.setProperty('--loud', String(Math.min(1, mixer.loud(m.source) * 1.6)));
    }, 1000 / FPS);
    const key = (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey || e.altKey || !/^\d$/.test(e.key)) return; const c = cams[Number(e.key) - 1]; if (e.key === '0') take(null); else if (c) take(c.source); };
    addEventListener('keydown', key, true); return () => { clearInterval(t); removeEventListener('keydown', key, true); };
  }, []);
  const on = cams.find((s) => s.source === air.source);
  return (
    <div className="mixer">
      <div className="mixer-air"><canvas ref={big} width={W} height={H} role="img" aria-label={`On screen: ${name(on)}`} /><p role="status"><b>{name(on)}</b>{air.hand ? 'chosen by you' : 'chosen by who talks'}</p></div>
      <div className="mixer-side">
        <button type="button" className={`mixer-auto${air.hand ? '' : ' on'}`} aria-pressed={!air.hand} onClick={() => take(null)}><b>Auto</b><small>{air.hand ? 'Tap to let Epic Cut choose again' : 'Shows whoever is talking'}</small></button>
        <div className="mixer-cams">{cams.map((s, i) => <button type="button" key={s.source} className={s.source === air.source ? 'on' : ''} aria-pressed={s.source === air.source} aria-label={`Show ${name(s)}`} disabled={gone.includes(s.label)} onClick={() => take(s.source)}><video ref={(v) => { if (v) films.current.set(s.source, v); }} muted playsInline /><span>{gone.includes(s.label) ? `${name(s)}: unplugged` : `${i + 1}  ${name(s)}`}</span></button>)}</div>
        <ul className="live-mics">{mics.map((s) => <li key={s.source}><span>{name(s)}</span><i ref={(e) => { if (e) bars.current.set(s.source, e); }} role="img" aria-label={`How loud ${name(s)} is`} /></li>)}</ul>
      </div>
    </div>
  );
};
