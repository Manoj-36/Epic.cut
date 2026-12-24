// What lies over the preview while something is being pointed out: frames around faces and people to tap, or a frame
// drawn around any object. Afterwards, while the panel is open, a thin frame shows what is being followed.
import { type RefObject, useEffect, useRef, useState } from 'react';
import { type Clip, clamp } from '../../core/model.ts';
import { type Spot, byHand, inPicture, onCanvas } from '../../core/follow.ts';
import { tick } from '../phone.ts';
import { get, player, useStore, useTime } from '../store.ts';
import { grab } from './grab.ts';
import { clipNow, fileTime, judge, lookHere, put, spotNow, trackState, useTrack } from './track.ts';
import { CutStage } from './CutStage.tsx';
import './track.css';

type Box = [number, number, number, number];
const asSpot = (b: Box): Spot => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[2] - b[0], b[3] - b[1], 0];
const Frame = ({ c, s, k, label, on }: { c: Clip; s: Spot; k: number; label?: string; on?: boolean }) => {
  const q = onCanvas(get().project, c, s, clamp(player.time, c.start, c.start + c.dur - 1e-3)); if (!q) return null;
  return <div className={`tk-frame${on ? ' on' : ''}`} style={{ width: q[2] * k, height: q[3] * k, transform: `translate(${(q[0] - q[2] / 2) * k}px,${(q[1] - q[3] / 2) * k}px) rotate(${q[4]}deg)` }}>{label && <b>{label}</b>}</div>;
};

const LENS = 124;
/** The spot that will be followed, as a ring with a cross that leaves the very middle free. */
const Target = ({ c, x, y, k, label, faint }: { c: Clip; x: number; y: number; k: number; label?: string; faint?: boolean }) => {
  const q = onCanvas(get().project, c, [x, y, 1, 1, 0], clamp(player.time, c.start, c.start + c.dur - 1e-3)); if (!q) return null;
  return <div className={`tk-target${faint ? ' faint' : ''}`} style={{ transform: `translate(${q[0] * k}px,${q[1] * k}px)` }}><svg viewBox="-22 -22 44 44" width="44" height="44" aria-hidden="true"><g className="dark"><circle r="13" /><path d="M-19 0h12M7 0h12M0-19v12M0 7v12" /></g><circle r="13" /><path d="M-19 0h12M7 0h12M0-19v12M0 7v12" /><circle className="mid" r="1.4" /></svg>{label && <b>{label}</b>}</div>;
};

export const Marks = ({ host }: { host: RefObject<HTMLDivElement | null> }) => {
  const id = useTrack((s) => s.marking), busy = useTrack((s) => !!s.job), n = useTrack((s) => s.n), open = useStore((s) => (s.sheet ?? '') === 'i:track' || s.inspect === 'track'), sel = useStore((s) => s.sel.at(-1));
  const c = clipNow(id) ?? (open && !busy ? clipNow(sel ?? null) : null); void n;
  return c && c.kind === 'video' ? <Layer key={id ?? 'show'} host={host} c={c} marking={!!id} /> : <CutStage />;
};

