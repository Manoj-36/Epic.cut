// Pictures for clips without a file: a plain colour, or the numbered stand-in of a place a template left open.
import type { Clip } from '../core/model.ts';
import type { Picture } from './compositor.ts';

const kept = new Map<string, Picture>();
export const standIn = (c: Clip): Picture | null => {
  const q = c.place, a = q?.aspect ?? 0.8;
  if (!q && !c.solid) return null;
  const key = c.solid && !q ? `solid ${c.solid}` : `place ${q!.n} ${q!.dur.toFixed(1)} ${a.toFixed(2)}`, hit = kept.get(key);
  if (hit) return hit;
  if (kept.size > 80) kept.delete(kept.keys().next().value!);
  const w = q ? Math.round(a > 1 ? 480 : 480 * a) : 16, h = q ? Math.round(a > 1 ? 480 / a : 480) : 16, cv = new OffscreenCanvas(Math.max(16, w), Math.max(16, h)), x = cv.getContext('2d')!;
  if (!q) { x.fillStyle = c.solid!; x.fillRect(0, 0, w, h); }
  else {
    // Neighbouring places get different greys, so the layout can be read before anything is filled in.
    const l = 27 + ((q.n * 37) % 5) * 5, g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, `hsl(${(q.n * 47) % 360} 14% ${l + 9}%)`); g.addColorStop(1, `hsl(${(q.n * 47) % 360} 16% ${l - 7}%)`);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,255,255,.16)'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, w - 3, h - 3);
    const s = Math.min(w, h);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(255,255,255,.92)';
    x.font = `700 ${s * 0.36}px Geist, system-ui, sans-serif`; x.fillText(String(q.n), w / 2, h / 2 - s * 0.07);
    x.fillStyle = 'rgba(255,255,255,.66)'; x.font = `500 ${s * 0.12}px Geist, system-ui, sans-serif`; x.fillText(`${q.dur < 10 ? q.dur.toFixed(1) : Math.round(q.dur)} s`, w / 2, h / 2 + s * 0.2);
  }
  const p: Picture = { img: cv, w: cv.width, h: cv.height, rotation: 0, key };
  kept.set(key, p);
  return p;
};
