// The page's side of the picker pictures: asks for them only when a tile is on screen, keeps them, and
// plays the one under the finger or pointer.
import { type RefObject, useEffect, useRef, useSyncExternalStore } from 'react';
import { type Clip, type Project, assetOf, clipEnd, mainTrack } from '../../../core/model.ts';
import type { Template } from '../../../core/template.ts';
import { appBase } from '../../player.ts';
import { get, player, primary } from '../../store.ts';
import type { Ask, Kind } from './preview.worker.ts';

const PX = 176;
let worker: Worker | null = null, n = 1, idle = 0, sample = 'art', dead = false, epoch = 0;
const waiting = new Map<number, (b: ImageBitmap | null) => void>();
const kept = new Map<string, ImageBitmap>();
const subs = new Set<() => void>();
const bump = () => { epoch++; for (const f of subs) f(); };
export const useSample = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => epoch);

const send = (m: Ask, tr: Transferable[] = []) => {
  if (!worker) {
    worker = new Worker(new URL('./preview.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ n: number; img: ImageBitmap | null }>) => { const f = waiting.get(e.data.n); waiting.delete(e.data.n); f?.(e.data.img); };
    worker.onerror = () => { dead = true; for (const f of waiting.values()) f(null); waiting.clear(); };
    worker.postMessage({ type: 'pictures', key: 'art', imgs: [], base: appBase() } satisfies Ask);
  }
  worker.postMessage(m, tr);
  // The graphics memory goes back when nobody is choosing.
  clearTimeout(idle); idle = window.setTimeout(() => { if (waiting.size) return; worker?.terminate(); worker = null; sample = 'art'; }, 25000);
};
const ask = (kind: Kind, id: string, t: number, o: { amount?: number; w?: number; h?: number; template?: Template } = {}) => new Promise<ImageBitmap | null>((ok) => {
  if (dead) { ok(null); return; }
  const k = n++; waiting.set(k, ok);
  send({ type: 'draw', n: k, key: sample, kind, id, t, w: o.w ?? PX, h: o.h ?? PX, amount: o.amount ?? 0.7, template: o.template });
});

/** The moments of a picture move, drawn once with the real shaders and then only played: many tiles move at the same time. */
export const strip = async (slot: 'in' | 'out' | 'loop', id: string, moments: number[], size: number): Promise<ImageBitmap[]> => {
  await takeSample(); const mine = epoch, out: ImageBitmap[] = [];
  for (const [i, t] of moments.entries()) { const key = `move|${slot}|${id}|${size}|${i}`, b = kept.get(key) ?? await ask('move', `${slot}|${id}`, t, { w: size, h: size }); if (!b) break; if (mine === epoch) kept.set(key, b); out.push(b); }
  return out;
};

/** Uses frames from the person's own clips as the picture in every tile. Called when a picker opens. */
let taking = false;
export const takeSample = async () => {
  if (taking || dead) return;
  const p = get().project, at = player.now(), cs = mainTrack(p).clips.filter((c) => c.kind === 'video' || c.kind === 'image');
  const sel = primary(), first = sel && (sel.kind === 'video' || sel.kind === 'image') ? sel : cs.find((c) => at >= c.start && at < clipEnd(c)) ?? cs[0];
  if (!first) { if (sample !== 'art') { sample = 'art'; for (const b of kept.values()) b.close(); kept.clear(); send({ type: 'pictures', key: 'art', imgs: [], base: '' }); bump(); } return; }
  const list: Clip[] = [first]; for (const c of cs) if (list.length < 4 && !list.some((q) => q.assetId === c.assetId)) list.push(c);
  const key = list.map((c) => c.assetId).join('|');
  if (key === sample) return;
  taking = true;
  try {
    const imgs = (await Promise.all(list.map((c) => frameOf(p, c)))).filter((b): b is ImageBitmap => !!b);
    if (!imgs.length) return;
    for (const b of kept.values()) b.close(); kept.clear();
    sample = key;
    send({ type: 'pictures', key, imgs, base: '' }, imgs);
    bump();
  } catch { /* the painted scenes stay */ } finally { taking = false; }
};
const frameOf = (p: Project, c: Clip) => { const a = assetOf(p, c); return a ? player.remote.call<ImageBitmap | null>('frame', [a.id, c.kind === 'video' ? c.in + c.span * 0.35 : 0, 360]).catch(() => null) : null; };

/** A small picture of one clip, for tiles that show a move of it. */
export const pictureOf = (c: Clip) => frameOf(get().project, c);

/** Moments that show an effect at work, for those that come and go. */
const MOMENT: Record<string, number> = { lightning: 1.93, strobe: 0.09, slip: 0.06, quake: 0.03, beatflash: 0.05, pulsezoom: 0.03, vertigo: 1, swirl: 1.4, tear: 0.4, snow: 3, rain: 3, confetti: 3 };
const LOOP = 1.6;

/** Paints a tile. `live` makes it move. */
export const usePreview = (ref: RefObject<HTMLCanvasElement | null>, kind: Kind, id: string, live: boolean, template?: Template) => {
  const seen = useSample(), shown = useRef(false);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !id) return;
    let on = true, playing = 0;
    const [rw, rh] = template ? template.ratio.split(':').map(Number) : [1, 1], wide = Math.min(1.5, Math.max(1, rw / rh)), w = Math.round(PX * wide), h = Math.round((w * rh) / rw);
    const show = (b: ImageBitmap | null) => { if (!b || !on) return; if (cv.width !== b.width || cv.height !== b.height) { cv.width = b.width; cv.height = b.height; } cv.getContext('2d')!.drawImage(b, 0, 0); cv.dataset.ok = '1'; };
    const key = `${kind}|${id}`, still = kind === 'transition' ? 0.46 : kind === 'template' ? Math.min(template!.duration * 0.42, 1.2) : MOMENT[id] ?? 1.3;
    const poster = async () => {
      const hit = kept.get(key);
      if (hit) { show(hit); return; }
      const mine = epoch, b = await ask(kind, id, still, { w, h, template });
      if (b) { if (mine === epoch) kept.set(key, b); show(b); }
    };
    if (live) {
      const t0 = performance.now(), quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const step = async () => {
        if (!on) return;
        // The real preview comes first: tiles rest while it plays.
        if (player.playing || document.hidden) { playing = window.setTimeout(() => void step(), 250); return; }
        const was = performance.now(), s = (was - t0) / 1000;
        const b = await ask(kind, id, kind === 'transition' ? Math.min(0.999, Math.max(0, (s % LOOP) / LOOP * 1.4 - 0.2)) : kind === 'template' ? s : s + 0.05, { w, h, template });
        show(b); b?.close();
        if (on && !dead) playing = window.setTimeout(() => void step(), b ? Math.max(4, 33 - (performance.now() - was)) : 600); // one failed picture is not the end
      };
      // Chosen before its picture had come: while a clip plays the moving ones rest, and the tile would stay black.
      if (quiet || !cv.dataset.ok) void poster(); if (!quiet) void step();
      return () => { on = false; clearTimeout(playing); };
    }
    if (shown.current) { void poster(); return () => { on = false; }; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { shown.current = true; io.disconnect(); void poster(); } }, { rootMargin: '80px' });
    io.observe(cv);
    return () => { on = false; io.disconnect(); };
  }, [ref, kind, id, live, seen, template]);
};
