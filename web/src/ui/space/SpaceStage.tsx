// What lies over the picture in the 3D text window: the points of the scan, the surface that the marked ones give, the loop of a finger, and the
// frame around the chosen thing with its handles. All of it on one canvas. The things themselves are drawn by the engine like every layer.
import { useEffect, useRef } from 'react';
import { type Clip, type Project, assetOf, clamp, clipEnd, findClip } from '../../core/model.ts';
import { type M3, mapM, sheetOf, undoM } from '../../core/space.ts';
import { isSurface, sizeOf } from '../../core/surface.ts';
import { pose } from '../../core/geometry.ts';
import { get, hold, player, select, settle, subscribe } from '../store.ts';
import { type Box, flatBox } from '../stage/shape.ts';
import { tick } from '../phone.ts';
import { type Dot, dotsAt, inLoop, sheetFor, thin } from './marks.ts';
import { along, farOf, gridLines, keepHome, lookAt, putFar, shownAt } from './place.ts';
import { change, changeSheet, footNow, holdAgain, markPoints, sceneFor, spaceState, tapPlace, tapPoint, things, useSpace } from './space.ts';

const NEAR = 24, FAR = 5; // reach of a handle; how far a finger must go to be a drag
type P2 = [number, number];
/** The corners pushed outwards, so that the handles do not cover what is small, and so far apart that a finger can tell them from each other, however flat the thing lies. */
const spread = (l: P2[], by = 9, least = 17): P2[] => {
  const at = (k: 0 | 1, ...i: number[]) => i.reduce((a, q) => a + l[q][k], 0) / i.length, X = at(0, 0, 1, 2, 3), Y = at(1, 0, 1, 2, 3), a: P2 = [at(0, 1, 2) - X, at(1, 1, 2) - Y], b: P2 = [at(0, 2, 3) - X, at(1, 2, 3) - Y], A = Math.hypot(...a), B = Math.hypot(...b);
  const u: P2 = A > 1e-3 ? [a[0] / A, a[1] / A] : [1, 0], cross = u[0] * b[1] - u[1] * b[0], turned = B > 1e-3 && Math.abs(cross) > 0.35 * B, v: P2 = turned ? [b[0] / B, b[1] / B] : cross < 0 ? [u[1], -u[0]] : [-u[1], u[0]], da = Math.max(by * 0.7, least - A), db = Math.max(by * 0.7, least - (turned ? B : Math.abs(cross)));
  return l.map(([x, y], i) => { const s = i === 1 || i === 2 ? da : -da, t = i > 1 ? db : -db; return [x + u[0] * s + v[0] * t, y + u[1] * s + v[1] * t]; });
};
/** The box of a thing on its own sheet, in points of the project. */
const boxOn = (p: Project, c: Clip, t: number): Box | null => { if (!isSurface(c)) return flatBox(p, c, t); const [w, h] = sizeOf(p, c), q = pose(c, t); return { cx: q.cx * p.width, cy: q.cy * p.height, w: w * p.width, h: h * p.width, rot: q.rot }; };
/** Where a thing lies on the canvas now, with its four corners (0..1), clockwise from its upper left. */
export const seat = (c: Clip): { m: M3; at: P2[]; mid: P2; box: Box } | null => {
  const p = get().project, t = player.time, foot = footNow(p, t), f = sceneFor(foot); if (!foot || !f || !c.space || foot.scene !== c.space.scene || t < c.start || t > clipEnd(c)) return null;
  const at = shownAt(foot, assetOf(p, foot)?.fps || 30, t), q0 = pose(c, t), m = sheetOf(p, f, c.space, foot, t, at, [q0.cx, q0.cy]), b = m && boxOn(p, c, t); if (!m || !b) return null;
  const a = (b.rot * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a), out = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => mapM(m, (b.cx + (i * b.w * co - j * b.h * si) / 2) / p.width, (b.cy + (i * b.w * si + j * b.h * co) / 2) / p.height)); if (out.some((q) => q[2] <= 0)) return null;
  const mid = mapM(m, b.cx / p.width, b.cy / p.height); return { m, at: out.map((q) => [q[0], q[1]]), mid: [mid[0], mid[1]], box: b };
};
const within = (l: P2[], x: number, y: number) => { let on = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > y !== l[j][1] > y && x < ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) on = !on; return on; };
const rankOf = (d: Dot) => (d.sure > 0.55 ? 0 : d.sure > 0.25 ? 1 : 2), INKS = ['#6fd3ff', '#a7b8ff', '#f0c062'], SIZES = [2.9, 2.5, 2.1]; // sure, fairly sure, not so sure

