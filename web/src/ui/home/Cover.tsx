// The small square picture of a project.
import { giveBack } from '../giveback.ts';
import { type CSSProperties, useEffect, useState } from 'react';
import { Icon } from '../icons.tsx';
import type { Card } from './storage.ts';

/** Where the picture is inside its black bars, 0 to 1. A wide clip in a tall video would otherwise be a thin strip in the square. */
const inside = (i: HTMLImageElement) => {
  const w = 32, h = Math.max(1, Math.round((32 * i.naturalHeight) / Math.max(1, i.naturalWidth))), v = document.createElement('canvas'); v.width = w; v.height = h; const x = v.getContext('2d', { willReadFrequently: true })!; x.drawImage(i, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data;
  const lit = (from: number, step: number, n: number) => { for (let k = 0, o = from * 4; k < n; k++, o += step * 4) if (Math.max(d[o], d[o + 1], d[o + 2]) > 14) return true; return false; };
  let t = 0, b = h, l = 0, r = w; while (t < b && !lit(t * w, 1, w)) t++; if (t === b) return null; while (b > t && !lit((b - 1) * w, 1, w)) b--; while (l < r && !lit(l, w, h)) l++; while (r > l && !lit(r - 1, w, h)) r--;
  return { x: l / w, y: t / h, w: (r - l) / w, h: (b - t) / h };
};
/** The square out of the middle of what is lit, as a style for the whole picture. */
const cut = (i: HTMLImageElement): CSSProperties | undefined => {
  const q = inside(i); if (!q || (q.w > 0.92 && q.h > 0.92)) return undefined; const W = i.naturalWidth, H = i.naturalHeight, s = Math.min(q.w * W, q.h * H); if (s < 0.15 * Math.min(W, H)) return undefined;
  return { position: 'absolute', maxWidth: 'none', width: `${(100 * W) / s}%`, height: `${(100 * H) / s}%`, left: `${(-100 * ((q.x + q.w / 2) * W - s / 2)) / s}%`, top: `${(-100 * ((q.y + q.h / 2) * H - s / 2)) / s}%` };
};
/** `kept`: a picture of one of its clips, for a project whose own picture was lost or was taken without its clips. With neither, a plain sign for "video". */
export const Cover = ({ c, kept }: { c: Card; kept?: string | null }) => {
  const [url, setUrl] = useState(''), [style, setStyle] = useState<CSSProperties | undefined>();
  useEffect(() => { if (!c.cover) return; const u = URL.createObjectURL(c.cover); setUrl(u); return () => { giveBack(u); setUrl(''); }; }, [c.cover]);
  const src = kept || url; return <span className="cover">{src ? <img src={src} alt="" style={style} draggable={false} decoding="async" onLoad={(e) => { try { setStyle(cut(e.currentTarget)); } catch { /* shown whole */ } }} /> : <Icon n="media" s={22} />}</span>;
};
