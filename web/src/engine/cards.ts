// Plain coloured cards. A shot that is one colour all over, with no more than a light texture and some writing on it, needs no
// footage: it comes back as that colour, so the words have the ground they were set on.
import type { FoundText } from '../ai/text/types.ts';
import type { StudyShot } from '../core/template.ts';
import type { Moment, Size } from './frames.ts';

const mid = (a: number[]) => { const s = [...a].sort((p, q) => p - q); return s[s.length >> 1] ?? 0; };
/** The one colour of a moment, or null. Places under words do not count. */
export const groundOf = (m: Pick<Moment, 'hue'>, z: Pick<Size, 'cols' | 'rows'>, texts: Pick<FoundText, 'x' | 'y' | 'w' | 'h'>[]): { c: [number, number, number]; rough: number } | null => {
  const own: number[] = [];
  for (let y = 0; y < z.rows; y++) for (let x = 0; x < z.cols; x++) { const u = (x + 0.5) / z.cols, v = (y + 0.5) / z.rows; if (!texts.some((t) => Math.abs(t.x - u) < t.w / 2 + 0.6 / z.cols && Math.abs(t.y - v) < t.h / 2 + 0.6 / z.rows)) own.push((y * z.cols + x) * 3); }
  if (own.length < z.cols * z.rows * 0.4) return null;
  const c = [0, 1, 2].map((q) => mid(own.map((i) => m.hue[i + q]))) as [number, number, number], off = own.map((i) => Math.max(...c.map((v, q) => Math.abs(m.hue[i + q] - v)))), dark = Math.max(...c) < 26, strong = Math.max(...c) - Math.min(...c) > 90;
  // A strong colour may have a rough grain. Grey, white and black have to be nearly even: a dim room is mostly black too.
  const near = dark ? 9 : strong ? 38 : 14, far = dark ? 16 : strong ? 75 : 30;
  return off.filter((v) => v < near).length > own.length * (strong ? 0.8 : 0.93) && off.filter((v) => v > far).length < own.length * (strong ? 0.06 : 0.015) ? { c, rough: mid(off) } : null;
};

/** Turns such shots into plain colours. Gives back how many of them had a texture that is not copied. */
export const cards = (shots: StudyShot[], f: Moment[], z: Size, texts: FoundText[]): number => {
  let at = 0, grainy = 0;
  for (const [i, s] of shots.entries()) {
    const a = at, b = (at += s.dur), lead = (s.trans ? s.transDur / 2 : 0) + 0.05, tail = (shots[i + 1]?.trans ? shots[i + 1].transDur / 2 : 0) + 0.05, ms = f.filter((m) => m.t > a + lead && m.t < b - tail); if (s.solid || !ms.length) continue;
    const got = Array.from({ length: Math.min(7, ms.length) }, (_, k) => ms[Math.floor(((k + 0.5) * ms.length) / Math.min(7, ms.length))]).map((m) => groundOf(m, z, texts.filter((t) => t.start < m.t + 0.05 && t.end > m.t - 0.05))), ok = got.flatMap((g) => (g ? [g] : []));
    if (ok.length < got.length * 0.7) continue; const c = [0, 1, 2].map((q) => mid(ok.map((g) => g.c[q]))); if (ok.some((g) => g.c.some((v, q) => Math.abs(v - c[q]) > 40))) continue;
    if (mid(ok.map((g) => g.rough)) > 5) grainy++;
    shots[i] = { dur: s.dur, trans: s.trans, transDur: s.transDur, zoom: s.zoom, dx: 0, dy: 0, shaky: false, still: true, flashes: 0, luma: s.luma, contrast: s.contrast, sat: s.sat, warm: s.warm, tint: s.tint, id: s.id, solid: `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}` };
  }
  return grainy;
};
