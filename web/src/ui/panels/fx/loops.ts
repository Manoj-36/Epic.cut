// Ready-made picker pictures: a still and a short loop of the real effect, filter or transition on real-looking
// shots, drawn beforehand by tools/previews.mjs with this same engine. A tile without one keeps the live picture of preview.ts.
// A loop is one WebP with all its pictures side by side. It is fetched when it is about to play, cut into its pictures once, and then
// each step puts one small picture: no video decoder (the editor needs those) and no work for the shaders.
import { type RefObject, useEffect, useRef, useState } from 'react';
import { appBase } from '../../player.ts';
import { player } from '../../store.ts';
import type { Kind } from './preview.worker.ts';
import LIST from './loops.json';

const { w: W, h: H, fps: FPS, cols: COLS } = LIST, READY = LIST.items as Record<string, number>;
/** The name of its files, or nothing when there is no loop for it yet. */
export const loopOf = (kind: Kind, id: string) => (READY[`${kind}-${id}`] ? `${kind}-${id}` : '');
const at = (name: string, part: 'still' | 'loop') => new URL(`previews/${name}.${part}.webp`, appBase()).href;

/** Drawn by the processor: sending the strip to the graphics chip for a few small pictures held a weak phone up for seconds. */
const PLAIN: CanvasRenderingContext2DSettings = { willReadFrequently: true }, pen = (c: HTMLCanvasElement) => c.getContext('2d', PLAIN)!;
const KEPT = 6; // strips held ready, about 2.5 MB each
const strips = new Map<string, ImageData[]>(), coming = new Map<string, Promise<ImageData[] | null>>();
const strip = (name: string) => {
  const hit = strips.get(name); if (hit) { strips.delete(name); strips.set(name, hit); return Promise.resolve(hit); }
  let p = coming.get(name);
  if (!p) coming.set(name, (p = fetch(at(name, 'loop')).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status))))).then((b) => createImageBitmap(b)).then((b) => { const cv = document.createElement('canvas'); cv.width = b.width; cv.height = b.height; const x = pen(cv); x.drawImage(b, 0, 0); b.close(); const l = Array.from({ length: READY[name] }, (_, i) => x.getImageData((i % COLS) * W, Math.floor(i / COLS) * H, W, H)); strips.set(name, l); return l; }, () => null).finally(() => coming.delete(name))));
  return p;
};
const tidy = () => { for (const k of [...strips.keys()]) { if (strips.size <= KEPT) return; if (![...tiles].some((t) => t.playing && t.name === k)) strips.delete(k); } };

interface Tile { cv: HTMLCanvasElement; name: string; n: number; live: boolean; seen: boolean; playing: boolean; step: number }
const tiles = new Set<Tile>();
let clock = 0, look = 0;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** With a mouse only the tile under it and the chosen one move. A touch screen has no pointer to ask, so there the ones in sight move, a few at once. */
const mouse = () => matchMedia('(hover: hover) and (pointer: fine)').matches;
const most = () => (player.device?.tier === 'low' ? 2 : 4);

const paint = async (t: Tile) => {
  if (!t.playing) return; const n = t.step, b = await strip(t.name); if (!b || !t.playing || n !== t.step) return;
  pen(t.cv).putImageData(b[n], 0, 0); t.cv.dataset.step = String(n); t.step = (n + 1) % t.n;
};
const tick = () => { if (player.playing || document.hidden) return; /* the real preview comes first */ for (const t of tiles) if (t.playing) void paint(t); };
const choose = () => {
  look = 0;
  const all = [...tiles], able = calm() ? [] : mouse() ? all.filter((t) => t.live) : all.filter((t) => t.seen).sort((a, b) => +b.live - +a.live);
  const go = new Set(able.slice(0, most()));
  for (const t of all) { if (go.has(t) && !t.playing) { t.playing = true; t.step = 0; } else if (!go.has(t) && t.playing) { t.playing = false; still(t); } }
  tidy();
  if (go.size && !clock) clock = window.setInterval(tick, 1000 / FPS); else if (!go.size && clock) { clearInterval(clock); clock = 0; }
};
/** Waits a moment, so that scrolling past fetches nothing. */
const soon = (ms: number) => { clearTimeout(look); look = window.setTimeout(choose, ms); };

globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => soon(0));

const stills = new Map<string, Promise<ImageBitmap>>();
const still = (t: Tile, fail?: () => void) => {
  let p = stills.get(t.name); if (!p) stills.set(t.name, (p = fetch(at(t.name, 'still')).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status))))).then((b) => createImageBitmap(b))));
  p.then((b) => { if (t.playing && t.cv.dataset.step) return; const c = t.cv; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } delete c.dataset.step; pen(c).drawImage(b, 0, 0); c.dataset.ok = '1'; }, () => { stills.delete(t.name); fail?.(); });
};

/** Shows the ready-made picture in a tile and says whether it can; if not, the live picture takes over. */
export const useLoop = (ref: RefObject<HTMLCanvasElement | null>, kind: Kind, id: string, live: boolean): boolean => {
  const name = loopOf(kind, id), [broken, setBroken] = useState(false), mine = useRef<Tile | null>(null), use = !!name && !broken;
  useEffect(() => {
    const cv = ref.current; if (!cv || !use) return;
    const t: Tile = { cv, name, n: READY[name], live: false, seen: false, playing: false, step: 0 }; mine.current = t; tiles.add(t); cv.dataset.loop = name; let drawn = false;
    const near = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting) && !drawn) { drawn = true; near.disconnect(); still(t, () => setBroken(true)); } }, { rootMargin: '80px' });
    const seen = new IntersectionObserver((es) => { t.seen = es[es.length - 1].intersectionRatio >= 0.6; soon(250); }, { threshold: [0, 0.6] });
    near.observe(cv); seen.observe(cv);
    return () => { t.playing = false; tiles.delete(t); mine.current = null; near.disconnect(); seen.disconnect(); soon(0); };
  }, [ref, name, use]);
  useEffect(() => { const t = mine.current; if (t && t.live !== live) { t.live = live; soon(mouse() ? 90 : 0); } }, [live, use]);
  return use;
};
