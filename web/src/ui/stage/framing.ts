// State of the two framing tools. Nothing is written into the project until Done, so each is one step to undo and Cancel costs nothing.
import { useSyncExternalStore } from 'react';
import { type Clip, assetOf, clipEnd, findClip, sourceTime } from '../../core/model.ts';
import { type How, NONE, type Shift, ZOOM, detailShot, fitOver, ghost, matchCut, sharpest, shotBefore } from '../../core/framing.ts';
import { inPicture, onCanvas } from '../../core/follow.ts';
import { ask, footage } from '../track/track.ts';
import { edit, get, player, previewAs, select, set, settle, showPreview, toast } from '../store.ts';

interface S { id: string; t: number; spot: [number, number] | null; zoom: number; how: How; shift: Shift; veil: number; busy: boolean }
let s: S = { id: '', t: 0, spot: null, zoom: 2.5, how: 'short', shift: NONE, veil: 0.5, busy: false }, run = 0;
const subs = new Set<() => void>();
export const framing = () => s;
export const useFraming = <T,>(f: (s: S) => T): T => useSyncExternalStore((g) => { subs.add(g); return () => { subs.delete(g); }; }, () => f(s));
const picture = (c?: Clip | null) => !!c && (c.kind === 'video' || c.kind === 'image');

/** The stage shows what Done would make of the project, from the entered values. */
export const show = () => {
  const { id, t, spot, zoom, shift, veil } = s, mode = get().mode;
  previewAs.f = mode === 'match' ? (p) => ghost(p, id, shift, veil) : mode === 'detail' && spot ? (p) => { const q = structuredClone(p); return detailShot(q, id, t, spot, zoom, 'clip') ? q : p; } : null; showPreview();
};
export const put = (o: Partial<S>) => { s = { ...s, ...o }; for (const f of subs) f(); show(); };

export const startDetail = (c: Clip) => {
  if (!picture(c)) return; player.pause(); if (player.time < c.start || player.time >= clipEnd(c)) player.seek(c.start + 0.001);
  put({ id: c.id, t: player.time, spot: null, zoom: Math.max(ZOOM[0], Math.min(2.5, sharpest(get().project, c))), how: 'short' }); set({ mode: 'detail', sheet: null });
};
/** A tap on the stage, in project pixels. */
export const aimAt = (x: number, y: number) => {
  const p = get().project, c = findClip(p, s.id)?.clip, a = c && assetOf(p, c), q = c && inPicture(p, c, [x, y, 1, 1, 0], s.t); if (!c || !a || !q) return;
  if (q[0] < 0 || q[1] < 0 || q[0] > a.width || q[1] > a.height) { toast('Tap inside the picture.'); return; }
  put({ spot: [q[0], q[1]] });
};
export const startMatch = (c: Clip) => {
  const a = shotBefore(get().project, c.id); if (!a || !picture(a) || !picture(c)) { toast('Choose a cut with a picture on both sides.'); return; }
  player.pause(); select(c.id); player.seek(c.start + 0.001); put({ id: c.id, t: c.start, shift: NONE, veil: 0.5, busy: false }); set({ mode: 'match', sheet: null });
};
export const cancel = () => { run++; set({ mode: 'none' }); };
export const done = () => {
  const { id, t, spot, zoom, how, shift } = s, mode = get().mode; let made: string | null = null; run++; settle();
  if (mode === 'detail' && spot) edit((p) => { made = detailShot(p, id, t, spot, zoom, how); return made ? undefined : false; });
  if (mode === 'match') edit((p) => (matchCut(p, id, shift) ? undefined : false));
  settle(); set({ mode: 'none' }); if (made) { select(made); const c = findClip(get().project, made)!.clip; player.seek(c.start + 0.02); }
};
/** Looks for a face, then a person, in both pictures and lays the largest over each other. */
export const auto = async () => {
  const p = get().project, b = findClip(p, s.id)?.clip, a = b && shotBefore(p, b.id); if (!a || !b || s.busy) return; const mine = ++run; put({ busy: true });
  const box = async (c: Clip, t: number, what: 'face' | 'body') => {
    const f = assetOf(p, c); if (!f) return null; const r = await ask({ type: 'find', from: footage(f), what, t: sourceTime(c, t), side: 640 }); if (r.type !== 'found' || !r.boxes.length) return null;
    const [x, y, X, Y] = r.boxes.reduce((m, q) => ((q[2] - q[0]) * (q[3] - q[1]) > (m[2] - m[0]) * (m[3] - m[1]) ? q : m)), q = onCanvas(p, c, [(x + X) / 2, (y + Y) / 2, X - x, Y - y, 0], t); return q && ([q[0] / p.width, q[1] / p.height, q[2] / p.width, q[3] / p.height] as [number, number, number, number]);
  };
  try {
    let hit: Shift | null = null;
    for (const what of ['face', 'body'] as const) { const x = await box(a, clipEnd(a) - 1 / (p.fps || 30), what), y = x && (await box(b, b.start, what)); if (mine !== run) return; if (x && y) { hit = fitOver(x, y); break; } }
    if (hit) put({ shift: hit }); else toast('No person found in both pictures. Drag the picture and set its size by hand.');
  } catch (e) { if (mine === run) toast((e as Error).message === 'busy' ? 'Something is being followed right now. Try again when it is done.' : (e as Error).message, { bad: true }); } finally { if (mine === run) put({ busy: false }); }
};
