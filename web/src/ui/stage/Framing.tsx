// The two framing tools on the screen: a tap or a drag on the stage, and the bar under it.
import { type RefObject, useEffect, useRef } from 'react';
import { clamp, findClip } from '../../core/model.ts';
import { type How, NONE, POOR, ZOOM, isSharp, sharpest, sharpness } from '../../core/framing.ts';
import { Btn, Chips, Slider } from '../kit.tsx';
import { get, useStore } from '../store.ts';
import { aimAt, allCuts, auto, cancel, done, framing, put, stop, useFraming } from './framing.ts';
import './framing.css';

const HOW: { id: How; name: string }[] = [{ id: 'short', name: 'One second' }, { id: 'on', name: 'From here on' }, { id: 'clip', name: 'Whole clip' }];
const times = (v: number) => `${v.toFixed(1)}×`;

/** Lies over the preview and takes every touch while a tool is open. */
export const FramingStage = ({ host }: { host: RefObject<HTMLDivElement | null> }) => {
  const mode = useStore((s) => s.mode), on = mode === 'detail' || mode === 'match', ref = useRef<HTMLDivElement>(null), spot = useFraming((s) => !!s.spot);
  useEffect(() => {
    const f = host.current?.querySelector<HTMLElement>('.st-frame'), e = ref.current; if (!on || !f || !e) return;
    const fit = () => { for (const k of ['left', 'top', 'width', 'height'] as const) e.style[k] = f.style[k]; }; fit(); const o = new ResizeObserver(fit); o.observe(f);
    const pts = new Map<number, [number, number]>(); let from: { s: typeof NONE; x: number; y: number; d: number; spot: [number, number] | null } | null = null, far = 0;
    const mid = () => { const l = [...pts.values()], r = e.getBoundingClientRect(), x = l.reduce((a, q) => a + q[0], 0) / l.length, y = l.reduce((a, q) => a + q[1], 0) / l.length; return { x: (x - r.left) / r.width, y: (y - r.top) / r.height, d: l.length > 1 ? Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]) : 0 }; };
    const begin = () => { from = pts.size ? { s: framing().shift, spot: framing().spot, ...mid() } : null; };
    const down = (v: PointerEvent) => { if (v.button) return; v.stopPropagation(); v.preventDefault(); try { e.setPointerCapture(v.pointerId); } catch { /* the pointer already left */ } pts.set(v.pointerId, [v.clientX, v.clientY]); if (pts.size === 1) far = 0; begin(); };
    const move = (v: PointerEvent) => {
      if (!pts.has(v.pointerId) || !from) return; v.stopPropagation(); pts.set(v.pointerId, [v.clientX, v.clientY]); const m = mid(), r = e.getBoundingClientRect(); far = Math.max(far, Math.hypot((m.x - from.x) * r.width, (m.y - from.y) * r.height)); if (far < 4 && !m.d) return;
      if (get().mode === 'match') { if (framing().whole) return; const k = from.d && m.d ? clamp(m.d / from.d, 0.2, 5) : 1, K = clamp(from.s.k * k, 0.25, 4), q = K / from.s.k; put({ shift: { k: K, x: m.x - 0.5 - (from.x - 0.5 - from.s.x) * q, y: m.y - 0.5 - (from.y - 0.5 - from.s.y) * q } }); return; }
      // The close-up is moved under the finger.
      const s = framing(), p = get().project, c = findClip(p, s.id)?.clip, a = p.assets.find((x) => x.id === c?.assetId); if (!from.spot || !a) return;
      const W = Math.min(a.width, (a.height * p.width) / p.height) / s.zoom, H = (W * p.height) / p.width, zoom = from.d && m.d ? clamp((s.zoom * m.d) / from.d, ...ZOOM) : s.zoom; from.d = m.d;
      put({ zoom, spot: [clamp(from.spot[0] - (m.x - from.x) * W * (c?.flipH ? -1 : 1), W / 2, a.width - W / 2), clamp(from.spot[1] - (m.y - from.y) * H * (c?.flipV ? -1 : 1), H / 2, a.height - H / 2)] });
    };
    const up = (v: PointerEvent) => { if (!pts.delete(v.pointerId)) return; v.stopPropagation(); if (!pts.size && far < 8 && v.type === 'pointerup' && get().mode === 'detail' && !framing().spot) { const r = e.getBoundingClientRect(), p = get().project; aimAt(((v.clientX - r.left) / r.width) * p.width, ((v.clientY - r.top) / r.height) * p.height); } begin(); };
    const wheel = (v: WheelEvent) => { v.stopPropagation(); v.preventDefault(); const k = Math.exp(-v.deltaY * 0.0012), s = framing(); if (get().mode === 'match') { if (s.whole) return; const K = clamp(s.shift.k * k, 0.25, 4), q = K / s.shift.k, m = e.getBoundingClientRect(), x = (v.clientX - m.left) / m.width - 0.5, y = (v.clientY - m.top) / m.height - 0.5; put({ shift: { k: K, x: x - (x - s.shift.x) * q, y: y - (y - s.shift.y) * q } }); } else if (s.spot) put({ zoom: clamp(s.zoom * k, ...ZOOM) }); };
    e.addEventListener('pointerdown', down); e.addEventListener('pointermove', move); e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up); e.addEventListener('wheel', wheel, { passive: false });
    return () => { o.disconnect(); e.removeEventListener('pointerdown', down); e.removeEventListener('pointermove', move); e.removeEventListener('pointerup', up); e.removeEventListener('pointercancel', up); e.removeEventListener('wheel', wheel); };
  }, [on, mode, host]);
  return on ? <div ref={ref} className={`fr-stage ${mode}${spot ? ' aimed' : ''}`} /> : null;
};

