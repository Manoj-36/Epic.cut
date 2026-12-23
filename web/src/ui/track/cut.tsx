// Cutting out any object: tap it on the picture, take parts away or add some, see at once what is kept, then let it be
// followed through the clip. The outline is one small file of the project (engine/matte.ts), used wherever a person's is.
import { type RefObject, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { type Clip, assetOf, clamp, clipEnd } from '../../core/model.ts';
import { type Spot, inPicture, onCanvas } from '../../core/follow.ts';
import type { CutSize, Tap, Taps } from '../../ai/track/protocol.ts';
import { Btn, Chips, Section } from '../kit.tsx';
import { Hint, secs } from '../panels/inspect/shared.tsx';
import { tick } from '../phone.ts';
import { addExtra, editClip, get, player, settle, toast, useStore, useTime } from '../store.ts';
import { ask, clipNow, fileTime, footage, notePace, paces, put, quit, trackState, useTrack } from './track.ts';
import './track.css';

interface S { id: string | null; marks: Taps[]; seen: { t: number; w: number; h: number; rect: [number, number, number, number]; cells: Uint8Array; share: number } | null; busy: boolean; fetch: number | null; keep: 0 | 1; size: CutSize }
let s: S = { id: null, marks: [], seen: null, busy: false, fetch: null, keep: 1, size: 256 };
const subs = new Set<() => void>(), say = (p: Partial<S>) => { s = { ...s, ...p }; for (const f of subs) f(); };
const useCut = <T,>(f: (s: S) => T): T => useSyncExternalStore((g) => { subs.add(g); return () => { subs.delete(g); }; }, () => f(s));
export const cutState = () => s;

const tier = () => player.device?.tier ?? 'mid';
/** A single picture can take the time for the finer model on all but the weakest devices. */
const size = (c: Clip): CutSize => (tier() === 'high' || (c.kind === 'image' && tier() === 'mid') ? 512 : 256), every = () => (tier() === 'high' ? 2 : tier() === 'mid' ? 3 : 4);
const now = (c: Clip) => (c.kind === 'image' ? 0 : fileTime(c)), same = (a: number, b: number) => Math.abs(a - b) < 1e-3;
const guess = (c: Clip) => { const ms = paces()[`cut${size(c)}`], a = assetOf(get().project, c); return ms && a && c.kind === 'video' ? (Math.min(a.fps || 30, 31) / every()) * c.span * ms / 1000 : null; };

export const startCut = (c: Clip) => { player.pause(); if (player.time < c.start || player.time >= clipEnd(c)) player.seek(clamp(player.time, c.start + 0.001, clipEnd(c) - 0.02)); if (c.cutout) { editClip(c.id, (q) => { q.cutout = false; }); settle(); } say({ id: c.id, marks: [], seen: null, busy: false, keep: 1, size: size(c) }); };
export const stopCut = () => { if (s.id) { if (s.busy) quit(); say({ id: null, marks: [], seen: null, busy: false, fetch: null }); } };
/** Shows what the taps on this picture pick. While one look runs, only the last wish waits. */
const look = async (c: Clip) => {
  if (s.busy) return; const a = assetOf(get().project, c); if (!a) return;
  say({ busy: true });
  try {
    for (;;) {
      const at = s.marks.find((m) => same(m.t, now(clipNow(c.id) ?? c))); if (!at) { say({ seen: null }); break; }
      const r = await ask({ type: 'peek', from: footage(a), at, size: s.size }, (m) => { if (m.stage === 'fetch') say({ fetch: m.done / m.total }); });
      if (s.id !== c.id) return; if (r.type === 'peeked') say({ seen: { t: at.t, w: r.w, h: r.h, rect: r.rect, cells: r.cells, share: r.share }, fetch: null });
      if (s.marks.includes(at)) break;
    }
  } catch (e) { if ((e as Error).message !== 'cancelled') toast((e as Error).message, { bad: true }); } finally { if (s.id === c.id) say({ busy: false, fetch: null }); }
};
const tap = (c: Clip, p: Tap) => {
  const t = now(c), old = s.marks.find((m) => same(m.t, t)); if (!old && !p[2]) return toast('Tap the object first, then what does not belong to it.');
  // A tap on an earlier one takes it back.
  const a = assetOf(get().project, c)!, r = Math.max(a.width, a.height) * 0.025, hit = old?.taps.findIndex((q) => q[2] < 2 && Math.hypot(q[0] - p[0], q[1] - p[1]) < r) ?? -1, taps = hit >= 0 ? old!.taps.filter((_, i) => i !== hit) : [...(old?.taps ?? []), p], rest = s.marks.filter((m) => m !== old);
  tick(); say({ marks: taps.some((q) => q[2]) ? [...rest, { t, taps }] : rest, ...(taps.length ? {} : { seen: null }) }); void look(c);
};
/** A frame drawn around the object. It takes the place of the one before; taps stay. */
const frame = (c: Clip, x0: number, y0: number, x1: number, y1: number) => {
  const t = now(c), old = s.marks.find((m) => same(m.t, t)), a = assetOf(get().project, c)!, X = (v: number) => clamp(v, 0, a.width), Y = (v: number) => clamp(v, 0, a.height);
  tick(); say({ marks: [...s.marks.filter((m) => m !== old), { t, taps: [[X(Math.min(x0, x1)), Y(Math.min(y0, y1)), 2], [X(Math.max(x0, x1)), Y(Math.max(y0, y1)), 3], ...(old?.taps ?? []).filter((q) => q[2] < 2)] }] }); void look(c);
};
const run = async (c: Clip) => {
  const a = assetOf(get().project, c), marks = s.marks; if (!a || !marks.length) return; if (trackState().job) return void toast('One thing at a time. Wait for the other job or stop it.');
  let stopped = false; const stop = () => { stopped = true; quit(); put({ job: null }); }, tell = (at: number, left: number | null, name = 'Cutting out') => { if (!stopped) put({ job: { name, at, left, stop } }); };
  tell(0, guess(c), 'Cutting out');
  try {
    const r = await ask({ type: 'cut', from: footage(a), a: c.in, b: c.in + c.span, marks, size: s.size, every: 0 }, (m) => { if (m.stage === 'fetch') tell(m.done / m.total, null, 'Getting the tool ready'); else if (m.stage === 'track') tell(m.done / m.total, m.ms ? ((m.total - m.done) * m.ms) / 1000 : null); });
    if (r.type !== 'cut' || stopped) return; notePace(`cut${s.size}`, r.ms);
    const x = await addExtra('matte', new File([r.matte], `Cut-out of ${a.name}`)); if (!x) return;
    stopCut(); editClip(c.id, (q) => { q.cutout = true; q.matte = x.id; }); settle();
    toast(r.gone > r.looked * 0.02 ? 'Cut out. In some pictures it was not seen and is empty there. Play it once to check.' : 'Cut out. Play it once to check the edges.');
  } catch (e) { const m = (e as Error).message; if (!stopped && m !== 'cancelled') toast(m, { bad: true }); } finally { if (!stopped) put({ job: null }); }
};

export const CutObject = ({ c }: { c: Clip }) => {
  const on = useCut((q) => q.id === c.id), { marks, seen, busy, fetch, keep } = useCut((q) => q), job = useTrack((q) => q.job), time = useTime(), here = marks.find((m) => same(m.t, now(c))), left = guess(c);
  useEffect(() => stopCut, [c.id]);
  if (job) return <div className="tk-job" role="status"><div><span>{job.name}</span><b>{Math.round(job.at * 100)}%</b></div><i><i style={{ transform: `scaleX(${Math.max(0.02, job.at)})` }} /></i><div><small>{job.left !== null && job.left > 0.5 ? `About ${secs(Math.max(1, job.left))} left` : 'This runs on your device'}</small></div><Btn onClick={job.stop}>Stop</Btn></div>;
  void time;
  if (!on) return (
    <Section title="Any object">
      <Hint>{c.cutout && c.matte ? 'An object you chose is cut out.' : 'Draw a frame around anything in the picture, a car, a pet or a cup, and keep only that.'}{tier() === 'low' ? ' On this device it takes a while. For people, the switch above is much faster.' : ''}</Hint>
      <div className="tk-row"><Btn icon="cutout" onClick={() => startCut(c)}>{c.matte ? 'Choose again' : 'Choose an object'}</Btn>{c.matte && <Btn kind="ghost" onClick={() => { editClip(c.id, (q) => { delete q.matte; }); settle(); }}>Back to people</Btn>}</div>
    </Section>
  );
  return (
    <Section title="Any object">
      <Hint>{fetch !== null ? `Getting the tool, only this once: ${Math.round(fetch * 100)}%` : busy ? 'Looking…' : !here ? (marks.length ? 'Tap it here too if it was lost by now, or go on.' : 'Draw a frame around the object on the picture, or tap it.') : seen && seen.share < 0.0005 ? 'Nothing was found there. Draw a frame around the object.' : 'What stays bright is kept. Part of it missing? Draw a frame around all of it, or tap to add. Too much? Switch to Leave out and tap that. Tap a dot to take it back.'}</Hint>
      <Chips items={[{ id: '1', name: 'Keep' }, { id: '0', name: 'Leave out' }]} value={String(keep)} onChange={(v) => say({ keep: v === '1' ? 1 : 0 })} />
      <div className="tk-row px-gap"><Btn kind="primary" icon="cutout" disabled={!marks.length || busy} onClick={() => void run(c)}>{c.kind === 'image' ? 'Cut it out' : 'Cut out through the clip'}</Btn><Btn kind="ghost" onClick={stopCut}>Cancel</Btn></div>
      {left !== null && left > 2 && <Hint>Takes about {secs(left)} on this device.</Hint>}
      <p className="tk-by">Works with EdgeTAM by Meta (Apache 2.0).</p>
    </Section>
  );
};

/** Taps and the kept part, over the preview. */
export const CutMarks = ({ host }: { host: RefObject<HTMLDivElement | null> }) => { const id = useCut((q) => q.id), busy = useTrack((q) => !!q.job), c = clipNow(id); return c && !busy ? <Layer key={id} host={host} c={c} /> : null; };
const Layer = ({ host, c }: { host: RefObject<HTMLDivElement | null>; c: Clip }) => {
  const ref = useRef<HTMLDivElement>(null), pic = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), [w, setW] = useState(0), W = useStore((q) => q.project.width), p = useStore((q) => q.project), t = useTime(), { marks, seen } = useCut((q) => q), k = w / W, at = now(c), here = marks.find((m) => same(m.t, at)), a = assetOf(p, c)!;
  useEffect(() => { const f = host.current?.querySelector<HTMLElement>('.st-frame'), e = ref.current; if (!f || !e) return; const fit = () => { for (const q of ['left', 'top', 'width', 'height'] as const) e.style[q] = f.style[q]; setW(f.clientWidth); }; fit(); const o = new ResizeObserver(fit); o.observe(f); return () => o.disconnect(); }, [host]);
  useEffect(() => {
    const e = pic.current; if (!e || !seen) return; const k = Math.min(1, 360 / Math.max(a.width, a.height)); e.width = Math.round(a.width * k); e.height = Math.round(a.height * k); const x = e.getContext('2d')!, d = x.createImageData(e.width, e.height), [l, u, W, H] = seen.rect;
    for (let j = 0, i = 0; j < e.height; j++) for (let q = 0; q < e.width; q++, i++) { const X = Math.floor((((q + 0.5) / k - l) / W) * seen.w), Y = Math.floor((((j + 0.5) / k - u) / H) * seen.h); d.data[i * 4 + 3] = X >= 0 && Y >= 0 && X < seen.w && Y < seen.h && seen.cells[Y * seen.w + X] > 127 ? 0 : 165; } x.putImageData(d, 0, 0);
  }, [seen, w]);
  useEffect(() => {
    const e = ref.current; if (!e || !k) return; let from: [number, number] | null = null;
    const at = (v: { clientX: number; clientY: number }) => { const r = e.getBoundingClientRect(); return inPicture(get().project, clipNow(c.id)!, [(v.clientX - r.left) / k, (v.clientY - r.top) / k, 1, 1, 0], player.time)!; }, stop = (v: Event) => v.stopPropagation();
    const move = (v: PointerEvent) => { v.stopPropagation(); const b = box.current; if (!from || !b) return; const r = e.getBoundingClientRect(), far = Math.hypot(v.clientX - from[0], v.clientY - from[1]) > 12; Object.assign(b.style, { display: far ? 'block' : 'none', left: `${Math.min(v.clientX, from[0]) - r.left}px`, top: `${Math.min(v.clientY, from[1]) - r.top}px`, width: `${Math.abs(v.clientX - from[0])}px`, height: `${Math.abs(v.clientY - from[1])}px` }); };
    const down = (v: PointerEvent) => { v.stopPropagation(); from = v.button === 0 ? [v.clientX, v.clientY] : null; if (from) try { e.setPointerCapture(v.pointerId); } catch { /* the pointer already left */ } };
    const up = (v: PointerEvent) => {
      v.stopPropagation(); if (box.current) box.current.style.display = 'none'; const f = from; from = null; const q = clipNow(c.id); if (!f || !q || v.type === 'pointercancel') return;
      const [x, y] = at(v); if (Math.hypot(v.clientX - f[0], v.clientY - f[1]) > 12) { const o = at({ clientX: f[0], clientY: f[1] }); frame(q, o[0], o[1], x, y); } else if (x >= 0 && y >= 0 && x < a.width && y < a.height) tap(q, [x, y, s.keep]);
    };
    e.addEventListener('pointerdown', down); e.addEventListener('pointermove', move); e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up); e.addEventListener('wheel', stop);
    return () => { e.removeEventListener('pointerdown', down); e.removeEventListener('pointermove', move); e.removeEventListener('pointerup', up); e.removeEventListener('pointercancel', up); e.removeEventListener('wheel', stop); };
  }, [k, c.id, a]);
  const put1 = (q: Spot) => onCanvas(p, c, q, clamp(t, c.start, clipEnd(c) - 1e-3)), all = put1([a.width / 2, a.height / 2, a.width, a.height, 0]), two = here?.taps.filter((q) => q[2] > 1), edge = two?.length === 2 ? put1([(two[0][0] + two[1][0]) / 2, (two[0][1] + two[1][1]) / 2, two[1][0] - two[0][0], two[1][1] - two[0][1], 0]) : null;
  return (
    <div ref={ref} className="tk-layer on" role="group" aria-label="Tap the object to cut out">
      {!!k && all && seen && here && same(seen.t, at) && <canvas ref={pic} className="tk-kept" style={{ width: all[2] * k, height: all[3] * k, transform: `translate(${(all[0] - all[2] / 2) * k}px,${(all[1] - all[3] / 2) * k}px) rotate(${all[4] - (c.flipV ? 180 : 0)}deg) scale(${c.flipH ? -1 : 1},${c.flipV ? -1 : 1})` }} />}
      <div ref={box} className="tk-box" />
      {!!k && edge && <div className="tk-frame" style={{ width: edge[2] * k, height: edge[3] * k, borderRadius: 3, transform: `translate(${(edge[0] - edge[2] / 2) * k}px,${(edge[1] - edge[3] / 2) * k}px) rotate(${edge[4] - (c.flipV ? 180 : 0)}deg)` }} />}
      {!!k && here?.taps.map((q, i) => { if (q[2] > 1) return null; const z = put1([q[0], q[1], 1, 1, 0])!; return <i key={i} className={`tk-dot${q[2] ? '' : ' off'}`} style={{ transform: `translate(${z[0] * k}px,${z[1] * k}px)` }} />; })}
    </div>
  );
};
