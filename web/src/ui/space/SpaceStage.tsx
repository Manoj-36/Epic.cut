// What lies over the picture in the 3D window: the grid on the surface, the frame around the chosen thing with its handles, and the
// fingers. The things themselves are drawn by the engine like every layer.
import { useEffect, useRef } from 'react';
import { type Clip, assetOf, clamp, clipEnd, findClip } from '../../core/model.ts';
import { type M3, mapM, sheetOf } from '../../core/space.ts';
import { get, hold, player, select, settle, subscribe } from '../store.ts';
import { flatBox } from '../stage/shape.ts';
import { tick } from '../phone.ts';
import { along, farOf, found, gridLines, holdsAt, kindOf, lookAt, pictureAt, putFar, shownAt, standing } from './place.ts';
import { change, footNow, say, sceneFor, spaceState, things, useSpace } from './space.ts';

const NEAR = 24, FAR = 5; // reach of a handle; how far a finger must go to be a drag
type P2 = [number, number];
/** Where a thing lies on the canvas now, with its four corners (0..1), clockwise from its upper left. */
export const seat = (c: Clip): { m: M3; at: P2[]; mid: P2 } | null => {
  const p = get().project, t = player.time, foot = footNow(p, t), f = sceneFor(foot); if (!foot || !f || !c.space || foot.scene !== c.space.scene || t < c.start || t > clipEnd(c)) return null;
  const at = shownAt(foot, assetOf(p, foot)?.fps || 30, t), m = sheetOf(p, f, c.space, foot, t, at), b = m && flatBox(p, c, t); if (!m || !b) return null;
  const a = (b.rot * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a), out = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => mapM(m, (b.cx + (i * b.w * co - j * b.h * si) / 2) / p.width, (b.cy + (i * b.w * si + j * b.h * co) / 2) / p.height)); if (out.some((q) => q[2] <= 0)) return null;
  const mid = mapM(m, b.cx / p.width, b.cy / p.height); return { m, at: out.map((q) => [q[0], q[1]]), mid: [mid[0], mid[1]] };
};
const within = (l: P2[], x: number, y: number) => { let on = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > y !== l[j][1] > y && x < ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) on = !on; return on; };

