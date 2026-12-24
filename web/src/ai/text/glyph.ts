// A letter or digit that comes up by itself. The finders need a few letters in a row and pass over a lone `6` or `i`. But a lone sign
// that comes up where nothing else moves is easy to see: only its own points change from one picture to the next.
import type { Still } from './glance.ts';
import { type Box, shapesOf } from './pixels.ts';

export interface Lone extends Box { parts: number } // in shares of the picture's width; parts: 2 for a stem with a dot over it

/** What came up between two small pictures and could be a lone sign. `taken`: where lines were found anyway. */
export const loneSigns = (was: Still, now: Still, taken: Box[]): Lone[] => {
  const { w, h } = now, m = new Uint8Array(w * h); if (was.w !== w || was.h !== h) return []; let all = 0;
  for (let i = 0; i < m.length; i++) if (Math.abs(now.y[i] - was.y[i]) > 34) { m[i] = 1; all++; } if (!all || all > m.length * 0.08) return [];
  const own = shapesOf(m, w, h).shapes.filter((s) => s.n > 5), used = new Set<number>(), out: Lone[] = [];
  for (const s of [...own].sort((a, b) => b.n - a.n)) {
    if (used.has(s.id)) continue; used.add(s.id); let { x0, y0, x1, y1, n } = s, parts = 1; // x1, y1: one past the last point
    const H = y1 - y0; for (const d of own) if (!used.has(d.id) && d.n < s.n * 0.6 && d.y1 <= y0 && y0 - d.y1 < H * 0.4 && Math.abs(d.x0 + d.x1 - x0 - x1) < Math.max(x1 - x0, 4) * 0.9 && d.x1 - d.x0 < (x1 - x0) * 1.7 + 2) { used.add(d.id); y0 = d.y0; x0 = Math.min(x0, d.x0); x1 = Math.max(x1, d.x1); n += d.n; parts++; }
    const W = x1 - x0, T = y1 - y0; if (T < w * 0.045 || T > w * 0.32 || W > T * 1.1 || W < T * 0.05 || n < W * T * 0.12) continue;
    // Right around it nothing may have changed, and it is one even shade that stands out from what is there.
    const pad = Math.max(3, Math.round(T * 0.25)); let round = 0, moved = 0, ground = 0, ink = 0, ink2 = 0, k = 0;
    for (let y = Math.max(0, y0 - pad); y < Math.min(h, y1 + pad); y++) for (let x = Math.max(0, x0 - pad); x < Math.min(w, x1 + pad); x++) { const i = y * w + x, inside = x >= x0 && x < x1 && y >= y0 && y < y1; if (inside) { if (m[i]) { ink += now.y[i]; ink2 += now.y[i] ** 2; k++; } } else { round++; moved += m[i]; ground += now.y[i]; } }
    const shade = ink / k, wide = Math.sqrt(Math.max(0, ink2 / k - shade * shade)); if (moved > round * 0.04 || (W > 7 && wide > 42) || Math.abs(shade - ground / round) < 45) continue;
    const box = { cx: (x0 + x1) / 2 / w, cy: (y0 + y1) / 2 / w, w: (W + T * 0.35) / w, h: (T * 1.35) / w, a: 0, parts };
    if (taken.some((t) => Math.abs(t.cx - box.cx) < (t.w + box.w * 0.6) / 2 && Math.abs(t.cy - box.cy) < (t.h + box.h * 0.6) / 2)) continue; out.push(box);
  }
  return out.length > 4 ? [] : out; // many at once: something moved
};
/** What a lone sign says: a bar with a dot is an i, whatever the reader made of it. */
export const loneText = (text: string, parts: number): string => { const t = text.replace(/[^\p{L}\p{N}|]/gu, ''); if ([...t].length !== 1) return ''; return /[il1I|!j]/.test(t) && parts > 1 ? 'i' : /[Il|]/.test(t) ? 'I' : /[\dai]/i.test(t) ? t : ''; };