const Layer = ({ host, c, marking }: { host: RefObject<HTMLDivElement | null>; c: Clip; marking: boolean }) => {
  const ref = useRef<HTMLDivElement>(null), lens = useRef<HTMLCanvasElement>(null), W = useStore((s) => s.project.width), [w, setW] = useState(0), t = useTime();
  useStore((s) => s.project); const { what, boxes, mark, part, pair, grip } = useTrack((s) => s);
  useEffect(() => {
    const f = host.current?.querySelector<HTMLElement>('.st-frame'), e = ref.current; if (!f || !e) return;
    const fit = () => { for (const k of ['left', 'top', 'width', 'height'] as const) e.style[k] = f.style[k]; setW(f.clientWidth); };
    fit(); const o = new ResizeObserver(fit); o.observe(f); return () => o.disconnect();
  }, [host]);
  // Another picture: look at that one, once the playhead has come to rest.
  useEffect(() => { if (!marking) return; const h = setTimeout(() => { const now = clipNow(c.id); if (now && trackState().boxes?.t !== fileTime(now)) void lookHere(now); }, 350); return () => clearTimeout(h); }, [t, marking, what, c.id]);
  const k = w / W, here = Math.abs((byHand(what) ? mark?.t ?? -1 : boxes?.t ?? -1) - fileTime(c, t)) < 1e-3;
  // The stage under this listens on the same element, so these have to be stopped before they reach it.
  useEffect(() => {
    const e = ref.current; if (!e || !marking || !k) return;
    let from: { x: number; y: number; box: Box | null; how: string } | null = null;
    const at = (v: PointerEvent): [number, number] => { const r = e.getBoundingClientRect(), p = get().project, now = clipNow(c.id)!, q = inPicture(p, now, [(v.clientX - r.left) / k, (v.clientY - r.top) / k, 1, 1, 0], player.time)!; return [q[0], q[1]]; };
    const size = () => { const a = get().project.assets.find((x) => x.id === c.assetId)!; return [a.width, a.height]; };
    // ---------- one spot, placed under a magnifying glass ----------
    let shot: HTMLCanvasElement | null = null, spot: { second: boolean; dx: number; dy: number } | null = null;
    const glass = (v: PointerEvent) => {
      const l = lens.current; if (!l || !shot) return; const r = e.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1), n = Math.round(LENS * d), g = l.getContext('2d')!; if (l.width !== n) l.width = l.height = n;
      const X = v.clientX - r.left + spot!.dx * k, Y = v.clientY - r.top + spot!.dy * k, q = shot.width / r.width, z = LENS / 3.4; // 3.4 times as large as on the stage
      g.fillStyle = '#000000'; g.fillRect(0, 0, n, n); g.imageSmoothingQuality = 'high'; g.drawImage(shot, (X - z / 2) * q, (Y - z / 2) * q, z * q, z * q, 0, 0, n, n);
      g.setTransform(d, 0, 0, d, LENS / 2 * d, LENS / 2 * d); for (const [w, c2] of [[3.2, '#000b'], [1.6, '#fff']] as const) { g.lineWidth = w; g.strokeStyle = c2; g.beginPath(); g.moveTo(-22, 0); g.lineTo(-5, 0); g.moveTo(5, 0); g.lineTo(22, 0); g.moveTo(0, -22); g.lineTo(0, -5); g.moveTo(0, 5); g.lineTo(0, 22); g.stroke(); } g.setTransform(1, 0, 0, 1, 0, 0);
      const up = Y - LENS - 42 > -40; l.style.transform = `translate(${clamp(up ? X - LENS / 2 : X > r.width / 2 ? X - LENS - 46 : X + 46, 2, Math.max(2, r.width - LENS - 2))}px,${Math.max(2, up ? Y - LENS - 42 : Y - LENS / 2)}px)`; l.classList.add('show');
    };
    const aim = (v: PointerEvent) => {
      const [x0, y0] = at(v), [A, B] = size(), s = trackState(), d = Math.min(A, B) * 0.02, x = clamp(x0 + spot!.dx, 0, A), y = clamp(y0 + spot!.dy, 0, B), t0 = fileTime(clipNow(c.id)!);
      put({ mark: spot!.second && s.mark ? { ...s.mark, two: [x, y] } : { ...(s.mark && Math.abs(s.mark.t - t0) < 1e-3 ? s.mark : {}), t: t0, box: [x - d, y - d, x + d, y + d] }, ...(spot!.second ? {} : { grip: null }) }); glass(v);
    };
    const down = (v: PointerEvent) => {
      v.stopPropagation(); if (v.button !== 0) return; const [x, y] = at(v), s = trackState();
      if (s.what === 'point') {
        try { e.setPointerCapture(v.pointerId); } catch { /* the pointer already left */ }
        const m = s.mark && Math.abs(s.mark.t - fileTime(clipNow(c.id)!)) < 1e-3 ? s.mark : null, one: [number, number] | null = m && [(m.box[0] + m.box[2]) / 2, (m.box[1] + m.box[3]) / 2], far = (q: [number, number] | null | undefined) => (q ? Math.hypot(q[0] - x, q[1] - y) * k : 1e9), a = far(one), b = far(m?.two);
        // A target that is there already is dragged along, without jumping under the finger; elsewhere a new one is put.
        const reach = s.pair && m && !m.two ? 9 : v.pointerType === 'mouse' ? 14 : 26, held = Math.min(a, b) < reach ? (b < a ? m!.two! : one!) : null; spot = { second: !!s.pair && !!m && (held ? held !== one : !m.two || b < a), dx: held ? held[0] - x : 0, dy: held ? held[1] - y : 0 }; shot = grab(); tick(); aim(v); return;
      }
      if (s.what !== 'object') {
        // The one under the finger, the smallest first; a face is tiny on a small screen, so one close by counts too.
        const far = (b: Box) => Math.hypot(Math.max(b[0] - x, x - b[2], 0), Math.max(b[1] - y, y - b[3], 0)), size = (b: Box) => (b[2] - b[0]) * (b[3] - b[1]), hit = (s.boxes?.list ?? []).filter((b) => far(b) < 24 / k).sort((a, b) => far(a) - far(b) || size(a) - size(b))[0];
        if (hit) { tick(); put({ mark: { t: s.boxes!.t, box: hit } }); } return;
      }
      try { e.setPointerCapture(v.pointerId); } catch { /* the pointer already left */ }
      const b = s.mark && Math.abs(s.mark.t - fileTime(clipNow(c.id)!)) < 1e-3 ? s.mark.box : null, reach = 26 / k, corner = b && [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].findIndex(([u, q]) => Math.hypot(u - x, q - y) < Math.min(reach, Math.max(10 / k, (b[2] - b[0]) * 0.45)));
      from = { x, y, box: b, how: b && corner !== null && corner >= 0 ? `c${corner}` : b && x > b[0] && x < b[2] && y > b[1] && y < b[3] ? 'move' : 'new' };
    };
    const move = (v: PointerEvent) => {
      if (spot) { v.stopPropagation(); aim(v); return; }
      if (!from) return; v.stopPropagation(); const [x, y] = at(v), [A, B] = size(), t0 = fileTime(clipNow(c.id)!); let b: Box;
      if (from.how === 'new') { if (Math.hypot(x - from.x, y - from.y) < 6 / k) return; b = [Math.min(x, from.x), Math.min(y, from.y), Math.max(x, from.x), Math.max(y, from.y)]; } else if (from.how === 'move') { const dx = x - from.x, dy = y - from.y, o = from.box!; b = [o[0] + dx, o[1] + dy, o[2] + dx, o[3] + dy]; } else { const n = +from.how[1], o = from.box!, fx = n === 0 || n === 3 ? o[2] : o[0], fy = n < 2 ? o[3] : o[1]; b = [Math.min(x, fx), Math.min(y, fy), Math.max(x, fx), Math.max(y, fy)]; }
      put({ mark: { t: t0, box: [clamp(b[0], 0, A - 4), clamp(b[1], 0, B - 4), clamp(b[2], 4, A), clamp(b[3], 4, B)] } });
    };
    const up = (v: PointerEvent) => {
      if (spot) { v.stopPropagation(); const second = spot.second; spot = null; shot = null; lens.current?.classList.remove('show'); const now = clipNow(c.id); if (now && !second) void judge(now); return; }
      if (!from) return; v.stopPropagation(); const [x, y] = at(v), [A, B] = size(), m = trackState().mark, d = Math.min(A, B) * 0.09;
      // A tap without a drag puts a frame of a middling size there, to be pulled into shape.
      if (from.how === 'new' && Math.hypot(x - from.x, y - from.y) < 6 / k) { tick(); put({ mark: { t: fileTime(clipNow(c.id)!), box: [clamp(x - d, 0, A - 8), clamp(y - d, 0, B - 8), clamp(x + d, 8, A), clamp(y + d, 8, B)] } }); } else if (m && (m.box[2] - m.box[0] < A * 0.012 || m.box[3] - m.box[1] < B * 0.012)) put({ mark: null });
      from = null;
    };
    const stop = (v: Event) => v.stopPropagation();
    e.addEventListener('pointerdown', down); e.addEventListener('pointermove', move); e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up); e.addEventListener('wheel', stop);
    return () => { e.removeEventListener('pointerdown', down); e.removeEventListener('pointermove', move); e.removeEventListener('pointerup', up); e.removeEventListener('pointercancel', up); e.removeEventListener('wheel', stop); };
  }, [marking, k, c.id, c.assetId]);
  const now = marking || player.playing ? null : spotNow(c, part);
  return (
    <div ref={ref} className={`tk-layer${marking ? ' on' : ''}`} role={marking ? 'group' : undefined} aria-label={marking ? 'Choose what to follow' : undefined} aria-hidden={!marking}>
      {!!k && marking && !byHand(what) && here && boxes!.list.map((b, i) => <Frame key={i} c={c} k={k} s={asSpot(b)} on={mark?.box === b} label={boxes!.list.length > 1 ? `${i + 1}` : undefined} />)}
      {!!k && marking && what === 'object' && here && mark && <div className="tk-drawn"><Frame c={c} k={k} s={asSpot(mark.box)} on /></div>}
      {!!k && marking && what === 'point' && here && mark && <><Target c={c} k={k} x={(mark.box[0] + mark.box[2]) / 2} y={(mark.box[1] + mark.box[3]) / 2} label={pair ? '1' : undefined} />{pair && mark.two && <Target c={c} k={k} x={mark.two[0]} y={mark.two[1]} label="2" />}{grip?.better && <Target c={c} k={k} x={grip.better[0]} y={grip.better[1]} faint />}</>}
      {marking && what === 'point' && <canvas ref={lens} className="ct-lens tk-lens" aria-hidden="true" />}
      {!!k && now && (what === 'point' ? <Target c={c} k={k} x={now[0]} y={now[1]} /> : <div className="tk-seen"><Frame c={c} k={k} s={now} /></div>)}
    </div>
  );
};