export const SpaceStage = () => {
  const root = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), n = useSpace((q) => q.n);
  useEffect(() => {
    const e = root.current!, v = cv.current!, x = v.getContext('2d')!; let raf = 0;
    /** The picture's place on this layer, in points of the page. */
    const frame = () => { const f = e.parentElement!.querySelector('.st-frame')!.getBoundingClientRect(), r = e.getBoundingClientRect(); return { x: f.left - r.left, y: f.top - r.top, w: f.width, h: f.height, W: r.width, H: r.height }; };
    const chosen = () => { const c = findClip(get().project, get().sel.at(-1))?.clip; return c?.space ? c : null; };
    const draw = () => {
      raf = 0; const f = frame(), d = Math.min(3, devicePixelRatio || 1), w = Math.round(f.W * d), h = Math.round(f.H * d); if (v.width !== w || v.height !== h) { v.width = w; v.height = h; } x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, f.W, f.H); if (player.playing) return;
      const p = get().project, foot = footNow(p), file = sceneFor(foot); if (!foot || !file || spaceState().job) return; x.save(); x.beginPath(); x.rect(f.x, f.y, f.w, f.h); x.clip();
      const to = ([a, b]: ArrayLike<number> & Iterable<number>): P2 => [f.x + a * f.w, f.y + b * f.h];
      const lines = (m: M3, cx: number, cy: number) => {
        const all = gridLines(cx, cy, p.width / p.height).map((l) => l.map(([a, b]) => mapM(m, a, b))); x.lineJoin = 'round';
        for (const [wide, ink] of [[2.6, '#0006'], [1.1, '#ffffffd0']] as const) { x.lineWidth = wide; x.strokeStyle = ink; x.beginPath(); for (const l of all) { let on = false; for (const q of l) { if (q[2] <= 1e-6 || Math.abs(q[0]) > 9 || Math.abs(q[1]) > 9) { on = false; continue; } const z = to(q); if (on) x.lineTo(...z); else x.moveTo(...z); on = true; } } x.stroke(); }
      };
      const c = chosen(), s = c && seat(c);
      if (c && s) {
        const b = flatBox(p, c, player.time)!; if (c.space!.stand !== 'free') { x.globalAlpha = busy ? 0.75 : 0.32; lines(s.m, b.cx / p.width, b.cy / p.height); x.globalAlpha = 1; }
        const l = s.at.map(to); x.beginPath(); l.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q))); x.closePath(); x.lineWidth = 4; x.strokeStyle = '#0007'; x.stroke(); x.lineWidth = 2; x.strokeStyle = '#ff6a3d'; x.stroke();
        for (const q of l) { x.beginPath(); x.arc(q[0], q[1], 7, 0, 7); x.fillStyle = '#fff'; x.shadowColor = '#000a'; x.shadowBlur = 5; x.fill(); x.shadowBlur = 0; }
      } else if (!c) { // where the next thing goes
        const [a, b] = spaceState().spot, l = lookAt(p, file, foot, player.time, a, b); if (l && holdsAt(file, l)) {
          const u = found(file, l), on = kindOf(file, l.shot, u.n), flat = file.shots[l.shot].kind !== 'moves', q = standing(file, l, u, flat ? 'free' : on, foot.scene!, undefined, 0), at = shownAt(foot, assetOf(p, foot)?.fps || 30, player.time), m = sheetOf(p, file, on === 'wall' && !flat ? { ...q, at: u.p as typeof q.at } : q, foot, player.time, at); if (m && !flat) { x.globalAlpha = 0.7; lines(m, 0.5, 0.5); x.globalAlpha = 1; }
          const [X, Y] = to([a, b]); x.lineWidth = 5; x.strokeStyle = '#000a'; x.beginPath(); x.arc(X, Y, 9, 0, 7); x.stroke(); x.lineWidth = 2.5; x.strokeStyle = '#ff6a3d'; x.stroke();
        }
      }
      x.restore();
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(draw); };

    // ---------- fingers and mouse ----------
    const on = new Map<number, P2>(); let busy = false;
    let g: { how: 'move' | 'size' | 'tap'; id: string; x: number; y: number; dx: number; dy: number; far: boolean; s: number; r: number; d0: number; a0: number; mid: P2 } | null = null, two: { id: string; d: number; a: number; s: number; r: number } | null = null;
    const place = (q: PointerEvent | WheelEvent): P2 => { const r = e.getBoundingClientRect(); return [q.clientX - r.left, q.clientY - r.top]; };
    const canvas = (q: P2): P2 => { const f = frame(); return [(q[0] - f.x) / f.w, (q[1] - f.y) / f.h]; };
    const down = (q: PointerEvent) => {
      if (spaceState().job || !sceneFor(footNow())) return; q.stopPropagation(); if (player.playing) player.pause(); const p = place(q); if (on.size > 1 || q.button) return; (document.activeElement as HTMLElement | null)?.blur?.();
      try { e.setPointerCapture(q.pointerId); } catch { /* already gone */ } on.set(q.pointerId, p); const c = chosen();
      if (on.size === 2) { if (c) { const [A, B] = [...on.values()]; if (!g || g.how === 'tap') hold(); two = { id: c.id, d: Math.max(20, Math.hypot(A[0] - B[0], A[1] - B[1])), a: Math.atan2(B[1] - A[1], B[0] - A[0]), s: c.scale, r: c.rotation }; g = null; busy = true; } return; }
      const f = frame(), px = (z: P2): P2 => [f.x + z[0] * f.w, f.y + z[1] * f.h], s = c && seat(c), base = { x: p[0], y: p[1], dx: 0, dy: 0, far: false, s: c?.scale ?? 1, r: c?.rotation ?? 0, d0: 1, a0: 0, mid: [0, 0] as P2 };
      if (c && s) { const mid = px(s.mid); if (s.at.some((z) => { const [X, Y] = px(z); return Math.hypot(X - p[0], Y - p[1]) < NEAR; }) && Math.hypot(mid[0] - p[0], mid[1] - p[1]) > 12) { g = { ...base, how: 'size', id: c.id, mid, d0: Math.max(8, Math.hypot(p[0] - mid[0], p[1] - mid[1])), a0: Math.atan2(p[1] - mid[1], p[0] - mid[0]) }; return; } }
      const [a, b] = canvas(p), all = things(get().project, footNow()).reverse(), hit = (c && s && within(s.at, a, b) ? c : null) ?? all.find((z) => { const y = seat(z); return y && within(y.at, a, b); });
      if (hit) { const y = seat(hit)!, mid = px(y.mid); if (hit.id !== c?.id) select(hit.id); g = { ...base, how: 'move', id: hit.id, dx: mid[0] - p[0], dy: mid[1] - p[1] }; } else g = { ...base, how: 'tap', id: c?.id ?? '' };
    };
    const move = (q: PointerEvent) => {
      if (!on.has(q.pointerId)) return; q.stopPropagation(); const p = place(q); on.set(q.pointerId, p);
      if (two) { if (on.size < 2) return; const [A, B] = [...on.values()], o = two, k = Math.hypot(A[0] - B[0], A[1] - B[1]) / o.d, a = Math.atan2(B[1] - A[1], B[0] - A[0]) - o.a; change(o.id, (_, c) => { c.scale = clamp(o.s * k, 0.05, 6); c.rotation = Math.round((o.r + (a * 180) / Math.PI) * 10) / 10; }, 'space-two'); return; }
      if (!g) return; if (!g.far && Math.hypot(p[0] - g.x, p[1] - g.y) > FAR) { g.far = true; if (g.how !== 'tap') { hold(); busy = true; } } if (!g.far) return; const o = g;
      if (o.how === 'size') { const k = Math.hypot(p[0] - o.mid[0], p[1] - o.mid[1]) / o.d0; change(o.id, (_, c) => { c.scale = clamp(o.s * k, 0.05, 6); }, 'space-size'); }
      else if (o.how === 'move') { const pr = get().project, foot = footNow(pr), f = sceneFor(foot), [a, b] = canvas([p[0] + o.dx, p[1] + o.dy]), l = foot && f && lookAt(pr, f, foot, player.time, a, b); if (!l || !f) return; change(o.id, (s) => { if (l.shot !== s.shot) return; const at = along(f, s, l); if (at) { s.at = at; delete s.hold; } }, 'space-move'); }
    };
    const up = (q: PointerEvent) => {
      if (!on.delete(q.pointerId)) return; q.stopPropagation(); if (two) { if (!on.size) { two = null; busy = false; settle(); wake(); } return; } const o = g; g = null; if (busy) { busy = false; settle(); wake(); }
      if (o?.how !== 'tap' || o.far || q.type === 'pointercancel') return; const [a, b] = canvas([o.x, o.y]); if (a < 0 || b < 0 || a > 1 || b > 1) return; tick(); say({ spot: [a, b] }); if (o.id) select(null); wake();
    };
    const wheel = (q: WheelEvent) => { const c = chosen(); q.preventDefault(); q.stopPropagation(); if (!c) return; const p = get().project, foot = footNow(p), f = sceneFor(foot), l = foot && f && lookAt(p, f, foot, player.time, 0.5, 0.5); if (!l || !f) return; const d = clamp(-q.deltaY, -60, 60) * 0.004; if (q.ctrlKey || q.shiftKey || f.shots[l.shot].kind !== 'moves') change(c.id, (_, k) => { k.scale = clamp(k.scale * Math.exp(d), 0.05, 6); }, 'space-wheel'); else change(c.id, (s) => { s.at = putFar(f, s, l, clamp(farOf(f, s, l) - d, -4, 4)); delete s.hold; }, 'space-wheel'); };
    const ends = new AbortController(), o1 = { signal: ends.signal }; e.addEventListener('pointerdown', down, o1); e.addEventListener('pointermove', move, o1); e.addEventListener('pointerup', up, o1); e.addEventListener('pointercancel', up, o1); e.addEventListener('wheel', wheel, { ...o1, passive: false });
    const offs = [subscribe(wake), player.subscribe(wake)], o = new ResizeObserver(wake); o.observe(e); const fr = e.parentElement!.querySelector('.st-frame'); if (fr) o.observe(fr); wake(); const late = window.setTimeout(wake, 200);
    return () => { ends.abort(); cancelAnimationFrame(raf); clearTimeout(late); for (const f of offs) f(); o.disconnect(); };
  }, [n]);
  return <div ref={root} className="sp-stage" role="group" aria-label="Tap a place in the picture"><canvas ref={cv} aria-hidden="true" /></div>;
};