const Detail = () => {
  const { id, spot, zoom, how } = useFraming((s) => s), p = useStore((s) => s.project), c = findClip(p, id)?.clip; if (!c) return null;
  const k = sharpness(p, c, zoom), sharp = isSharp(p, c, zoom), best = sharpest(p, c), small = best < ZOOM[0], most = times(Math.min(ZOOM[1], Math.floor(best * 10 + 0.01) / 10));
  if (!spot) return <div className="fr-bar"><p>Tap the thing to show from close by.</p><div className="fr-row"><span className="grow" /><Btn onClick={cancel}>Cancel</Btn></div></div>;
  return (
    <div className="fr-bar">
      <Slider label="How close" value={zoom} min={ZOOM[0]} max={ZOOM[1]} step={0.05} fmt={times} parse={parseFloat} onChange={(v) => put({ zoom: v })} />
      <p className={sharp ? '' : 'fr-warn'} role="status">{sharp ? `Sharp. This ${c.kind === 'image' ? 'picture' : 'video'} stays sharp up to ${most}. Drag to move it.` : small ? 'This video is too small for a sharp close-up.' : `${k < POOR ? 'This will look blurred' : 'This will look a little soft'}. Up to ${most} stays sharp.`}</p>
      {!sharp && !small && <div className="fr-row"><Btn onClick={() => put({ zoom: best })}>As close as stays sharp</Btn></div>}
      {c.kind === 'video' && <Chips items={HOW} value={how} onChange={(v) => put({ how: v })} />}
      <div className="fr-row"><Btn icon="back" onClick={() => put({ spot: null })}>Other place</Btn><span className="grow" /><Btn onClick={cancel}>Cancel</Btn><Btn kind="primary" onClick={done}>Done</Btn></div>
    </div>
  );
};
const WHAT: { id: 'one' | 'run'; name: string }[] = [{ id: 'one', name: 'This cut' }, { id: 'run', name: 'Whole run' }];
const Run = () => {
  const { row, n, at, busy } = useFraming((s) => s);
  return (
    <>
      <p role="status">{busy ? `Looking for the person, shot ${at + 1} of ${n}` : 'Finds the person in every shot and lays them all on the first one.'}</p>
      {busy ? <progress className="fr-progress" max={n} value={at + 0.5} aria-label="Shots looked at" /> : <Slider label="Shots" value={n} min={2} max={row.length} step={1} fmt={(v) => `${v}`} parse={parseFloat} onChange={(v) => put({ n: Math.round(v) })} />}
      <div className="fr-row"><span className="grow" /><Btn onClick={busy ? stop : cancel}>Cancel</Btn><Btn kind="primary" disabled={busy} onClick={() => void allCuts()}>{`Line up ${n} shots`}</Btn></div>
    </>
  );
};
const Match = () => {
  const { shift, veil, busy, whole, row } = useFraming((s) => s), edge = Math.abs(shift.x) > (shift.k - 1) / 2 + 1e-3 || Math.abs(shift.y) > (shift.k - 1) / 2 + 1e-3;
  return (
    <div className="fr-bar">
      {row.length > 2 && !busy && <Chips items={WHAT} value={whole ? 'run' : 'one'} onChange={(v) => put({ whole: v === 'run' })} />}
      {whole ? <Run /> : <><p role="status">{edge ? 'An edge may show. Make it a little larger to cover it.' : 'Drag the next shot until both subjects lie on each other.'}</p>
      <div className="fr-two"><Slider label="Next shot size" value={shift.k} min={0.5} max={3} step={0.01} reset={1} fmt={(v) => `${Math.round(v * 100)}%`} parse={(v) => parseFloat(v) / 100} onChange={(k) => put({ shift: { k, x: (shift.x * k) / shift.k, y: (shift.y * k) / shift.k } })} />
        <Slider label="Shot before" value={veil} min={0} max={1} step={0.01} reset={0.5} onChange={(v) => put({ veil: v })} /></div>
      <div className="fr-row"><Btn icon="wand" disabled={busy} onClick={() => void auto()}>{busy ? 'Looking…' : 'Find person'}</Btn><Btn icon="undo" title="Back to how it was" onClick={() => put({ shift: NONE })} /><span className="grow" /><Btn onClick={cancel}>Cancel</Btn><Btn kind="primary" onClick={done}>Done</Btn></div></>}
    </div>
  );
};
export const FramingBar = () => (useStore((s) => s.mode) === 'match' ? <Match /> : <Detail />);