/** A dot with its dark rim, painted once for each size of the screen: a hundred little pictures are far cheaper to put down than as many circles. */
const stamps = new Map<string, HTMLCanvasElement>();
const stamp = (rank: number, n: number) => { const k = `${rank} ${n}`, had = stamps.get(k); if (had) return had; const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = c.height = n; x.scale(n / 9, n / 9); x.fillStyle = '#000000a8'; x.beginPath(); x.arc(4.5, 4.5, 3.9, 0, 7); x.fill(); x.fillStyle = INKS[rank]; x.beginPath(); x.arc(4.5, 4.5, SIZES[rank], 0, 7); x.fill(); stamps.set(k, c); return c; };

export const SpaceStage = () => {
  const root = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), n = useSpace((q) => q.n);
  useEffect(() => {
    const e = root.current!, v = cv.current!, x = v.getContext('2d')!; let raf = 0;
    /** The picture's place on this layer, in points of the page. */
    const frame = () => { const f = e.parentElement!.querySelector('.st-frame')!.getBoundingClientRect(), r = e.getBoundingClientRect(); return { x: f.left - r.left, y: f.top - r.top, w: f.width, h: f.height, W: r.width, H: r.height }; };
    const chosen = () => { const c = findClip(get().project, get().sel.at(-1))?.clip; return c?.space ? c : null; };
    let shown: Dot[] = [], was = new Set<number>(), said = '', picture = '', f = frame(), stale = true; const NOBODY = new Set<number>();
    /** The points that show at a moment, and which shot and picture they are of. */
    const look = (t: number, F: ReturnType<typeof frame>) => {
      const p = get().project, foot = footNow(p, t), file = sceneFor(foot), s = spaceState(); if (!foot || !file || s.job) return null;
      const all = dotsAt(p, file, foot, t, new Set(s.marks)); if (!all) return { p, foot, file, shot: -1, i: 0, dots: [] as Dot[], every: [] as Dot[], keep: NOBODY }; const keep = all.shot === s.shot ? new Set(s.marks) : NOBODY, dots = thin(all.dots, F.w, F.h, F.w < 340 ? 15 : 17, was, keep); was = new Set(dots.map((d) => d.k)); return { p, foot, file, shot: all.shot, i: all.i, dots, every: all.dots, keep };
    };
    const draw = () => {
      raf = 0; if (stale) { f = frame(); stale = false; } const live = player.playing, t = live ? player.now() : player.time, c = chosen(), s = spaceState(), o = live && c ? null : look(t, f); if (live) raf = requestAnimationFrame(draw);
      const key = live ? `${o ? `${o.foot.id} ${o.shot} ${o.i}` : '-'}` : ''; if (live && key === picture) return; picture = key; // nothing new while this picture stands
      // Only over the picture itself, and coarser while it plays: a weak phone has the video to draw at the same time.
      const d = Math.min(live ? 1.5 : 3, devicePixelRatio || 1), w = Math.round(f.w * d), h = Math.round(f.h * d); if (v.width !== w || v.height !== h) { v.width = w; v.height = h; } x.setTransform(d, 0, 0, d, -f.x * d, -f.y * d); x.clearRect(f.x, f.y, f.w, f.h); shown = o?.dots ?? []; const tell = `${shown.length}`; if (tell !== said) e.dataset.points = said = tell; if (!o) return;
      const { p, foot, file } = o, to = ([a, b]: ArrayLike<number> & Iterable<number>): P2 => [f.x + a * f.w, f.y + b * f.h];
      const path = (l: P2[]) => { x.beginPath(); l.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q))); x.closePath(); };
      const lines = (m: M3, all: P2[][]) => {
        for (const [wide, ink] of [[2.6, '#0006'], [1.1, '#ffffffd0']] as const) { x.lineWidth = wide; x.strokeStyle = ink; x.beginPath(); for (const l of all) { let on = false; for (const g of l) { const q = mapM(m, ...g); if (q[2] <= 1e-6 || Math.abs(q[0]) > 9 || Math.abs(q[1]) > 9) { on = false; continue; } const z = to(q); if (on) x.lineTo(...z); else x.moveTo(...z); on = true; } } x.stroke(); }
      };
      const chose = c && !live ? seat(c) : null;
      if (c && chose) {
        const b = chose.box, l = spread(chose.at.map(to)); if (busy && !isSurface(c) && !c.space!.on && c.space!.stand !== 'free') { x.globalAlpha = 0.7; lines(chose.m, gridLines(b.cx / p.width, b.cy / p.height, p.width / p.height)); x.globalAlpha = 1; }
        path(l); x.lineWidth = 4; x.strokeStyle = '#0007'; x.stroke(); x.lineWidth = 2; x.strokeStyle = '#266ff0'; x.stroke();
        for (const q of l) { x.beginPath(); x.arc(q[0], q[1], 7, 0, 7); x.fillStyle = '#fff'; x.shadowColor = '#000a'; x.shadowBlur = 5; x.fill(); x.shadowBlur = 0; }
      } else if (!c || live) {
        const q = s.target, on = q && q.shot === o.shot, m = on ? sheetOf(p, file, sheetFor(file, q, foot.scene!), foot, t, shownAt(foot, assetOf(p, foot)?.fps || 30, t)) : null;
        if (q && m) { // the surface that the marks give: a flat piece with a grid, as large as it would be made
          const wide = p.width / p.height, W = q.w / 2, H = (q.h / 2) * wide, edge = ([[-W, -H], [W, -H], [W, H], [-W, H]] as P2[]).map(([a, b]) => mapM(m, 0.5 + a, 0.5 + b)), ink = q.flat ? '#2b7bff' : '#f0c062';
          if (edge.every((z) => z[2] > 0)) { path(edge.map(to)); x.fillStyle = `${ink}4d`; x.fill(); x.lineWidth = 2; x.strokeStyle = ink; x.stroke(); }
          const nx = 4, ny = Math.max(2, Math.min(6, Math.round((nx * q.h) / q.w))), row = (a: P2, b: P2): P2[] => Array.from({ length: 9 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / 8, a[1] + ((b[1] - a[1]) * k) / 8]), all: P2[][] = []; for (let k = 1; k < nx; k++) { const X = 0.5 - W + (2 * W * k) / nx; all.push(row([X, 0.5 - H], [X, 0.5 + H])); } for (let k = 1; k < ny; k++) { const Y = 0.5 - H + (2 * H * k) / ny; all.push(row([0.5 - W, Y], [0.5 + W, Y])); }
          x.globalAlpha = 0.55; lines(m, all); x.globalAlpha = 1;
          if (s.spot) { const z = to(mapM(m, 0.5, 0.5)); x.beginPath(); x.arc(z[0], z[1], 8, 0, 7); x.lineWidth = 5; x.strokeStyle = '#000a'; x.stroke(); x.lineWidth = 2.5; x.strokeStyle = '#fff'; x.stroke(); }
        }
        const small = f.w < 340 ? 0.9 : 1, dot = (l: Dot[], r: number) => { x.beginPath(); for (const z of l) { const [X, Y] = to([z.x, z.y]); x.moveTo(X + r, Y); x.arc(X, Y, r, 0, 7); } }, free = shown.filter((z) => !o.keep.has(z.k)), taken = shown.filter((z) => o.keep.has(z.k));
        for (const z of free) { const [X, Y] = to([z.x, z.y]), r = 4.5 * small; x.drawImage(stamp(rankOf(z), Math.round(9 * small * d)), X - r, Y - r, 2 * r, 2 * r); }
        const off = taken.filter((z) => s.target?.off.has(z.k)), good = taken.filter((z) => !s.target?.off.has(z.k)); x.fillStyle = '#000b'; dot(taken, 7); x.fill(); x.fillStyle = '#fff'; dot(good, 5.6); x.fill(); x.fillStyle = '#266ff0'; dot(good, 3.2); x.fill(); x.fillStyle = '#ff6b6b'; dot(off, 5.2); x.fill();
        if (g?.how === 'loop' && g.way.length > 1) { path(g.way); x.fillStyle = '#266ff02e'; x.fill(); x.setLineDash([7, 5]); x.lineWidth = 4; x.strokeStyle = '#0008'; x.stroke(); x.lineWidth = 2; x.strokeStyle = '#fff'; x.stroke(); x.setLineDash([]); }
      }
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(draw); }, measure = () => { stale = true; const q = frame(); Object.assign(v.style, { left: `${q.x}px`, top: `${q.y}px`, width: `${q.w}px`, height: `${q.h}px` }); picture = ''; wake(); };

    // ---------- fingers and mouse ----------
    const on = new Map<number, P2>(); let busy = false;
    interface Grip { how: 'move' | 'size' | 'tap' | 'loop'; id: string; x: number; y: number; dx: number; dy: number; far: boolean; s: number; r: number; size: number; d0: number; mid: P2; way: P2[]; add: boolean; hit?: string }
    let g: Grip | null = null, two: { id: string; d: number; a: number; s: number; r: number; size: number } | null = null;
    const place = (q: PointerEvent | WheelEvent): P2 => { const r = e.getBoundingClientRect(); return [q.clientX - r.left, q.clientY - r.top]; };
    const canvas = (q: P2): P2 => [(q[0] - f.x) / f.w, (q[1] - f.y) / f.h];
    /** Larger or smaller: a surface with all that lies on it, anything else by itself. */
    const grow = (c: Clip, o: { s: number; size: number }, k: number, key: string, turn?: number) => { if (isSurface(c)) changeSheet(c.id, (s) => { s.size = o.size * clamp(k, 0.05, 20); if (turn !== undefined) s.spin = turn; }, key); else change(c.id, (_, q) => { q.scale = clamp(o.s * k, 0.03, 6); if (turn !== undefined) q.rotation = turn; }, key); };
    const down = (q: PointerEvent) => {
      if (spaceState().job || !sceneFor(footNow())) return; q.stopPropagation(); if (player.playing) player.pause(); const p = place(q); if (on.size > 1 || q.button) return; (document.activeElement as HTMLElement | null)?.blur?.(); f = frame();
      try { e.setPointerCapture(q.pointerId); } catch { /* already gone */ } on.set(q.pointerId, p); const c = chosen();
      if (on.size === 2) { if (c) { const [A, B] = [...on.values()]; if (!g || g.how === 'tap' || g.how === 'loop') hold(); two = { id: c.id, d: Math.max(20, Math.hypot(A[0] - B[0], A[1] - B[1])), a: Math.atan2(B[1] - A[1], B[0] - A[0]), s: c.scale, r: isSurface(c) ? c.space!.spin ?? 0 : c.rotation, size: c.space!.size }; busy = true; } g = null; wake(); return; }
      const px = (z: P2): P2 => [f.x + z[0] * f.w, f.y + z[1] * f.h], s = c && seat(c), base: Grip = { how: 'tap', id: c?.id ?? '', x: p[0], y: p[1], dx: 0, dy: 0, far: false, s: c?.scale ?? 1, r: c?.rotation ?? 0, size: c?.space?.size ?? 1, d0: 1, mid: [0, 0], way: [p], add: q.pointerType !== 'mouse' || q.shiftKey };
      if (q.shiftKey) { g = base; return; } // with Shift the points are meant, whatever lies over them
      if (c && s) { const mid = px(s.mid); if (spread(s.at.map(px)).some(([X, Y]) => Math.hypot(X - p[0], Y - p[1]) < NEAR) && Math.hypot(mid[0] - p[0], mid[1] - p[1]) > 12) { g = { ...base, how: 'size', mid, d0: Math.max(8, Math.hypot(p[0] - mid[0], p[1] - mid[1])) }; return; } }
      const [a, b] = canvas(p), all = things(get().project, footNow()).reverse(), top = all.find((z) => { const y = seat(z); return y && within(y.at, a, b); }), hit = c && s && within(s.at, a, b) ? c : top; // what is chosen is moved, whatever lies on it
      if (hit && !c) { g = { ...base, hit: hit.id }; return; } // nothing is chosen: a tap chooses it, a drag still draws a loop around points
      if (hit) { const mid = px(seat(hit)!.mid); if (hit.id !== c?.id) select(hit.id); g = { ...base, how: 'move', id: hit.id, hit: top && top.id !== hit.id ? top.id : undefined, dx: mid[0] - p[0], dy: mid[1] - p[1] }; } else g = base;
    };
    const move = (q: PointerEvent) => {
      if (!on.has(q.pointerId)) return; q.stopPropagation(); const p = place(q); on.set(q.pointerId, p);
      if (two) { if (on.size < 2) return; const [A, B] = [...on.values()], o = two, c = findClip(get().project, o.id)?.clip, k = Math.hypot(A[0] - B[0], A[1] - B[1]) / o.d; if (!c) return; let a = o.r + ((Math.atan2(B[1] - A[1], B[0] - A[0]) - o.a) * 180) / Math.PI; a = Math.round((((a + 540) % 360) - 180) * 10) / 10; grow(c, o, k, 'space-two', a); return; }
      if (!g) return; if (!g.far && Math.hypot(p[0] - g.x, p[1] - g.y) > FAR) { g.far = true; if (g.how === 'tap') { g.how = 'loop'; if (g.id) select(null); } else { hold(); busy = true; } } if (!g.far) return; const o = g, c = findClip(get().project, o.id)?.clip;
      if (o.how === 'loop') { const l = o.way.at(-1)!; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 3) o.way.push(p); wake(); return; } if (!c?.space) return;
      if (o.how === 'size') grow(c, o, Math.hypot(p[0] - o.mid[0], p[1] - o.mid[1]) / o.d0, 'space-size');
      else {
        const pr = get().project, foot = footNow(pr), file = sceneFor(foot), [a, b] = canvas([p[0] + o.dx, p[1] + o.dy]); if (!foot || !file) return;
        if (c.space.on && !isSurface(c)) { const { tip: _, ...level } = c.space, y = sheetOf(pr, file, level, foot, player.time, shownAt(foot, assetOf(pr, foot)?.fps || 30, player.time)), back = y && undoM(y), z = back && mapM(back, a, b); if (z && Math.abs(z[0]) < 4 && Math.abs(z[1]) < 4) change(c.id, (_, w) => { w.x = z[0] - 0.5; w.y = z[1] - 0.5; }, 'space-move'); return; }
        const l = lookAt(pr, file, foot, player.time, a, b); if (l && l.shot === c.space.shot) { const at = along(file, c.space, l); if (at) changeSheet(c.id, (w) => { keepHome(w); w.at = at; delete w.hold; delete w.grow; }, 'space-move'); }
      }
    };
    const up = (q: PointerEvent) => {
      if (!on.delete(q.pointerId)) return; q.stopPropagation(); if (two) { if (!on.size) { two = null; busy = false; settle(); wake(); } return; } const o = g; g = null; if (busy) { busy = false; settle(); if (o?.how === 'move') holdAgain(o.id); } wake();
      if (o?.how === 'move' && !o.far && o.hit && q.type !== 'pointercancel') { select(o.hit); return; } // a tap goes on to what lies on it
      if (!o || q.type === 'pointercancel' || (o.how !== 'tap' && o.how !== 'loop')) return; const s = look(player.time, f); if (!s || s.shot < 0) return;
      if (o.how === 'loop') { const ks = inLoop(s.every, o.way.map(canvas)); /* also those that only had no room on a small screen */ if (ks.length) { tick(); markPoints(s.shot, s.i, ks, o.add); } return; }
      const [a, b] = canvas([o.x, o.y]); if (a < 0 || b < 0 || a > 1 || b > 1) return; tick(); if (o.hit) { select(o.hit); return; } if (o.id) { select(null); return; } let best: Dot | null = null, far = q.pointerType === 'mouse' ? 13 : 24; for (const d of s.dots) { const y = Math.hypot((d.x - a) * f.w, (d.y - b) * f.h); if (y < far) { far = y; best = d; } }
      if (best) tapPoint(s.shot, s.i, best.k); else { const l = lookAt(s.p, s.file, s.foot, player.time, a, b); if (l) tapPlace(l); }
    };
    const wheel = (q: WheelEvent) => { const c = chosen(); q.preventDefault(); q.stopPropagation(); if (!c) return; const p = get().project, foot = footNow(p), file = sceneFor(foot), l = foot && file && lookAt(p, file, foot, player.time, 0.5, 0.5); if (!l || !file || l.shot !== c.space!.shot) return; const d = clamp(-q.deltaY, -60, 60) * 0.004; if (q.ctrlKey || q.shiftKey || (c.space!.on && !isSurface(c)) || file.shots[l.shot].kind !== 'moves') grow(c, { s: c.scale, size: c.space!.size }, Math.exp(d), 'space-wheel'); else changeSheet(c.id, (s) => { keepHome(s); s.at = putFar(file, s, l, clamp(farOf(file, s, l) - d, -4, 4)); delete s.hold; delete s.grow; }, 'space-wheel'); };
    const ends = new AbortController(), o1 = { signal: ends.signal }; e.addEventListener('pointerdown', down, o1); e.addEventListener('pointermove', move, o1); e.addEventListener('pointerup', up, o1); e.addEventListener('pointercancel', up, o1); e.addEventListener('wheel', wheel, { ...o1, passive: false });
    const fresh = () => { picture = ''; wake(); }, offs = [subscribe(fresh), player.subscribe(fresh)], o = new ResizeObserver(measure); o.observe(e); const fr = e.parentElement!.querySelector('.st-frame'); if (fr) o.observe(fr); measure(); const late = window.setTimeout(measure, 200);
    return () => { ends.abort(); cancelAnimationFrame(raf); clearTimeout(late); for (const f of offs) f(); o.disconnect(); };
  }, [n]);
  return <div ref={root} className="sp-stage" role="group" aria-label="Tap points in the picture, or draw a loop around them"><canvas ref={cv} aria-hidden="true" /></div>;
};
