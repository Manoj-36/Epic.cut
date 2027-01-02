// What only the whole video tells about its texts.
import type { Yuv } from './look.ts';
import { yuvOf } from './pixels.ts';
import type { FoundText } from './types.ts';

const gap = (a: Yuv, b: Yuv) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * 1.5, (a[2] - b[2]) * 1.5);
/** Lines in the picture that were read as signs at the end of a word: like'-- is like. A single dash stays, and so does 500/-. Nothing but such signs is no text. */
const unlined = (f: FoundText): FoundText | null => {
  const text = f.text.split('\n').map((l) => l.replace(/['"`’\s]*(?:[-–—~=]{2,}|[_|]+)$/u, '').replace(/^(?:[-–—~=]{2,}|[_|]+)['"`‘\s]*/u, '')).filter(Boolean).join('\n'); if (!/[\p{L}\p{N}]/u.test(text) && !/[\p{L}\p{N}\p{Extended_Pictographic}!?&%$₹€£+*#@]/u.test(f.text)) return null;
  return text && text !== f.text ? { ...f, text, style: { ...f.style, text } } : f;
};
/** Pieces of a paragraph that were also read by themselves go, and a colour that is another one of the video, only faded or dimmed, is that one. */
export const settled = (texts: FoundText[]): FoundText[] => {
  const gone = new Set<FoundText>(), all = texts.flatMap((f) => { const q = unlined(f); return q ? [{ ...q }] : []; });
  for (const p of all) { const n = p.text.split('\n').length, H = p.h / n; if (n < 3 || p.path) continue; for (const q of all) if (q !== p && !q.path && !q.text.includes('\n') && q.h < H * 1.9 && q.w < p.w * 0.6 && Math.abs(q.x - p.x) < p.w / 2 && Math.abs(q.y - p.y) < p.h / 2 + H * 0.8 && q.start > p.start - 0.3 && q.start < p.end && q.end < p.end + 0.15) { gone.add(q); p.start = Math.min(p.start, q.start); } }
  const left = all.filter((f) => !gone.has(f)), plain6 = (f: FoundText) => !f.style.gradient && /^#[0-9a-f]{6}$/i.test(f.style.color ?? ''), inks: { c: Yuv; n: number; hex: string }[] = [];
  for (const f of left) if (plain6(f)) { const c = yuvOf(f.style.color!), k = inks.find((q) => gap(q.c, c) < 26); if (k) k.n++; else inks.push({ c, n: 1, hex: f.style.color! }); }
  const main = inks.filter((q) => q.n > 3).sort((a, b) => b.n - a.n).slice(0, 4), away = (c: Yuv) => Math.hypot(c[1] - 128, c[2] - 128);
  for (const f of left) if (plain6(f)) { const c = yuvOf(f.style.color!), pale = away(c); if (main.some((q) => gap(q.c, c) < 26)) continue;
    const to = main.find((q) => { const full = away(q.c); return full < 12 ? q.c[0] > 220 && pale < 18 && c[0] > 110 && (f.style.weight ?? 400) < 400 : full > 40 && pale > full * 0.3 && pale < full * 1.1 && ((c[1] - 128) * (q.c[1] - 128) + (c[2] - 128) * (q.c[2] - 128)) / (pale * full) > 0.95 && Math.abs(c[0] - q.c[0]) < 90 && c[0] < q.c[0] + 60; });
    if (to) f.style = { ...f.style, color: to.hex }; }
  return left;
};
