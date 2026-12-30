// The picture while points are set for a cut-out: large, with what is kept left bright (or on a checker, black or white),
// numbered points, a loupe over the finger, and zoom with two fingers or the wheel. It lies over the whole stage and draws
// from one still of the clip, so a tap or a pinch never waits for the video engine.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type Clip, assetOf, clamp } from '../../core/model.ts';
import { Btn } from '../kit.tsx';
import { isPhone, tick } from '../phone.ts';
import { WorkFace } from '../work.tsx';
import { reopen } from '../newer.ts';
import { get, player, usePlaying, useStore, useTime } from '../store.ts';
import { byItself, cutState, hereOf, look, say, setPoints, stepPoints, timeIn, tolOf, useCut } from './cutting.ts';
import { coverOf, lineOf } from './outline.ts';
import { addTap, addTaps, alongPath, closeStep, dropTap, flipTap, frameOf, moveTap, numbered, redoPoints, setFrame, undoPoints } from './points.ts';
import { grab } from './grab.ts';
import { clipNow, useTrack } from './track.ts';
import { forgetWish } from './wear.ts';

const LOUPE = 116, FAR = 6;
/** On the stage: the points, or, while a cut-out runs and its panel is closed, how far it is. */
export const CutStage = () => { const id = useCut((q) => q.id), c = useStore(() => clipNow(id)); return c ? <Points key={c.id} c={c} /> : <Pill />; };

/** An effect on somebody waits for what is being looked for. Once the looking runs, it shows itself like any other work. */
const Pill = () => {
  const wear = useTrack((q) => q.wear), job = useTrack((q) => q.job); if (!wear || job) return null;
  return <div className="ct-pill ct-wear" role="status" onPointerDown={(e) => e.stopPropagation()}><span>{wear.say}</span><button type="button" onClick={forgetWish}>Stop</button></div>;
};

