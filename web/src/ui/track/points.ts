// The points of a cut-out: on which picture, where, keep or remove, with steps of their own to undo and redo. Nothing here
// knows about the screen. Every change gives a new list, so an older step is simply an older list.
import type { Tap, Taps } from '../../core/model.ts';

export interface Points { marks: Taps[]; past: Taps[][]; future: Taps[][]; merge: string } // merge: changes with the same name in a row are one step
const MANY = 200;
export const noPoints = (marks: Taps[] = []): Points => ({ marks, past: [], future: [], merge: '' });

/** Half a picture of the file: closer than this is the same picture. */
export const near = (fps: number) => 0.45 / Math.max(1, fps || 30);
export const markAt = (l: Taps[], t: number, tol = 1e-3): Taps | undefined => l.find((m) => Math.abs(m.t - t) < tol);
const step = (p: Points, marks: Taps[], merge = ''): Points => (merge && merge === p.merge ? { ...p, marks } : { marks, past: [...p.past, p.marks].slice(-MANY), future: [], merge });
/** Changes the points of one picture. A picture without points is not kept in the list. The list stays in the order in which
 *  pictures were marked: the first one says what the thing is, the others correct what was followed up to them. */
const on = (p: Points, t: number, tol: number, fn: (taps: Tap[]) => Tap[], merge = ''): Points => {
  const old = markAt(p.marks, t, tol), taps = fn(old?.taps ?? []), now = { t: old?.t ?? t, taps };
  return step(p, !taps.length ? p.marks.filter((m) => m !== old) : old ? p.marks.map((m) => (m === old ? now : m)) : [...p.marks, now], merge);
};

export const addTap = (p: Points, t: number, x: number, y: number, keep: boolean, tol?: number) => on(p, t, tol ?? 1e-3, (l) => [...l, [x, y, keep ? 1 : 0]]);
/** A stroke of the brush: at most three points (more of them confuse what was kept before) along the way of the finger, evenly apart, as one step. */
export const alongPath = (path: [number, number][], gap: number, most = 3): [number, number][] => {
  const at = [0]; for (let i = 1; i < path.length; i++) at.push(at[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const all = at[at.length - 1], n = Math.min(most, Math.max(2, Math.round(all / Math.max(1, gap)) + 1)); if (path.length < 2 || all < 1) return path.slice(0, 1);
  return Array.from({ length: n }, (_, k) => { const d = (all * (k + 0.5)) / n, i = Math.max(1, at.findIndex((v) => v >= d)), u = (d - at[i - 1]) / Math.max(1e-6, at[i] - at[i - 1]); return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * u, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * u]; });
};
export const addTaps = (p: Points, t: number, l: [number, number][], keep: boolean, tol?: number) => on(p, t, tol ?? 1e-3, (q) => [...q, ...l.map(([x, y]): Tap => [x, y, keep ? 1 : 0])]);
/** A drag is one step: call it with the same `drag` name until the finger is up. */
export const moveTap = (p: Points, t: number, i: number, x: number, y: number, drag: string, tol?: number) => on(p, t, tol ?? 1e-3, (l) => l.map((q, n) => (n === i ? [x, y, q[2]] : q)), drag);
export const flipTap = (p: Points, t: number, i: number, tol?: number) => on(p, t, tol ?? 1e-3, (l) => l.map((q, n) => (n === i && q[2] < 2 ? [q[0], q[1], q[2] ? 0 : 1] : q)));
export const dropTap = (p: Points, t: number, i: number, tol?: number) => on(p, t, tol ?? 1e-3, (l) => l.filter((_, n) => n !== i));
/** One frame per picture; a new one takes the place of the one before, points stay. Without a box it is taken away. */
export const setFrame = (p: Points, t: number, b: [number, number, number, number] | null, tol?: number) => on(p, t, tol ?? 1e-3, (l) => [...(b ? [[Math.min(b[0], b[2]), Math.min(b[1], b[3]), 2], [Math.max(b[0], b[2]), Math.max(b[1], b[3]), 3]] as Tap[] : []), ...l.filter((q) => q[2] < 2)]);
export const clearAll = (p: Points): Points => (p.marks.length ? step(p, []) : p);
export const closeStep = (p: Points): Points => (p.merge ? { ...p, merge: '' } : p);

export const undoPoints = (p: Points): Points => (p.past.length ? { marks: p.past[p.past.length - 1], past: p.past.slice(0, -1), future: [p.marks, ...p.future], merge: '' } : p);
export const redoPoints = (p: Points): Points => (p.future.length ? { marks: p.future[0], past: [...p.past, p.marks], future: p.future.slice(1), merge: '' } : p);

const alike = (a: Taps | undefined, b: Taps | undefined) => a === b || (!!a && !!b && a.taps.length === b.taps.length && a.taps.every((q, i) => q.every((v, n) => v === b.taps[i][n])));
/** Times of the pictures on which two lists differ, in order. The first is where an undo should lead the eye, or where a correction begins. */
export const changed = (a: Taps[], b: Taps[], tol = 1e-3): number[] => [...new Set([...a.filter((m) => !alike(m, markAt(b, m.t, tol))), ...b.filter((m) => !markAt(a, m.t, tol))].map((m) => m.t))].sort((x, y) => x - y);
/** The next or the previous of these times, seen from `t`. */
export const nextTo = (ts: number[], t: number, dir: 1 | -1, tol = 1e-3): number | null => { const l = ts.filter((x) => (x - t) * dir > tol); return l.length ? (dir > 0 ? Math.min(...l) : Math.max(...l)) : null; };
/** Points number from 1 on each picture; the two corners of a frame have none. */
export const numbered = (m: Taps | undefined): { i: number; n: number; x: number; y: number; keep: boolean }[] => { let n = 0; return (m?.taps ?? []).flatMap(([x, y, k], i) => (k > 1 ? [] : [{ i, n: ++n, x, y, keep: k === 1 }])); };
export const frameOf = (m: Taps | undefined): [number, number, number, number] | null => { const a = m?.taps.find((q) => q[2] === 2), b = m?.taps.find((q) => q[2] === 3); return a && b ? [a[0], a[1], b[0], b[1]] : null; };
