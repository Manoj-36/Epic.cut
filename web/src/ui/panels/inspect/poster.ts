// Small still pictures of the person's files for the media grid. Made once per file, one at a time.
import { useSyncExternalStore } from 'react';
import type { Asset } from '../../../core/model.ts';
import { player } from '../../store.ts';

type Poster = string | null; // null: this file has no picture we can show
const done = new Map<string, Poster>();
const asked = new Set<string>();
const subs = new Set<() => void>();
const queue: Asset[] = [];
let busy = false;
const SIZE = 240;

const shrink = (src: CanvasImageSource, w: number, h: number) => {
  const k = Math.min(1, SIZE / Math.min(w, h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
  return new Promise<string>((ok, no) => c.toBlob((b) => (b ? ok(URL.createObjectURL(b)) : no(new Error('empty'))), 'image/jpeg', 0.8));
};

const videoStill = async (blob: Blob, at: number) => {
  const v = document.createElement('video'), url = URL.createObjectURL(blob);
  v.muted = true; v.playsInline = true; v.preload = 'auto';
  v.style.cssText = 'position:fixed;left:-9999px;width:2px;height:2px;opacity:0';
  document.body.append(v); // iPhones only load a video that is in the page
  const wait = (e: string, ms: number) => new Promise<void>((ok, no) => { const t = setTimeout(() => no(new Error('slow')), ms); v.addEventListener(e, () => { clearTimeout(t); ok(); }, { once: true }); v.addEventListener('error', () => { clearTimeout(t); no(new Error('cannot play')); }, { once: true }); });
  try {
    const meta = wait('loadeddata', 6000); v.src = url; v.load(); await meta;
    const s = wait('seeked', 5000); v.currentTime = at; await s;
    if (!v.videoWidth) throw new Error('no picture');
    return await shrink(v, v.videoWidth, v.videoHeight);
  } finally { v.removeAttribute('src'); v.load(); v.remove(); URL.revokeObjectURL(url); }
};

const run = async () => {
  if (busy) return;
  busy = true;
  for (let a = queue.shift(); a; a = queue.shift()) {
    const blob = player.blobs.get(a.id);
    let p: Poster = null;
    if (blob) try {
      if (a.kind === 'image') { const b = await createImageBitmap(blob); p = await shrink(b, b.width, b.height); b.close(); } else p = await videoStill(blob, Math.min(0.1, a.duration / 2));
    } catch { p = null; }
    if (blob) { done.set(a.id, p); for (const f of subs) f(); } else asked.delete(a.id);
  }
  busy = false;
};

/** The picture for a file: undefined while it is being made, null when there is none. */
export const usePoster = (a: Asset): Poster | undefined => {
  const p = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => done.get(a.id));
  if (a.kind !== 'audio' && p === undefined && !asked.has(a.id) && player.blobs.has(a.id)) { asked.add(a.id); queue.push(a); void run(); }
  return a.kind === 'audio' ? null : p;
};
export const posterOf = (id: string) => done.get(id) ?? null;