interface View { z: number; cx: number; cy: number }
const Points = ({ c }: { c: Clip }) => {
  const root = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), lens = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), rim = useRef<HTMLDivElement>(null);
  const { pts, tool, sel, seen, ground, busy, fetch, guess, still, wrong } = useCut((q) => q), t = useTime(), playing = usePlaying(), a = assetOf(get().project, c)!, [zoomed, setZoomed] = useState(false);
  const at = timeIn(c, t), here = hereOf(c), nums = numbered(here).filter((q) => !byItself(here!.taps[q.i])).map((q, i) => ({ ...q, n: i + 1 })), frame = frameOf(here), chosen = nums.find((q) => q.i === sel), fresh = !!seen && Math.abs(seen.t - at) < tolOf(c);
  const me = useRef<{ v: View; W: number; H: number; pic: HTMLCanvasElement | null; first: HTMLCanvasElement | null; cover: HTMLCanvasElement | null; line: Path2D | null; ask: () => void; dots: () => void; zoom: (k: number, x?: number, y?: number) => void } | null>(null);
  me.current ??= { v: { z: 1, cx: a.width / 2, cy: a.height / 2 }, W: 1, H: 1, pic: null, first: grab(), cover: null, line: null, ask: () => {}, dots: () => {}, zoom: () => {} };

  // The still. Only the last wanted one matters.
  useEffect(() => {
    if (playing) return; let off = false; const m = me.current!, q = Math.min(1, (player.device?.tier === 'low' ? 960 : isPhone() ? 1280 : 1600) / Math.max(a.width, a.height)), w = Math.max(2, Math.round((a.width * q) / 2) * 2), h = Math.max(2, Math.round((a.height * q) / 2) * 2);
    const go = async () => {
      if (!m.pic) await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // the bare picture has to reach the engine first
      if (off) return; const d = await player.remote.call<Uint8Array>('pixels', [player.time, w, h]).catch(() => null); if (off || !d) return;
      const e = document.createElement('canvas'); e.width = w; e.height = h; e.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(d.buffer as ArrayBuffer, d.byteOffset, w * h * 4), w, h), 0, 0); m.pic = e; m.first = null; m.ask(); if (!cutState().still) say({ still: true });
    };
    void go(); return () => { off = true; };
  }, [at, a, playing]);
  // Another picture: what is kept there, once the playhead rests.
  useEffect(() => { if (playing) return; const h = setTimeout(() => void look(), 120); return () => clearTimeout(h); }, [at, playing]);
  useEffect(() => { const m = me.current!; m.cover = fresh ? coverOf(seen, a.width, a.height, ground) : null; m.ask(); }, [seen, fresh, ground, a]);
  useEffect(() => { const m = me.current!; m.line = fresh ? lineOf(seen) : null; m.ask(); }, [seen, fresh, a]);
  useEffect(() => { me.current!.ask(); });
  useLayoutEffect(() => { me.current!.dots(); }); // a new dot is in its place from its first moment

  useEffect(() => {
    const e = root.current!, m = me.current!; let raf = 0;
    const fx = c.flipH ? -1 : 1, fy = c.flipV ? -1 : 1, k0 = () => { const p = isPhone() ? 6 : 16; return Math.max(1e-3, Math.min((m.W - 2 * p) / a.width, (m.H - 2 * p) / a.height)); };
    const toScreen = (x: number, y: number): [number, number] => { const k = k0() * m.v.z; return [m.W / 2 + (x - m.v.cx) * k * fx, m.H / 2 + (y - m.v.cy) * k * fy]; };
    const toPic = (X: number, Y: number): [number, number] => { const k = k0() * m.v.z; return [m.v.cx + ((X - m.W / 2) / k) * fx, m.v.cy + ((Y - m.H / 2) / k) * fy]; };
    const scene = (x: CanvasRenderingContext2D, W: number, H: number, k: number, cx: number, cy: number, d: number) => {
      x.setTransform(d, 0, 0, d, 0, 0); x.fillStyle = '#000000'; x.fillRect(0, 0, W, H); if (!m.pic) { const f = m.first; if (f && W === m.W) { const q = Math.min(W / f.width, H / f.height); x.drawImage(f, (W - f.width * q) / 2, (H - f.height * q) / 2, f.width * q, f.height * q); } return; }
      x.transform(k * fx, 0, 0, k * fy, W / 2 - cx * k * fx, H / 2 - cy * k * fy); x.imageSmoothingEnabled = k * a.width / m.pic.width < 6; x.imageSmoothingQuality = 'medium';
      x.drawImage(m.pic, 0, 0, a.width, a.height); if (m.cover) { x.imageSmoothingEnabled = true; x.drawImage(m.cover, 0, 0, a.width, a.height); }
      if (m.line && cutState().ground === 'dim') { x.lineCap = 'round'; x.strokeStyle = '#000a'; x.lineWidth = 3.4 / k; x.stroke(m.line); x.strokeStyle = '#fff'; x.lineWidth = 1.5 / k; x.stroke(m.line); }
    };
    const draw = () => {
      raf = 0; const v = cv.current; if (!v) return; const d = Math.min(isPhone() ? 2 : 3, devicePixelRatio || 1), w = Math.round(m.W * d), h = Math.round(m.H * d); if (v.width !== w || v.height !== h) { v.width = w; v.height = h; }
      scene(v.getContext('2d')!, m.W, m.H, k0() * m.v.z, m.v.cx, m.v.cy, d);
      if (g?.how === 'brush' && g.way.length > 1) { const x = v.getContext('2d')!; x.setTransform(d, 0, 0, d, 0, 0); x.lineCap = x.lineJoin = 'round'; x.lineWidth = 22; x.strokeStyle = cutState().tool === 'keep' ? '#266ff0a0' : '#ff5a5aa0'; x.beginPath(); g.way.forEach(([X, Y], i) => { const [q, r] = toScreen(X, Y); if (i) x.lineTo(q, r); else x.moveTo(q, r); }); x.stroke(); }
      m.dots(); if (finger) magnify(finger[0], finger[1]);
    };
    const edgeOf = (b: HTMLElement, x0: number, y0: number, x1: number, y1: number) => { Object.assign(b.style, { left: `${Math.min(x0, x1)}px`, top: `${Math.min(y0, y1)}px`, width: `${Math.abs(x1 - x0)}px`, height: `${Math.abs(y1 - y0)}px` }); };
    m.dots = () => {
      const l = hereOf(clipNow(c.id) ?? c)?.taps ?? []; for (const b of e.querySelectorAll<HTMLElement>('[data-i]')) { const q = l[+b.dataset.i!]; if (q) { const [X, Y] = toScreen(q[0], q[1]); b.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`; } }
      const f = frameOf({ t: 0, taps: l }); if (rim.current && f) { const [x0, y0] = toScreen(f[0], f[1]), [x1, y1] = toScreen(f[2], f[3]); edgeOf(rim.current, x0, y0, x1, y1); }
    }; m.dots();
    m.ask = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const hold = () => { const v = m.v, k = k0() * v.z, rx = Math.max(0, a.width / 2 - m.W / 2 / k + 24 / k), ry = Math.max(0, a.height / 2 - m.H / 2 / k + 24 / k); if (v.z <= 1.001) { v.z = 1; v.cx = a.width / 2; v.cy = a.height / 2; } else { v.cx = clamp(v.cx, a.width / 2 - rx, a.width / 2 + rx); v.cy = clamp(v.cy, a.height / 2 - ry, a.height / 2 + ry); } setZoomed(v.z > 1.001); m.ask(); };
    /** Zooms so that the place under (x, y) stays there. */
    m.zoom = (z, x = m.W / 2, y = m.H / 2) => { const p = toPic(x, y), v = m.v; v.z = clamp(z, 1, 14); const k = k0() * v.z; v.cx = p[0] - ((x - m.W / 2) / k) * fx; v.cy = p[1] - ((y - m.H / 2) / k) * fy; hold(); };

    // ---------- the loupe ----------
    let finger: [number, number] | null = null;
    const magnify = (X: number, Y: number) => {
      const l = lens.current; if (!l) return; const d = Math.min(3, devicePixelRatio || 1), n = Math.round(LOUPE * d); if (l.width !== n) l.width = l.height = n;
      const [x, y] = toPic(X, Y), g = l.getContext('2d')!; scene(g, LOUPE, LOUPE, k0() * m.v.z * 2.4, x, y, d);
      g.setTransform(d, 0, 0, d, 0, 0); g.lineWidth = 3; g.strokeStyle = '#000a'; const cross = () => { g.beginPath(); g.moveTo(LOUPE / 2 - 9, LOUPE / 2); g.lineTo(LOUPE / 2 + 9, LOUPE / 2); if (cutState().tool !== 'drop') { g.moveTo(LOUPE / 2, LOUPE / 2 - 9); g.lineTo(LOUPE / 2, LOUPE / 2 + 9); } g.stroke(); }; cross(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; cross();
      const above = Y - LOUPE - 44 > -20, side = X > m.W / 2 ? X - LOUPE - 46 : X + 46; l.style.transform = `translate(${clamp(above ? X - LOUPE / 2 : side, 4, m.W - LOUPE - 4)}px,${clamp(above ? Y - LOUPE - 44 : Y - LOUPE / 2, 4, m.H - LOUPE - 4)}px)`; l.classList.add('show');
    };
    const point = (p: [number, number] | null) => { finger = p; if (p) m.ask(); else lens.current?.classList.remove('show'); };

    // ---------- fingers, pen and mouse ----------
    const on = new Map<number, [number, number]>(); let drags = 0;
    let g: { how: 'tap' | 'frame' | 'move' | 'pan' | 'brush'; way: [number, number][]; x: number; y: number; i: number; far: boolean; name: string; touch: boolean } | null = null, pinch: { d: number; z: number; x: number; y: number } | null = null;
    const place = (v: PointerEvent | WheelEvent): [number, number] => { const r = e.getBoundingClientRect(); return [v.clientX - r.left, v.clientY - r.top]; };
    const now = () => clipNow(c.id), inside = ([x, y]: [number, number]) => x >= 0 && y >= 0 && x < a.width && y < a.height;
    const down = (v: PointerEvent) => {
      if ((v.target as Element).closest('.ct-bar, .ct-zoom')) { v.stopPropagation(); return; }
      v.stopPropagation(); const q = now(), p = place(v), touch = v.pointerType !== 'mouse'; if (!q || on.size > 1) return; (document.activeElement as HTMLElement | null)?.blur?.();
      try { e.setPointerCapture(v.pointerId); } catch { /* the pointer already left */ } on.set(v.pointerId, p);
      if (on.size === 2) { if (g?.how === 'move' && g.far) say({ pts: closeStep(cutState().pts) }); g = null; point(null); if (box.current) box.current.style.display = 'none'; const [A, B] = [...on.values()]; pinch = { d: Math.max(20, Math.hypot(A[0] - B[0], A[1] - B[1])), z: m.v.z, x: (A[0] + B[0]) / 2, y: (A[1] + B[1]) / 2 }; return; }
      if (v.button === 1 || v.button === 2) { g = { how: 'pan', way: [], x: p[0], y: p[1], i: -1, far: false, name: '', touch }; return; } if (v.button) return;
      const reach = touch ? 17 : 12, hit = numbered(hereOf(q)).map((n) => ({ i: n.i, d: Math.hypot(...((s) => [s[0] - p[0], s[1] - p[1]])(toScreen(n.x, n.y))) })).filter((n) => n.d < reach).sort((x, y) => x.d - y.d)[0];
      g = { how: hit ? 'move' : cutState().tool === 'frame' ? 'frame' : cutState().brush ? 'brush' : 'tap', way: [toPic(...p)], x: p[0], y: p[1], i: hit?.i ?? -1, far: false, name: `drag${++drags}`, touch }; if (touch && g.how !== 'brush') point(p);
    };
    const move = (v: PointerEvent) => {
      const p = place(v); if (!on.has(v.pointerId)) return; v.stopPropagation(); const was = on.get(v.pointerId)!; on.set(v.pointerId, p);
      if (pinch) { if (on.size < 2) return; const [A, B] = [...on.values()], x = (A[0] + B[0]) / 2, y = (A[1] + B[1]) / 2, k = k0() * m.v.z; m.v.cx -= ((x - pinch.x) / k) * fx; m.v.cy -= ((y - pinch.y) / k) * fy; pinch.x = x; pinch.y = y; m.zoom((pinch.z * Math.hypot(A[0] - B[0], A[1] - B[1])) / pinch.d, x, y); return; }
      if (!g) return; const q = now(); if (g.how === 'pan') { const k = k0() * m.v.z; m.v.cx -= ((p[0] - was[0]) / k) * fx; m.v.cy -= ((p[1] - was[1]) / k) * fy; hold(); return; }
      if (g.how === 'brush') { g.way.push(toPic(...p)); if (Math.hypot(p[0] - g.x, p[1] - g.y) > FAR) g.far = true; m.ask(); return; }
      if (g.touch) point(p); if (!g.far && Math.hypot(p[0] - g.x, p[1] - g.y) > FAR) g.far = true; if (!g.far) return;
      if (g.how === 'frame' && box.current) { box.current.style.display = 'block'; edgeOf(box.current, g.x, g.y, p[0], p[1]); }
      if (g.how === 'move' && q) { const [x, y] = toPic(...p); say({ pts: moveTap(cutState().pts, timeIn(q), g.i, clamp(x, 0, a.width - 1), clamp(y, 0, a.height - 1), g.name, tolOf(q)), sel: g.i }); m.ask(); }
    };
    const up = (v: PointerEvent) => {
      if (!on.delete(v.pointerId)) return; v.stopPropagation(); if (pinch) { if (!on.size) pinch = null; return; }
      const o = g, q = now(), p = place(v); g = null; point(null); if (box.current) box.current.style.display = 'none'; if (!o || !q || o.how === 'pan') return; const s = cutState(), t = timeIn(q), tol = tolOf(q);
      if (o.how === 'move') { if (o.far) { setPoints(closeStep(s.pts), { sel: o.i }); tick(); } else say({ sel: s.sel === o.i ? null : o.i }); return; } if (v.type === 'pointercancel') return;
      const z = toPic(...p); if (o.how === 'frame') { if (o.far) { const f = toPic(o.x, o.y), X = (n: number) => clamp(n, 0, a.width), Y = (n: number) => clamp(n, 0, a.height); if (Math.abs(f[0] - z[0]) > 3 && Math.abs(f[1] - z[1]) > 3) { tick(); setPoints(setFrame(s.pts, t, [X(f[0]), Y(f[1]), X(z[0]), Y(z[1])], tol), { sel: null }); } } return; }
      if (o.how === 'brush' && o.far) { const l = alongPath(o.way, Math.max(a.width, a.height) * 0.05).filter(inside).map(([x, y]): [number, number] => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]); m.ask(); if (l.length) { tick(); setPoints(addTaps(s.pts, t, l, s.tool === 'keep', tol), { sel: null }); } return; }
      if (inside(z)) { tick(); setPoints(addTap(s.pts, t, Math.round(z[0] * 10) / 10, Math.round(z[1] * 10) / 10, s.tool === 'keep', tol), { sel: null }); }
    };
    const wheel = (v: WheelEvent) => { v.stopPropagation(); v.preventDefault(); const p = place(v); if (v.shiftKey || (Math.abs(v.deltaX) > Math.abs(v.deltaY) && !v.ctrlKey)) { const k = k0() * m.v.z; m.v.cx += ((v.deltaX || v.deltaY) / k) * fx; hold(); return; } m.zoom(m.v.z * Math.exp(-clamp(v.deltaY, -60, 60) * (v.ctrlKey ? 0.012 : 0.004)), p[0], p[1]); };
    const none = (v: Event) => v.preventDefault();
    e.addEventListener('pointerdown', down); e.addEventListener('pointermove', move); e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up); e.addEventListener('wheel', wheel, { passive: false }); e.addEventListener('contextmenu', none); e.addEventListener('dblclick', none);
    const fit = () => { m.W = e.clientWidth; m.H = e.clientHeight; hold(); }; fit(); const o = new ResizeObserver(fit); o.observe(e);
    // Undo, redo and delete mean the points while they are being set.
    const key = (v: KeyboardEvent) => {
      const q = now(), el = v.target as HTMLElement; if (!q || player.playing || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && (el as HTMLInputElement).type !== 'range' || el.isContentEditable) return; const s = cutState(), k = v.key.toLowerCase(), cmd = v.ctrlKey || v.metaKey; let did = true;
      const mark = hereOf(q), p = s.sel !== null ? mark?.taps[s.sel] : null, step = (v.shiftKey ? 10 : 1) * Math.max(1, Math.max(a.width, a.height) / 640), to: Record<string, [number, number]> = { arrowleft: [-step * fx, 0], arrowright: [step * fx, 0], arrowup: [0, -step * fy], arrowdown: [0, step * fy] };
      if (cmd && (k === 'z' || k === 'y')) stepPoints(q, (k === 'y' || v.shiftKey ? redoPoints : undoPoints)(s.pts));
      else if (!cmd && p && (k === 'delete' || k === 'backspace')) setPoints(dropTap(s.pts, mark!.t, s.sel!, tolOf(q)), { sel: null });
      else if (!cmd && p && to[k] && el.getAttribute('role') !== 'slider') setPoints(moveTap(s.pts, mark!.t, s.sel!, clamp(p[0] + to[k][0], 0, a.width - 1), clamp(p[1] + to[k][1], 0, a.height - 1), `keys${s.sel}`, tolOf(q)));
      else if (k === 'delete' || k === 'backspace') did = true; else if (k === 'escape' && s.sel !== null) say({ sel: null }); else did = false;
      if (did) { v.preventDefault(); v.stopPropagation(); }
    };
    addEventListener('keydown', key, true);
    return () => { cancelAnimationFrame(raf); o.disconnect(); removeEventListener('keydown', key, true); m.ask = () => {}; };
  }, [c.id, a, c.flipH, c.flipV]);

  const opening = !pts.marks.length && !pts.past.length && !seen && guess !== 'none'; // the first moments, before anything is kept
  const hint = wrong ? '' : guess === 'found' && !pts.past.length && seen ? 'This is kept. Not right? Tap with Keep or Remove.' : !pts.marks.length ? (c.matte ? 'Tap with Keep or Remove to correct this picture.' : 'Tap what you want to keep.') : here && fresh && seen.share < 0.0005 ? 'Nothing was found there. Draw a frame around it.' : !here && !c.matte ? 'Points on this picture correct what is followed up to here.' : '';
  const low = chosen && me.current.H > 0 ? (() => { const m = me.current!, k = Math.min(m.W / a.width, m.H / a.height) * m.v.z; return ((chosen.y - m.v.cy) * k * (c.flipV ? -1 : 1)) > m.H * 0.18; })() : false;
  return (
    <div ref={root} hidden={playing} className="ct-stage" role="group" aria-label={tool === 'drop' ? 'Tap what should go' : tool === 'frame' ? 'Draw a frame around what you want to keep' : 'Tap what you want to keep'}>
      <canvas ref={cv} aria-hidden="true" />
      {frame && <div ref={rim} className="ct-rim" />}<div ref={box} className="ct-box" />
      {nums.map((q) => <button type="button" key={q.i} data-i={q.i} className={`ct-dot${q.keep ? '' : ' off'}${q.i === sel ? ' on' : ''}`} aria-pressed={q.i === sel} aria-label={`Point ${q.n}, ${q.keep ? 'keep' : 'remove'}`} onClick={() => say({ sel: q.i === cutState().sel ? null : q.i })}><b>{q.n}</b></button>)}
      <canvas ref={lens} className="ct-lens" aria-hidden="true" />
      {hint && still && !busy && !chosen && <span className="ct-say">{hint}</span>}
      {wrong && !busy && <div className="ct-bar" role="alert">{wrong === 'old' ? <><span>Epic Cut was updated while it was open.</span><Btn icon="redo" onClick={reopen}>Open again</Btn></> : <><span>The outline could not be worked out.</span><Btn icon="redo" onClick={() => void look()}>Try again</Btn></>}</div>}
      {(busy || !still || fetch !== null) && (opening ? <div className="ct-busy big"><WorkFace say="Analyzing the video" at={null} live={() => { const q = cutState(); return q.guess === 'looking' ? 0.62 : q.fetch !== null ? q.fetch * 0.6 : 0.02; }} /></div> : <span className="ct-busy">Looking…</span>)}
      {chosen && <div className={`ct-bar${low ? ' up' : ''}`} role="toolbar" aria-label={`Point ${chosen.n}`}><Btn icon={chosen.keep ? 'minus' : 'plus'} onClick={() => setPoints(flipTap(pts, here!.t, chosen.i))}>{chosen.keep ? 'Make it Remove' : 'Make it Keep'}</Btn><Btn icon="trash" title={`Delete point ${chosen.n}`} onClick={() => setPoints(dropTap(pts, here!.t, chosen.i), { sel: null })} /></div>}
      {!chosen && !wrong && tool === 'frame' && frame && <div className="ct-bar" role="toolbar" aria-label="Frame"><Btn icon="trash" onClick={() => setPoints(setFrame(pts, here!.t, null))}>Delete the frame</Btn></div>}
      <div className="ct-zoom">{!isPhone() && <><Btn icon="zoomOut" title="Smaller" disabled={!zoomed} onClick={() => me.current!.zoom(me.current!.v.z / 1.5)} /><Btn icon="zoomIn" title="Larger" onClick={() => me.current!.zoom(me.current!.v.z * 1.5)} /></>}{zoomed && <Btn icon="fit" title="Whole picture" onClick={() => me.current!.zoom(1)} />}</div>
    </div>
  );
};
